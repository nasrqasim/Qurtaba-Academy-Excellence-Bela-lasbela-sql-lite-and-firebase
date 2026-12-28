/**
 * Shared certificate rendering, QR generation, and PDF export.
 * PDF captures #certificate-print-area exactly as shown on screen.
 */
(function (global) {
  const CERT_CAPTURE_WIDTH = 1100;

  let branding = {
    schoolName: 'Qurtaba Academy of Excellence Bela',
    schoolLogo: 'logo.jpg'
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDate(d) {
    if (!d) return '—';
    const dt = new Date(d);
    return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function resolveImg(url) {
    if (!url) return '';
    if (typeof global.resolveImageUrl === 'function') return global.resolveImageUrl(url);
    if (url.startsWith('http')) return url;
    return url.startsWith('/') ? url : `/${url}`;
  }

  function verificationPageUrl(verificationId) {
    const base = global.location.origin + global.location.pathname.replace(/[^/]+$/, 'verification.html');
    return `${base}?search=${encodeURIComponent(verificationId || '')}`;
  }

  async function loadBranding() {
    try {
      const res = await fetch('/api/settings/system');
      if (res.ok) {
        const data = await res.json();
        if (data.schoolName) branding.schoolName = data.schoolName;
        if (data.schoolLogo) branding.schoolLogo = resolveImg(data.schoolLogo);
      }
    } catch { /* defaults */ }
    return branding;
  }

  function watermarkText(name) {
    const parts = name.split(' ').filter(Boolean);
    return (parts.slice(0, 2).join(' ') || 'ACADEMY').toUpperCase();
  }

  function buildBodyParagraph(student, schoolName) {
    const isGrad = student.verificationStatus === 'graduated';
    const sn = escapeHtml(schoolName);
    const cls = escapeHtml(student.class || '—');
    const roll = escapeHtml(student.admissionNumber || '—');
    const certNum = escapeHtml(student.certificateNumber || '—');
    const year = escapeHtml(student.passingYear || '—');

    if (isGrad) {
      return `has successfully completed studies at <strong class="text-primary font-semibold">${sn}</strong>, in program/class <strong class="text-on-surface font-bold uppercase">${cls}</strong>, passing year <strong class="text-on-surface font-bold">${year}</strong>, Certificate No. <strong class="font-mono font-bold text-on-surface">${certNum}</strong>.`;
    }
    return `is a registered and validated student of <strong class="text-primary font-semibold">${sn}</strong>, enrolled in <strong class="text-on-surface font-bold uppercase">${cls}</strong> with Roll / Admission ID <strong class="font-mono font-bold text-on-surface">${roll}</strong>.`;
  }

  function buildMetaGrid(student, schoolName) {
    const isGrad = student.verificationStatus === 'graduated';
    const registrar = escapeHtml((schoolName || branding.schoolName).split(' ')[0] + ' Registrar');
    if (isGrad) {
      return `
        <div class="text-center md:text-left"><p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider font-headline">Passing Year</p><p id="cert-meta-passing" class="text-sm font-bold text-on-surface mt-1">${escapeHtml(student.passingYear || '—')}</p></div>
        <div class="text-center md:text-left"><p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider font-headline">Certificate No.</p><p id="cert-meta-certnum" class="text-sm font-mono font-bold text-primary mt-1">${escapeHtml(student.certificateNumber || '—')}</p></div>
        <div class="text-center md:text-left"><p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider font-headline">Verification ID</p><p id="cert-verification-id" class="text-sm font-mono font-bold text-primary mt-1">${escapeHtml(student.verificationId)}</p></div>
        <div class="text-center md:text-left"><p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider font-headline">Graduation Status</p><p id="cert-meta-status" class="text-sm font-bold text-emerald-600 mt-1 inline-flex items-center gap-2"><span class="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" style="vertical-align: middle;"></span><span>Passed Out</span></p></div>`;
    }
    return `
        <div class="text-center md:text-left"><p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider font-headline">Admission Date</p><p id="cert-admission-date" class="text-sm font-bold text-on-surface mt-1">${formatDate(student.admissionDate)}</p></div>
        <div class="text-center md:text-left"><p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider font-headline">Verification ID</p><p id="cert-verification-id" class="text-sm font-mono font-bold text-primary mt-1">${escapeHtml(student.verificationId)}</p></div>
        <div class="text-center md:text-left"><p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider font-headline">Registry Authority</p><p id="cert-registrar" class="text-sm font-bold text-on-surface mt-1">${registrar}</p></div>
        <div class="text-center md:text-left"><p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider font-headline">Enrolment Status</p><p id="cert-meta-status" class="text-sm font-bold text-emerald-600 mt-1 inline-flex items-center gap-2"><span class="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" style="vertical-align: middle;"></span><span>Currently Enrolled</span></p></div>`;
  }

  function renderCertificate(student) {
    const area = document.getElementById('certificate-print-area');
    if (!area) return;

    const schoolName = student.schoolName || branding.schoolName;
    const logo = resolveImg(student.schoolLogo || branding.schoolLogo) || 'logo.jpg';
    const isGrad = student.verificationStatus === 'graduated';
    const badgeText = isGrad ? 'Verified Graduate' : 'Credential Verified';
    const statusBanner = isGrad ? 'VERIFIED GRADUATE' : 'VERIFIED STUDENT';
    const wm = watermarkText(schoolName);
    const photoUrl = student.image ? resolveImg(student.image) : '';
    const qrUrl = verificationPageUrl(student.verificationId);
    const board = `${schoolName} Governance Board`;

    area.innerHTML = `
      <div class="absolute inset-3 border border-primary/15 pointer-events-none rounded-2xl z-[1]"></div>
      <p class="cert-watermark" aria-hidden="true">${escapeHtml(wm)}</p>

      <div class="cert-layout relative z-[2]">
        <!-- Header: logo + title | badge (never overlaps photo) -->
        <div class="cert-header grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-center border-b-2 border-primary/15 pb-6 mb-6">
          <div class="flex items-center gap-4 min-w-0">
            <div class="w-20 h-20 rounded-xl bg-primary/5 border-2 border-primary/20 flex items-center justify-center shrink-0 overflow-hidden">
              <img id="cert-logo" src="${escapeHtml(logo)}" alt="School Logo" crossorigin="anonymous" class="w-14 h-14 object-contain"/>
            </div>
            <div class="text-center md:text-left min-w-0">
              <h2 id="cert-school-name" class="font-cinzel text-lg md:text-2xl font-bold tracking-tight text-primary leading-tight">${escapeHtml(schoolName.toUpperCase())}</h2>
              <p id="cert-school-subtitle" class="font-headline text-[10px] md:text-xs font-semibold text-on-surface-variant tracking-[0.2em] uppercase mt-1">PAKISTAN - OFFICIAL REGISTRY</p>
            </div>
          </div>
          <div class="cert-badge flex items-center justify-center md:justify-end gap-2 bg-emerald-500 text-white px-5 py-2.5 rounded-full shadow-lg shrink-0 w-fit mx-auto md:mx-0 md:ml-auto" style="box-shadow: 0 4px 15px rgba(16,185,129,0.35);">
            <span class="cert-badge-icon text-[18px] font-black leading-none">✓</span>
            <span class="text-xs font-black tracking-wide uppercase">${escapeHtml(badgeText)}</span>
          </div>
        </div>

        <!-- Body: text column + photo-only column (isolated) -->
        <div class="cert-body grid grid-cols-1 md:grid-cols-[1fr_7.5rem] gap-6 md:gap-8 items-start mb-2">
          <div class="cert-text text-center md:text-left space-y-4 py-2 md:pr-2">
            <h3 class="font-serif italic text-xl md:text-2xl text-on-surface-variant">This is to certify that</h3>
            <h1 id="cert-fullname" class="font-cinzel text-2xl md:text-4xl font-extrabold text-primary tracking-wide leading-tight">${escapeHtml((student.fullName || '').toUpperCase())}</h1>
            <p class="font-serif italic text-base md:text-lg text-on-surface-variant">
              son/daughter of <span id="cert-fathername" class="font-headline not-italic font-bold text-on-surface uppercase">${escapeHtml((student.fatherName || 'Not Specified').toUpperCase())}</span>
            </p>
            <p id="cert-body-text" class="font-headline text-sm md:text-base leading-relaxed text-on-surface-variant max-w-xl mx-auto md:mx-0 px-2 md:px-0">
              ${buildBodyParagraph(student, schoolName)}
            </p>
          </div>
          <div class="cert-photo-col flex flex-col items-center justify-start mx-auto md:mx-0 w-[7.5rem] shrink-0">
            ${photoUrl
              ? `<img id="cert-photo" src="${escapeHtml(photoUrl)}" alt="Student photo" crossorigin="anonymous" class="w-24 h-32 object-cover rounded-lg border-2 border-primary/30 bg-white shadow-md block"/>
                 <p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider mt-2 text-center">Student Photo</p>`
              : `<div class="w-24 h-32 rounded-lg border-2 border-dashed border-primary/25 bg-surface-container flex items-center justify-center text-[9px] text-on-surface-variant text-center px-1">No Photo</div>`}
          </div>
        </div>

        <div id="cert-meta-grid" class="grid grid-cols-2 md:grid-cols-4 gap-4 bg-[#f0ecf9] border border-primary/10 rounded-2xl p-5 mt-6">
          ${buildMetaGrid(student, schoolName)}
        </div>

        <div class="cert-footer grid grid-cols-1 md:grid-cols-3 gap-6 mt-10 pt-6 border-t-2 border-primary/15 items-end">
          <div class="text-center">
            <p class="font-cinzel text-[10px] md:text-xs font-bold text-on-surface tracking-wide">ADMINISTRATION OFFICE</p>
            <p class="text-[10px] text-on-surface-variant italic my-2">System Verified</p>
            <div class="w-full max-w-[8rem] h-0.5 bg-primary/40 mx-auto"></div>
            <p class="text-[9px] text-on-surface-variant font-medium mt-1">Pakistan</p>
          </div>
          <div class="flex flex-col items-center gap-1">
            <p class="text-[9px] font-bold text-on-surface-variant uppercase tracking-wider">Scan to Verify</p>
            <div id="cert-qr-wrap" class="bg-white p-2 rounded-lg border border-primary/15 shadow-sm">
              <canvas id="cert-qr-canvas" width="88" height="88" class="block"></canvas>
            </div>
            <p id="cert-qr-label" class="text-[8px] font-mono text-primary font-bold">${escapeHtml(student.verificationId)}</p>
          </div>
          <div class="text-center">
            <p class="font-cinzel text-[10px] md:text-xs font-bold text-on-surface tracking-wide">OFFICIAL REGISTRAR SEALS</p>
            <div class="w-10 h-10 rounded-full bg-emerald-100 border-2 border-emerald-500 flex items-center justify-center mx-auto my-2" style="box-shadow: 0 2px 8px rgba(16,185,129,0.2);">
              <span class="text-emerald-600 text-[20px] font-black leading-none">✓</span>
            </div>
            <div class="w-full max-w-[8rem] h-0.5 bg-primary/40 mx-auto"></div>
            <p id="cert-board" class="text-[9px] text-on-surface-variant font-medium mt-1 px-2">${escapeHtml(board)}</p>
          </div>
        </div>
      </div>`;

    area.dataset.verificationId = student.verificationId || '';
    area.dataset.status = student.verificationStatus || 'enrolled';

    const banner = document.getElementById('cert-success-banner');
    if (banner) {
      banner.innerHTML = `<span class="material-symbols-outlined text-[20px]">check_circle</span> ${escapeHtml(statusBanner)} — ${escapeHtml(student.enrollmentLabel || (isGrad ? 'Passed Out' : 'Currently Enrolled'))}`;
    }

    drawQr(student.verificationId, qrUrl);
  }

  async function drawQr(verificationId, targetUrl) {
    const canvas = document.getElementById('cert-qr-canvas');
    if (!canvas || !verificationId) return;

    const url = targetUrl || verificationPageUrl(verificationId);

    if (typeof QRCode !== 'undefined') {
      try {
        await QRCode.toCanvas(canvas, url, {
          width: 88,
          margin: 1,
          color: { dark: '#3525cd', light: '#ffffff' }
        });
        return;
      } catch (e) {
        console.warn('QRCode lib failed', e);
      }
    }

    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, 88, 88);
      ctx.drawImage(img, 0, 0, 88, 88);
    };
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=88x88&data=${encodeURIComponent(url)}`;
  }

  function waitForImages(root) {
    const imgs = root.querySelectorAll('img');
    return Promise.all(Array.from(imgs).map(img => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise(resolve => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
        setTimeout(resolve, 4000);
      });
    }));
  }

  async function downloadCertificatePdf() {
    const area = document.getElementById('certificate-print-area');
    const btn = document.getElementById('btn-download-cert');
    if (!area || !area.dataset.verificationId) {
      alert('Please verify a student first, then download the certificate.');
      return;
    }

    const vid = area.dataset.verificationId;
    const filename = `Certificate-${vid.replace(/[^a-zA-Z0-9-_]/g, '-')}.pdf`;
    const prevHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = 'Generating PDF...';
    }

    let captureHost = document.getElementById('cert-pdf-capture-host');
    if (!captureHost) {
      captureHost = document.createElement('div');
      captureHost.id = 'cert-pdf-capture-host';
      document.body.appendChild(captureHost);
    }

    try {
      if (typeof html2canvas === 'undefined' || !global.jspdf) {
        throw new Error('PDF libraries not loaded');
      }

      const clone = area.cloneNode(true);
      clone.removeAttribute('id');
      // Remove watermark text from PDF to keep it clean
      const watermark = clone.querySelector('.cert-watermark');
      if (watermark) watermark.remove();
      clone.style.width = CERT_CAPTURE_WIDTH + 'px';
      clone.style.maxWidth = CERT_CAPTURE_WIDTH + 'px';
      clone.style.margin = '0';
      clone.style.boxShadow = 'none';

      captureHost.innerHTML = '';
      captureHost.className = 'cert-pdf-capture-host';
      captureHost.appendChild(clone);

      await waitForImages(clone);
      await drawQrOnClone(clone);
      await new Promise(r => setTimeout(r, 400));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      const canvas = await html2canvas(clone, {
        scale: 3,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        width: CERT_CAPTURE_WIDTH,
        windowWidth: CERT_CAPTURE_WIDTH
      });

      if (!canvas.width || !canvas.height) throw new Error('Empty canvas');

      const { jsPDF } = global.jspdf;
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2;
      let drawW = maxW;
      let drawH = (canvas.height * drawW) / canvas.width;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = (canvas.width * drawH) / canvas.height;
      }
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.98), 'JPEG', x, y, drawW, drawH);
      pdf.save(filename);
    } catch (err) {
      console.error('PDF error:', err);
      alert('PDF export failed. Use Print → Save as PDF for best results.');
      global.print();
    } finally {
      captureHost.innerHTML = '';
      captureHost.className = '';
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = prevHtml || '<span class="material-symbols-outlined">download</span> Print / Download Certificate (PDF)';
      }
    }
  }

  async function drawQrOnClone(clone) {
    const canvas = clone.querySelector('#cert-qr-canvas');
    const srcCanvas = document.getElementById('cert-qr-canvas');
    if (!canvas || !srcCanvas) return;
    const ctx = canvas.getContext('2d');
    if (srcCanvas.width > 0) {
      ctx.drawImage(srcCanvas, 0, 0, 88, 88);
    }
  }

  global.CertificateSystem = {
    branding,
    loadBranding,
    renderCertificate,
    downloadCertificatePdf,
    verificationPageUrl,
    escapeHtml
  };

  global.downloadCertificatePdf = downloadCertificatePdf;
})(window);
