/* ธีมเทศกาล: คริสต์มาส & ปีใหม่ 2027 สีเขียว-แดง (หิมะตก ไฟประดับกะพริบ ซานตาครอสกับกวางเรนเดียร์ แถบอวยพร นับถอยหลังปีใหม่)
   โหมด auto = เปิดเองตั้งแต่ 1 ธ.ค. 2026 ถึงสิ้นวันที่ 1 ม.ค. 2027 (ตามเวลาไทย) / on = เปิดตลอด / off = ปิด
   แอดมินตั้งที่ หลังร้าน > ตั้งค่า > ธีมเทศกาล  ดูตัวอย่างด้วย ?season=on */
(() => {
  'use strict';
  const KEY = 'ws_season', DISMISS = 'ws_season_x';
  const NEWYEAR = Date.parse('2027-01-01T00:00:00+07:00');
  const FROM = Date.parse('2026-12-01T00:00:00+07:00'), TO = Date.parse('2027-01-02T00:00:00+07:00');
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
    banner.innerHTML = '<span class="ssb-i" aria-hidden="true">🎄</span><span class="ssb-t"></span><span class="ssb-n"></span><button type="button" class="ssb-x">×</button>';
    banner.querySelector('.ssb-x').addEventListener('click', () => { ls.set(DISMISS, new Date().toDateString()); banner.remove(); banner = null; clearInterval(tick); });
    document.body.insertBefore(banner, document.body.firstChild);
    drawBanner();
    tick = setInterval(drawBanner, 30000);
  }

  function buildLights() {
    if (document.getElementById('ssLights')) return;
    const nav = document.querySelector('.nav'); if (!nav) return;
    const l = document.createElement('div'); l.id = 'ssLights'; l.className = 'ss-lights'; l.setAttribute('aria-hidden', 'true');
    l.innerHTML = '<i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i>';
    nav.appendChild(l);
  }


  /* ---------- ซานตาครอส กวางเรนเดียร์ และเลื่อนบิน (วาดเป็น SVG เอง) ---------- */
  const SANTA = '<svg viewBox="0 0 100 112" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="70" r="24" fill="#FFD3B0"/><path d="M24 72Q26 106 50 110Q74 106 76 72Q66 84 50 84Q34 84 24 72Z" fill="#fff"/><ellipse cx="41" cy="80" rx="10" ry="6.5" fill="#fff"/><ellipse cx="59" cy="80" rx="10" ry="6.5" fill="#fff"/><circle cx="50" cy="75" r="4.5" fill="#F29A86"/><circle cx="42" cy="67" r="2.6" fill="#243049"/><circle cx="58" cy="67" r="2.6" fill="#243049"/><circle cx="36" cy="73" r="4.5" fill="#F7A9A0" opacity=".7"/><circle cx="64" cy="73" r="4.5" fill="#F7A9A0" opacity=".7"/><path d="M36 61q6-5 12-1M52 60q6-4 12 1" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M15 54C15 28 33 8 58 8C73 8 85 19 90 34L81 41C77 31 69 26 58 26C46 26 37 36 35 54Z" fill="#D7263D"/><rect x="11" y="46" width="78" height="17" rx="8.5" fill="#fff"/><circle cx="88" cy="35" r="9" fill="#fff"/></svg>';
  const DEER = '<svg viewBox="0 0 100 118" xmlns="http://www.w3.org/2000/svg"><g stroke="#7A4A22" stroke-width="4.5" stroke-linecap="round" fill="none"><path d="M34 40L22 8M27 22L10 17M25 13L26 1"/><path d="M66 40L78 8M73 22L90 17M75 13L74 1"/></g><ellipse cx="20" cy="48" rx="10" ry="6" transform="rotate(-25 20 48)" fill="#A9733C"/><ellipse cx="80" cy="48" rx="10" ry="6" transform="rotate(25 80 48)" fill="#A9733C"/><ellipse cx="50" cy="64" rx="27" ry="30" fill="#B97A3F"/><ellipse cx="50" cy="84" rx="17" ry="13" fill="#EBCBA1"/><circle cx="40" cy="58" r="3.6" fill="#243049"/><circle cx="60" cy="58" r="3.6" fill="#243049"/><circle cx="41.2" cy="56.8" r="1.1" fill="#fff"/><circle cx="61.2" cy="56.8" r="1.1" fill="#fff"/><path d="M42 91Q50 97 58 91" stroke="#6B3E1A" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle class="ss-nose" cx="50" cy="80" r="7.5" fill="#E5253D"/><circle cx="47.5" cy="77.5" r="2" fill="#fff" opacity=".7"/><path d="M26 101Q50 116 74 101L75 110Q50 126 25 110Z" fill="#D7263D"/><path d="M40 108l-3 9M52 111l-2 7" stroke="#1E7B4F" stroke-width="4" stroke-linecap="round"/></svg>';
  const SLEIGH = '<svg viewBox="0 0 430 130" xmlns="http://www.w3.org/2000/svg"><g fill="#fff" opacity=".9"><path class="ss-tw" d="M4 60l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path class="ss-tw d2" d="M34 30l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path class="ss-tw d3" d="M20 96l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g>'
    + [0, 1].map((i) => { const x = 50 + i * 82; return `<g transform="translate(${x} 0)"><path d="M0 77q-2 22 2 40M12 79q2 20-3 38M54 79q-1 20 4 38M66 77q4 20 2 40" stroke="#7A4A22" stroke-width="5" stroke-linecap="round" fill="none"/><ellipse cx="34" cy="70" rx="38" ry="19" fill="#B97A3F"/><path d="M62 62L74 40" stroke="#B97A3F" stroke-width="14" stroke-linecap="round"/><ellipse cx="82" cy="36" rx="15" ry="12" fill="#B97A3F"/><circle cx="94" cy="39" r="5.5" fill="#E5253D" class="ss-nose"/><circle cx="80" cy="32" r="2.4" fill="#243049"/><g stroke="#7A4A22" stroke-width="3.4" stroke-linecap="round" fill="none"><path d="M76 25L70 8M72 15L62 12M84 25L92 8M89 15L99 11"/></g><path d="M52 58Q56 68 52 80" stroke="#D7263D" stroke-width="4" fill="none"/></g>`; }).join('')
    + '<path d="M96 88Q150 92 218 92" stroke="#C99A2E" stroke-width="2.4" fill="none" stroke-dasharray="5 4"/><g><path d="M208 74Q206 108 238 110L384 110Q410 108 414 80L414 64Q404 76 386 76L246 76Q224 76 218 56Z" fill="#D7263D"/><path d="M214 64Q226 80 246 80L386 80Q404 80 414 68" stroke="#F2C45A" stroke-width="3.5" fill="none"/><path d="M198 120Q196 108 214 114L400 120Q420 122 420 112" stroke="#F2C45A" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M236 110L236 118M300 110L300 118M362 110L362 118" stroke="#C99A2E" stroke-width="4"/><g transform="translate(274 14) scale(.5)"><g transform="translate(0 0)">' + SANTA.replace(/^<svg[^>]*>|<\/svg>$/g, '') + '</g></g><path d="M330 76L342 46L388 40L400 76Z" fill="#7A4A22"/><path d="M342 46Q364 36 388 40" stroke="#F2C45A" stroke-width="3" fill="none"/><rect x="335" y="52" width="60" height="8" fill="#1E7B4F"/><circle cx="365" cy="44" r="6" fill="#D7263D"/></g></svg>';

  function buildCast() {
    if (document.getElementById('ssPals')) return;
    const pals = document.createElement('div'); pals.id = 'ssPals'; pals.className = 'ss-pals'; pals.setAttribute('aria-hidden', 'true');
    pals.innerHTML = '<span class="ss-santa">' + SANTA + '</span><span class="ss-deer">' + DEER + '</span>';
    document.body.appendChild(pals);
    const fly = document.createElement('div'); fly.id = 'ssFly'; fly.className = 'ss-fly'; fly.setAttribute('aria-hidden', 'true'); fly.innerHTML = SLEIGH;
    document.body.appendChild(fly);
  }
  function dropCast() { ['ssPals', 'ssFly'].forEach((id) => { const e = document.getElementById(id); if (e) e.remove(); }); }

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
    const go = () => { buildBanner(); buildLights(); buildCast(); startSnow(); };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  }
  function off() {
    root.removeAttribute('data-season'); stopSnow(); clearInterval(tick);
    if (banner) { banner.remove(); banner = null; }
    const l = document.getElementById('ssLights'); if (l) l.remove();
    dropCast();
  }
  function sync() { if (active()) on(); else off(); }

  addEventListener('resize', () => { size(); seed(); });
  document.addEventListener('visibilitychange', () => { if (!cv) return; if (document.hidden) cancelAnimationFrame(raf); else frame(); });
  document.addEventListener('lang:change', drawBanner);
  document.addEventListener('nav:render', () => { if (active()) buildLights(); });

  window.Season = { set(m) { if (q) return; m = ['on', 'off'].includes(m) ? m : 'auto'; if (m === mode) return; mode = m; ls.set(KEY, m); sync(); } };
  sync();
})();
