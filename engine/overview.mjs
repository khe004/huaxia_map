// 目录页“总览”：历代疆域总览（可拖动）与历代纪年的朝代并立条带，由 build-series.mjs 调用。
// 疆域：取各卷卷末一刻，加上谭其骧《中国历史地图集》各册总图的年份（落在哪卷就按哪卷的快照），
// 用与引擎相同的“现代地级拼块 → 种子点 → 势力”归属（tools/land.js）给 basemaps/china/overview.json 的简化拼块上色。
import { createRequire } from 'node:module';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const { land, stateAt } = require('../tools/land.js');

// 谭图各册总图的年份
const REP = [[-210, '秦'], [2, '西汉'], [140, '东汉'], [262, '三国'], [281, '西晋'], [382, '东晋十六国'], [497, '南北朝'], [546, '南北朝'], [572, '南北朝'],
  [612, '隋'], [669, '唐'], [741, '唐'], [820, '唐'], [943, '五代十国'], [1111, '北宋'], [1142, '南宋'], [1330, '元'], [1433, '明'], [1582, '明'], [1820, '清']];
const fy = y => (y < 0 ? `前${-y}` : `${y}`);

// r 读仓库根目录的文件（底图），rd 读合集根目录的文件（各卷）；不传 rd 时同 r
// 另一套合集可在 series.json 里写 basemap（底图包）、overviewYears（[[年, 名], …] 代替谭图总图年份）、repLabel（帧说明，{} 处填名）、strip（纪年条带的起止年）
export function overview(S, r, rd = r) {
  // 底图包：各卷按 BOOK.basemap（未写的取 series.json 的 basemap）；几卷底图不同时（如列国舆图），每帧注明所用底图 b，页面按帧换图
  const GS = {}, gOf = bm => (GS[bm] ||= JSON.parse(r(`./basemaps/${bm}/overview.json`)));
  const vols = S.books.map(b => {
    const c = {}; vm.createContext(c);
    vm.runInContext(rd(`./books/${b.id}/book.js`) + ';this.X={BOOK,FACTIONS,SEEDS_RAW,SNAPSHOTS,EVENTS,UNIT_OVERRIDES:typeof UNIT_OVERRIDES!=="undefined"?UNIT_OVERRIDES:{}}', c);
    const X = c.X, ts = X.EVENTS.map(e => e.y + (e.mo - 1) / 12);
    const bm = X.BOOK.basemap || S.basemap || 'china';
    return { id: b.id, X, L: land(X), bm, G: gOf(bm), t0: Math.min(...ts), t1: Math.max(...ts) };
  });
  // 一帧：某卷某时刻各拼块的势力（帧内调色板序号，'.' 为不着色），以及标签位置
  const frame = (k, t, y, rep) => {
    const V = vols[k], G = V.G, cur = stateAt(V.X, t), pal = [], pi = new Map(), a = new Array(G.units.length).fill('.');
    const acc = [];
    for (const u of V.L.assign) {
      const f = cur[u.j], F = V.X.FACTIONS[f];
      if (!F || F.blank) continue;
      if (!pi.has(f)) { pi.set(f, pal.length); pal.push(f); acc.push({ A: 0, X: 0, Y: 0, us: [] }); }
      const q = pi.get(f), [cx, cy, ar] = G.c[u.i];
      a[u.i] = String.fromCharCode(48 + q);
      acc[q].A += ar; acc[q].X += cx * ar; acc[q].Y += cy * ar; acc[q].us.push(u.i);
    }
    const nm = (F, f) => { const v = F.name ? F.name(t) : f; return String(v); };
    const mn = (F, f) => { const v = F.mapName ? F.mapName(t) : nm(F, f); return String(v).replace(/（[^）]*）/g, ''); };
    const fs = pal.map((f, q) => {
      const F = V.X.FACTIONS[f], o = acc[q];
      // 标签放在离面积加权中心最近的那块拼块的质心上（飞地多的势力不至于落在别家地盘里）
      let lx = null, ly = null;
      if (o.A > 900) { const mx = o.X / o.A, my = o.Y / o.A; let bd = Infinity; for (const i of o.us) { const [x, yy] = G.c[i], d = (x - mx) ** 2 + (yy - my) ** 2; if (d < bd) { bd = d; lx = x; ly = yy; } } }
      return [F.color, mn(F, f), nm(F, f), lx, ly, Math.round(o.A)];
    });
    const fr = { t, y, k, rep: rep || null, f: fs, a: a.join('') };
    if (multi) fr.b = V.bm;
    return fr;
  };
  const multi = Object.keys(GS).length > 1, frames = [];
  // 各卷卷末
  vols.forEach((V, k) => frames.push(frame(k, V.t1, Math.floor(V.t1), null)));
  // 谭图总图年份：落在哪卷就取哪卷（几卷都含时取离两端最远的一卷），取该年年中
  // 第三项可指定卷 id（西方舆图几卷年代重叠而地理范围不同，按年份挑卷会挑错）；第四项可指定取哪一刻（默认该年年中，
  // 如 1947 年 8 月印巴分治要取年末才看得到）
  for (const [y, n, pin, at] of S.overviewYears || REP) {
    let best = pin ? vols.findIndex(V => V.id === pin) : -1, bd = -1;
    if (best < 0) vols.forEach((V, k) => { const a = V.X.BOOK.range[0], b = V.X.BOOK.range[1]; if (y >= a && y <= b) { const d = Math.min(y - a, b - y); if (d > bd) { bd = d; best = k; } } });
    if (best >= 0) frames.push(frame(best, at ?? y + 0.5, y, n));
  }
  // 条带上的政权若年代里一帧也没有（点击会跳到存续期外），在其年代中点补一帧；注明卷的只在该卷补
  // 先按 dynasties() 的规则把分卷写的同一政权合成一条，免得逐段各补一帧；未注卷时先在主底图的正卷里找，找不到再看附卷与别的底图
  // （南洋合集的大洋洲附卷年代跨度更宽，按年代挑卷会把东南亚政权补到大洋洲底图上）
  let D = [];
  try { const c = {}; vm.createContext(c); vm.runInContext(rd('./books/_dynasties.js') + ';this.D=DYNASTIES', c); for (const d of c.D) { const m = d[3] !== 'p' && !d[4] && D.find(x => x[0] === d[0] && x[3] === d[3] && !x[4] && x[2] === d[1]); if (m) m[2] = d[2]; else D.push(d.slice()); } } catch { }
  const mainBm = S.basemap || 'china', isApx = V => /^附卷/.test(((S.books || []).find(b => b.id === V.id) || {}).era || '');
  const tiers = [V => V.bm === mainBm && !isApx(V), V => V.bm === mainBm, () => true];
  for (const [, a, b, , v] of D) {
    const vk = v ? vols.findIndex(V => V.id === v) : -1;
    // 未注卷的政权只认主底图上的帧（双底图合集的附卷帧画的是另一片地方，不算已有）
    if (frames.some(f => f.y >= a && f.y <= b && (vk < 0 ? vols[f.k].bm === mainBm : f.k === vk))) continue;
    const m = (a + b) / 2;
    let best = vk;
    for (const ok of vk < 0 ? tiers : []) {
      let bd = -Infinity;
      vols.forEach((V, k) => { if (!ok(V)) return; const [ra, rb] = V.X.BOOK.range; if (m >= ra && m <= rb) { const d = Math.min(m - ra, rb - m); if (d > bd) { bd = d; best = k; } } });
      if (best >= 0) break;
    }
    if (best < 0) continue;
    const [ra, rb] = vols[best].X.BOOK.range, t = Math.min(Math.max(m, Math.max(a, ra)), Math.min(b, rb) + 0.99);
    const fr = frame(best, t, Math.floor(t), null); fr.mid = 1; frames.push(fr);
  }
  frames.sort((p, q) => p.t - q.t || (p.rep ? 1 : -1));
  // 同一年的卷末帧与总图帧并存时只留总图帧（几套底图的合集只在同一卷时去掉，别卷的卷末帧画的是另一片地方）
  const out = frames.filter((f, i) => !(!f.rep && frames.some(g => g !== f && g.rep && g.y === f.y && (!multi || g.k === f.k))));
  const G = gOf(S.basemap || 'china');
  const o = { w: G.w, h: G.h, units: G.units, nb: G.nb, frames: out, books: vols.map(V => { const m = /^附卷[一二三四五六七八九十]+/.exec(((S.books || []).find(b => b.id === V.id) || {}).era || ''); return m ? [V.id, V.X.BOOK.brand, V.X.BOOK.range, m[0]] : [V.id, V.X.BOOK.brand, V.X.BOOK.range]; }) };
  if (multi) { delete o.units; delete o.nb; o.maps = Object.fromEntries(Object.entries(GS).map(([k, g]) => [k, { units: g.units, nb: g.nb, vb: (S.overviewVb || {})[k] || g.vb || '-170 -110 1250 990' }])); }
  // 华夏舆图沿用原有的默认值，不写进数据（目录页产物不变）
  if (S.repLabel) o.repLabel = S.repLabel;
  if (S.strip) o.strip = S.strip;
  if (S.stripPx) o.stripPx = S.stripPx;
  if (S.stripTick) o.stripTick = S.stripTick;
  Object.defineProperty(o, 'vb', { value: G.vb || '-170 -110 1250 990', enumerable: false });
  return o;
}

