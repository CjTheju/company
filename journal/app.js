{
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
// New trades end as win, loss or even. The others are from trades saved before 28 December 2026.
const OUT = { win: 'Win', loss: 'Loss', even: 'Break-even', hit_target: 'Hit target', hit_stop: 'Hit stop', panic_profit: 'Panic exit in profit', panic_loss: 'Panic exit in loss', moved_stop: 'Moved my stop' };
const FRESH = { view: 'trades', filter: 'all', id: null, acc: null, range: 'month', from: '', to: '', unit: 'money', n: 50, q: '', when: 'any', tfrom: '', tto: '' };
let S = { ...FRESH }, D = { accounts: [], rules: [], trades: [] }, C = {}, W = null;
const MARKET = { fx: 'Gold and forex', in: 'Indian market', crypto: 'Crypto', other: 'Other' };
const TYPE = { own: 'My own money', funded: 'Funded account', demo: 'Demo' };
const CUR = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ' };
const FIRST = { fx: 'XAUUSD', in: 'NIFTY', crypto: 'BTCUSD', other: '' };
const accOf = id => D.accounts.find(a => a.id === id), acc = () => accOf(S.acc), all = () => S.acc === 'all';
const scope = () => D.trades.filter(t => all() || t.account === S.acc), ruleList = () => D.rules.filter(x => x.account === S.acc);
const amount = (n, c) => CUR[c] + Math.abs(n).toLocaleString(c === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const money = (n, c) => (n > 0 ? '+' : n < 0 ? '−' : '') + amount(n, c);

const outSign = o => ['win', 'hit_target', 'panic_profit'].includes(o) ? 1 : o === 'even' ? 0 : -1;
const sign = t => t.money != null ? Math.sign(t.money) : t.r != null ? Math.sign(t.r) : outSign(t.outcome);
// Lot size, risk and partial bookings. R is the result divided by the risk saved with the trade.
const round = n => Math.round(n * 100) / 100;
const rOf = (m, risk) => { const x = risk ? round(m / risk) : null; return x == null || x < -100 || x > 1000 ? null : x; };
const openPart = t => 100 - t.parts.reduce((n, p) => n + p.pct, 0);
const sizeOf = t => [t.lots && `${t.lots} lot`, t.risk && `${amount(t.risk, accOf(t.account || S.acc).currency)} risk`].filter(Boolean).join(', ');
const partList = t => t.parts.length ? `<ul class="parts">${t.parts.map(p => `<li><span>${p.pct}% booked</span><strong class="${p.money > 0 ? 'won' : ''}">${money(p.money, accOf(t.account).currency)}</strong></li>`).join('')}</ul>` : '';
const win = t => sign(t) > 0;
const skipped = t => t.rules.some(r => !r.followed);
const R = n => { n = Math.round(n * 100) / 100; return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n) + 'R'; };
const results = t => [t.money != null ? money(t.money, accOf(t.account).currency) : '', t.r != null ? R(t.r) : ''].filter(Boolean).join(', ');
const date = s => { const d = new Date(s); return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }); };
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
  const w = i.closest('.paste'); let e = w.nextElementSibling; if (!e?.classList.contains('peek')) { w.insertAdjacentHTML('afterend', '<p class="peek soft" role="status"></p>'); e = w.nextElementSibling; }
  const u = i.value.trim(), p = pic(u); e.textContent = '';
  if (p && !store.preview) { const m = new Image(); m.alt = 'Your chart'; m.onerror = () => e.textContent = 'We could not find this chart. Copy the link again.'; m.src = p; e.append(m); }
  else if (p) e.textContent = 'Chart link found. The picture shows on the live website.';
  else if (u) e.textContent = okUrl(u) ? 'This link will show as a button. Use a TradingView snapshot link to see the picture here.' : '';
}
function shot(url, caption, t, label = caption) {
  let box;
  if (!url) box = '<span>Not added yet</span>';
  else if (url === 'sample') box = `<button data-zoom="sample" data-label="${label}" data-dir="${t.direction}" aria-label="Enlarge ${label.toLowerCase()} chart">${sample(label === 'After', t.direction)}</button>`;
  else {
    const p = pic(url);
    box = p && !store.preview
      ? `<button data-zoom="${esc(url)}" data-label="${label}" aria-label="Enlarge ${label.toLowerCase()} chart"><img src="${esc(p)}" alt="${label} chart" loading="lazy" data-pic></button>`
      : isPhoto(url) ? '<span>Photo did not load</span>' : openLink(url);
  }
  return `<div class="shot">${box}${caption}</div>`;
}

const notes = t => t.why || t.note ? `<dl class="notes">${t.why ? `<dt>Before entry</dt><dd>${esc(t.why)}</dd>` : ''}${t.note ? `<dt>After exit</dt><dd>${esc(t.note)}</dd>` : ''}</dl>` : '';
// How the trade list looks. The choice stays on this phone or computer.
const LAYOUT = {
  list: ['List', '<path d="M3 5h18M3 12h18M3 19h18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'],
  grid: ['Small grid', '<path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z" fill="currentColor"/>'],
  large: ['Large cards', '<path d="M3 3h18v12H3zM3 18h18v3H3z" fill="currentColor"/>']
};
let layout = 'large', back = null;
try { const x = localStorage.getItem('fx-layout'); if (Object.hasOwn(LAYOUT, x)) layout = x; } catch { }
const side = t => t.direction === 'long' ? 'buy' : 'sell';
const inAcc = t => all() ? `<span class="soft">${esc(accOf(t.account).name)}</span>` : '';
// The short result: money first, then R, then only win or loss.
const score = t => !t.outcome ? `<strong class="open">${t.parts.length ? openPart(t) + '% open' : 'Open'}</strong>`
  : `<strong class="${win(t) ? 'won' : ''}">${t.money != null ? money(t.money, accOf(t.account).currency) : t.r != null ? R(t.r) : sign(t) > 0 ? 'Win' : sign(t) < 0 ? 'Loss' : 'Even'}</strong>`;
const second = t => t.outcome && t.money != null && t.r != null ? `<span class="soft">${R(t.r)}</span>` : '';
const hasPic = u => u === 'sample' || (!!pic(u) && !store.preview);
const listRow = t => `<li><button class="trow" data-go="trade" data-id="${t.id}"><span><b>${esc(t.symbol)} ${side(t)}</b><span class="soft">${date(t.opened)}${t.outcome ? ', ' + OUT[t.outcome].toLowerCase() : ''}</span>${inAcc(t)}</span><span class="end">${score(t)}${second(t)}</span></button></li>`;
const gridTile = t => {
  const u = [t.after, t.before].find(hasPic);
  return `<li><button class="tile" data-go="trade" data-id="${t.id}"><span class="thumb" aria-hidden="true">${!u ? '<span>No photo</span>' : u === 'sample' ? sample(u === t.after, t.direction) : `<img src="${esc(pic(u))}" alt="" loading="lazy" data-thumb>`}</span><span class="cap"><b>${esc(t.symbol)} ${side(t)}</b>${score(t)}<span class="soft">${date(t.opened)}</span>${inAcc(t)}</span></button></li>`;
};
// One big chart. When a trade has two, buttons under it switch between them.
function bigShot(t) {
  const have = [['before', 'Before'], ['after', 'After']].filter(([k]) => t[k]);
  if (!have.length) return '';
  return `<div class="bigshot">${have.map(([k, l], i) => `<div data-side="${k}" ${i < have.length - 1 ? 'hidden' : ''}>${shot(t[k], have.length > 1 ? '' : l, t, l)}</div>`).join('')}
    ${have.length > 1 ? `<div class="sides" role="group" aria-label="Chart">${have.map(([k, l], i) => `<button data-show="${k}" aria-pressed="${i === have.length - 1}">${l}</button>`).join('')}</div>` : ''}</div>`;
}

const card = (t, big) => `<li class="card">
  <div class="row"><h2>${esc(t.symbol)} ${t.direction === 'long' ? 'buy' : 'sell'}</h2><span class="soft">${date(t.opened)}</span></div>
  ${all() ? `<p class="soft" style="margin-top:-10px">${esc(accOf(t.account).name)}</p>` : ''}
  ${sizeOf(t) ? `<p class="soft" style="margin-top:-10px">${sizeOf(t)}</p>` : ''}
  ${big ? bigShot(t) : t.before || t.after ? `<div class="charts ${t.before && t.after ? '' : 'one'}">${t.before ? shot(t.before, 'Before', t) : ''}${t.after ? shot(t.after, 'After', t) : ''}</div>` : ''}
  <ul class="ticks">${t.rules.map(r => `<li>${mark(r.followed)}<span>${esc(r.text)}</span></li>`).join('')}</ul>
  ${notes(t)}${partList(t)}
  ${t.outcome
    ? `<div><p class="tag">${[OUT[t.outcome], results(t)].filter(Boolean).join(', ')}</p></div>`
    : `<button class="btn" data-go="close" data-id="${t.id}">Close ${t.parts.length ? `the last ${openPart(t)}%` : 'this trade'}</button>`}
  <div class="row" style="justify-content:flex-start;gap:24px"><button class="link" data-go="edit" data-id="${t.id}">Edit</button>${t.parts.length && !t.outcome ? `<button class="link" data-do="undo" data-v="${t.id}">Undo last booking</button>` : ''}<button class="link" data-del="${t.id}">Delete</button></div>
</li>`;

