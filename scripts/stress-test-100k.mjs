/**
 * 100,000+ Record SQLite Stress Test (Isolated Test Database)
 * Never touches data/qurtaba.sqlite — uses data/_stress_test_100k.sqlite and removes it after.
 */
import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';

const TEST_DB_PATH = path.join(process.cwd(), 'data', '_stress_test_100k.sqlite');
fs.mkdirSync(path.dirname(TEST_DB_PATH), { recursive: true });
for (const suffix of ['', '-wal', '-shm']) {
  if (fs.existsSync(TEST_DB_PATH + suffix)) fs.unlinkSync(TEST_DB_PATH + suffix);
}

const id = () => crypto.randomBytes(12).toString('hex');
const now = new Date().toISOString();

const db = new Database(TEST_DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('foreign_keys = ON');
db.pragma('cache_size = -64000');
db.pragma('temp_store = MEMORY');

// Create exact production tables & indexes
db.exec(`
  CREATE TABLE students (
    id TEXT PRIMARY KEY, admission_number TEXT UNIQUE, full_name TEXT NOT NULL, father_name TEXT,
    phone TEXT, class TEXT, section TEXT, status TEXT DEFAULT 'Active',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, version INTEGER DEFAULT 1, sync_status TEXT DEFAULT 'pending'
  );
  CREATE TABLE attendance (
    id TEXT PRIMARY KEY, student_id TEXT NOT NULL, class TEXT NOT NULL, date TEXT NOT NULL, date_key TEXT NOT NULL,
    status TEXT NOT NULL, remarks TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
    version INTEGER DEFAULT 1, sync_status TEXT DEFAULT 'pending',
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
  );
  CREATE TABLE fees (
    id TEXT PRIMARY KEY, student_id TEXT, student_name TEXT NOT NULL, student_class TEXT NOT NULL,
    amount REAL NOT NULL, month TEXT NOT NULL, paid_date TEXT, payment_method TEXT NOT NULL,
    status TEXT DEFAULT 'Paid', transaction_id TEXT UNIQUE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    deleted_at TEXT, version INTEGER DEFAULT 1, sync_status TEXT DEFAULT 'pending',
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL
  );
  CREATE TABLE expenses (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, amount REAL NOT NULL, date TEXT NOT NULL, category TEXT NOT NULL,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, version INTEGER DEFAULT 1, sync_status TEXT DEFAULT 'pending'
  );
  CREATE TABLE audit_logs (
    id TEXT PRIMARY KEY, actor_role TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT, created_at TEXT NOT NULL
  );

  CREATE INDEX idx_students_fullname ON students(full_name COLLATE NOCASE);
  CREATE INDEX idx_students_class_sec ON students(class, section);
  CREATE INDEX idx_students_created ON students(created_at DESC);
  CREATE INDEX idx_students_deleted ON students(deleted_at);
  CREATE INDEX idx_attendance_student_date ON attendance(student_id, date_key);
  CREATE INDEX idx_attendance_class_date ON attendance(class, date_key);
  CREATE INDEX idx_fees_student_id ON fees(student_id);
  CREATE INDEX idx_fees_class ON fees(student_class);
  CREATE INDEX idx_fees_status ON fees(status);
  CREATE INDEX idx_fees_created ON fees(created_at DESC);
  CREATE INDEX idx_expenses_date ON expenses(date DESC);
  CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);
`);

const CLASSES = ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
const SECTIONS = ['A', 'B', 'C'];
const STATUSES = ['Present', 'Present', 'Present', 'Present', 'Absent', 'Leave'];
const MONTHS = ['Jan 2026', 'Feb 2026', 'Mar 2026', 'Apr 2026', 'May 2026', 'Jun 2026'];

const studentIds = [];
const t0 = performance.now();

// 1. Insert 5,000 Students
const insStudent = db.prepare(
  `INSERT INTO students (id, admission_number, full_name, father_name, phone, class, section, status, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?)`
);
db.transaction(() => {
  for (let i = 1; i <= 5000; i++) {
    const sid = id();
    studentIds.push({ id: sid, cls: CLASSES[i % CLASSES.length], name: `Student Test ${i}` });
    insStudent.run(
      sid,
      `ADM-2026-${String(i).padStart(5, '0')}`,
      `Student Test ${i}`,
      `Father ${i}`,
      `0300${String(1000000 + i).slice(-7)}`,
      CLASSES[i % CLASSES.length],
      SECTIONS[i % SECTIONS.length],
      now,
      now
    );
  }
})();

// 2. Insert 50,000 Attendance Records
const insAtt = db.prepare(
  `INSERT INTO attendance (id, student_id, class, date, date_key, status, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
);
db.transaction(() => {
  for (let i = 0; i < 50000; i++) {
    const st = studentIds[i % studentIds.length];
    const day = String((i % 28) + 1).padStart(2, '0');
    const dateKey = `2026-05-${day}`;
    insAtt.run(id(), st.id, st.cls, `${dateKey}T08:00:00.000Z`, dateKey, STATUSES[i % STATUSES.length], now, now);
  }
})();

// 3. Insert 35,000 Fee Records
const insFee = db.prepare(
  `INSERT INTO fees (id, student_id, student_name, student_class, amount, month, paid_date, payment_method, status, transaction_id, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
db.transaction(() => {
  for (let i = 1; i <= 35000; i++) {
    const st = studentIds[i % studentIds.length];
    insFee.run(
      id(),
      st.id,
      st.name,
      st.cls,
      2500 + (i % 5) * 500,
      MONTHS[i % MONTHS.length],
      '2026-05-15',
      i % 2 === 0 ? 'Cash' : 'Bank Transfer',
      i % 10 === 0 ? 'Pending' : 'Paid',
      `RCP-STRESS-${i}`,
      now,
      now
    );
  }
})();

// 4. Insert 10,000 Expenses + 5,000 Audit Logs = 105,000 total records
const insExp = db.prepare(
  `INSERT INTO expenses (id, title, amount, date, category, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
);
const insAudit = db.prepare(
  `INSERT INTO audit_logs (id, actor_role, action, entity_type, entity_id, created_at) VALUES (?, ?, ?, ?, ?, ?)`
);
db.transaction(() => {
  for (let i = 1; i <= 10000; i++) {
    insExp.run(id(), `School Utility Expense ${i}`, 1200 + (i % 10) * 150, now, i % 2 === 0 ? 'Utilities' : 'Maintenance', now, now);
  }
  for (let i = 1; i <= 5000; i++) {
    insAudit.run(id(), 'Admin', 'RECORD_OP', 'fees', studentIds[i % studentIds.length].id, now);
  }
})();

const insertMs = performance.now() - t0;

// Benchmark Queries
const bench = (label, fn) => {
  const s = performance.now();
  const res = fn();
  const ms = performance.now() - s;
  return { label, ms: Number(ms.toFixed(2)), res };
};

const totalRecords =
  db.prepare('SELECT COUNT(*) as c FROM students').get().c +
  db.prepare('SELECT COUNT(*) as c FROM attendance').get().c +
  db.prepare('SELECT COUNT(*) as c FROM fees').get().c +
  db.prepare('SELECT COUNT(*) as c FROM expenses').get().c +
  db.prepare('SELECT COUNT(*) as c FROM audit_logs').get().c;

const qSearch = bench('Indexed Student Search (LIKE)', () =>
  db.prepare(`SELECT * FROM students WHERE deleted_at IS NULL AND full_name LIKE ? LIMIT 25`).all('Student Test 499%').length
);
const qFilterPaginate = bench('Class+Section Filter & Page 20', () =>
  db.prepare(`SELECT * FROM students WHERE deleted_at IS NULL AND class = 'Class 10' AND section = 'A' ORDER BY created_at DESC LIMIT 25 OFFSET 475`).all().length
);
const qFeeAgg = bench('Fee Revenue Aggregation (35k rows)', () =>
  db.prepare(`SELECT COALESCE(SUM(amount),0) as total, COUNT(*) as cnt FROM fees WHERE status = 'Paid' AND deleted_at IS NULL`).get()
);
const qAttReport = bench('Class Attendance Aggregation (50k rows)', () =>
  db.prepare(`SELECT class, COUNT(*) as total, SUM(CASE WHEN status='Present' THEN 1 ELSE 0 END) as present FROM attendance GROUP BY class`).all().length
);
const qUpdate = bench('Single Record Update', () =>
  db.prepare(`UPDATE students SET status = 'Graduated', version = version + 1 WHERE id = ?`).run(studentIds[0].id).changes
);
const qSoftDelete = bench('Soft Delete (Tombstone)', () =>
  db.prepare(`UPDATE students SET deleted_at = ?, version = version + 1 WHERE id = ?`).run(now, studentIds[1].id).changes
);
const integrity = db.pragma('integrity_check');
const sizeMB = (fs.statSync(TEST_DB_PATH).size / (1024 * 1024)).toFixed(2);
const memMB = (process.memoryUsage().rss / (1024 * 1024)).toFixed(2);

db.close();
for (const suffix of ['', '-wal', '-shm']) {
  if (fs.existsSync(TEST_DB_PATH + suffix)) fs.unlinkSync(TEST_DB_PATH + suffix);
}

console.log(JSON.stringify({
  status: integrity[0]?.integrity_check === 'ok' && totalRecords >= 100000 ? 'PASS' : 'FAIL',
  totalRecords,
  insertDurationMs: Number(insertMs.toFixed(2)),
  insertRatePerSec: Math.round((totalRecords / insertMs) * 1000),
  dbFileSizeMB: Number(sizeMB),
  processRssMB: Number(memMB),
  integrity: integrity[0]?.integrity_check,
  benchmarks: [qSearch, qFilterPaginate, qFeeAgg, qAttReport, qUpdate, qSoftDelete],
}, null, 2));
