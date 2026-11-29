(() => {
  'use strict';
  const { $, $$, esc, money } = U;
  const st = { settings: {}, plans: [], products: [], cat: 'ทั้งหมด', me: null };

  const levelName = (l) => (l === 2 ? 'VIP' : 'สมาชิก');

  function renderSettings() {
    const s = st.settings;
    $('#brandName').textContent = s.siteName;
    $('#heroTitle').textContent = s.heroTitle;
    $('#heroSub').textContent = s.heroSub;
    $('#footText').textContent = s.footer;
    $('#ctPhone').href = 'tel:' + String(s.phone).replace(/[^\d+]/g, '');
    $('#ctPhoneT').textContent = s.phone;
    $('#ctMail').href = 'mailto:' + s.email;
    $('#ctMailT').textContent = s.email;
    $('#ctLineT').textContent = U.lineId(s);
    document.title = s.siteName + ' — เว็บพร้อมใช้ ซื้อแล้วโหลดไปใช้ได้เลย';
    Shield.set(s.shield !== 'off');
  }

  /* ---------- ตัวอย่างการทำงานในหน้าแรก ---------- */
  function renderPreview() {
    const imgs = st.products.flatMap((p) => p.images).slice(0, 6);
    if (!imgs.length) return;
    $('#pvTrack').innerHTML = imgs.concat(imgs).map((u) => `<img src="${esc(u)}" alt="" draggable="false">`).join('');
    $('#pvTrack').style.animationDuration = imgs.length * 9 + 's';
  }

  /* ---------- ผลงาน ---------- */
  function accessTags(p) {
    const t = [];
    if (p.minLevel === 1) t.push('<span class="tag tag-ok">โหลดฟรีสำหรับสมาชิก</span>');
    if (p.minLevel === 2) t.push('<span class="tag tag-pop">โหลดฟรีเฉพาะ VIP</span>');
    return t.join('');
  }
  const priceText = (p) => p.price || (p.canBuy ? 'ซื้อแยก ฿' + money(p.priceNum) : '');

  function card(p) {
    const n = p.images.length;
    const cover = n
      ? `<img loading="lazy" src="${esc(p.images[0])}" alt="${esc(p.title)}" draggable="false">`
      : `<div class="cover-fb">${esc((p.title || '?').charAt(0))}</div>`;
    return `<article class="card" tabindex="0" role="button" data-id="${esc(p.id)}" aria-label="ดูรายละเอียด ${esc(p.title)}">
      <div class="cover">${cover}${n ? `<span class="cnt">${n} ภาพ</span>` : ''}</div>
      <div class="card-b">
        <div class="tags"><span class="tag tag-mute">${esc(p.category || 'เว็บไซต์')}</span>${accessTags(p)}</div>
        <h3>${esc(p.title)}</h3>
        <p class="muted clamp">${esc(p.description)}</p>
        <div class="card-f"><b>${esc(priceText(p))}</b><span>ดูตัวอย่าง</span></div>
      </div></article>`;
  }

  function renderChips() {
    const cats = ['ทั้งหมด'];
    st.products.forEach((p) => { const c = p.category || 'อื่น ๆ'; if (!cats.includes(c)) cats.push(c); });
    if (!cats.includes(st.cat)) st.cat = 'ทั้งหมด';
    $('#chips').innerHTML = cats.length <= 2 ? '' : cats.map((c) => `<button type="button" class="chip${c === st.cat ? ' on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
  }

  function renderGrid() {
    const list = st.products.filter((p) => st.cat === 'ทั้งหมด' || (p.category || 'อื่น ๆ') === st.cat);
    $('#grid').innerHTML = list.map(card).join('');
    $('#emptyMsg').textContent = st.products.length ? 'ยังไม่มีผลงานในหมวดนี้' : 'ยังไม่มีผลงาน กลับมาดูใหม่เร็วๆ นี้';
    $('#emptyMsg').hidden = list.length > 0;
  }

  /* ---------- แพ็กเกจสมาชิก ---------- */
  function renderPlans() {
    const monthly = st.plans.find((p) => p.days === 30);
    const cur = st.me && st.me.user;
    $('#planGrid').innerHTML = st.plans.map((p) => {
      const cls = p.level === 2 ? 'is-vip' : (p.badge ? 'is-feat' : '');
      const per = p.days === 0 ? 'ครั้งเดียว ใช้ตลอดชีพ' : p.days === 30 ? '/ เดือน' : p.days === 365 ? '/ ปี' : '/ ' + p.days + ' วัน';
      let save = '';
      if (monthly && p.days === 365 && monthly.price * 12 > p.price) save = `<div class="save">ประหยัด ฿${money(monthly.price * 12 - p.price)} เมื่อเทียบกับรายเดือน 12 เดือน</div>`;
      const active = cur && cur.level >= p.level && cur.planId === p.id;
      const btnCls = cls === 'is-feat' ? 'btn btn-white' : cls === 'is-vip' ? 'btn btn-primary' : 'btn btn-soft';
      return `<div class="plan ${cls}">
        ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
        <div class="nm">${esc(p.name)}</div>
        <div class="pr">฿${money(p.price)}<small>${esc(per)}</small></div>
        ${save}
        <ul>${p.perks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <button class="${btnCls} btn-block" type="button" data-buy="plan:${esc(p.id)}">${active ? 'ต่ออายุ ' : 'สมัคร'}${esc(p.name)}</button>
      </div>`;
    }).join('');
  }

  /* ---------- รายละเอียดสินค้า ---------- */
  function ctas(p) {
    const dl = st.me && st.me.downloads.some((d) => d.id === p.id);
    const demo = /^https?:\/\//i.test(p.demo_url) ? p.demo_url : '';
    const out = [];
    if (dl) out.push('<a class="btn btn-primary btn-block" href="/member#dl">ดาวน์โหลดแพ็กเกจที่หน้าสมาชิก</a>');
    else {
      if (p.canBuy) out.push(`<button class="btn btn-primary btn-block" type="button" data-buy="product:${esc(p.id)}">ซื้อแพ็กเกจนี้ ฿${money(p.priceNum)}</button>`);
      if (p.hasPackage && p.minLevel > 0) out.push(`<a class="btn btn-soft btn-block" href="#plans" data-close>สมัคร${p.minLevel === 2 ? ' VIP' : 'สมาชิก'}เพื่อโหลดฟรี</a>`);
    }
    out.push(`<button class="btn btn-line btn-block" type="button" data-line="ขอทดลองใช้งานเว็บ: ${esc(p.title)}">ทดลองใช้งาน (แอดไลน์)</button>`);
    if (demo) out.push(`<a class="btn btn-ghost btn-block" href="${esc(demo)}" target="_blank" rel="noopener">เปิดเว็บตัวอย่างจริง</a>`);
    return out.join('');
  }

  function openProduct(id) {
    const p = st.products.find((x) => x.id === id);
    if (!p) return;
    const imgs = p.images;
    $('#pmCount').textContent = imgs.length ? `เลื่อนดู ${imgs.length} ภาพ` : '';
    $('#pmShots').scrollTop = 0;
    $('#pmShots').innerHTML = imgs.length
      ? imgs.map((u, i) => `<img loading="lazy" src="${esc(u)}" alt="${esc(p.title)} ภาพที่ ${i + 1}" draggable="false">`).join('')
      : '<div class="frame-note">กำลังเตรียมภาพตัวอย่าง<br>ทักไลน์เพื่อขอดูตัวอย่างการทำงานได้เลย</div>';
    const feats = String(p.features || '').split('\n').map((x) => x.trim()).filter(Boolean);
    $('#pmInfo').innerHTML = `
      <div class="tags"><span class="tag tag-mute">${esc(p.category || 'เว็บไซต์')}</span>${accessTags(p)}${p.version ? `<span class="tag">เวอร์ชัน ${esc(p.version)}</span>` : ''}</div>
      <h2>${esc(p.title)}</h2>
      ${priceText(p) ? `<div class="price">${esc(priceText(p))}</div>` : ''}
      ${p.description ? `<p class="muted">${esc(p.description).replace(/\n/g, '<br>')}</p>` : ''}
      ${feats.length ? `<ul class="feat">${feats.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      <div class="cta">${ctas(p)}</div>
      <p class="hint">ซื้อแล้วโหลดไปใช้ได้เลยที่หน้าสมาชิก หรือกดปุ่ม LINE ระบบจะพิมพ์ข้อความไว้ให้ เพียงกดส่ง</p>`;
    U.watermark(st.me ? st.me.user.email : '');
    U.openM($('#pm'));
    $('#pm .sheet').scrollTop = 0;
  }

  /* ---------- เมนูบัญชี ---------- */
  function renderNav() {
    const a = $('#navAcc');
    if (st.me) { a.textContent = 'บัญชีของฉัน'; a.href = '/member'; a.removeAttribute('data-auth'); }
    else { a.textContent = 'เข้าสู่ระบบ'; a.href = '/member'; a.dataset.auth = 'login'; }
  }

  async function refreshMe() {
    st.me = await Shop.getMe(true);
    renderNav();
    renderPlans();
  }

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    const line = e.target.closest('[data-line]');
    if (line) { e.preventDefault(); U.openLine(st.settings, line.dataset.line); return; }
    const chip = e.target.closest('.chip');
    if (chip) { st.cat = chip.dataset.cat; renderChips(); renderGrid(); return; }
    const c = e.target.closest('.card');
    if (c) { openProduct(c.dataset.id); return; }
    if (e.target.closest('#burger')) {
      const open = $('#navLinks').classList.toggle('open');
      $('#burger').setAttribute('aria-expanded', open);
      return;
    }
    if (e.target.closest('#navLinks a')) $('#navLinks').classList.remove('open');
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('card')) {
      e.preventDefault();
      openProduct(e.target.dataset.id);
    }
  });
  document.addEventListener('shop:change', refreshMe);

  /* ---------- เริ่มทำงาน ---------- */
  (async () => {
    try {
      const d = await U.pub();
      st.settings = d.settings; st.plans = d.plans; st.products = d.products;
    } catch (e) {
      $('#grid').innerHTML = '';
      $('#emptyMsg').textContent = 'โหลดข้อมูลไม่สำเร็จ: ' + e.message;
      $('#emptyMsg').hidden = false;
      return;
    }
    renderSettings();
    renderPreview();
    renderChips();
    renderGrid();
    renderPlans();
    st.me = await Shop.getMe();
    renderNav();
    renderPlans();
  })();
})();
