// Counts visits for the owner's private page at /visitors/. Sends no name, no email and no page address.
// The database also notes the time and the IP address of the connection (kept 30 days).
// It sends: which page, where the visit came from, phone or computer, country (from the device's clock) and a random number that stands for this browser.
(() => {
  try {
    if (!/(^|\.)fxperts\.in$/.test(location.hostname) || navigator.webdriver || /bot|crawl|spider|preview|facebookexternalhit/i.test(navigator.userAgent)) return;
    const box = localStorage, ua = navigator.userAgent;
    if (box.fxOwner) return; // set by /visitors/, so the owner's own visits are not counted
    const id = box.fxVisitor ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    let host = ''; try { host = new URL(document.referrer).hostname; } catch {}
    // A login comes back from Google and Supabase, which is not a visit from Google search.
    const sites = [['instagram', /(^|\.)instagram\.com$/], ['whatsapp', /(^|\.)(whatsapp\.com|wa\.me)$/], ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/], ['google', /^(www\.)?google\.[a-z.]+$/], ['facebook', /(^|\.)(facebook\.com|fb\.com)$/], ['telegram', /(^|\.)(telegram\.org|t\.me)$/], ['direct', /^$|(^|\.)(fxperts\.in|supabase\.co)$|^accounts\.google\./]];
    const tag = new URLSearchParams(location.search).get('from');
    const source = sites.some(([name]) => name === tag) ? tag : /Instagram/.test(ua) ? 'instagram' : /FBAN|FBAV/.test(ua) ? 'facebook' : (sites.find(([, test]) => test.test(host)) || ['other'])[0];
    const device = /iPad|Tablet/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'tablet' : /Mobi|iPhone/.test(ua) ? 'phone' : 'computer';
    const zones = { 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Dubai': 'AE', 'Asia/Qatar': 'QA', 'Asia/Riyadh': 'SA', 'Asia/Kuwait': 'KW', 'Asia/Muscat': 'OM', 'Asia/Bahrain': 'BH', 'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Berlin': 'DE', 'Asia/Singapore': 'SG', 'Asia/Kuala_Lumpur': 'MY', 'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU' };
    const place = zones[Intl.DateTimeFormat().resolvedOptions().timeZone] || 'ZZ';
    const send = page => fetch('https://cteepaespxayzwmooyfd.supabase.co/rest/v1/rpc/count_visit', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', apikey: 'sb_publishable_f3HPvuKU0u_7K4PWvwDIYQ_3KiIeCny' },
      body: JSON.stringify({ p_visitor: id, p_page: page, p_source: source, p_device: device, p_place: place })
    }).catch(() => {});
    send(location.pathname.startsWith('/journal') ? 'journal' : 'home');
    addEventListener('click', e => { if (e.target.closest?.('a[href*="wa.me/"]')) send('whatsapp'); });
  } catch {} // Counting must never break the page.
})();
