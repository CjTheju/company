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
// A booking keeps the lots that were closed. The first ones, from December 2026, kept a percent of the trade instead.
const lot = n => +n.toFixed(8), partLots = (t, p) => p.lots ?? (p.pct ? t.lots * p.pct / 100 : NaN);
// The lots that are still open, or 0 when that is not known, like in a trade without a lot size.
// Equity is the starting capital plus every result, and what is already booked on open trades. It is empty when the account has no capital.
const equity = a => a?.capital ? round(D.trades.reduce((n, t) => t.account === a.id ? n + (t.outcome ? t.money ?? 0 : t.parts.reduce((x, p) => x + p.money, 0)) : n, a.capital)) : null;
const equityText = a => { const n = equity(a); return n == null ? '' : `equity ${n < 0 ? '−' : ''}${amount(n, a.currency)}`; };
const openLots = t => { const n = t.lots ? lot(t.parts.reduce((n, p) => n - partLots(t, p), t.lots)) : 0; return n > 0 ? n : 0; };
// In the Indian market people trade a quantity. An index moves in steps of its lot, and these sizes are from December 2026.
const STEP = { NIFTY: 65, BANKNIFTY: 30, FINNIFTY: 60, MIDCPNIFTY: 120, SENSEX: 20 };
const isQty = id => accOf(id)?.market === 'in', unit = id => isQty(id) ? 'qty' : 'lot';
const stepOf = s => STEP[s.toUpperCase().match(/^(NIFTY|BANKNIFTY|FINNIFTY|MIDCPNIFTY|SENSEX)(?![A-Z])/)?.[1]] || 1;
const lastLots = t => t.parts.length ? openLots(t) ? `the last ${openLots(t)} ${unit(t.account)}` : 'the rest' : '';
const sizeOf = t => [t.lots && `${t.lots} ${unit(t.account || S.acc)}`, t.risk && `${amount(t.risk, accOf(t.account || S.acc).currency)} risk`].filter(Boolean).join(', ');
const tint = n => n > 0 ? 'won' : '';
const partList = t => t.parts.length ? `<ul class="parts">${t.parts.map(p => `<li><span>${p.lots ? `${p.lots} ${unit(t.account)}` : p.pct ? `${p.pct}%` : 'Part'} booked</span><strong class="${tint(p.money)}">${money(p.money, accOf(t.account).currency)}</strong></li>`).join('')}</ul>` : '';
// Pips come from the profit and the lot size: 1 pip on 1 lot is 10 of the pair's second currency, or 1,000 for yen. In gold, $1 is 10 pips.
// When that currency is not the account's own, these December 2026 rates (in dollars) are used, so the pips say "about".
const USD = { USD: 1, EUR: 1.07, GBP: 1.28, JPY: 1 / 162, CHF: 1 / .861, CAD: 1 / 1.431, AUD: .651, NZD: .54, AED: 1 / 3.6725 };
function countPips(t) {
  const a = accOf(t.account); if (t.money == null || !t.lots) return null;
  if (isQty(t.account)) return { n: Math.abs(t.money) / t.lots };
  const s = t.symbol.toUpperCase().replace(/[^A-Z]/g, ''), gold = /^(XAU|GOLD)/.test(s), q = gold ? s.match(/^XAU([A-Z]{3})/)?.[1] || 'USD' : s.slice(3, 6);
  if (!USD[q] || !USD[a.currency] || !gold && (!USD[s.slice(0, 3)] || s.slice(0, 3) === q)) return null;
  return { n: Math.abs(t.money) / (t.lots * (q === 'JPY' && !gold ? 1000 : 10) * USD[q] / USD[a.currency]), about: q !== a.currency };
}
const tidyPips = x => x && +(x.about && x.n >= 20 ? Math.round(x.n / 5) * 5 : x.n >= 100 ? Math.round(x.n) : x.n.toFixed(1));
// Pips typed on the Edit page win over the counted ones.
function pipText(t) {
  const x = t.pips != null ? { n: t.pips } : countPips(t); if (!t.outcome || !x) return '';
  const n = t.pips ?? tidyPips(x), g = sign(t); return `${x.about ? 'about ' : ''}${n && g > 0 ? '+' : n && g < 0 ? '−' : ''}${n.toLocaleString('en-US')} ${isQty(t.account) ? 'point' : 'pip'}${n === 1 ? '' : 's'}`;
}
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
const score = t => !t.outcome ? `<strong class="open">${t.parts.length && openLots(t) ? `${openLots(t)} ${unit(t.account)} open` : 'Open'}</strong>`
  : `<strong class="${tint(sign(t))}">${t.money != null ? money(t.money, accOf(t.account).currency) : t.r != null ? R(t.r) : sign(t) > 0 ? 'Win' : sign(t) < 0 ? 'Loss' : 'Even'}</strong>`;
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
    ? `<p class="end3"><b>${OUT[t.outcome]}</b>${results(t) ? ` <strong class="${tint(sign(t))}">${results(t)}</strong>` : ''}${pipText(t) ? ` <span class="soft">${pipText(t)}</span>` : ''}</p>`
    : `<button class="btn" data-do="close" data-v="${t.id}" aria-haspopup="dialog">Close ${t.parts.length ? lastLots(t) : 'this trade'}</button>`}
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
  const f = { all: () => 1, wins: t => t.outcome && win(t), losses: t => t.outcome && sign(t) < 0, panic: t => /^panic/.test(t.outcome || '') };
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
  const list = matches().filter(t => t.outcome), ul = $('.trades'), from = S.n; S.n += k;
  ul.insertAdjacentHTML('beforeend', list.slice(from, S.n).map(item).join('')); $('#more').innerHTML = more(list.length); watchPics();
  ul.children[from]?.querySelector('button')?.focus({ preventScroll: true });
}
// How long ago the trade was added. It is only shown on the card. Nothing is counted from it, because many people write the journal later.
const ago = s => { const m = Math.max(0, Math.floor((Date.now() - new Date(s)) / 6e4)), [n, u] = m < 60 ? [m, 'minute'] : m < 1440 ? [Math.floor(m / 60), 'hour'] : [Math.floor(m / 1440), 'day']; return n ? `Open for ${n} ${u}${n > 1 ? 's' : ''}` : 'Open now'; };
const openCard = t => `<li class="ocard"><p><i aria-hidden="true"></i>${ago(t.opened)}${all() ? `, ${esc(accOf(t.account).name)}` : ''}</p><button class="oname" data-go="trade" data-id="${t.id}" aria-label="${esc(t.symbol)} ${side(t)}, see the trade">${esc(t.symbol)} ${side(t) === 'buy' ? 'Buy' : 'Sell'}${svg('M9 5l7 7-7 7', 18, 3)}</button>
  <span>${t.parts.length ? `${openLots(t) ? `${openLots(t)} ${unit(t.account)} open` : 'Partly open'}, ${(n => `<strong class="${tint(n)}">${money(n, accOf(t.account).currency)}</strong>`)(round(t.parts.reduce((n, p) => n + p.money, 0)))} booked` : sizeOf(t) || date(t.opened)}</span><button class="oclose" data-do="close" data-v="${t.id}" aria-haspopup="dialog">Close trade</button></li>`;
function found() {
  const mine = scope(), hits = matches(), list = hits.filter(t => t.outcome), live = S.filter === 'all' ? hits.filter(t => !t.outcome) : [], n = list.length + live.length;
  const count = searching() ? `<div class="row now"><p class="soft"><strong>${esc(chosen())}</strong> ${n} of ${mine.length} trade${mine.length === 1 ? '' : 's'}</p><button class="link" data-clear>Clear</button></div>` : '';
  return count + (live.length ? `<ul class="ocards ${live.length > 1 ? 'many' : ''}" aria-label="Open trades">${live.map(openCard).join('')}</ul>${list.length ? '<h2 class="fin">Finished</h2>' : ''}` : '')
    + (list.length ? `<ul class="trades ${layout}">${list.slice(0, S.n).map(item).join('')}</ul><div id="more">${more(list.length)}</div>`
    : live.length ? '' : `<div class="card"><p>${!mine.length ? 'Save your first trade. It takes less than a minute.' : searching() ? 'No trades match. Try another pair or date.' : 'No trades here yet.'}</p>${mine.length ? '' : '<button class="btn" data-go="add">Add a trade</button>'}</div>`);
}
// A photo that cannot load turns into a short message.
function watchPics() {
  app.querySelectorAll('[data-pic]').forEach(i => i.onerror = () => { const b = i.parentNode; b.outerHTML = isPhoto(b.dataset.zoom) ? '<span>Photo did not load</span>' : openLink(b.dataset.zoom); });
  app.querySelectorAll('[data-thumb]').forEach(i => i.onerror = () => i.outerHTML = '<span>No photo</span>');
}

