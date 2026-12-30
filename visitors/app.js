const app = document.getElementById('app');
const SOURCE = { instagram: 'Instagram', whatsapp: 'WhatsApp', youtube: 'YouTube', google: 'Google search', facebook: 'Facebook', telegram: 'Telegram', other: 'Other websites', direct: 'Not known' };
const DEVICE = { phone: 'Phone', computer: 'Computer', tablet: 'Tablet' };
const LINKS = [['Instagram bio and stories', 'instagram'], ['WhatsApp messages and status', 'whatsapp'], ['YouTube descriptions', 'youtube'], ['Telegram', 'telegram']];
const num = n => Number(n).toLocaleString('en-IN');
const date = (d, o = { day: 'numeric', month: 'short' }) => new Date(d + 'T12:00:00').toLocaleDateString('en-IN', o);
const country = new Intl.DisplayNames('en', { type: 'region' });
const place = c => c === 'ZZ' ? 'Other countries' : country.of(c);
const address = tag => `https://www.fxperts.in/?from=${tag}`;
// Names, emails and browser names are typed or sent by other people, so they are always escaped.
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let range = 7, data, shown = 10, list, find = '', many = 50;
const tab = () => location.hash === '#users' ? 'users' : 'visitors';

const bars = (counts, name) => {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]), all = rows.reduce((s, r) => s + r[1], 0);
  return rows.length ? `<ul class="bars">${rows.map(([k, n]) => `<li><span>${name(k)}</span><b>${num(n)}</b><i style="--w:${n / all * 100}%"></i></li>`).join('')}</ul>` : '<p class="soft">Nothing counted yet.</p>';
};
const when = t => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const people = () => data.latest.length ? `<ul class="people">${data.latest.slice(0, shown).map(v => `<li><div><strong>${v.ip || 'IP address deleted'}</strong><span>${when(v.at)}</span></div><div>${SOURCE[v.source]}, ${DEVICE[v.device].toLowerCase()}, ${place(v.place)}<span>${['Visited', v.journal && 'opened the journal', v.whatsapp && 'tapped WhatsApp'].filter(Boolean).join(', ')}</span></div></li>`).join('')}</ul>${data.latest.length > shown ? '<button class="more" data-more>Show more</button>' : ''}` : '<p class="soft">Nobody yet.</p>';
const move = () => {
  if (!data.before) return `Counting started on ${date(data.started || data.days.at(-1).day)}`;
  const d = data.now.visitors - data.before.visitors;
  return d ? `<b>${num(Math.abs(d))} ${d > 0 ? 'more' : 'fewer'}</b> than the ${range} days before` : `Same as the ${range} days before`;
};

const device = a => !a ? '' : /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? 'Android' : /Windows/.test(a) ? 'Windows computer' : /Macintosh/.test(a) ? 'Mac' : 'Other device';
const isToday = t => new Date(t).toDateString() === new Date().toDateString();
const rows = () => {
  const q = find.trim().toLowerCase(), hit = list.users.filter(u => !q || `${u.name} ${u.email}`.toLowerCase().includes(q));
  return hit.length ? `<ul class="people users">${hit.slice(0, many).map(u => `<li><div><strong>${esc(u.name) || 'No name'}</strong><span class="mail">${esc(u.email)}</span></div><div>Last active ${u.active ? when(u.active) : 'not known'}<span>Joined ${when(u.joined)}, ${u.trades ? `${num(u.trades)} ${u.trades === 1 ? 'trade' : 'trades'} saved` : 'no trades yet'}</span></div><div>${u.ip ? esc(u.ip) : 'No IP address'}<span>${u.ip ? device(u.agent) : 'Logged out'}</span></div></li>`).join('')}</ul>${hit.length > many ? '<button class="more" data-users>Show more</button>' : ''}` : '<p class="soft">Nobody found.</p>';
};
function showUsers() {
  app.innerHTML = `<div class="top"><div><h1>Journal accounts in total</h1><p class="big">${num(list.total)}</p></div>
<dl class="facts three">${[['Joined today', u => isToday(u.joined)], ['Active today', u => u.active && isToday(u.active)], ['Saved a trade', u => u.trades]].map(([t, test]) => `<div><dt>${t}</dt><dd>${num(list.users.filter(test).length)}</dd></div>`).join('')}</dl></div>
<div class="rest"><section class="full"><label for="find">Find a user</label><input id="find" type="search" placeholder="Name or email" autocomplete="off" value="${esc(find)}"><div id="rows">${rows()}</div>
<p class="soft">Newest activity first. The IP address is from the person's latest login and disappears when they log out.</p></section></div>`;
}

