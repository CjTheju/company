// Makes the trade statement as a PDF, on the person's own phone or computer. Loaded only when someone asks for one.
async function makeStatement(d) {
  const NAVY = '#0B1426', BLUE = '#2855E8', SOFT = '#46536B', LINE = '#C8D1E0', PALE = '#F5F7FA';
  const W = 595.28, H = 841.89, M = 40, IN = W - M * 2, END = H - 54;
  const doc = new jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
  for (const [file, style] of [['lato-400.ttf', 'normal'], ['lato-900.ttf', 'bold']]) {
    const r = await fetch('assets/' + file); if (!r.ok) throw new Error('font');
    const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    doc.addFileToVFS(file, btoa(s)); doc.addFont(file, 'Lato', style);
  }

  // Lato has no ₹, Malayalam, Hindi or emoji. Those lines are drawn by the browser and placed as small pictures.
  const LATIN = /^[\x20-\x7E\xA0-\xFF\u2013\u2014\u2018-\u201A\u201C-\u201E\u2022\u2026\u20AC\u2212]*$/, K = 3;
  const cv = document.createElement('canvas'), cx = cv.getContext('2d');
  const face = (size, bold) => `${bold ? 900 : 400} ${size}px Lato, sans-serif`;
  const use = (size, bold, color) => { doc.setFont('Lato', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(color || NAVY); };
  const wide = (s, size, bold) => { if (LATIN.test(s)) { use(size, bold); return doc.getTextWidth(s); } cx.font = face(size, bold); return cx.measureText(s).width; };
  function put(s, x, y, { size = 10, bold, color = NAVY, right } = {}) {
    s = String(s); if (!s) return;
    if (LATIN.test(s)) { use(size, bold, color); doc.text(s, x, y, right ? { align: 'right' } : undefined); return; }
    const w = wide(s, size, bold) + 2, h = size * 1.7;
    cv.width = Math.ceil(w * K); cv.height = Math.ceil(h * K);
    cx.setTransform(K, 0, 0, K, 0, 0); cx.font = face(size, bold); cx.fillStyle = color; cx.fillText(s, 0, size * 1.2);
    doc.addImage(cv.toDataURL('image/png'), 'PNG', right ? x - w + 2 : x, y - size * 1.2, cv.width / K, cv.height / K, undefined, 'FAST');
  }
  const letters = s => typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(s)].map(x => x.segment) : [...s];
  function wrap(text, width, size, bold) {
    const out = [];
    for (const para of String(text).split(/\r?\n/)) {
      let line = '';
      for (const word of para.replace(/\t/g, ' ').split(/ +/)) {
        if (wide(line ? line + ' ' + word : word, size, bold) <= width) { line = line ? line + ' ' + word : word; continue; }
        if (line) out.push(line); line = '';
        if (wide(word, size, bold) <= width) { line = word; continue; }
        for (const c of letters(word)) { if (line && wide(line + c, size, bold) > width) { out.push(line); line = ''; } line += c; }
      }
      if (line) out.push(line);
    }
    return out;
  }
  const cut = (s, width, size, bold) => { const l = wrap(s, width, size, bold); return l.length > 1 ? wrap(s, width - 10, size, bold)[0] + '…' : l[0] || ''; };
  const rule = (y, c = LINE) => { doc.setDrawColor(c); doc.setLineWidth(.7); doc.line(M, y, W - M, y); };

  // Top of the first page
  const logo = new Image(); logo.src = 'assets/logo-dark.svg'; await logo.decode();
  const lc = document.createElement('canvas'); lc.width = 1080; lc.height = 390; lc.getContext('2d').drawImage(logo, 0, 0, 1080, 390);
  doc.setFillColor(NAVY); doc.rect(0, 0, W, 92, 'F'); doc.addImage(lc.toDataURL('image/png'), 'PNG', M - 12, 17, 160, 57.8, undefined, 'FAST');
  put('Trade statement', W - M, 45, { size: 20, bold: 1, color: '#FFFFFF', right: 1 }); put(d.period, W - M, 63, { size: 10.5, color: LINE, right: 1 });
  let y = 122;
  put(cut(d.name, IN / 2 - 12, 15, 1), M, y, { size: 15, bold: 1 }); put(cut(d.account, IN / 2 - 12, 15, 1), W / 2 + 6, y, { size: 15, bold: 1 });
  put(cut(d.email, IN / 2 - 12, 10), M, y + 17, { color: SOFT }); y += 17;
  for (const l of wrap(d.about, IN / 2 - 12, 10)) { put(l, W / 2 + 6, y, { color: SOFT }); y += 14; }
  y += 8;

  // Summary
  const cw = (IN - 30) / 4;
  d.tiles.forEach(([k, v], i) => {
    const x = M + (i % 4) * (cw + 10), t = y + Math.floor(i / 4) * 60; doc.setFillColor(PALE); doc.roundedRect(x, t, cw, 50, 5, 5, 'F');
    put(k, x + 10, t + 18, { size: 9, color: SOFT }); let z = 15; while (z > 8 && wide(v, z, 1) > cw - 20) z -= .5; put(v, x + 10, t + 37, { size: z, bold: 1 });
  });
  y += Math.ceil(d.tiles.length / 4) * 60 + 4;
  for (const l of d.remarks.flatMap(r => wrap(r, IN, 9))) { put(l, M, y + 8, { size: 9, color: SOFT }); y += 13; }

  const page = () => { doc.addPage(); y = M + 10; };
  const title = s => { if (y + 90 > END) page(); y += 26; put(s, M, y, { size: 14, bold: 1 }); y += 12; };

  // Table
  const cols = [['Date', 0], ['Trade', 78], ['How it ended', 190], ['Rules', 322], [d.unit, 440, 1], ['R', IN, 1]];
  const head = () => { y += 14; cols.forEach(([n, x, r]) => put(n, M + x, y, { size: 9, color: SOFT, right: r })); y += 7; rule(y, '#7D8AA3'); };
  title('Trades'); head();
  d.rows.forEach(t => {
    if (y + 20 > END) { page(); head(); }
    y += 14;
    [t.date, cut(t.trade, 106, 9.5, 1), t.end, t.kept, t.money, t.r].forEach((v, i) => put(v, M + cols[i][1], y, { size: 9.5, bold: i === 1 || i === 4, color: i === 4 && t.won ? BLUE : NAVY, right: cols[i][2] }));
    y += 6; rule(y, '#E1E7F0');
  });

  // Rules and notes of each trade
  title('Rules and notes');
  d.rows.forEach(t => {
    const lines = [['Followed', t.followed.join('; ')], ['Skipped', t.skipped.join('; ')], ['Before entry', t.why], ['After exit', t.note]].filter(x => x[1]).map(([k, v]) => [k, wrap(v, IN - 80, 9.5)]);
    const tall = 34 + lines.reduce((s, l) => s + l[1].length * 13 + 3, 0) + (t.links.length ? 16 : 0);
    if (y + Math.min(tall, 200) > END) page();
    y += 18; put(cut(`${t.trade}, ${t.date}`, 330, 10.5, 1), M, y, { size: 10.5, bold: 1 }); put(t.result, W - M, y, { size: 10, bold: 1, color: t.won ? BLUE : NAVY, right: 1 }); y += 3;
    for (const [k, l] of lines) { l.forEach((s, i) => { if (y + 13 > END) page(); y += 13; if (!i) put(k, M, y, { size: 9.5, color: SOFT }); put(s, M + 80, y, { size: 9.5 }); }); y += 3; }
    if (t.links.length) { if (y + 13 > END) page(); y += 13; put('Charts', M, y, { size: 9.5, color: SOFT }); let x = M + 80; for (const [n, u] of t.links) { use(9.5, 0, BLUE); doc.textWithLink(n, x, y, { url: u }); x += wide(n, 9.5) + 16; } y += 3; }
    y += 7; rule(y, '#E1E7F0');
  });

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); rule(H - 40);
    put(`From trades typed into FXPERTS Journal. This is not a broker statement. Made on ${d.made}.`, M, H - 26, { size: 8.5, color: SOFT }); put(`Page ${i} of ${n}`, W - M, H - 26, { size: 8.5, color: SOFT, right: 1 });
  }
  doc.setProperties({ title: `Trade statement, ${d.account}`, creator: 'FXPERTS Journal' });
  return doc.output('blob');
}
