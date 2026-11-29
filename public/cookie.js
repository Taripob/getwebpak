/* แบนเนอร์คุกกี้/ความเป็นส่วนตัว + หน้านโยบาย (ข้อความจาก i18n) */
(() => {
  'use strict';
  const K = 'ws_cookie';
  const T = (k, v) => I18n.t(k, v);
  const { esc } = U;
  const read = () => { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { return null; } };
  const save = (all) => { try { localStorage.setItem(K, JSON.stringify({ v: 1, all, at: Date.now() })); } catch (e) { /* ไม่รองรับ */ } };

  function bar() {
    let b = document.getElementById('ckBar');
    if (b) return b;
    b = document.createElement('div');
    b.id = 'ckBar'; b.className = 'ck'; b.hidden = true;
    b.setAttribute('role', 'dialog'); b.setAttribute('aria-live', 'polite');
    document.body.appendChild(b);
    return b;
  }
  function draw() {
    const b = bar();
    b.innerHTML = `<h3>${esc(T('ck.t'))}</h3><p>${esc(T('ck.p'))}</p>
      <div class="row"><button class="btn btn-primary" type="button" data-ck="all">${esc(T('ck.all'))}</button><button class="btn btn-ghost" type="button" data-ck="min">${esc(T('ck.min'))}</button></div>
      <button class="link-btn pv-l" type="button" data-privacy>${esc(T('ck.pv'))}</button>`;
  }
  function policy() {
    let m = document.getElementById('pvM');
    if (m) m.remove();
    m = document.createElement('div');
    m.className = 'modal'; m.id = 'pvM'; m.hidden = true;
    const sec = [1, 2, 3, 4, 5, 6].map((i) => `<h4>${esc(T('pv.h' + i))}</h4><p>${esc(T('pv.p' + i))}</p>`).join('');
    m.innerHTML = `<div class="sheet lg pvc" role="dialog" aria-modal="true"><button class="x" data-close type="button" aria-label="×">✕</button><h2>${esc(T('pv.t'))}</h2><p class="muted sm">${esc(T('pv.up'))}</p>${sec}
      <div class="row" style="margin-top:16px"><button class="btn btn-ghost" type="button" data-ck-reset>${esc(T('ck.re'))}</button></div></div>`;
    document.body.appendChild(m);
    U.openM(m);
  }

  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-ck]');
    if (c) { save(c.dataset.ck === 'all'); bar().hidden = true; return; }
    if (e.target.closest('[data-privacy]')) { e.preventDefault(); const d = document.getElementById('navLinks'); if (d) d.classList.remove('open'); const bg = document.getElementById('drawerBg'); if (bg) bg.classList.remove('open'); policy(); return; }
    if (e.target.closest('[data-ck-reset]')) { try { localStorage.removeItem(K); } catch (x) { /* ไม่รองรับ */ } const m = document.getElementById('pvM'); if (m) U.closeM(m); draw(); bar().hidden = false; }
  });
  document.addEventListener('lang:change', () => { draw(); const m = document.getElementById('pvM'); if (m && !m.hidden) policy(); });

  draw();
  const introWill = (() => { try { return (location.pathname === '/' || location.pathname === '/index.html') && (!sessionStorage.getItem('ws_intro') || /[?&]intro\b/.test(location.search)); } catch (e) { return false; } })();
  const showBar = () => { if (!read()) bar().hidden = false; };
  if (introWill) { document.addEventListener('intro:done', () => setTimeout(showBar, 500), { once: true }); setTimeout(() => { if (!document.getElementById('intro')) showBar(); }, 9000); }
  else setTimeout(showBar, 700);
})();