function show() {
  app.innerHTML = `<div class="top">
<div class="lead"><div><h1>Visitors in the last ${range} days</h1><p class="big">${num(data.now.visitors)}</p><p class="move">${move()}</p></div>
<div class="range" role="group" aria-label="Period">${[7, 30, 90].map(n => `<button data-range="${n}" aria-pressed="${n === range}">${n} days</button>`).join('')}</div></div>
<div class="plot"><svg role="group" aria-label="Visitors per day"></svg><div class="tip" hidden></div></div>
<dl class="facts">${[['Visitors today', data.today], ['Opened the journal', data.now.journal], ['New journal accounts', data.now.accounts, data.accounts_total && `${num(data.accounts_total)} in total`], ['Tapped WhatsApp', data.now.whatsapp]].map(([t, n, more]) => `<div><dt>${t}${more ? `<span>${more}</span>` : ''}</dt><dd>${num(n)}</dd></div>`).join('')}</dl>
</div>
<div class="rest">
<section><h2>Where they came from</h2>${bars(data.sources, k => SOURCE[k])}<p class="soft">"Not known" is people who typed the address, or an app that does not say. WhatsApp often does not say, so share the links below.</p></section>
<section><h2>Phone or computer</h2>${bars(data.devices, k => DEVICE[k])}<h2 style="margin-top:16px">Country</h2>${bars(data.places, place)}<p class="soft">Country is a close guess from the clock on their device.</p></section>
<section class="full" id="latest"><h2>Latest visitors</h2><p class="soft">The IP address shows the internet connection, not the person. Many people on mobile data can share one. Addresses are deleted after 30 days.</p>${people()}</section>
<section class="full"><h2>Links to share</h2><p class="soft">Use the matching link in each place, and its visitors are counted under the right name.</p><ul class="links">${LINKS.map(([t, tag]) => `<li><div><strong>${t}</strong><span>${address(tag).slice(8)}</span></div><button data-copy="${tag}" aria-label="Copy the link for ${t}">Copy</button></li>`).join('')}</ul></section>
<details class="full"><summary>See every day as a list</summary><table><thead><tr><th>Day</th><th>Visitors</th><th>Opened journal</th></tr></thead><tbody>${data.days.toReversed().map(d => `<tr><td>${date(d.day, { weekday: 'short', day: 'numeric', month: 'short' })}</td><td>${num(d.visitors)}</td><td>${num(d.journal)}</td></tr>`).join('')}</tbody></table></details>
</div>`;
  draw();
}

