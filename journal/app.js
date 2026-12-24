{
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const OUT = { hit_target: 'Hit target', hit_stop: 'Hit stop', panic_profit: 'Panic exit in profit', panic_loss: 'Panic exit in loss', moved_stop: 'Moved my stop' };
let S = { view: 'trades', filter: 'all', week: 0, id: null }, D = { rules: [], trades: [], mode: 'both' }, C = {};

const win = t => t.r != null ? t.r > 0 : ['hit_target', 'panic_profit'].includes(t.outcome);
const skipped = t => t.rules.some(r => !r.followed);
const R = n => (n > 0 ? '+' : '') + (Math.round(n * 100) / 100) + 'R';
const date = s => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const mark = ok => ok
  ? '<svg width="22" height="22" viewBox="0 0 24 24" role="img" aria-label="Followed"><rect width="24" height="24" rx="6" fill="#2855E8"/><path d="M6 12.5l4 4 8-9" fill="none" stroke="#fff" stroke-width="2.6"/></svg>'
  : '<svg width="22" height="22" viewBox="0 0 24 24" role="img" aria-label="Skipped"><rect x="1" y="1" width="22" height="22" rx="5" fill="#fff" stroke="#0B1426" stroke-width="2"/><path d="M7 12h10" stroke="#0B1426" stroke-width="2.6"/></svg>';
const sample = (after, dir) => `<svg viewBox="0 0 220 150" aria-hidden="true"><g ${dir === 'short' ? 'transform="matrix(1 0 0 -1 0 150)"' : ''}><rect x="112" y="22" width="92" height="70" fill="#2855E8"/><rect x="112" y="95" width="92" height="26" fill="#C8D1E0"/><path fill="#F5F7FA" d="M15 36h9v26h-9zM33 52h9v28h-9zM51 74h9v28h-9zM69 88h9v20h-9zM87 92h9v14h-9z${after ? 'M121 72h9v18h-9zM141 54h9v20h-9zM161 40h9v18h-9z' : ''}"/></g></svg>`;

// A TradingView snapshot link also has a picture address, so the chart can show inside the card.
const isPhoto = u => /^photo:/.test(u || '');
function pic(url) {
  if (isPhoto(url)) return store.photo(url);
  const m = /^https:\/\/(?:[a-z]{2,3}\.)?tradingview\.com\/x\/([A-Za-z0-9]+)\/?/.exec(url || '');
  return m ? `https://s3.tradingview.com/snapshots/${m[1][0].toLowerCase()}/${m[1]}.png` : '';
}
const openLink = u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">Open chart</a>`;
function zoom(b) {
  const u = b.dataset.zoom, d = document.createElement('dialog');
  d.className = 'zoom'; d.setAttribute('aria-label', b.dataset.label + ' chart');
  d.innerHTML = `${u === 'sample' ? sample(b.dataset.label === 'After', b.dataset.dir) : `<img src="${esc(pic(u))}" alt="${b.dataset.label} chart">`}<div class="row"><strong>${b.dataset.label}</strong>${u === 'sample' || isPhoto(u) ? '' : `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">Open in TradingView</a>`}<button class="btn" data-close>Close</button></div>`;
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
}
// Shows the chart under the box as soon as a TradingView link is pasted.
function peek(i) {
  let e = i.nextElementSibling; if (!e?.classList.contains('peek')) { i.insertAdjacentHTML('afterend', '<p class="peek soft"></p>'); e = i.nextElementSibling; }
  const u = i.value.trim(), p = pic(u); e.textContent = '';
  if (p && !store.preview) { const m = new Image(); m.alt = 'Your chart'; m.onerror = () => e.textContent = 'We could not find this chart. Copy the link again.'; m.src = p; e.append(m); }
  else if (p) e.textContent = 'Chart link found. The picture shows on the live website.';
  else if (u) e.textContent = okUrl(u) ? 'This link will show as a button. Use a TradingView snapshot link to see the picture here.' : '';
}
function shot(url, label, t) {
  let box;
  if (!url) box = '<span>Not added yet</span>';
  else if (url === 'sample') box = `<button data-zoom="sample" data-label="${label}" data-dir="${t.direction}" aria-label="Enlarge ${label.toLowerCase()} chart">${sample(label === 'After', t.direction)}</button>`;
  else {
    const p = pic(url);
    box = p && !store.preview
      ? `<button data-zoom="${esc(url)}" data-label="${label}" aria-label="Enlarge ${label.toLowerCase()} chart"><img src="${esc(p)}" alt="${label} chart" loading="lazy" data-pic></button>`
      : isPhoto(url) ? '<span>Photo did not load</span>' : openLink(url);
  }
  return `<div class="shot">${box}${label}</div>`;
}

const notes = t => t.why || t.note ? `<dl class="notes">${t.why ? `<dt>Before entry</dt><dd>${esc(t.why)}</dd>` : ''}${t.note ? `<dt>After exit</dt><dd>${esc(t.note)}</dd>` : ''}</dl>` : '';
const card = t => `<li class="card">
  <div class="row"><h2>${esc(t.symbol)} ${t.direction === 'long' ? 'buy' : 'sell'}</h2><span class="soft">${date(t.opened)}</span></div>
  <div class="charts ${D.mode === 'after' && !t.before ? 'one' : ''}">${D.mode === 'after' && !t.before ? '' : shot(t.before, 'Before', t)}${shot(t.after, 'After', t)}</div>
  <ul class="ticks">${t.rules.map(r => `<li>${mark(r.followed)}<span>${esc(r.text)}</span></li>`).join('')}</ul>
  ${notes(t)}
  ${t.outcome
    ? `<div><p class="tag">${OUT[t.outcome]}${t.r != null ? ', ' + R(t.r) : ''}</p></div>`
    : `<button class="btn dark" data-go="finish" data-id="${t.id}">Finish this trade</button>`}
  <div class="row" style="justify-content:flex-start;gap:24px">${t.outcome ? `<button class="link" data-go="finish" data-id="${t.id}">Edit</button>` : ''}<button class="link" data-del="${t.id}">Delete</button></div>
</li>`;

// One chart: a photo from the phone or computer, or a TradingView link.
function chartField(id, label, val) {
  C[id] = { ref: isPhoto(val) ? val : '' };
  return `<fieldset class="field chart" data-chart="${id}"><legend style="margin-bottom:7px">${label}</legend><div class="chartin">${chartIn(id, isPhoto(val) || val === 'sample' ? '' : val)}</div></fieldset>`;
}
const chartIn = (id, link) => {
  const c = C[id], src = c.src || (c.ref && pic(c.ref));
  return c.blob || c.ref
    ? `<img class="got" src="${esc(src)}" alt="Your chart photo"><button type="button" class="link" data-unphoto="${id}">Remove photo</button>`
    : `<input type="file" id="${id}f" class="file" accept="image/*" data-photo="${id}"><label for="${id}f" class="btn line wide">Add photo</label>
      <label for="${id}" class="soft" style="font-weight:400">Or paste a TradingView link</label><input id="${id}" type="url" inputmode="url" maxlength="500" placeholder="https://www.tradingview.com/x/..." value="${esc(link || '')}">`;
};
const redraw = id => { app.querySelector(`[data-chart=${id}] .chartin`).innerHTML = chartIn(id); };
const chartVal = id => C[id].blob ? C[id] : C[id].ref || $('#' + id).value.trim();
// Makes the photo small before it is sent, and drops hidden details such as location.
async function shrink(file) {
  const u = URL.createObjectURL(file), m = new Image();
  try { m.src = u; await m.decode(); } finally { URL.revokeObjectURL(u); }
  const k = Math.min(1, 1600 / Math.max(m.naturalWidth, m.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(m.naturalWidth * k)); c.height = Math.max(1, Math.round(m.naturalHeight * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(m, 0, 0, c.width, c.height);
  const to = (t, q) => new Promise(ok => c.toBlob(ok, t, q));
  for (const q of [.8, .6, .4, .2]) {
    let b = await to('image/webp', q); if (b?.type !== 'image/webp') b = await to('image/jpeg', q);
    if (b && b.size < 400000) return b;
  }
  throw new Error('too big');
}
async function pickPhoto(id, file) {
  if (!file) return;
  try { const blob = await shrink(file); if (!app.querySelector(`[data-chart=${id}]`)) return; C[id] = { blob, src: URL.createObjectURL(blob) }; redraw(id); $(`[data-unphoto=${id}]`).focus(); }
  catch (e) { console.error(e); toast('This photo could not be opened. Try a screenshot instead.'); }
}
// Sends new photos first, then saves the trade. If saving fails, the new photos are removed again.
async function withPhotos(v, saveIt) {
  const sent = [];
  try {
    for (const k of ['before', 'after']) if (v[k]?.blob) { const ref = await store.addPhoto(v[k].blob); sent.push(ref); v[k] = ref; }
    await saveIt(v);
  } catch (e) { if (sent.length) await store.dropPhotos(sent).catch(() => {}); throw e; }
}

const area = (id, label, val, hint) => `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" maxlength="1000" placeholder="${hint}">${esc(val)}</textarea></div>`;
const endFields = t => `<fieldset><legend style="margin-bottom:7px">How did it end?</legend><div class="pick">${Object.entries(OUT).map(([k, l]) => `<label class="opt"><input type="radio" name="out" value="${k}" ${t.outcome === k ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
  ${chartField('aft', 'Chart after exit', t.after)}
  <div class="field"><label for="rr">Result in R (optional)</label><input id="rr" type="number" step="0.01" min="-100" max="1000" inputmode="text" value="${t.r ?? ''}" aria-describedby="rrh"><p class="soft" id="rrh">1R is the amount you risked. Won double? Type 2. Full stop? Type -1.</p></div>
  ${area('note', 'What happened, and what did you learn?', t.note, 'Price came close to target, I got scared and closed early')}`;
const readEnd = f => {
  const outcome = f.out.value, after = chartVal('aft'), rv = $('#rr').value;
  if (!outcome) return 'Pick how the trade ended.';
  if (!okUrl(after)) return 'The after link does not look right. It should start with https://';
  if (!$('#rr').checkValidity()) return 'Type the result as a number, for example 2 or -1.';
  return { outcome, after, r: rv === '' ? null : +rv, note: $('#note').value.trim() };
};

// The before chart can be added or changed later, unless it is already there while finishing a trade.
const befOpen = t => t.before ? !!t.outcome : D.mode === 'both';

const box = n => `<svg width="${n * 17 - 3}" height="14" aria-hidden="true">${[...Array(n)].map((_, i) => `<rect x="${i * 17 + 1}" y="1" width="12" height="12" rx="3" fill="${n === 2 && !i ? 'none' : 'currentColor'}" stroke="currentColor" stroke-width="2"/>`).join('')}</svg>`;
const HINT = {
  both: `<strong>Best for learning.</strong> See your plan and the result side by side. Uses up to 2 of your ${store.photoLimit} free photos.`,
  after: `<strong>Saves your limit.</strong> Uses only 1 of your ${store.photoLimit} free photos, and it is quicker to fill in.`
};
const modeSwitch = () => `<div class="mode"><div class="switch" role="radiogroup" aria-label="Which charts do you save?">${[['both', 'Before + after', 2], ['after', 'Only after', 1]].map(([k, l, n]) => `<label><input type="radio" name="mode" value="${k}" ${D.mode === k ? 'checked' : ''}><span>${box(n)}${l}</span></label>`).join('')}</div><p class="soft" id="hint" aria-live="polite">${HINT[D.mode]}</p></div>`;
const plans = () => {
  const n = D.trades.reduce((s, t) => s + isPhoto(t.before) + isPhoto(t.after), 0);
  return `<h1 style="margin-top:12px">Plans</h1>
    <section class="card"><div class="row"><h2>Free</h2><strong class="tag">Your plan</strong></div><ul class="list"><li>Unlimited trades and TradingView links</li><li>Your own rules and week review</li><li>${store.photoLimit} chart photos</li></ul><p><strong>${n} of ${store.photoLimit} photos used</strong></p></section>
    <section class="card"><div class="row"><h2>Paid</h2><strong class="soon">Coming soon</strong></div><ul class="list"><li>AI help to write your strategy as clear rules</li><li>Many more chart photos</li><li>Monthly reports on the rules you skip</li></ul></section>`;
};

const V = {
  login: () => `<img src="assets/symbol-metallic.svg" width="346" height="246" alt="" style="width:170px;height:auto;margin-left:-6px">
    <h1>Your trades. Your rules.</h1>
    <p class="soft">A free journal for every trader. It works with any strategy.</p>
    <button class="btn wide" data-act="login"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-2.8-.4-4H24v7.6h12c-.2 2-1.500 4.900-4.400 6.900l6.700 5.200C42.400 36.500 45 31 45 24.500z"/><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-6.900-5.300c-1.900 1.300-4.300 2.200-7.600 2.200-5.800 0-10.700-3.800-12.500-9.100l-7.100 5.500C8 41.100 15.400 46 24 46z"/><path fill="#FBBC05" d="M11.500 28.500c-.5-1.400-.7-2.900-.7-4.500s.3-3.100.7-4.500l-7.100-5.500C2.900 17 2 20.400 2 24s.9 7 2.400 10z"/><path fill="#EA4335" d="M24 10.400c4.100 0 6.900 1.800 8.500 3.300l6.200-6C34.900 4.100 29.900 2 24 2 15.400 2 8 6.900 4.400 14l7.100 5.500c1.800-5.300 6.700-9.100 12.500-9.100z"/></svg>Continue with Google</button>
    <ul class="steps"><li>Write your rules once</li><li>Save each trade with its chart</li><li>See your week in one page</li></ul>
    <p class="soft" style="font-size:16px">Other users cannot see your trades. By continuing you confirm that you are 18 or over and agree to our <a href="../Terms.html">Terms</a> and <a href="../Privacy.html">Privacy Policy</a>.</p>`,

  trades() {
    const f = { all: () => 1, open: t => !t.outcome, wins: t => t.outcome && win(t), losses: t => t.outcome && !win(t), panic: t => /^panic/.test(t.outcome || '') };
    const list = D.trades.filter(f[S.filter]);
    return `<div class="row"><h1>My trades</h1></div>
      <div class="chips" role="group" aria-label="Show">${[['all', 'All'], ['open', 'Open'], ['wins', 'Wins'], ['losses', 'Losses'], ['panic', 'Panic exits']].map(([k, l]) => `<button data-filter="${k}" aria-pressed="${S.filter === k}">${l}</button>`).join('')}</div>
      ${list.length ? `<ul style="display:grid;gap:18px">${list.map(card).join('')}</ul>`
        : `<div class="card"><p>${D.trades.length ? 'No trades here yet.' : 'Save your first trade. It takes less than a minute.'}</p>${D.trades.length ? '' : '<button class="btn" data-go="add">Add a trade</button>'}</div>`}`;
  },

  add() {
    if (!D.rules.length) return `<h1>Write your rules first</h1><p>You tick your rules on every trade, so add at least one before you start.</p><button class="btn" data-go="rules">Write my rules</button>`;
    return `<h1>Add a trade</h1><form id="fadd" style="display:grid;gap:24px" novalidate>
      ${modeSwitch()}
      <div class="field"><label for="sym">Pair</label><input id="sym" type="text" maxlength="20" autocomplete="off" autocapitalize="characters" value="${esc(D.trades[0]?.symbol || 'XAUUSD')}"></div>
      <fieldset><legend style="margin-bottom:7px">Direction</legend><div class="pick two"><label class="opt"><input type="radio" name="dir" value="long" checked>Buy</label><label class="opt"><input type="radio" name="dir" value="short">Sell</label></div></fieldset>
      ${D.mode === 'both' ? chartField('bef', 'Chart before entry', '') : ''}
      <fieldset><legend style="margin-bottom:7px">Tick the rules you followed</legend><div class="pick">${D.rules.map((r, i) => `<label class="opt"><input type="checkbox" name="rule" value="${i}">${esc(r.text)}</label>`).join('')}</div></fieldset>
      <p id="left" class="soft" style="margin-top:-12px"></p>
      ${area('why', 'Note: why are you taking this trade?', '', 'What you see on the chart, and what could go wrong')}
      <fieldset><legend style="margin-bottom:7px">Has this trade ended?</legend><div class="pick two"><label class="opt"><input type="radio" name="ended" value="" ${D.mode === 'both' ? 'checked' : ''}>Not yet</label><label class="opt"><input type="radio" name="ended" value="1" ${D.mode === 'after' ? 'checked' : ''}>Yes</label></div></fieldset>
      <div id="end" style="display:grid;gap:24px" ${D.mode === 'after' ? '' : 'hidden'}>${D.mode === 'after' ? endFields({}) : ''}</div>
      <p class="err" id="ferr" role="alert"></p>
      <button class="btn wide">Save trade</button></form>`;
  },

  finish() {
    const t = D.trades.find(x => x.id === S.id); if (!t) return V.trades();
    return `<h1>${t.outcome ? 'Edit trade' : 'Finish trade'}</h1><p class="soft">${esc(t.symbol)} ${t.direction === 'long' ? 'buy' : 'sell'}, ${date(t.opened)}</p><form id="ffin" style="display:grid;gap:24px" novalidate>
      ${endFields(t)}
      ${befOpen(t) ? chartField('bef', 'Chart before entry', t.before) : ''}
      ${area('why', 'Your note before entry', t.why, 'Why you took this trade')}
      <p class="err" id="ferr" role="alert"></p>
      <button class="btn wide">Save</button><button type="button" class="link" data-go="trades">Cancel</button></form>`;
  },

  rules: () => `<h1>My rules</h1><p class="soft">Write the steps you check before every entry. Four or five is enough.</p>
    <ol style="display:grid;gap:10px">${D.rules.map((r, i) => S.id === r.id
      ? `<li><form class="card" data-editrule="${r.id}"><div class="field"><label for="er">Rule ${i + 1}</label><input id="er" type="text" maxlength="200" value="${esc(r.text)}"></div><div class="row"><button class="btn">Save</button><button type="button" class="link" data-rmrule="${r.id}">Remove rule</button></div></form></li>`
      : `<li class="rule"><b>${i + 1}</b><span>${esc(r.text)}</span><button class="link" data-edit="${r.id}" style="padding:8px 10px" aria-label="Edit rule ${i + 1}">Edit</button></li>`).join('')}</ol>
    <form id="frule" class="card"><div class="field"><label for="nr">Add a rule</label><input id="nr" type="text" maxlength="200" autocomplete="off" placeholder="Write one step"></div><button class="btn">Add rule</button></form>
    <p class="soft">If you change a rule later, your old trades keep the old wording.</p>
    <fieldset class="card"><legend class="sr">Which charts do you save?</legend><h2 aria-hidden="true">Which charts do you save?</h2>${modeSwitch()}</fieldset>
    ${plans()}`,

  week() {
    const a = new Date(); a.setHours(0, 0, 0, 0); a.setDate(a.getDate() - (a.getDay() + 6) % 7 + S.week * 7);
    const b = new Date(a); b.setDate(b.getDate() + 7); const last = new Date(b - 1);
    const all = D.trades.filter(t => { const d = new Date(t.opened); return d >= a && d < b; }), done = all.filter(t => t.outcome);
    const good = done.filter(t => !skipped(t)), bad = done.filter(skipped), sum = l => l.reduce((s, t) => s + (t.r || 0), 0);
    const miss = {}; done.forEach(t => t.rules.forEach(r => { if (!r.followed) miss[r.text] = (miss[r.text] || 0) + 1; }));
    const top = Object.entries(miss).sort((x, y) => y[1] - x[1])[0], panic = done.filter(t => /^panic/.test(t.outcome));
    const line = (l, name, c) => `<div><div class="row"><strong>${l.length} ${name}</strong><strong>${R(sum(l))}</strong></div><div class="bar ${c}" style="width:${done.length ? l.length / done.length * 100 : 0}%"></div></div>`;
    return `<h1>${S.week === 0 ? 'This week' : 'Week review'}</h1>
      <div class="row"><button class="btn line" data-week="-1">Earlier</button><strong>${date(a)} to ${date(last)}</strong><button class="btn line" data-week="1" ${S.week >= 0 ? 'disabled style="opacity:.4"' : ''}>Later</button></div>
      ${done.length ? `<div class="card" style="gap:22px"><p><span class="big">${done.length}</span> finished trade${done.length > 1 ? 's' : ''}${all.length > done.length ? `, ${all.length - done.length} still open` : ''}</p>${line(good, 'followed every rule', '')}${line(bad, 'skipped a rule', 'b')}</div>
      <div class="card"><h2>${top ? 'Fix this next week' : 'No rules skipped'}</h2><p>${top ? `You skipped “${esc(top[0])}” ${top[1] === 1 ? 'once' : top[1] + ' times'}.` : 'You followed your rules on every finished trade.'}</p></div>
      <div class="card"><h2>Panic exits</h2><p>${panic.length ? `${panic.length} this week, with a total result of ${R(sum(panic))}.` : 'None this week.'}</p></div>
      ${all.some(t => t.why || t.note) ? `<h2 style="margin-top:8px">Your notes this week</h2><ul style="display:grid;gap:12px">${all.filter(t => t.why || t.note).map(t => `<li class="card"><div class="row"><strong>${esc(t.symbol)} ${t.direction === 'long' ? 'buy' : 'sell'}, ${date(t.opened)}</strong><span class="tag">${t.outcome ? OUT[t.outcome] : 'Open'}</span></div>${notes(t)}</li>`).join('')}</ul>` : ''}`
      : '<div class="card"><p>No finished trades in this week.</p></div>'}`;
  }
};

function draw(focus) {
  const inn = !!store.user, v = inn ? S.view : 'login';
  document.body.className = inn ? '' : 'login';
  $('#top').innerHTML = inn ? '<div><img src="assets/logo-dark.svg" width="360" height="130" alt="FXPERTS Learning"><button class="link" data-act="logout">Log out</button></div>' : '';
  $('#tabs').innerHTML = inn ? [['trades', 'Trades'], ['add', 'Add'], ['week', 'Week'], ['rules', 'Rules']].map(([k, l]) => `<button data-go="${k}" class="${k === 'add' ? 'add' : ''}" ${v === k ? 'aria-current="page"' : ''}>${l}</button>`).join('') : '';
  app.innerHTML = V[v]();
  app.querySelectorAll('[data-pic]').forEach(i => i.onerror = () => { const b = i.parentNode; b.outerHTML = isPhoto(b.dataset.zoom) ? '<span>Photo did not load</span>' : openLink(b.dataset.zoom); });
  if (v === 'add') left();
  if (focus) { scrollTo(0, 0); app.focus({ preventScroll: true }); }
}
// Changing the chart choice keeps what is already typed.
function redrawAdd() {
  const keep = { sym: $('#sym').value, why: $('#why').value, dir: $('#fadd').dir.value, rules: [...app.querySelectorAll('[name=rule]:checked')].map(i => i.value) };
  draw(); $('#sym').value = keep.sym; $('#why').value = keep.why;
  app.querySelector(`[name=dir][value=${keep.dir}]`).checked = true;
  keep.rules.forEach(v => app.querySelector(`[name=rule][value="${v}"]`).checked = true);
  left(); app.querySelector('[name=mode]:checked').focus({ preventScroll: true });
}
const refresh = async f => { D = await store.load(); draw(f); };
let tt; const toast = (m, ms) => { $('#toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('#toast').textContent = '', ms || 2600); };
const go = (view, id = null) => { S = { ...S, view, id }; draw(true); };
function left() {
  const n = app.querySelectorAll('[name=rule]:not(:checked)').length, e = $('#left');
  if (e) e.textContent = n ? `${n} rule${n > 1 ? 's' : ''} not ticked. You can still save, and it will count as skipped.` : 'All rules ticked.';
}
const okUrl = u => !u || typeof u === 'object' || isPhoto(u) || /^https:\/\/\S+\.\S+/.test(u);
async function run(f) { try { await f(); } catch (e) { console.error(e); toast(e.friendly || 'Not saved. Check your internet and try again.', e.friendly ? 7000 : 0); } }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.zoom) zoom(b);
  else if (d.unphoto) { C[d.unphoto] = {}; redraw(d.unphoto); $('#' + d.unphoto + 'f').focus(); }
  else if (d.go) go(d.go, d.id);
  else if (d.filter) { S.filter = d.filter; draw(); $(`[data-filter=${d.filter}]`).focus(); }
  else if (d.week) { S.week += +d.week; draw(); }
  else if (d.edit) { S.id = d.edit; draw(); $('#er').focus(); }
  else if (d.rmrule) run(async () => { await store.removeRule(d.rmrule); S.id = null; await refresh(); toast('Rule removed'); });
  else if (d.del) {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete for good'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 4000); }
    else run(async () => { const t = D.trades.find(x => x.id === d.del), ph = [t?.before, t?.after].filter(isPhoto); await store.deleteTrade(d.del); if (ph.length) await store.dropPhotos(ph).catch(() => {}); await refresh(); toast('Trade deleted'); });
  }
  else if (d.act === 'login') run(async () => { await store.signIn(); if (store.user) await refresh(true); });
  else if (d.act === 'logout') run(async () => { await store.signOut(); S = { view: 'trades', filter: 'all', week: 0, id: null }; draw(true); });
});
document.addEventListener('change', e => { if (e.target.dataset.photo) pickPhoto(e.target.dataset.photo, e.target.files[0]); if (e.target.name === 'mode') { const m = e.target.value, was = D.mode; D.mode = m; if (S.view === 'add') redrawAdd(); else $('#hint').innerHTML = HINT[m]; run(async () => { try { await store.setMode(m); if (S.view !== 'add') toast('Saved'); } catch (x) { D.mode = was; S.view === 'add' ? redrawAdd() : draw(); throw x; } }); } if (e.target.name === 'rule') left(); if (e.target.name === 'ended') { const x = $('#end'); x.hidden = !e.target.value; x.innerHTML = e.target.value ? endFields({}) : ''; } });
document.addEventListener('input', e => { if (e.target.id === 'bef' || e.target.id === 'aft') peek(e.target); });
document.addEventListener('paste', e => { const f = e.clipboardData?.files[0]; if ((e.target.id === 'bef' || e.target.id === 'aft') && f?.type.startsWith('image/')) { e.preventDefault(); pickPhoto(e.target.id, f); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, btn = f.querySelector('button.btn:not([type=button])'), err = m => { $('#ferr').textContent = m; };
  if (btn.disabled) return;
  const save = fn => { btn.disabled = true; run(fn).finally(() => btn.disabled = false); };
  if (f.id === 'frule') { const t = $('#nr').value.trim(); if (t) save(async () => { await store.addRule(t); await refresh(); $('#nr').focus(); toast('Rule added'); }); }
  else if (f.dataset.editrule) { const t = $('#er').value.trim(); if (t) save(async () => { await store.editRule(f.dataset.editrule, t); S.id = null; await refresh(); toast('Rule saved'); }); }
  else if (f.id === 'fadd') {
    const symbol = $('#sym').value.trim().toUpperCase(), before = D.mode === 'both' ? chartVal('bef') : '';
    if (!symbol) return err('Type the pair, for example XAUUSD.');
    if (!okUrl(before)) return err('That chart link does not look right. It should start with https://');
    const rules = D.rules.map((r, i) => ({ id: r.id, text: r.text, followed: f.querySelector(`[name=rule][value="${i}"]`).checked }));
    const end = f.ended.value ? readEnd(f) : {}; if (typeof end === 'string') return err(end);
    save(async () => { await withPhotos({ symbol, direction: f.dir.value, before, rules, why: $('#why').value.trim(), ...end }, v => store.addTrade(v)); S.filter = 'all'; S.view = 'trades'; await refresh(true); toast('Trade saved'); });
  } else if (f.id === 'ffin') {
    const end = readEnd(f); if (typeof end === 'string') return err(end);
    const old = D.trades.find(t => t.id === S.id); if (!end.after && old.after === 'sample') end.after = 'sample';
    end.before = befOpen(old) ? chartVal('bef') : old.before; if (!okUrl(end.before)) return err('The before link does not look right. It should start with https://');
    save(async () => { const v = { ...end, why: $('#why').value.trim() }; await withPhotos(v, x => store.finishTrade(S.id, x)); const gone = [old.before, old.after].filter(u => isPhoto(u) && u !== v.before && u !== v.after); if (gone.length) await store.dropPhotos(gone).catch(() => {}); S.view = 'trades'; await refresh(true); toast('Trade saved'); });
  }
});
(async () => { try { await store.init(); if (store.user) D = await store.load(); draw(); } catch (e) { console.error(e); app.innerHTML = '<h1>The journal did not load</h1><p>Check your internet, then try again.</p><button class="btn" onclick="location.reload()">Try again</button>'; } })();
}