// Adding a trade: three screens. Pair, lot size and risk start from the last trade of that pair.
const COMMON = { fx: ['XAUUSD', 'EURUSD', 'GBPUSD'], in: ['NIFTY', 'BANKNIFTY', 'FINNIFTY'], crypto: ['BTCUSD', 'ETHUSD', 'SOLUSD'], other: [] };
const pairKey = () => 'fx-pairs-' + S.acc;
const ownPairs = () => { try { const x = JSON.parse(localStorage.getItem(pairKey())); return Array.isArray(x) ? x.filter(p => typeof p === 'string') : []; } catch { return []; } };
function pairNames() {
  const list = [...new Set([...scope().map(t => t.symbol), ...ownPairs()])].slice(0, 15);
  return list.length > 2 ? list : [...new Set([...list, ...COMMON[acc().market] || []])];
}
const lastOf = p => scope().find(t => t.symbol === p && (t.lots || t.risk));
function draft() {
  const names = pairNames(), sized = lastOf(names[0]) || scope().find(t => t.lots || t.risk), last = isQty(S.acc) ? lastOf(names[0])?.lots || stepOf(names[0] || '') : sized?.lots || .1;
  return { acc: S.acc, step: 'side', names, symbol: names[0] || '', lots: last, risk: sized?.risk || null, seen: {}, direction: '', ticks: ruleList().map(() => false), link: '', shot: null };
}
const svg = (d, n = 24, w = 2.4) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const I = { pen: 'M4 20l1-5L16 4l4 4L9 19z', plus: 'M12 5v14M5 12h14', tick: 'M5 12.5l4.5 4.500L19 7.500', back: 'M15 5l-7 7 7 7', link: 'M10 14a4.500 4.500 0 006.400 0l3-3A4.500 4.500 0 0013 4.600l-1 1M14 10a4.500 4.500 0 00-6.400 0l-3 3A4.500 4.500 0 0011 19.400l1-1' };
const flow = (n, title, body, back) => `<div class="flow"><div class="dots" role="img" aria-label="Step ${n} of 3">${[1, 2, 3].map(i => `<i ${i <= n ? 'class="on"' : ''}></i>`).join('')}</div>
  <div class="ftop">${back ? `<button class="back" data-do="step" data-v="${back}" aria-label="Back">${svg(I.back)}</button>` : ''}<h1>${title}</h1>${n === 1 && D.accounts.length > 1 ? `<button class="which" data-act="where" aria-haspopup="dialog" aria-label="Account: ${esc(acc().name)}. Change">${esc(acc().name)}</button>` : ''}</div>${body}</div>`;
const pct = v => { const x = v / acc().capital * 100; return x && x < .01 ? 'under 0.01%' : +x.toFixed(2) + '%'; };
const riskText = () => W.risk ? `<span>Risk</span><b>${amount(W.risk, acc().currency)}</b>${acc().capital ? `<em>${pct(W.risk)}</em>` : ''}` : `<b>Set your risk</b>${svg(I.pen, 17)}`;
const tidy = v => String(+(+v).toFixed(8));
// A rule can be up to 200 letters. Its tile asks for enough height, and a very long one gets the full width.
const need = t => { const wide = t.length > 90; return { wide, h: Math.max(48, Math.ceil(t.length / (wide ? 32 : 13)) * 17 + 16) }; };
const ADD = {
  side: () => flow(1, 'Buy or sell?', `<div class="pr"><div class="prs" role="group" aria-label="Pair"></div><button class="plus" data-do="newpair" aria-label="Add a pair">${svg(I.plus, 22, 3)}</button></div>
    <div class="lotbox"></div><p class="err" id="lerr" role="alert"></p>
    <div class="stepr"><button class="by" data-do="risk" data-v="-1" aria-label="Less risk">−</button><button class="riskb" data-do="risktype" aria-haspopup="dialog">${riskText()}</button><button class="by" data-do="risk" data-v="1" aria-label="More risk">+</button></div>
    <div class="bs"><button data-do="dir" data-v="long">Buy</button><button class="dark" data-do="dir" data-v="short">Sell</button></div>`),
  rules: () => { const l = ruleList();
    return flow(2, 'Light up your rules', `<div class="rtiles" role="group" aria-label="Rules you followed">${l.map((x, i) => { const n = need(x.text); return `<button class="rtile ${n.wide ? 'wide' : ''} ${n.h > 100 ? 'long' : ''}" style="min-height:${n.h}px" data-do="light" data-v="${i}" aria-pressed="${W.ticks[i]}"><span class="rin"><span class="no">${i + 1}</span><span class="tk">${svg(I.tick, 16, 3.6)}</span><span class="tx">${esc(x.text)}</span></span></button>`; }).join('')}</div><button class="go" data-do="ruled"></button>`, 'side'); },
  chart: () => flow(3, 'Add your chart', `<p class="sum"><b>${esc(W.symbol)} ${W.direction === 'long' ? 'Buy' : 'Sell'}</b> ${sizeOf(W)}</p><div class="cf"></div><p class="how" id="how"></p><div class="end2"><button data-do="open">Still open</button><button class="dark" data-do="closed" aria-haspopup="dialog">Already closed</button></div>`, 'rules')
};
let busy = false;
const once = fn => { if (busy) return; busy = true; run(fn).finally(() => busy = false); };
// Phones can give a comma for the decimal point, so 12,5 is read as 12.5 and 1,000 as 1000.
function typed(i) {
  let x = i.value.replace(/[^\d.,−+-]/g, m => /\s|[₹$€£%]|AED/.test(m) ? '' : 'x').replace(/^[−+-]/, '');
  if (/^\d+,\d{1,2}$/.test(x)) x = x.replace(',', '.');
  x = x.replace(/,/g, ''); return /^(\d+\.?\d*|\.\d+)$/.test(x) ? +x : NaN;
}
// In a lot size, 0,125 is a decimal and not a thousand.
const lotsIn = i => /^0?,\d+$/.test(i.value.trim()) ? +i.value.trim().replace(',', '.') : typed(i);
const step = k => { W.step = k; draw(true); };
const wire = () => ({ side: wireSide, rules: ruleSay, chart: wireChart })[W?.step]?.();

