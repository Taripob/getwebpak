(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => Number(n || 0).toLocaleString('en-US');
  const fmtDate = (ts) => (ts ? new Date(ts).toLocaleDateString(document.documentElement.lang || 'th', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
  const fmtDT = (ts) => (ts ? new Date(ts).toLocaleString(document.documentElement.lang || 'th', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-');
  const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* ไม่รองรับ */ } },
  };
  const KEY = { admin: 'ws_token', member: 'ws_mtoken' };
  const token = (kind) => ls.get(KEY[kind]);
  const setToken = (kind, v) => ls.set(KEY[kind], v);

  let tt = null;
  function toast(msg, bad) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    t.className = 'toast' + (bad ? ' bad' : '');
    t.hidden = false;
    clearTimeout(tt);
    tt = setTimeout(() => { t.hidden = true; }, 3600);
  }

  async function api(path, o = {}) {
    const headers = {};
    const init = { method: o.method || 'GET', headers };
    const t = o.auth ? token(o.auth) : null;
    if (t) headers.Authorization = 'Bearer ' + t;
    if (o.json !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(o.json); }
    else if (o.body) { headers['Content-Type'] = o.contentType || 'application/octet-stream'; init.body = o.body; }
    let res;
    try { res = await fetch('/api' + path, init); }
    catch (e) { throw Object.assign(new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่'), { status: 0 }); }
    if (!res.ok) {
      let d = {};
      try { d = await res.json(); } catch (e) { /* ไม่ใช่ JSON */ }
      if (res.status === 401 && o.auth) setToken(o.auth, null);
      throw Object.assign(new Error(d.error || ('เกิดข้อผิดพลาด (' + res.status + ')')), { status: res.status });
    }
    return o.raw ? res : res.json();
  }

  let pubP = null;
  const pub = () => pubP || (pubP = api('/public').catch((e) => { pubP = null; throw e; }));

  /* ---------- modal ---------- */
  const openM = (el) => { el.hidden = false; document.body.classList.add('lock'); };
  const closeM = (el) => { el.hidden = true; if (!$$('.modal:not([hidden])').length) document.body.classList.remove('lock'); };
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.classList && t.classList.contains('modal') && !t.dataset.sticky) { closeM(t); return; }
    const x = t.closest && t.closest('[data-close]');
    if (x) { const m = x.closest('.modal'); if (m) closeM(m); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const m = $$('.modal:not([hidden])').pop();
    if (m && !m.dataset.sticky) closeM(m);
  });

  /* ---------- รูป ---------- */
  function resizeImage(file, max = 1200, q = 0.82) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        const s = Math.min(1, max / im.naturalWidth, 8000 / im.naturalHeight);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * s));
        c.height = Math.max(1, Math.round(im.naturalHeight * s));
        const x = c.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error('แปลงรูปไม่สำเร็จ'))), 'image/jpeg', q);
      };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('เปิดไฟล์รูปไม่ได้ กรุณาเลือกไฟล์ภาพ (JPG/PNG)')); };
      im.src = url;
    });
  }

  /* ---------- ลายน้ำ (ตัวอักษรแบรนด์ Getwebpak โปร่งแสง ปรับสีตามโหมดกลางวัน/กลางคืน) ---------- */
  let wmOn = false;
  function drawWm() {
    const el = $('#wm');
    if (!el) return;
    if (!wmOn) { el.style.backgroundImage = 'none'; return; }
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const fill = dark ? '#FFFFFF' : '#1F3FA8';
    const op = dark ? '0.07' : '0.085';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="190"><text x="150" y="100" text-anchor="middle" transform="rotate(-24 150 95)" font-family="Bai Jamjuree,Arial,sans-serif" font-weight="700" font-size="22" letter-spacing="1.5" fill="${fill}" fill-opacity="${op}">Getwebpak</text></svg>`;
    el.style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  }
  function watermark(text) {
    let el = $('#wm');
    if (!el) {
      el = document.createElement('div'); el.id = 'wm'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el);
      new MutationObserver(drawWm).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }
    wmOn = !!text;
    drawWm();
  }

  /* ---------- LINE ---------- */
  const lineId = (s) => { const id = String((s && s.lineId) || '@138xfjpp').trim(); return id.charAt(0) === '@' ? id : '@' + id; };
  function openLine(s, text) {
    window.open('https://line.me/R/oaMessage/' + encodeURIComponent(lineId(s)) + '/?' + encodeURIComponent(text || 'สนใจสอบถามครับ/ค่ะ'), '_blank', 'noopener');
  }

  /* เขียนข้อความแบบตัวเขียนมือ: เล่นแอนิเมชันใหม่เฉพาะเมื่อข้อความเปลี่ยน */
  function handwrite(el, text, instant) {
    if (!el || (!instant && el.dataset.txt === text)) return;
    el.dataset.txt = text;
    el.textContent = '';
    const s = document.createElement('span');
    s.className = 'hand' + (instant ? ' done' : '');
    s.textContent = text;
    el.appendChild(s);
    if (instant) return;
    const box = el.closest('.greet, .hw-box') || el.parentElement;
    if (box) { box.classList.remove('hw-go'); void box.offsetWidth; box.classList.add('hw-go'); }
  }

  window.U = { handwrite, $, $$, esc, money, fmtDate, fmtDT, fmtSize, token, setToken, toast, api, pub, openM, closeM, resizeImage, watermark, lineId, openLine };
})();
