// Live store. The key is the public one. The database gives the numbers only to the owner's login.
const store = (() => {
  const db = supabase.createClient('https://cteepaespxayzwmooyfd.supabase.co', 'sb_publishable_f3HPvuKU0u_7K4PWvwDIYQ_3KiIeCny');
  return {
    async load(days) {
      const { data: s } = await db.auth.getSession();
      if (!s.session) return 'login';
      const { data, error } = await db.rpc('visitor_stats', { p_days: days });
      if (error?.code === '42501') return 'other';
      if (error) throw error;
      try { localStorage.fxOwner = 1; } catch {}
      return data;
    }
  };
})();
