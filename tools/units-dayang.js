// 生成大洋洲底图包（南洋舆图附卷）的陆地拼块 basemaps/dayang/units.topo.json。
// 用法：node tools/units-dayang.js <数据目录>（在 tools/ 下 npm i 之后）
// 数据目录里放：
//   ne_10m_admin_1_states_provinces.geojson、ne_10m_admin_0_countries.geojson   Natural Earth 1:1000 万（https://github.com/nvkelso/natural-earth-vector）
//   gb-<国>-ADM2.geojson   geoBoundaries 二级行政区（gbOpen 简化版）：
//     https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/<国>/ADM2/geoBoundaries-<国>-ADM2_simplified.geojson
// 范围跨过 180° 经线：太平洋诸国（SHIFT）西经的部分加 360°，让太平洋连成一片（d3 投影对经度取模，画出来不受影响）。
// 拼块：
//   澳大利亚、新西兰、巴布亚新几内亚与印度尼西亚的巴布亚、马鲁古用 geoBoundaries 的区在同一州、省之内按面积聚块（中心点 k-means）；斐济、所罗门群岛、瓦努阿图也按面积聚块；
//   其余太平洋岛屿（新喀里多尼亚、汤加、萨摩亚、法属波利尼西亚、库克群岛、夏威夷、密克罗尼西亚诸群岛等）取 Natural Earth 的国界，按岛群拆块（相距不到 ISLE_GAP 度的岛并成一块）。
//   范围内其余地方放进 nb，只画陆地、不分拼块。
// 拼块另带 s：所在的州、省或岛国名，UNIT_OVERRIDES 可写 '@名' 把整个一级行政区归一个种子点。拼块属性：n 名称，p 今国名（中文）。
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const dir = process.argv[2];
if (!dir) { console.error('用法：node tools/units-dayang.js <数据目录>'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'basemaps', 'dayang');
const shiftG = g => { const m = c => (typeof c[0] === 'number' ? (c[0] < 0 ? [c[0] + 360, c[1]] : c) : c.map(m)); return { ...g, coordinates: m(g.coordinates) }; };
// 只平移跨 180° 经线或在其以东的国家（全部平移会把跨本初子午线的国家拉成环绕全球的大块）
const SHIFT = new Set(['FJI', 'NZL', 'KIR', 'TON', 'WSM', 'ASM', 'PYF', 'COK', 'NIU', 'WLF', 'TUV', 'PCN', 'UMI', 'USA', 'RUS', 'TKL']);
const rd = (f, a3) => { const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const x of d.features) { const k = a3 || x.properties.ADM0_A3 || x.properties.adm0_a3; if (x.geometry && SHIFT.has(k)) x.geometry = shiftG(x.geometry); } return d; };
const MS = path.join(__dirname, 'node_modules', '.bin', 'mapshaper');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'dy-'));
process.on('exit', () => { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} });

// 国家：[中文今国名, 每个拼块的目标面积（平方千米；0 = 不聚合；也可按一级行政区名写成函数）, 只取这些一级行政区（不写则全取）]
const AUS_T = s => (/Western Australia|Northern Territory|South Australia/.test(s) ? 60000 : /Queensland/.test(s) ? 30000 : /Tasmania/.test(s) ? 6000 : /Capital|Jervis/.test(s) ? 0 : 15000);
const GB = {
  AUS: ['澳大利亚', AUS_T], NZL: ['新西兰', 4000], PNG: ['巴布亚新几内亚', 9000], FJI: ['斐济', 3000], SLB: ['所罗门群岛', 3000], VUT: ['瓦努阿图', 2500],
  IDN: ['印度尼西亚', s => (/^Papua/.test(s) ? 30000 : 5000), ['Papua', 'Papua Barat', 'Maluku', 'Maluku Utara']],
};
// 按岛群拆块：[中文今国名, 岛群间距（度）]；USA 只取夏威夷
const ISLES = { NCL: ['新喀里多尼亚', 1], TON: ['汤加', 0.8], WSM: ['萨摩亚', 1], ASM: ['美属萨摩亚', 1], PYF: ['法属波利尼西亚', 1.2], COK: ['库克群岛', 1.5], NIU: ['纽埃', 1], WLF: ['瓦利斯和富图纳', 1],
  TUV: ['图瓦卢', 1.5], KIR: ['基里巴斯', 2], MHL: ['马绍尔群岛', 2], FSM: ['密克罗尼西亚联邦', 2], PLW: ['帕劳', 1], GUM: ['关岛', 1], MNP: ['北马里亚纳群岛', 1], NRU: ['瑙鲁', 1], NFK: ['诺福克岛', 1], PCN: ['皮特凯恩群岛', 1] };