// 朝代条带：books/_dynasties.js，按类别分组、组内首次适配分行
export function dynasties(rd) {
  const c = {}; vm.createContext(c); vm.runInContext(rd('./books/_dynasties.js') + ';this.D=DYNASTIES', c);
  // 类别：p 时期在最上，其余按 z、n、b、x 与各合集自定的类别（如西域的 o、s，东北亚的 k、j）首次出现的顺序
  // 按卷分段写的同一政权（同名、同类、首尾相接、未注卷）合成一条，免得一个政权被切成几段、泳道暴涨
  const D = [];
  for (const d of c.D) { const m = d[3] !== 'p' && !d[4] && D.find(x => x[0] === d[0] && x[3] === d[3] && !x[4] && x[2] === d[1]); if (m) m[2] = d[2]; else D.push(d.slice()); }
  c.D = D;
  const order = [...new Set(['p', 'z', 'n', 'b', 'x', ...c.D.map(d => d[3])])], rows = [];
  for (const g of order) {
    const lanes = [];
    for (const [n, a, b, k, v] of c.D.filter(d => d[3] === g).sort((p, q) => p[1] - q[1])) {
      let li = lanes.findIndex(e => e < a); if (li < 0) { li = lanes.length; lanes.push(-Infinity); }
      lanes[li] = b; rows.push([n, a, b, g, rows.filter(x => x[3] !== g).length ? 0 : 0, li, v]);
    }
    rows.forEach(x => { if (x[3] === g) x[4] = lanes.length; });
  }
  // 行号：各组依次排下去
  let base = 0; const out = [];
  for (const g of order) { const rs = rows.filter(x => x[3] === g); const nl = rs.length ? Math.max(...rs.map(x => x[5])) + 1 : 0; rs.forEach(x => out.push(x[6] ? [x[0], x[1], x[2], g, base + x[5], x[6]] : [x[0], x[1], x[2], g, base + x[5]])); base += nl; }
  return { rows: out, lanes: base };
}
export { fy };
