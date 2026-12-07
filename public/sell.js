(() => {
  'use strict';
  const { $, esc, money, fmtDate, fmtDT, api, toast, resizeImage } = U;
  const T = (k, v) => I18n.t(k, v);
  const app = $('#app');
  let S = {}, me = null, ov = null, edit = null;
  const A = (path, o = {}) => api(path, { auth: 'member', ...o });

  const lim = (x) => (x.limit === null ? T('q.unl') : x.limit);
  const pct = (x) => (x.limit === null ? 8 : x.limit === 0 ? 100 : Math.min(100, Math.round((x.used / x.limit) * 100)));

  function loginView() {
    $('#logout').hidden = true;
    app.innerHTML = `<div class="panel center" style="max-width:480px;margin:40px auto"><h1>${esc(T('sx.t'))}</h1>
      <p class="muted" style="margin:10px 0 22px">${esc(T('sx.login'))}</p>
      <div class="stack"><button class="btn btn-primary btn-block" type="button" data-auth="login">${esc(T('a.in'))}</button>
      <button class="btn btn-ghost btn-block" type="button" data-auth="reg">${esc(T('a.reg'))}</button></div></div>`;
  }

function payFields(sl) {
    sl = sl || {};
    return `<label class="field">${esc(T('sx.on.pp'))}<input name="promptpayId" inputmode="numeric" maxlength="20" value="${esc(sl.pp || '')}"><small class="hint">${esc(T('sx.on.pph'))}</small></label>
        <div class="two"><label class="field">${esc(T('sx.on.bn'))}<input name="bankName" maxlength="40" value="${esc(sl.bankName || '')}"></label>
        <label class="field">${esc(T('sx.on.bno'))}<input name="bankNo" inputmode="numeric" maxlength="20" value="${esc(sl.bankNo || '')}"></label></div>
        <label class="field">${esc(T('sx.on.ac'))}<input name="accountName" maxlength="80" value="${esc(sl.accName || '')}"><small class="hint">${esc(T('sx.on.bnoh'))}</small></label>`;
  }

  function onboardView() {
    $('#logout').hidden = false;
    app.innerHTML = `<h1>${esc(T('sx.on.t'))}</h1>
      <section class="panel" style="max-width:620px;margin-top:16px"><form id="onF" class="stack">
        ${payFields()}
        <label class="chk"><input type="checkbox" name="accept" required><span>${esc(T('sx.on.terms', { a: S.feeFree, b: S.feeL1, c: S.feeL2, d: S.lockDays }))}</span></label>
        <p class="err" role="alert"></p>
        <button class="btn btn-primary" type="submit">${esc(T('sx.on.go'))}</button></form></section>`;
  }

  const tagOrder = { pending: ['tag-warn', 'st.p'], approved: ['tag-ok', 'st.a'], rejected: ['tag-bad', 'st.r'], cancelled: ['tag-mute', 'st.c'] };

  function postRow(p) {
    const price = p.priceNum > 0 ? '฿' + money(p.priceNum) : T('sel.free');
    return `<div class="li"><div class="grow"><div class="t">${esc(p.title)} <span class="tag ${p.status === 'published' ? 'tag-ok' : 'tag-mute'}">${esc(T(p.status === 'published' ? 'sx.on' : 'sx.off'))}</span></div><div class="s">${esc(price)}${p.category ? ' • ' + esc(p.category) : ''}</div></div>
      <div class="acts"><button class="btn btn-soft btn-sm" type="button" data-edit="${esc(p.id)}">${esc(T('sx.ed'))}</button><button class="btn btn-danger btn-sm" type="button" data-del="${esc(p.id)}">${esc(T('sx.del'))}</button></div></div>`;
  }

  function orderRow(o) {
    const [cls, key] = tagOrder[o.status] || ['', ''];
    const acts = [];
    if (o.status === 'pending') {
      if (o.hasSlip) {
        acts.push(`<button class="btn btn-ghost btn-sm" type="button" data-slip="${esc(o.uid)}:${esc(o.id)}">${esc(T('sx.o.slip'))}</button>`);
        acts.push(`<button class="btn btn-primary btn-sm" type="button" data-ok="${esc(o.uid)}:${esc(o.id)}">${esc(T('sx.o.ok'))}</button>`);
      }
      acts.push(`<button class="btn btn-danger btn-sm" type="button" data-no="${esc(o.uid)}:${esc(o.id)}">${esc(T('sx.o.no'))}</button>`);
    }
    return `<div class="li"><div class="grow"><div class="t">${esc(o.title)}</div><div class="s">฿${money(o.amount)} • ${esc(o.name)} • ${esc(fmtDT(o.createdAt))} • ${esc(T('m.ref'))} ${esc(o.code)}${o.status === 'pending' && !o.hasSlip ? ' • ' + esc(T('sx.o.noslip')) : ''}</div></div>
      <span class="tag ${cls}">${esc(key ? T(key) : o.status)}</span>${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}</div>`;
  }

  function invRow(v) {
    const paid = v.status === 'paid';
    return `<div class="li"><div class="grow"><div class="t">${esc(T('sx.i.row', { m: v.month, s: money(v.sales), c: v.count, f: money(v.fee) }))}</div>
      <div class="s">${paid ? esc(T('sx.i.paid')) : esc(T('sx.i.due', { d: fmtDate(v.dueAt) }))}</div></div>
      <span class="tag ${paid ? 'tag-ok' : 'tag-bad'}">${esc(T(paid ? 'sx.i.paid' : 'sx.i.open'))}</span>
      ${paid ? '' : `<div class="acts"><button class="btn btn-primary btn-sm" type="button" data-inv="${esc(v.month)}">${esc(T('sx.i.pay'))}</button></div>`}</div>`;
  }

  function kycPanel(u) {
    const k = u.seller.kyc || { status: 'none' };
    const stt = k.status;
    const head = `<h2>${esc(T('sx.kyc.t'))} ${stt === 'approved' ? `<span class="tag tag-ok">${esc(T('sx.kyc.ok'))}</span>` : stt === 'pending' ? `<span class="tag tag-mute">${esc(T('sx.kyc.pd'))}</span>` : `<span class="tag tag-bad">${esc(T('sx.kyc.no'))}</span>`}</h2>`;
    if (stt === 'approved') return `<section class="panel" id="kycP">${head}<p class="muted sm">${esc(T('sx.kyc.okd'))}</p></section>`;
    if (stt === 'pending') return `<section class="panel" id="kycP">${head}<p class="muted sm">${esc(T('sx.kyc.pdd'))}</p></section>`;
    return `<section class="panel" id="kycP">${head}
      <p class="muted sm">${esc(T('sx.kyc.d'))}</p>
      ${stt === 'rejected' && k.note ? `<div class="warnbox" role="alert">${esc(T('sx.kyc.rj'))} ${esc(k.note)}</div>` : ''}
      ${k.note && stt === 'none' ? `<div class="warnbox" role="alert">${esc(k.note)}</div>` : ''}
      <form id="kycF" class="stack" style="max-width:560px;margin-top:10px">
        <label class="field">${esc(T('sx.kyc.nm'))}<input name="fullName" maxlength="100" value="${esc(k.fullName || '')}" required><small class="hint">${esc(T('sx.kyc.nmh'))}</small></label>
        <label class="field">${esc(T('sx.kyc.id'))}<input type="file" id="kycId" accept="image/*"><small class="hint" id="kycIdS">${esc(k.hasId ? T('sx.kyc.att') : T('sx.kyc.idh'))}</small></label>
        <label class="field">${esc(T('sx.kyc.bk'))}<input type="file" id="kycBank" accept="image/*"><small class="hint" id="kycBkS">${esc(k.hasBank ? T('sx.kyc.att') : T('sx.kyc.bkh'))}</small></label>
        <label class="check"><input type="checkbox" name="consent" required> <span>${esc(T('sx.kyc.cs'))}</span></label>
        <p class="err" role="alert"></p><button class="btn btn-primary btn-sm" type="submit">${esc(T('sx.kyc.go'))}</button>
      </form></section>`;
  }

  function dashView() {
    const u = ov.user, q = ov.quota;
    $('#logout').hidden = false;
    U.watermark(u.email);
    const noQuota = q.posts.limit !== null && q.posts.used >= q.posts.limit;
    app.innerHTML = `<h1>${esc(T('sx.t'))}</h1>
      ${u.seller.locked ? `<div class="warnbox" role="alert">${esc(T('sx.lock'))}</div>` : ''}
      <div class="sx-grid" style="margin-top:16px">
        <div class="panel"><b>${esc(T('sx.q', { u: q.posts.used, l: lim(q.posts) }))}</b><div class="meter"><i style="width:${pct(q.posts)}%"></i></div>
          ${noQuota ? `<a class="sm" href="/#plans">${esc(T('sx.up'))}</a>` : ''}</div>
        <div class="panel"><b>${esc(T('sx.fee', { p: ov.feePct }))}</b><p class="muted sm" style="margin-top:6px">${esc(T('sx.mo', { s: money(ov.month.sales), c: ov.month.count, f: money(ov.month.fee) }))}</p></div>
      </div>
      ${kycPanel(u)}
      <section class="panel" id="payP"><h2>${esc(T('sx.pay.t'))}</h2><p class="muted sm">${esc(T('sx.pay.s'))}</p>
        <form id="payF" class="stack" style="max-width:560px;margin-top:10px">${payFields(u.seller)}<p class="err" role="alert"></p><button class="btn btn-soft btn-sm" type="submit">${esc(T('sx.pay.go'))}</button></form></section>
      <section class="panel" id="postsP"><h2>${esc(T('sx.p.t'))}</h2>
        <button class="btn btn-primary btn-sm" type="button" id="newP" ${u.seller.locked ? 'disabled' : ''}>${esc(T('sx.new'))}</button>
        <div style="margin-top:14px">${ov.posts.length ? `<div class="list">${ov.posts.map(postRow).join('')}</div>` : `<div class="empty">${esc(T('sx.empty'))}</div>`}</div></section>
      <section class="panel"><h2>${esc(T('sx.o.t'))}</h2>${ov.orders.length ? `<div class="list">${ov.orders.map(orderRow).join('')}</div>` : `<div class="empty">${esc(T('sx.o.none'))}</div>`}</section>
      <section class="panel"><h2>${esc(T('sx.i.t'))}</h2>${ov.invoices.length ? `<div class="list">${ov.invoices.map(invRow).join('')}</div>` : `<div class="empty">${esc(T('sx.i.none'))}</div>`}</section>`;
  }

  function formView(p) {
    p = p || { title: '', category: '', priceNum: 0, description: '', features: '', demo_url: '', images: [], status: 'published', pkgType: 'link', pkgLink: '' };
    edit = { id: p.id || '', images: (p.images || []).slice(), file: null, hasFile: p.pkgType === 'file' };
    app.innerHTML = `<h1>${esc(T(p.id ? 'sx.ed' : 'sx.new'))}</h1>
      <section class="panel" style="margin-top:16px"><form id="pF" class="stack">
        <label class="field">${esc(T('sx.f.title'))}<input name="title" maxlength="150" required value="${esc(p.title)}"></label>
        <div class="two"><label class="field">${esc(T('sx.f.cat'))}<input name="category" maxlength="60" value="${esc(p.category)}"></label>
        <label class="field">${esc(T('sx.f.price'))}<input name="priceNum" type="number" min="0" max="1000000" step="1" value="${esc(p.priceNum)}"></label></div>
        <label class="field">${esc(T('sx.f.desc'))}<textarea name="description" maxlength="3000">${esc(p.description)}</textarea></label>
        <label class="field">${esc(T('sx.f.feat'))}<textarea name="features" maxlength="3000">${esc(p.features)}</textarea></label>
        <label class="field">${esc(T('sx.f.demo'))}<input name="demo_url" type="url" maxlength="500" value="${esc(p.demo_url)}" placeholder="https://"></label>
        <div><b class="sm">${esc(T('sx.f.img'))}</b><div class="imgs" id="imgs"></div><label class="drop" style="margin-top:8px"><input type="file" id="imgF" accept="image/*" multiple><span>+ JPEG</span></label></div>
        <fieldset class="stack" style="border:0;padding:0"><b class="sm">${esc(T('sx.f.pkg'))}</b>
          <label class="field">${esc(T('sx.f.link'))}<input name="pkgLink" type="url" maxlength="600" value="${esc(p.pkgLink)}" placeholder="https://"></label>
          <label class="field">${esc(T('sx.f.file'))}${p.pkgType === 'file' ? ` <small class="hint">${esc(p.pkgName)}</small>` : ''}<input type="file" id="pkgF"></label></fieldset>
        <label class="chk"><input type="checkbox" name="status" ${p.status === 'published' ? 'checked' : ''}><span>${esc(T('sx.f.show'))}</span></label>
        <p class="err" role="alert"></p>
        <div class="row"><button class="btn btn-primary" type="submit">${esc(T('sx.f.save'))}</button><button class="btn btn-ghost" type="button" id="cancelP">${esc(T('sx.cancel'))}</button></div>
      </form></section>`;
    drawImgs();
  }
  function drawImgs() {
    $('#imgs').innerHTML = edit.images.map((u, i) => `<div class="im"><img src="${esc(u)}" alt=""><button type="button" data-rm="${i}" aria-label="×">✕</button></div>`).join('');
  }

  async function load() {
    me = await Shop.getMe(true);
    if (!me) { loginView(); return; }
    if (!me.user.seller.on) { onboardView(); return; }
    try { ov = await A('/member/seller/overview'); } catch (e) { toast(e.message, true); return; }
    dashView();
  }

  document.addEventListener('click', async (e) => {
    const g = (a) => e.target.closest('[' + a + ']');
    let b;
    if (e.target.id === 'newP') { formView(null); return; }
    if (e.target.id === 'cancelP') { edit = null; dashView(); return; }
    if ((b = g('data-edit'))) { formView(ov.posts.find((x) => x.id === b.dataset.edit)); return; }
    if ((b = g('data-rm'))) { edit.images.splice(Number(b.dataset.rm), 1); drawImgs(); return; }
    if ((b = g('data-del'))) {
      if (!confirm(T('sx.delq'))) return;
      try { await A('/member/seller/product/delete', { method: 'POST', json: { id: b.dataset.del } }); load(); } catch (ex) { toast(ex.message, true); }
      return;
    }
    if ((b = g('data-slip'))) {
      const [uid, oid] = b.dataset.slip.split(':');
      try {
        const res = await A(`/member/seller/slip?uid=${encodeURIComponent(uid)}&oid=${encodeURIComponent(oid)}`, { raw: true });
        const url = URL.createObjectURL(await res.blob());
        let m = $('#slipM');
        if (!m) { m = document.createElement('div'); m.className = 'modal'; m.id = 'slipM'; m.innerHTML = '<div class="sheet"><button class="x" data-close type="button">✕</button><img id="slipImg" alt="" style="width:100%;border-radius:12px"></div>'; document.body.appendChild(m); }
        $('#slipImg').src = url; U.openM(m);
      } catch (ex) { toast(ex.message, true); }
      return;
    }
    const decide = async (key, action) => {
      const [uid, oid] = key.split(':');
      try { await A('/member/seller/order/decide', { method: 'POST', json: { uid, oid, action } }); load(); } catch (ex) { toast(ex.message, true); }
    };
    if ((b = g('data-ok'))) { if (confirm(T('sx.o.cf'))) decide(b.dataset.ok, 'approve'); return; }
    if ((b = g('data-no'))) { if (confirm(T('m.cxq'))) decide(b.dataset.no, 'reject'); return; }
    if ((b = g('data-inv'))) { Shop.buy('invoice', b.dataset.inv); return; }
    if (e.target.closest('#logout')) Shop.logout();
  });

  document.addEventListener('change', async (e) => {
    if (e.target.id === 'kycId' || e.target.id === 'kycBank') {
      const kind = e.target.id === 'kycId' ? 'id' : 'bank', note = document.getElementById(kind === 'id' ? 'kycIdS' : 'kycBkS'), f = e.target.files && e.target.files[0];
      if (!f) return;
      note.textContent = '…';
      try {
        const blob = await resizeImage(f, 1600, 0.85);
        const r = await A('/member/seller/kyc/file?kind=' + kind, { method: 'POST', body: blob, contentType: 'image/jpeg' });
        ov.user = r.user; note.textContent = T('sx.kyc.att');
      } catch (ex) { note.textContent = ex.message; }
      return;
    }
    if (e.target.id !== 'imgF' || !edit) return;
    const files = Array.from(e.target.files || []).slice(0, 6 - edit.images.length);
    for (const f of files) {
      try {
        const blob = await resizeImage(f, 1400, 0.82);
        const r = await A('/member/seller/upload', { method: 'POST', body: blob, contentType: 'image/jpeg' });
        edit.images.push(r.url); drawImgs();
      } catch (ex) { toast(ex.message, true); }
    }
    e.target.value = '';
  });

  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (f.id === 'kycF') {
      e.preventDefault();
      const err = f.querySelector('.err'); err.textContent = '';
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        const fd = new FormData(f);
        await A('/member/seller/kyc', { method: 'POST', json: { fullName: fd.get('fullName'), consent: fd.get('consent') === 'on' } });
        toast(T('sx.kyc.sent')); await load();
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
      return;
    }
    if (f.id !== 'onF' && f.id !== 'pF' && f.id !== 'payF') return;
    e.preventDefault();
    const err = f.querySelector('.err'); err.textContent = '';
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      const fd = new FormData(f);
      if (f.id === 'onF' || f.id === 'payF') {
        await A('/member/seller', { method: 'POST', json: { promptpayId: fd.get('promptpayId'), bankName: fd.get('bankName'), bankNo: fd.get('bankNo'), accountName: fd.get('accountName'), accept: f.id === 'onF' ? fd.get('accept') === 'on' : undefined } });
        if (f.id === 'payF') toast(T('sx.saved'));
        await load();
      } else {
        const file = $('#pkgF').files[0];
        const link = String(fd.get('pkgLink') || '').trim();
        const body = {
          id: edit.id, title: fd.get('title'), category: fd.get('category'), description: fd.get('description'), features: fd.get('features'),
          demo_url: fd.get('demo_url'), images: edit.images, priceNum: Number(fd.get('priceNum')) || 0,
          price: Number(fd.get('priceNum')) > 0 ? '฿' + money(Number(fd.get('priceNum'))) : '', status: fd.get('status') === 'on' ? 'published' : 'draft',
          pkgType: file || (edit.hasFile && !link) ? 'file' : link ? 'link' : 'none', pkgLink: link,
        };
        const r = await A('/member/seller/product', { method: 'POST', json: body });
        if (file) {
          if (file.size > 4 * 1024 * 1024) throw new Error(T('sx.f.file'));
          await A('/member/seller/package?pid=' + encodeURIComponent(r.id) + '&name=' + encodeURIComponent(file.name), { method: 'POST', body: file, contentType: 'application/octet-stream' });
        }
        toast(T('sx.saved')); edit = null; await load();
      }
    } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
  });

  document.addEventListener('shop:change', load);
  document.addEventListener('lang:change', () => { if (edit) return; if (ov && me && me.user.seller.on) dashView(); else if (me) onboardView(); else loginView(); });

  (async () => {
    try { const d = await U.pub(); S = d.settings; Shield.set(S.shield !== 'off'); I18n.useDefault(S.defaultLang); } catch (e) { /* default */ }
    load();
  })();
})();