const HAWAII_GAP = 0.45;
const BIG = [110, -50, 235, 30];

const bboxOf = g => { let a = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = c => (typeof c[0] === 'number' ? (a = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[0]), Math.max(a[3], c[1])]) : c.forEach(walk));
  walk(g.coordinates); return a; };
const polysOf = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const centroid = g => { let A = 0, X = 0, Y = 0;
  for (const p of polysOf(g)) for (const [k, r] of p.entries()) { const sg = k ? -1 : 1;
    for (let i = 0; i + 1 < r.length; i++) { const c = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; A += sg * c; X += sg * (r[i][0] + r[i + 1][0]) * c; Y += sg * (r[i][1] + r[i + 1][1]) * c; } }
  return A ? [X / (3 * A), Y / (3 * A)] : bboxOf(g).slice(0, 2); };
// 面积（平方千米，按纬度余弦近似）
const areaKm = g => { let A = 0;
  for (const p of polysOf(g)) for (const [k, r] of p.entries()) { let a = 0; for (let i = 0; i + 1 < r.length; i++) a += (r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]) * Math.cos((r[i][1] + r[i + 1][1]) / 2 * Math.PI / 180);
    A += (k ? -1 : 1) * Math.abs(a) / 2; }
  return A * 111.32 * 111.32; };
const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j];
  if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const inGeom = (pt, g) => polysOf(g).some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h)));
const dist2 = (a, b) => { const dx = (a[0] - b[0]) * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180); return dx * dx + (a[1] - b[1]) ** 2; };

// 中心点 k-means：按面积加权，最远点初始化
function kmeans(items, k) {
  const C = [items.reduce((a, b) => (a.area > b.area ? a : b)).c.slice()];
  while (C.length < k) { let best = null, bd = -1; for (const it of items) { const d = Math.min(...C.map(c => dist2(it.c, c))); if (d > bd) { bd = d; best = it; } } C.push(best.c.slice()); }
  let as = new Array(items.length).fill(0);
  for (let it = 0; it < 30; it++) {
    as = items.map(x => { let bi = 0, bd = Infinity; C.forEach((c, i) => { const d = dist2(x.c, c); if (d < bd) { bd = d; bi = i; } }); return bi; });
    for (let i = 0; i < k; i++) { let w = 0, X = 0, Y = 0; items.forEach((x, j) => { if (as[j] === i) { w += x.area; X += x.c[0] * x.area; Y += x.c[1] * x.area; } }); if (w) C[i] = [X / w, Y / w]; }
  }
  return as;
}

