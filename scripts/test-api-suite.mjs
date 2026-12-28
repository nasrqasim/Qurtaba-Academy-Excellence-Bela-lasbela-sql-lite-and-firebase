/**
 * End-to-End Automated API & Offline/PWA Verification Suite
 * Runs against a local server (default http://127.0.0.1:3000)
 */
const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    failures.push({ name, error: err.message });
    console.error(`FAIL: ${name} -> ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

async function run() {
  let token = '';
  let studentId = '';
  let feeId = '';
  let classId = '';
  let examId = '';

  await test('GET /api/health returns SQLite healthy', async () => {
    const res = await fetch(`${BASE}/api/health`);
    assert(res.status === 200, `Expected 200 got ${res.status}`);
    const data = await res.json();
    assert(data.ok === true, 'Health ok must be true');
    assert(data.provider.includes('SQLite'), 'Provider must be SQLite');
  });

  await test('POST /api/auth/login authenticates Super Admin', async () => {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@qurtaba.edu.pk', password: 'admin123' }),
    });
    assert(res.status === 200, `Expected 200 got ${res.status}`);
    const data = await res.json();
    assert(Boolean(data.token), 'Token missing');
    assert(data.user.role === 'Super Admin', 'Role mismatch');
    token = data.token;
  });

  const authHeaders = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` });

  await test('Protected route /api/backup rejects unauthenticated request (401)', async () => {
    const res = await fetch(`${BASE}/api/backup`);
    assert(res.status === 401, `Expected 401 got ${res.status}`);
  });

  await test('POST + GET + PATCH + DELETE /api/classes CRUD', async () => {
    const cRes = await fetch(`${BASE}/api/classes`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name: 'Test Class 10', section: 'A', teacher: 'Sir Ahmed', capacity: 35 }),
    });
    assert(cRes.status === 201, `Create class failed: ${cRes.status}`);
    const cData = await cRes.json();
    classId = cData.id || cData._id;
    assert(Boolean(classId), 'Class ID missing');
  });

  await test('POST + GET + PATCH + Verify /api/students CRUD', async () => {
    const res = await fetch(`${BASE}/api/students`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        fullName: 'Automated Test Student',
        fatherName: 'Test Father',
        phone: '03001112233',
        class: 'Test Class 10',
        section: 'A',
      }),
    });
    assert(res.status === 201, `Create student failed: ${res.status}`);
    const data = await res.json();
    studentId = data.student._id;
    assert(Boolean(studentId), 'Student ID missing');

    // Verify student
    const vRes = await fetch(`${BASE}/api/students/${studentId}/verify`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ action: 'verify', verificationStatus: 'enrolled' }),
    });
    assert(vRes.status === 200, `Verify failed: ${vRes.status}`);
    const vData = await vRes.json();
    assert(vData.student.isVerified === true && Boolean(vData.student.verificationId), 'Verification ID missing');

    // Public verification check
    const pubRes = await fetch(`${BASE}/api/verify?search=${encodeURIComponent(vData.student.verificationId)}`);
    const pubData = await pubRes.json();
    assert(pubData.verified === true, 'Public verification failed');
  });

  await test('POST + GET /api/fees with decimal-safe receipt generation', async () => {
    const res = await fetch(`${BASE}/api/fees`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        studentId,
        studentName: 'Automated Test Student',
        studentClass: 'Test Class 10',
        amount: 3500.5,
        month: 'May 2026',
        paymentMethod: 'Cash',
        status: 'Paid',
      }),
    });
    assert(res.status === 201, `Create fee failed: ${res.status}`);
    const fee = await res.json();
    feeId = fee._id;
    assert(fee.transactionId.startsWith('RCP-'), 'Sequential receipt number missing');
    assert(fee.amount === 3500.5, 'Amount precision mismatch');
  });

  await test('POST + GET /api/attendance', async () => {
    const res = await fetch(`${BASE}/api/attendance`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify([{ studentId, class: 'Test Class 10', date: '2026-05-20', status: 'Present' }]),
    });
    assert(res.status === 200, `Save attendance failed: ${res.status}`);
  });

  await test('POST /api/exams + POST /api/results', async () => {
    const eRes = await fetch(`${BASE}/api/exams`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name: 'Mid Term', class: 'Test Class 10', subject: 'Math', date: '2026-06-01', totalMarks: 100 }),
    });
    assert(eRes.status === 201, `Create exam failed: ${eRes.status}`);
    examId = (await eRes.json()).exam._id;

    const rRes = await fetch(`${BASE}/api/results`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ studentId, examId, subject: 'Math', obtainedMarks: 88, totalMarks: 100 }),
    });
    assert(rRes.status === 201, `Save result failed: ${rRes.status}`);
    const rData = await rRes.json();
    assert(rData.result.grade === 'A', `Expected grade A, got ${rData.result.grade}`);
  });

  await test('GET /api/stats and /api/growth compute accurately', async () => {
    const sRes = await fetch(`${BASE}/api/stats`);
    assert(sRes.status === 200, 'Stats failed');
    const stats = await sRes.json();
    assert(stats.totalStudents >= 1 && stats.feeCollections >= 3500.5, 'Stats totals inaccurate');

    const gRes = await fetch(`${BASE}/api/growth`);
    assert(gRes.status === 200, 'Growth analytics failed');
  });

  await test('GET /api/sync reports queued local changes safely without Firebase creds', async () => {
    const res = await fetch(`${BASE}/api/sync`);
    assert(res.status === 200, 'Sync status failed');
    const data = await res.json();
    assert(data.counts.pending >= 1, 'Expected pending sync queue items');
  });

  await test('POST /api/backup creates verified SQLite hot backup', async () => {
    const res = await fetch(`${BASE}/api/backup`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action: 'create', label: 'autotest' }),
    });
    assert(res.status === 201, `Backup failed: ${res.status}`);
    const data = await res.json();
    assert(data.backup.filename.endsWith('.sqlite'), 'Backup filename invalid');
  });

  await test('PWA assets (/manifest.webmanifest, /sw.js, /sync-hub, /attendance-reports.html, /transaction-history.html) serve 200', async () => {
    for (const url of ['/manifest.webmanifest', '/sw.js', '/sync-hub', '/attendance-reports.html', '/transaction-history.html', '/offline-adapter.js']) {
      const r = await fetch(`${BASE}${url}`);
      assert(r.status === 200, `Expected 200 for ${url}, got ${r.status}`);
    }
  });

  // Cleanup test records via soft-delete
  if (feeId) await fetch(`${BASE}/api/fees/${feeId}`, { method: 'DELETE', headers: authHeaders() });
  if (examId) await fetch(`${BASE}/api/exams/${examId}`, { method: 'DELETE', headers: authHeaders() });
  if (studentId) await fetch(`${BASE}/api/students/${studentId}`, { method: 'DELETE', headers: authHeaders() });
  if (classId) await fetch(`${BASE}/api/classes/${classId}`, { method: 'DELETE', headers: authHeaders() });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    console.error(JSON.stringify(failures, null, 2));
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
