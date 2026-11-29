/* หน้าต้อนรับเมื่อเข้าเว็บ: ลูกบาศก์พิกเซลพุ่งเข้ามารวมเป็นโลโก้ → กรอบหกเหลี่ยมถูกวาด → ข้อความทักทายเขียนด้วยลายเส้น → BUILD • LAUNCH • GROW
   แสดงครั้งเดียวต่อการเปิดเบราว์เซอร์หนึ่งรอบ (เพิ่ม ?intro ท้ายลิงก์เพื่อดูซ้ำ) */
(() => {
  'use strict';
  const KEY = 'ws_intro';
  const ss = { get() { try { return sessionStorage.getItem(KEY); } catch (e) { return null; } }, set() { try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* ไม่รองรับ */ } } };
  const force = /[?&]intro\b/.test(location.search);
  if (ss.get() && !force) return;
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;

  const T = (k) => I18n.t(k);
  const esc = U.esc;
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let el = null, started = false;

  function hiMarkup(str) {
    const seg = window.Intl && Intl.Segmenter ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str), (x) => x.segment) : Array.from(str);
    return seg.map((g, i) => (g.trim() === '' ? '<tspan> </tspan>' : `<tspan style="animation-delay:${(2.0 + i * 0.16).toFixed(2)}s,${(3.3 + i * 0.16).toFixed(2)}s">${esc(g)}</tspan>`)).join('');
  }

  function build() {
    const sq = Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.5, d = 55 + Math.random() * 40; // vmax
      const sz = 6 + Math.round(Math.random() * 12);
      const c = ['#1E8CFF', '#12B5FF', '#2F6BFF', '#7FD3FF'][i % 4];
      return `<i class="in-sq" style="--sx:${(Math.cos(a) * d).toFixed(1)}vmax;--sy:${(Math.sin(a) * d * 0.7).toFixed(1)}vmax;--sz:${sz}px;--c:${c};--dl:${(Math.random() * 0.5).toFixed(2)}s"></i>`;
    }).join('');
    const o = document.createElement('div');
    o.id = 'intro'; o.className = 'intro'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'getwebpak');
    o.innerHTML = `<div class="in-grid" aria-hidden="true"></div><div class="in-glow" aria-hidden="true"></div>${sq}
      <button class="in-skip" type="button" data-in-close>${esc(T('in.skip'))}</button>
      <div class="in-stage">
        <div class="in-logo">
          <svg class="in-hex" viewBox="0 0 120 120" aria-hidden="true"><polygon pathLength="1" points="60,6 106,33 106,87 60,114 14,87 14,33"/></svg>
          <div class="brand" aria-label="getwebpak"><span class="lg"><img class="lg-g" src="/logo-g.png" alt="" width="34" height="33"><i class="lg-s s1"></i><i class="lg-s s2"></i><i class="lg-s s3"></i><i class="lg-s s4"></i></span><span class="lg-w"><span class="lg-n"><b>getweb</b><b class="pk">pak</b></span><em class="lg-c">BUILD • LAUNCH • GROW</em></span></div>
        </div>
        <svg class="in-hi" viewBox="0 0 600 110" role="img" aria-label="${esc(T('hi.w'))}"><text x="300" y="78" text-anchor="middle">${hiMarkup(T('hi.w'))}</text></svg>
        <p class="in-t">${esc(T('in.t'))}</p>
        <ul class="in-steps">
          <li style="--i:0"><b>BUILD</b><span>${esc(T('in.b1'))}</span></li>
          <li style="--i:1"><b>LAUNCH</b><span>${esc(T('in.b2'))}</span></li>
          <li style="--i:2"><b>GROW</b><span>${esc(T('in.b3'))}</span></li>
        </ul>
        <div class="in-cta"><button class="btn btn-primary" type="button" data-in-close id="inGo">${esc(T('in.go'))}</button><a class="btn in-ghost" href="/sell">${esc(T('in.sell'))}</a></div>
      </div>`;
    return o;
  }

  function close() {
    if (!el) return;
    const o = el; el = null;
    o.classList.add('out');
    document.body.classList.remove('lock');
    setTimeout(() => { o.remove(); document.dispatchEvent(new Event('intro:done')); }, reduced() ? 0 : 650);
  }

  function show() {
    if (started) return;
    started = true;
    ss.set();
    el = build();
    document.body.appendChild(el);
    document.body.classList.add('lock');
    const hi = el.querySelector('.in-hi');
    if (reduced()) el.classList.add('still');
    try {
      const bb = hi.querySelector('text').getBBox();
      const w = Math.max(300, bb.width + 40);
      hi.setAttribute('viewBox', `${300 - w / 2} 0 ${w} 110`);
    } catch (e) { /* ค่าเริ่มต้น */ }
    setTimeout(() => { const b = document.getElementById('inGo'); if (b) b.focus({ preventScroll: true }); }, reduced() ? 50 : 4600);
  }

  document.addEventListener('click', (e) => { if (e.target.closest('[data-in-close]') || e.target.closest('#intro .in-ghost')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el) close(); });
  document.addEventListener('site:ready', show, { once: true });
  setTimeout(show, 3500); // กรณีโหลดข้อมูลไม่สำเร็จ ก็ยังต้อนรับตามปกติ
})();
