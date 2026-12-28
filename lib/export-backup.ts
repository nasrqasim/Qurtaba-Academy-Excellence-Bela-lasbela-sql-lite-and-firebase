import * as XLSX from 'xlsx';
import PDFDocument from 'pdfkit';
import { getDb } from '@/lib/sqlite';
import { fromMinorUnits, toMinorUnits } from '@/lib/finance';

export interface ExportFilters {
  module?: string; // 'all' | 'fee_status' | 'yearly_results' | 'monthly_fees' | 'student_report' | table key
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  className?: string;
  studentId?: string;
  include?: 'both' | 'results' | 'fees';
  month?: string;
  months?: string[]; // ['all'] or ['January', 'February', ...]
  year?: string; // '2026', '2025', etc.
  paymentStatus?: 'all' | 'paid' | 'unpaid';
}

export interface TableExportSpec {
  key: string;
  label: string;
  table: string;
  hasDeletedAt: boolean;
  dateCol: string;
  classCol?: string;
  excludeCols?: string[];
  pdfCols: Array<{ col: string; header: string; width: number }>;
}

export const EXPORT_TABLES: TableExportSpec[] = [
  {
    key: 'students',
    label: 'Students',
    table: 'students',
    hasDeletedAt: true,
    dateCol: 'created_at',
    classCol: 'class',
    excludeCols: ['password'],
    pdfCols: [
      { col: 'admission_number', header: 'Adm #', width: 85 },
      { col: 'full_name', header: 'Full Name', width: 130 },
      { col: 'father_name', header: 'Father Name', width: 110 },
      { col: 'class', header: 'Class', width: 65 },
      { col: 'phone', header: 'Phone', width: 85 },
      { col: 'status', header: 'Status', width: 55 },
    ],
  },
  {
    key: 'admissions',
    label: 'Admissions',
    table: 'admissions',
    hasDeletedAt: true,
    dateCol: 'applied_date',
    classCol: 'applied_class',
    pdfCols: [
      { col: 'full_name', header: 'Applicant', width: 135 },
      { col: 'father_name', header: 'Father', width: 115 },
      { col: 'applied_class', header: 'Class', width: 70 },
      { col: 'applied_program', header: 'Program', width: 95 },
      { col: 'phone', header: 'Phone', width: 65 },
      { col: 'status', header: 'Status', width: 50 },
    ],
  },
  {
    key: 'staff',
    label: 'Staff & Teachers',
    table: 'staff',
    hasDeletedAt: true,
    dateCol: 'joining_date',
    excludeCols: ['password'],
    pdfCols: [
      { col: 'emp_id', header: 'Emp ID', width: 80 },
      { col: 'full_name', header: 'Full Name', width: 125 },
      { col: 'department', header: 'Department', width: 85 },
      { col: 'designation', header: 'Designation', width: 100 },
      { col: 'salary', header: 'Salary (Rs)', width: 75 },
      { col: 'status', header: 'Status', width: 65 },
    ],
  },
  {
    key: 'classes',
    label: 'Classes',
    table: 'classes',
    hasDeletedAt: true,
    dateCol: 'created_at',
    classCol: 'name',
    pdfCols: [
      { col: 'name', header: 'Class Name', width: 140 },
      { col: 'section', header: 'Section', width: 90 },
      { col: 'teacher', header: 'Class Teacher', width: 200 },
      { col: 'capacity', header: 'Capacity', width: 100 },
    ],
  },
  {
    key: 'subjects',
    label: 'Subjects',
    table: 'subjects',
    hasDeletedAt: true,
    dateCol: 'created_at',
    classCol: 'class',
    pdfCols: [
      { col: 'code', header: 'Code', width: 80 },
      { col: 'name', header: 'Subject Name', width: 180 },
      { col: 'type', header: 'Type', width: 110 },
      { col: 'class', header: 'Class', width: 160 },
    ],
  },
  {
    key: 'fees',
    label: 'Fee Records',
    table: 'fees',
    hasDeletedAt: true,
    dateCol: 'paid_date',
    classCol: 'student_class',
    pdfCols: [
      { col: 'transaction_id', header: 'Receipt #', width: 85 },
      { col: 'student_name', header: 'Student', width: 125 },
      { col: 'student_class', header: 'Class', width: 65 },
      { col: 'month', header: 'Month', width: 75 },
      { col: 'amount', header: 'Amount (Rs)', width: 75 },
      { col: 'payment_method', header: 'Method', width: 55 },
      { col: 'status', header: 'Status', width: 50 },
    ],
  },
  {
    key: 'attendance',
    label: 'Attendance',
    table: 'attendance',
    hasDeletedAt: true,
    dateCol: 'date_key',
    classCol: 'class',
    pdfCols: [
      { col: 'date_key', header: 'Date', width: 90 },
      { col: 'student_name', header: 'Student', width: 155 },
      { col: 'class', header: 'Class', width: 95 },
      { col: 'status', header: 'Status', width: 75 },
      { col: 'remarks', header: 'Remarks', width: 115 },
    ],
  },
  {
    key: 'exams',
    label: 'Exams',
    table: 'exams',
    hasDeletedAt: true,
    dateCol: 'date',
    classCol: 'class',
    pdfCols: [
      { col: 'name', header: 'Exam', width: 150 },
      { col: 'session', header: 'Session', width: 85 },
      { col: 'class', header: 'Class', width: 80 },
      { col: 'subject', header: 'Subject', width: 115 },
      { col: 'total_marks', header: 'Total', width: 50 },
      { col: 'passing_marks', header: 'Pass', width: 50 },
    ],
  },
  {
    key: 'results',
    label: 'Results',
    table: 'results',
    hasDeletedAt: true,
    dateCol: 'created_at',
    pdfCols: [
      { col: 'student_name', header: 'Student', width: 150 },
      { col: 'exam_name', header: 'Exam', width: 140 },
      { col: 'marks', header: 'Marks', width: 60 },
      { col: 'total_marks', header: 'Total', width: 60 },
      { col: 'grade', header: 'Grade', width: 50 },
      { col: 'remarks', header: 'Remarks', width: 70 },
    ],
  },
  {
    key: 'payroll',
    label: 'Payroll',
    table: 'payroll',
    hasDeletedAt: true,
    dateCol: 'created_at',
    pdfCols: [
      { col: 'employee_id', header: 'Emp ID', width: 80 },
      { col: 'employee_name', header: 'Employee', width: 130 },
      { col: 'month', header: 'Month', width: 80 },
      { col: 'basic_salary', header: 'Basic', width: 75 },
      { col: 'net_pay', header: 'Net Pay', width: 85 },
      { col: 'status', header: 'Status', width: 80 },
    ],
  },
  {
    key: 'expenses',
    label: 'Expenses',
    table: 'expenses',
    hasDeletedAt: true,
    dateCol: 'date',
    pdfCols: [
      { col: 'date', header: 'Date', width: 95 },
      { col: 'title', header: 'Title', width: 195 },
      { col: 'category', header: 'Category', width: 130 },
      { col: 'amount', header: 'Amount (Rs)', width: 110 },
    ],
  },
  {
    key: 'assignments',
    label: 'Assignments',
    table: 'assignments',
    hasDeletedAt: true,
    dateCol: 'due_date',
    classCol: 'class',
    pdfCols: [
      { col: 'title', header: 'Title', width: 180 },
      { col: 'class', header: 'Class', width: 100 },
      { col: 'subject', header: 'Subject', width: 130 },
      { col: 'due_date', header: 'Due Date', width: 120 },
    ],
  },
  {
    key: 'timetable',
    label: 'Timetable',
    table: 'timetable',
    hasDeletedAt: true,
    dateCol: 'created_at',
    classCol: 'class',
    pdfCols: [
      { col: 'class', header: 'Class', width: 90 },
      { col: 'day', header: 'Day', width: 80 },
      { col: 'subject', header: 'Subject', width: 115 },
      { col: 'teacher', header: 'Teacher', width: 115 },
      { col: 'start_time', header: 'Start', width: 65 },
      { col: 'end_time', header: 'End', width: 65 },
    ],
  },
  {
    key: 'programs',
    label: 'Programs',
    table: 'programs',
    hasDeletedAt: true,
    dateCol: 'created_at',
    pdfCols: [
      { col: 'name', header: 'Program', width: 200 },
      { col: 'duration', header: 'Duration', width: 110 },
      { col: 'fee', header: 'Fee (Rs)', width: 110 },
      { col: 'status', header: 'Status', width: 110 },
    ],
  },
  {
    key: 'facilities',
    label: 'Facilities',
    table: 'facilities',
    hasDeletedAt: true,
    dateCol: 'created_at',
    pdfCols: [
      { col: 'title', header: 'Title', width: 200 },
      { col: 'description', header: 'Description', width: 330 },
    ],
  },
  {
    key: 'activities',
    label: 'Activities',
    table: 'activities',
    hasDeletedAt: true,
    dateCol: 'created_at',
    pdfCols: [
      { col: 'title', header: 'Title', width: 200 },
      { col: 'category', header: 'Category', width: 150 },
      { col: 'description', header: 'Description', width: 180 },
    ],
  },
  {
    key: 'notifications',
    label: 'Notifications',
    table: 'notifications',
    hasDeletedAt: true,
    dateCol: 'created_at',
    pdfCols: [
      { col: 'date', header: 'Date', width: 85 },
      { col: 'title', header: 'Title', width: 155 },
      { col: 'target_group', header: 'Target', width: 80 },
      { col: 'message', header: 'Message', width: 210 },
    ],
  },
  {
    key: 'contact_messages',
    label: 'Contact Messages',
    table: 'contact_messages',
    hasDeletedAt: true,
    dateCol: 'created_at',
    pdfCols: [
      { col: 'full_name', header: 'Sender', width: 130 },
      { col: 'email', header: 'Email', width: 150 },
      { col: 'subject', header: 'Subject', width: 250 },
    ],
  },
  {
    key: 'users',
    label: 'Admin Users',
    table: 'users',
    hasDeletedAt: true,
    dateCol: 'created_at',
    excludeCols: ['password'],
    pdfCols: [
      { col: 'name', header: 'Name', width: 150 },
      { col: 'email', header: 'Email', width: 180 },
      { col: 'role', header: 'Role', width: 110 },
      { col: 'status', header: 'Status', width: 90 },
    ],
  },
  {
    key: 'system_settings',
    label: 'System Settings',
    table: 'system_settings',
    hasDeletedAt: true,
    dateCol: 'created_at',
    pdfCols: [
      { col: 'school_name', header: 'School Name', width: 200 },
      { col: 'school_email', header: 'Email', width: 165 },
      { col: 'phone', header: 'Phone', width: 165 },
    ],
  },
  {
    key: 'audit_logs',
    label: 'Audit Logs',
    table: 'audit_logs',
    hasDeletedAt: false,
    dateCol: 'created_at',
    pdfCols: [
      { col: 'created_at', header: 'Timestamp', width: 130 },
      { col: 'actor_name', header: 'Actor', width: 110 },
      { col: 'actor_role', header: 'Role', width: 85 },
      { col: 'action', header: 'Action', width: 120 },
      { col: 'entity_type', header: 'Module', width: 85 },
    ],
  },
];

