/* ========================================
   Qurtaba School of Excellence Bela - Shared JS
   Sidebar, Mobile Menu, Dark Mode, Nav, Auth & Theme
   ======================================== */

const API_BASE = '/api';

// Load Offline-First IndexedDB Adapter & PWA Service Worker on every page
(function loadOfflineAdapter() {
  if (typeof document !== 'undefined' && !document.getElementById('qurtaba-offline-adapter')) {
    const s = document.createElement('script');
    s.id = 'qurtaba-offline-adapter';
    s.src = '/offline-adapter.js';
    s.defer = false;
    document.head.appendChild(s);
  }
})();
window.CURRENCY_SYMBOL = "Rs.";
window.formatCurrency = function formatCurrency(amount, withSymbol) {
  if (withSymbol === undefined) withSymbol = true;
  const n = Number(amount) || 0;
  const formatted = n.toLocaleString("en-PK");
  return withSymbol ? window.CURRENCY_SYMBOL + " " + formatted : formatted;
};
window.formatRs = function formatRs(amount) {
  return "Rs. " + (Number(amount) || 0).toLocaleString("en-PK");
};
window.loadClassOptions = async function loadClassOptions(selectEl, opts) {
  opts = opts || {};
  if (!selectEl) return [];
  const placeholder = opts.placeholder || "Select a Class";
  const includeAll = opts.includeAll || false;
  const valueKey = opts.valueKey || "name";
  try {
    const res = await fetch("/api/classes");
    const classes = await res.json();
    const names = [];
    const seen = {};
    (classes || []).forEach(function(c) {
      const n = c[valueKey] || c.name;
      if (n && !seen[n]) { seen[n] = true; names.push(n); }
    });
    names.sort(function(a, b) {
      const na = parseInt(a, 10), nb = parseInt(b, 10);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return String(a).localeCompare(String(b));
    });
    let html = '<option value="" disabled selected>' + placeholder + '</option>';
    if (includeAll) html += '<option value="">All Classes</option>';
    names.forEach(function(n) { html += '<option value="' + n + '">' + n + '</option>'; });
    selectEl.innerHTML = html;
    return names;
  } catch (e) { console.error("loadClassOptions:", e); return []; }
};
window.setupTableSearch = function setupTableSearch(inputEl, tbodyEl, customMatch) {
  if (!inputEl || !tbodyEl) return;
  inputEl.addEventListener("input", function() {
    const q = inputEl.value.trim().toLowerCase();
    tbodyEl.querySelectorAll("tr").forEach(function(row) {
      const text = customMatch ? customMatch(row) : row.textContent.toLowerCase();
      row.style.display = !q || text.indexOf(q) !== -1 ? "" : "none";
    });
  });
};


window.onPageLoad = function(initFn) {
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initFn);
  } else {
    initFn();
  }
};

// Helper for fetching data with auth
async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem('qurtaba_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` }),
    ...options.headers,
  };
  const res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
  if (res.status === 401) {
    localStorage.removeItem('qurtaba_token');
    localStorage.removeItem('qurtaba_user');
    window.location.href = 'login.html';
    return null;
  }
  return res.json();
}

