// Live store: saves to Supabase. The key below is the public one, made to be seen in a website.
// Row level security in the database is what keeps each person's trades private.
const store = (() => {
  const db = supabase.createClient('https://cteepaespxayzwmooyfd.supabase.co', 'sb_publishable_f3HPvuKU0u_7K4PWvwDIYQ_3KiIeCny');
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  const urls = new Map(), box = db.storage.from('charts');
  const s = {
    user: null,
    photoLimit: 50,
    photo: ref => urls.get(ref) || '',
    async init() {
      const { data } = await db.auth.getSession();
      s.user = data.session?.user ?? null;
      db.auth.onAuthStateChange((event, session) => {
        const had = !!s.user; s.user = session?.user ?? null;
        if (had && !s.user) location.reload();
      });
      if (location.hash || location.search) history.replaceState(null, '', location.pathname);
    },
    async signIn() { ok(await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } })); },
    async signOut() { s.user = null; ok(await db.auth.signOut({ scope: 'local' })); },
    async load() {
      const [rules, trades, prof] = await Promise.all([
        db.from('rules').select('id,rule_text').eq('is_active', true).order('position').order('created_at').then(ok),
        db.from('trades').select('*,trade_rules(rule_text,followed)').order('opened_at', { ascending: false }).limit(1000).then(ok),
        db.from('profiles').select('chart_mode').maybeSingle().then(ok)
      ]);
      // Photos are private, so each one needs a short-lived address made for this person.
      const need = trades.flatMap(t => [t.before_url, t.after_url]).filter(u => u?.startsWith('photo:'));
      for (let i = 0; i < need.length; i += 200) {
        const { data } = await box.createSignedUrls(need.slice(i, i + 200).map(u => u.slice(6)), 86400);
        (data || []).forEach(x => { if (x.signedUrl) urls.set('photo:' + x.path, x.signedUrl); });
      }
      return {
        mode: prof?.chart_mode || 'both',
        rules: rules.map(r => ({ id: r.id, text: r.rule_text })),
        trades: trades.map(t => ({
          id: t.id, symbol: t.symbol, direction: t.direction, before: t.before_url || '', after: t.after_url || '',
          outcome: t.outcome, r: t.result_r == null ? null : +t.result_r, why: t.entry_note || '', note: t.note || '', opened: t.opened_at,
          rules: t.trade_rules.map(r => ({ text: r.rule_text, followed: r.followed }))
        }))
      };
    },
    async setMode(m) { ok(await db.from('profiles').upsert({ id: s.user.id, chart_mode: m })); },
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
    async addRule(text) { ok(await db.from('rules').insert({ rule_text: text })); },
    async editRule(id, text) { ok(await db.from('rules').update({ rule_text: text }).eq('id', id)); },
    async removeRule(id) { ok(await db.from('rules').update({ is_active: false }).eq('id', id)); },
    async addTrade(t) {
      ok(await db.rpc('save_trade', {
        p_trade: { symbol: t.symbol, direction: t.direction, before_url: t.before, entry_note: t.why, after_url: t.after || '', outcome: t.outcome || '', result_r: t.r == null ? '' : String(t.r), note: t.note || '' },
        p_rules: t.rules.map(r => ({ rule_id: r.id, rule_text: r.text, followed: r.followed }))
      }));
    },
    async finishTrade(id, v) {
      const old = ok(await db.from('trades').select('closed_at').eq('id', id).single());
      ok(await db.from('trades').update({ outcome: v.outcome, before_url: v.before || null, after_url: v.after || null, result_r: v.r, note: v.note || null, entry_note: v.why || null, closed_at: old.closed_at || new Date().toISOString() }).eq('id', id));
    },
    async deleteTrade(id) { ok(await db.from('trades').delete().eq('id', id)); }
  };
  return s;
})();