// Screen 1. The lot size wheels cover 0.01 to 999.99. Any other size, like 0.005, shows as one number.
function lotWheel(box) {
  const err = $('#lerr'), H = 48, qty = isQty(W.acc), on = () => Math.round(W.lots * 100), fits = v => v >= .01 && v < 1000 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
  // One wheel for a quantity. It rolls one lot at a time for an index and one by one for a stock.
  const putQty = () => {
    const k = stepOf(W.symbol), n = k > 1 ? 200 : 999, at = W.lots / k - 1; box.k ??= 0;
    if (!Number.isInteger(at) || at < 0 || at >= n) { box.k = 0; box.innerHTML = `<div class="wheels flat"><strong>${tidy(W.lots)}</strong><button class="pen" aria-label="Type the quantity">qty${svg(I.pen, 17)}</button></div>`; box.querySelector('.pen').onclick = box.querySelector('strong').onclick = type; return; }
    if (box.k !== k) {
      box.k = k;
      box.innerHTML = `<div class="wheels one">${k > 1 ? '<span class="nl"></span>' : ''}<div class="wheel" tabindex="0" role="slider" aria-label="Quantity" aria-valuemin="${k}" aria-valuemax="${n * k}">${Array.from({ length: n }, (_, i) => `<div>${(i + 1) * k}</div>`).join('')}</div><button class="pen" aria-label="Type the quantity">qty${svg(I.pen, 17)}</button></div>`;
      const w = box.querySelector('.wheel'); w.addEventListener('scroll', () => { if (w.isConnected) { W.lots = (Math.min(n - 1, Math.round(w.scrollTop / H)) + 1) * k; count(w, k); } }); roll(w); box.querySelector('.pen').onclick = type;
    }
    const w = box.querySelector('.wheel'); w.scrollTop = at * H; count(w, k);
  };
  const count = (w, k) => { const x = box.querySelector('.nl'), l = W.lots / k; w.setAttribute('aria-valuenow', W.lots); if (x) x.textContent = `${l} lot${l > 1 ? 's' : ''}`; };
  const roll = w => {
    w.addEventListener('click', e => { const d = e.clientY - w.getBoundingClientRect().top; if (d < H) w.scrollBy({ top: -H, behavior: 'smooth' }); else if (d > 2 * H) w.scrollBy({ top: H, behavior: 'smooth' }); else type(); });
    w.addEventListener('keydown', e => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (e.key === 'Enter') { e.preventDefault(); type(); } if (d) { e.preventDefault(); w.scrollTop = Math.round(w.scrollTop / H + d) * H; } });
  };
  const put = () => {
    err.textContent = ''; if (qty) return putQty();
    if (!fits(W.lots)) { box.innerHTML = `<div class="wheels flat"><strong>${tidy(W.lots)}</strong><button class="pen" aria-label="Type the lot size">lot${svg(I.pen, 17)}</button></div>`; box.querySelector('.pen').onclick = box.querySelector('strong').onclick = type; return; }
    if (!box.querySelector('.wheel')) {
      const col = (n, p) => Array.from({ length: n }, (_, i) => `<div>${String(i).padStart(p, 0)}</div>`).join('');
      box.innerHTML = `<div class="wheels"><div class="wheel a" tabindex="0" role="slider" aria-label="Full lots" aria-valuemin="0" aria-valuemax="999">${col(1000, 1)}</div><b>.</b><div class="wheel b" tabindex="0" role="slider" aria-label="Fraction of a lot" aria-valuemin="0" aria-valuemax="99">${col(100, 2)}</div><button class="pen" aria-label="Type the lot size">lot${svg(I.pen, 17)}</button></div>`;
      const [a, b] = box.querySelectorAll('.wheel'); let wait;
      // A wheel that has left the page reports 0, so it is not read any more.
      const read = () => { if (!a.isConnected || !b.isConnected) return; const x = Math.round(a.scrollTop / H), y = Math.round(b.scrollTop / H); W.lots = Math.max(1, x * 100 + y) / 100; a.setAttribute('aria-valuenow', x); b.setAttribute('aria-valuenow', y); };
      for (const w of [a, b]) {
        w.addEventListener('scroll', () => { if (!w.isConnected) return; read(); clearTimeout(wait); wait = setTimeout(() => { if (a.isConnected && a.scrollTop < 2 && b.scrollTop < 2) b.scrollTop = H; }, 200); });
        roll(w);
      }
      box.querySelector('.pen').onclick = box.querySelector('b').onclick = type;
    }
    const v = on(), [a, b] = box.querySelectorAll('.wheel'); a.scrollTop = Math.floor(v / 100) * H; b.scrollTop = v % 100 * H; a.setAttribute('aria-valuenow', Math.floor(v / 100)); b.setAttribute('aria-valuenow', v % 100);
  };
  // Tapping the blue bar opens a box in the same place. OK, Enter or tapping away saves it.
  let form = null;
  function type() {
    if (form) return; form = document.createElement('form'); form.className = 'typebar'; form.noValidate = true;
    form.innerHTML = `<input type="text" inputmode="decimal" autocomplete="off" maxlength="12" aria-label="${qty ? 'Quantity' : 'Lot size'}" value="${!qty && fits(W.lots) ? W.lots.toFixed(2) : tidy(W.lots)}"><button class="btn">OK</button>`; box.firstChild.append(form);
    const i = form.firstChild; i.focus({ preventScroll: true }); i.select();
    form.onsubmit = e => { e.preventDefault(); e.stopPropagation(); save(true); }; i.onkeydown = e => { if (e.key === 'Escape') shut(true); };
    form.addEventListener('focusout', e => { if (!form?.contains(e.relatedTarget)) save(); });
  }
  function shut(back) { const x = form; form = null; x?.remove(); err.textContent = ''; if (back) box.querySelector('.pen')?.focus({ preventScroll: true }); }
  function save(back) {
    if (!form) return true; const i = form.firstChild; if (!i.value.trim()) { shut(back); return true; }
    const v = lotsIn(i);
    if (!(v > 0 && v <= 1e9 && (!qty || Number.isInteger(v)))) { err.textContent = qty ? 'Type the quantity as a whole number, like 65.' : 'Type the lot size as a number, like 0.10.'; i.setAttribute('aria-invalid', 'true'); return false; }
    W.lots = +v.toFixed(8); shut(back); put(); return true;
  }
  put(); return { put, save };
}
let first = null;
function wireSide() {
  const e = $('.prs'), STEP = 104, lots = lotWheel($('.lotbox')); let wait, hand = false, drag = null, moved = false;
  const riskSay = () => { $('.riskb').innerHTML = riskText(); app.querySelectorAll('.by').forEach(b => b.disabled = !W.risk); };
  // With three or more pairs the row goes round without an end: the list is drawn three times and the middle copy is the real one.
  const n = () => W.names.length, copies = () => n() > 2 ? 3 : 1, at = () => Math.round(e.scrollLeft / STEP);
  const light = p => e.querySelectorAll('.pc').forEach(x => x.setAttribute('aria-pressed', x.dataset.p === p));
  const go = (i, smooth) => e.scrollTo({ left: i * STEP, behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'auto' });
  const choose = p => {
    if (!p || p === W.symbol) return; W.seen[W.symbol] = { lots: W.lots, risk: W.risk }; const was = W.seen[p] || lastOf(p);
    W.symbol = p; if (was?.lots) W.lots = was.lots; else if (isQty(W.acc)) W.lots = stepOf(p); if (was?.risk) W.risk = was.risk; lots.put(); riskSay();
  };
  const settle = () => {
    if (!e.isConnected || !n() || hand || drag) return; const i = at(), p = W.names[i % n()];
    if (copies() > 1 && Math.floor(i / n()) !== 1) { e.style.scrollSnapType = 'none'; go(i % n() + n()); e.style.scrollSnapType = ''; }
    if (p !== W.symbol && lots.save()) choose(p);
  };
  const later = () => { clearTimeout(wait); wait = setTimeout(settle, 120); };
  const show = () => {
    const c = copies();
    e.innerHTML = Array.from({ length: c }, (_, k) => W.names.map(p => `<button class="pc" data-p="${esc(p)}" title="${esc(p)}" ${c > 1 && k !== 1 ? 'aria-hidden="true" tabindex="-1"' : ''}><span>${esc(p)}</span></button>`).join('')).join('') || '<p class="soft">Tap + to add your pair</p>';
    light(W.symbol); go(Math.max(0, W.names.indexOf(W.symbol)) + (c > 1 ? n() : 0)); e.querySelectorAll('.pc').forEach((b, i) => b.onclick = () => go(i, true));
  };
  show(); riskSay();
  e.addEventListener('scroll', () => { const p = W?.names?.[at() % n()]; if (p && e.isConnected) light(p); later(); });
  e.addEventListener('touchstart', () => { hand = true; }, { passive: true }); for (const k of ['touchend', 'touchcancel']) e.addEventListener(k, () => { hand = false; later(); });
  // On a computer the row can be dragged or moved with the mouse wheel.
  e.addEventListener('pointerdown', x => { moved = false; if (x.pointerType === 'mouse' && !x.button) drag = { x: x.clientX, l: e.scrollLeft }; });
  e.addEventListener('pointermove', x => { if (!drag) return; if (!moved && Math.abs(x.clientX - drag.x) > 5) { moved = true; e.setPointerCapture(x.pointerId); e.classList.add('drag'); } if (moved) e.scrollLeft = drag.l + drag.x - x.clientX; });
  for (const k of ['pointerup', 'pointercancel']) e.addEventListener(k, () => { drag = null; e.classList.remove('drag'); later(); });
  e.addEventListener('pointerleave', () => { if (!moved) drag = null; });
  e.addEventListener('click', x => { if (moved) { x.stopPropagation(); x.preventDefault(); moved = false; } }, true);
  e.addEventListener('wheel', x => { if (Math.abs(x.deltaY) > Math.abs(x.deltaX) && n() > 1) { x.preventDefault(); go(at() + Math.sign(x.deltaY), true); } }, { passive: false });
  first = {
    risk: riskSay, ready: () => { clearTimeout(wait); hand = false; settle(); return lots.save(); },
    add() {
      const place = $('.pr'); if (place.querySelector('.typebar')) return; const f = document.createElement('form'); f.className = 'typebar'; f.noValidate = true;
      f.innerHTML = '<input type="text" aria-label="New pair" placeholder="Pair, like USDJPY" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn">Add</button>'; place.append(f);
      const i = f.firstChild; i.focus({ preventScroll: true }); let gone = false; const shut = () => { gone = true; f.remove(); };
      const save = () => {
        if (gone) return; const p = i.value.trim().toUpperCase(); shut(); if (!p) return;
        if (!W.names.includes(p)) { W.names.unshift(p); try { localStorage.setItem(pairKey(), JSON.stringify([p, ...ownPairs().filter(x => x !== p)].slice(0, 12))); } catch { } }
        choose(p); show(); $('.plus').focus({ preventScroll: true });
      };
      f.onsubmit = x => { x.preventDefault(); x.stopPropagation(); save(); }; i.onkeydown = x => { if (x.key === 'Escape') shut(); }; f.addEventListener('focusout', x => { if (!gone && !f.contains(x.relatedTarget)) save(); });
    }
  };
}
// One tap on − or + is 0.25% of the capital, or a round amount when the account has no capital.
function riskStep(d) {
  const cap = acc().capital, mag = 10 ** Math.floor(Math.log10(W.risk)), by = cap ? Math.max(.01, cap * .0025) : W.risk / mag < 2 ? mag / 4 : mag / 2, k = W.risk / by;
  const v = round((d > 0 ? Math.floor(k + 1e-6) + 1 : Math.ceil(k - 1e-6) - 1) * by); W.risk = Math.min(cap || 1e12, v >= .01 ? v : W.risk); first.risk();
}
// A box that opens from below, on the same screen. It moves up when the phone's keyboard opens.
function pop(label) {
  const d = document.createElement('dialog'), v = window.visualViewport; d.className = 'sheet pop'; d.setAttribute('aria-label', label);
  const fit = () => { const k = v ? innerHeight - v.height - v.offsetTop : 0; d.style.marginBottom = k > 80 ? k + 'px' : ''; d.style.maxHeight = k > 80 ? v.height + 'px' : ''; };
  v?.addEventListener('resize', fit); v?.addEventListener('scroll', fit);
  d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => { v?.removeEventListener('resize', fit); v?.removeEventListener('scroll', fit); d.remove(); });
  document.body.append(d); return d;
}
function riskSheet(then) {
  const cap = acc().capital, c = CUR[acc().currency].trim(), d = pop('Risk per trade'), pc = x => tidy((x / cap * 100).toFixed(2));
  d.innerHTML = `<form novalidate><h2>How much do you risk?</h2><p class="soft">${cap ? `Your starting capital is ${amount(cap, acc().currency)}` : 'The money you lose if your stop loss hits.'}</p>
    ${cap ? `<div class="quick" role="group" aria-label="Usual risk">${[.25, .5, 1, 2].map(q => { const v = round(q * cap / 100); return `<button type="button" data-q="${v}" aria-pressed="${v === W.risk}">${q}%<small>${amount(v, acc().currency)}</small></button>`; }).join('')}</div>` : ''}
    <div class="${cap ? 'pair2' : ''}"><label class="box">${c}<input type="text" id="rm" inputmode="decimal" autocomplete="off" maxlength="14" aria-label="Risk in ${c}" value="${W.risk ? tidy(W.risk) : ''}"></label>${cap ? `<span aria-hidden="true">=</span><label class="box"><input type="text" id="rp" inputmode="decimal" autocomplete="off" maxlength="7" aria-label="Risk in percent" value="${W.risk ? pc(W.risk) : ''}">%</label>` : ''}</div>
    ${cap ? '' : '<p class="soft">Add the capital in My accounts to also see the risk in %.</p>'}<p class="err" role="alert"></p><button class="btn wide">Done</button>${then ? '<button type="button" class="link" data-skip>Continue without risk</button>' : ''}</form>`;
  const m = d.querySelector('#rm'), p = d.querySelector('#rp'), err = d.querySelector('.err'); let v = W.risk;
  const mark = () => d.querySelectorAll('[data-q]').forEach(q => q.setAttribute('aria-pressed', +q.dataset.q === v));
  m.oninput = () => { v = round(typed(m)); if (p) p.value = v > 0 ? pc(v) : ''; err.textContent = ''; mark(); };
  if (p) p.oninput = () => { v = round(typed(p) * cap / 100); m.value = v > 0 ? tidy(v) : ''; err.textContent = ''; mark(); };
  const save = () => { if (!(v > 0 && v <= (cap || 1e12))) { err.textContent = cap ? `Type a risk above 0, up to ${amount(cap, acc().currency)}.` : 'Type the risk as a number, like 100.'; m.focus(); return; } W.risk = v; d.close(); first.risk(); then?.(); };
  d.querySelectorAll('[data-q]').forEach(q => q.onclick = () => { v = +q.dataset.q; save(); });
  d.querySelector('[data-skip]')?.addEventListener('click', () => { d.close(); then(); });
  d.querySelector('form').onsubmit = e => { e.preventDefault(); e.stopPropagation(); save(); };
  for (const i of [m, p]) if (i) i.onfocus = () => i.select();
  d.showModal(); if (!cap) m.focus();
}

