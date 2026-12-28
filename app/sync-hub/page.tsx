'use client';

import React, { useCallback, useEffect, useState } from 'react';

interface HealthData {
  ok: boolean;
  provider: string;
  database: string;
  sizeBytes: number;
  integrity: string;
  totalRecords: number;
  pendingSyncCount: number;
  firebaseConfigured: boolean;
  collections: Record<string, { exists: boolean; count: number }>;
  timestamp: string;
}

interface SyncSummary {
  firebase: { configured: boolean; missingKeys: string[]; projectId: string | null };
  counts: { pending: number; processing: number; synced: number; failed: number; conflict: number };
  lastSyncAt: string | null;
  recentHistory: Array<{
    id: string;
    direction: string;
    status: string;
    records_pushed: number;
    conflicts: number;
    started_at: string;
    completed_at: string | null;
  }>;
  conflictItems: Array<{
    id: string;
    entity_type: string;
    entity_id: string;
    version: number;
    last_error: string;
    updated_at: string;
  }>;
}

interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

interface AuditEntry {
  id: string;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
}

const EXPORT_MODULES = [
  { value: 'fee_status', label: 'Fee Paid / Unpaid List (Who Paid & Who Not — by Class)' },
  { value: 'fees', label: 'Fee Collection Ledger (Receipts)' },
  { value: 'students', label: 'Students Directory' },
  { value: 'admissions', label: 'Admissions Applications' },
  { value: 'attendance', label: 'Attendance Records' },
  { value: 'staff', label: 'Staff & Teachers' },
  { value: 'payroll', label: 'Staff Payroll' },
  { value: 'expenses', label: 'School Expenses' },
  { value: 'exams', label: 'Examinations' },
  { value: 'results', label: 'Exam Results' },
  { value: 'classes', label: 'Classes & Sections' },
  { value: 'subjects', label: 'Subjects' },
  { value: 'assignments', label: 'Assignments' },
  { value: 'timetable', label: 'Timetable' },
  { value: 'programs', label: 'Academic Programs' },
  { value: 'facilities', label: 'Facilities & Gallery' },
  { value: 'activities', label: 'Student Activities' },
  { value: 'notifications', label: 'Notifications' },
  { value: 'contact_messages', label: 'Contact Messages' },
  { value: 'audit_logs', label: 'Security & Audit Logs' },
];

function formatBytes(bytes: number) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
}