(function () {
  const PUBLIC_PAGES = [
    'index.html',
    'login.html',
    'about.html',
    'contact.html',
    'gallery.html',
    'verification.html',
    'student-admission.html',
    'activities.html',
    'achievements.html',
    'programs.html',
    '' // Root path
  ];

  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  const isPublicPage = PUBLIC_PAGES.some(page => currentPage.toLowerCase() === page.toLowerCase());

  // ---- Auth Security Validation ----
  const token = localStorage.getItem('qurtaba_token');
  const currentUser = localStorage.getItem('qurtaba_user') ? JSON.parse(localStorage.getItem('qurtaba_user')) : null;

  if (!isPublicPage) {
    if (!token || !currentUser) {
      window.location.href = 'login.html';
      return;
    }

    const role = currentUser.role;
    const pageName = currentPage.toLowerCase();

    // Enforce routing locks
    if (role === 'Student') {
      if (pageName !== 'student-dashboard.html') {
        window.location.href = 'student-dashboard.html';
        return;
      }
    } else if (role === 'Teacher') {
      if (pageName !== 'teacher-dashboard.html' && pageName !== 'timetable.html') {
        window.location.href = 'teacher-dashboard.html';
        return;
      }
    } else if (role === 'Staff') {
      if (pageName !== 'staff-dashboard.html') {
        window.location.href = 'staff-dashboard.html';
        return;
      }
    } else if (role === 'Admin') {
      // Hide Settings page from general Admins
      if (pageName === 'settings.html' || pageName === 'contact-messages.html' || pageName === 'roles-permissions.html' || pageName === 'user-management.html' || pageName === 'system-settings.html' || pageName === 'security-settings.html') {
        window.location.href = 'dashboard.html';
        return;
      }
    } else if (role === 'Super Admin') {
      // Redirect legacy standalone settings pages to the single settings.html
      if (pageName === 'roles-permissions.html' || pageName === 'user-management.html' || pageName === 'system-settings.html' || pageName === 'security-settings.html') {
        window.location.href = 'settings.html';
        return;
      }
    }
  }

  // ---- Dynamic Configuration / Theme State ----
  let systemSettings = {
    schoolName: 'Qurtaba School of Excellence Bela',
    schoolLogo: 'logo.jpg',
    themeColor: '#3525cd'
  };

  // ---- Sidebar Data based on Role ----
  let NAV_ITEMS = [];
  let SETTINGS_ITEMS = [];

  const userRole = currentUser ? currentUser.role : null;

  if (userRole === 'Super Admin' || userRole === 'Admin') {
    NAV_ITEMS = [
      { icon: 'dashboard', label: 'Dashboard', href: 'dashboard.html' },
      {
        icon: 'group', label: 'Students', href: '#', hasChildren: true,
        children: [
          { icon: 'manage_search', label: 'Student List', href: 'students.html' },
          { icon: 'person_add', label: 'Admission', href: 'admission.html' },
          { icon: 'how_to_reg', label: 'Registration', href: 'student-registration.html' },
          { icon: 'verified', label: 'Verification System', href: 'verification-mgmt.html' },
        ]
      },
      {
        icon: 'how_to_reg', label: 'Attendance', href: '#', hasChildren: true,
        children: [
          { icon: 'list_alt', label: 'Attendance List', href: 'attendance.html' },
          { icon: 'fact_check', label: 'Mark Attendance', href: 'mark-attendance.html' },
          { icon: 'analytics', label: 'Attendance Reports', href: 'attendance-reports.html' },
        ]
      },
      {
        icon: 'payments', label: 'Fee Management', href: '#', hasChildren: true,
        children: [
          { icon: 'receipt_long', label: 'Fee List', href: 'fees.html' },
          { icon: 'add_card', label: 'Collect Fee', href: 'collect-fee.html' },
          { icon: 'history', label: 'Transaction History', href: 'transaction-history.html' },
        ]
      },
      {
        icon: 'quiz', label: 'Exams & Results', href: '#', hasChildren: true,
        children: [
          { icon: 'assignment', label: 'Exam Management', href: 'exams.html' },
          { icon: 'grade', label: 'Results (Part 1)', href: 'results.html' },
          { icon: 'grade', label: 'Results (Part 2)', href: 'results2.html' },
        ]
      },
      {
        icon: 'assignment', label: 'Assignments', href: '#', hasChildren: true,
        children: [
          { icon: 'list_alt', label: 'Assignment List', href: 'assignments.html' },
          { icon: 'add_task', label: 'Add Assignment', href: 'add-assignment.html' },
        ]
      },
      { icon: 'calendar_month', label: 'Timetable', href: 'timetable.html' },
      {
        icon: 'badge', label: 'Staff & Payroll', href: '#', hasChildren: true,
        children: [
          { icon: 'people', label: 'Staff & Teachers', href: 'staff.html' },
          { icon: 'person_add', label: 'Staff Registration', href: 'staff-registration.html' },
          { icon: 'history', label: 'Payroll History', href: 'payroll-history.html' },
          { icon: 'account_balance', label: 'Process Month', href: 'process-month.html' },
          { icon: 'payments', label: 'Payments', href: 'payments.html' },
        ]
      },
      {
        icon: 'school', label: 'Programs Management', href: '#', hasChildren: true,
        children: [
          { icon: 'list_alt', label: 'Programs List', href: 'programs-list.html' },
          { icon: 'add_box', label: 'Add Program', href: 'add-program.html' },
        ]
      },
      {
        icon: 'account_balance_wallet', label: 'Accounting', href: '#', hasChildren: true,
        children: [
          { icon: 'account_balance_wallet', label: 'Accounting Home', href: 'accounting.html' },
          { icon: 'summarize', label: 'Monthly Report', href: 'monthly-report.html' },
          { icon: 'receipt', label: 'Record Expense', href: 'record-expense.html' },
        ]
      },
      {
        icon: 'gallery_thumbnail', label: 'Gallery Management', href: '#', hasChildren: true,
        children: [
          { icon: 'collections', label: 'Facilities List', href: 'facilities-list.html' },
          { icon: 'add_photo_alternate', label: 'Add Facility', href: 'add-facility.html' },
        ]
      },
      {
        icon: 'local_activity', label: 'Student Activities', href: '#', hasChildren: true,
        children: [
          { icon: 'list_alt', label: 'Activities List', href: 'admin-activities.html' },
          { icon: 'add_box', label: 'Add Activity', href: 'add-activity.html' },
        ]
      },
      { icon: 'emoji_events', label: 'Achievements', href: 'admin-achievements.html' },
      {
        icon: 'notifications', label: 'Notifications', href: '#', hasChildren: true,
        children: [
          { icon: 'list_alt', label: 'Notifications List', href: 'notifications.html' },
          { icon: 'add_comment', label: 'Add Notification', href: 'add-notification.html' },
        ]
      },
      {
        icon: 'school', label: 'Academic Setup', href: '#', hasChildren: true,
        children: [
          { icon: 'settings_suggest', label: 'General Setup', href: 'academic-setup.html' },
          { icon: 'book', label: 'Subjects', href: 'subjects.html' },
          { icon: 'add_business', label: 'Add Class', href: 'add-class.html' },
        ]
      },
      { icon: 'trending_up', label: 'School Growth', href: 'performance.html' },
      { icon: 'cloud_sync', label: 'Sync & Backup Hub', href: '/sync-hub' },
    ];

    if (userRole === 'Super Admin') {
      SETTINGS_ITEMS = [
        { icon: 'mail', label: 'Contact Messages', href: 'contact-messages.html' },
        { icon: 'settings', label: 'Settings', href: 'settings.html' }
      ];
    }
  } else if (userRole === 'Student') {
    NAV_ITEMS = [
      { icon: 'dashboard', label: 'Dashboard', href: 'student-dashboard.html' }
    ];
  } else if (userRole === 'Teacher') {
    NAV_ITEMS = [
      { icon: 'dashboard', label: 'Dashboard', href: 'teacher-dashboard.html' },
      { icon: 'calendar_month', label: 'Timetable', href: 'timetable.html' }
    ];
  } else if (userRole === 'Staff') {
    NAV_ITEMS = [
      { icon: 'dashboard', label: 'Dashboard', href: 'staff-dashboard.html' }
    ];
  }

  function isActive(href) {
    return href === currentPage || href.replace('.html', '') === currentPage.replace('.html', '');
  }

  function buildNavItem(item) {
    if (item.hasChildren) {
      const anyChildActive = item.children.some(c => isActive(c.href));
      return `
        <div class="nav-group">
          <button class="nav-link-parent w-full flex items-center gap-3 px-4 py-2.5 rounded-lg mx-0 transition-all duration-200 font-body text-sm ${anyChildActive ? 'open' : ''}" onclick="toggleSubmenu(this)">
            <span class="material-symbols-outlined text-[19px]">${item.icon}</span>
            <span class="flex-1 text-left">${item.label}</span>
            <span class="material-symbols-outlined text-[16px] arrow">chevron_right</span>
          </button>
          <div class="submenu space-y-0.5 ${anyChildActive ? 'open' : ''}">
            ${item.children.map(child => `
              <a href="${child.href}" class="nav-link flex items-center gap-3 px-4 py-2 rounded-lg transition-all duration-200 font-body text-sm ${isActive(child.href) ? 'active' : ''}">
                <span class="material-symbols-outlined text-[16px]">${child.icon}</span>
                <span>${child.label}</span>
              </a>`).join('')}
          </div>
        </div>`;
    } else {
      return `
        <a href="${item.href}" class="nav-link flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all duration-200 font-body text-sm ${isActive(item.href) ? 'active' : ''}">
          <span class="material-symbols-outlined text-[19px]">${item.icon}</span>
          <span>${item.label}</span>
        </a>`;
    }
  }

  // ---- Render Sidebar ----
  function renderSidebar() {
    const sidebarEl = document.getElementById('sidebar');
    if (!sidebarEl) return;

    let subText = 'Admin Portal';
    if (userRole === 'Student') subText = 'Student Portal';
    else if (userRole === 'Teacher') subText = 'Teacher Portal';
    else if (userRole === 'Staff') subText = 'Staff Portal';
    else if (userRole === 'Super Admin') subText = 'Super Admin';

    let settingsHtml = '';
    if (SETTINGS_ITEMS.length > 0) {
      settingsHtml = `
        <div class="px-3 pt-3 mt-2 space-y-0.5 shrink-0" style="border-top:1px solid rgba(255,255,255,.10);">
          <p class="sidebar-section-label px-4 py-2 text-xs font-semibold uppercase tracking-wider">Configuration</p>
          ${SETTINGS_ITEMS.map(item => `
            <a href="${item.href}" class="nav-link flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all duration-200 font-body text-sm ${isActive(item.href) ? 'active' : ''}">
              <span class="material-symbols-outlined text-[19px]">${item.icon}</span>
              <span>${item.label}</span>
            </a>`).join('')}
        </div>
      `;
    }

    sidebarEl.innerHTML = `
      <!-- Logo/Brand -->
      <div class="sidebar-brand px-5 pt-5 pb-5 mb-2 flex items-center gap-3 shrink-0 border-b" style="border-bottom:1px solid rgba(255,255,255,.10);">
        <div class="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0 overflow-hidden">
          <img src="${systemSettings.schoolLogo}" alt="Logo" class="w-10 h-10 object-contain shrink-0"/>
        </div>
        <div class="overflow-hidden">
          <h1 class="text-sm font-bold leading-tight school-name-lbl" style="color:#ffffff;">${systemSettings.schoolName}</h1>
          <p class="text-xs" style="color:rgba(255,255,255,.50);">${subText}</p>
        </div>
      </div>

      <!-- Main Navigation -->
      <nav class="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
        ${NAV_ITEMS.map(buildNavItem).join('')}
      </nav>

      <!-- Settings & Logout Divider -->
      ${settingsHtml}
      
      <div class="px-3 pb-4 space-y-1 shrink-0 ${SETTINGS_ITEMS.length === 0 ? 'pt-3 mt-2 border-t' : ''}" style="${SETTINGS_ITEMS.length === 0 ? 'border-top:1px solid rgba(255,255,255,.10);' : ''}">
        <button id="qurtaba-sidebar-install-btn" type="button" onclick="window.QurtabaOffline && window.QurtabaOffline.promptInstall()" class="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all duration-200 font-body text-sm font-semibold text-white bg-white/15 hover:bg-white/25">
          <span class="material-symbols-outlined text-[19px]">install_mobile</span>
          <span>Install Portal App</span>
        </button>
        <a href="#" onclick="doLogout(event)" class="logout-link flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all duration-200 font-body text-sm mb-3">
          <span class="material-symbols-outlined text-[19px]">logout</span>
          <span>Logout</span>
        </a>
      </div>`;
  }

  // ---- Render Top Bar ----
  function renderTopBar() {
    const topbarEl = document.getElementById('topbar');
    if (!topbarEl) return;

    const initial = currentUser ? currentUser.name.charAt(0).toUpperCase() : 'U';
    const fullName = currentUser ? currentUser.name : 'User';
    const displayRole = currentUser ? currentUser.role : 'Guest';

    topbarEl.innerHTML = `
      <div class="flex items-center gap-3">
        <button id="mobile-menu-btn" class="md:hidden text-on-surface-variant hover:bg-surface-container-high rounded-full p-2 transition-colors" onclick="toggleMobileSidebar()">
          <span class="material-symbols-outlined">menu</span>
        </button>
        <span class="hidden md:block text-lg font-black text-primary font-headline tracking-tight school-name-lbl">${systemSettings.schoolName}</span>
        <div class="relative hidden lg:block ml-2">
          <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[20px]">search</span>
          <input type="text" placeholder="Search..." class="pl-10 pr-4 py-2 bg-surface-container-low border border-outline-variant/50 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all w-72"/>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <a id="qurtaba-net-badge" href="/sync-hub" title="Local SQLite & Cloud Sync Status" class="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors" style="background:rgba(16,185,129,.14);color:#047857;">
          <span class="inline-block w-2 h-2 rounded-full bg-emerald-500"></span> Local Ready
        </a>
        <button id="qurtaba-install-btn" type="button" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-primary text-white text-xs font-semibold hover:opacity-90 transition-opacity shrink-0" onclick="window.QurtabaOffline && window.QurtabaOffline.promptInstall()">
          <span class="material-symbols-outlined text-[15px]">install_mobile</span>
          <span>Install App</span>
        </button>
        <button class="relative p-2 text-on-surface-variant hover:bg-surface-container-high rounded-full transition-colors" onclick="window.location='notifications.html'">
          <span class="material-symbols-outlined">notifications</span>
          <span class="notif-dot"></span>
        </button>
        <button id="dark-mode-btn" class="p-2 text-on-surface-variant hover:bg-surface-container-high rounded-full transition-colors" onclick="toggleDarkMode()">
          <span class="material-symbols-outlined">dark_mode</span>
        </button>
        <div class="h-8 w-px bg-outline-variant/30 mx-1"></div>
        <div class="flex items-center gap-2 hover:bg-surface-container-high rounded-full pl-1 pr-3 py-1 transition-colors cursor-pointer" onclick="goToDashboardHome()">
          <div class="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-sm font-bold text-primary-important-inner">${initial}</div>
          <div class="flex flex-col items-start leading-none hidden sm:flex">
            <span class="text-sm font-semibold text-on-surface">${fullName}</span>
            <span class="text-[10px] text-on-surface-variant">${displayRole}</span>
          </div>
        </div>
      </div>`;
  }

  // ---- Navigation Helper ----
  window.goToDashboardHome = function() {
    if (!currentUser) return;
    const r = currentUser.role;
    if (r === 'Super Admin' || r === 'Admin') window.location.href = 'dashboard.html';
    else if (r === 'Student') window.location.href = 'student-dashboard.html';
    else if (r === 'Teacher') window.location.href = 'teacher-dashboard.html';
    else if (r === 'Staff') window.location.href = 'staff-dashboard.html';
  };

  // ---- Logout Handler ----
  window.doLogout = function(e) {
    if (e) e.preventDefault();
    localStorage.removeItem('qurtaba_token');
    localStorage.removeItem('qurtaba_user');
    window.location.href = 'login.html';
  };

  // ---- Submenu Toggle ----
  window.toggleSubmenu = function (btn) {
    btn.classList.toggle('open');
    const submenu = btn.nextElementSibling;
    if (submenu) submenu.classList.toggle('open');
  };

  // ---- Mobile Sidebar ----
  window.toggleMobileSidebar = function () {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.toggle('open');
    if (overlay) overlay.classList.toggle('active');
  };

  // ---- Dark Mode ----
  function applyDarkMode() {
    const isDark = localStorage.getItem('qurtaba-dark') === 'true';
    document.documentElement.classList.toggle('dark', isDark);
  }
  window.toggleDarkMode = function () {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('qurtaba-dark', isDark);
  };

  // ---- Premium Dynamic Configuration Injection ----
  function applyDynamicConfig() {
    // 1. Inject Style Overrides for Dynamic Hex Theme Color
    const themeColor = systemSettings.themeColor || '#3525cd';
    let dynamicStyle = document.getElementById('dynamic-theme-style');
    if (!dynamicStyle) {
      dynamicStyle = document.createElement('style');
      dynamicStyle.id = 'dynamic-theme-style';
      document.head.appendChild(dynamicStyle);
    }
    dynamicStyle.innerHTML = `
      .text-primary, .text-primary-important { color: ${themeColor} !important; }
      .bg-primary, .bg-primary-important, .btn-primary { background-color: ${themeColor} !important; }
      .border-primary, .border-primary-important { border-color: ${themeColor} !important; }
      .nav-link:hover { color: ${themeColor} !important; background-color: ${themeColor}14 !important; }
      .nav-link.active { color: ${themeColor} !important; background: linear-gradient(135deg, ${themeColor}1f, ${themeColor}14) !important; }
      .nav-link.active::before { background-color: ${themeColor} !important; }
      .nav-link-parent:hover { color: ${themeColor} !important; background-color: ${themeColor}14 !important; }
      .input-field:focus, .form-input:focus { border-color: ${themeColor} !important; box-shadow: 0 0 0 4px ${themeColor}1a !important; }
      .focus\\:ring-primary:focus { --tw-ring-color: ${themeColor} !important; }
      .focus\\:border-primary:focus { border-color: ${themeColor} !important; }
      .accent-primary { accent-color: ${themeColor} !important; }
      .text-primary-important-inner { color: #ffffff !important; }
    `;

    // 2. Update all school name labels dynamically
    document.querySelectorAll('.school-name-lbl').forEach(el => {
      el.textContent = systemSettings.schoolName;
    });

    // 3. Update all school logos dynamically
    document.querySelectorAll('#sidebar img[alt="Logo"], .auth-left img[alt="Logo"], img.school-logo-img').forEach(el => {
      el.src = systemSettings.schoolLogo || 'logo.jpg';
    });

    // 4. Update Document Title
    const currentTitle = document.title.split('â€“')[0].trim() || 'Portal';
    document.title = `${currentTitle} â€“ ${systemSettings.schoolName}`;

    // 5. Update public navbar if on public page
    if (isPublicPage) {
      renderPublicNavbar();
      initPublicMobileNav();
    }
  }

  function initPublicMobileNav() {
    const nav = document.querySelector('body > nav.fixed, body > nav');
    if (!nav) return;

    const desktopMenu = nav.querySelector('.hidden.md\\:flex');
    if (!desktopMenu) return;

    let menuBtn = document.getElementById('public-menu-btn');
    let isNewBtn = false;
    if (!menuBtn) {
      menuBtn = document.createElement('button');
      menuBtn.id = 'public-menu-btn';
      menuBtn.type = 'button';
      menuBtn.className = 'md:hidden p-2 text-on-surface-variant hover:bg-primary/10 rounded-full transition-colors shrink-0';
      menuBtn.setAttribute('aria-label', 'Open navigation menu');
      menuBtn.innerHTML = '<span class="material-symbols-outlined text-[28px]">menu</span>';
      isNewBtn = true;
    }

    let overlay = document.getElementById('public-menu-overlay');
    let drawer = document.getElementById('public-mobile-drawer');
    if (drawer) {
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
      if (drawer.parentElement !== document.body) document.body.appendChild(drawer);
    }
    if (overlay && overlay.parentElement !== document.body) document.body.appendChild(overlay);
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'public-menu-overlay';
      overlay.className = 'public-menu-overlay';
      overlay.style.display = 'none';
      document.body.appendChild(overlay);
    }
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = 'public-mobile-drawer';
      drawer.className = 'public-mobile-drawer';
      drawer.setAttribute('aria-hidden', 'true');
      drawer.style.display = 'none';
      document.body.appendChild(drawer);
    }
    if (overlay.parentElement !== document.body) {
      document.body.appendChild(overlay);
    }

    const buildDrawerLinks = () => {
      const links = Array.from(desktopMenu.querySelectorAll('a'));
      const linkHtml = links.map(a => {
        const href = a.getAttribute('href') || '#';
        const isActive = a.classList.contains('text-primary') && a.classList.contains('font-bold');
        return `<a href="${href}" class="public-mobile-link${isActive ? ' active' : ''}">${a.textContent.trim()}</a>`;
      }).join('');
      return `
        <div class="flex items-center justify-between p-5 border-b border-outline-variant/20">
          <span class="font-bold text-primary text-sm uppercase tracking-wider">Navigation</span>
          <button type="button" id="public-menu-close" class="p-2 rounded-full hover:bg-primary/10 text-on-surface-variant" aria-label="Close menu">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <nav class="flex flex-col p-4 gap-1 overflow-y-auto">
          ${linkHtml}
          <div class="h-px bg-outline-variant/20 my-3"></div>
          <a href="student-admission.html" class="public-mobile-link">Apply Now</a>
        </nav>`;
    };

    drawer.innerHTML = buildDrawerLinks();

    if (isNewBtn) {
      const actionsDiv = nav.querySelector('.flex.items-center.gap-3');
      if (actionsDiv) {
        actionsDiv.appendChild(menuBtn);
      } else {
        nav.appendChild(menuBtn);
      }
    }

    const openMenu = () => {
      drawer.innerHTML = buildDrawerLinks();
      drawer.setAttribute('aria-hidden', 'false');
      drawer.querySelector('#public-menu-close')?.addEventListener('click', closeMenu);
      drawer.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));
      drawer.classList.add('open');
      overlay.classList.add('active');
      document.body.style.overflow = 'hidden';
    };
    const closeMenu = () => {
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
      overlay.classList.remove('active');
      document.body.style.overflow = '';
    };

    menuBtn.addEventListener('click', openMenu);
    overlay.addEventListener('click', closeMenu);
    window.togglePublicMobileMenu = openMenu;
    window.closePublicMobileMenu = closeMenu;
  }

  function renderPublicNavbar() {
    // Update logo
    document.querySelectorAll('nav img[alt="Logo"], nav img[src*="logo.jpg"]').forEach(el => {
      el.src = systemSettings.schoolLogo || 'logo.jpg';
    });
    
    // Update school name
    const line1El = document.querySelector('.school-name-line1');
    const line2El = document.querySelector('.school-name-line2');
    if (line1El && line2El && systemSettings.schoolName) {
      const parts = systemSettings.schoolName.split(' of ');
      if (parts.length > 1) {
        line1El.textContent = parts[0] + ' of';
        line2El.textContent = parts.slice(1).join(' of ');
      } else {
        const words = systemSettings.schoolName.split(' ');
        const mid = Math.ceil(words.length / 2);
        line1El.textContent = words.slice(0, mid).join(' ');
        line2El.textContent = words.slice(mid).join(' ');
      }
    } else {
      document.querySelectorAll('nav span.text-xl, nav .school-name-lbl').forEach(el => {
        el.textContent = systemSettings.schoolName;
      });
    }

    // Hide theme switcher on public portals
    document.querySelectorAll('#theme-toggle, .theme-btn').forEach(themeBtn => {
      themeBtn.style.display = 'none';
      const nextSibling = themeBtn.nextElementSibling;
      if (nextSibling && nextSibling.classList.contains('w-px')) nextSibling.style.display = 'none';
      const prevSibling = themeBtn.previousElementSibling;
      if (prevSibling && prevSibling.classList.contains('w-px')) prevSibling.style.display = 'none';
    });

    // Hide "Home" page link if on home page (index.html or root)
    const isHome = currentPage.toLowerCase() === 'index.html' || currentPage === '' || currentPage === '/';
    document.querySelectorAll('nav a').forEach(a => {
      if (a.textContent.trim().toLowerCase() === 'home') {
        if (isHome) {
          a.style.display = 'none';
        } else {
          a.style.display = '';
        }
      }
    });

    // Update dashboard/login button dynamically if already logged in
    const hasToken = localStorage.getItem('qurtaba_token');
    const userJson = localStorage.getItem('qurtaba_user');
    if (hasToken && userJson) {
      try {
        const u = JSON.parse(userJson);
        let target = 'login.html';
        if (u.role === 'Student') target = 'student-dashboard.html';
        else if (u.role === 'Teacher') target = 'teacher-dashboard.html';
        else if (u.role === 'Staff') target = 'staff-dashboard.html';
        else if (u.role === 'Admin' || u.role === 'Super Admin') target = 'dashboard.html';

        document.querySelectorAll('nav button, nav a').forEach(el => {
          const text = el.textContent.trim().toLowerCase();
          if (text === 'dashboard' || text === 'login') {
            el.setAttribute('onclick', `window.location='${target}'`);
            if (el.tagName === 'A') {
              el.setAttribute('href', target);
            }
            el.textContent = 'Dashboard';
          }
        });
      } catch(e) {}
    }
  }

  async function loadSystemConfig() {
    try {
      const res = await fetch('/api/settings/system');
      if (res.ok) {
        const data = await res.json();
        if (data) {
          systemSettings = data;
          applyDynamicConfig();
        }
      }
    } catch (e) {
      console.error('Error loading system settings:', e);
    }
  }

  // ---- Init ----
  window.onPageLoad(function () {
    applyDarkMode();
    
    // Initial apply with local/default config
    applyDynamicConfig();
    
    // Load config from MongoDB database
    loadSystemConfig();

    renderSidebar();
    renderTopBar();

    // Close sidebar on overlay click
    const overlay = document.getElementById('sidebar-overlay');
    if (overlay) overlay.addEventListener('click', toggleMobileSidebar);

    // Page fade-in transition
    document.body.classList.add('page-fade-in');

    // Fetch dashboard stats if on the admin dashboard
    if (currentPage === 'dashboard.html') {
      updateDashboardStats();
    }
  });

  async function updateDashboardStats() {
    try {
      const stats = await apiFetch('/stats');
      if (!stats) return;

      const mappings = {
        'Total Students': stats.totalStudents,
        'Total Teachers': stats.totalTeachers,
        'Total Staff': stats.totalStaff,
        'Total Classes': stats.totalClasses,
        'Pending Admissions': stats.pendingAdmissions,
        'Total Revenue': formatCurrency(stats.totalRevenue || 0),
        'Fee Collections': formatCurrency(stats.feeCollections || 0),
        'Notifications Count': stats.notificationsCount || 0
      };

      document.querySelectorAll('.stat-card').forEach(card => {
        const label = card.querySelector('p')?.textContent;
        const valueEl = card.querySelector('h3');
        if (label && valueEl && mappings[label] !== undefined) {
          valueEl.textContent = mappings[label];
        }
      });
    } catch (e) {
      console.error('Error updating stats:', e);
    }
  }

})();