// Suggestion box: a round button floats on the page and opens a small chat box above it.
// It is not a modal, so people can still look at the mistake on the page while they write.
const KIND = { mistake: 'Mistake', idea: 'New idea' }, BUBBLE = 'M5 4h14a2 2 0 012 2v9a2 2 0 01-2 2h-7l-5 4v-4H5a2 2 0 01-2-2V6a2 2 0 012-2zM8 9h8M8 12.500h5';
const tip = { kind: 'mistake', body: '' };
const ball = document.createElement('button'); ball.id = 'ball'; ball.dataset.act = 'tip'; ball.hidden = true;
ball.setAttribute('aria-label', 'Suggestion box'); ball.setAttribute('aria-expanded', 'false'); ball.innerHTML = svg(BUBBLE, 26, 2.2); document.body.append(ball);
let chat; function tipBox() {
  if (chat) return chat.shut();
  const d = chat = document.createElement('div'), v = window.visualViewport; d.className = 'chat'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Suggestion box');
  d.innerHTML = `<div class="ctop"><h2>Tell us anything</h2><p>We read every message.</p><button type="button" class="cx" aria-label="Close">${svg('M6 6l12 12M18 6L6 18', 20)}</button></div>
    <form novalidate><div class="tipk" role="group" aria-label="What is it about?">${Object.entries(KIND).map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${tip.kind === k}">${l}</button>`).join('')}</div>
    <textarea id="tipt" maxlength="1000" aria-label="Your suggestion">${esc(tip.body)}</textarea>
    <p class="err" role="alert"></p><button class="btn wide">Send</button><p class="soft tipn">We see your name and email with this, not your trades.</p></form>`;
  // Moves up when the phone's keyboard opens.
  const fit = () => { const k = v ? innerHeight - v.height - v.offsetTop : 0; d.style.bottom = k > 80 ? k + 8 + 'px' : ''; d.style.maxHeight = k > 80 ? v.height - 16 + 'px' : ''; };
  const esck = e => { if (e.key === 'Escape' && !$('dialog[open]')) d.shut(); };
  d.shut = () => { chat = null; d.remove(); v?.removeEventListener('resize', fit); v?.removeEventListener('scroll', fit); removeEventListener('keydown', esck); ball.setAttribute('aria-expanded', 'false'); if (!ball.hidden) ball.focus({ preventScroll: true }); };
  v?.addEventListener('resize', fit); v?.addEventListener('scroll', fit); addEventListener('keydown', esck);
  const t = d.querySelector('textarea'), err = d.querySelector('.err'), b = d.querySelector('.btn');
  const hint = () => { t.placeholder = tip.kind === 'mistake' ? 'What went wrong?' : 'What should we add or change?'; }; hint();
  d.querySelector('.cx').onclick = () => d.shut();
  d.querySelectorAll('[data-k]').forEach(k => k.onclick = () => { tip.kind = k.dataset.k; d.querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', x === k)); hint(); t.focus(); });
  t.oninput = () => { tip.body = t.value; err.textContent = ''; };
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault(); e.stopPropagation(); if (b.disabled) return;
    const body = t.value.trim(); if (body.length < 3) { err.textContent = 'Write a few words first.'; t.focus(); return; }
    b.disabled = true; b.textContent = 'Sending...'; t.readOnly = true;
    try {
      await store.suggest(tip.kind, body); tip.body = '';
      d.querySelector('form').outerHTML = `<div class="thanks" role="status">${svg(I.tick, 34)}<h2>Thank you</h2><p class="soft">We got your suggestion.</p></div>`; if (chat === d) d.querySelector('.cx').focus();
    }
    catch (x) { console.error(x); err.textContent = x.friendly || 'Not sent. Check your internet and try again.'; b.disabled = false; b.textContent = 'Send'; t.readOnly = false; }
  };
  document.body.append(d); ball.setAttribute('aria-expanded', 'true'); t.focus({ preventScroll: true });
}
// Screen 2. The button says how many rules are lit.
let lit; function ruleSay() {
  const b = $('.go'), n = W.ticks.filter(Boolean).length, l = W.ticks.length;
  b.textContent = n === l ? l > 1 ? `Yes, all ${l}` : 'Yes, I followed it' : n ? `Next with ${n} of ${l}` : l > 1 ? 'I followed none' : 'I did not follow it'; b.classList.toggle('pale', !n); return n === l;
}

// Screen 3. The paste box is always in the frame, so pasting never opens another screen.
const linkIn = t => (t || '').match(/https?:\/\/\S+/)?.[0].slice(0, 500) || '';
const touch = matchMedia('(pointer:coarse)').matches, mac = /Mac/.test(navigator.platform) && !touch;
const HOLD = touch ? 'Press and hold the box, then tap Paste.' : `Press ${mac ? 'Cmd' : 'Ctrl'} + V to paste it here.`;
// The chart box, on the chart screen and in the close box. x keeps the link or the photo.
function chartBox(box, x, changed) {
  const show = focus => {
    const src = x.shot ? x.shot.src : x.ok ? pic(x.link) : '';
    box.innerHTML = x.shot || x.ok
      ? `<div class="frame has">${store.preview && !x.shot ? sample(false, W?.direction) : `<img src="${esc(src)}" alt="Your chart">`}<button type="button" class="again">Change</button></div>`
      : `<div class="frame">${svg(I.link, 38)}<b>Paste your chart link</b><span>TradingView: camera, then Copy link</span><div class="smart"><input type="url" inputmode="url" autocomplete="off" spellcheck="false" maxlength="500" placeholder="Chart link" aria-label="Chart link" value="${esc(x.link)}"><button type="button" class="pst">Paste</button></div><p class="msg" role="status"></p><label class="pickp">or choose a photo<input type="file" accept="image/*" class="file"></label></div>`;
    const q = s => box.querySelector(s), img = q('.has img');
    if (img) img.onerror = () => { x.ok = false; if (x.shot) x.shot = null; show(); say('We could not find this chart. Copy the link again.', true); };
    q('.again')?.addEventListener('click', () => { Object.assign(x, { link: '', shot: null, ok: false }); show(); q('.pst').focus({ preventScroll: true }); });
    const i = q('input[type=url]'); if (i) { i.oninput = () => check(i.value); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); check(i.value, true); } }; q('.pst').onclick = read; q('.file').onchange = e => photo(e.target.files[0]); }
    if (focus) q('.again')?.focus({ preventScroll: true }); changed();
  };
  const say = (t, bad) => { const m = box.querySelector('.msg'); if (m) { m.textContent = t; m.classList.toggle('bad', !!bad); } };
  function check(t, sent) {
    const u = linkIn(t); x.link = '';
    if (u && pic(u)) { x.link = u; x.ok = true; return show(true); }
    if (okUrl(u) && u) { x.link = u; say('This link has no picture. You can still save it.'); }
    else say(u ? 'The link should start with https://' : t.trim() && (sent || t.trim().length > 7) ? 'This is not a link. Copy the chart link first.' : '', true);
    changed();
  }
  const take = t => { const i = box.querySelector('input[type=url]'); if (!i) return; i.value = t.slice(0, 500); check(t, true); };
  // Reads the link by itself where the browser allows it. If not, the box waits for a normal paste.
  async function read() {
    let t = null; try { t = (await navigator.clipboard.readText()).trim(); } catch { }
    const i = box.querySelector('input[type=url]'); if (!box.isConnected || !i) return;
    if (t) return take(t); i.focus({ preventScroll: true }); i.select(); say(t === null ? HOLD : 'Nothing is copied yet. Copy the chart link first.');
  }
  async function photo(f) {
    if (!f?.type.startsWith('image/')) return;
    try { const blob = await shrink(f); if (!box.isConnected) return; Object.assign(x, { shot: { blob, src: URL.createObjectURL(blob) }, link: '', ok: false }); show(true); }
    catch (e) { console.error(e); say('This photo could not be opened. Try a screenshot instead.', true); }
  }
  box.takePaste = e => { const f = e.clipboardData?.files[0], t = e.clipboardData?.getData('text') || ''; if (x.shot || x.ok) return; if (f?.type.startsWith('image/')) { e.preventDefault(); photo(f); } else if (t) { e.preventDefault(); take(t.trim()); } };
  show();
}
const wireChart = () => chartBox($('.cf'), W, () => { $('#how').textContent = W.shot || W.link ? 'Save this trade as' : 'Or save it without a chart'; });
// An open trade keeps the chart as "before". A closed one was drawn after the trade, so it is saved as "after".
async function saveNew(end) {
  const w = W, chart = w.shot || w.link || '', now = day(new Date()); let id;
  const v = { account: w.acc, symbol: w.symbol, direction: w.direction, lots: w.lots, risk: w.risk, before: end ? '' : chart, after: end ? chart : '', why: '', rules: ruleList().map((x, i) => ({ id: x.id, text: x.text, followed: !!w.ticks[i] })) };
  if (end) Object.assign(v, { money: end.money, r: rOf(end.money, w.risk), outcome: ended(end.money) });
  await withPhotos(v, async x => { id = await store.addTrade(x); });
  let late = false; if (end && end.date !== now) { const at = new Date(end.date + 'T12:00').toISOString(); await store.updateTrade(id, { opened: at, closed: at }).catch(e => { console.error(e); late = true; }); }
  W = null; S = { ...S, view: end ? 'done' : 'trades', id: end ? id : null, filter: 'all', q: '', when: 'any', n: 50 }; await reload(true); toast(late ? 'Trade saved, but with the date of today.' : 'Trade saved', late ? 5000 : 0);
}
const ended = m => m > 0 ? 'win' : m < 0 ? 'loss' : 'even';

// The close box: one amount, then Profit or Loss. Win, loss and R come from it. t is empty when a new trade is already closed.
function closeSheet(t) {
  const d = pop(t ? `Close ${t.symbol} ${side(t)}` : 'Result of the trade'), left = t ? openLots(t) : 0, u = unit(t ? t.account : W.acc), qty = u === 'qty', k = stepOf(t ? t.symbol : W.symbol), c = CUR[accOf(t ? t.account : W.acc).currency].trim(), now = day(new Date());
  const x = { part: false, date: now, chart: { link: '', shot: null, ok: false }, more: false }; let sent = false;
  const show = focus => {
    const amt = d.querySelector('#amt')?.value || '', half = qty ? Math.floor(left / 2 / k) * k : Math.floor(left * 50 + 1e-6) / 100;
    d.innerHTML = `<form novalidate><h2>${x.part ? 'What did you book?' : `How much did ${t && lastLots(t) || 'you'} make or lose?`}</h2><p class="soft">${esc(t ? t.symbol : W.symbol)} ${t ? side(t) : W.direction === 'long' ? 'buy' : 'sell'}</p>
      ${x.part ? `<div class="lotq"><label for="own">${qty ? 'Quantity' : 'Lots'} you closed</label><div class="box amt"><input id="own" type="text" inputmode="decimal" autocomplete="off" maxlength="12" placeholder="${qty ? 0 : '0.00'}">${left ? `<span>of ${left}</span>` : ''}${half ? '<button type="button" data-half>Half</button>' : ''}</div><p class="soft" id="stay"></p></div><label for="amt" class="lotl">Money on ${qty ? 'this quantity' : 'these lots'}</label>` : ''}
      <label class="box amt">${c}<input id="amt" type="text" inputmode="decimal" autocomplete="off" maxlength="16" aria-label="Amount you made or lost" placeholder="0"></label><p class="err" role="alert"></p>
      <div class="end2"><button type="button" data-m="1">Profit</button><button type="button" class="dark" data-m="-1">Loss</button></div>
      <div class="extra">${t ? `<button type="button" class="link" data-part>${x.part ? 'I closed the full trade' : 'I partially booked'}</button>${x.part || x.more ? '' : '<button type="button" class="link" data-after>Add after chart</button>'}` : `<label class="when"><span></span><input type="date" aria-label="Date of the trade" value="${x.date}" max="${now}"></label>`}</div>
      ${x.more && !x.part ? '<div class="ab"></div>' : ''}</form>`;
    const q = s => d.querySelector(s), a = q('#amt'); a.value = amt;
    if (q('.ab')) chartBox(q('.ab'), x.chart, () => {});
    const w = q('.when input'); if (w) { const say = () => q('.when span').textContent = x.date === now ? 'Date: today' : 'Date: ' + date(x.date + 'T12:00'); say(); w.onchange = () => { if (w.value && w.value <= now) x.date = w.value; else w.value = x.date; say(); }; w.onclick = () => { try { w.showPicker(); } catch { } }; }
    const own = q('#own'); if (own) { const say = () => { const n = lotsIn(own); q('#stay').textContent = left && n > 0 && n < left ? `${lot(left - n)} ${u} stays open` : ''; q('.err').textContent = ''; }; own.oninput = say; q('[data-half]')?.addEventListener('click', () => { own.value = half; say(); a.focus({ preventScroll: true }); }); }
    q('[data-part]')?.addEventListener('click', () => { x.part = !x.part; show(x.part ? '#own' : '#amt'); });
    q('[data-after]')?.addEventListener('click', () => { x.more = true; show('.ab input'); });
    d.querySelectorAll('[data-m]').forEach(b => b.onclick = () => save(+b.dataset.m));
    q('form').onsubmit = e => { e.preventDefault(); e.stopPropagation(); q('.err').textContent = 'Tap Profit or Loss.'; };
    if (focus) q(focus)?.focus({ preventScroll: true });
  };
  async function save(k) {
    const q = s => d.querySelector(s), err = (i, m) => { q('.err').textContent = m; i?.focus({ preventScroll: true }); }, a = q('#amt'), m = typed(a); let part = left; if (sent) return;
    if (x.part) { part = lotsIn(q('#own')); if (!(part > 0 && part <= (left || 1e9) && (!qty || Number.isInteger(part)))) return err(q('#own'), part > left && left ? `Only ${left} ${u} is open.` : qty ? 'Type the quantity you closed.' : 'Type how many lots you closed.'); }
    if (!(m <= 1e12)) return err(a, 'Type the amount first. Type 0 for break-even.');
    const mine = k * round(m) || 0; sent = true; d.querySelectorAll('button').forEach(b => b.disabled = true);
    try {
      if (!t) { await saveNew({ money: mine, date: x.date }); d.close(); return; }
      const parts = [...t.parts, { ...(part && { lots: part }), money: mine }], total = round(parts.reduce((n, p) => n + p.money, 0));
      if (x.part && part !== left) { await store.updateTrade(t.id, { parts }); d.close(); await reload(); toast(`${part} ${u} booked.${left ? ` ${lot(left - part)} ${u} is still open.` : ''}`, 4000); return; }
      const v = { parts: parts.length > 1 ? parts : [], money: total, r: rOf(total, t.risk), outcome: ended(total) }, chart = x.chart.shot || x.chart.link; if (chart && x.more) v.after = chart;
      await withPhotos(v, y => store.updateTrade(t.id, y)); d.close(); S.view = 'done'; S.id = t.id; await reload(true);
    } catch (e) { console.error(e); sent = false; d.querySelectorAll('button').forEach(b => b.disabled = false); err(null, e.friendly || 'Not saved. Check your internet and try again.'); }
  }
  show(); d.showModal(); d.querySelector('#amt').focus({ preventScroll: true });
}
// Buttons inside these screens.
function act(k, v, b) {
  if (k === 'step') { clearTimeout(lit); step(v); }
  else if (k === 'newpair') first.add();
  else if (k === 'risk') { if (first.ready()) riskStep(+v); }
  else if (k === 'risktype') { if (first.ready()) riskSheet(); }
  else if (k === 'dir') {
    if (!first.ready()) return; if (!W.symbol) return first.add();
    const next = () => { W.direction = v; step('rules'); }; if (W.risk) next(); else riskSheet(next);
  }
  else if (k === 'light') { W.ticks[+v] = !W.ticks[+v]; b.setAttribute('aria-pressed', W.ticks[+v]); clearTimeout(lit); if (ruleSay()) { const w = W; lit = setTimeout(() => { if (W === w && w.step === 'rules') step('chart'); }, 550); } }
  else if (k === 'ruled') { clearTimeout(lit); step('chart'); }
  else if (k === 'open') once(() => saveNew());
  else if (k === 'closed') closeSheet();
  else if (k === 'close') closeSheet(D.trades.find(x => x.id === v));
  else if (k === 'undo') once(async () => { const t = D.trades.find(x => x.id === v); await store.updateTrade(v, { parts: t.parts.slice(0, -1) }); await refresh(); toast('Last booking removed'); });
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
      <div class="sift">${mine.length ? `<button class="sieve" data-act="filter" aria-haspopup="dialog" aria-label="Filter by pair or date${searching() ? ', on' : ''}" title="Filter" ${searching() ? 'data-on' : ''}><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M7 12h10M10 18h4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>` : ''}<div class="chips" role="group" aria-label="Show">${[['all', 'All'], ['wins', 'Wins'], ['losses', 'Losses'], ...(mine.some(t => /^panic/.test(t.outcome || '')) ? [['panic', 'Panic exits']] : [])].map(([k, l]) => `<button data-filter="${k}" aria-pressed="${S.filter === k}">${l}</button>`).join('')}</div></div>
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

  // What people read after a trade ends. It talks about the rules first, not the money.
  done() {
    const t = D.trades.find(x => x.id === S.id); if (!t?.outcome) { S.view = 'trades'; return V.trades(); }
    const c = accOf(t.account).currency, all = t.rules.length, n = t.rules.filter(x => x.followed).length, miss = t.rules.find(x => !x.followed), g = sign(t), every = all === 1 ? 'your rule' : `all ${all} rules`;
    const [a, b] = n === all ? g < 0 ? ['That was a good trade.', `You lost, but you followed ${every}. Losses like this are part of trading.`] : [g ? 'Well done.' : 'Good discipline.', `You followed ${every}.`]
      : ['Saved.', `You followed ${n} of ${all} rule${all > 1 ? 's' : ''}. Next time, watch this one:<br><strong>${esc(miss.text)}</strong>`];
    return `<div class="ask"><div class="after"><div class="badge" aria-hidden="true">${n}/${all}</div><h1>${a}</h1><p>${b}</p><div class="card"><strong class="total ${tint(g)}">${money(t.money ?? 0, c)}</strong><span class="soft">${g ? t.r != null ? `${R(t.r)}, your risk was ${amount(t.risk, c)}` : 'Add your risk to see this in R' : 'Break-even'}</span>${pipText(t) ? `<span class="soft">${pipText(t)}</span>` : ''}${equity(accOf(t.account)) == null ? '' : `<span class="soft">Equity now ${equityText(accOf(t.account)).slice(7)}</span>`}</div></div>
      <button class="btn wide" data-go="trades">Done</button><button class="link" data-go="edit" data-id="${t.id}">${t.after ? 'Add a note' : 'Add after chart or a note'}</button></div>`;
  },

  edit() {
    const t = D.trades.find(x => x.id === S.id); if (!t) { S.view = 'trades'; return V.trades(); }
    const c = CUR[accOf(t.account).currency].trim(), num = (id, l, v, min, hint) => `<div class="field"><label for="${id}">${l}</label><input id="${id}" type="number" step="any" ${min} inputmode="${min ? 'decimal' : 'text'}" value="${v ?? ''}" ${hint ? `aria-describedby="${id}h"` : ''}>${hint ? `<p class="soft" id="${id}h">${hint}</p>` : ''}</div>`;
    return `<h1>Edit trade</h1><p class="soft">${date(t.opened)}${t.outcome ? ', ' + results(t) : ''}</p><form id="fedit" style="display:grid;gap:24px" novalidate>
      <div class="field"><label for="sym">Pair</label><input id="sym" type="text" maxlength="20" autocomplete="off" autocapitalize="characters" value="${esc(t.symbol)}"></div>
      <fieldset><legend style="margin-bottom:7px">Direction</legend><div class="pick two">${[['long', 'Buy'], ['short', 'Sell']].map(([k, l]) => `<label class="opt"><input type="radio" name="dir" value="${k}" ${t.direction === k ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
      <div class="two">${num('lots', isQty(t.account) ? 'Quantity' : 'Lot size', t.lots, 'min="0"')}${num('risk', `Risk in ${c}`, t.risk, 'min="0"')}</div>
      ${t.outcome ? num('mm', `Result in ${c}`, t.money, '', `Profit: type 250. Loss: type -250.${t.parts.length ? ' If you change this, your partial bookings are removed.' : ''}`) + num('pips', isQty(t.account) ? 'Points' : 'Pips', t.pips ?? tidyPips(countPips(t)), 'min="0"', 'Counted from the result. If your real number is different, type it here.') : ''}
      <fieldset><legend style="margin-bottom:7px">Rules you followed</legend><div class="pick">${t.rules.map((r, i) => `<label class="opt"><input type="checkbox" name="rule" value="${i}" ${r.followed ? 'checked' : ''}>${esc(r.text)}</label>`).join('')}</div></fieldset>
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
        <p>${unit === 'money' && acc().capital ? `${run < 0 ? '−' : '+'}${Math.abs(run / acc().capital * 100).toFixed(1)}% of your ${amount(acc().capital, c)} starting capital` : unit ? 'R is the amount you risked on each trade.' : 'Add a result to your trades to see your profit here.'}</p>${equity(acc()) == null ? '' : `<p class="eq"><span>Equity now</span><strong>${equityText(acc()).slice(7)}</strong></p>`}</section>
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
      <div class="field"><label for="ak">Starting capital (optional)</label><input id="ak" type="number" min="0" step="0.01" inputmode="decimal" placeholder="100000" value="${x.capital || ''}" aria-describedby="akh"></div></div><p class="soft" id="akh" style="margin-top:-12px">Your equity starts here and moves with the result of each trade.</p>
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

const about = x => [MARKET[x.market], TYPE[x.type], esc(x.broker), equityText(x)].filter(Boolean).join(', ');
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
const doneText = () => { const n = matches().filter(t => t.outcome || S.filter === 'all').length; return !searching() ? 'Done' : n ? `Show ${n} trade${n > 1 ? 's' : ''}` : 'No trades found'; };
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
const meSheet = () => sheet(`<div><h2>${esc(store.user.name)}</h2><p class="soft">${esc(store.user.email)}</p></div>${store.owner ? '<a class="accrow" href="../visitors/"><strong>Website visitors</strong><span>Only you can see this</span></a>' : ''}<button class="accrow" data-go="name"><strong>Change name</strong></button><button class="accrow" data-go="accounts"><strong>My accounts</strong></button>${D.accounts.length ? '<button class="accrow" data-go="statement"><strong>Download statement</strong></button>' : ''}<button class="accrow" data-go="plans"><strong>Plans</strong></button><button class="accrow" data-act="tip"><strong>Suggestion box</strong></button><button class="accrow" data-act="logout"><strong>Log out</strong></button>`);

// The bottom menu stays on the page between screens, so the blue pill can slide.
const TABS = [['trades', 'Trades', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'], ['add', 'Add', 'M12 5v14M5 12h14'], ['dash', 'Dashboard', 'M5 20v-8M12 20V4M19 20v-6'], ['rules', 'Rules', 'M4 6l1.5 1.5L8 5M4 13l1.5 1.5L8 12M12 6.5h8M12 13.5h8M4 19.5h16']];
function tabs(v) {
  const e = $('#tabs'); if (!v) { e.innerHTML = ''; return; }
  if (!e.firstChild) e.innerHTML = '<i aria-hidden="true"></i>' + TABS.map(([k, l, d]) => `<button data-go="${k}"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>${l}</button>`).join('');
  const at = TABS.findIndex(([k]) => k === (['trade', 'done', 'edit'].includes(v) ? 'trades' : v));
  e.classList.toggle('none', at < 0); if (at >= 0) e.style.setProperty('--at', at);
  const n = scope().filter(t => !t.outcome).length, em = e.querySelector('em') || e.querySelector('button').appendChild(document.createElement('em')); em.hidden = !n; em.textContent = n; em.setAttribute('aria-label', n + ' open');
  e.querySelectorAll('button').forEach((b, i) => i === at ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}

function draw(focus) {
  const inn = !!store.user;
  if (inn) {
    if (!accOf(S.acc) && !(all() && D.accounts.length > 1)) S.acc = D.accounts[0]?.id || null;
    if (!D.accounts.length && S.view !== 'name') S.view = 'account';
    try { localStorage.setItem('fx-account', S.acc || ''); } catch { }
  }
  const v = inn ? S.view : 'login', adding = v === 'add' && !all() && ruleList().length > 0, bar = inn && D.accounts.length && !['accounts', 'account', 'plans', 'done', 'edit', 'trade', 'name', 'statement'].includes(v) && !adding, first = !inn ? '' : store.user.chosen ? store.user.name : store.user.name.trim().split(/\s+/)[0];
  document.body.className = !inn ? 'login' : adding ? 'adding' : 'ball'; ball.hidden = !inn || adding; if (!inn) chat?.shut();
  $('#top').innerHTML = inn ? '<div><img src="assets/logo-dark.svg" width="360" height="130" alt="FXPERTS Learning"><button class="me" data-act="me" aria-haspopup="dialog"><i aria-hidden="true">' + esc([...first][0].toUpperCase()) + '</i><span>' + esc(first) + '</span></button></div>' : '';
  $('#where').innerHTML = bar ? `<button data-act="where" aria-haspopup="dialog"><span><b>${all() ? 'All accounts' : esc(acc().name)}</b><small>${all() ? 'Every trade together' : [MARKET[acc().market], equityText(acc())].filter(Boolean).join(', ')}</small></span><em>Switch</em></button>` : '';
  tabs(inn && D.accounts.length ? v : '');
  app.innerHTML = V[v]();
  watchPics(); if (adding) wire();
  if (v === 'statement') stateCount();
  if (v === 'dash') graph();
  if (focus) { scrollTo(0, 0); app.focus({ preventScroll: true }); }
}
const refresh = async f => { D = await store.load(); draw(f); };
// After a trade is saved, a list that does not load must not look like a trade that was not saved.
const reload = async f => { try { await refresh(f); } catch (e) { console.error(e); S.view = 'trades'; S.id = null; draw(true); toast('Saved. The list could not load, check your internet.', 5000); } };
let tt; const toast = (m, ms) => { $('#toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('#toast').textContent = '', ms || 2600); };
const go = (view, id = null) => { W = null; S = { ...S, view, id }; draw(true); };
// Reads lot size and risk. Both can stay empty.
function sizeIn(err) {
  const [a, b] = [$('#lots'), $('#risk')], ok = i => i.checkValidity() && (i.value === '' || (+i.value > 0 && +i.value <= 1e9));
  if (!ok(a)) return err(isQty(D.trades.find(x => x.id === S.id)?.account) ? 'Type the quantity as a number, for example 65.' : 'Type the lot size as a number, for example 0.10.'); if (!ok(b)) return err('Type the risk as a number, for example 100.');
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
  else if (d.act === 'tip') tipBox();
  else if (d.act === 'where') accSheet();
  else if (d.edit) { S.id = d.edit; draw(); $('#er').focus(); }
  else if (d.rmrule) run(async () => { await store.removeRule(d.rmrule); S.id = null; await refresh(); toast('Rule removed'); });
  else if (d.del) {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete for good'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 4000); }
    else run(async () => { const t = D.trades.find(x => x.id === d.del), ph = [t?.before, t?.after].filter(isPhoto); await store.deleteTrade(d.del); if (S.view === 'trade') { S.view = 'trades'; S.id = null; } if (ph.length) await store.dropPhotos(ph).catch(() => {}); await refresh(); toast('Trade deleted'); });
  }
  else if (d.act === 'login') run(async () => { await store.signIn(); if (store.user) await refresh(true); });
  else if (d.act === 'logout') run(async () => { await store.signOut(); tip.body = ''; S = { ...FRESH }; D = { accounts: [], rules: [], trades: [] }; draw(true); });
});
document.addEventListener('change', e => {
  const c = e.target;
  if (['sa', 'sw', 'sf', 'st'].includes(c.id)) return stateCount();
  if (c.id === 'when') { S.when = c.value; if (S.when === 'pick' && !S.tfrom) { S.tfrom = day(new Date(scope().at(-1).opened)); S.tto = day(new Date()); } $('#days').hidden = S.when !== 'pick'; $('#tfrom').value = $('#tto').min = S.tfrom; $('#tto').value = $('#tfrom').max = S.tto; sifted(); return; }
  if (c.id === 'tfrom' || c.id === 'tto') { S[c.id] = c.value; $('#tfrom').max = S.tto; $('#tto').min = S.tfrom; sifted(); return; }
  if (e.target.id === 'from' || e.target.id === 'to') { S[e.target.id] = e.target.value; const i = e.target.id; draw(); $('#' + i).focus(); return; } if (e.target.dataset.photo) pickPhoto(e.target.dataset.photo, e.target.files[0]); });
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; sifted(); } if (e.target.id === 'bef' || e.target.id === 'aft') peek(e.target); });
document.addEventListener('paste', e => {
  if (e.target.closest?.('.chat')) return;
  // On the chart screen and in the close box, a paste anywhere goes to the chart box.
  const d = $('dialog.pop'), box = (d || app).querySelector(d ? '.ab' : '.cf'); if (box?.takePaste && !(e.target.id === 'amt' || e.target.id === 'own')) return box.takePaste(e);
  const f = e.clipboardData?.files[0]; if ((e.target.id === 'bef' || e.target.id === 'aft') && f?.type.startsWith('image/')) { e.preventDefault(); pickPhoto(e.target.id, f); } });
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
      // Pips that nobody changed stay counted, so they follow a new result or lot size.
      const p = $('#pips'); if (!p.checkValidity() || +p.value > 1e7) return err('Type the pips as a number, for example 100.');
      if (p.value !== p.defaultValue) v.pips = p.value === '' ? null : +p.value;
    }
    const kept = old.rules.map((r, i) => ({ ...r, followed: f.querySelector(`[name=rule][value="${i}"]`).checked })); if (kept.some((r, i) => r.followed !== old.rules[i].followed)) v.rules = kept;
    for (const [k, l] of [['before', 'before'], ['after', 'after']]) if (k in v) { if (!v[k] && old[k] === 'sample') v[k] = 'sample'; if (v[k] !== old[k] && !okUrl(v[k])) return err(`The ${l} link does not look right. It should start with https://`); }
    save(async () => { await withPhotos(v, x => store.updateTrade(old.id, x)); const gone = [old.before, old.after].filter(u => isPhoto(u) && u !== v.before && u !== (v.after ?? old.after)); if (gone.length) await store.dropPhotos(gone).catch(() => {}); S.view = 'trades'; await refresh(true); toast('Trade saved'); });
  }
});
// Pull down to refresh, for phones. From the Home Screen the journal has no browser refresh button.
// It gets the newest trades and stays on the same screen. The page itself reloads only when a new version is online.
const TRADER = `<svg viewBox="0 0 60 60" aria-hidden="true"><clipPath id="lens"><rect x="13" y="23" width="15" height="11" rx="3.5"/><rect x="32" y="23" width="15" height="11" rx="3.5"/></clipPath><path d="M9 60c1-9 9-12 21-12s20 3 21 12z" fill="#2855E8"/><g class="guy"><rect x="25" y="42" width="10" height="10" rx="4" fill="#A86B45"/><circle cx="12.5" cy="30" r="4" fill="#C08457"/><circle cx="47.5" cy="30" r="4" fill="#C08457"/><path d="M13 24c0-11 7-16 17-16s17 5 17 16v7c0 10-8 17-17 17s-17-7-17-17z" fill="#C98F62"/><path d="M11 25C8 9 19 2 31 3c12 0 20 8 18 22-3-2-4-6-5-9-9 2-19 1-25-3-2 4-4 8-8 12z" fill="#1B1E2B"/><path d="M28 26h4" stroke="#0B1426" stroke-width="2.5"/><g fill="#0B1426"><rect x="12" y="22" width="17" height="13" rx="4.5"/><rect x="31" y="22" width="17" height="13" rx="4.5"/></g><g clip-path="url(#lens)"><path class="feed" d="M12 31l4-4 4 3 4-5 4 6 4-4 4 3 4-5 4 6 4-4 4 3 4-5 4 6 4-4" fill="none" stroke="#3FE39B" stroke-width="2" stroke-linejoin="round"/></g><path d="M24 40c3 3.5 9 3.5 12-1" fill="none" stroke="#0B1426" stroke-width="2.2" stroke-linecap="round"/></g></svg>`;
{
  const OPEN = 76, p = document.createElement('div'); p.id = 'pull'; p.setAttribute('aria-hidden', 'true'); p.innerHTML = TRADER; $('#where').before(p);
  let from = null, on = false, y = 0, loading = false;
  const put = v => { y = v; p.style.height = v + 'px'; p.style.setProperty('--p', Math.min(1, v / OPEN).toFixed(3)); };
  const glide = v => { p.classList.add('glide'); put(v); };
  // Never on a screen where something is being typed or a box is open.
  const calm = () => !!store.user && ['trades', 'trade', 'dash', 'rules'].includes(S.view) && !(S.view === 'rules' && S.id) && !chat && !$('dialog[open]') && !document.activeElement?.matches('input,textarea,select') && ![...app.querySelectorAll('input[type=text],textarea')].some(i => i.value !== i.defaultValue);
  const mine = $('script[src*="app.js?v="]')?.src.split('?v=')[1];
  const newVersion = async () => { if (!mine) return false; const r = await fetch(location.pathname, { cache: 'reload' }), v = r.ok && (await r.text()).match(/app\.js\?v=(\d+)/)?.[1]; return !!v && +v > +mine; };
  async function update() {
    loading = true; p.classList.add('on'); glide(OPEN); const had = D;
    try {
      const work = Promise.all([store.load(), newVersion().catch(() => false), new Promise(ok => setTimeout(ok, 1000))]);
      const [fresh, newer] = await Promise.race([work, new Promise((_, no) => setTimeout(() => no(new Error('refresh took too long')), 20000))]);
      if (newer && calm()) return location.reload();
      // Something saved in the meantime has already loaded a newer list.
      if (D === had) { D = fresh; if (calm()) draw(); }
      toast('Updated');
    } catch (e) { console.error(e); toast('Could not refresh. Check your internet.'); }
    p.classList.remove('on'); glide(0); loading = false;
  }
  document.addEventListener('touchstart', e => { on = false; from = !loading && e.touches.length === 1 && scrollY <= 0 && !e.target.closest('#tabs,#ball') && calm() ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  // The iPhone decides on the first move if the page scrolls, so the pull must be claimed there.
  document.addEventListener('touchmove', e => {
    if (!from) return; const t = e.touches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
    if (!on) { if (!dx && !dy) return; if (e.touches.length > 1 || dy <= Math.abs(dx) || !e.cancelable) { from = null; return; } on = true; p.classList.remove('glide'); }
    if (e.cancelable) e.preventDefault(); put(110 * (1 - Math.exp(-Math.max(0, dy) / 110)));
  }, { passive: false });
  const end = e => { if (!on) { from = null; return; } on = false; from = null; if (e.type === 'touchend' && y >= 56) update(); else glide(0); };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
}
(async () => { try { S.acc = localStorage.getItem('fx-account'); } catch { }
  try { await store.init?.(); if (store.user) D = await store.load(); draw(); } catch (e) { console.error(e); app.innerHTML = '<h1>The journal did not load</h1><p>Check your internet, then try again.</p><button class="btn" onclick="location.reload()">Try again</button>'; } })();
}
