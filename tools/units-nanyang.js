// 生成南洋舆图底图包的陆地拼块 basemaps/nanyang/units.topo.json。
// 用法：node tools/units-nanyang.js <数据目录>（在 tools/ 下 npm i 之后）
// 数据目录里放：
//   ne_10m_admin_1_states_provinces.geojson、ne_10m_admin_0_countries.geojson   Natural Earth 1:1000 万（https://github.com/nvkelso/natural-earth-vector）
//   gb-<国>-ADM2.geojson   geoBoundaries 二级行政区（gbOpen 简化版）：
//     https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/<国>/ADM2/geoBoundaries-<国>-ADM2_simplified.geojson
// 拼块：
//   缅甸用 geoBoundaries 的镇区（ADM3）按面积聚块；老挝、马来西亚、菲律宾、文莱用 geoBoundaries 的区（菲律宾为省）不聚合；泰国、越南、柬埔寨、东帝汶、新加坡、印度尼西亚与中国的云南、广西、广东、海南
//   在同一省、州之内按面积聚块（中心点 k-means），聚成的拼块以最靠近中心的那个县命名，后加省名；每国都裁到 Natural Earth 的国界以内。
//   印度东北诸邦与孟加拉国吉大港、锡尔赫特两区整个作一块（Natural Earth 一级行政区），台湾整个作一块。范围内其余地方放进 nb，只画陆地、不分拼块。
// 拼块另带 s：所在的都道府县、道、省、州（Natural Earth 一级行政区英文名），UNIT_OVERRIDES 可写 '@名' 或 '@今国名/名' 把整个一级行政区归一个种子点。
// 拼块属性：n 名称，p 今国名（中文）。
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const dir = process.argv[2];
if (!dir) { console.error('用法：node tools/units-nanyang.js <数据目录>'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'basemaps', 'nanyang');
const rd = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const MS = path.join(__dirname, 'node_modules', '.bin', 'mapshaper');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-'));
process.on('exit', () => { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} });

// 国家：[中文今国名, 每个拼块的目标面积（平方千米；0 = 不聚合；也可按一级行政区名与中心写成函数）, 只取这些一级行政区（不写则全取）]
const CN_KEEP = ['Yunnan', 'Guangxi', 'Guangdong', 'Hainan'];
const IDN_T = s => (/^Jawa|Jakarta|Banten|Yogyakarta|^Bali$/.test(s) ? 3000 : /^Maluku Utara/.test(s) ? 0 : /^Kalimantan/.test(s) ? 14000 : /^Papua/.test(s) ? 30000 : /^Sumatera|Aceh|Riau|Jambi|Bengkulu|Lampung/.test(s) ? 7000 : 5000);
const GB = {
  MMR: ['缅甸', 2500, null, 'ADM3'], LAO: ['老挝', 0], MYS: ['马来西亚', 0], PHL: ['菲律宾', 0], BRN: ['文莱', 1500],
  THA: ['泰国', 2500], VNM: ['越南', 1600], KHM: ['柬埔寨', 2500], TLS: ['东帝汶', 3000], SGP: ['新加坡', 2000],
  IDN: ['印度尼西亚', IDN_T],
  CHN: ['中国', s => (s === 'Hainan' ? 3500 : s === 'Yunnan' ? 9000 : 7000), CN_KEEP],
};
const WHOLE = { TWN: '中国台湾' };
// 整个一级行政区作一块：[国, 一级行政区英文名, 中文今国名]（这些国家其余的一级行政区进 nb）
const A1WHOLE = { IND: ['印度', ['Arunachal Pradesh', 'Assam', 'Nagaland', 'Manipur', 'Mizoram', 'Tripura', 'Meghalaya']], BGD: ['孟加拉国', ['Chittagong', 'Sylhet']] };
const BIG = [86, -12, 142, 30];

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
  const src = rd(`gb-${a3}-${lvl || 'ADM2'}.geojson`);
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
// 中国、俄罗斯在范围内而不取拼块的一级行政区：只画陆地
for (const f of A1) { const a3 = f.properties.adm0_a3;
  if (A1WHOLE[a3]) { const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
    if (A1WHOLE[a3][1].includes(f.properties.name)) units.push({ type: 'Feature', properties: { n: f.properties.name, p: A1WHOLE[a3][0], s: f.properties.name, g: 'a1-' + f.properties.adm1_code }, geometry: f.geometry });
    else nb.push({ type: 'Feature', properties: { n: f.properties.name, g: 'nb-' + f.properties.adm1_code }, geometry: f.geometry });
    continue; }
  const keep = GB[a3] && GB[a3][2]; if (!keep || keep.includes(f.properties.name)) continue;
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  nb.push({ type: 'Feature', properties: { n: f.properties.name, g: 'nb-' + f.properties.adm1_code }, geometry: f.geometry }); }
for (const f of ADM0) {
  const a3 = f.properties.ADM0_A3; if (GB[a3] || A1WHOLE[a3]) continue;
  if (WHOLE[a3]) { units.push({ type: 'Feature', properties: { n: f.properties.NAME_EN || f.properties.NAME, p: WHOLE[a3], s: f.properties.NAME_EN || f.properties.NAME, g: 'u-' + a3 }, geometry: f.geometry }); continue; }
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  nb.push({ type: 'Feature', properties: { n: f.properties.NAME_EN || f.properties.NAME, g: 'nb-' + a3 }, geometry: f.geometry });
}
// 同名拼块加州、省名（或今国名）区分
const ids = {}; for (const u of units) ids[u.properties.g] = u;
const nm = {}; for (const u of Object.values(ids)) (nm[u.properties.n] = nm[u.properties.n] || new Set()).add(u.properties.g);
const label = {};
for (const u of Object.values(ids)) { const n = u.properties.n; label[u.properties.g] = nm[n].size > 1 || u.properties.p === '中国' ? `${n} (${u.properties.s || u.properties.p})` : n; }
const cnt2 = {}; for (const l of Object.values(label)) cnt2[l] = (cnt2[l] || 0) + 1;
for (const g of Object.keys(label)) if (cnt2[label[g]] > 1) label[g] = `${label[g]} ${g.slice(-2).replace('-', '')}`;
for (const u of units) u.properties.n = label[u.properties.g];

const all = { type: 'FeatureCollection', features: [...units.map(f => ({ ...f, properties: { ...f.properties, k: 'u' } })), ...nb.map(f => ({ ...f, properties: { ...f.properties, k: 'nb' } }))] };
fs.writeFileSync(path.join(T, 'all.json'), JSON.stringify(all));
console.log('原始拼块', units.length, '· 范围外', nb.length);
execFileSync(MS, ['-i', path.join(T, 'all.json'), 'snap', 'snap-interval=0.0002', '-clip', 'bbox=' + BIG.join(','),
  '-dissolve2', 'g', 'copy-fields=n,p,s,k',
  '-clean', 'gap-fill-area=0.004', 'snap-interval=0.0002',
  '-simplify', 'weighted', 'percentage=' + (process.env.XY_SIMPLIFY || '6%'), 'keep-shapes',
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
for (const g of U.geometries) if (!g.properties.s) delete g.properties.s;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'units.topo.json'), JSON.stringify(topo));
const names = U.geometries.map(g => g.properties.n), dup = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
console.log('units.topo.json', U.geometries.length, '拼块,', N.geometries.length, '范围外,', Math.round(fs.statSync(path.join(OUT, 'units.topo.json')).size / 1024), 'KB', dup.length ? '重名：' + dup.join('、') : '');