function sanitizeRow(row: Record<string, any>, excludeCols?: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  const excluded = new Set(excludeCols || []);
  for (const [k, v] of Object.entries(row)) {
    if (excluded.has(k)) continue;
    out[k] = v === null || v === undefined ? '' : v;
  }
  return out;
}

function getSchoolMeta() {
  const db = getDb();
  const settings = db
    .prepare('SELECT school_name, school_email, phone, address FROM system_settings WHERE deleted_at IS NULL LIMIT 1')
    .get() as { school_name?: string; school_email?: string; phone?: string; address?: string } | undefined;
  return {
    generatedAt: new Date().toISOString(),
    schoolName: settings?.school_name || 'Qurtaba Academy School of Excellence',
    schoolEmail: settings?.school_email || 'info@qurtaba.edu.pk',
    schoolPhone: settings?.phone || '+92 331 2493233',
    schoolAddress: settings?.address || 'Near AC Office, Bela, Lasbela, Pakistan',
  };
}

function describeFilters(filters: ExportFilters): string {
  const parts: string[] = [];
  if (filters.from || filters.to) {
    parts.push(`Date: ${filters.from || 'Start'} to ${filters.to || 'Present'}`);
  } else {
    parts.push('Date: All Time');
  }
  if (filters.className) parts.push(`Class: ${filters.className}`);
  if (filters.year) parts.push(`Year: ${filters.year}`);
  if (filters.months && filters.months.length > 0) {
    parts.push(`Months: ${filters.months.includes('all') ? 'All 12 Months' : filters.months.join(', ')}`);
  } else if (filters.month) {
    parts.push(`Month: ${filters.month}`);
  }
  if (filters.paymentStatus && filters.paymentStatus !== 'all') {
    parts.push(`Fee Status: ${filters.paymentStatus === 'paid' ? 'Paid Only' : 'Unpaid Only'}`);
  }
  return parts.join('  |  ');
}

export interface FeeStatusRow {
  admission_number: string;
  student_name: string;
  father_name: string;
  class: string;
  section: string;
  phone: string;
  fee_status: 'Paid' | 'Unpaid';
  amount_paid: number;
  receipt_no: string;
  paid_date: string;
  month: string;
  payment_method: string;
}

function buildFeePaidUnpaidReport(filters: ExportFilters) {
  const db = getDb();
  const meta = getSchoolMeta();

  // 1. Fetch active students (optionally filtered by class)
  const stConds: string[] = ["deleted_at IS NULL", "status != 'Inactive'"];
  const stParams: unknown[] = [];
  if (filters.className) {
    stConds.push('class = ?');
    stParams.push(filters.className);
  }
  const students = db
    .prepare(
      `SELECT id, admission_number, full_name, father_name, class, section, phone
       FROM students WHERE ${stConds.join(' AND ')} ORDER BY class ASC, section ASC, full_name ASC`
    )
    .all(...stParams) as Array<Record<string, any>>;

  // 2. Fetch paid fees matching date range / month / class
  const feeConds: string[] = ["deleted_at IS NULL", "status = 'Paid'"];
  const feeParams: unknown[] = [];
  if (filters.className) {
    feeConds.push('student_class = ?');
    feeParams.push(filters.className);
  }
  if (filters.month) {
    feeConds.push('LOWER(month) LIKE LOWER(?)');
    feeParams.push(`%${filters.month}%`);
  }
  if (filters.from) {
    feeConds.push(`substr(COALESCE(NULLIF(paid_date, ''), created_at), 1, 10) >= ?`);
    feeParams.push(filters.from);
  }
  if (filters.to) {
    feeConds.push(`substr(COALESCE(NULLIF(paid_date, ''), created_at), 1, 10) <= ?`);
    feeParams.push(filters.to);
  }

  const paidFees = db
    .prepare(`SELECT * FROM fees WHERE ${feeConds.join(' AND ')} ORDER BY created_at DESC`)
    .all(...feeParams) as Array<Record<string, any>>;

  const feeByStudentId = new Map<string, Array<Record<string, any>>>();
  const feeByStudentName = new Map<string, Array<Record<string, any>>>();
  for (const f of paidFees) {
    if (f.student_id) {
      const list = feeByStudentId.get(f.student_id) || [];
      list.push(f);
      feeByStudentId.set(f.student_id, list);
    }
    const key = String(f.student_name || '').trim().toLowerCase();
    if (key) {
      const list = feeByStudentName.get(key) || [];
      list.push(f);
      feeByStudentName.set(key, list);
    }
  }

  const allRows: FeeStatusRow[] = [];
  const matchedFeeIds = new Set<string>();

  for (const s of students) {
    const matched =
      feeByStudentId.get(s.id) ||
      feeByStudentName.get(String(s.full_name || '').trim().toLowerCase()) ||
      [];
    matched.forEach((m) => matchedFeeIds.add(m.id));

    const totalPaidMinor = matched.reduce((acc, m) => acc + toMinorUnits(m.amount), 0);
    const isPaid = matched.length > 0 && totalPaidMinor > 0;
    const latest = matched[0];

    allRows.push({
      admission_number: s.admission_number || '-',
      student_name: s.full_name || '-',
      father_name: s.father_name || '-',
      class: s.class || 'Unassigned',
      section: s.section || '-',
      phone: s.phone || '-',
      fee_status: isPaid ? 'Paid' : 'Unpaid',
      amount_paid: fromMinorUnits(totalPaidMinor),
      receipt_no: latest ? latest.transaction_id : '-',
      paid_date: latest ? (latest.paid_date || String(latest.created_at || '').slice(0, 10)) : '-',
      month: latest ? latest.month : filters.month || '-',
      payment_method: latest ? latest.payment_method : '-',
    });
  }

  // Also include any paid fee records whose student wasn't in students table (walk-in/manual name entries)
  for (const f of paidFees) {
    if (matchedFeeIds.has(f.id)) continue;
    allRows.push({
      admission_number: '-',
      student_name: f.student_name || '-',
      father_name: '-',
      class: f.student_class || 'Unassigned',
      section: f.student_section || '-',
      phone: '-',
      fee_status: 'Paid',
      amount_paid: fromMinorUnits(toMinorUnits(f.amount)),
      receipt_no: f.transaction_id || '-',
      paid_date: f.paid_date || String(f.created_at || '').slice(0, 10),
      month: f.month || '-',
      payment_method: f.payment_method || '-',
    });
  }

  const paidRows = allRows.filter((r) => r.fee_status === 'Paid');
  const unpaidRows = allRows.filter((r) => r.fee_status === 'Unpaid');
  const filteredRows =
    filters.paymentStatus === 'paid'
      ? paidRows
      : filters.paymentStatus === 'unpaid'
        ? unpaidRows
        : allRows;

  const totalCollected = fromMinorUnits(paidRows.reduce((acc, r) => acc + toMinorUnits(r.amount_paid), 0));

  return {
    meta,
    filters,
    allRows,
    paidRows,
    unpaidRows,
    filteredRows,
    summary: {
      totalStudents: allRows.length,
      paidCount: paidRows.length,
      unpaidCount: unpaidRows.length,
      totalCollected,
    },
  };
}