const ADM0 = rd('ne_10m_admin_0_countries.geojson').features.filter(f => f.geometry);
const A1 = rd('ne_10m_admin_1_states_provinces.geojson').features.filter(f => f.geometry);
const units = [], nb = [];
let seq = 0;
for (const [a3, [cn, target, keep, lvl]] of Object.entries(GB)) {
  const ctry = ADM0.find(f => f.properties.ADM0_A3 === a3);
  const i = path.join(T, `g${seq}.json`), c = path.join(T, `c${seq}.json`), o = path.join(T, `o${seq++}.json`);
  const src = rd(`gb-${a3}-${lvl || 'ADM2'}.geojson`, a3);
  if (keep) { const ks = A1.filter(f => f.properties.adm0_a3 === a3 && keep.includes(f.properties.name)); src.features = src.features.filter(f => f.geometry && ks.some(s => inGeom(centroid(f.geometry), s.geometry))); }
  fs.writeFileSync(i, JSON.stringify(src));
  fs.writeFileSync(c, JSON.stringify({ type: 'FeatureCollection', features: [ctry] }));
  execFileSync(MS, ['-i', i, 'snap', '-clip', c, '-o', o, 'format=geojson'], { stdio: 'pipe' });
  const st = A1.filter(f => f.properties.adm0_a3 === a3 && (!keep || keep.includes(f.properties.name)));
  const items = JSON.parse(fs.readFileSync(o, 'utf8')).features.filter(f => f.geometry).map(f => {
    const cc = centroid(f.geometry); let s = st.find(s => inGeom(cc, s.geometry));
    if (!s && st.length) s = st.reduce((a, b) => (dist2(centroid(a.geometry), cc) < dist2(centroid(b.geometry), cc) ? a : b));
    return { f, c: cc, area: Math.max(1, areaKm(f.geometry)), s: s ? s.properties.name : '', n: (/^[?]*$/.test(f.properties.shapeName || '') ? '' : f.properties.shapeName).replace(/ (District|Province|Regency|City|Municipality|Township)$/i, '').trim() };
  });
  // 没有名字的市町村：按一级行政区编号
  const nn = {}; for (const it of items) if (!it.n) it.n = `${it.s || cn} ${(nn[it.s] = (nn[it.s] || 0) + 1)}`;
  const byS = {}; for (const it of items) (byS[it.s] = byS[it.s] || []).push(it);
  let nu = 0;
  for (const [s, arr] of Object.entries(byS)) {
    const tot = arr.reduce((a, b) => a + b.area, 0), w0 = arr.reduce((a, b) => a + b.area, 0);
    const cc = [arr.reduce((a, b) => a + b.c[0] * b.area, 0) / w0, arr.reduce((a, b) => a + b.c[1] * b.area, 0) / w0];
    const tg = typeof target === 'function' ? target(s, cc) : target, k = tg ? Math.max(1, Math.round(tot / tg)) : arr.length;
    const as = k >= arr.length ? arr.map((_, j) => j) : kmeans(arr, k);
    const groups = {}; arr.forEach((it, j) => (groups[as[j]] = groups[as[j]] || []).push(it));
    for (const [gi, g] of Object.entries(groups)) {
      const w = g.reduce((a, b) => a + b.area, 0), cx = [g.reduce((a, b) => a + b.c[0] * b.area, 0) / w, g.reduce((a, b) => a + b.c[1] * b.area, 0) / w];
      const ctr = g.reduce((a, b) => (dist2(a.c, cx) <= dist2(b.c, cx) ? a : b));
      const id = `gb-${a3}-${s}-${gi}`;
      for (const it of g) units.push({ type: 'Feature', properties: { n: ctr.n, p: cn, s, g: id }, geometry: it.f.geometry });
      nu++;
    }
  }
  console.log(a3, items.length, '→', nu);
}
// 岛群：把多面拆成单岛，相距不到 gap 度的岛并成一块，以最大的岛的序号命名
const isleUnits = (geom, cn, s, gap, tag) => {
  const ps = polysOf(geom).map(p => ({ p, c: centroid({ type: 'Polygon', coordinates: p }), a: areaKm({ type: 'Polygon', coordinates: p }) }));
  const grp = ps.map((_, i) => i), find = i => (grp[i] === i ? i : (grp[i] = find(grp[i])));
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (Math.sqrt(dist2(ps[i].c, ps[j].c)) < gap) grp[find(i)] = find(j);
  const G = {}; ps.forEach((x, i) => (G[find(i)] = G[find(i)] || []).push(x));
  Object.values(G).sort((a, b) => b.reduce((s, x) => s + x.a, 0) - a.reduce((s, x) => s + x.a, 0)).forEach((g, k) => {
    const big = g.reduce((a, b) => (a.a > b.a ? a : b));
    units.push({ type: 'Feature', properties: { n: `${s} ${k + 1}`, p: cn, s, g: `is-${tag}-${k}`, c: big.c.map(v => +v.toFixed(2)).join(',') }, geometry: { type: 'MultiPolygon', coordinates: g.map(x => x.p) } }); });
  return Object.keys(G).length; };
