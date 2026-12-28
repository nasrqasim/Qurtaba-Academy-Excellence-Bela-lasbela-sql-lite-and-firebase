/**
 * Serializers that map SQLite snake_case rows to the exact camelCase API shape
 * expected by all existing Qurtaba Academy frontend pages (including `_id` and `id`).
 */

function parseJsonArray<T = unknown>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function serializeUser(row: Record<string, any>, includePassword = false) {
  if (!row) return null;
  const obj: Record<string, any> = {
    _id: row.id,
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    username: row.username || '',
    role: row.role,
    profileImage: row.profile_image || '',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
  if (includePassword) obj.password = row.password;
  return obj;
}

export function serializeStudent(row: Record<string, any>, includePassword = false) {
  if (!row) return null;
  const obj: Record<string, any> = {
    _id: row.id,
    id: row.id,
    admissionNumber: row.admission_number || '',
    fullName: row.full_name,
    fatherName: row.father_name || '',
    fatherPhone: row.father_phone || '',
    fatherOccupation: row.father_occupation || '',
    motherName: row.mother_name || '',
    cnic: row.cnic || '',
    dob: row.dob || null,
    gender: row.gender || '',
    address: row.address || '',
    phone: row.phone || '',
    email: row.email || '',
    program: row.program || '',
    class: row.class || '',
    section: row.section || '',
    status: row.status || 'Active',
    image: row.image || '',
    documents: parseJsonArray<string>(row.documents_json),
    admissionDate: row.admission_date || row.created_at,
    previousSchool: row.previous_school || '',
    previousClass: row.previous_class || '',
    previousMarks: row.previous_marks || '',
    username: row.username || '',
    loginEnabled: Boolean(row.login_enabled),
    isVerified: Boolean(row.is_verified),
    verificationId: row.verification_id || undefined,
    verificationDate: row.verification_date || undefined,
    verificationStatus: row.verification_status || 'enrolled',
    passingYear: row.passing_year || undefined,
    certificateNumber: row.certificate_number || undefined,
    verificationRemarks: row.verification_remarks || undefined,
    verifiedBy: row.verified_by || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
  if (includePassword) obj.password = row.password;
  return obj;
}

export function serializeAdmission(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    fullName: row.full_name,
    fatherName: row.father_name || '',
    motherName: row.mother_name || '',
    cnic: row.cnic || '',
    dob: row.dob || null,
    gender: row.gender || '',
    address: row.address || '',
    phone: row.phone || '',
    email: row.email || '',
    previousSchool: row.previous_school || '',
    appliedProgram: row.applied_program || '',
    appliedClass: row.applied_class || '',
    image: row.image || '',
    documents: parseJsonArray<string>(row.documents_json),
    status: row.status || 'Pending',
    appliedDate: row.applied_date || row.created_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeStaff(row: Record<string, any>, includePassword = false) {
  if (!row) return null;
  const obj: Record<string, any> = {
    _id: row.id,
    id: row.id,
    fullName: row.full_name,
    cnic: row.cnic || '',
    email: row.email,
    phone: row.phone || '',
    department: row.department,
    designation: row.designation,
    joiningDate: row.joining_date,
    salary: Number(row.salary) || 0,
    status: row.status || 'Active',
    empId: row.emp_id,
    username: row.username || '',
    loginEnabled: Boolean(row.login_enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
  if (includePassword) obj.password = row.password;
  return obj;
}

export function serializeClass(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    name: row.name,
    section: row.section || '',
    teacher: row.teacher || '',
    capacity: row.capacity ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeSubject(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    name: row.name,
    code: row.code,
    type: row.type || 'Compulsory',
    class: row.class || 'All Classes',
    description: row.description || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeFee(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    studentId: row.student_id || null,
    studentName: row.student_name,
    studentClass: row.student_class,
    studentSection: row.student_section || '',
    amount: Number(row.amount) || 0,
    discount: Number(row.discount) || 0,
    advanceAmount: Number(row.advance_amount) || 0,
    month: row.month,
    paidDate: row.paid_date || '',
    paymentMethod: row.payment_method,
    status: row.status || 'Paid',
    transactionId: row.transaction_id,
    collector: row.collector || '',
    feeType: row.fee_type || 'Monthly Fee',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeAttendance(row: Record<string, any>) {
  if (!row) return null;
  const studentPopulated =
    row.student_full_name !== undefined
      ? {
          _id: row.student_id,
          id: row.student_id,
          fullName: row.student_full_name,
          admissionNumber: row.student_admission_number || '',
          class: row.student_class || row.class,
          section: row.student_section || '',
        }
      : row.student_id;

  return {
    _id: row.id,
    id: row.id,
    studentId: studentPopulated,
    class: row.class,
    date: row.date,
    status: row.status,
    remarks: row.remarks || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeExam(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    name: row.name,
    session: row.session || '2024 - 2025',
    class: row.class,
    subject: row.subject,
    date: row.date,
    time: row.time || '09:00 AM',
    duration: Number(row.duration) || 180,
    totalMarks: Number(row.total_marks) || 100,
    passingMarks: Number(row.passing_marks) || 33,
    description: row.description || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeResult(row: Record<string, any>) {
  if (!row) return null;
  const studentPopulated =
    row.student_full_name !== undefined
      ? {
          _id: row.student_id,
          id: row.student_id,
          fullName: row.student_full_name,
          admissionNumber: row.student_admission_number || '',
          class: row.student_class || '',
          section: row.student_section || '',
          fatherName: row.student_father_name || '',
        }
      : row.student_id;

  const examPopulated =
    row.exam_name !== undefined
      ? {
          _id: row.exam_id,
          id: row.exam_id,
          name: row.exam_name,
          session: row.exam_session || '',
          class: row.exam_class || '',
          subject: row.exam_subject || '',
          date: row.exam_date || '',
          totalMarks: Number(row.exam_total_marks) || 100,
        }
      : row.exam_id;

  return {
    _id: row.id,
    id: row.id,
    studentId: studentPopulated,
    examId: examPopulated,
    subjects: parseJsonArray<{ name: string; obtained: number; total: number; grade: string }>(
      row.subjects_json
    ),
    marks: Number(row.marks) || 0,
    practicalMarks: Number(row.practical_marks) || 0,
    totalMarks: Number(row.total_marks) || 100,
    grade: row.grade || 'F',
    remarks: row.remarks || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeAssignment(row: Record<string, any>) {
  if (!row) return null;
  const teacherPopulated =
    row.teacher_full_name !== undefined
      ? { _id: row.teacher_id, id: row.teacher_id, fullName: row.teacher_full_name }
      : row.teacher_id;
  return {
    _id: row.id,
    id: row.id,
    title: row.title,
    class: row.class,
    subject: row.subject,
    dueDate: row.due_date,
    description: row.description || '',
    fileUrl: row.file_url || '',
    teacherId: teacherPopulated,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeTimetable(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    class: row.class,
    day: row.day,
    subject: row.subject,
    teacher: row.teacher,
    startTime: row.start_time,
    endTime: row.end_time,
    room: row.room || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializePayroll(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    month: row.month,
    basicSalary: Number(row.basic_salary) || 0,
    bonus: Number(row.bonus) || 0,
    deductions: Number(row.deductions) || 0,
    netPay: Number(row.net_pay) || 0,
    paymentDate: row.payment_date || null,
    status: row.status || 'Pending',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeExpense(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    title: row.title,
    amount: Number(row.amount) || 0,
    date: row.date,
    category: row.category,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeProgram(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    name: row.name,
    description: row.description || '',
    duration: row.duration || '',
    fee: row.fee ?? null,
    image: row.image || '',
    status: row.status || 'Active',
    showOnPublic: Boolean(row.show_on_public),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeFacility(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    title: row.title,
    description: row.description || '',
    image: row.image || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeActivity(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    title: row.title,
    description: row.description || '',
    image: row.image || '',
    category: row.category,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeAchievement(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    title: row.title,
    studentName: row.student_name || '',
    category: row.category || 'Academic',
    date: row.date || '',
    description: row.description || '',
    image: row.image || '',
    showOnPublic: Boolean(row.show_on_public),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeNotification(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    title: row.title,
    message: row.message,
    type: row.type || 'General',
    targetGroup: row.target_group || 'All',
    date: row.date || '',
    priority: Boolean(row.priority),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeContactMessage(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    subject: row.subject,
    message: row.message,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeRolePermission(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    role: row.role,
    permissions: parseJsonArray<string>(row.permissions_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}

export function serializeSystemSettings(row: Record<string, any>) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    schoolName: row.school_name,
    schoolLogo: row.school_logo,
    schoolEmail: row.school_email,
    phone: row.phone,
    address: row.address,
    footerText: row.footer_text,
    themeColor: row.theme_color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
    syncStatus: row.sync_status,
  };
}