function queryTableWithFilters(spec: TableExportSpec, filters: ExportFilters): Array<Record<string, any>> {
  const db = getDb();
  const conds: string[] = [];
  const params: unknown[] = [];

  const alias = spec.key === 'attendance' ? 'a.' : spec.key === 'results' ? 'r.' : '';
  if (spec.hasDeletedAt) {
    conds.push(`${alias}deleted_at IS NULL`);
  }

  // Date range filter
  if (filters.from) {
    const dateExpr =
      spec.key === 'fees'
        ? `substr(COALESCE(NULLIF(paid_date, ''), created_at), 1, 10)`
        : `substr(COALESCE(${alias}${spec.dateCol}, ${alias}created_at), 1, 10)`;
    conds.push(`${dateExpr} >= ?`);
    params.push(filters.from);
  }
  if (filters.to) {
    const dateExpr =
      spec.key === 'fees'
        ? `substr(COALESCE(NULLIF(paid_date, ''), created_at), 1, 10)`
        : `substr(COALESCE(${alias}${spec.dateCol}, ${alias}created_at), 1, 10)`;
    conds.push(`${dateExpr} <= ?`);
    params.push(filters.to);
  }

  // Class filter
  if (filters.className && spec.classCol) {
    conds.push(`${alias}${spec.classCol} = ?`);
    params.push(filters.className);
  }

  // Fee-specific filters
  if (spec.key === 'fees') {
    if (filters.month) {
      conds.push('LOWER(month) LIKE LOWER(?)');
      params.push(`%${filters.month}%`);
    }
    if (filters.paymentStatus === 'paid') {
      conds.push("status = 'Paid'");
    } else if (filters.paymentStatus === 'unpaid') {
      conds.push("status != 'Paid'");
    }
  }
  if (spec.key === 'payroll' && filters.month) {
    conds.push('LOWER(month) LIKE LOWER(?)');
    params.push(`%${filters.month}%`);
  }

  const whereClause = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

  let sql: string;
  if (spec.key === 'attendance') {
    sql = `SELECT a.*, COALESCE(s.full_name, a.student_id) AS student_name
           FROM attendance a LEFT JOIN students s ON s.id = a.student_id
           ${whereClause} ORDER BY a.date DESC`;
  } else if (spec.key === 'results') {
    sql = `SELECT r.*, COALESCE(s.full_name, r.student_id) AS student_name, COALESCE(e.name, r.exam_id) AS exam_name
           FROM results r
           LEFT JOIN students s ON s.id = r.student_id
           LEFT JOIN exams e ON e.id = r.exam_id
           ${whereClause} ORDER BY r.created_at DESC`;
  } else {
    sql = `SELECT * FROM ${spec.table} ${whereClause} ORDER BY created_at DESC`;
  }

  const rawRows = db.prepare(sql).all(...params) as Array<Record<string, any>>;
  return rawRows.map((r) => sanitizeRow(r, spec.excludeCols));
}

export function collectFilteredData(filters: ExportFilters = {}) {
  const meta = getSchoolMeta();
  const targetModule = (filters.module || 'all').toLowerCase();

  const specs =
    targetModule === 'all'
      ? EXPORT_TABLES
      : EXPORT_TABLES.filter((t) => t.key === targetModule);

  const sections: Array<{ spec: TableExportSpec; rows: Array<Record<string, any>> }> = [];
  let totalRecords = 0;

  for (const spec of specs) {
    const rows = queryTableWithFilters(spec, filters);
    sections.push({ spec, rows });
    totalRecords += rows.length;
  }

  // Compute financials matching active filters
  const feeSection = sections.find((s) => s.spec.key === 'fees');
  const expSection = sections.find((s) => s.spec.key === 'expenses');
  const payrollSection = sections.find((s) => s.spec.key === 'payroll');

  const totalFeeCollections = feeSection
    ? fromMinorUnits(
        feeSection.rows
          .filter((r) => r.status === 'Paid')
          .reduce((acc, r) => acc + toMinorUnits(r.amount), 0)
      )
    : 0;
  const totalExpenses = expSection
    ? fromMinorUnits(expSection.rows.reduce((acc, r) => acc + toMinorUnits(r.amount), 0))
    : 0;
  const totalPayrollPaid = payrollSection
    ? fromMinorUnits(
        payrollSection.rows
          .filter((r) => r.status === 'Paid')
          .reduce((acc, r) => acc + toMinorUnits(r.net_pay), 0)
      )
    : 0;

  return {
    ...meta,
    moduleKey: targetModule,
    filterSummary: describeFilters(filters),
    totalRecords,
    financials: {
      totalFeeCollections,
      totalExpenses,
      totalPayrollPaid,
      netBalance: fromMinorUnits(toMinorUnits(totalFeeCollections) - toMinorUnits(totalExpenses)),
    },
    sections,
  };
}

const ALL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function normalizeMonthMatch(feeMonthRaw: string, targetMonth: string, year?: string): boolean {
  const raw = String(feeMonthRaw || '').trim().toLowerCase();
  if (!raw) return false;
  const idx = ALL_MONTH_NAMES.findIndex((m) => m.toLowerCase() === targetMonth.toLowerCase());
  const shortName = targetMonth.slice(0, 3).toLowerCase();
  const numStr = idx >= 0 ? String(idx + 1).padStart(2, '0') : '';

  const monthMatches =
    raw.includes(targetMonth.toLowerCase()) ||
    raw.startsWith(shortName) ||
    raw.includes(` ${shortName}`) ||
    (numStr && (raw.endsWith(`-${numStr}`) || raw === numStr));

  if (!monthMatches) return false;
  if (year && /\b20\d{2}\b/.test(raw) && !raw.includes(year)) return false;
  return true;
}