export default function SyncHubPage() {
  const [online, setOnline] = useState(true);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [sync, setSync] = useState<SyncSummary | null>(null);
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [studentsList, setStudentsList] = useState<Array<{ _id: string; fullName: string; admissionNumber?: string; class?: string }>>([]);
  const [specClass, setSpecClass] = useState('');
  const [specStudentId, setSpecStudentId] = useState('');
  const [specInclude, setSpecInclude] = useState<'both' | 'results' | 'fees'>('both');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [installEvent, setInstallEvent] = useState<any>(null);

  // Filtered Export State
  const [expModule, setExpModule] = useState('fee_status');
  const [expFrom, setExpFrom] = useState('');
  const [expTo, setExpTo] = useState('');
  const [expClass, setExpClass] = useState('');
  const [expMonth, setExpMonth] = useState('');
  const [expPayStatus, setExpPayStatus] = useState<'all' | 'paid' | 'unpaid'>('all');

  // Yearly Results & Multi-Month Fee Report State
  const ALL_MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const [resYear, setResYear] = useState(String(new Date().getFullYear()));
  const [resClass, setResClass] = useState('');
  const [feeYear, setFeeYear] = useState(String(new Date().getFullYear()));
  const [feeClass, setFeeClass] = useState('');
  const [feeAllMonths, setFeeAllMonths] = useState(true);
  const [feeSelectedMonths, setFeeSelectedMonths] = useState<string[]>(ALL_MONTHS);
  const [feeReportStatus, setFeeReportStatus] = useState<'all' | 'paid' | 'unpaid'>('all');

  const authHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('qurtaba_token') : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const showToast = (type: 'success' | 'error' | 'info', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [hRes, sRes, bRes, aRes, cRes, stRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/sync'),
        fetch('/api/backup', { headers: authHeaders() }),
        fetch('/api/audit-logs?page=1&limit=20', { headers: authHeaders() }),
        fetch('/api/classes'),
        fetch('/api/students'),
      ]);
      if (stRes.ok) {
        const std = await stRes.json();
        setStudentsList(Array.isArray(std) ? std : std.data || []);
      }
      if (hRes.ok) setHealth(await hRes.json());
      if (sRes.ok) setSync(await sRes.json());
      if (bRes.ok) {
        const bd = await bRes.json();
        setBackups(bd.backups || []);
      }
      if (aRes.ok) {
        const ad = await aRes.json();
        setAudits(ad.data || []);
      }
      if (cRes.ok) {
        const cd = await cRes.json();
        const list = Array.isArray(cd) ? cd : [];
        const unique = Array.from(new Set(list.map((c: any) => c.name).filter(Boolean))) as string[];
        unique.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        setClasses(unique);
      }
    } catch {
      showToast('error', 'Failed to refresh status. Check local server connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    loadAll();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, [loadAll]);

  const applyDatePreset = (preset: 'all' | 'today' | 'month' | '30d') => {
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    if (preset === 'all') {
      setExpFrom('');
      setExpTo('');
    } else if (preset === 'today') {
      const t = fmt(today);
      setExpFrom(t);
      setExpTo(t);
    } else if (preset === 'month') {
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      setExpFrom(fmt(first));
      setExpTo(fmt(today));
    } else if (preset === '30d') {
      const prev = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      setExpFrom(fmt(prev));
      setExpTo(fmt(today));
    }
  };

  const toggleFeeMonth = (m: string) => {
    setFeeAllMonths(false);
    setFeeSelectedMonths((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  };

  const downloadSpecificStudentPdf = async () => {
    if (!specStudentId) {
      showToast('error', 'Please select a student first');
      return;
    }
    setBusy('student-pdf');
    try {
      const params = new URLSearchParams({
        format: 'pdf',
        module: 'student_report',
        studentId: specStudentId,
        include: specInclude,
      });
      const res = await fetch(`/api/backup/export?${params.toString()}`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast('error', err.message || 'Admin login required');
        return;
      }
      const blob = await res.blob();
      const st = studentsList.find((s) => s._id === specStudentId);
      const safeName = (st?.fullName || 'student').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `qurtaba-${safeName}-${specInclude}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', `Downloaded PDF for ${st?.fullName || 'student'}`);
    } finally {
      setBusy(null);
    }
  };

  const downloadCustomReport = async (
    kind: 'yearly_results' | 'monthly_fees',
    format: 'pdf' | 'xlsx'
  ) => {
    const busyKey = `${kind}-${format}`;
    setBusy(busyKey);
    try {
      const params = new URLSearchParams({ format, module: kind });
      if (kind === 'yearly_results') {
        if (resYear && resYear !== 'all') params.set('year', resYear);
        if (resClass) params.set('class', resClass);
      } else {
        if (feeYear && feeYear !== 'all') params.set('year', feeYear);
        if (feeClass) params.set('class', feeClass);
        params.set(
          'months',
          feeAllMonths || feeSelectedMonths.length === 0 ? 'all' : feeSelectedMonths.join(',')
        );
        params.set('paymentStatus', feeReportStatus);
      }

      const res = await fetch(`/api/backup/export?${params.toString()}`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast('error', err.message || 'Admin login required to download report');
        return;
      }
      const disp = res.headers.get('Content-Disposition') || '';
      const match = disp.match(/filename="([^"]+)"/);
      const filename = match ? match[1] : `qurtaba-${kind}.${format}`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', `Downloaded ${filename}`);
    } catch {
      showToast('error', 'Failed to download report');
    } finally {
      setBusy(null);
    }
  };

  const downloadExport = async (format: 'xlsx' | 'pdf', mode: 'whole' | 'filtered') => {
    const busyKey = `${mode}-${format}`;
    setBusy(busyKey);
    try {
      const params = new URLSearchParams({ format });
      if (mode === 'whole') {
        params.set('module', 'all');
      } else {
        params.set('module', expModule);
        if (expFrom) params.set('from', expFrom);
        if (expTo) params.set('to', expTo);
        if (expClass) params.set('class', expClass);
        if (expMonth) params.set('month', expMonth);
        if (expModule === 'fee_status' || expModule === 'fees') {
          params.set('paymentStatus', expPayStatus);
        }
      }

      const res = await fetch(`/api/backup/export?${params.toString()}`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast('error', err.message || 'Admin login required to download backup');
        return;
      }

      const disp = res.headers.get('Content-Disposition') || '';
      const match = disp.match(/filename="([^"]+)"/);
      const filename = match ? match[1] : `qurtaba-backup-${new Date().toISOString().slice(0, 10)}.${format}`;

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', `Downloaded ${filename}`);
    } catch {
      showToast('error', `Failed to download ${format.toUpperCase()} export`);
    } finally {
      setBusy(null);
    }
  };

  const triggerSync = async (action: 'sync' | 'retry') => {
    setBusy(action);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.message || 'Sync request failed (Admin login required)');
      } else {
        showToast(data.status === 'skipped' ? 'info' : 'success', data.message || 'Sync completed');
        if (data.summary) setSync(data.summary);
        else loadAll();
      }
    } catch {
      showToast('error', 'Network error while running sync');
    } finally {
      setBusy(null);
    }
  };

  const resolveConflict = async (queueId: string, resolution: 'keep_local' | 'discard_local') => {
    setBusy(queueId);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ action: 'resolve', queueId, resolution }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast('success', 'Conflict resolved');
        if (data.status) setSync(data.status);
      } else {
        showToast('error', data.message || 'Failed to resolve conflict');
      }
    } finally {
      setBusy(null);
    }
  };

  const createBackupNow = async () => {
    setBusy('backup');
    try {
      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ action: 'create', label: 'manual' }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.message || 'Super Admin login required to create backups');
      } else {
        showToast('success', `Backup created: ${data.backup.filename}`);
        setBackups(data.backups || []);
      }
    } finally {
      setBusy(null);
    }
  };

  const restoreBackupFile = async (filename: string) => {
    if (!window.confirm(`Restore database from ${filename}? A safety backup of the current database will be taken automatically first.`)) {
      return;
    }
    setBusy(`restore-${filename}`);
    try {
      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ action: 'restore', filename }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.message || 'Restore failed');
      } else {
        showToast('success', `Restored ${filename} (Safety backup: ${data.safetyBackup})`);
        loadAll();
      }
    } finally {
      setBusy(null);
    }
  };

  const handleInstallPwa = async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  };

  const showFeeFilters = expModule === 'fee_status' || expModule === 'fees';
  const showClassFilter = [
    'fee_status',
    'fees',
    'students',
    'admissions',
    'attendance',
    'exams',
    'classes',
    'subjects',
    'assignments',
    'timetable',
  ].includes(expModule);
  const showMonthFilter = showFeeFilters || expModule === 'payroll';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img src="/logo.jpg" alt="Qurtaba Logo" className="w-10 h-10 rounded-xl object-contain bg-indigo-50 p-1" />
          <div>
            <h1 className="text-lg font-bold text-slate-900 leading-tight">
              Qurtaba Academy — Sync, Backup & Data Export Hub
            </h1>
            <p className="text-xs text-slate-500">
              SQLite Primary Local Database • Firebase Cloud Sync • Whole & Module-Wise PDF/Excel Exports
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
              online ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${online ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {online ? 'Online' : 'Offline Mode'}
          </span>
          {installEvent && (
            <button
              onClick={handleInstallPwa}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              Install App
            </button>
          )}
          <a
            href="/dashboard.html"
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            Back to Dashboard
          </a>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6">
        {toast && (
          <div
            className={`p-3.5 rounded-xl text-sm font-medium border ${
              toast.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : toast.type === 'error'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : 'bg-blue-50 text-blue-800 border-blue-200'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Local SQLite Database</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {loading ? '...' : health?.ok ? 'Healthy (WAL)' : 'Check Required'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {health ? `${health.totalRecords.toLocaleString()} records • ${formatBytes(health.sizeBytes)}` : 'Loading...'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Pending Cloud Sync</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">
              {sync ? sync.counts.pending.toLocaleString() : '...'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Failed: {sync?.counts.failed ?? 0} • Conflicts: {sync?.counts.conflict ?? 0}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Synced to Firebase</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {sync ? sync.counts.synced.toLocaleString() : '...'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Last Sync: {sync?.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleString() : 'Never'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Firebase Cloud Status</p>
            <p className="text-2xl font-bold text-indigo-700 mt-1">
              {sync?.firebase.configured ? 'Connected' : 'Pending Config'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {sync?.firebase.projectId || 'Add NEXT_PUBLIC_FIREBASE_* in .env.local'}
            </p>
          </div>
        </section>

        {/* Whole Backup + Module/Date-Filtered Export Center */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Whole School Backup */}
          <div className="bg-gradient-to-br from-indigo-950 to-indigo-800 text-white rounded-2xl p-6 flex flex-col justify-between space-y-5 shadow-sm">
            <div className="space-y-2">
              <span className="inline-block px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold uppercase tracking-wider">
                Complete School Archive
              </span>
              <h2 className="text-xl font-bold">Whole Database Backup</h2>
              <p className="text-xs text-indigo-100 leading-relaxed">
                Download every module in the entire Qurtaba Academy database at once — Students, Fees, Attendance, Staff, Payroll, Exams, Results, Expenses, Timetable, and Settings.
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                onClick={() => downloadExport('xlsx', 'whole')}
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-50"
              >
                {busy === 'whole-xlsx' ? 'Preparing Excel...' : 'Download Whole Backup (Excel .xlsx)'}
              </button>
              <button
                onClick={() => downloadExport('pdf', 'whole')}
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-indigo-50 text-indigo-950 font-bold text-sm transition-colors disabled:opacity-50"
              >
                {busy === 'whole-pdf' ? 'Preparing PDF...' : 'Download Whole Backup (PDF .pdf)'}
              </button>
            </div>
          </div>

          {/* Module & Date Filtered Export */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Module-Wise & Date-Filtered Export (PDF / Excel)
                </h2>
                <p className="text-xs text-slate-500">
                  Export any module separately — including Student Fee Paid vs. Unpaid list by class and date range.
                </p>
              </div>
              <div className="flex gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => applyDatePreset('all')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
                >
                  All Time
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset('today')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset('month')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset('30d')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
                >
                  Last 30 Days
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Select Module / Report</label>
                <select
                  value={expModule}
                  onChange={(e) => setExpModule(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {EXPORT_MODULES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">From Date</label>
                <input
                  type="date"
                  value={expFrom}
                  onChange={(e) => setExpFrom(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">To Date</label>
                <input
                  type="date"
                  value={expTo}
                  onChange={(e) => setExpTo(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {showClassFilter && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
                  <select
                    value={expClass}
                    onChange={(e) => setExpClass(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">All Classes</option>
                    {classes.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {showMonthFilter && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Month (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. May 2026"
                    value={expMonth}
                    onChange={(e) => setExpMonth(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}

              {showFeeFilters && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Status</label>
                  <select
                    value={expPayStatus}
                    onChange={(e) => setExpPayStatus(e.target.value as 'all' | 'paid' | 'unpaid')}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">Both Paid &amp; Unpaid</option>
                    <option value="paid">Paid Students Only</option>
                    <option value="unpaid">Unpaid Students Only</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                onClick={() => downloadExport('xlsx', 'filtered')}
                disabled={busy !== null}
                className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                {busy === 'filtered-xlsx' ? 'Exporting Excel...' : 'Download Filtered Excel (.xlsx)'}
              </button>
              <button
                onClick={() => downloadExport('pdf', 'filtered')}
                disabled={busy !== null}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                {busy === 'filtered-pdf' ? 'Exporting PDF...' : 'Download Filtered PDF (.pdf)'}
              </button>
            </div>
          </div>
        </section>

        {/* Specific Student Result & Fee PDF Downloader */}
        <section className="bg-white rounded-2xl border border-indigo-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Specific Student Result &amp; Fee PDF Download</h2>
            <p className="text-xs text-slate-500">Pick any individual student to download their Examination Results, Fee Payment History, or both combined in one PDF.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">1. Filter by Class</label>
              <select
                value={specClass}
                onChange={(e) => {
                  setSpecClass(e.target.value);
                  setSpecStudentId('');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">2. Select Student</label>
              <select
                value={specStudentId}
                onChange={(e) => setSpecStudentId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Choose Student --</option>
                {studentsList
                  .filter((s) => !specClass || s.class === specClass)
                  .map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.fullName} {s.admissionNumber ? `(${s.admissionNumber})` : ''} {s.class ? `— ${s.class}` : ''}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">3. What to Include</label>
              <select
                value={specInclude}
                onChange={(e) => setSpecInclude(e.target.value as 'both' | 'results' | 'fees')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="both">Both Result &amp; Fee History</option>
                <option value="results">Result Only</option>
                <option value="fees">Fee Payment History Only</option>
              </select>
            </div>
          </div>
          <div>
            <button
              onClick={downloadSpecificStudentPdf}
              disabled={busy !== null || !specStudentId}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50"
            >
              {busy === 'student-pdf' ? 'Generating Student PDF...' : 'Download Selected Student PDF'}
            </button>
          </div>
        </section>

        {/* Dedicated Yearly Results & Monthly/All-Months Class Fee PDF Reports */}
        <section id="reports" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Yearly Student Results PDF / Excel */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Students Result by Year &amp; Class (PDF / Excel)</h2>
              <p className="text-xs text-slate-500">Download full examination results for any academic year and class.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Select Year</label>
                <select
                  value={resYear}
                  onChange={(e) => setResYear(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All Years</option>
                  <option value="2026">2026</option>
                  <option value="2025">2025</option>
                  <option value="2024">2024</option>
                  <option value="2023">2023</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Select Class</label>
                <select
                  value={resClass}
                  onChange={(e) => setResClass(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All Classes</option>
                  {classes.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                onClick={() => downloadCustomReport('yearly_results', 'pdf')}
                disabled={busy !== null}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {busy === 'yearly_results-pdf' ? 'Generating PDF...' : 'Download Yearly Results (PDF)'}
              </button>
              <button
                onClick={() => downloadCustomReport('yearly_results', 'xlsx')}
                disabled={busy !== null}
                className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {busy === 'yearly_results-xlsx' ? 'Generating Excel...' : 'Download Yearly Results (Excel)'}
              </button>
            </div>
          </div>

          {/* Monthly / All-Months Fee Report by Class */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Class Fee Report by Months / All Months (PDF / Excel)</h2>
                <p className="text-xs text-slate-500">Pick one month, multiple months, or All 12 Months for any class.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFeeAllMonths(true);
                  setFeeSelectedMonths(ALL_MONTHS);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                  feeAllMonths ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All 12 Months
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
                <select
                  value={feeClass}
                  onChange={(e) => setFeeClass(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All Classes</option>
                  {classes.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Year</label>
                <select
                  value={feeYear}
                  onChange={(e) => setFeeYear(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All Years</option>
                  <option value="2026">2026</option>
                  <option value="2025">2025</option>
                  <option value="2024">2024</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                <select
                  value={feeReportStatus}
                  onChange={(e) => setFeeReportStatus(e.target.value as 'all' | 'paid' | 'unpaid')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">Paid &amp; Unpaid</option>
                  <option value="paid">Paid Only</option>
                  <option value="unpaid">Unpaid Only</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ALL_MONTHS.map((m) => {
                const active = feeAllMonths || feeSelectedMonths.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleFeeMonth(m)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-indigo-100 text-indigo-800 border border-indigo-300'
                        : 'bg-slate-50 text-slate-500 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {m.slice(0, 3)}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setFeeAllMonths(false);
                  setFeeSelectedMonths([]);
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100"
              >
                Clear
              </button>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                onClick={() => downloadCustomReport('monthly_fees', 'pdf')}
                disabled={busy !== null}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {busy === 'monthly_fees-pdf' ? 'Generating PDF...' : 'Download Monthly Fee Report (PDF)'}
              </button>
              <button
                onClick={() => downloadCustomReport('monthly_fees', 'xlsx')}
                disabled={busy !== null}
                className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {busy === 'monthly_fees-xlsx' ? 'Generating Excel...' : 'Download Monthly Fee Report (Excel)'}
              </button>
            </div>
          </div>
        </section>

        {/* Firebase Sync Controls & SQLite Snapshots */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-base font-bold text-slate-900">Firebase Synchronization Engine</h2>
              <div className="flex gap-2">
                <button
                  onClick={() => triggerSync('sync')}
                  disabled={busy !== null}
                  className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busy === 'sync' ? 'Syncing...' : 'Sync Now'}
                </button>
                <button
                  onClick={() => triggerSync('retry')}
                  disabled={busy !== null}
                  className="px-3.5 py-2 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold hover:bg-slate-200 disabled:opacity-50"
                >
                  Retry Failed
                </button>
              </div>
            </div>

            {!sync?.firebase.configured && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <p className="font-semibold">Firebase credentials are not configured yet.</p>
                <p>
                  All school operations continue working 100% locally in SQLite. Changes are queued safely and will sync automatically once you add{' '}
                  <code>NEXT_PUBLIC_FIREBASE_*</code> variables to <code>.env.local</code>.
                </p>
              </div>
            )}

            {sync && sync.conflictItems.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase text-rose-700">Sync Conflicts Requiring Action</h3>
                {sync.conflictItems.map((c) => (
                  <div key={c.id} className="p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold">{c.entity_type} / {c.entity_id}</p>
                      <p className="text-rose-700">{c.last_error}</p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => resolveConflict(c.id, 'keep_local')}
                        className="px-2.5 py-1 rounded bg-indigo-600 text-white font-semibold"
                      >
                        Keep Local
                      </button>
                      <button
                        onClick={() => resolveConflict(c.id, 'discard_local')}
                        className="px-2.5 py-1 rounded bg-slate-200 text-slate-800 font-semibold"
                      >
                        Discard
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Recent Sync History</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Time</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Pushed</th>
                      <th className="py-2 px-3">Conflicts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(sync?.recentHistory || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-slate-400">
                          No sync runs recorded yet.
                        </td>
                      </tr>
                    ) : (
                      sync!.recentHistory.map((h) => (
                        <tr key={h.id}>
                          <td className="py-2 px-3">{new Date(h.started_at).toLocaleString()}</td>
                          <td className="py-2 px-3 font-semibold">{h.status}</td>
                          <td className="py-2 px-3">{h.records_pushed}</td>
                          <td className="py-2 px-3">{h.conflicts}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-base font-bold text-slate-900">SQLite Snapshots &amp; One-Click Restore</h2>
              <button
                onClick={createBackupNow}
                disabled={busy !== null}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {busy === 'backup' ? 'Creating...' : 'Create SQLite Snapshot'}
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Database Path: <code className="bg-slate-100 px-1.5 py-0.5 rounded">{health?.database || 'data/qurtaba.sqlite'}</code>
            </p>
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="py-2 px-3">Snapshot</th>
                    <th className="py-2 px-3">Size</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {backups.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-4 text-center text-slate-400">
                        No snapshots yet. Click &ldquo;Create SQLite Snapshot&rdquo; (Super Admin).
                      </td>
                    </tr>
                  ) : (
                    backups.map((b) => (
                      <tr key={b.filename}>
                        <td className="py-2 px-3 font-mono">{b.filename}</td>
                        <td className="py-2 px-3">{formatBytes(b.sizeBytes)}</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            onClick={() => restoreBackupFile(b.filename)}
                            disabled={busy !== null}
                            className="px-2.5 py-1 rounded bg-amber-100 text-amber-900 font-semibold hover:bg-amber-200"
                          >
                            Restore
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Audit Logs */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-bold text-slate-900 mb-3">Recent Security &amp; Audit Logs</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Actor</th>
                  <th className="py-2 px-3">Role</th>
                  <th className="py-2 px-3">Action</th>
                  <th className="py-2 px-3">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audits.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-400">
                      Login as Admin or Super Admin to view audit logs.
                    </td>
                  </tr>
                ) : (
                  audits.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 px-3">{new Date(a.createdAt).toLocaleString()}</td>
                      <td className="py-2 px-3 font-medium">{a.actorName || 'System'}</td>
                      <td className="py-2 px-3">{a.actorRole || '-'}</td>
                      <td className="py-2 px-3 font-mono text-indigo-700">{a.action}</td>
                      <td className="py-2 px-3">{a.entityType}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