for (const [a3, [cn, gap]] of Object.entries(ISLES)) { const f = ADM0.find(f => f.properties.ADM0_A3 === a3); if (!f) { console.log('缺', a3); continue; }
  console.log(a3, isleUnits(f.geometry, cn, f.properties.NAME_EN || f.properties.NAME, gap, a3)); }
{ const h = A1.find(f => f.properties.adm0_a3 === 'USA' && f.properties.name === 'Hawaii'); console.log('Hawaii', isleUnits(h.geometry, '美国', 'Hawaii', HAWAII_GAP, 'HI')); }
// 范围内的其余陆地：只画陆地
for (const f of A1) { const a3 = f.properties.adm0_a3;
  const keep = GB[a3] && GB[a3][2]; if (!keep || keep.includes(f.properties.name)) continue;
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  nb.push({ type: 'Feature', properties: { n: f.properties.name, g: 'nb-' + f.properties.adm1_code }, geometry: f.geometry }); }
for (const f of A1) { if (f.properties.adm0_a3 !== 'USA' || f.properties.name === 'Hawaii') continue;
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  nb.push({ type: 'Feature', properties: { n: f.properties.name, g: 'nb-' + f.properties.adm1_code }, geometry: f.geometry }); }
for (const f of ADM0) {
  const a3 = f.properties.ADM0_A3; if (GB[a3] || ISLES[a3] || a3 === 'USA' || a3 === 'ATA') continue;
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  nb.push({ type: 'Feature', properties: { n: f.properties.NAME_EN || f.properties.NAME, g: 'nb-' + a3 }, geometry: f.geometry });
}
// 同名拼块加州、省名（或今国名）区分
const ids = {}; for (const u of units) ids[u.properties.g] = u;
const nm = {}; for (const u of Object.values(ids)) (nm[u.properties.n] = nm[u.properties.n] || new Set()).add(u.properties.g);
const label = {};
for (const u of Object.values(ids)) { const n = u.properties.n; label[u.properties.g] = nm[n].size > 1 || false ? `${n} (${u.properties.s || u.properties.p})` : n; }
const cnt2 = {}; for (const l of Object.values(label)) cnt2[l] = (cnt2[l] || 0) + 1;
for (const g of Object.keys(label)) if (cnt2[label[g]] > 1) label[g] = `${label[g]} ${g.slice(-2).replace('-', '')}`;
for (const u of units) u.properties.n = label[u.properties.g];

{ const cc = {}; for (const u of units) cc[u.properties.p] = (cc[u.properties.p] || 0) + 1; if (process.env.DY_DEBUG) console.log(cc); }
const all = { type: 'FeatureCollection', features: [...units.map(f => ({ ...f, properties: { ...f.properties, k: 'u' } })), ...nb.map(f => ({ ...f, properties: { ...f.properties, k: 'nb' } }))] };
fs.writeFileSync(path.join(T, 'all.json'), JSON.stringify(all)); if (process.env.DY_DEBUG) fs.writeFileSync(process.env.DY_DEBUG, JSON.stringify(all));
console.log('原始拼块', units.length, '· 范围外', nb.length);
execFileSync(MS, ['-i', path.join(T, 'all.json'), 'snap', 'snap-interval=0.0002', '-clip', 'bbox=' + BIG.join(','),
  '-dissolve2', 'g', 'copy-fields=n,p,s,k,c',
  '-clean', 'gap-fill-area=0.004', 'snap-interval=0.0002',
  '-simplify', 'weighted', 'percentage=' + (process.env.DY_SIMPLIFY || '6%'), 'keep-shapes',
  '-clean',
  '-filter-slivers', 'min-area=0.00005',
  '-each', 'delete g',
  '-split', 'k',
  '-each', 'delete k',
  '-o', path.join(T, 'out.topo.json'), 'format=topojson', 'quantization=80000', 'combine-layers'], { stdio: 'inherit' });
const topo = JSON.parse(fs.readFileSync(path.join(T, 'out.topo.json'), 'utf8'));
const o = topo.objects, key = v => Object.keys(o).find(k => k === v || k.endsWith('-' + v)), U = o[key('u')], N = o[key('nb')];
if (!U || !N) { console.error('拆层失败：', Object.keys(o)); process.exit(1); }
topo.objects = { units: U, nb: N };
for (const g of N.geometries) g.properties = { n: g.properties.n };
// 化简与去碎片后没剩下几何的拼块（小环礁）直接去掉，不留空对象
U.geometries = U.geometries.filter(g => g.type && g.arcs && g.arcs.length);
for (const g of U.geometries) { if (!g.properties.s) delete g.properties.s; delete g.properties.c; }
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'units.topo.json'), JSON.stringify(topo));
const names = U.geometries.map(g => g.properties.n), dup = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
console.log('units.topo.json', U.geometries.length, '拼块,', N.geometries.length, '范围外,', Math.round(fs.statSync(path.join(OUT, 'units.topo.json')).size / 1024), 'KB', dup.length ? '重名：' + dup.join('、') : '');
