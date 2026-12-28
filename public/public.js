/* Public website enhancements — loaded on marketing pages */
(function () {
  const PUBLIC_PAGES = ['index.html', 'about.html', 'contact.html', 'gallery.html', 'verification.html', 'student-admission.html', 'activities.html', 'achievements.html', 'programs.html', ''];
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  if (!PUBLIC_PAGES.some(p => currentPage.toLowerCase() === p.toLowerCase())) return;

  document.body.classList.add('public-site');

  if (!document.getElementById('public-css')) {
    const link = document.createElement('link');
    link.id = 'public-css';
    link.rel = 'stylesheet';
    link.href = 'public.css';
    document.head.appendChild(link);
  }

  function initNavScroll() {
    const onScroll = () => {
      document.body.classList.toggle('nav-scrolled', window.scrollY > 24);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  function applySchoolWatermark() {
    const name = document.querySelector('.school-name-line1')?.textContent?.trim();
    const line2 = document.querySelector('.school-name-line2')?.textContent?.trim();
    let full = 'Qurtaba Academy of Excellence Bela';
    if (name && line2) full = `${name} ${line2}`.replace(/\s+/g, ' ').trim();
    document.querySelectorAll('.public-school-watermark, .hero-watermark').forEach(el => {
      el.textContent = full;
    });
  }

  const FOOTER_HTML = `
    <div class="container mx-auto px-6 max-w-6xl grid grid-cols-1 md:grid-cols-4 gap-12">
      <div class="space-y-4">
        <div class="flex items-center gap-2">
          <img src="logo.jpg" alt="Logo" class="w-10 h-10 object-contain rounded-lg bg-white/10 p-1"/>
          <span class="footer-brand school-name-lbl">Qurtaba Academy of Excellence Bela</span>
        </div>
        <p class="text-sm opacity-80">Empowering minds, building character, and shaping the future since 2009.</p>
      </div>
      <div class="flex flex-col space-y-3"><h4>Quick Links</h4>
        <a href="index.html">Home</a><a href="about.html">About Us</a><a href="programs.html">Programs</a>
        <a href="activities.html">Activities</a><a href="achievements.html">Achievements</a><a href="gallery.html">Gallery</a><a href="contact.html">Contact</a></div>
      <div class="flex flex-col space-y-3"><h4>Admissions</h4>
        <a href="student-admission.html">Apply Now</a><a href="verification.html">Verify Certificate</a><a href="login.html">Portal</a></div>
      <div class="flex flex-col space-y-3"><h4>Contact</h4>
        <p class="text-sm opacity-80">Near AC Office, Bela, Lasbela, Pakistan</p>
        <p class="text-sm opacity-80">info@qurtabaschoolbela.edu.pk</p>
        <p class="text-sm opacity-80">+92 331 2493233</p></div>
    </div>
    <div class="public-footer-bottom container mx-auto px-6 space-y-2">
      <p>© 2026 Qurtaba Academy of Excellence Bela. All rights reserved.</p>
      <p><a href="https://roonjha-developer.vercel.app/" target="_blank" rel="noopener noreferrer" class="text-yellow-400 font-bold hover:text-yellow-300 transition-colors">Designed and Developed by Roonjha Developers</a></p>
    </div>`;

  const PAGE_HERO = {
    'programs.html': { cls: 'programs', badge: 'Academics', title: 'Academic Programs', sub: 'Explore our diverse educational programs and vocational courses.' },
    'activities.html': { cls: 'activities', badge: 'Campus Life', title: 'Student Activities & Events', sub: 'Sports, houses, festivals, and achievements at Qurtaba Academy.' },
    'achievements.html': { cls: 'activities', badge: 'Pride of Qurtaba', title: 'Our Achievements & Honors', sub: 'Academic toppers, board positions, sports champions, and milestones.' },
    'gallery.html': { cls: 'gallery', badge: 'Our Campus', title: 'Photo Gallery', sub: 'A glimpse into facilities, events, and daily life at our academy.' },
    'contact.html': { cls: 'contact', badge: 'Reach Us', title: 'Contact Us', sub: 'We are here to answer your questions about admissions and school life.' },
    'verification.html': { cls: 'verification', badge: 'Official Registry', title: 'Certificate Verification', sub: 'Verify the authenticity of student certificates issued by our school.' },
    'student-admission.html': { cls: 'admission', badge: 'Join Us', title: 'Student Admission', sub: 'Start your application to Qurtaba Academy of Excellence Bela today.' },
  };

  function upgradeLegacyFooter() {
    const footer = document.querySelector('body.public-site footer:not(.public-footer)');
    if (!footer) return;
    footer.className = 'public-footer';
    footer.innerHTML = FOOTER_HTML;
  }

  function upgradeLegacyHeader() {
    const meta = PAGE_HERO[currentPage.toLowerCase()];
    if (!meta) return;
    const header = document.querySelector('header.pt-32, header.page-hero');
    if (!header || header.classList.contains('page-hero')) return;
    const noPrint = header.classList.contains('no-print') ? ' no-print' : '';
    header.className = `page-hero page-hero--${meta.cls}${noPrint}`;
    header.innerHTML = `
      <div class="page-hero-bg"></div>
      <div class="page-hero-overlay"></div>
      <div class="page-hero-watermark public-school-watermark">Qurtaba Academy of Excellence Bela</div>
      <div class="page-hero-content">
        <span class="page-hero-badge">${meta.badge}</span>
        <h1>${meta.title}</h1>
        <p>${meta.sub}</p>
      </div>`;
  }

  function injectAchievementsNavLink() {
    const isAchPage = currentPage.toLowerCase() === 'achievements.html';
    document.querySelectorAll('nav').forEach(nav => {
      if (nav.querySelector('a[href="achievements.html"]')) return;
      const activitiesLink = nav.querySelector('a[href="activities.html"]');
      if (activitiesLink && activitiesLink.parentElement) {
        const a = document.createElement('a');
        a.href = 'achievements.html';
        a.textContent = 'Achievements';
        a.className = isAchPage
          ? 'text-primary font-bold border-b-2 border-primary pb-1 transition-all text-sm'
          : 'text-on-surface-variant hover:text-primary transition-colors pb-1 text-sm font-medium';
        activitiesLink.insertAdjacentElement('afterend', a);
      }
    });
    // Also inject into any mobile menu drawer that links to activities.html
    document.querySelectorAll('#mobile-menu, [id*="mobile"]').forEach(menu => {
      if (menu.querySelector('a[href="achievements.html"]')) return;
      const actLink = menu.querySelector('a[href="activities.html"]');
      if (actLink) {
        const a = actLink.cloneNode(true);
        a.href = 'achievements.html';
        a.textContent = 'Achievements';
        actLink.insertAdjacentElement('afterend', a);
      }
    });
  }

  function initPublicPage() {
    document.querySelectorAll('nav.fixed').forEach(nav => {
      nav.classList.replace('px-8', 'px-4');
      if (!nav.classList.contains('sm:px-8')) nav.classList.add('sm:px-8');
    });
    injectAchievementsNavLink();
    upgradeLegacyHeader();
    upgradeLegacyFooter();
    applySchoolWatermark();
  }

  const runOnLoad = window.onPageLoad || function (fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  };

  runOnLoad(function () {
    initNavScroll();
    initPublicPage();
    setTimeout(applySchoolWatermark, 400);
  });

  if (document.readyState !== 'loading') {
    initNavScroll();
    initPublicPage();
  } else {
    document.addEventListener('DOMContentLoaded', initPublicPage);
  }
})();
