// Live store: saves to Supabase. The key below is the public one, made to be seen in a website.
// Row level security in the database is what keeps each person's trades private.
const store = (() => {
  const db = supabase.createClient('https://cteepaespxayzwmooyfd.supabase.co', 'sb_publishable_f3HPvuKU0u_7K4PWvwDIYQ_3KiIeCny');
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  const FORM = { id: '1FAIpQLSdLJTkF2yBH-9qmKVj-0XZUnC02fzubBwf_TCiEZasjuf5EKQ', name: 'entry.1848375314', email: 'entry.925104721', type: 'entry.624770023', message: 'entry.1477521335' };
  const TYPE = { mistake: 'Mistakes', idea: 'New Idea' };
  const urls = new Map(), box = db.storage.from('charts');
  // Only the parts of the Google profile that the page needs.
  // A name chosen in the journal has its own field, because each Google login writes the Google name again.
  const person = u => u && { id: u.id, email: u.email || '', chosen: !!u.user_metadata?.journal_name, name: (u.user_metadata?.journal_name || u.user_metadata?.full_name || u.user_metadata?.name || '').trim() || (u.email || 'Trader').split('@')[0] };
  // The database sends at most 1,000 trades at a time, so ask again until all of them are here.
  async function everyTrade() {
    const list = [];
    for (;;) {
      const part = ok(await db.from('trades').select('*,trade_rules(id,rule_id,rule_text,followed)').order('opened_at', { ascending: false }).order('id').range(list.length, list.length + 999));
      list.push(...part); if (part.length < 1000) return list;
    }
  }
  const s = {
    user: null,
    photoLimit: 50, accountLimit: 2,
    photo: ref => urls.get(ref) || '',
    async init() {
      const { data } = await db.auth.getSession();
      s.user = person(data.session?.user) || null;
      db.auth.onAuthStateChange((event, session) => {
        const had = !!s.user; s.user = person(session?.user) || null;
        if (had && !s.user) location.reload();
      });
      if (location.hash || location.search) history.replaceState(null, '', location.pathname);
    },
    async signIn() { ok(await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } })); },
    async signOut() { s.user = null; ok(await db.auth.signOut({ scope: 'local' })); },
    async saveFile(name, blob) {
      const a = document.createElement('a'), u = URL.createObjectURL(blob);
      a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    },
    async setName(name) { s.user = person(ok(await db.auth.updateUser({ data: { journal_name: name } })).user); },
    async load() {
      // Only decides if the menu shows "Website visitors". The database itself guards the numbers.
      db.rpc('is_site_owner').then(({ data }) => { s.owner = data === true; }, () => {});
      const [accounts, rules, trades] = await Promise.all([
        db.from('accounts').select('id,name,market,type,broker,currency,capital').order('created_at').then(ok),
        db.from('rules').select('id,rule_text,account_id').eq('is_active', true).order('position').order('created_at').then(ok),
        everyTrade()
      ]);
      // Rules and trades saved before accounts existed move into the first account.
      if (accounts.length) for (const [name, rows] of [['rules', rules], ['trades', trades]]) if (rows.some(x => !x.account_id)) {
        ok(await db.from(name).update({ account_id: accounts[0].id }).is('account_id', null)); rows.forEach(x => x.account_id ||= accounts[0].id);
      }
      // Photos are private, so each one needs a short-lived address made for this person.
      const need = trades.flatMap(t => [t.before_url, t.after_url]).filter(u => u?.startsWith('photo:'));
      for (let i = 0; i < need.length; i += 200) {
        const { data } = await box.createSignedUrls(need.slice(i, i + 200).map(u => u.slice(6)), 86400);
        (data || []).forEach(x => { if (x.signedUrl) urls.set('photo:' + x.path, x.signedUrl); });
      }
      // The database gives a trade's rules in any order, so they follow the order of the rule list.
      const spot = new Map(rules.map((r, i) => [r.id, i])), place = r => spot.get(r.rule_id) ?? 999;
      return {
        accounts: accounts.map(x => ({ ...x, broker: x.broker || '', capital: x.capital == null ? null : +x.capital })),
        rules: rules.map(r => ({ id: r.id, account: r.account_id, text: r.rule_text })),
        trades: trades.map(t => ({
          id: t.id, account: t.account_id, symbol: t.symbol, direction: t.direction, before: t.before_url || '', after: t.after_url || '',
          outcome: t.outcome, r: t.result_r == null ? null : +t.result_r, why: t.entry_note || '', note: t.note || '', opened: t.opened_at, closed: t.closed_at, money: t.money == null ? null : +t.money,
          lots: t.lots == null ? null : +t.lots, risk: t.risk == null ? null : +t.risk, parts: t.parts || [], pips: t.pips == null ? null : +t.pips,
          rules: t.trade_rules.sort((x, y) => place(x) - place(y)).map(r => ({ id: r.id, text: r.rule_text, followed: r.followed }))
        }))
      };
    },
    async addPhoto(blob) {
      const path = `${s.user.id}/${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
      const { error } = await box.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
      if (error) {
        const { data } = await box.list(s.user.id, { limit: s.photoLimit });
        if (data?.length >= s.photoLimit) error.friendly = `You have used all ${s.photoLimit} free photos. Paste a TradingView link, or delete a trade you no longer need.`;
        throw error;
      }
      return 'photo:' + path;
    },
    async dropPhotos(refs) { ok(await box.remove(refs.map(u => u.slice(6)))); },
    async saveAccount({ id, ...v }) {
      v.broker ||= null;
      if (id) { ok(await db.from('accounts').update(v).eq('id', id)); return id; }
      const { data, error } = await db.from('accounts').insert(v).select('id').single();
      if (error?.code === '42501') error.friendly = `The free plan has ${s.accountLimit} accounts. More are coming with the paid plan.`;
      if (error) throw error;
      return data.id;
    },
    async deleteAccount(id) { ok(await db.from('accounts').delete().eq('id', id)); },
    async addRule(text, account) { ok(await db.from('rules').insert({ rule_text: text, account_id: account })); },
    async editRule(id, text) { ok(await db.from('rules').update({ rule_text: text }).eq('id', id)); },
    async removeRule(id) { ok(await db.from('rules').update({ is_active: false }).eq('id', id)); },
    async addTrade(t) {
      return ok(await db.rpc('save_trade', {
        p_trade: { account_id: t.account, lots: t.lots == null ? '' : String(t.lots), risk: t.risk == null ? '' : String(t.risk), symbol: t.symbol, direction: t.direction, before_url: t.before, entry_note: t.why,
          ...(t.outcome && { after_url: t.after, outcome: t.outcome, money: String(t.money), result_r: t.r == null ? '' : String(t.r) }) },
        p_rules: t.rules.map(r => ({ rule_id: r.id, rule_text: r.text, followed: r.followed }))
      }));
    },
    // Changes only the values it is given. A trade with an outcome also gets a closing time.
    async updateTrade(id, { rules, ...v }) {
      for (const kept of rules ? [true, false] : []) { const ids = rules.filter(r => r.followed === kept).map(r => r.id); if (ids.length) ok(await db.from('trade_rules').update({ followed: kept }).in('id', ids)); }
      const name = { before: 'before_url', after: 'after_url', r: 'result_r', why: 'entry_note', opened: 'opened_at', closed: 'closed_at' }, row = Object.fromEntries(Object.entries(v).map(([k, x]) => [name[k] || k, x === '' ? null : x]));
      if (v.outcome) row.closed_at = ok(await db.from('trades').select('closed_at').eq('id', id).single()).closed_at || new Date().toISOString();
      ok(await db.from('trades').update(row).eq('id', id));
    },
    // Fills the owner's Google Form in the background, so each suggestion becomes a row in their Google Sheet.
    // The type must be spelled exactly like the option in the form (TYPE below).
    // Google does not let the page read its answer: only a lost connection shows up as an error here.
    async suggest(type, message) {
      await fetch(`https://docs.google.com/forms/d/e/${FORM.id}/formResponse`, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ [FORM.name]: s.user.name, [FORM.email]: s.user.email, [FORM.type]: TYPE[type], [FORM.message]: message }) });
    },
    async deleteTrade(id) { ok(await db.from('trades').delete().eq('id', id)); }
  };
  return s;
})();
