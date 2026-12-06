/* ธีมเทศกาล: คริสต์มาส & ปีใหม่ 2027 (หิมะตก ไฟประดับใต้เมนู แถบอวยพร นับถอยหลังปีใหม่)
   โหมด auto = เปิดเองตั้งแต่ 1 ธ.ค. 2026 ถึง 15 ม.ค. 2027 (ตามเวลาไทย) / on = เปิดตลอด / off = ปิด
   แอดมินตั้งที่ หลังร้าน > ตั้งค่า > ธีมเทศกาล  ดูตัวอย่างด้วย ?season=on */
(() => {
  'use strict';
  const KEY = 'ws_season', DISMISS = 'ws_season_x';
  const NEWYEAR = Date.parse('2027-01-01T00:00:00+07:00');
  const FROM = Date.parse('2026-12-01T00:00:00+07:00'), TO = Date.parse('2027-01-16T00:00:00+07:00');
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ไม่รองรับ */ } } };
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const q = (/[?&]season=(on|off)\b/.exec(location.search) || [])[1];
  const T = (k) => (window.I18n && I18n.t(k)) || k;
  const root = document.documentElement;
  let mode = q || ls.get(KEY) || 'auto', cv = null, raf = 0, flakes = [], banner = null, tick = 0;

  const active = () => mode === 'on' || (mode === 'auto' && Date.now() >= FROM && Date.now() < TO);

  function greeting() {
    const now = Date.now();
    if (now >= NEWYEAR) return { t: T('ss.ny'), n: '' };
    const left = NEWYEAR - now, d = Math.floor(left / 864e5), h = Math.floor(left % 864e5 / 36e5), m = Math.floor(left % 36e5 / 6e4);
    const xmas = now < Date.parse('2026-12-26T00:00:00+07:00');
    return { t: T(xmas ? 'ss.xm' : 'ss.ny0'), n: T('ss.cd').replace('{d}', d).replace('{h}', h).replace('{m}', m) };
  }

  function drawBanner() {
    if (!banner) return;
    const g = greeting();
    banner.querySelector('.ssb-t').textContent = g.t;
    const n = banner.querySelector('.ssb-n'); n.textContent = g.n; n.hidden = !g.n;
    const x = banner.querySelector('.ssb-x'); x.setAttribute('aria-label', T('ss.x')); x.title = T('ss.x');
  }

  function buildBanner() {
    if (banner || ls.get(DISMISS) === new Date().toDateString() || !document.body) return;
    banner = document.createElement('div');
    banner.className = 'ssb'; banner.setAttribute('role', 'status');
    banner.innerHTML = '<span class="ssb-i" aria-hidden="true">✦</span><span class="ssb-t"></span><span class="ssb-n"></span><button type="button" class="ssb-x">×</button>';
    banner.querySelector('.ssb-x').addEventListener('click', () => { ls.set(DISMISS, new Date().toDateString()); banner.remove(); banner = null; clearInterval(tick); });
    document.body.insertBefore(banner, document.body.firstChild);
    drawBanner();
    tick = setInterval(drawBanner, 30000);
  }

  function buildLights() {
    if (document.getElementById('ssLights')) return;
    const nav = document.querySelector('.nav'); if (!nav) return;
    const l = document.createElement('div'); l.id = 'ssLights'; l.className = 'ss-lights'; l.setAttribute('aria-hidden', 'true');
    nav.appendChild(l);
  }

  function size() { if (!cv) return; cv.width = innerWidth; cv.height = innerHeight; }
  function seed() {
    const n = innerWidth < 600 ? 28 : 64;
    flakes = Array.from({ length: n }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 1.2 + Math.random() * 2.8, v: .35 + Math.random() * .9, s: Math.random() * 6.28, a: .35 + Math.random() * .5 }));
  }
  function frame() {
    const c = cv.getContext('2d'), dark = root.getAttribute('data-theme') === 'dark';
    c.clearRect(0, 0, cv.width, cv.height);
    for (const f of flakes) {
      f.y += f.v; f.s += .012; f.x += Math.sin(f.s) * .35;
      if (f.y > cv.height + 6) { f.y = -6; f.x = Math.random() * cv.width; }
      c.beginPath(); c.arc(f.x, f.y, f.r, 0, 6.2832);
      c.fillStyle = dark ? 'rgba(255,255,255,' + f.a + ')' : 'rgba(120,160,230,' + (f.a * .85) + ')';
      c.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  function startSnow() {
    if (cv || reduced() || !document.body) return;
    cv = document.createElement('canvas'); cv.className = 'ss-snow'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv); size(); seed(); frame();
  }
  function stopSnow() { cancelAnimationFrame(raf); if (cv) cv.remove(); cv = null; }

  function on() {
    root.setAttribute('data-season', 'xmas');
    const go = () => { buildBanner(); buildLights(); startSnow(); };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  }
  function off() {
    root.removeAttribute('data-season'); stopSnow(); clearInterval(tick);
    if (banner) { banner.remove(); banner = null; }
    const l = document.getElementById('ssLights'); if (l) l.remove();
  }
  function sync() { if (active()) on(); else off(); }

  addEventListener('resize', () => { size(); seed(); });
  document.addEventListener('visibilitychange', () => { if (!cv) return; if (document.hidden) cancelAnimationFrame(raf); else frame(); });
  document.addEventListener('lang:change', drawBanner);
  document.addEventListener('nav:render', () => { if (active()) buildLights(); });

  window.Season = { set(m) { if (q) return; m = ['on', 'off'].includes(m) ? m : 'auto'; if (m === mode) return; mode = m; ls.set(KEY, m); sync(); } };
  sync();
})();