/**
 * Fast image upload: Sharp optimize on server â†’ Cloudinary CDN URL.
 * @param {File} file
 * @param {string} category - student | staff | program | facility | logo | document | general
 * @param {{ onStart?: () => void, onDone?: (url: string) => void }} [hooks]
 * @returns {Promise<string|null>} Cloudinary or local URL
 */
window.fetchWithTimeout = async function fetchWithTimeout(url, options = {}, ms = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. Please try again or submit without large files.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

window.uploadOptimizedFile = async function uploadOptimizedFile(file, category = 'general', hooks = {}) {
  if (!file || !file.size) return null;
  hooks.onStart?.();
  const formData = new FormData();
  formData.append('file', file);
  formData.append('category', category);
  const res = await fetchWithTimeout('/api/upload', { method: 'POST', body: formData }, 25000);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Upload failed');
  hooks.onDone?.(data.url);
  return data.url;
};

/** Preview URL for img src (Cloudinary auto-format or local path) */
window.resolveImageUrl = function resolveImageUrl(url) {
  if (!url) return '';
  if (url.startsWith('http')) {
    if (url.includes('res.cloudinary.com') && !url.includes('/f_auto,q_auto')) {
      return url.replace('/image/upload/', '/image/upload/f_auto,q_auto/');
    }
    return url;
  }
  return url.startsWith('/') ? url : `/${url}`;
};

window.showTableSkeleton = function showTableSkeleton(tbody, colCount = 7, rowCount = 6) {
  if (!tbody) return;
  const cell = '<td class="py-3 px-4"><div class="skeleton h-4 w-full rounded"></div></td>';
  const row = `<tr>${cell.repeat(colCount)}</tr>`;
  tbody.innerHTML = row.repeat(rowCount);
};

window.optimizePublicImages = function optimizePublicImages() {
  document.querySelectorAll('img:not([loading])').forEach((img) => {
    if (img.closest('nav')) return;
    img.loading = 'lazy';
    img.decoding = 'async';
    if (!img.sizes && img.classList.contains('w-full')) {
      img.sizes = '(max-width: 768px) 100vw, 50vw';
    }
  });
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => window.optimizePublicImages());
} else {
  window.optimizePublicImages();
}