function draw() {
  const svg = app.querySelector('svg'); if (!svg) return;
  const tip = app.querySelector('.tip'), W = svg.parentElement.clientWidth, H = 220, L = 38, B = 28, T = 10, days = data.days, top = Math.max(...days.map(d => d.visitors), 4);
  const unit = 10 ** Math.floor(Math.log10(top / 2)), step = Math.max(1, [1, 2, 2.5, 5, 10].map(m => m * unit).find(s => s * 3 >= top && s % 1 === 0) || Math.ceil(top / 3)), max = step * Math.ceil(top / step);
  if (W < 100) return; // not laid out yet; the resize observer draws it
  const y = v => T + (H - T - B) * (1 - v / max), band = (W - L) / days.length, w = Math.min(24, Math.max(1.5, band - 2)), every = Math.ceil(days.length / Math.max(2, Math.floor((W - L) / 64)));
  let out = '';
  for (let v = 0; v <= max; v += step) out += `<line class="grid" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`;
  days.forEach((d, i) => {
    const x = L + band * i + (band - w) / 2, h = y(0) - y(d.visitors), r = Math.min(4, w / 2, h), last = days.length - 1 - i;
    out += `<g data-i="${i}">${h ? `<path class="bar" d="M${x} ${y(0)}v${r - h}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : ''}<rect class="hit" x="${L + band * i}" y="${T}" width="${band}" height="${H - T - B}" tabindex="0" role="img" aria-label="${date(d.day)}: ${d.visitors} visitors, ${d.journal} opened the journal"/></g>`;
    if (last % every === 0) out += `<text x="${Math.min(L + band * (i + .5), W - 20)}" y="${H - 6}" text-anchor="middle">${last ? date(d.day) : 'Today'}</text>`;
  });
  svg.innerHTML = out;
  const open = e => {
    const g = e.target.closest('g[data-i]'); if (!g) { tip.hidden = true; return; }
    const i = +g.dataset.i, d = days[i]; tip.innerHTML = `<b>${num(d.visitors)} visitors</b>${date(d.day, { weekday: 'long', day: 'numeric', month: 'short' })}<br>${num(d.journal)} opened the journal`;
    tip.hidden = false; const half = tip.offsetWidth / 2; tip.style.left = Math.min(W - half, Math.max(half, L + band * (i + .5))) + 'px';
    tip.style.top = Math.max(-40, y(d.visitors) - tip.offsetHeight - 8) + 'px';
  };
  svg.onpointermove = svg.onpointerdown = open; svg.onpointerleave = () => { tip.hidden = true; };
  svg.addEventListener('focusin', open); svg.addEventListener('focusout', () => { tip.hidden = true; });
}

const say = (title, text, button) => { app.innerHTML = `<div class="say"><h1>${title}</h1><p>${text}</p>${button}</div>`; };
async function load() {
  app.classList.add('busy');
  const asked = range, page = tab();
  document.querySelectorAll('#tabs a').forEach(a => a.hash === '#' + page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  try {
    const got = await (page === 'users' ? store.users() : store.load(asked));
    if (asked !== range || page !== tab()) return;
    if (got === 'login') say('Log in first', 'Log in to the journal with your own Google account, then open this page again.', '<a class="go" href="../journal/">Open the journal</a>');
    else if (got === 'other') say('This page is private', 'Only the owner of FXPERTS can see the visitors. If that is you, log in to the journal with your owner account.', '<a class="go" href="../journal/">Open the journal</a>');
    else { if (page === 'users') { list = got; data = null; showUsers(); } else { data = got; show(); } fresh.textContent = `Updated ${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`; }
  } catch { say('The numbers did not load', 'Check your internet connection and try again.', '<button class="go" data-again>Try again</button>'); }
  app.classList.remove('busy');
}
app.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.range) { range = +b.dataset.range; await load(); app.querySelector(`[data-range="${range}"]`)?.focus({ preventScroll: true }); }
  if ('more' in b.dataset) { const at = shown; shown = 100; show(); const li = app.querySelectorAll('.people li')[at]; li.tabIndex = -1; li.focus({ preventScroll: true }); }
  if ('users' in b.dataset) { many += 50; document.getElementById('rows').innerHTML = rows(); }
  if ('again' in b.dataset) load();
  if (b.dataset.copy) { try { await navigator.clipboard.writeText(address(b.dataset.copy)); b.textContent = 'Copied'; } catch { b.textContent = 'Hold the link to copy'; } setTimeout(() => { b.textContent = 'Copy'; }, 2000); }
});
const fresh = document.getElementById('fresh');
document.getElementById('refresh').addEventListener('click', load);
addEventListener('hashchange', () => { load(); scrollTo(0, 0); });
app.addEventListener('input', e => { if (e.target.id === 'find') { find = e.target.value; many = 50; document.getElementById('rows').innerHTML = rows(); } });
new ResizeObserver(() => { if (data) draw(); }).observe(app);
load();