function buildYearlyResultsReport(filters: ExportFilters) {
  const db = getDb();
  const meta = getSchoolMeta();
  const conds: string[] = ['r.deleted_at IS NULL'];
  const params: unknown[] = [];

  if (filters.className) {
    conds.push('COALESCE(s.class, e.class) = ?');
    params.push(filters.className);
  }
  if (filters.year) {
    conds.push('(e.session LIKE ? OR substr(e.date, 1, 4) = ? OR substr(r.created_at, 1, 4) = ?)');
    params.push(`%${filters.year}%`, filters.year, filters.year);
  }
  if (filters.from) {
    conds.push('substr(COALESCE(e.date, r.created_at), 1, 10) >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    conds.push('substr(COALESCE(e.date, r.created_at), 1, 10) <= ?');
    params.push(filters.to);
  }

  const rows = db
    .prepare(
      `SELECT r.id, r.marks, r.practical_marks, r.total_marks, r.grade, r.remarks, r.created_at,
              s.admission_number, s.full_name AS student_name, s.father_name,
              COALESCE(s.class, e.class, '-') AS class_name, COALESCE(s.section, '') AS section,
              COALESCE(e.name, 'Examination') AS exam_name, COALESCE(e.session, '') AS exam_session,
              COALESCE(e.date, r.created_at) AS exam_date
       FROM results r
       LEFT JOIN students s ON s.id = r.student_id
       LEFT JOIN exams e ON e.id = r.exam_id
       WHERE ${conds.join(' AND ')}
       ORDER BY class_name ASC, s.full_name ASC, exam_date DESC`
    )
    .all(...params) as Array<Record<string, any>>;

  const formatted = rows.map((r) => {
    const obtained = (Number(r.marks) || 0) + (Number(r.practical_marks) || 0);
    const total = Number(r.total_marks) || 100;
    const pct = total > 0 ? Math.round((obtained / total) * 1000) / 10 : 0;
    const pass = pct >= 33 && r.grade !== 'F';
    return {
      admission_number: r.admission_number || '-',
      student_name: r.student_name || '-',
      father_name: r.father_name || '-',
      class: r.class_name + (r.section ? `-${r.section}` : ''),
      exam_name: r.exam_name,
      session: r.exam_session || String(r.exam_date || '').slice(0, 4),
      obtained,
      total,
      percentage: pct,
      grade: r.grade || 'F',
      status: pass ? 'PASS' : 'FAIL',
    };
  });

  const passedCount = formatted.filter((r) => r.status === 'PASS').length;
  const failedCount = formatted.length - passedCount;
  const avgPct =
    formatted.length > 0
      ? Math.round((formatted.reduce((acc, r) => acc + r.percentage, 0) / formatted.length) * 10) / 10
      : 0;
  const highestPct = formatted.reduce((max, r) => (r.percentage > max ? r.percentage : max), 0);

  return {
    meta,
    rows: formatted,
    summary: {
      totalResults: formatted.length,
      passedCount,
      failedCount,
      avgPct,
      highestPct,
    },
  };
}

function buildMonthlyFeesReport(filters: ExportFilters) {
  const db = getDb();
  const meta = getSchoolMeta();
  const year = filters.year || '';
  const selectedMonths =
    !filters.months || filters.months.length === 0 || filters.months.includes('all')
      ? ALL_MONTH_NAMES
      : filters.months;

  const stConds: string[] = ["deleted_at IS NULL", "status != 'Inactive'"];
  const stParams: unknown[] = [];
  if (filters.className) {
    stConds.push('class = ?');
    stParams.push(filters.className);
  }
  const students = db
    .prepare(
      `SELECT id, admission_number, full_name, father_name, class, section, phone
       FROM students WHERE ${stConds.join(' AND ')} ORDER BY class ASC, section ASC, full_name ASC`
    )
    .all(...stParams) as Array<Record<string, any>>;

  const feeConds: string[] = ["deleted_at IS NULL", "status = 'Paid'"];
  const feeParams: unknown[] = [];
  if (filters.className) {
    feeConds.push('student_class = ?');
    feeParams.push(filters.className);
  }
  const allPaidFees = db
    .prepare(`SELECT * FROM fees WHERE ${feeConds.join(' AND ')} ORDER BY created_at DESC`)
    .all(...feeParams) as Array<Record<string, any>>;

  // Filter fees to selected months & year
  const matchingFees = allPaidFees.filter((f) => {
    const paidYear = String(f.paid_date || f.created_at || '').slice(0, 4);
    const matchesAnyMonth = selectedMonths.some((m) => normalizeMonthMatch(f.month, m, year || undefined));
    if (matchesAnyMonth) return true;
    // Fallback: match by paid_date month if month label wasn't standard
    if (year && paidYear !== year) return false;
    const paidMonthIdx = parseInt(String(f.paid_date || f.created_at || '').slice(5, 7), 10) - 1;
    if (paidMonthIdx >= 0 && paidMonthIdx < 12) {
      return selectedMonths.some((m) => m.toLowerCase() === ALL_MONTH_NAMES[paidMonthIdx].toLowerCase());
    }
    return false;
  });

  // Monthly breakdown
  const monthlySummary = selectedMonths.map((m) => {
    const mFees = matchingFees.filter((f) => {
      if (normalizeMonthMatch(f.month, m, year || undefined)) return true;
      const paidMonthIdx = parseInt(String(f.paid_date || f.created_at || '').slice(5, 7), 10) - 1;
      return paidMonthIdx >= 0 && ALL_MONTH_NAMES[paidMonthIdx].toLowerCase() === m.toLowerCase();
    });
    const collected = fromMinorUnits(mFees.reduce((acc, f) => acc + toMinorUnits(f.amount), 0));
    return {
      month: year ? `${m} ${year}` : m,
      paidCount: mFees.length,
      unpaidCount: Math.max(0, students.length - mFees.length),
      collected,
    };
  });

  // Student-wise summary across selected months
  const feeByStudentId = new Map<string, Array<Record<string, any>>>();
  const feeByStudentName = new Map<string, Array<Record<string, any>>>();
  for (const f of matchingFees) {
    if (f.student_id) {
      const list = feeByStudentId.get(f.student_id) || [];
      list.push(f);
      feeByStudentId.set(f.student_id, list);
    }
    const key = String(f.student_name || '').trim().toLowerCase();
    if (key) {
      const list = feeByStudentName.get(key) || [];
      list.push(f);
      feeByStudentName.set(key, list);
    }
  }

  const studentRows = students.map((s) => {
    const matched =
      feeByStudentId.get(s.id) ||
      feeByStudentName.get(String(s.full_name || '').trim().toLowerCase()) ||
      [];
    const totalPaid = fromMinorUnits(matched.reduce((acc, f) => acc + toMinorUnits(f.amount), 0));
    const monthsPaid = Array.from(new Set(matched.map((f) => f.month).filter(Boolean))).join(', ');
    const receipts = matched.map((f) => f.transaction_id).filter(Boolean).slice(0, 3).join(', ');
    return {
      admission_number: s.admission_number || '-',
      student_name: s.full_name || '-',
      father_name: s.father_name || '-',
      class: s.class || 'Unassigned',
      section: s.section || '-',
      phone: s.phone || '-',
      months_paid: monthsPaid || '-',
      receipts: receipts || '-',
      total_paid: totalPaid,
      status: matched.length > 0 ? 'Paid' : 'Unpaid',
    };
  });

  const paidRows = studentRows.filter((r) => r.status === 'Paid');
  const unpaidRows = studentRows.filter((r) => r.status === 'Unpaid');
  const filteredRows =
    filters.paymentStatus === 'paid'
      ? paidRows
      : filters.paymentStatus === 'unpaid'
        ? unpaidRows
        : studentRows;

  const totalCollected = fromMinorUnits(matchingFees.reduce((acc, f) => acc + toMinorUnits(f.amount), 0));

  return {
    meta,
    selectedMonths,
    monthlySummary,
    studentRows: filteredRows,
    paidRows,
    unpaidRows,
    summary: {
      totalStudents: students.length,
      paidStudents: paidRows.length,
      unpaidStudents: unpaidRows.length,
      totalReceipts: matchingFees.length,
      totalCollected,
    },
  };
}

export function generateExcelBackupBuffer(filters: ExportFilters = {}): Buffer {
  const wb = XLSX.utils.book_new();
  const mod = (filters.module || 'all').toLowerCase();

  // Special case 1: Yearly Students Results
  if (mod === 'yearly_results') {
    const rep = buildYearlyResultsReport(filters);
    const sumWs = XLSX.utils.json_to_sheet([
      { Metric: 'School Name', Value: rep.meta.schoolName },
      { Metric: 'Report', Value: 'Yearly Student Examination Results' },
      { Metric: 'Filters', Value: describeFilters(filters) },
      { Metric: 'Total Results', Value: rep.summary.totalResults },
      { Metric: 'Passed', Value: rep.summary.passedCount },
      { Metric: 'Failed', Value: rep.summary.failedCount },
      { Metric: 'Average Percentage', Value: `${rep.summary.avgPct}%` },
      { Metric: 'Highest Percentage', Value: `${rep.summary.highestPct}%` },
    ]);
    sumWs['!cols'] = [{ wch: 28 }, { wch: 46 }];
    XLSX.utils.book_append_sheet(wb, sumWs, 'Summary');

    const rowsData =
      rep.rows.length > 0
        ? rep.rows.map((r) => ({
            'Admission #': r.admission_number,
            'Student Name': r.student_name,
            'Father Name': r.father_name,
            Class: r.class,
            Exam: r.exam_name,
            'Year / Session': r.session,
            Obtained: r.obtained,
            Total: r.total,
            'Percentage (%)': r.percentage,
            Grade: r.grade,
            Status: r.status,
          }))
        : [{ Info: 'No results found for selected year and class.' }];
    const ws = XLSX.utils.json_to_sheet(rowsData);
    ws['!cols'] = Object.keys(rowsData[0]).map((k) => ({ wch: Math.max(14, k.length + 4) }));
    XLSX.utils.book_append_sheet(wb, ws, 'Yearly Results');
    return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  }

  // Special case 2: Monthly / All-Months Fee Report by Class
  if (mod === 'monthly_fees') {
    const rep = buildMonthlyFeesReport(filters);
    const sumWs = XLSX.utils.json_to_sheet([
      { Metric: 'School Name', Value: rep.meta.schoolName },
      { Metric: 'Report', Value: 'Class-Wise Monthly Fee Collection & Status Report' },
      { Metric: 'Filters', Value: describeFilters(filters) },
      { Metric: 'Total Students', Value: rep.summary.totalStudents },
      { Metric: 'Paid Students', Value: rep.summary.paidStudents },
      { Metric: 'Unpaid Students', Value: rep.summary.unpaidStudents },
      { Metric: 'Total Receipts', Value: rep.summary.totalReceipts },
      { Metric: 'Total Fee Collected (Rs.)', Value: rep.summary.totalCollected },
    ]);
    sumWs['!cols'] = [{ wch: 28 }, { wch: 46 }];
    XLSX.utils.book_append_sheet(wb, sumWs, 'Summary');

    const mWs = XLSX.utils.json_to_sheet(
      rep.monthlySummary.map((m) => ({
        Month: m.month,
        'Paid Receipts': m.paidCount,
        'Unpaid Students': m.unpaidCount,
        'Collected (Rs.)': m.collected,
      }))
    );
    mWs['!cols'] = [{ wch: 20 }, { wch: 16 }, { wch: 18 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, mWs, 'Monthly Breakdown');

    const sData =
      rep.studentRows.length > 0
        ? rep.studentRows.map((r) => ({
            'Admission #': r.admission_number,
            'Student Name': r.student_name,
            'Father Name': r.father_name,
            Class: r.class,
            Section: r.section,
            Phone: r.phone,
            'Months Paid': r.months_paid,
            'Receipt #': r.receipts,
            'Total Paid (Rs.)': r.total_paid,
            Status: r.status,
          }))
        : [{ Info: 'No matching student fee records found.' }];
    const sWs = XLSX.utils.json_to_sheet(sData);
    sWs['!cols'] = Object.keys(sData[0]).map((k) => ({ wch: Math.max(14, k.length + 4) }));
    XLSX.utils.book_append_sheet(wb, sWs, 'Student Fee Status');
    return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  }

  // Special case 3: Fee Paid / Unpaid Report
  if (mod === 'fee_status') {
    const report = buildFeePaidUnpaidReport(filters);
    const summaryRows = [
      { Metric: 'School Name', Value: report.meta.schoolName },
      { Metric: 'Report Type', Value: 'Student Fee Paid vs. Unpaid Status Report' },
      { Metric: 'Filters Applied', Value: describeFilters(filters) },
      { Metric: 'Generated At', Value: report.meta.generatedAt },
      { Metric: 'Total Students Evaluated', Value: report.summary.totalStudents },
      { Metric: 'Paid Students', Value: report.summary.paidCount },
      { Metric: 'Unpaid Students', Value: report.summary.unpaidCount },
      { Metric: 'Total Fee Collected (Rs.)', Value: report.summary.totalCollected },
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary['!cols'] = [{ wch: 30 }, { wch: 48 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    const mapForSheet = (rows: FeeStatusRow[]) =>
      rows.length > 0
        ? rows.map((r) => ({
            'Admission #': r.admission_number,
            'Student Name': r.student_name,
            'Father Name': r.father_name,
            Class: r.class,
            Section: r.section,
            Phone: r.phone,
            'Fee Status': r.fee_status,
            'Amount Paid (Rs.)': r.amount_paid,
            'Receipt #': r.receipt_no,
            'Paid Date': r.paid_date,
            Month: r.month,
            Method: r.payment_method,
          }))
        : [{ Info: 'No matching student fee records found for the selected filters.' }];

    const addSheet = (rows: FeeStatusRow[], name: string) => {
      const sheetData = mapForSheet(rows);
      const ws = XLSX.utils.json_to_sheet(sheetData);
      ws['!cols'] = Object.keys(sheetData[0]).map((k) => ({ wch: Math.max(14, k.length + 4) }));
      XLSX.utils.book_append_sheet(wb, ws, name);
    };

    if (filters.paymentStatus === 'paid') {
      addSheet(report.paidRows, 'Paid Students');
    } else if (filters.paymentStatus === 'unpaid') {
      addSheet(report.unpaidRows, 'Unpaid Students');
    } else {
      addSheet(report.allRows, 'All Students Fee Status');
      addSheet(report.paidRows, 'Paid Students');
      addSheet(report.unpaidRows, 'Unpaid Students');
    }

    return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  }

  // Standard Whole Backup or Single Module Export
  const data = collectFilteredData(filters);
  const titleLabel =
    data.moduleKey === 'all'
      ? 'Whole School Database Backup'
      : `${data.sections[0]?.spec.label || data.moduleKey} Module Export`;

  const summaryRows = [
    { Metric: 'School Name', Value: data.schoolName },
    { Metric: 'Export Scope', Value: titleLabel },
    { Metric: 'Filters Applied', Value: data.filterSummary },
    { Metric: 'Generated At', Value: data.generatedAt },
    { Metric: 'Total Exported Records', Value: data.totalRecords },
    ...(data.moduleKey === 'all' || data.moduleKey === 'fees'
      ? [{ Metric: 'Total Fee Collections (Rs.)', Value: data.financials.totalFeeCollections }]
      : []),
    ...(data.moduleKey === 'all' || data.moduleKey === 'expenses'
      ? [{ Metric: 'Total Expenses (Rs.)', Value: data.financials.totalExpenses }]
      : []),
    ...(data.moduleKey === 'all' || data.moduleKey === 'payroll'
      ? [{ Metric: 'Total Payroll Paid (Rs.)', Value: data.financials.totalPayrollPaid }]
      : []),
    ...(data.moduleKey === 'all'
      ? [{ Metric: 'Net Balance (Rs.)', Value: data.financials.netBalance }]
      : []),
    { Metric: '', Value: '' },
    { Metric: '--- MODULE RECORD COUNTS ---', Value: '' },
    ...data.sections.map((s) => ({ Metric: s.spec.label, Value: s.rows.length })),
  ];

  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 32 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

  for (const { spec, rows } of data.sections) {
    const sheetName = spec.label.replace(/[\\/?*[\]:]/g, '').slice(0, 31);
    const sheetRows = rows.length > 0 ? rows : [{ Info: `No records in ${spec.label} for selected filters` }];
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    const keys = Object.keys(sheetRows[0]);
    ws['!cols'] = keys.map((k) => ({ wch: Math.min(36, Math.max(14, k.length + 4)) }));
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

function buildSpecificStudentReport(filters: ExportFilters) {
  const db = getDb();
  const meta = getSchoolMeta();
  const student = db
    .prepare('SELECT * FROM students WHERE id = ? AND deleted_at IS NULL')
    .get(filters.studentId || '') as Record<string, any> | undefined;

  if (!student) {
    throw new Error('Selected student not found');
  }

  const results = db
    .prepare(
      `SELECT r.*, COALESCE(e.name, 'Examination') AS exam_name, COALESCE(e.session, '') AS exam_session,
              COALESCE(e.date, r.created_at) AS exam_date
       FROM results r
       LEFT JOIN exams e ON e.id = r.exam_id
       WHERE r.student_id = ? AND r.deleted_at IS NULL
       ORDER BY exam_date DESC`
    )
    .all(student.id) as Array<Record<string, any>>;

  const fees = db
    .prepare(
      `SELECT * FROM fees
       WHERE deleted_at IS NULL AND (student_id = ? OR LOWER(student_name) = LOWER(?))
       ORDER BY created_at DESC`
    )
    .all(student.id, student.full_name) as Array<Record<string, any>>;

  const totalFeePaid = fromMinorUnits(
    fees.filter((f) => f.status === 'Paid').reduce((acc, f) => acc + toMinorUnits(f.amount), 0)
  );

  return { meta, student, results, fees, totalFeePaid };
}

export function generatePdfBackupBuffer(filters: ExportFilters = {}): Promise<Buffer> {
  const mod = (filters.module || 'all').toLowerCase();

  // Special case 0: Specific Student Result & Fee PDF
  if (mod === 'student_report') {
    const rep = buildSpecificStudentReport(filters);
    const inc = filters.include || 'both';
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 32, bufferPages: true });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 64;
      const titleMap: Record<string, string> = {
        both: 'STUDENT COMPLETE ACADEMIC RESULT & FEE REPORT',
        results: 'STUDENT EXAMINATION RESULT REPORT',
        fees: 'STUDENT FEE PAYMENT HISTORY REPORT',
      };

      doc.rect(32, 32, pageWidth, 70).fill('#1e1b4b');
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(15).text(rep.meta.schoolName, 46, 44);
      doc
        .fillColor('#c7d2fe')
        .font('Helvetica')
        .fontSize(9.2)
        .text(titleMap[inc] || titleMap.both, 46, 63)
        .text(`Generated: ${new Date(rep.meta.generatedAt).toLocaleString()}  |  ${rep.meta.schoolPhone}`, 46, 77);

      doc.y = 114;
      const infoY = doc.y;
      doc.rect(32, infoY, pageWidth, 62).fillAndStroke('#f8fafc', '#cbd5e1');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9);
      doc.text(`Student Name: ${rep.student.full_name}`, 44, infoY + 10);
      doc.text(`Father's Name: ${rep.student.father_name || '-'}`, 44, infoY + 26);
      doc.text(`Phone: ${rep.student.phone || '-'}`, 44, infoY + 42);

      doc.text(`Admission #: ${rep.student.admission_number || '-'}`, 310, infoY + 10);
      doc.text(`Class / Section: ${rep.student.class || '-'} ${rep.student.section ? '- ' + rep.student.section : ''}`, 310, infoY + 26);
      doc.text(`Total Fee Paid: Rs. ${rep.totalFeePaid.toLocaleString('en-PK')}`, 310, infoY + 42);

      doc.y = infoY + 76;

      // Results Section
      if (inc === 'both' || inc === 'results') {
        doc.fillColor('#1e1b4b').font('Helvetica-Bold').fontSize(11).text(`Examination Results (${rep.results.length})`, 32, doc.y);
        doc.moveDown(0.3);
        const rCols = [
          { label: 'Examination', width: 170 },
          { label: 'Session', width: 85 },
          { label: 'Obtained', width: 65 },
          { label: 'Total', width: 60 },
          { label: '%', width: 55 },
          { label: 'Grade', width: 45 },
          { label: 'Status', width: 50 },
        ];
        const hy = doc.y;
        doc.rect(32, hy, pageWidth, 18).fill('#312e81');
        let x = 36;
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8);
        for (const c of rCols) {
          doc.text(c.label, x, hy + 5, { width: c.width - 4, lineBreak: false });
          x += c.width;
        }
        doc.y = hy + 20;

        if (rep.results.length === 0) {
          doc.fillColor('#64748b').font('Helvetica').fontSize(8.5).text('No examination results recorded for this student yet.', 36, doc.y + 4);
          doc.moveDown(1.2);
        } else {
          rep.results.forEach((r, idx) => {
            if (doc.y > doc.page.height - 50) doc.addPage();
            const ry = doc.y;
            if (idx % 2 === 1) doc.rect(32, ry - 2, pageWidth, 16).fill('#f8fafc');
            const obt = (Number(r.marks) || 0) + (Number(r.practical_marks) || 0);
            const tot = Number(r.total_marks) || 100;
            const pct = tot > 0 ? Math.round((obt / tot) * 1000) / 10 : 0;
            const pass = pct >= 33 && r.grade !== 'F';
            const vals = [r.exam_name, r.exam_session || String(r.exam_date || '').slice(0, 4), obt, tot, `${pct}%`, r.grade || 'F', pass ? 'PASS' : 'FAIL'];
            let rx = 36;
            vals.forEach((v, ci) => {
              doc.fillColor(ci === 6 ? (pass ? '#047857' : '#be123c') : '#1e293b')
                .font(ci >= 5 ? 'Helvetica-Bold' : 'Helvetica')
                .fontSize(8)
                .text(String(v), rx, ry, { width: rCols[ci].width - 4, ellipsis: true, lineBreak: false });
              rx += rCols[ci].width;
            });
            doc.y = ry + 16;
          });
          doc.moveDown(1);
        }
      }

      // Fee History Section
      if (inc === 'both' || inc === 'fees') {
        if (doc.y > doc.page.height - 130) doc.addPage();
        doc.fillColor('#1e1b4b').font('Helvetica-Bold').fontSize(11).text(`Fee Payment History (${rep.fees.length} record(s) — Total Paid: Rs. ${rep.totalFeePaid.toLocaleString('en-PK')})`, 32, doc.y);
        doc.moveDown(0.3);
        const fCols = [
          { label: 'Receipt #', width: 85 },
          { label: 'Month', width: 95 },
          { label: 'Fee Type', width: 120 },
          { label: 'Paid Date', width: 75 },
          { label: 'Method', width: 65 },
          { label: 'Amount (Rs)', width: 55 },
          { label: 'Status', width: 35 },
        ];
        const hy = doc.y;
        doc.rect(32, hy, pageWidth, 18).fill('#312e81');
        let x = 36;
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.8);
        for (const c of fCols) {
          doc.text(c.label, x, hy + 5, { width: c.width - 3, lineBreak: false });
          x += c.width;
        }
        doc.y = hy + 20;

        if (rep.fees.length === 0) {
          doc.fillColor('#be123c').font('Helvetica-Bold').fontSize(8.5).text('No fee payments recorded for this student yet (UNPAID).', 36, doc.y + 4);
        } else {
          rep.fees.forEach((f, idx) => {
            if (doc.y > doc.page.height - 50) doc.addPage();
            const ry = doc.y;
            if (idx % 2 === 1) doc.rect(32, ry - 2, pageWidth, 16).fill('#f8fafc');
            const vals = [
              f.transaction_id || '-',
              f.month || '-',
              f.fee_type || 'Monthly Fee',
              f.paid_date || String(f.created_at || '').slice(0, 10),
              f.payment_method || '-',
              Number(f.amount || 0).toLocaleString('en-PK'),
              f.status || 'Paid',
            ];
            let rx = 36;
            vals.forEach((v, ci) => {
              doc.fillColor(ci === 6 ? (v === 'Paid' ? '#047857' : '#be123c') : '#1e293b')
                .font(ci >= 5 ? 'Helvetica-Bold' : 'Helvetica')
                .fontSize(7.8)
                .text(String(v), rx, ry, { width: fCols[ci].width - 3, ellipsis: true, lineBreak: false });
              rx += fCols[ci].width;
            });
            doc.y = ry + 16;
          });
        }
      }

      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc
          .fillColor('#64748b')
          .font('Helvetica')
          .fontSize(8)
          .text(
            `${rep.meta.schoolName} — Student Record  |  Designed & Developed by Roonjha Developers  |  Page ${i + 1} of ${range.count}`,
            32,
            doc.page.height - 24,
            { width: pageWidth, align: 'center' }
          );
      }
      doc.end();
    });
  }

  // Special case 1: Yearly Students Results PDF
  if (mod === 'yearly_results') {
    const rep = buildYearlyResultsReport(filters);
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 30, bufferPages: true });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 60;
      doc.rect(30, 30, pageWidth, 70).fill('#1e1b4b');
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(15).text(rep.meta.schoolName, 44, 42);
      doc
        .fillColor('#c7d2fe')
        .font('Helvetica')
        .fontSize(9.2)
        .text('YEARLY STUDENT EXAMINATION RESULTS REPORT', 44, 61)
        .text(`${describeFilters(filters)}  |  Generated: ${new Date(rep.meta.generatedAt).toLocaleString()}`, 44, 75);

      doc.y = 112;
      const sy = doc.y;
      doc.rect(30, sy, pageWidth, 42).fillAndStroke('#f8fafc', '#cbd5e1');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9);
      doc.text(`Total Results: ${rep.summary.totalResults}`, 42, sy + 14);
      doc.fillColor('#047857').text(`Passed: ${rep.summary.passedCount}`, 165, sy + 14);
      doc.fillColor('#be123c').text(`Failed: ${rep.summary.failedCount}`, 265, sy + 14);
      doc.fillColor('#1e1b4b').text(`Average: ${rep.summary.avgPct}%`, 365, sy + 14);
      doc.text(`Highest: ${rep.summary.highestPct}%`, 465, sy + 14);
      doc.y = sy + 54;

      const cols = [
        { key: 'admission_number', label: 'Adm #', width: 65 },
        { key: 'student_name', label: 'Student Name', width: 112 },
        { key: 'class', label: 'Class', width: 55 },
        { key: 'exam_name', label: 'Examination', width: 115 },
        { key: 'session', label: 'Year', width: 55 },
        { key: 'obtained', label: 'Obt', width: 35 },
        { key: 'total', label: 'Max', width: 35 },
        { key: 'percentage', label: '%', width: 35 },
        { key: 'grade', label: 'Grd', width: 28 },
      ];

      const drawHeader = () => {
        const hy = doc.y;
        doc.rect(30, hy, pageWidth, 18).fill('#312e81');
        let x = 34;
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.8);
        for (const c of cols) {
          doc.text(c.label, x, hy + 5, { width: c.width - 3, ellipsis: true, lineBreak: false });
          x += c.width;
        }
        doc.y = hy + 20;
      };
      drawHeader();

      if (rep.rows.length === 0) {
        doc.fillColor('#64748b').font('Helvetica').fontSize(9).text('No results found for the selected year and class.', 34, doc.y + 8);
      } else {
        rep.rows.slice(0, 1000).forEach((r, idx) => {
          if (doc.y > doc.page.height - 44) {
            doc.addPage();
            drawHeader();
          }
          const ry = doc.y;
          if (idx % 2 === 1) doc.rect(30, ry - 2, pageWidth, 15).fill('#f8fafc');
          let x = 34;
          for (const c of cols) {
            const val = c.key === 'percentage' ? `${r.percentage}%` : (r as any)[c.key];
            doc.fillColor(c.key === 'grade' && r.status === 'FAIL' ? '#be123c' : '#1e293b')
              .font(c.key === 'grade' ? 'Helvetica-Bold' : 'Helvetica')
              .fontSize(7.6)
              .text(String(val ?? ''), x, ry, { width: c.width - 3, ellipsis: true, lineBreak: false });
            x += c.width;
          }
          doc.y = ry + 15;
        });
      }

      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc
          .fillColor('#64748b')
          .font('Helvetica')
          .fontSize(8)
          .text(
            `${rep.meta.schoolName} — Yearly Results  |  Designed & Developed by Roonjha Developers  |  Page ${i + 1} of ${range.count}`,
            30,
            doc.page.height - 24,
            { width: pageWidth, align: 'center' }
          );
      }
      doc.end();
    });
  }

  // Special case 2: Monthly / All-Months Fee Report by Class PDF
  if (mod === 'monthly_fees') {
    const rep = buildMonthlyFeesReport(filters);
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 30, bufferPages: true });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 60;
      doc.rect(30, 30, pageWidth, 72).fill('#1e1b4b');
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(15).text(rep.meta.schoolName, 44, 42);
      doc
        .fillColor('#c7d2fe')
        .font('Helvetica')
        .fontSize(9)
        .text('CLASS-WISE MONTHLY FEE COLLECTION & PAID/UNPAID REPORT', 44, 61)
        .text(`${describeFilters(filters)}  |  Generated: ${new Date(rep.meta.generatedAt).toLocaleString()}`, 44, 76);

      doc.y = 114;
      const sy = doc.y;
      doc.rect(30, sy, pageWidth, 42).fillAndStroke('#f8fafc', '#cbd5e1');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.8);
      doc.text(`Students: ${rep.summary.totalStudents}`, 42, sy + 14);
      doc.fillColor('#047857').text(`Paid: ${rep.summary.paidStudents}`, 145, sy + 14);
      doc.fillColor('#be123c').text(`Unpaid: ${rep.summary.unpaidStudents}`, 235, sy + 14);
      doc.fillColor('#1e1b4b').text(`Receipts: ${rep.summary.totalReceipts}`, 330, sy + 14);
      doc.text(`Collected: Rs. ${rep.summary.totalCollected.toLocaleString('en-PK')}`, 415, sy + 14);
      doc.y = sy + 54;

      // Monthly Breakdown Table (if more than 1 month selected)
      if (rep.monthlySummary.length > 1) {
        doc.fillColor('#1e1b4b').font('Helvetica-Bold').fontSize(10).text('Month-by-Month Collection Summary', 30, doc.y);
        doc.moveDown(0.3);
        const mCols = [
          { key: 'month', label: 'Month', width: 170 },
          { key: 'paidCount', label: 'Paid Receipts', width: 120 },
          { key: 'unpaidCount', label: 'Unpaid Students', width: 120 },
          { key: 'collected', label: 'Total Collected (Rs.)', width: 125 },
        ];
        const hy = doc.y;
        doc.rect(30, hy, pageWidth, 16).fill('#312e81');
        let mx = 34;
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.8);
        for (const c of mCols) {
          doc.text(c.label, mx, hy + 4, { width: c.width - 4, lineBreak: false });
          mx += c.width;
        }
        doc.y = hy + 18;
        rep.monthlySummary.forEach((m, idx) => {
          const ry = doc.y;
          if (idx % 2 === 1) doc.rect(30, ry - 1, pageWidth, 14).fill('#f8fafc');
          let x = 34;
          doc.fillColor('#1e293b').font('Helvetica').fontSize(7.8);
          doc.text(m.month, x, ry, { width: 166, lineBreak: false });
          x += 170;
          doc.text(String(m.paidCount), x, ry, { width: 116, lineBreak: false });
          x += 120;
          doc.text(String(m.unpaidCount), x, ry, { width: 116, lineBreak: false });
          x += 120;
          doc.font('Helvetica-Bold').text(`Rs. ${m.collected.toLocaleString('en-PK')}`, x, ry, { width: 120, lineBreak: false });
          doc.y = ry + 14;
        });
        doc.moveDown(0.8);
      }

      doc.fillColor('#1e1b4b').font('Helvetica-Bold').fontSize(10).text(`Student Fee List (${rep.studentRows.length} students)`, 30, doc.y);
      doc.moveDown(0.3);

      const cols = [
        { key: 'admission_number', label: 'Adm #', width: 65 },
        { key: 'student_name', label: 'Student Name', width: 110 },
        { key: 'class', label: 'Class', width: 55 },
        { key: 'phone', label: 'Phone', width: 72 },
        { key: 'months_paid', label: 'Month(s) Paid', width: 95 },
        { key: 'receipts', label: 'Receipt #', width: 60 },
        { key: 'total_paid', label: 'Paid (Rs)', width: 45 },
        { key: 'status', label: 'Status', width: 35 },
      ];

      const drawHeader = () => {
        const hy = doc.y;
        doc.rect(30, hy, pageWidth, 18).fill('#312e81');
        let x = 34;
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.6);
        for (const c of cols) {
          doc.text(c.label, x, hy + 5, { width: c.width - 3, ellipsis: true, lineBreak: false });
          x += c.width;
        }
        doc.y = hy + 20;
      };
      drawHeader();

      rep.studentRows.slice(0, 1000).forEach((r, idx) => {
        if (doc.y > doc.page.height - 44) {
          doc.addPage();
          drawHeader();
        }
        const ry = doc.y;
        if (idx % 2 === 1) doc.rect(30, ry - 2, pageWidth, 15).fill('#f8fafc');
        let x = 34;
        for (const c of cols) {
          const val = (r as any)[c.key];
          if (c.key === 'status') {
            doc.fillColor(val === 'Paid' ? '#047857' : '#be123c').font('Helvetica-Bold').fontSize(7.5);
          } else {
            doc.fillColor('#1e293b').font('Helvetica').fontSize(7.5);
          }
          doc.text(String(val ?? ''), x, ry, { width: c.width - 3, ellipsis: true, lineBreak: false });
          x += c.width;
        }
        doc.y = ry + 15;
      });

      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc
          .fillColor('#64748b')
          .font('Helvetica')
          .fontSize(8)
          .text(
            `${rep.meta.schoolName} — Monthly Fee Report  |  Designed & Developed by Roonjha Developers  |  Page ${i + 1} of ${range.count}`,
            30,
            doc.page.height - 24,
            { width: pageWidth, align: 'center' }
          );
      }
      doc.end();
    });
  }

  // Special case 3: Fee Paid vs. Unpaid PDF Report
  if (mod === 'fee_status') {
    const report = buildFeePaidUnpaidReport(filters);
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 30,
        bufferPages: true,
        info: {
          Title: `${report.meta.schoolName} - Fee Paid & Unpaid Report`,
          Author: report.meta.schoolName,
        },
      });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 60;
      doc.rect(30, 30, pageWidth, 72).fill('#1e1b4b');
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(15).text(report.meta.schoolName, 44, 42);
      doc
        .fillColor('#c7d2fe')
        .font('Helvetica')
        .fontSize(9.5)
        .text('STUDENT FEE PAID / UNPAID STATUS REPORT', 44, 62)
        .text(`${describeFilters(filters)}  |  Generated: ${new Date(report.meta.generatedAt).toLocaleString()}`, 44, 77);

      doc.y = 114;
      const sy = doc.y;
      doc.rect(30, sy, pageWidth, 46).fillAndStroke('#f8fafc', '#cbd5e1');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9);
      doc.text(`Total Students: ${report.summary.totalStudents}`, 42, sy + 10);
      doc.fillColor('#047857').text(`Paid: ${report.summary.paidCount}`, 175, sy + 10);
      doc.fillColor('#be123c').text(`Unpaid: ${report.summary.unpaidCount}`, 285, sy + 10);
      doc
        .fillColor('#1e1b4b')
        .text(`Total Collected: Rs. ${report.summary.totalCollected.toLocaleString('en-PK')}`, 395, sy + 10);
      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(8)
        .text(`Showing ${report.filteredRows.length} student(s) matching current filters`, 42, sy + 28);

      doc.y = sy + 60;

      const cols = [
        { key: 'admission_number', label: 'Adm #', width: 65 },
        { key: 'student_name', label: 'Student Name', width: 115 },
        { key: 'father_name', label: 'Father Name', width: 95 },
        { key: 'class', label: 'Class', width: 58 },
        { key: 'phone', label: 'Phone', width: 72 },
        { key: 'fee_status', label: 'Status', width: 48 },
        { key: 'amount_paid', label: 'Paid (Rs)', width: 52 },
        { key: 'paid_date', label: 'Date', width: 30 },
      ];

      const drawHeader = () => {
        const hy = doc.y;
        doc.rect(30, hy, pageWidth, 18).fill('#312e81');
        let x = 34;
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.8);
        for (const c of cols) {
          doc.text(c.label, x, hy + 5, { width: c.width - 3, ellipsis: true, lineBreak: false });
          x += c.width;
        }
        doc.y = hy + 20;
      };

      drawHeader();

      if (report.filteredRows.length === 0) {
        doc.fillColor('#64748b').font('Helvetica').fontSize(9).text('No matching students found for the selected filters.', 34, doc.y + 8);
      } else {
        const rowsToPrint = report.filteredRows.slice(0, 1000);
        rowsToPrint.forEach((r, idx) => {
          if (doc.y > doc.page.height - 44) {
            doc.addPage();
            drawHeader();
          }
          const ry = doc.y;
          if (idx % 2 === 1) {
            doc.rect(30, ry - 2, pageWidth, 15).fill('#f8fafc');
          }
          let x = 34;
          for (const c of cols) {
            const val = (r as any)[c.key];
            if (c.key === 'fee_status') {
              doc.fillColor(val === 'Paid' ? '#047857' : '#be123c').font('Helvetica-Bold').fontSize(7.6);
            } else {
              doc.fillColor('#1e293b').font('Helvetica').fontSize(7.6);
            }
            doc.text(String(val ?? ''), x, ry, { width: c.width - 3, ellipsis: true, lineBreak: false });
            x += c.width;
          }
          doc.y = ry + 15;
        });
      }

      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc
          .fillColor('#64748b')
          .font('Helvetica')
          .fontSize(8)
          .text(`${report.meta.schoolName} — Fee Paid/Unpaid Report  |  Page ${i + 1} of ${range.count}`, 30, doc.page.height - 24, {
            width: pageWidth,
            align: 'center',
          });
      }
      doc.end();
    });
  }

  // Standard Whole Backup or Single Module PDF
  const data = collectFilteredData(filters);
  const subtitle =
    data.moduleKey === 'all'
      ? 'COMPLETE SCHOOL DATABASE BACKUP REPORT'
      : `${(data.sections[0]?.spec.label || data.moduleKey).toUpperCase()} — FILTERED DATA EXPORT`;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 32,
      bufferPages: true,
      info: {
        Title: `${data.schoolName} - ${subtitle}`,
        Author: data.schoolName,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 64;

    doc.rect(32, 32, pageWidth, 74).fill('#1e1b4b');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(15).text(data.schoolName, 46, 43);
    doc
      .fillColor('#c7d2fe')
      .font('Helvetica')
      .fontSize(9)
      .text(subtitle, 46, 62)
      .text(`${data.filterSummary}  |  Generated: ${new Date(data.generatedAt).toLocaleString()}`, 46, 77);

    doc.y = 118;

    const summaryY = doc.y;
    doc.rect(32, summaryY, pageWidth, 56).fillAndStroke('#f8fafc', '#cbd5e1');
    doc.fillColor('#334155').font('Helvetica-Bold').fontSize(9);
    doc.text(`Total Exported Records: ${data.totalRecords.toLocaleString()}`, 44, summaryY + 12);
    doc.text(`Fee Collections: Rs. ${data.financials.totalFeeCollections.toLocaleString('en-PK')}`, 44, summaryY + 30);
    doc.text(`Expenses: Rs. ${data.financials.totalExpenses.toLocaleString('en-PK')}`, 300, summaryY + 12);
    doc.text(`Net Balance: Rs. ${data.financials.netBalance.toLocaleString('en-PK')}`, 300, summaryY + 30);

    doc.y = summaryY + 70;

    if (data.moduleKey === 'all') {
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(11).text('Module Record Counts', 32, doc.y);
      doc.moveDown(0.4);
      const colW = pageWidth / 3;
      let gridY = doc.y;
      data.sections.forEach((s, idx) => {
        const col = idx % 3;
        const x = 32 + col * colW;
        if (col === 0 && idx > 0) gridY += 15;
        if (gridY > doc.page.height - 60) {
          doc.addPage();
          gridY = 40;
        }
        doc.fillColor('#334155').font('Helvetica').fontSize(8.5).text(`${s.spec.label}: `, x, gridY, { continued: true });
        doc.font('Helvetica-Bold').fillColor('#1e1b4b').text(String(s.rows.length));
      });
      doc.y = gridY + 22;
    }

    for (const { spec, rows } of data.sections) {
      if (data.moduleKey === 'all' && rows.length === 0) continue;

      if (doc.y > doc.page.height - 110) {
        doc.addPage();
      }

      doc
        .fillColor('#1e1b4b')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(`${spec.label} (${rows.length.toLocaleString()} records)`, 32, doc.y);
      doc.moveDown(0.3);

      const drawHeader = () => {
        const hy = doc.y;
        doc.rect(32, hy, pageWidth, 18).fill('#312e81');
        let x = 36;
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8);
        for (const c of spec.pdfCols) {
          doc.text(c.header, x, hy + 5, { width: c.width - 4, ellipsis: true, lineBreak: false });
          x += c.width;
        }
        doc.y = hy + 20;
      };

      drawHeader();

      if (rows.length === 0) {
        doc.fillColor('#64748b').font('Helvetica').fontSize(8.5).text(`No records found in ${spec.label} for the selected filters.`, 36, doc.y + 6);
        doc.moveDown(1);
        continue;
      }

      const displayRows = rows.slice(0, 500);
      displayRows.forEach((row, rIdx) => {
        if (doc.y > doc.page.height - 46) {
          doc.addPage();
          drawHeader();
        }
        const ry = doc.y;
        if (rIdx % 2 === 1) {
          doc.rect(32, ry - 2, pageWidth, 15).fill('#f8fafc');
        }
        let x = 36;
        doc.fillColor('#1e293b').font('Helvetica').fontSize(7.8);
        for (const c of spec.pdfCols) {
          let val = row[c.col];
          if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
            val = val.slice(0, 10);
          }
          doc.text(String(val ?? ''), x, ry, { width: c.width - 4, ellipsis: true, lineBreak: false });
          x += c.width;
        }
        doc.y = ry + 15;
      });

      if (rows.length > 500) {
        doc
          .fillColor('#64748b')
          .font('Helvetica-Oblique')
          .fontSize(8)
          .text(`... ${rows.length - 500} additional rows omitted from PDF (use Excel .xlsx for full dataset).`, 32, doc.y + 2);
        doc.moveDown(0.6);
      } else {
        doc.moveDown(0.8);
      }
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(8)
        .text(`${data.schoolName} — Confidential Backup  |  Page ${i + 1} of ${range.count}`, 32, doc.page.height - 24, {
          width: pageWidth,
          align: 'center',
        });
    }

    doc.end();
  });
}