// One chart: a link first, because links need no storage. A photo is the second choice.
function chartField(id, label, val) {
  C[id] = { ref: isPhoto(val) ? val : '' };
  return `<fieldset class="field chart" data-chart="${id}"><legend style="margin-bottom:7px">${label}</legend><div class="chartin">${chartIn(id, isPhoto(val) || val === 'sample' ? '' : val)}</div></fieldset>`;
}
const chartIn = (id, link) => {
  const c = C[id], src = c.src || (c.ref && pic(c.ref));
  return c.blob || c.ref
    ? `<img class="got" src="${esc(src)}" alt="Your chart photo"><button type="button" class="link" data-unphoto="${id}">Remove photo</button>`
    : `<div class="paste"><input id="${id}" type="url" inputmode="url" maxlength="500" autocomplete="off" aria-label="Chart link" aria-describedby="${id}h" placeholder="Paste chart link" value="${esc(link || '')}"><button type="button" class="btn" data-paste="${id}">Paste</button></div>
      <p class="soft" id="${id}h">In TradingView, tap the camera icon, then Copy link. Links are free and have no limit.</p>
      <input type="file" id="${id}f" class="file" accept="image/*" data-photo="${id}"><label for="${id}f" class="link addphoto">Or add a photo</label>`;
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
// The Paste button. Some browsers do not let a page read what was copied, so then it says how to paste by hand.
async function pasteLink(id) {
  const i = $('#' + id); let t = '';
  try { t = (await navigator.clipboard.readText()).trim(); } catch { i.focus(); return toast('Press and hold the box, then choose Paste.', 5000); }
  if (!i.isConnected) return;
  const u = t.match(/https:\/\/\S+/)?.[0];
  if (!u) { i.focus(); return toast('No link is copied yet. Copy the chart link first.', 5000); }
  i.value = u.slice(0, 500); peek(i);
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
const plansCard = () => {
  const n = D.trades.reduce((s, t) => s + isPhoto(t.before) + isPhoto(t.after), 0);
  return `<h1>Plans</h1>
    <section class="card"><div class="row"><h2>Free</h2><strong class="tag">Your plan</strong></div><ul class="list"><li>Unlimited trades and TradingView links</li><li>Your own rules and dashboard</li><li>${store.accountLimit} accounts</li><li>${store.photoLimit} chart photos</li></ul><p><strong>${D.accounts.length} of ${store.accountLimit} accounts and ${n} of ${store.photoLimit} photos used</strong></p></section>
    <section class="card"><div class="row"><h2>Paid</h2><strong class="soon">Coming soon</strong></div><ul class="list"><li>AI help to write your strategy as clear rules</li><li>More accounts and many more chart photos</li><li>Monthly reports on the rules you skip</li></ul></section>`;
};

// The trades that match the pair, the dates and the chosen result.
const plain = x => x.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
const searching = () => !!S.q.trim() || S.when !== 'any';
const WHEN = { any: 'Any date', week: 'This week', month: 'This month', pick: 'Pick dates' };
const chosen = () => [S.q.trim().toUpperCase(), S.when === 'pick' ? [S.tfrom && 'from ' + date(S.tfrom + 'T00:00'), S.tto && 'to ' + date(S.tto + 'T00:00')].filter(Boolean).join(' ') : S.when === 'any' ? '' : WHEN[S.when]].filter(Boolean).join(', ');
function matches() {
  const f = { all: () => 1, open: t => !t.outcome, wins: t => t.outcome && win(t), losses: t => t.outcome && sign(t) < 0, panic: t => /^panic/.test(t.outcome || '') };
  const mine = scope(), q = plain(S.q), [a, b] = span(S.when, S.tfrom, S.tto);
  return mine.filter(t => f[S.filter](t) && plain(t.symbol).includes(q) && (!a || new Date(t.opened) >= a) && (!b || new Date(t.opened) < b));
}
const item = t => layout === 'list' ? listRow(t) : layout === 'grid' ? gridTile(t) : card(t, true);
// Long lists open 50 trades at a time, so the page stays quick.
const more = all => {
  const rest = all - S.n; if (rest <= 0) return '';
  return `<p class="soft">Showing ${S.n} of ${all} trades</p><div>${(rest <= 50 ? [rest] : rest <= 100 ? [50, rest] : [50, 100]).map(k => `<button class="btn line" data-more="${k}">Show ${k === rest ? (k === 1 ? 'the last one' : `the last ${k}`) : k + ' more'}</button>`).join('')}</div>`;
};
function showMore(k) {
  const list = matches(), ul = $('.trades'), from = S.n; S.n += k;
  ul.insertAdjacentHTML('beforeend', list.slice(from, S.n).map(item).join('')); $('#more').innerHTML = more(list.length); watchPics();
  ul.children[from]?.querySelector('button')?.focus({ preventScroll: true });
}
function found() {
  const mine = scope(), list = matches();
  const count = searching() ? `<div class="row now"><p class="soft"><strong>${esc(chosen())}</strong> ${list.length} of ${mine.length} trade${mine.length === 1 ? '' : 's'}</p><button class="link" data-clear>Clear</button></div>` : '';
  return count + (list.length ? `<ul class="trades ${layout}">${list.slice(0, S.n).map(item).join('')}</ul><div id="more">${more(list.length)}</div>`
    : `<div class="card"><p>${!mine.length ? 'Save your first trade. It takes less than a minute.' : searching() ? 'No trades match. Try another pair or date.' : 'No trades here yet.'}</p>${mine.length ? '' : '<button class="btn" data-go="add">Add a trade</button>'}</div>`);
}
// A photo that cannot load turns into a short message.
function watchPics() {
  app.querySelectorAll('[data-pic]').forEach(i => i.onerror = () => { const b = i.parentNode; b.outerHTML = isPhoto(b.dataset.zoom) ? '<span>Photo did not load</span>' : openLink(b.dataset.zoom); });
  app.querySelectorAll('[data-thumb]').forEach(i => i.onerror = () => i.outerHTML = '<span>No photo</span>');
}

// Adding a trade: three questions, one on each screen. Pair, lot size and risk come from the last trade.
function draft() {
  const mine = scope(), sized = mine.find(t => t.lots || t.risk);
  return { acc: S.acc, step: sized ? 'side' : 'setup', first: !sized, symbol: mine[0]?.symbol || FIRST[acc().market], lots: sized?.lots || null, risk: sized?.risk || null, direction: '', ticks: ruleList().map(() => false) };
}
const askPage = (step, title, body) => `<div class="ask">${step ? `<div class="dots" role="img" aria-label="Step ${step} of 3">${[1, 2, 3].map(i => `<i ${i <= step ? 'class="on"' : ''}></i>`).join('')}</div>` : ''}<h1>${title}</h1>${body}</div>`;
const ADD = {
  setup: () => {
    const pairs = [...new Set(scope().map(t => t.symbol))].slice(0, 4), c = CUR[acc().currency].trim();
    return askPage(0, W.first ? 'Set this once' : 'Change for this trade', `${W.first ? '<p class="soft">We fill this in for you on every next trade.</p>' : ''}<form id="fsize" novalidate>
      <div class="field"><label for="sym">Pair</label><input id="sym" type="text" maxlength="20" autocomplete="off" autocapitalize="characters" value="${esc(W.symbol)}">${pairs.length > 1 ? `<div class="chips wrap" role="group" aria-label="Your pairs">${pairs.map(p => `<button type="button" data-do="pair" data-v="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}</div>
      <div class="field"><label for="lots">Lot size</label><input id="lots" type="number" step="any" min="0" inputmode="decimal" autocomplete="off" value="${W.lots ?? ''}" placeholder="Example: 0.10"></div>
      <div class="field"><label for="risk">Risk in ${c}</label><input id="risk" type="number" step="any" min="0" inputmode="decimal" autocomplete="off" value="${W.risk ?? ''}" placeholder="Example: 100" aria-describedby="riskh"><p class="soft" id="riskh">The money you lose if your stop loss hits.</p></div>
      <p class="err" id="ferr" role="alert"></p><button class="btn wide">${W.first ? 'Next' : 'Save'}</button></form>${W.first ? '<button class="link" data-do="step" data-v="side">Skip for now</button>' : ''}`);
  },
  side: () => askPage(1, 'Buy or sell?', `<div class="usual"><p><strong>${esc(W.symbol || 'No pair')}</strong> <span class="soft">${sizeOf(W) || 'no size or risk yet'}</span></p><button class="link" data-do="step" data-v="setup" aria-label="Change pair, lot size or risk">Change</button></div>
    <div class="taps"><button class="tap" data-do="dir" data-v="long">Buy</button><button class="tap dark" data-do="dir" data-v="short">Sell</button></div>`),
  rules: () => { const l = ruleList(), n = l.length;
    return askPage(2, `Did you follow your rule${n > 1 ? 's' : ''}?`, `<ul class="card said">${l.map(x => `<li>${esc(x.text)}</li>`).join('')}</ul><div class="taps"><button class="tap" data-do="all">Yes${n > 1 ? `, all ${n}` : ''}</button><button class="tap line" data-do="step" data-v="${n > 1 ? 'some' : 'chart'}">${n > 1 ? 'I skipped some' : 'No'}</button></div>`); },
  some: () => askPage(2, 'Tick the ones you followed', `<div class="pick" role="group" aria-label="Rules you followed">${ruleList().map((x, i) => `<label class="opt"><input type="checkbox" name="rule" value="${i}" ${W.ticks[i] ? 'checked' : ''}>${esc(x.text)}</label>`).join('')}</div><button class="btn wide" data-do="step" data-v="chart">Next</button>`),
  chart: () => askPage(3, 'Add your chart', `<div class="taps"><button class="tap" data-do="paste"><svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.5 4.5 0 006.4 0l3-3A4.5 4.5 0 0013 4.6l-1 1M14 10a4.5 4.5 0 00-6.4 0l-3 3A4.5 4.5 0 0011 19.400l1-1" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>Paste chart link<small>and save the trade</small></button></div>
    <p class="soft">In TradingView, tap the camera icon, then Copy link.</p>
    <input type="file" id="beff" class="file" accept="image/*" data-first="1"><label for="beff" class="link addphoto">Add a photo instead</label><button class="link" data-do="nochart">Save without a chart</button>`),
  link: () => askPage(3, 'Add your chart', `<form id="flink" novalidate>${chartField('bef', 'Chart link', W.link || '')}<p class="err" id="ferr" role="alert"></p><button class="btn wide">Save trade</button></form><button class="link" data-do="nochart">Save without a chart</button>`)
};
let busy = false;
const once = fn => { if (busy) return; busy = true; run(fn).finally(() => busy = false); };
// Phones can give a comma for the decimal point, so 12,5 is read as 12.5 and 1,000 as 1000.
function typed(i) {
  let x = i.value.replace(/[^\d.,−+-]/g, m => /\s|[₹$€£%]|AED/.test(m) ? '' : 'x').replace(/^[−+-]/, '');
  if (/^\d+,\d{1,2}$/.test(x)) x = x.replace(',', '.');
  x = x.replace(/,/g, ''); return /^(\d+\.?\d*|\.\d+)$/.test(x) ? +x : NaN;
}
const saveNew = before => {
  const w = W, rules = ruleList().map((x, i) => ({ id: x.id, text: x.text, followed: !!w.ticks[i] }));
  once(async () => { await withPhotos({ account: w.acc, symbol: w.symbol, direction: w.direction, lots: w.lots, risk: w.risk, before, rules, why: '' }, v => store.addTrade(v)); W = null; S = { ...S, view: 'trades', filter: 'all', q: '', when: 'any', n: 50 }; await refresh(true); toast('Trade saved'); });
};
const step = k => { W.step = k; draw(true); };
// A TradingView picture link saves the trade at once. Any other link is shown first, so a wrong one is not saved by mistake.
async function pasteFirst() {
  const w = W; let t = null;
  try { t = (await navigator.clipboard.readText()).trim(); } catch { }
  if (W !== w || w.step !== 'chart') return;
  const u = t?.match(/https:\/\/\S+/)?.[0].slice(0, 500);
  if (u && pic(u)) return saveNew(u);
  w.link = u || ''; step('link'); const i = $('#bef'); i.focus({ preventScroll: true });
  if (u) peek(i); else toast(t === null ? 'Press and hold the box, then choose Paste.' : 'No link is copied yet. Copy the chart link first.', 5000);
}
function closeTrade(k) {
  const t = D.trades.find(x => x.id === S.id), err = (i, m) => { $('#ferr').textContent = m; i.focus({ preventScroll: true }); }, l = openPart(t), a = $('#amt'), m = typed(a); let pct = W.part || l;
  if (W.own) { const i = $('#own'); pct = typed(i); if (!(Number.isInteger(pct) && pct > 0 && pct < l)) return err(i, l > 2 ? `Type a whole number from 1 to ${l - 1}.` : 'Type 1.'); }
  if (!(m <= 1e12)) return err(a, 'Type the amount as a number. Type 0 for break-even.');
  const parts = [...t.parts, { pct, money: k * round(m) || 0 }], total = round(parts.reduce((n, p) => n + p.money, 0));
  once(async () => {
    if (pct < l) { await store.updateTrade(t.id, { parts }); W = null; S.view = 'trades'; S.id = null; await refresh(true); toast(`${pct}% booked. ${l - pct}% is still open.`, 4000); return; }
    await store.updateTrade(t.id, { parts: parts.length > 1 ? parts : [], money: total, r: rOf(total, t.risk), outcome: total > 0 ? 'win' : total < 0 ? 'loss' : 'even' });
    W = null; S.view = 'done'; await refresh(true);
  });
}
// Buttons inside the add and close screens.
function act(k, v, b) {
  if (k === 'step') step(v);
  else if (k === 'dir') { W.direction = v; step('rules'); }
  else if (k === 'all') { W.ticks = W.ticks.map(() => true); step('chart'); }
  else if (k === 'paste') pasteFirst();
  else if (k === 'nochart') saveNew('');
  else if (k === 'pair') { $('#sym').value = v; }
  else if (k === 'money') closeTrade(+v);
  else if (k === 'undo') once(async () => { const t = D.trades.find(x => x.id === v); await store.updateTrade(v, { parts: t.parts.slice(0, -1) }); await refresh(); toast('Last booking removed'); });
  else {
    const l = openPart(D.trades.find(x => x.id === S.id)), amt = $('#amt').value;
    if (k === 'part') { W.part = +v; W.own = false; }
    if (k === 'own') W.own = true;
    if (k === 'whole') { W.part = 0; W.own = false; }
    if (k === 'partly') { W.part = [50, 25].find(n => n < l) || 1; W.own = l <= 25; }
    draw(); $('#amt').value = amt; (W.own ? $('#own') : k === 'part' ? app.querySelector(`[data-do=part][data-v="${v}"]`) : $('#amt')).focus({ preventScroll: true });
  }
}

const V = {
  login: () => `<img src="assets/symbol-metallic.svg" width="346" height="246" alt="" style="width:170px;height:auto;margin-left:-6px">
    <h1>Your trades. Your rules.</h1>
    <p class="soft">A free journal for every trader. It works with any strategy.</p>
    <button class="btn wide" data-act="login"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-2.8-.4-4H24v7.6h12c-.2 2-1.500 4.900-4.400 6.900l6.700 5.200C42.400 36.500 45 31 45 24.500z"/><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-6.900-5.300c-1.900 1.300-4.300 2.200-7.600 2.200-5.800 0-10.700-3.800-12.500-9.100l-7.100 5.500C8 41.100 15.400 46 24 46z"/><path fill="#FBBC05" d="M11.500 28.500c-.5-1.400-.7-2.900-.7-4.500s.3-3.100.7-4.500l-7.100-5.500C2.900 17 2 20.400 2 24s.9 7 2.400 10z"/><path fill="#EA4335" d="M24 10.400c4.100 0 6.900 1.800 8.500 3.300l6.200-6C34.900 4.100 29.900 2 24 2 15.400 2 8 6.900 4.400 14l7.100 5.500c1.800-5.300 6.700-9.100 12.500-9.100z"/></svg>Continue with Google</button>
    <ul class="steps"><li>Write your rules once</li><li>Save each trade with its chart</li><li>See your results in one dashboard</li></ul>
    <p class="soft" style="font-size:16px">Other users cannot see your trades. By continuing you confirm that you are 18 or over and agree to our <a href="../Terms.html">Terms</a> and <a href="../Privacy.html">Privacy Policy</a>.</p>`,

  trades() {
    const mine = scope();
    return `<div class="row"><h1>My trades</h1>${mine.length ? `<div class="views" role="group" aria-label="View">${Object.entries(LAYOUT).map(([k, [l, i]]) => `<button data-layout="${k}" aria-pressed="${layout === k}" aria-label="${l}" title="${l}"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">${i}</svg></button>`).join('')}</div>` : ''}</div>
      <div class="sift">${mine.length ? `<button class="sieve" data-act="filter" aria-haspopup="dialog" aria-label="Filter by pair or date${searching() ? ', on' : ''}" title="Filter" ${searching() ? 'data-on' : ''}><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M7 12h10M10 18h4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>` : ''}<div class="chips" role="group" aria-label="Show">${[['all', 'All'], ['open', 'Open'], ['wins', 'Wins'], ['losses', 'Losses'], ...(mine.some(t => /^panic/.test(t.outcome || '')) ? [['panic', 'Panic exits']] : [])].map(([k, l]) => `<button data-filter="${k}" aria-pressed="${S.filter === k}">${l}</button>`).join('')}</div></div>
      <div id="found">${found()}</div>`;
  },

  // One trade on its own page, opened from the list or the small grid.
  trade() {
    const t = D.trades.find(x => x.id === S.id); if (!t) { S.view = 'trades'; return V.trades(); }
    return `<button class="link" data-back style="justify-self:start">Back to my trades</button><h1 class="sr">Trade</h1><ul>${card(t)}</ul>`;
  },

  add() {
    if (all()) return pickOne('Add a trade', 'Which account is this trade in?');
    const rules = ruleList();
    if (!rules.length) return `<h1>Write your rules first</h1><p>You tick your rules on every trade, so add at least one before you start.</p><button class="btn" data-go="rules">Write my rules</button>`;
    if (W?.acc !== S.acc) W = draft();
    return ADD[W.step]();
  },

  // Closing asks for one amount. Win, loss and R come from it.
  close() {
    const t = D.trades.find(x => x.id === S.id); if (!t || t.outcome) { S.view = 'trades'; return V.trades(); }
    if (W?.close !== t.id) W = { close: t.id, part: 0, own: false };
    const l = openPart(t), some = t.parts.length;
    return `<form class="ask" id="fclose" novalidate><p class="soft">${esc(t.symbol)} ${side(t)}, ${date(t.opened)}</p><h1>How much did ${some ? `the last ${l}%` : 'you'} make or lose?</h1>
      ${W.part ? `<div class="field"><strong id="ql">Which part did you book?</strong><div class="chips wrap" role="group" aria-labelledby="ql">${[25, 50, 75].filter(n => n < l).map(n => `<button type="button" data-do="part" data-v="${n}" aria-pressed="${!W.own && W.part === n}">${n}%</button>`).join('')}<button type="button" data-do="own" aria-pressed="${W.own}">Other</button></div>${W.own ? `<input id="own" type="text" inputmode="numeric" autocomplete="off" maxlength="3" aria-label="Percent of the full trade you booked" placeholder="Percent, example: ${Math.max(1, Math.floor(l / 3))}">` : ''}</div>` : ''}
      <div class="amount"><span aria-hidden="true">${CUR[accOf(t.account).currency].trim()}</span><input id="amt" type="text" inputmode="decimal" autocomplete="off" maxlength="16" aria-label="Amount" placeholder="0"></div>
      <p class="err" id="ferr" role="alert"></p>
      <div class="taps two"><button type="button" class="tap" data-do="money" data-v="1">Profit</button><button type="button" class="tap dark" data-do="money" data-v="-1">Loss</button></div>
      ${W.part ? '<button type="button" class="link" data-do="whole">I closed the full trade</button>' : l > 1 ? '<button type="button" class="link" data-do="partly">I partially booked</button>' : ''}<button type="button" class="link" data-go="trades">Cancel</button></form>`;
  },

  // What people read after a trade ends. It talks about the rules first, not the money.
  done() {
    const t = D.trades.find(x => x.id === S.id); if (!t?.outcome) { S.view = 'trades'; return V.trades(); }
    const c = accOf(t.account).currency, all = t.rules.length, n = t.rules.filter(x => x.followed).length, miss = t.rules.find(x => !x.followed), g = sign(t), every = all === 1 ? 'your rule' : `all ${all} rules`;
    const [a, b] = n === all ? g < 0 ? ['That was a good trade.', `You lost, but you followed ${every}. Losses like this are part of trading.`] : [g ? 'Well done.' : 'Good discipline.', `You followed ${every}.`]
      : ['Saved.', `You followed ${n} of ${all} rule${all > 1 ? 's' : ''}. Next time, watch this one:<br><strong>${esc(miss.text)}</strong>`];
    return `<div class="ask"><div class="after"><div class="badge" aria-hidden="true">${n}/${all}</div><h1>${a}</h1><p>${b}</p><div class="card"><strong class="total ${g > 0 ? 'won' : ''}">${money(t.money ?? 0, c)}</strong><span class="soft">${g ? t.r != null ? `${R(t.r)}, your risk was ${amount(t.risk, c)}` : 'Add your risk to see this in R' : 'Break-even'}</span></div></div>
      <button class="btn wide" data-go="trades">Done</button><button class="link" data-go="edit" data-id="${t.id}">Add after chart or a note</button></div>`;
  },

  edit() {
    const t = D.trades.find(x => x.id === S.id); if (!t) { S.view = 'trades'; return V.trades(); }
    const c = CUR[accOf(t.account).currency].trim(), num = (id, l, v, min, hint) => `<div class="field"><label for="${id}">${l}</label><input id="${id}" type="number" step="any" ${min} inputmode="${min ? 'decimal' : 'text'}" value="${v ?? ''}" ${hint ? `aria-describedby="${id}h"` : ''}>${hint ? `<p class="soft" id="${id}h">${hint}</p>` : ''}</div>`;
    return `<h1>Edit trade</h1><p class="soft">${date(t.opened)}${t.outcome ? ', ' + results(t) : ''}</p><form id="fedit" style="display:grid;gap:24px" novalidate>
      <div class="field"><label for="sym">Pair</label><input id="sym" type="text" maxlength="20" autocomplete="off" autocapitalize="characters" value="${esc(t.symbol)}"></div>
      <fieldset><legend style="margin-bottom:7px">Direction</legend><div class="pick two">${[['long', 'Buy'], ['short', 'Sell']].map(([k, l]) => `<label class="opt"><input type="radio" name="dir" value="${k}" ${t.direction === k ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
      <div class="two">${num('lots', 'Lot size', t.lots, 'min="0"')}${num('risk', `Risk in ${c}`, t.risk, 'min="0"')}</div>
      ${t.outcome ? num('mm', `Result in ${c}`, t.money, '', `Profit: type 250. Loss: type -250.${t.parts.length ? ' If you change this, your partial bookings are removed.' : ''}`) : ''}
      ${chartField('bef', 'Chart before entry', t.before)}
      ${t.outcome ? chartField('aft', 'Chart after exit', t.after) : ''}
      ${area('why', 'Why did you take this trade?', t.why, 'What you saw on the chart')}
      ${t.outcome ? area('note', 'What happened, and what did you learn?', t.note, 'Price came close to target, I got scared and closed early') : ''}
      <p class="err" id="ferr" role="alert"></p>
      <button class="btn wide">Save</button><button type="button" class="link" data-go="trades">Cancel</button></form>`;
  },

  rules() {
    if (all()) return pickOne('My rules', 'Each account has its own rules. Which one do you want to see?');
    const rules = ruleList(), from = rules.length ? [] : D.accounts.filter(x => D.rules.some(r => r.account === x.id));
    return `<h1>My rules</h1><p class="soft">Write the steps you check before every entry. Four or five is enough.</p>
    <ol style="display:grid;gap:10px">${rules.map((r, i) => S.id === r.id
      ? `<li><form class="card" data-editrule="${r.id}"><div class="field"><label for="er">Rule ${i + 1}</label><input id="er" type="text" maxlength="200" value="${esc(r.text)}"></div><div class="row"><button class="btn">Save</button><button type="button" class="link" data-rmrule="${r.id}">Remove rule</button></div></form></li>`
      : `<li class="rule"><b>${i + 1}</b><span>${esc(r.text)}</span><button class="link" data-edit="${r.id}" style="padding:8px 10px" aria-label="Edit rule ${i + 1}">Edit</button></li>`).join('')}</ol>
    ${from.map(x => `<button class="btn line" data-copy="${x.id}">Copy rules from ${esc(x.name)}</button>`).join('')}<form id="frule" class="card"><div class="field"><label for="nr">Add a rule</label><input id="nr" type="text" maxlength="200" autocomplete="off" placeholder="Write one step"></div><button class="btn">Add rule</button></form>
    <p class="soft">If you change a rule later, your old trades keep the old wording.</p>`;
  },

  dash() {
    const [a, b] = span(S.range, S.from, S.to), done = scope().filter(t => t.outcome && (!a || new Date(t.closed) >= a) && (!b || new Date(t.closed) < b)).sort((x, y) => x.closed.localeCompare(y.closed));
    const c = acc()?.currency, hasM = !all() && done.some(t => t.money != null), hasR = done.some(t => t.r != null);
    const unit = hasM && (S.unit === 'money' || !hasR) ? 'money' : hasR ? 'r' : null, val = t => unit === 'money' ? t.money : t.r, fmt = n => unit === 'money' ? money(n, c) : R(n);
    const cnt = unit ? done.filter(t => val(t) != null) : [], sum = l => l.reduce((s, t) => s + (val(t) ?? 0), 0), avg = l => { if (!l.length) return 'None'; const x = sum(l) / l.length; return fmt(Math.abs(x) >= 100 ? Math.round(x) : x); };
    const w = done.filter(win), l = done.filter(t => sign(t) < 0), rate = x => { const y = x.filter(t => sign(t)); return y.length ? Math.round(y.filter(win).length / y.length * 100) + '%' : 'None'; };
    let run = 0, top = 0, drop = 0; const pts = cnt.map(t => { run += val(t); top = Math.max(top, run); drop = Math.max(drop, top - run); return { t, v: run }; });
    G = pts.length > 1 ? { pts, fmt, unit, c } : null;
    const good = done.filter(t => !skipped(t)), bad = done.filter(skipped), panic = done.filter(t => /^panic/.test(t.outcome));
    const miss = {}; done.forEach(t => t.rules.forEach(x => { if (!x.followed) miss[x.text] = (miss[x.text] || 0) + 1; }));
    const worst = Object.entries(miss).sort((x, y) => y[1] - x[1])[0], pairs = {}; done.forEach(t => (pairs[t.symbol] ||= []).push(t));
    const rank = Object.entries(pairs).map(([k, v]) => [k, v, sum(v)]).sort((x, y) => y[2] - x[2]), max = Math.max(...rank.map(x => Math.abs(x[2])), 1e-9);
    const tile = (n, v) => `<div><dt>${n}</dt><dd>${v}</dd></div>`, res = x => unit ? `<strong>${fmt(sum(x))}</strong>` : '';
    const line = (x, name, k) => `<div><div class="row"><strong>${x.length} ${name}</strong>${res(x)}</div><div class="bar ${k}" style="width:${x.length / done.length * 100}%"></div></div>`;
    const noted = done.filter(t => t.why || t.note).reverse();
    return `<h1>Dashboard</h1>
      <div class="chips wrap" role="group" aria-label="Dates">${[['week', 'Week'], ['month', 'Month'], ['all', 'All'], ['pick', 'Pick dates']].map(([k, n]) => `<button data-range="${k}" aria-pressed="${S.range === k}">${n}</button>`).join('')}</div>
      ${S.range === 'pick' ? `<div class="two"><div class="field"><label for="from">From</label><input id="from" type="date" value="${S.from}" max="${S.to}"></div><div class="field"><label for="to">To</label><input id="to" type="date" value="${S.to}" min="${S.from}"></div></div>` : ''}
      ${!done.length ? '<div class="card"><p>No finished trades in these dates.</p></div>' : `
      <section class="hero"><div class="row"><h2>${unit ? 'Total result' : 'Win rate'}</h2>${hasM && hasR ? `<div class="units" role="group" aria-label="Show results in"><button data-unit="money" aria-pressed="${unit === 'money'}">${CUR[c].trim()}</button><button data-unit="r" aria-pressed="${unit === 'r'}">R</button></div>` : ''}</div>
        <p class="huge">${unit ? fmt(run) : rate(done)}</p>
        <p>${unit === 'money' && acc().capital ? `${run < 0 ? '−' : '+'}${Math.abs(run / acc().capital * 100).toFixed(1)}% of your ${amount(acc().capital, c)} capital` : unit ? 'R is the amount you risked on each trade.' : 'Add a result to your trades to see your profit here.'}</p></section>
      <dl class="tiles">${tile('Win rate', rate(done))}${tile('Finished trades', done.length)}${unit ? tile('Average win', avg(cnt.filter(win))) + tile('Average loss', avg(cnt.filter(t => sign(t) < 0))) + tile('Biggest drop', drop ? fmt(-drop) : 'None') : ''}${tile('Wins and losses', w.length + ' and ' + l.length)}</dl>
      ${unit && cnt.length < done.length ? `<p class="soft">${done.length - cnt.length} trade${done.length - cnt.length > 1 ? 's have' : ' has'} no ${unit === 'money' ? 'money' : 'R'} result, so the totals leave ${done.length - cnt.length > 1 ? 'them' : 'it'} out.</p>` : ''}
      ${G ? `<section class="card"><h2>${all() ? 'Growth, all accounts' : 'Account growth'}</h2><div id="graph"></div><details><summary>See as a table</summary><table><thead><tr><th>Date</th><th>Trade</th><th>Result</th><th>Total</th></tr></thead><tbody>${pts.map(x => `<tr><td>${date(x.t.closed)}</td><td>${esc(x.t.symbol)}</td><td>${fmt(val(x.t))}</td><td>${fmt(x.v)}</td></tr>`).join('')}</tbody></table></details></section>` : ''}
      ${all() && D.accounts.length > 1 ? `<section class="card"><h2>Compare accounts</h2><table><thead><tr><th>Account</th><th>Trades</th><th>Win rate</th><th>Result</th></tr></thead><tbody>${D.accounts.map(x => { const y = done.filter(t => t.account === x.id); return `<tr><td>${esc(x.name)}</td><td>${y.length}</td><td>${rate(y)}</td><td>${unit && y.length ? fmt(sum(y)) : 'None'}</td></tr>`; }).join('')}</tbody></table><p class="soft">Accounts can use different currencies, so they are compared in R. Open one account to see its money.</p></section>` : ''}
      <section class="card" style="gap:22px"><h2>Your discipline</h2>${line(good, 'followed every rule', '')}${line(bad, 'skipped a rule', 'b')}
        <p>${worst ? `Rule you skip most: <strong>${esc(worst[0])}</strong> (${worst[1] === 1 ? 'once' : worst[1] + ' times'}).` : 'You followed your rules on every trade.'}</p>
        ${panic.length ? `<p>Panic exits: <strong>${panic.length}</strong>${unit ? `, with a total result of <strong>${fmt(sum(panic))}</strong>` : ''}.</p>` : ''}</section>
      <section class="card"><h2>${rank.length > 1 ? 'Best and worst pairs' : 'Your pair'}</h2><ul class="pairs">${rank.map(([k, v, s]) => `<li><div class="row"><span><strong>${esc(k)}</strong> <span class="soft">${v.length} trade${v.length > 1 ? 's' : ''}, ${rate(v)} won</span></span>${res(v)}</div>${unit && s ? `<div class="bar ${s < 0 ? 'b' : ''}" style="width:${Math.abs(s) / max * 100}%"></div>` : ''}</li>`).join('')}</ul></section>
      ${noted.length ? `<h2 style="margin-top:8px">Your notes</h2><ul style="display:grid;gap:12px">${noted.slice(0, S.notes ? 999 : 5).map(t => `<li class="card"><div class="row"><strong>${esc(t.symbol)} ${t.direction === 'long' ? 'buy' : 'sell'}, ${date(t.opened)}</strong><span class="tag">${OUT[t.outcome]}</span></div>${notes(t)}</li>`).join('')}</ul>${noted.length > 5 && !S.notes ? `<button class="btn line" data-notes>Show all ${noted.length} notes</button>` : ''}` : ''}`}`;
  },

  accounts: () => `<h1>My accounts</h1><p class="soft">Keep each broker, market or funded account separate. Every account has its own trades, rules and results.</p>
    <ul style="display:grid;gap:14px">${D.accounts.map(x => `<li class="card"><div class="row"><h2>${esc(x.name)}</h2><button class="link" data-go="account" data-id="${x.id}">Edit</button></div><p class="soft">${about(x)}</p><button class="btn ${S.acc === x.id ? 'line' : 'dark'}" data-acc="${x.id}">${S.acc === x.id ? 'Current account' : 'Open this account'}</button></li>`).join('')}</ul>
    ${D.accounts.length < store.accountLimit ? '<button class="btn wide" data-go="account">Add an account</button>' : `<div class="card"><p><strong>You are using all ${store.accountLimit} free accounts.</strong> More accounts are coming with the paid plan.</p><button class="btn line" data-go="plans">See plans</button></div>`}`,

  account() {
    const x = accOf(S.id) || { market: 'fx', type: 'own', currency: 'USD', name: '', broker: '', capital: '' }, first = !D.accounts.length, k = x.id ? D.trades.filter(t => t.account === x.id).length : 0;
    if (!x.id && D.accounts.length >= store.accountLimit) return V.accounts();
    const opts = (o, name, v) => Object.entries(o).map(([i, n]) => `<label class="opt"><input type="radio" name="${name}" value="${i}" ${v === i ? 'checked' : ''}>${n}</label>`).join('');
    return `<h1>${x.id ? 'Edit account' : first ? 'Where do you trade?' : 'Add an account'}</h1>${first ? '<p class="soft">Set up your first account. You can change this later.</p>' : ''}
      <form id="facc" style="display:grid;gap:24px" novalidate>
      <div class="field"><label for="an">Account name</label><input id="an" type="text" maxlength="40" autocomplete="off" placeholder="Funded 100K" value="${esc(x.name)}"></div>
      <fieldset><legend style="margin-bottom:7px">Market</legend><div class="pick two">${opts(MARKET, 'market', x.market)}</div></fieldset>
      <fieldset><legend style="margin-bottom:7px">Type of account</legend><div class="pick">${opts(TYPE, 'type', x.type)}</div></fieldset>
      <div class="field"><label for="ab">Broker or platform (optional)</label><input id="ab" type="text" maxlength="60" autocomplete="off" value="${esc(x.broker)}"></div>
      <div class="two cap"><div class="field"><label for="ac">Currency</label><select id="ac" ${k ? 'disabled' : ''}>${Object.keys(CUR).map(i => `<option ${x.currency === i ? 'selected' : ''} value="${i}">${CUR[i].trim() === i ? i : CUR[i] + ' ' + i}</option>`).join('')}</select></div>
      <div class="field"><label for="ak">Capital (optional)</label><input id="ak" type="number" min="0" step="0.01" inputmode="decimal" placeholder="100000" value="${x.capital || ''}"></div></div>
      ${k ? '<p class="soft" style="margin-top:-12px">The currency cannot change after you add trades.</p>' : ''}
      <p class="err" id="ferr" role="alert"></p>
      <button class="btn wide">${x.id ? 'Save' : 'Create account'}</button>${first ? '' : '<button type="button" class="link" data-go="accounts">Cancel</button>'}
      ${x.id ? `<button type="button" class="link" data-delacc="${x.id}" data-n="${k}">Delete account</button>` : ''}</form>`;
  },

  plans: () => plansCard(),

  statement() {
    const a = acc() || D.accounts[0], from = new Date(); from.setMonth(from.getMonth() - 1);
    return `<h1>Download statement</h1><p class="soft">Save your trades as a PDF. It opens on any phone or laptop, even without internet.</p>
      <form id="fstate" style="display:grid;gap:24px" novalidate>
      ${D.accounts.length > 1 ? `<div class="field"><label for="sa">Account</label><select id="sa">${D.accounts.map(x => `<option value="${x.id}" ${x.id === a.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label for="sw">Trades</label><select id="sw">${Object.entries(PART).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
      <div class="two" id="sdays" hidden><div class="field"><label for="sf">From</label><input id="sf" type="date" value="${day(from)}"></div><div class="field"><label for="st">To</label><input id="st" type="date" value="${day(new Date())}"></div></div>
      <fieldset><legend style="margin-bottom:7px">Chart photos</legend><div class="pick"><label class="opt"><input type="radio" name="ph" checked>Without photos</label><label class="opt off"><input type="radio" name="ph" disabled>With photos<span class="soon">Coming soon</span></label></div></fieldset>
      <p class="err" id="ferr" role="alert"></p>
      <button class="btn wide" id="sgo"></button><button type="button" class="link" data-go="trades">Cancel</button></form>
      <p class="soft">The file shows your name, email, results and notes. Think before you send it to someone.</p>`;
  },

  name: () => `<h1>Change name</h1><p class="soft">This is the name shown in your journal. Your Google account does not change.</p>
    <form id="fname" style="display:grid;gap:24px" novalidate><div class="field"><label for="un">Your name</label><input id="un" type="text" maxlength="30" autocomplete="nickname" value="${esc(store.user.name)}"></div>
    <p class="err" id="ferr" role="alert"></p><button class="btn wide">Save</button><button type="button" class="link" data-go="trades">Cancel</button></form>`
};

// The statement: which trades go in, and the words and numbers for the PDF.
const PART = { month: 'This month', three: 'Last 3 months', pick: 'Pick dates', n50: 'Last 50 trades', n100: 'Last 100 trades', all: 'All trades' };
const stateAcc = () => accOf($('#sa')?.value) || acc() || D.accounts[0];
function statePick() {
  const w = $('#sw').value, mine = D.trades.filter(t => t.account === stateAcc().id).sort((x, y) => x.opened.localeCompare(y.opened));
  if (w === 'all') return mine; if (w === 'n50') return mine.slice(-50); if (w === 'n100') return mine.slice(-100);
  let [a, b] = w === 'pick' ? span('pick', $('#sf').value, $('#st').value) : span('month');
  if (w === 'three') { a = new Date(); a.setHours(0, 0, 0, 0); const d = a.getDate(); a.setDate(1); a.setMonth(a.getMonth() - 3); a.setDate(Math.min(d, new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate())); }
  return mine.filter(t => (!a || new Date(t.opened) >= a) && (!b || new Date(t.opened) < b));
}
function stateCount() { const n = statePick().length; $('#sdays').hidden = $('#sw').value !== 'pick'; $('#sgo').textContent = n ? `Download ${n} trade${n > 1 ? 's' : ''}` : 'No trades to download'; $('#sgo').disabled = !n; }
const script = src => new Promise((ok, no) => { if ($(`script[src="${src}"]`)) return ok(); const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => { e.remove(); no(new Error(src)); }; document.head.append(e); });
async function statementFile() {
  const a = stateAcc(), list = statePick(), c = a.currency, w = $('#sw').value, full = s => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const done = list.filter(t => t.outcome), hasM = done.filter(t => t.money != null), hasR = done.filter(t => t.r != null), sum = (l, k) => l.reduce((s, t) => s + t[k], 0);
  const k = hasM.length ? 'money' : 'r', base = k === 'money' ? hasM : hasR, fmt = n => k === 'money' ? money(n, c) : R(n), avg = l => l.length ? fmt(sum(l, k) / l.length) : 'None';
  const split = done.filter(t => sign(t)), total = sum(hasM, 'money'), miss = n => n === 1 ? '1 finished trade has' : n + ' finished trades have';
  const start = w === 'pick' && $('#sf').value ? $('#sf').value + 'T00:00' : list[0].opened, end = w === 'pick' && $('#st').value ? $('#st').value + 'T00:00' : list.at(-1).opened;
  await Promise.all([script('jspdf-4.2.1.js'), script('statement.js?v=10')]);
  const file = await makeStatement({
    name: store.user.name, email: store.user.email, account: a.name, period: `${full(start)} to ${full(end)}`, made: full(new Date()), unit: `Result in ${CUR[c].trim()}`,
    about: [MARKET[a.market], TYPE[a.type], a.broker].filter(Boolean).join(', ') + (a.capital ? '\nCapital ' + amount(a.capital, c) : ''),
    tiles: [['Total result', hasM.length ? money(total, c) : 'Not added'], ['Total in R', hasR.length ? R(sum(hasR, 'r')) : 'Not added'], ['Win rate', split.length ? Math.round(split.filter(win).length / split.length * 100) + '%' : 'None'], ['Finished trades', done.length + (list.length > done.length ? ` (${list.length - done.length} open)` : '')],
      ['Average win', avg(base.filter(win))], ['Average loss', avg(base.filter(t => sign(t) < 0))], ['Change on capital', hasM.length && a.capital ? `${total < 0 ? '−' : '+'}${Math.abs(total / a.capital * 100).toFixed(1)}%` : 'None'], ['Followed every rule', `${list.filter(t => !skipped(t)).length} of ${list.length}`]].map(([n, v]) => [n, String(v)]),
    remarks: [hasM.length && hasM.length < done.length ? `${miss(done.length - hasM.length)} no money result and ${done.length - hasM.length === 1 ? 'is' : 'are'} not in the total.` : '', hasR.length && hasR.length < done.length ? `${miss(done.length - hasR.length)} no R result and ${done.length - hasR.length === 1 ? 'is' : 'are'} not in the total in R.` : ''].filter(Boolean),
    rows: list.map(t => ({
      date: full(t.opened), trade: `${t.symbol} ${side(t)}`, end: t.outcome ? OUT[t.outcome] : 'Still open', won: !!t.outcome && win(t), kept: `${t.rules.filter(r => r.followed).length} of ${t.rules.length}`,
      money: t.outcome && t.money != null ? money(t.money, c).replace(CUR[c], '') : '', r: t.outcome && t.r != null ? R(t.r) : '', result: t.outcome ? results(t) || OUT[t.outcome] : 'Still open',
      followed: t.rules.filter(r => r.followed).map(r => r.text), skipped: t.rules.filter(r => !r.followed).map(r => r.text), why: t.why, note: t.note,
      links: [['Before', t.before], ['After', t.after]].filter(([, u]) => /^https:\/\//.test(u || ''))
    }))
  });
  const safe = a.name.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'account';
  await store.saveFile(`FXPERTS-statement-${safe}-${day(new Date(start))}-to-${day(new Date(end))}.pdf`, file);
}

const about = x => [MARKET[x.market], TYPE[x.type], esc(x.broker), x.capital ? amount(x.capital, x.currency) : ''].filter(Boolean).join(', ');
const pickOne = (h, q) => `<h1>${h}</h1><p>${q}</p><div style="display:grid;gap:12px">${D.accounts.map(x => `<button class="accrow" data-acc="${x.id}" data-stay="1"><strong>${esc(x.name)}</strong><span>${about(x)}</span></button>`).join('')}</div>`;
const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function span(range, from, to) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (range === 'week') { d.setDate(d.getDate() - (d.getDay() + 6) % 7); return [d]; }
  if (range === 'month') { d.setDate(1); return [d]; }
  if (range === 'pick') { const e = to ? new Date(to + 'T00:00') : null; if (e) e.setDate(e.getDate() + 1); return [from ? new Date(from + 'T00:00') : null, e]; }
  return [];
}
// The growth line: running total after each finished trade.
let G = null;
function graph() {
  const e = $('#graph'); if (!e || !G) return;
  const W = e.clientWidth, H = 230, v = [0, ...G.pts.map(p => p.v)], lo = Math.min(...v), hi = Math.max(...v), raw = (hi - lo) / 3, m = 10 ** Math.floor(Math.log10(raw || 1)), step = [1, 2, 2.5, 5, 10].map(k => k * m).find(k => k >= raw) || 1;
  const a = Math.floor(lo / step) * step, b = Math.max(Math.ceil(hi / step) * step, a + step), short = n => { if (G.unit === 'r') return R(n); const x = Math.abs(n), s = n < 0 ? '−' : ''; return s + CUR[G.c] + (G.c === 'INR' && x >= 1e5 ? +(x / 1e5).toFixed(1) + 'L' : x >= 1e6 ? +(x / 1e6).toFixed(1) + 'M' : x >= 1e3 ? +(x / 1e3).toFixed(1) + 'K' : +x.toFixed(2)); };
  const ticks = []; for (let t = a; t <= b + step / 1e6; t += step) ticks.push(+t.toFixed(6));
  const L = Math.max(...ticks.map(t => short(t).length)) * 8 + 12, X = i => L + i / (v.length - 1) * (W - L - 10), Y = n => 10 + (b - n) / (b - a) * (H - 44);
  e.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Running total from ${date(G.pts[0].t.closed)} to ${date(G.pts.at(-1).t.closed)}, ending at ${G.fmt(v.at(-1))}">
    ${ticks.map(t => `<line x1="${L}" x2="${W}" y1="${Y(t)}" y2="${Y(t)}" stroke="${t === 0 ? '#7D8AA3' : '#E1E7F0'}"/><text x="${L - 10}" y="${Y(t) + 5}" text-anchor="end">${short(t)}</text>`).join('')}
    <path d="M${v.map((n, i) => X(i).toFixed(1) + ' ' + Y(n).toFixed(1)).join('L')}" fill="none" stroke="#2855E8" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <line id="gx" y1="8" y2="${H - 34}" stroke="#46536B" visibility="hidden"/><circle id="gd" r="5" cx="${X(v.length - 1)}" cy="${Y(v.at(-1))}" fill="#2855E8" stroke="#fff" stroke-width="2"/>
    <text x="${L}" y="${H - 8}">${date(G.pts[0].t.closed)}</text><text x="${W - 4}" y="${H - 8}" text-anchor="end">${date(G.pts.at(-1).t.closed)}</text></svg><div id="tip" hidden></div>`;
  const tip = $('#tip'), off = () => { tip.hidden = true; $('#gx').setAttribute('visibility', 'hidden'); $('#gd').setAttribute('cx', X(v.length - 1)); $('#gd').setAttribute('cy', Y(v.at(-1))); };
  e.onpointermove = e.onpointerdown = q => {
    const i = Math.min(v.length - 1, Math.max(1, Math.round((q.clientX - e.getBoundingClientRect().left - L) / (W - L - 10) * (v.length - 1)))), p = G.pts[i - 1], x = X(i);
    $('#gx').setAttribute('x1', x); $('#gx').setAttribute('x2', x); $('#gx').setAttribute('visibility', 'visible'); $('#gd').setAttribute('cx', x); $('#gd').setAttribute('cy', Y(p.v));
    tip.innerHTML = `<strong>${G.fmt(p.v)}</strong><br>${date(p.t.closed)}, ${esc(p.t.symbol)} ${G.fmt(G.unit === 'money' ? p.t.money : p.t.r)}`; tip.hidden = false;
    tip.style.left = Math.min(Math.max(0, x - tip.offsetWidth / 2), W - tip.offsetWidth) + 'px';
  };
  e.onpointerleave = off;
}
addEventListener('resize', graph);
function sheet(html) {
  const d = document.createElement('dialog'); d.className = 'sheet'; d.innerHTML = html;
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('button')) d.close(); });
  d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
}
// Pair and date, opened from the small filter icon. The list behind changes straight away.
const doneText = () => { const n = matches().length; return !searching() ? 'Done' : n ? `Show ${n} trade${n > 1 ? 's' : ''}` : 'No trades found'; };
function filterSheet() {
  const pairs = [...new Set(scope().map(t => t.symbol))].sort();
  sheet(`<h2>Filter trades</h2>
    <div class="field"><label for="q">Pair</label><input id="q" type="text" maxlength="20" list="pairs" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" placeholder="All pairs" value="${esc(S.q)}"><datalist id="pairs">${pairs.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
    <div class="field"><label for="when">Date</label><select id="when">${Object.entries(WHEN).map(([k, l]) => `<option value="${k}" ${S.when === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="two" id="days" ${S.when === 'pick' ? '' : 'hidden'}><div class="field"><label for="tfrom">From</label><input id="tfrom" type="date" value="${S.tfrom}" max="${S.tto}"></div><div class="field"><label for="tto">To</label><input id="tto" type="date" value="${S.tto}" min="${S.tfrom}"></div></div>
    <button class="btn wide" id="done">${doneText()}</button><button class="link" data-clear>Clear filter</button>`);
  const d = $('dialog.sheet'); d.setAttribute('aria-label', 'Filter trades');
  d.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'q') { e.preventDefault(); d.close(); } });
  d.addEventListener('close', () => { if (S.view === 'trades') { draw(); $('[data-act=filter]')?.focus({ preventScroll: true }); } });
}
const sifted = () => { S.n = 50; $('#found').innerHTML = found(); watchPics(); $('#done').textContent = doneText(); };
const accSheet = () => sheet(`<h2>Choose an account</h2>${D.accounts.map(x => `<button class="accrow" data-acc="${x.id}" ${S.acc === x.id ? 'aria-current="true"' : ''}><strong>${esc(x.name)}</strong><span>${about(x)}</span></button>`).join('')}
  ${D.accounts.length > 1 ? `<button class="accrow" data-acc="all" ${all() ? 'aria-current="true"' : ''}><strong>All accounts</strong><span>See every trade together</span></button>` : ''}<button class="btn line" data-go="${D.accounts.length < store.accountLimit ? 'account' : 'accounts'}">${D.accounts.length < store.accountLimit ? 'Add an account' : 'Manage accounts'}</button>`);
const meSheet = () => sheet(`<div><h2>${esc(store.user.name)}</h2><p class="soft">${esc(store.user.email)}</p></div><button class="accrow" data-go="name"><strong>Change name</strong></button><button class="accrow" data-go="accounts"><strong>My accounts</strong></button>${D.accounts.length ? '<button class="accrow" data-go="statement"><strong>Download statement</strong></button>' : ''}<button class="accrow" data-go="plans"><strong>Plans</strong></button><button class="accrow" data-act="logout"><strong>Log out</strong></button>`);

// The bottom menu stays on the page between screens, so the blue pill can slide.
const TABS = [['trades', 'Trades', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'], ['add', 'Add', 'M12 5v14M5 12h14'], ['dash', 'Dashboard', 'M5 20v-8M12 20V4M19 20v-6'], ['rules', 'Rules', 'M4 6l1.5 1.5L8 5M4 13l1.5 1.5L8 12M12 6.5h8M12 13.5h8M4 19.5h16']];
function tabs(v) {
  const e = $('#tabs'); if (!v) { e.innerHTML = ''; return; }
  if (!e.firstChild) e.innerHTML = '<i aria-hidden="true"></i>' + TABS.map(([k, l, d]) => `<button data-go="${k}"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>${l}</button>`).join('');
  const at = TABS.findIndex(([k]) => k === (['trade', 'close', 'done', 'edit'].includes(v) ? 'trades' : v));
  e.classList.toggle('none', at < 0); if (at >= 0) e.style.setProperty('--at', at);
  e.querySelectorAll('button').forEach((b, i) => i === at ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}

function draw(focus) {
  const inn = !!store.user;
  if (inn) {
    if (!accOf(S.acc) && !(all() && D.accounts.length > 1)) S.acc = D.accounts[0]?.id || null;
    if (!D.accounts.length && S.view !== 'name') S.view = 'account';
    try { localStorage.setItem('fx-account', S.acc || ''); } catch { }
  }
  const v = inn ? S.view : 'login', bar = inn && D.accounts.length && !['accounts', 'account', 'plans', 'close', 'done', 'edit', 'trade', 'name', 'statement'].includes(v), first = !inn ? '' : store.user.chosen ? store.user.name : store.user.name.trim().split(/\s+/)[0];
  document.body.className = inn ? '' : 'login';
  $('#top').innerHTML = inn ? '<div><img src="assets/logo-dark.svg" width="360" height="130" alt="FXPERTS Learning"><button class="me" data-act="me" aria-haspopup="dialog"><i aria-hidden="true">' + esc([...first][0].toUpperCase()) + '</i><span>' + esc(first) + '</span></button></div>' : '';
  $('#where').innerHTML = bar ? `<button data-act="where" aria-haspopup="dialog"><span><b>${all() ? 'All accounts' : esc(acc().name)}</b><small>${all() ? 'Every trade together' : [MARKET[acc().market], acc().capital ? amount(acc().capital, acc().currency) : ''].filter(Boolean).join(', ')}</small></span><em>Switch</em></button>` : '';
  tabs(inn && D.accounts.length ? v : '');
  app.innerHTML = V[v]();
  watchPics();
  if (v === 'statement') stateCount();
  if (v === 'dash') graph();
  if (focus) { scrollTo(0, 0); app.focus({ preventScroll: true }); }
}
const refresh = async f => { D = await store.load(); draw(f); };
let tt; const toast = (m, ms) => { $('#toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('#toast').textContent = '', ms || 2600); };
const go = (view, id = null) => { W = null; S = { ...S, view, id }; draw(true); };
// Reads lot size and risk. Both can stay empty.
function sizeIn(err) {
  const [a, b] = [$('#lots'), $('#risk')], ok = i => i.checkValidity() && (i.value === '' || (+i.value > 0 && +i.value <= 1e9));
  if (!ok(a)) return err('Type the lot size as a number, for example 0.10.'); if (!ok(b)) return err('Type the risk as a number, for example 100.');
  return { lots: +a.value || null, risk: +b.value || null };
}
const okUrl = u => !u || typeof u === 'object' || isPhoto(u) || /^https:\/\/\S+\.\S+/.test(u);
async function run(f) { try { await f(); } catch (e) { console.error(e); toast(e.friendly || 'Not saved. Check your internet and try again.', e.friendly ? 7000 : 0); } }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.zoom) zoom(b);
  else if (d.do) act(d.do, d.v, b);
  else if (d.paste) pasteLink(d.paste);
  else if (d.unphoto) { C[d.unphoto] = {}; redraw(d.unphoto); $('#' + d.unphoto).focus(); }
  else if (d.layout) { layout = d.layout; try { localStorage.setItem('fx-layout', layout); } catch { } draw(); $(`[data-layout=${layout}]`).focus({ preventScroll: true }); }
  else if (d.show) { const x = b.closest('.bigshot'); x.querySelectorAll('[data-side]').forEach(i => i.hidden = i.dataset.side !== d.show); x.querySelectorAll('[data-show]').forEach(i => i.setAttribute('aria-pressed', i === b)); }
  else if ('back' in d) { S.view = 'trades'; S.id = null; draw(); if (back) { scrollTo(0, back.y); $(`[data-go=trade][data-id="${back.id}"]`)?.focus({ preventScroll: true }); } }
  else if (d.go) { if (d.go === 'trade') back = { y: scrollY, id: d.id }; go(d.go, d.id); }
  else if (d.filter) { S.filter = d.filter; S.n = 50; draw(); $(`[data-filter=${d.filter}]`).focus(); }
  else if (d.more) showMore(+d.more);
  else if ('clear' in d) { S.q = ''; S.when = 'any'; S.n = 50; draw(); $('[data-act=filter]').focus({ preventScroll: true }); }
  else if (d.acc) { if (d.acc !== S.acc) { S.q = ''; S.when = 'any'; S.n = 50; } S.acc = d.acc; S.id = null; if (S.view === 'accounts') S.view = 'trades'; draw(true); }
  else if (d.range) { if (d.range === 'pick' && !S.from) { const [x] = span(S.range), y = x || new Date(D.trades.at(-1)?.opened || Date.now()); S.from = day(y); S.to = day(new Date()); } S.range = d.range; draw(); $(`[data-range=${d.range}]`).focus(); }
  else if (d.unit) { S.unit = d.unit; draw(); $(`[data-unit=${d.unit}]`).focus(); }
  else if ('notes' in d) { S.notes = 1; draw(); }
  else if (d.copy) run(async () => { for (const x of D.rules.filter(x => x.account === d.copy)) await store.addRule(x.text, S.acc); await refresh(); toast('Rules copied'); });
  else if (d.delacc) {
    if (!d.sure) { d.sure = 1; b.textContent = +d.n ? `Tap again to delete this account and its ${d.n} trade${+d.n > 1 ? 's' : ''} for good` : 'Tap again to delete for good'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete account'; } }, 5000); }
    else run(async () => { const ph = D.trades.filter(t => t.account === d.delacc).flatMap(t => [t.before, t.after]).filter(isPhoto); await store.deleteAccount(d.delacc); if (ph.length) await store.dropPhotos(ph).catch(() => {}); S.view = 'accounts'; S.id = null; await refresh(true); toast('Account deleted'); });
  }
  else if (d.act === 'filter') filterSheet();
  else if (d.act === 'me') meSheet();
  else if (d.act === 'where') accSheet();
  else if (d.edit) { S.id = d.edit; draw(); $('#er').focus(); }
  else if (d.rmrule) run(async () => { await store.removeRule(d.rmrule); S.id = null; await refresh(); toast('Rule removed'); });
  else if (d.del) {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete for good'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 4000); }
    else run(async () => { const t = D.trades.find(x => x.id === d.del), ph = [t?.before, t?.after].filter(isPhoto); await store.deleteTrade(d.del); if (S.view === 'trade') { S.view = 'trades'; S.id = null; } if (ph.length) await store.dropPhotos(ph).catch(() => {}); await refresh(); toast('Trade deleted'); });
  }
  else if (d.act === 'login') run(async () => { await store.signIn(); if (store.user) await refresh(true); });
  else if (d.act === 'logout') run(async () => { await store.signOut(); S = { ...FRESH }; D = { accounts: [], rules: [], trades: [] }; draw(true); });
});
document.addEventListener('change', e => {
  const c = e.target;
  if (['sa', 'sw', 'sf', 'st'].includes(c.id)) return stateCount();
  if (c.id === 'when') { S.when = c.value; if (S.when === 'pick' && !S.tfrom) { S.tfrom = day(new Date(scope().at(-1).opened)); S.tto = day(new Date()); } $('#days').hidden = S.when !== 'pick'; $('#tfrom').value = $('#tto').min = S.tfrom; $('#tto').value = $('#tfrom').max = S.tto; sifted(); return; }
  if (c.id === 'tfrom' || c.id === 'tto') { S[c.id] = c.value; $('#tfrom').max = S.tto; $('#tto').min = S.tfrom; sifted(); return; }
  if (e.target.id === 'from' || e.target.id === 'to') { S[e.target.id] = e.target.value; const i = e.target.id; draw(); $('#' + i).focus(); return; } if (e.target.dataset.photo) pickPhoto(e.target.dataset.photo, e.target.files[0]); if (c.dataset.first && c.files[0]) { const f = c.files[0]; W.link = ''; step('link'); pickPhoto('bef', f); } if (c.name === 'rule') W.ticks[+c.value] = c.checked; });
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; sifted(); } if (e.target.id === 'bef' || e.target.id === 'aft') peek(e.target); });
document.addEventListener('paste', e => { const f = e.clipboardData?.files[0]; if ((e.target.id === 'bef' || e.target.id === 'aft') && f?.type.startsWith('image/')) { e.preventDefault(); pickPhoto(e.target.id, f); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, btn = f.querySelector('button.btn:not([type=button])'), err = m => { $('#ferr').textContent = m; };
  if (btn.disabled) return;
  const save = fn => { btn.disabled = true; run(fn).finally(() => btn.disabled = false); };
  if (f.id === 'frule') { const t = $('#nr').value.trim(); if (t) save(async () => { await store.addRule(t, S.acc); await refresh(); $('#nr').focus(); toast('Rule added'); }); }
  else if (f.dataset.editrule) { const t = $('#er').value.trim(); if (t) save(async () => { await store.editRule(f.dataset.editrule, t); S.id = null; await refresh(); toast('Rule saved'); }); }
  else if (f.id === 'fstate') {
    btn.disabled = true; btn.textContent = 'Making your PDF...'; err('');
    statementFile().then(() => toast('Statement ready')).catch(e => { console.error(e); if ($('#ferr')) err(e.friendly || 'The PDF could not be made. Check your internet and try again.'); }).finally(() => { if (btn.isConnected) stateCount(); });
  }
  else if (f.id === 'fname') {
    const name = $('#un').value.trim().replace(/\s+/g, ' '); if (!name) return err('Type a name.');
    save(async () => { await store.setName(name); go('trades'); toast('Name saved'); });
  }
  else if (f.id === 'facc') {
    const name = $('#an').value.trim(), cap = $('#ak').value; if (!name) return err('Give this account a name.');
    if (!$('#ak').checkValidity()) return err('Type the capital as a number, for example 100000.');
    const isNew = !S.id, one = !D.accounts.length;
    save(async () => { const i = await store.saveAccount({ ...(S.id ? { id: S.id } : {}), name, market: f.market.value, type: f.type.value, broker: $('#ab').value.trim(), currency: $('#ac').value, capital: cap === '' ? null : +cap }); if (isNew) S.acc = i; S.id = null; S.view = isNew ? 'rules' : 'accounts'; await refresh(true); toast(isNew ? one ? 'Account created. Now write your rules.' : 'Account created' : 'Account saved'); });
  }
  else if (f.id === 'fclose') err('Tap Profit or Loss.');
  else if (f.id === 'flink') {
    const u = chartVal('bef'); if (!u) return err('Paste your chart link, or save without a chart.');
    if (!okUrl(u)) return err('That chart link does not look right. It should start with https://');
    saveNew(u);
  }
  else if (f.id === 'fsize') {
    const symbol = $('#sym').value.trim().toUpperCase(), v = sizeIn(err); if (!v) return;
    if (!symbol) return err('Type the pair, for example XAUUSD.');
    if (W.first && !v.lots && !v.risk) return err('Type your lot size and risk, or tap Skip for now.');
    Object.assign(W, v, { symbol, first: false }); step('side');
  }
  else if (f.id === 'fedit') {
    const old = D.trades.find(t => t.id === S.id), symbol = $('#sym').value.trim().toUpperCase(), size = sizeIn(err); if (!size) return;
    if (!symbol) return err('Type the pair, for example XAUUSD.');
    const v = { symbol, direction: f.dir.value, ...size, why: $('#why').value.trim(), before: chartVal('bef') };
    if (old.outcome) {
      if (!$('#mm').checkValidity()) return err('Type the result as a number, for example 250 or -250.');
      const m = $('#mm').value === '' ? null : round(+$('#mm').value), same = m === old.money;
      v.after = chartVal('aft'); v.note = $('#note').value.trim(); v.money = m;
      v.outcome = m == null || outSign(old.outcome) === Math.sign(m) ? old.outcome : m > 0 ? 'win' : m < 0 ? 'loss' : 'even';
      // An R typed by hand on an older trade stays, unless it no longer fits the money.
      v.r = m != null && v.risk ? rOf(m, v.risk) : old.risk || (m != null && old.r != null && Math.sign(m) !== Math.sign(old.r)) ? null : old.r;
      if (!same) v.parts = [];
    }
    for (const [k, l] of [['before', 'before'], ['after', 'after']]) if (k in v) { if (!v[k] && old[k] === 'sample') v[k] = 'sample'; if (v[k] !== old[k] && !okUrl(v[k])) return err(`The ${l} link does not look right. It should start with https://`); }
    save(async () => { await withPhotos(v, x => store.updateTrade(old.id, x)); const gone = [old.before, old.after].filter(u => isPhoto(u) && u !== v.before && u !== (v.after ?? old.after)); if (gone.length) await store.dropPhotos(gone).catch(() => {}); S.view = 'trades'; await refresh(true); toast('Trade saved'); });
  }
});
(async () => { try { S.acc = localStorage.getItem('fx-account'); } catch { }
  try { await store.init?.(); if (store.user) D = await store.load(); draw(); } catch (e) { console.error(e); app.innerHTML = '<h1>The journal did not load</h1><p>Check your internet, then try again.</p><button class="btn" onclick="location.reload()">Try again</button>'; } })();
}
