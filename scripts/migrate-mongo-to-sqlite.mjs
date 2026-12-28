/**
 * One-time data preservation script: imports existing MongoDB records
 * (from MONGODB_URI or LOCAL_MONGODB_URI) into the persistent SQLite database.
 * Uses INSERT OR IGNORE so it is 100% idempotent and never overwrites local records.
 *
 * Usage: node scripts/migrate-mongo-to-sqlite.mjs
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const MONGO_URI = process.env.LOCAL_MONGODB_URI || process.env.MONGODB_URI;
const SQLITE_PATH = process.env.SQLITE_DB_PATH || path.join(process.cwd(), 'data', 'qurtaba.sqlite');

if (!MONGO_URI) {
  console.log('No MONGODB_URI or LOCAL_MONGODB_URI configured. Skipping MongoDB import.');
  process.exit(0);
}

if (!fs.existsSync(SQLITE_PATH)) {
  console.error(`SQLite database not found at ${SQLITE_PATH}. Start the app once to initialize schema first.`);
  process.exit(1);
}

const toIso = (v) => (v ? new Date(v).toISOString() : new Date().toISOString());
const toStr = (v) => (v === undefined || v === null ? null : String(v));

async function run() {
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  const mongoDb = mongoose.connection.db;
  const sqlite = new Database(SQLITE_PATH);
  sqlite.pragma('foreign_keys = OFF');

  const collections = [
    {
      mongo: 'users',
      sql: `INSERT OR IGNORE INTO users (id, name, email, password, phone, username, role, profile_image, status, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [
        String(d._id), d.name || 'User', d.email, d.password, toStr(d.phone), toStr(d.username),
        d.role || 'Student', toStr(d.profileImage), d.status || 'Active', toIso(d.createdAt), toIso(d.updatedAt),
      ],
    },
    {
      mongo: 'students',
      sql: `INSERT OR IGNORE INTO students (id, admission_number, full_name, father_name, father_phone, father_occupation, mother_name, cnic, dob, gender, address, phone, email, program, class, section, status, image, documents_json, admission_date, previous_school, previous_class, previous_marks, username, password, login_enabled, is_verified, verification_id, verification_date, verification_status, passing_year, certificate_number, verification_remarks, verified_by, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [
        String(d._id), toStr(d.admissionNumber), d.fullName || 'Student', toStr(d.fatherName), toStr(d.fatherPhone),
        toStr(d.fatherOccupation), toStr(d.motherName), toStr(d.cnic), d.dob ? toIso(d.dob) : null, toStr(d.gender),
        toStr(d.address), toStr(d.phone), toStr(d.email), toStr(d.program), toStr(d.class), toStr(d.section),
        d.status || 'Active', toStr(d.image), JSON.stringify(Array.isArray(d.documents) ? d.documents : []),
        d.admissionDate ? toIso(d.admissionDate) : toIso(d.createdAt), toStr(d.previousSchool), toStr(d.previousClass),
        toStr(d.previousMarks), toStr(d.username), toStr(d.password), d.loginEnabled ? 1 : 0, d.isVerified ? 1 : 0,
        toStr(d.verificationId), d.verificationDate ? toIso(d.verificationDate) : null, d.verificationStatus || 'enrolled',
        toStr(d.passingYear), toStr(d.certificateNumber), toStr(d.verificationRemarks), toStr(d.verifiedBy),
        toIso(d.createdAt), toIso(d.updatedAt),
      ],
    },
    {
      mongo: 'staff',
      sql: `INSERT OR IGNORE INTO staff (id, full_name, cnic, email, phone, department, designation, joining_date, salary, status, emp_id, username, password, login_enabled, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [
        String(d._id), d.fullName || 'Staff', toStr(d.cnic), d.email, toStr(d.phone),
        d.department || 'General', d.designation || 'Staff', toIso(d.joiningDate || d.createdAt),
        Number(d.salary) || 0, d.status || 'Active', d.empId || `EMP-${String(d._id).slice(-6)}`,
        toStr(d.username), toStr(d.password), d.loginEnabled ? 1 : 0, toIso(d.createdAt), toIso(d.updatedAt),
      ],
    },
    {
      mongo: 'admissions',
      sql: `INSERT OR IGNORE INTO admissions (id, full_name, father_name, mother_name, cnic, dob, gender, address, phone, email, previous_school, applied_program, applied_class, image, documents_json, status, applied_date, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [
        String(d._id), d.fullName, toStr(d.fatherName), toStr(d.motherName), toStr(d.cnic),
        d.dob ? toIso(d.dob) : null, toStr(d.gender), toStr(d.address), toStr(d.phone), toStr(d.email),
        toStr(d.previousSchool), toStr(d.appliedProgram), toStr(d.appliedClass), toStr(d.image),
        JSON.stringify(Array.isArray(d.documents) ? d.documents : []), d.status || 'Pending',
        toIso(d.appliedDate || d.createdAt), toIso(d.createdAt), toIso(d.updatedAt),
      ],
    },
    {
      mongo: 'classes',
      sql: `INSERT OR IGNORE INTO classes (id, name, section, teacher, capacity, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [String(d._id), d.name, toStr(d.section), toStr(d.teacher), d.capacity ?? null, toIso(d.createdAt), toIso(d.updatedAt)],
    },
    {
      mongo: 'subjects',
      sql: `INSERT OR IGNORE INTO subjects (id, name, code, type, class, description, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [String(d._id), d.name, d.code, d.type || 'Compulsory', d.class || 'All Classes', toStr(d.description), toIso(d.createdAt), toIso(d.updatedAt)],
    },
    {
      mongo: 'fees',
      sql: `INSERT OR IGNORE INTO fees (id, student_id, student_name, student_class, student_section, amount, discount, advance_amount, month, paid_date, payment_method, status, transaction_id, collector, fee_type, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [
        String(d._id), d.studentId ? String(d.studentId) : null, d.studentName, d.studentClass || '',
        d.studentSection || '', Number(d.amount) || 0, d.month || '', d.paidDate || '',
        d.paymentMethod || 'Cash', d.status || 'Paid', d.transactionId || `RCP-${String(d._id).slice(-6)}`,
        d.collector || '', d.feeType || 'Monthly Fee', toIso(d.createdAt), toIso(d.updatedAt),
      ],
    },
    {
      mongo: 'attendances',
      sql: `INSERT OR IGNORE INTO attendance (id, student_id, class, date, date_key, status, remarks, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => {
        const iso = toIso(d.date || d.createdAt);
        return [String(d._id), String(d.studentId), d.class || '', iso, iso.slice(0, 10), d.status || 'Present', toStr(d.remarks), toIso(d.createdAt), toIso(d.updatedAt)];
      },
    },
    {
      mongo: 'exams',
      sql: `INSERT OR IGNORE INTO exams (id, name, session, class, subject, date, time, duration, total_marks, passing_marks, description, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [
        String(d._id), d.name, d.session || '2024 - 2025', d.class || '', d.subject || '',
        toIso(d.date || d.createdAt), d.time || '09:00 AM', Number(d.duration) || 180,
        Number(d.totalMarks) || 100, Number(d.passingMarks) || 33, toStr(d.description),
        toIso(d.createdAt), toIso(d.updatedAt),
      ],
    },
    {
      mongo: 'results',
      sql: `INSERT OR IGNORE INTO results (id, student_id, exam_id, subjects_json, marks, practical_marks, total_marks, grade, remarks, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [
        String(d._id), String(d.studentId), String(d.examId), JSON.stringify(Array.isArray(d.subjects) ? d.subjects : []),
        Number(d.marks) || 0, Number(d.practicalMarks) || 0, Number(d.totalMarks) || 100,
        d.grade || 'F', toStr(d.remarks), toIso(d.createdAt), toIso(d.updatedAt),
      ],
    },
    {
      mongo: 'assignments',
      sql: `INSERT OR IGNORE INTO assignments (id, title, class, subject, due_date, description, file_url, teacher_id, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [
        String(d._id), d.title, d.class || '', d.subject || '', toIso(d.dueDate || d.createdAt),
        toStr(d.description), toStr(d.fileUrl), String(d.teacherId || ''), toIso(d.createdAt), toIso(d.updatedAt),
      ],
    },
    {
      mongo: 'timetables',
      sql: `INSERT OR IGNORE INTO timetable (id, class, day, subject, teacher, start_time, end_time, room, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [String(d._id), d.class, d.day, d.subject, d.teacher, d.startTime, d.endTime, toStr(d.room), toIso(d.createdAt), toIso(d.updatedAt)],
    },
    {
      mongo: 'payrolls',
      sql: `INSERT OR IGNORE INTO payroll (id, employee_id, employee_name, month, basic_salary, bonus, deductions, net_pay, payment_date, status, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [
        String(d._id), d.employeeId, d.employeeName, d.month, Number(d.basicSalary) || 0,
        Number(d.bonus) || 0, Number(d.deductions) || 0, Number(d.netPay) || 0,
        d.paymentDate ? toIso(d.paymentDate) : null, d.status || 'Pending', toIso(d.createdAt), toIso(d.updatedAt),
      ],
    },
    {
      mongo: 'expenses',
      sql: `INSERT OR IGNORE INTO expenses (id, title, amount, date, category, notes, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 1, 'pending')`,
      map: (d) => [String(d._id), d.title, Number(d.amount) || 0, toIso(d.date || d.createdAt), d.category || 'General', toIso(d.createdAt), toIso(d.updatedAt)],
    },
    {
      mongo: 'programs',
      sql: `INSERT OR IGNORE INTO programs (id, name, description, duration, fee, image, status, show_on_public, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [String(d._id), d.name, toStr(d.description), toStr(d.duration), d.fee ?? null, toStr(d.image), d.status || 'Active', d.showOnPublic === false ? 0 : 1, toIso(d.createdAt), toIso(d.updatedAt)],
    },
    {
      mongo: 'facilities',
      sql: `INSERT OR IGNORE INTO facilities (id, title, description, image, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [String(d._id), d.title, toStr(d.description), toStr(d.image), toIso(d.createdAt), toIso(d.updatedAt)],
    },
    {
      mongo: 'activities',
      sql: `INSERT OR IGNORE INTO activities (id, title, description, image, category, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [String(d._id), d.title, toStr(d.description), toStr(d.image), d.category || 'Events', toIso(d.createdAt), toIso(d.updatedAt)],
    },
    {
      mongo: 'notifications',
      sql: `INSERT OR IGNORE INTO notifications (id, title, message, type, target_group, date, priority, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [String(d._id), d.title, d.message, d.type || 'General', d.targetGroup || 'All', toStr(d.date), d.priority ? 1 : 0, toIso(d.createdAt), toIso(d.updatedAt)],
    },
    {
      mongo: 'contactmessages',
      sql: `INSERT OR IGNORE INTO contact_messages (id, full_name, email, subject, message, created_at, updated_at, version, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'pending')`,
      map: (d) => [String(d._id), d.fullName, d.email, d.subject, d.message, toIso(d.createdAt), toIso(d.updatedAt)],
    },
  ];

  let totalImported = 0;
  for (const col of collections) {
    try {
      const docs = await mongoDb.collection(col.mongo).find().toArray();
      if (docs.length === 0) continue;
      const stmt = sqlite.prepare(col.sql);
      const tx = sqlite.transaction((rows) => {
        let count = 0;
        for (const r of rows) {
          const info = stmt.run(...col.map(r));
          if (info.changes > 0) count++;
        }
        return count;
      });
      const inserted = tx(docs);
      totalImported += inserted;
      console.log(`Imported ${inserted}/${docs.length} from ${col.mongo}`);
    } catch (err) {
      console.warn(`Skipped ${col.mongo}: ${err.message}`);
    }
  }

  sqlite.pragma('foreign_keys = ON');
  sqlite.close();
  await mongoose.disconnect();
  console.log(`Migration complete. Total new records imported into SQLite: ${totalImported}`);
}

run().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
