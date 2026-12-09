// 用法：node tools/stops.js [书 …]：核对行迹补点（books/_stops.js）
// 报出：键的人名未登记（本名键须在 _people.js，“名@卷”键须是该卷人物表里的人）；补点不落在此人出现的任何一卷的时间轴内（哪卷都显示不出来）；
// 与此人同一卷的在世事件同地（地名相同或相距 0.3 度内）且相差不到一年（已有事件，不必补）；同一人两条同年同地。
const fs = require('fs'), vm = require('vm');
const R = require('./root.js').R;
const ids = process.argv.slice(2).length ? process.argv.slice(2) : require('./books.js')();
const ld = (f, expr) => { const c = {}; vm.createContext(c); vm.runInContext(fs.readFileSync(f, 'utf8') + ';this.X=' + expr, c); return c.X; };
if (!fs.existsSync(`${R}/books/_stops.js`)) { console.log('共 0 处问题'); process.exit(0); }
const S = ld(`${R}/books/_stops.js`, 'STOPS'), common = ld(`${R}/books/_people.js`, 'commonOf');
const B = {}; for (const id of require('./books.js')()) B[id] = ld(`${R}/books/${id}/book.js`, '{BOOK,EVENTS,PEOPLE_RAW}');
const out = [];
for (const [key, list] of Object.entries(S)) {
  const [n, bk] = key.split('@');
  if (bk ? !(B[bk] && B[bk].PEOPLE_RAW.some(p => p[0] === n)) : !Object.keys(B).some(id => common(n, id))) { out.push(`「${key}」：${bk ? `卷 ${bk} 的人物表里没有此人` : '未登记在 _people.js，只在一卷的人物写成“名@卷”'}`); continue; }
  const vols = Object.entries(B).filter(([id, b]) => (bk ? id === bk : common(n, id)) && b.PEOPLE_RAW.some(p => p[0] === n));
  const seen = new Set();
  for (const [y, mo, pl, , ll] of list) {
    const inV = vols.filter(([, b]) => y >= b.BOOK.range[0] && y <= b.BOOK.range[1]);
    if (bk && !ids.includes(bk) || !bk && !vols.some(([id]) => ids.includes(id))) continue;
    if (!inV.length) out.push(`「${key}」${y} 年「${pl}」：不在此人所在各卷（${vols.map(([id]) => id).join('、')}）的时间轴内`);
    for (const [id, b] of inV) {
      const e = b.EVENTS.find(e => e.who.includes(n) && !(e.post || []).includes(n) && Math.abs(e.y + (e.mo - 1) / 12 - (y + (mo - 1) / 12)) < 1 && (e.p === pl || Math.hypot(e.ll[0] - ll[0], e.ll[1] - ll[1]) < 0.3));
      if (e) out.push(`「${key}」${y} 年「${pl}」：卷 ${id} 已有同地事件「${e.t}」（${e.y} 年）`);
    }
    const k = y + '|' + pl; if (seen.has(k)) out.push(`「${key}」${y} 年「${pl}」重复`); seen.add(k);
  }
}
out.forEach(s => console.log(s));
console.log(`共 ${out.length} 处问题`);
