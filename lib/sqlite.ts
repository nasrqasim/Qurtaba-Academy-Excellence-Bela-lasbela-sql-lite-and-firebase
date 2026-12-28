import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

export type SqliteDB = Database.Database;

declare global {
  // eslint-disable-next-line no-var
  var __qurtabaSqliteDb: SqliteDB | undefined;
  // eslint-disable-next-line no-var
  var __qurtabaSqlitePath: string | undefined;
}

export function getSqlitePath(): string {
  if (process.env.SQLITE_DB_PATH) {
    return path.resolve(process.env.SQLITE_DB_PATH);
  }
  // On Vercel serverless, process.cwd() is read-only; /tmp is the writable path
  if (process.env.VERCEL === '1') {
    return path.join('/tmp', 'qurtaba.sqlite');
  }
  return path.join(process.cwd(), 'data', 'qurtaba.sqlite');
}

export function getBackupsDir(): string {
  const dbPath = getSqlitePath();
  return path.join(path.dirname(dbPath), 'backups');
}

export function generateId(): string {
  return crypto.randomBytes(12).toString('hex');
}

export function nowIso(): string {
  return new Date().toISOString();
}

export interface Migration {
  version: number;
  name: string;
  up: (db: SqliteDB) => void;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: '001_initial_school_erp_schema',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS counters (
          name TEXT PRIMARY KEY,
          seq INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password TEXT NOT NULL,
          phone TEXT,
          username TEXT UNIQUE,
          role TEXT NOT NULL DEFAULT 'Student' CHECK(role IN ('Super Admin', 'Admin', 'Teacher', 'Student', 'Staff')),
          profile_image TEXT,
          status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS students (
          id TEXT PRIMARY KEY,
          admission_number TEXT UNIQUE,
          full_name TEXT NOT NULL,
          father_name TEXT,
          father_phone TEXT,
          father_occupation TEXT,
          mother_name TEXT,
          cnic TEXT,
          dob TEXT,
          gender TEXT,
          address TEXT,
          phone TEXT,
          email TEXT,
          program TEXT,
          class TEXT,
          section TEXT,
          status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive', 'Graduated')),
          image TEXT,
          documents_json TEXT NOT NULL DEFAULT '[]',
          admission_date TEXT,
          previous_school TEXT,
          previous_class TEXT,
          previous_marks TEXT,
          username TEXT UNIQUE,
          password TEXT,
          login_enabled INTEGER NOT NULL DEFAULT 0,
          is_verified INTEGER NOT NULL DEFAULT 0,
          verification_id TEXT UNIQUE,
          verification_date TEXT,
          verification_status TEXT DEFAULT 'enrolled' CHECK(verification_status IN ('enrolled', 'graduated') OR verification_status IS NULL),
          passing_year TEXT,
          certificate_number TEXT UNIQUE,
          verification_remarks TEXT,
          verified_by TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS admissions (
          id TEXT PRIMARY KEY,
          full_name TEXT NOT NULL,
          father_name TEXT,
          mother_name TEXT,
          cnic TEXT,
          dob TEXT,
          gender TEXT,
          address TEXT,
          phone TEXT,
          email TEXT,
          previous_school TEXT,
          applied_program TEXT,
          applied_class TEXT,
          image TEXT,
          documents_json TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Rejected')),
          applied_date TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS staff (
          id TEXT PRIMARY KEY,
          full_name TEXT NOT NULL,
          cnic TEXT,
          email TEXT NOT NULL UNIQUE,
          phone TEXT,
          department TEXT NOT NULL,
          designation TEXT NOT NULL,
          joining_date TEXT NOT NULL,
          salary REAL NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'Active',
          emp_id TEXT NOT NULL UNIQUE,
          username TEXT UNIQUE,
          password TEXT,
          login_enabled INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS classes (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          section TEXT,
          teacher TEXT,
          capacity INTEGER,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS subjects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          code TEXT NOT NULL UNIQUE,
          type TEXT NOT NULL DEFAULT 'Compulsory' CHECK(type IN ('Compulsory', 'Elective', 'Vocational')),
          class TEXT NOT NULL DEFAULT 'All Classes',
          description TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS attendance (
          id TEXT PRIMARY KEY,
          student_id TEXT NOT NULL,
          class TEXT NOT NULL,
          date TEXT NOT NULL,
          date_key TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Leave')),
          remarks TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT,
          FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS fees (
          id TEXT PRIMARY KEY,
          student_id TEXT,
          student_name TEXT NOT NULL,
          student_class TEXT NOT NULL,
          student_section TEXT NOT NULL DEFAULT '',
          amount REAL NOT NULL DEFAULT 0,
          discount REAL NOT NULL DEFAULT 0,
          advance_amount REAL NOT NULL DEFAULT 0,
          month TEXT NOT NULL,
          paid_date TEXT NOT NULL DEFAULT '',
          payment_method TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Paid',
          transaction_id TEXT NOT NULL UNIQUE,
          collector TEXT NOT NULL DEFAULT '',
          fee_type TEXT NOT NULL DEFAULT 'Monthly Fee',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT,
          FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS exams (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          session TEXT NOT NULL DEFAULT '2024 - 2025',
          class TEXT NOT NULL,
          subject TEXT NOT NULL,
          date TEXT NOT NULL,
          time TEXT NOT NULL DEFAULT '09:00 AM',
          duration INTEGER NOT NULL DEFAULT 180,
          total_marks REAL NOT NULL DEFAULT 100,
          passing_marks REAL NOT NULL DEFAULT 33,
          description TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS results (
          id TEXT PRIMARY KEY,
          student_id TEXT NOT NULL,
          exam_id TEXT NOT NULL,
          subjects_json TEXT NOT NULL DEFAULT '[]',
          marks REAL NOT NULL DEFAULT 0,
          practical_marks REAL NOT NULL DEFAULT 0,
          total_marks REAL NOT NULL DEFAULT 100,
          grade TEXT NOT NULL DEFAULT 'F',
          remarks TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT,
          FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
          FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS assignments (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          class TEXT NOT NULL,
          subject TEXT NOT NULL,
          due_date TEXT NOT NULL,
          description TEXT,
          file_url TEXT,
          teacher_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS timetable (
          id TEXT PRIMARY KEY,
          class TEXT NOT NULL,
          day TEXT NOT NULL,
          subject TEXT NOT NULL,
          teacher TEXT NOT NULL,
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          room TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS payroll (
          id TEXT PRIMARY KEY,
          employee_id TEXT NOT NULL,
          employee_name TEXT NOT NULL,
          month TEXT NOT NULL,
          basic_salary REAL NOT NULL DEFAULT 0,
          bonus REAL NOT NULL DEFAULT 0,
          deductions REAL NOT NULL DEFAULT 0,
          net_pay REAL NOT NULL DEFAULT 0,
          payment_date TEXT,
          status TEXT NOT NULL DEFAULT 'Pending',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS expenses (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          amount REAL NOT NULL DEFAULT 0,
          date TEXT NOT NULL,
          category TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS programs (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT,
          duration TEXT,
          fee REAL,
          image TEXT,
          status TEXT NOT NULL DEFAULT 'Active',
          show_on_public INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS facilities (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT,
          image TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS activities (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT,
          image TEXT,
          category TEXT NOT NULL CHECK(category IN ('School Houses', 'Sports', 'Events', 'Extra Curricular Activities')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS notifications (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'General',
          target_group TEXT NOT NULL DEFAULT 'All',
          date TEXT,
          priority INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS contact_messages (
          id TEXT PRIMARY KEY,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL,
          subject TEXT NOT NULL,
          message TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS role_permissions (
          id TEXT PRIMARY KEY,
          role TEXT NOT NULL UNIQUE,
          permissions_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS system_settings (
          id TEXT PRIMARY KEY,
          school_name TEXT NOT NULL DEFAULT 'Qurtaba School of Excellence Bela',
          school_logo TEXT NOT NULL DEFAULT 'logo.jpg',
          school_email TEXT NOT NULL DEFAULT 'info@qurtaba.edu.pk',
          phone TEXT NOT NULL DEFAULT '+923312493233',
          address TEXT NOT NULL DEFAULT 'Qurtaba Academy of excellence bela Near AC Office bela,Lasbela',
          footer_text TEXT NOT NULL DEFAULT '© 2026 Qurtaba School of Excellence Bela. All Rights Reserved.',
          theme_color TEXT NOT NULL DEFAULT '#3525cd',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS sync_queue (
          id TEXT PRIMARY KEY,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          operation TEXT NOT NULL CHECK(operation IN ('upsert', 'delete')),
          payload_json TEXT NOT NULL,
          version INTEGER NOT NULL DEFAULT 1,
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'synced', 'failed', 'conflict')),
          retry_count INTEGER NOT NULL DEFAULT 0,
          next_retry_at TEXT,
          last_error TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          synced_at TEXT,
          UNIQUE(entity_type, entity_id, status)
        );

        CREATE TABLE IF NOT EXISTS sync_history (
          id TEXT PRIMARY KEY,
          direction TEXT NOT NULL CHECK(direction IN ('push', 'pull', 'bidirectional')),
          status TEXT NOT NULL CHECK(status IN ('success', 'partial', 'failed', 'skipped')),
          records_pushed INTEGER NOT NULL DEFAULT 0,
          records_pulled INTEGER NOT NULL DEFAULT 0,
          conflicts INTEGER NOT NULL DEFAULT 0,
          errors_json TEXT NOT NULL DEFAULT '[]',
          started_at TEXT NOT NULL,
          completed_at TEXT
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY,
          actor_id TEXT,
          actor_role TEXT,
          actor_name TEXT,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id TEXT,
          details_json TEXT,
          ip_address TEXT,
          created_at TEXT NOT NULL
        );

        -- High-performance indexes designed for 100,000+ records
        CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
        CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
        CREATE INDEX IF NOT EXISTS idx_users_deleted ON users(deleted_at);

        CREATE INDEX IF NOT EXISTS idx_students_fullname ON students(full_name COLLATE NOCASE);
        CREATE INDEX IF NOT EXISTS idx_students_class_sec ON students(class, section);
        CREATE INDEX IF NOT EXISTS idx_students_status ON students(status);
        CREATE INDEX IF NOT EXISTS idx_students_phone ON students(phone);
        CREATE INDEX IF NOT EXISTS idx_students_cnic ON students(cnic);
        CREATE INDEX IF NOT EXISTS idx_students_created ON students(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_students_deleted ON students(deleted_at);
        CREATE INDEX IF NOT EXISTS idx_students_sync ON students(sync_status);

        CREATE INDEX IF NOT EXISTS idx_admissions_status ON admissions(status);
        CREATE INDEX IF NOT EXISTS idx_admissions_created ON admissions(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_admissions_deleted ON admissions(deleted_at);

        CREATE INDEX IF NOT EXISTS idx_staff_dept ON staff(department);
        CREATE INDEX IF NOT EXISTS idx_staff_emp ON staff(emp_id);
        CREATE INDEX IF NOT EXISTS idx_staff_created ON staff(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_staff_deleted ON staff(deleted_at);

        CREATE INDEX IF NOT EXISTS idx_classes_name_sec ON classes(name, section);
        CREATE INDEX IF NOT EXISTS idx_subjects_class ON subjects(class);

        CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON attendance(student_id, date_key);
        CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON attendance(class, date_key);
        CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date DESC);
        CREATE INDEX IF NOT EXISTS idx_attendance_deleted ON attendance(deleted_at);

        CREATE INDEX IF NOT EXISTS idx_fees_student_id ON fees(student_id);
        CREATE INDEX IF NOT EXISTS idx_fees_student_name ON fees(student_name COLLATE NOCASE);
        CREATE INDEX IF NOT EXISTS idx_fees_class ON fees(student_class);
        CREATE INDEX IF NOT EXISTS idx_fees_status ON fees(status);
        CREATE INDEX IF NOT EXISTS idx_fees_month ON fees(month);
        CREATE INDEX IF NOT EXISTS idx_fees_created ON fees(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_fees_deleted ON fees(deleted_at);

        CREATE INDEX IF NOT EXISTS idx_exams_date ON exams(date);
        CREATE INDEX IF NOT EXISTS idx_exams_class ON exams(class);

        CREATE INDEX IF NOT EXISTS idx_results_student_exam ON results(student_id, exam_id);
        CREATE INDEX IF NOT EXISTS idx_results_exam ON results(exam_id);
        CREATE INDEX IF NOT EXISTS idx_results_deleted ON results(deleted_at);

        CREATE INDEX IF NOT EXISTS idx_assignments_class ON assignments(class);
        CREATE INDEX IF NOT EXISTS idx_assignments_teacher ON assignments(teacher_id);

        CREATE INDEX IF NOT EXISTS idx_timetable_class ON timetable(class);
        CREATE INDEX IF NOT EXISTS idx_timetable_teacher ON timetable(teacher);

        CREATE INDEX IF NOT EXISTS idx_payroll_emp_month ON payroll(employee_id, month);
        CREATE INDEX IF NOT EXISTS idx_payroll_created ON payroll(created_at DESC);

        CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date DESC);
        CREATE INDEX IF NOT EXISTS idx_expenses_cat ON expenses(category);

        CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_contact_created ON contact_messages(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status, next_retry_at);
        CREATE INDEX IF NOT EXISTS idx_sync_queue_entity ON sync_queue(entity_type, entity_id);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
      `);
    },
  },
  {
    version: 2,
    name: '002_achievements_table',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS achievements (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          student_name TEXT,
          category TEXT NOT NULL DEFAULT 'Academic',
          date TEXT,
          description TEXT,
          image TEXT,
          show_on_public INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          synced_at TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_achievements_cat ON achievements(category);
        CREATE INDEX IF NOT EXISTS idx_achievements_created ON achievements(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_achievements_deleted ON achievements(deleted_at);
      `);
    },
  },
];

function runMigrations(db: SqliteDB): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set<number>(
    (db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>).map(
      (r) => r.version
    )
  );

  for (const migration of MIGRATIONS) {
    if (!applied.has(migration.version)) {
      const tx = db.transaction(() => {
        migration.up(db);
        db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
          migration.version,
          migration.name,
          nowIso()
        );
      });
      tx();
    }
  }
}

function seedDefaultsIfEmpty(db: SqliteDB): void {
  const ts = nowIso();

  // 1. Seed default Super Admin only if users table is empty
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    const hashed = bcrypt.hashSync('admin123', 10);
    db.prepare(
      `INSERT OR IGNORE INTO users (id, name, email, password, username, role, status, created_at, updated_at, version, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
    ).run(generateId(), 'Super Admin', 'admin@qurtaba.edu.pk', hashed, 'superadmin', 'Super Admin', 'Active', ts, ts);
  }

  // 2. Seed default SystemSettings only if empty
  const settingsCount = (db.prepare('SELECT COUNT(*) as c FROM system_settings').get() as { c: number }).c;
  if (settingsCount === 0) {
    db.prepare(
      `INSERT INTO system_settings (id, school_name, school_logo, school_email, phone, address, footer_text, theme_color, created_at, updated_at, version, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
    ).run(
      generateId(),
      'Qurtaba School of Excellence Bela',
      'logo.jpg',
      'info@qurtaba.edu.pk',
      '+923312493233',
      'Qurtaba Academy of excellence bela Near AC Office bela,Lasbela',
      '© 2026 Qurtaba School of Excellence Bela. All Rights Reserved.',
      '#3525cd',
      ts,
      ts
    );
  }

  // 3. Seed default RolePermissions only if empty
  const permCount = (db.prepare('SELECT COUNT(*) as c FROM role_permissions').get() as { c: number }).c;
  if (permCount === 0) {
    const defaults = [
      {
        role: 'Super Admin',
        permissions: [
          'all',
          'Add/Edit/Delete Students',
          'Manage Fees',
          'Manage Payroll',
          'Manage Admissions',
          'Manage Results',
          'Manage Notifications',
        ],
      },
      {
        role: 'Admin',
        permissions: [
          'Add/Edit/Delete Students',
          'Manage Fees',
          'Manage Payroll',
          'Manage Admissions',
          'Manage Results',
          'Manage Notifications',
        ],
      },
      { role: 'Teacher', permissions: ['Manage Results'] },
      { role: 'Staff', permissions: ['Manage Results'] },
      { role: 'Student', permissions: [] },
    ];
    const insertPerm = db.prepare(
      `INSERT OR IGNORE INTO role_permissions (id, role, permissions_json, created_at, updated_at, version, sync_status)
       VALUES (?, ?, ?, ?, ?, 1, 'pending')`
    );
    const tx = db.transaction(() => {
      for (const d of defaults) {
        insertPerm.run(generateId(), d.role, JSON.stringify(d.permissions), ts, ts);
      }
    });
    tx();
  }

  // 4. Seed default Academic Programs only if empty
  const progCount = (db.prepare('SELECT COUNT(*) as c FROM programs').get() as { c: number }).c;
  if (progCount === 0) {
    const defaultPrograms = [
      {
        name: 'Primary School (Playgroup – Grade 5)',
        description: 'Strong academic foundations in English, Mathematics, Urdu, General Science, and Islamic moral character building in an engaging classroom environment.',
        duration: '6 Years',
        fee: 2500,
        image: 'about_students.png',
      },
      {
        name: 'Middle School (Grades 6 – 8)',
        description: 'Concept-driven learning in Mathematics, General Science, Computer Literacy, English Communication, and analytical problem solving.',
        duration: '3 Years',
        fee: 3000,
        image: 'campus_life.png',
      },
      {
        name: 'Secondary / Matriculation (Grades 9 – 10)',
        description: 'Focused Balochistan Board (BISE) preparation with weekly assessments, practical lab sessions, and individual academic mentoring.',
        duration: '2 Years',
        fee: 3500,
        image: 'campus_admissions.png',
      },
      {
        name: 'Science Stream (Physics, Chemistry & Biology)',
        description: 'Hands-on laboratory curriculum preparing students for top medical colleges and engineering universities across Pakistan.',
        duration: '2 Years',
        fee: 4000,
        image: 'hero.png',
      },
      {
        name: 'Computer Science & Modern IT Track',
        description: 'Practical training in programming fundamentals, office automation, digital literacy, web basics, and computational thinking.',
        duration: '2 Years',
        fee: 3800,
        image: 'heroSection.png',
      },
      {
        name: 'Character & Islamic Studies Program',
        description: 'Integrated Nazra Quran, Tajweed, Seerah, and ethical leadership classes nurturing disciplined, respectful, and confident citizens.',
        duration: 'Ongoing',
        fee: 2500,
        image: 'about_students.png',
      },
    ];
    const insProg = db.prepare(
      `INSERT INTO programs (id, name, description, duration, fee, image, status, show_on_public, created_at, updated_at, version, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, 'Active', 1, ?, ?, 1, 'pending')`
    );
    db.transaction(() => {
      for (const p of defaultPrograms) {
        insProg.run(generateId(), p.name, p.description, p.duration, p.fee, p.image, ts, ts);
      }
    })();
  }

  // 5. Seed default School Achievements only if empty
  const achCount = (db.prepare('SELECT COUNT(*) as c FROM achievements').get() as { c: number }).c;
  if (achCount === 0) {
    const defaultAchievements = [
      {
        title: '1st Position in Lasbela District Board Examinations',
        studentName: 'Ahmed Mengal (Class 10-A)',
        category: 'Board Position',
        date: '2026-08-14',
        description: 'Secured 1st position across Lasbela District with 95% overall marks in BISE Matriculation Science examinations.',
        image: 'about_students.png',
      },
      {
        title: 'Inter-School Science & Robotics Trophy 2026',
        studentName: 'Qurtaba Senior Science Team',
        category: 'Science & Tech',
        date: '2026-11-20',
        description: 'Awarded 1st Prize at the Lasbela Regional STEM Fair for an automated solar smart-irrigation prototype.',
        image: 'campus_life.png',
      },
      {
        title: '100% Distinction Result in Annual Matriculation 2026',
        studentName: 'Class 10 Science & CS Batch',
        category: 'Academic',
        date: '2026-07-30',
        description: 'Every appearing candidate achieved A+ or A grade, maintaining Qurtaba Academy’s proud record of academic excellence.',
        image: 'campus_admissions.png',
      },
      {
        title: 'District Inter-School Cricket & Athletics Champions',
        studentName: 'Qurtaba Green House Squad',
        category: 'Sports',
        date: '2026-10-12',
        description: 'Won the Lasbela Inter-School Cricket Championship and 100m relay gold medals at Bela Sports Complex.',
        image: 'hero.png',
      },
      {
        title: 'Provincial Qirat, Naat & Speech Competition Winner',
        studentName: 'Fatima Roonjha (Class 8-A)',
        category: 'Cultural',
        date: '2026-09-06',
        description: 'Earned Gold Medal in English Declamation and Husn-e-Qirat at the Balochistan Youth Literary Festival.',
        image: 'heroSection.png',
      },
    ];
    const insAch = db.prepare(
      `INSERT INTO achievements (id, title, student_name, category, date, description, image, show_on_public, created_at, updated_at, version, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 1, 'pending')`
    );
    db.transaction(() => {
      for (const a of defaultAchievements) {
        insAch.run(generateId(), a.title, a.studentName, a.category, a.date, a.description, a.image, ts, ts);
      }
    })();
  }

  // 6. Seed default Campus Facilities only if empty
  const facCount = (db.prepare('SELECT COUNT(*) as c FROM facilities').get() as { c: number }).c;
  if (facCount === 0) {
    const defaultFacilities = [
      { title: 'Modern Science Laboratories', description: 'Fully equipped Physics, Chemistry, and Biology labs for practical board experiments.', image: 'campus_life.png' },
      { title: 'Digital Computer & IT Lab', description: 'High-speed computer workstations for coding, digital literacy, and IT coursework.', image: 'heroSection.png' },
      { title: 'Academic Library & Reading Room', description: 'Rich collection of textbooks, reference encyclopedias, and quiet study zones.', image: 'about_students.png' },
      { title: 'Sports Ground & Assembly Courtyard', description: 'Spacious campus grounds for morning assemblies, cricket, football, and athletics.', image: 'campus_admissions.png' },
    ];
    const insFac = db.prepare(
      `INSERT INTO facilities (id, title, description, image, created_at, updated_at, version, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, 1, 'pending')`
    );
    db.transaction(() => {
      for (const f of defaultFacilities) {
        insFac.run(generateId(), f.title, f.description, f.image, ts, ts);
      }
    })();
  }

  // 7. Seed default Student Activities only if empty
  const actCount = (db.prepare('SELECT COUNT(*) as c FROM activities').get() as { c: number }).c;
  if (actCount === 0) {
    const defaultActivities = [
      { title: 'Annual Science & Innovation Exhibition 2026', description: 'Students presented working models in solar energy, robotics, and environmental conservation.', category: 'Events', image: 'campus_life.png' },
      { title: 'Inter-House Annual Sports Gala', description: 'Track races, cricket, tug-of-war, and house march-past fostering teamwork and sportsmanship.', category: 'Sports', image: 'hero.png' },
      { title: 'Qurtaba House Quiz & Debate Championship', description: 'Four school houses competed in bilingual debates, general knowledge, and spelling bees.', category: 'School Houses', image: 'about_students.png' },
      { title: 'Art, Calligraphy & Cultural Day', description: 'Celebrating Balochistan heritage, Islamic calligraphy, and student creative arts.', category: 'Extra Curricular Activities', image: 'campus_admissions.png' },
    ];
    const insAct = db.prepare(
      `INSERT INTO activities (id, title, description, image, category, created_at, updated_at, version, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
    );
    db.transaction(() => {
      for (const a of defaultActivities) {
        insAct.run(generateId(), a.title, a.description, a.image, a.category, ts, ts);
      }
    })();
  }
}

export function getDb(): SqliteDB {
  const dbPath = getSqlitePath();
  if (global.__qurtabaSqliteDb && global.__qurtabaSqlitePath === dbPath) {
    return global.__qurtabaSqliteDb;
  }

  if (global.__qurtabaSqliteDb && global.__qurtabaSqlitePath !== dbPath) {
    try {
      global.__qurtabaSqliteDb.close();
    } catch {
      // ignore close errors
    }
    global.__qurtabaSqliteDb = undefined;
  }

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 10000');
  db.pragma('cache_size = -64000');
  db.pragma('temp_store = MEMORY');

  runMigrations(db);
  seedDefaultsIfEmpty(db);

  global.__qurtabaSqliteDb = db;
  global.__qurtabaSqlitePath = dbPath;
  return db;
}

export function closeDb(): void {
  if (global.__qurtabaSqliteDb) {
    try {
      global.__qurtabaSqliteDb.close();
    } catch {
      // ignore
    }
    global.__qurtabaSqliteDb = undefined;
    global.__qurtabaSqlitePath = undefined;
  }
}

export function getNextSequence(counterName: string, startAt = 10001): number {
  const db = getDb();
  const tx = db.transaction(() => {
    const row = db.prepare('SELECT seq FROM counters WHERE name = ?').get(counterName) as
      | { seq: number }
      | undefined;
    if (!row) {
      db.prepare('INSERT INTO counters (name, seq) VALUES (?, ?)').run(counterName, startAt);
      return startAt;
    }
    const next = row.seq + 1;
    db.prepare('UPDATE counters SET seq = ? WHERE name = ?').run(next, counterName);
    return next;
  });
  return tx();
}

export function checkDatabaseIntegrity(): { ok: boolean; result: string; dbPath: string; sizeBytes: number } {
  const db = getDb();
  const dbPath = getSqlitePath();
  const rows = db.pragma('integrity_check') as Array<{ integrity_check: string }>;
  const result = rows.map((r) => r.integrity_check).join('; ');
  const sizeBytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;
  return {
    ok: result.toLowerCase() === 'ok',
    result,
    dbPath,
    sizeBytes,
  };
}

export async function createBackup(label?: string): Promise<{
  filename: string;
  fullPath: string;
  sizeBytes: number;
  createdAt: string;
}> {
  const db = getDb();
  const backupsDir = getBackupsDir();
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }
  const safeLabel = label ? `-${label.replace(/[^a-zA-Z0-9_-]/g, '')}` : '';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `qurtaba-backup-${stamp}${safeLabel}.sqlite`;
  const fullPath = path.join(backupsDir, filename);

  await db.backup(fullPath);

  const stat = fs.statSync(fullPath);
  return {
    filename,
    fullPath,
    sizeBytes: stat.size,
    createdAt: new Date().toISOString(),
  };
}

export function listBackups(): Array<{ filename: string; sizeBytes: number; createdAt: string }> {
  const backupsDir = getBackupsDir();
  if (!fs.existsSync(backupsDir)) return [];
  return fs
    .readdirSync(backupsDir)
    .filter((f) => f.endsWith('.sqlite'))
    .map((filename) => {
      const stat = fs.statSync(path.join(backupsDir, filename));
      return {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function restoreBackup(filename: string): Promise<{ restoredFrom: string; safetyBackup: string }> {
  const safeName = path.basename(filename);
  const backupsDir = getBackupsDir();
  const sourcePath = path.join(backupsDir, safeName);
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Backup file not found: ${safeName}`);
  }

  // Verify backup integrity before restoring
  const checkDb = new Database(sourcePath, { readonly: true });
  try {
    const rows = checkDb.pragma('integrity_check') as Array<{ integrity_check: string }>;
    const ok = rows.every((r) => r.integrity_check.toLowerCase() === 'ok');
    if (!ok) {
      throw new Error('Backup file failed SQLite integrity check');
    }
  } finally {
    checkDb.close();
  }

  // Create automatic safety backup of current DB first
  const safety = await createBackup('pre-restore-safety');

  const dbPath = getSqlitePath();
  closeDb();

  // Remove WAL/SHM sidecar files if present before replacing
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${dbPath}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.unlinkSync(sidecar);
    }
  }

  fs.copyFileSync(sourcePath, dbPath);
  // Re-open and run any pending migrations
  getDb();

  return {
    restoredFrom: safeName,
    safetyBackup: safety.filename,
  };
}

export function enqueueSync(
  db: SqliteDB,
  entityType: string,
  entityId: string,
  operation: 'upsert' | 'delete',
  payload: Record<string, unknown>,
  version: number
): void {
  const ts = nowIso();
  // Coalesce any existing pending/failed entry for the same entity so queue stays clean and idempotent
  db.prepare(
    `DELETE FROM sync_queue WHERE entity_type = ? AND entity_id = ? AND status IN ('pending', 'failed')`
  ).run(entityType, entityId);

  db.prepare(
    `INSERT INTO sync_queue (id, entity_type, entity_id, operation, payload_json, version, status, retry_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)`
  ).run(generateId(), entityType, entityId, operation, JSON.stringify(payload), version, ts, ts);
}

export function writeAuditLog(params: {
  actorId?: string | null;
  actorRole?: string | null;
  actorName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (id, actor_id, actor_role, actor_name, action, entity_type, entity_id, details_json, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      generateId(),
      params.actorId || null,
      params.actorRole || null,
      params.actorName || null,
      params.action,
      params.entityType,
      params.entityId || null,
      params.details ? JSON.stringify(params.details) : null,
      params.ipAddress || null,
      nowIso()
    );
  } catch {
    // Audit logging should never crash primary operations
  }
}
