// Live store. The key is the public one. The database gives the numbers only to the owner's login.
const store = (() => {
  const db = supabase.createClient('https://cteepaespxayzwmooyfd.supabase.co', 'sb_publishable_f3HPvuKU0u_7K4PWvwDIYQ_3KiIeCny');
  const ask = async (name, args) => {
    const { data: s } = await db.auth.getSession();
    if (!s.session) return 'login';
    const { data, error } = await db.rpc(name, args);
    if (error?.code === '42501') return 'other';
    if (error) throw error;
    try { localStorage.fxOwner = 1; } catch {}
    return data;
  };
  return {
    load: days => ask('visitor_stats', { p_days: days }),
    users: () => ask('site_users')
  };
})();
