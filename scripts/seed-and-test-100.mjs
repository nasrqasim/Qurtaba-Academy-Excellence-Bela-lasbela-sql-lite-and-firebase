/**
 * Live End-to-End Seed & Verification Script against http://127.0.0.1:3003
 * - Adds 10 Classes & 6 Subjects
 * - Adds 10 Staff members (7 Teachers + 3 Support Staff) + Payroll
 * - Adds 100 Students across Classes 1-10
 * - Populates Admissions, Attendance, Fees (75 Paid / 25 Unpaid), Exams, Results,
 *   Assignments, Timetable, Expenses, Programs, Facilities, Activities, Notifications
 * - Edits Student #1 across every student-linked module (Profile, Verification, Fee, Attendance, Result, Portal Login)
 * - Deletes Student #100 via API (leaving 99 active students)
 * - Verifies Dashboard Stats, Growth, Transactions, Sync Queue, and Excel/PDF Exports
 */
const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3003';

const FIRST_NAMES = [
  'Ahmed', 'Bilal', 'Usman', 'Hamza', 'Zain', 'Ali', 'Hassan', 'Hussain', 'Saad', 'Tariq',
  'Ayesha', 'Fatima', 'Zainab', 'Maryam', 'Hira', 'Sana', 'Amina', 'Khadija', 'Noor', 'Iqra',
  'Farhan', 'Kamran', 'Imran', 'Salman', 'Danish', 'Adnan', 'Rehan', 'Junaid', 'Waqas', 'Yasir',
  'Rabia', 'Mahnoor', 'Aliza', 'Laiba', 'Areeba', 'Bushra', 'Sidra', 'Nadia', 'Sadia', 'Fiza',
];
const LAST_NAMES = [
  'Khan', 'Baloch', 'Roonjha', 'Mengal', 'Jamali', 'Lasi', 'Ahmed', 'Raza', 'Siddiqui', 'Malik',
  'Qureshi', 'Sheikh', 'Shah', 'Bhatti', 'Chaudhry', 'Mirza', 'Javed', 'Iqbal', 'Farooq', 'Hussain',
];