/* =========================================================================
   Global Date Filter + A4 Print / PDF Download Toolbar (All Dashboard Pages)
   ========================================================================= */
(function initGlobalDateAndPrintToolbar() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  function parseRowDate(text) {
    if (!text) return null;
    // Match YYYY-MM-DD
    const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
    if (iso) return new Date(`${iso[1]}-${iso[2]}-${iso[3]}T00:00:00`);
    // Match MM/DD/YYYY or DD/MM/YYYY
    const slash = text.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/);
    if (slash) {
      const a = Number(slash[1]), b = Number(slash[2]), y = Number(slash[3]);
      // Support both US M/D/Y and PK D/M/Y cleanly
      const month = a > 12 ? b : a;
      const day = a > 12 ? a : b;
      const d = new Date(y, month - 1, day);
      if (!isNaN(d.getTime())) return d;
    }
    // Match "28 Dec 2026" or "Dec 28, 2026"
    const named = text.match(/\b(\d{1,2}\s+[A-Za-z]{3,9}\s+20\d{2}|[A-Za-z]{3,9}\s+\d{1,2},?\s+20\d{2})\b/);
    if (named) {
      const d = new Date(named[1]);
      if (!isNaN(d.getTime())) return d;
    }
    return null;
  }

  function applyGlobalDateFilter() {
    const fromVal = document.getElementById('qurtaba-date-from')?.value || '';
    const toVal = document.getElementById('qurtaba-date-to')?.value || '';
    const statusEl = document.getElementById('qurtaba-date-status');
    const fromDate = fromVal ? new Date(`${fromVal}T00:00:00`) : null;
    const toDate = toVal ? new Date(`${toVal}T23:59:59`) : null;

    const rows = document.querySelectorAll('main table tbody tr');
    let visible = 0;
    let total = 0;

    rows.forEach((tr) => {
      if (tr.querySelector('td[colspan]')) return;
      total++;
      if (!fromDate && !toDate) {
        tr.style.display = '';
        visible++;
        return;
      }
      const d = parseRowDate(tr.textContent || '');
      if (!d) {
        // Keep rows without explicit dates visible unless strictly filtered out
        tr.style.display = '';
        visible++;
        return;
      }
      const okFrom = !fromDate || d >= fromDate;
      const okTo = !toDate || d <= toDate;
      if (okFrom && okTo) {
        tr.style.display = '';
        visible++;
      } else {
        tr.style.display = 'none';
      }
    });

    if (statusEl) {
      if (!fromVal && !toVal) {
        statusEl.textContent = '';
      } else {
        statusEl.textContent = total > 0 ? `Showing ${visible} of ${total} rows` : 'Filter active';
      }
    }

    const printRangeEl = document.getElementById('qurtaba-print-date-range');
    if (printRangeEl) {
      printRangeEl.textContent =
        fromVal || toVal
          ? `Date Filter: ${fromVal || 'Start'} to ${toVal || 'Present'}`
          : 'Date Filter: All Records';
    }
  }

  window.printA4Page = function printA4Page() {
    applyGlobalDateFilter();
    const stampEl = document.getElementById('qurtaba-print-timestamp');
    if (stampEl) {
      stampEl.textContent = `Printed: ${new Date().toLocaleString('en-PK')}`;
    }
    window.print();
  };

  function mountToolbar() {
    if (document.body.getAttribute('data-no-global-toolbar') === 'true') return;
    if (document.body.classList.contains('public-site')) return;
    const page = (window.location.pathname.split('/').pop() || '').toLowerCase();
    const skipPages = [
      '', 'index.html', 'login.html', 'about.html', 'contact.html', 'gallery.html',
      'verification.html', 'student-admission.html', 'activities.html', 'achievements.html', 'programs.html',
      'results2.html', 'collect-fee.html', 'offline.html',
    ];
    if (skipPages.includes(page)) return;
    if (document.getElementById('qurtaba-global-toolbar')) return;

    const mainEl = document.querySelector('main');
    if (!mainEl) return;

    const pageTitle =
      document.getElementById('topbar')?.getAttribute('data-title') ||
      document.title.split('-')[0].trim() ||
      'School Report';

    // 1. Official Print-Only A4 Header
    const printHeader = document.createElement('div');
    printHeader.className = 'qurtaba-print-only';
    printHeader.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #1e1b4b;padding-bottom:10px;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <img src="logo.jpg" alt="Logo" style="width:52px;height:52px;object-fit:contain;" />
          <div>
            <div style="font-size:16px;font-weight:900;color:#1e1b4b;text-transform:uppercase;">Qurtaba Academy School of Excellence Bela</div>
            <div style="font-size:9.5px;color:#475569;">Near AC Office Bela, Lasbela &bull; +92 331 2493233</div>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:13px;font-weight:800;color:#0f172a;text-transform:uppercase;">${pageTitle}</div>
          <div id="qurtaba-print-date-range" style="font-size:9.5px;color:#334155;">Date Filter: All Records</div>
          <div id="qurtaba-print-timestamp" style="font-size:9px;color:#64748b;"></div>
        </div>
      </div>`;

    // 2. Interactive Date Filter + A4 Print / PDF Toolbar (screen only)
    const toolbar = document.createElement('div');
    toolbar.id = 'qurtaba-global-toolbar';
    toolbar.className =
      'no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-4 py-3 shadow-xs';
    toolbar.innerHTML = `
      <div class="flex flex-wrap items-center gap-2.5 text-xs">
        <span class="font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1">
          <span class="material-symbols-outlined text-[16px] text-primary">calendar_today</span>
          Date Filter:
        </span>
        <label class="flex items-center gap-1.5 text-slate-500">
          <span>From</span>
          <input type="date" id="qurtaba-date-from" class="rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1 text-xs bg-transparent" />
        </label>
        <label class="flex items-center gap-1.5 text-slate-500">
          <span>To</span>
          <input type="date" id="qurtaba-date-to" class="rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1 text-xs bg-transparent" />
        </label>
        <button type="button" id="qurtaba-date-clear" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200">
          Clear
        </button>
        <span id="qurtaba-date-status" class="text-[11px] font-semibold text-indigo-600"></span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" onclick="window.printA4Page()" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors">
          <span class="material-symbols-outlined text-[16px]">print</span>
          A4 Print / Save PDF
        </button>
        <a href="/sync-hub" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors">
          <span class="material-symbols-outlined text-[16px]">download</span>
          Excel / PDF Backup
        </a>
      </div>`;

    // 3. Official Print-Only Developer Credit Footer
    const printFooter = document.createElement('div');
    printFooter.className = 'qurtaba-print-only';
    printFooter.innerHTML = `
      <div style="margin-top:24px;padding-top:8px;border-top:1px dashed #94a3b8;display:flex;justify-content:space-between;font-size:9px;color:#475569;">
        <span>Qurtaba Academy School of Excellence Bela — Official Record</span>
        <span style="font-weight:700;color:#0f172a;">Designed &amp; Developed by Roonjha Developers</span>
      </div>`;

    mainEl.insertBefore(toolbar, mainEl.firstChild);
    mainEl.insertBefore(printHeader, toolbar);
    mainEl.appendChild(printFooter);

    document.getElementById('qurtaba-date-from')?.addEventListener('change', applyGlobalDateFilter);
    document.getElementById('qurtaba-date-to')?.addEventListener('change', applyGlobalDateFilter);
    document.getElementById('qurtaba-date-clear')?.addEventListener('click', () => {
      const f = document.getElementById('qurtaba-date-from');
      const t = document.getElementById('qurtaba-date-to');
      if (f) f.value = '';
      if (t) t.value = '';
      applyGlobalDateFilter();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(mountToolbar, 120));
  } else {
    setTimeout(mountToolbar, 120);
  }
})();