async function api(path, options = {}, token = '') {
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(`${options.method || 'GET'} ${path} failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function run() {
  // 1. Login as Super Admin
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@qurtaba.edu.pk', password: 'admin123' }),
  });
  const token = login.token;
  console.log('1. Authenticated as:', login.user.name, `(${login.user.role})`);

  // 2. Add 10 Staff Members (7 Academic Teachers + 3 Non-Academic Staff)
  const staffSpecs = [
    { fullName: 'Prof. Abdul Ghaffar Baloch', department: 'Academic', designation: 'Senior Mathematics Teacher', salary: 55000 },
    { fullName: 'Ms. Shumaila Roonjha', department: 'Academic', designation: 'English Lecturer', salary: 48000 },
    { fullName: 'Mr. Tariq Mehmood Lasi', department: 'Academic', designation: 'Physics & Science Teacher', salary: 50000 },
    { fullName: 'Ms. Farzana Mengal', department: 'Academic', designation: 'Urdu & Islamiat Teacher', salary: 45000 },
    { fullName: 'Mr. Sajjad Ali Jamali', department: 'Academic', designation: 'Computer Science Teacher', salary: 52000 },
    { fullName: 'Ms. Rubina Qureshi', department: 'Academic', designation: 'Primary Wing Coordinator', salary: 46000 },
    { fullName: 'Mr. Nadeem Ahmed Shah', department: 'Academic', designation: 'Chemistry & Biology Teacher', salary: 49000 },
    { fullName: 'Mr. Ghulam Rasool', department: 'Administration', designation: 'Accounts & Fee Officer', salary: 42000 },
    { fullName: 'Mr. Muhammad Hanif', department: 'Administration', designation: 'Office Clerk & Admissions', salary: 35000 },
    { fullName: 'Mr. Allah Bux', department: 'Support', designation: 'Campus Supervisor', salary: 28000 },
  ];

  const createdStaff = [];
  const tsTag = Date.now().toString().slice(-4);
  for (let i = 0; i < staffSpecs.length; i++) {
    const s = staffSpecs[i];
    const slug = s.fullName.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '');
    const st = await api(
      '/api/staff',
      {
        method: 'POST',
        body: JSON.stringify({
          ...s,
          email: `${slug}.${tsTag}@qurtaba.edu.pk`,
          phone: `0331249${String(1000 + i).slice(-4)}`,
          cnic: `51401-${String(1000000 + i).slice(-7)}-${(i % 9) + 1}`,
          joiningDate: '2025-08-01',
          empId: `EMP-2026-${tsTag}-${String(i + 1).padStart(2, '0')}`,
          status: 'Active',
        }),
      },
      token
    );
    createdStaff.push(st);
  }
  console.log(`2. Added ${createdStaff.length} staff members (7 Teachers, 3 Staff).`);

  // 3. Add 10 Classes (Class 1 to Class 10)
  const classNames = ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
  const existingClasses = await api('/api/classes', {}, token);
  const existingClassSet = new Set((existingClasses || []).map((c) => `${c.name}|${c.section || ''}`));
  let classesAdded = 0;
  for (let i = 0; i < classNames.length; i++) {
    const teacher = createdStaff[i % 7].fullName;
    if (!existingClassSet.has(`${classNames[i]}|A`)) {
      await api(
        '/api/classes',
        {
          method: 'POST',
          body: JSON.stringify({ name: classNames[i], section: 'A', teacher, capacity: 35 }),
        },
        token
      );
      classesAdded++;
    }
  }
  console.log(`3. Classes ready (${classesAdded} newly added).`);

  // 4. Add Subjects
  const subjectSpecs = [
    { name: 'Mathematics', code: `MATH-${tsTag}`, type: 'Compulsory', class: 'All Classes' },
    { name: 'English', code: `ENG-${tsTag}`, type: 'Compulsory', class: 'All Classes' },
    { name: 'General Science', code: `SCI-${tsTag}`, type: 'Compulsory', class: 'All Classes' },
    { name: 'Urdu', code: `URD-${tsTag}`, type: 'Compulsory', class: 'All Classes' },
    { name: 'Islamiat', code: `ISL-${tsTag}`, type: 'Compulsory', class: 'All Classes' },
    { name: 'Computer Science', code: `CS-${tsTag}`, type: 'Elective', class: 'Class 10' },
  ];
  for (const sub of subjectSpecs) {
    await api('/api/subjects', { method: 'POST', body: JSON.stringify(sub) }, token);
  }
  console.log(`4. Added ${subjectSpecs.length} subjects.`);

  // 5. Add 100 Students
  const createdStudents = [];
  for (let i = 1; i <= 100; i++) {
    const fn = FIRST_NAMES[(i - 1) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 3) % LAST_NAMES.length];
    const fatherFn = FIRST_NAMES[(i * 7) % FIRST_NAMES.length];
    const cls = classNames[(i - 1) % classNames.length];
    const section = i % 2 === 0 ? 'B' : 'A';
    const gender = (i - 1) % FIRST_NAMES.length >= 10 && (i - 1) % FIRST_NAMES.length < 20 ? 'Female' : 'Male';

    const res = await api(
      '/api/students',
      {
        method: 'POST',
        body: JSON.stringify({
          admissionNumber: `QAE-${tsTag}-${String(i).padStart(3, '0')}`,
          fullName: `${fn} ${ln} ${i}`,
          fatherName: `${fatherFn} ${ln}`,
          fatherPhone: `0300${String(2000000 + i).slice(-7)}`,
          phone: `0331${String(3000000 + i).slice(-7)}`,
          email: `student${i}.${tsTag}@qurtaba.edu.pk`,
          cnic: `51401-${String(2000000 + i).slice(-7)}-${(i % 9) + 1}`,
          gender,
          dob: `${2010 + (i % 8)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
          address: `Mohalla Block ${section}, Bela, Lasbela`,
          program: i % 10 >= 8 ? 'Matriculation Science' : 'Regular Schooling',
          class: cls,
          section,
          status: 'Active',
        }),
      },
      token
    );
    createdStudents.push(res.student);
  }
  console.log(`5. Added ${createdStudents.length} students.`);

  // 6. Populate Attendance for all 100 students (today)
  const todayStr = new Date().toISOString().slice(0, 10);
  const attBatch = createdStudents.map((s, idx) => ({
    studentId: s._id,
    class: s.class,
    date: todayStr,
    status: idx % 12 === 0 ? 'Absent' : idx % 15 === 0 ? 'Leave' : 'Present',
    remarks: idx % 12 === 0 ? 'Uninformed absence' : '',
  }));
  await api('/api/attendance', { method: 'POST', body: JSON.stringify(attBatch) }, token);
  console.log(`6. Marked attendance for ${attBatch.length} students.`);

  // 7. Collect Fees for 75 of the 100 students (leaving 25 Unpaid so Paid/Unpaid report is meaningful!)
  const createdFees = [];
  for (let i = 0; i < 75; i++) {
    const s = createdStudents[i];
    const fee = await api(
      '/api/fees',
      {
        method: 'POST',
        body: JSON.stringify({
          studentId: s._id,
          studentName: s.fullName,
          studentClass: s.class,
          studentSection: s.section,
          amount: 2500 + (i % 4) * 500,
          month: 'December 2026',
          paidDate: todayStr,
          paymentMethod: i % 3 === 0 ? 'Bank Transfer' : 'Cash',
          status: 'Paid',
          collector: 'Accounts Officer',
          feeType: 'Monthly Tuition Fee',
        }),
      },
      token
    );
    createdFees.push(fee);
  }
  console.log(`7. Collected fees for ${createdFees.length} students (25 students intentionally unpaid).`);

  // 8. Create Exam & Results for first 20 students
  const examRes = await api(
    '/api/exams',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Annual Term Exam 2026 (${tsTag})`,
        session: '2026 - 2027',
        class: 'Class 1',
        subject: 'Mathematics',
        date: todayStr,
        time: '09:00 AM',
        duration: 180,
        totalMarks: 100,
        passingMarks: 33,
      }),
    },
    token
  );
  const examId = examRes.exam._id;
  const resultBatch = createdStudents.slice(0, 20).map((s, idx) => ({
    studentId: s._id,
    examId,
    subject: 'Mathematics',
    obtainedMarks: 55 + ((idx * 7) % 44),
    totalMarks: 100,
    remarks: 'Good performance',
  }));
  await api('/api/results', { method: 'POST', body: JSON.stringify(resultBatch) }, token);
  console.log(`8. Created exam and saved ${resultBatch.length} student results.`);

  // 9. Payroll for all 10 Staff
  for (let i = 0; i < createdStaff.length; i++) {
    const st = createdStaff[i];
    await api(
      '/api/payroll',
      {
        method: 'POST',
        body: JSON.stringify({
          employeeId: st.empId,
          employeeName: st.fullName,
          month: 'December 2026',
          basicSalary: st.salary,
          bonus: i < 3 ? 2000 : 0,
          deductions: 0,
          paymentDate: todayStr,
          status: i < 8 ? 'Paid' : 'Pending',
        }),
      },
      token
    );
  }
  console.log(`9. Generated payroll for ${createdStaff.length} staff members.`);

  // 10. Admissions, Assignments, Timetable, Expenses, Programs, Facilities, Activities, Notifications
  await api(
    '/api/admissions',
    {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Zohaib Ali Lasi',
        fatherName: 'Muhammad Ali Lasi',
        phone: '03331234567',
        address: 'Main Bazaar, Bela',
        appliedClass: 'Class 5',
        appliedProgram: 'Regular Schooling',
      }),
    },
    token
  );
  await api(
    '/api/assignments',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Chapter 4 Algebra Practice Sheet',
        class: 'Class 1',
        subject: 'Mathematics',
        dueDate: '2027-01-10',
        description: 'Complete exercises 4.1 and 4.2 in notebook.',
        teacherId: createdStaff[0]._id,
      }),
    },
    token
  );
  await api(
    '/api/timetable',
    {
      method: 'POST',
      body: JSON.stringify({
        class: 'Class 1',
        day: 'Monday',
        subject: 'Mathematics',
        teacher: createdStaff[0].fullName,
        startTime: '08:00',
        endTime: '08:45',
        room: 'Room 101',
      }),
    },
    token
  );
  const expenseItems = [
    { title: 'Monthly Electricity & Generator Fuel', amount: 28500, date: todayStr, category: 'Utilities' },
    { title: 'Science Lab Chemicals & Supplies', amount: 14200, date: todayStr, category: 'Academic' },
    { title: 'Campus Printing & Exam Stationery', amount: 9800, date: todayStr, category: 'Stationery' },
  ];
  for (const e of expenseItems) {
    await api('/api/expenses', { method: 'POST', body: JSON.stringify(e) }, token);
  }
  await api(
    '/api/notifications',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Winter Vacation & Annual Exam Schedule',
        message: 'Annual Term Examinations commence next week. Please ensure all monthly fees are cleared.',
        type: 'Academic',
        targetGroup: 'All',
        date: todayStr,
        priority: true,
      }),
    },
    token
  );
  await api(
    '/api/activities',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Annual Science & Innovation Exhibition 2026',
        description: 'Students showcased robotics, solar models, and environmental science projects.',
        category: 'Events',
        image: 'campus_life.png',
      }),
    },
    token
  );
  console.log('10. Populated Admissions, Assignments, Timetable, Expenses, Notifications, and Activities.');

  // =========================================================================
  // 11. EDIT ONE STUDENT'S DATA ACROSS EVERY MODULE (Student #1)
  // =========================================================================
  const targetStudent = createdStudents[0];
  const targetFee = createdFees[0];

  // 11a. Edit Student Profile
  const editedProfile = await api(
    `/api/students/${targetStudent._id}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: `${targetStudent.fullName} (Edited)`,
        phone: '03319998877',
        address: 'Updated Street 5, Near AC Office, Bela',
      }),
    },
    token
  );

  // 11b. Verify Student (Verification Module)
  const verifiedStudent = await api(
    `/api/students/${targetStudent._id}/verify`,
    {
      method: 'PUT',
      body: JSON.stringify({
        action: 'verify',
        verificationStatus: 'enrolled',
        verificationRemarks: 'Verified during full system QA test',
      }),
    },
    token
  );

  // 11c. Edit Student Fee Record
  const editedFee = await api(
    `/api/fees/${targetFee._id}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        studentName: editedProfile.student.fullName,
        amount: 3200,
        paymentMethod: 'Bank Transfer',
        feeType: 'Monthly Tuition + Lab Fee (Edited)',
      }),
    },
    token
  );

  // 11d. Edit Student Attendance
  const editedAtt = await api(
    '/api/attendance',
    {
      method: 'POST',
      body: JSON.stringify([
        {
          studentId: targetStudent._id,
          class: targetStudent.class,
          date: todayStr,
          status: 'Leave',
          remarks: 'Updated to Approved Medical Leave (Edited)',
        },
      ]),
    },
    token
  );

  // 11e. Edit Student Exam Result
  const editedResult = await api(
    '/api/results',
    {
      method: 'POST',
      body: JSON.stringify({
        studentId: targetStudent._id,
        examId,
        subject: 'Mathematics',
        obtainedMarks: 95,
        totalMarks: 100,
        remarks: 'Re-checked & Updated to A+ (Edited)',
      }),
    },
    token
  );

  // 11f. Edit Student Portal Login Credentials
  const editedCreds = await api(
    `/api/settings/students/${targetStudent._id}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        username: `student1_${tsTag}`,
        password: 'student123',
        loginEnabled: true,
      }),
    },
    token
  );

  console.log('11. Edited Student #1 across ALL 6 modules:', {
    studentId: targetStudent._id,
    updatedName: editedProfile.student.fullName,
    verificationId: verifiedStudent.student.verificationId,
    updatedFeeAmount: editedFee.amount,
    updatedAttendanceStatus: editedAtt[0]?.status,
    updatedResultMarks: editedResult.result?.marks,
    updatedResultGrade: editedResult.result?.grade,
    portalUsername: editedCreds.student?.username,
  });

  // =========================================================================
  // 12. DELETE ONE STUDENT (Student #100)
  // =========================================================================
  const studentToDelete = createdStudents[99];
  await api(`/api/students/${studentToDelete._id}`, { method: 'DELETE' }, token);
  console.log('12. Deleted Student #100:', {
    deletedId: studentToDelete._id,
    deletedName: studentToDelete.fullName,
    admissionNumber: studentToDelete.admissionNumber,
  });

  // =========================================================================
  // 13. VERIFY WHOLE SYSTEM & EXPORTS
  // =========================================================================
  const stats = await api('/api/stats', {}, token);
  const growth = await api('/api/growth', {}, token);
  const syncStatus = await api('/api/sync', {}, token);
  const txList = await api('/api/transactions?limit=10', {}, token);

  // Verify Excel & PDF exports (Whole + Fee Paid/Unpaid)
  const expChecks = {};
  for (const [label, q] of [
    ['whole_xlsx', 'format=xlsx&module=all'],
    ['whole_pdf', 'format=pdf&module=all'],
    ['fee_status_xlsx', 'format=xlsx&module=fee_status&paymentStatus=all'],
    ['fee_status_pdf', 'format=pdf&module=fee_status&paymentStatus=all'],
  ]) {
    const r = await fetch(`${BASE}/api/backup/export?${q}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`Export ${label} failed: ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer());
    expChecks[label] = { status: r.status, bytes: b.length };
  }

  console.log('\n=== FINAL LIVE VERIFICATION SUMMARY ===');
  console.log(
    JSON.stringify(
      {
        stats,
        growthScore: growth.principalSummary?.growthScore,
        recentTransactionsReturned: txList.length,
        pendingSyncQueue: syncStatus.counts.pending,
        exports: expChecks,
      },
      null,
      2
    )
  );
}

run().catch((err) => {
  console.error('SEED/TEST FAILED:', err);
  process.exit(1);
});
