// 生成美洲舆图底图包的陆地拼块 basemaps/meizhou/units.topo.json。
// 用法：node tools/units-meizhou.js <数据目录>（在 tools/ 下 npm i 之后）
// 数据目录里放：
//   ne_10m_admin_1_states_provinces.geojson、ne_10m_admin_0_countries.geojson   Natural Earth 1:1000 万（https://github.com/nvkelso/natural-earth-vector）
//   gb-<国>-ADM2.geojson   geoBoundaries 二级行政区（gbOpen 简化版）：
//     https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/<国>/ADM2/geoBoundaries-<国>-ADM2_simplified.geojson
// 拼块：
//   GB 里的国家用 geoBoundaries 的二级行政区（县、市镇、省），每国裁到 Natural Earth 的国界以内，再按 Natural Earth 一级行政区（州、省）归组。
//   二级行政区太碎的国家（美国的县、巴西与墨西哥的市镇等），在同一个州、省之内按面积聚成几块（中心点 k-means），
//   每块约 TARGET 平方千米；聚成的拼块以最靠近中心的那个县、市镇命名，后加州、省名，如 “Albany (New York)”，只作今地参照。
//   法属圭亚那、马提尼克、瓜德罗普与荷属加勒比各岛取 Natural Earth 一级行政区；其余美洲国家与属地整块作一个拼块。
//   阿留申群岛跨过 180° 经线，美国与俄罗斯东经的部分先减去 360°，让美洲连成一片（d3 投影对经度取模，画出来不受影响）。
// 坐标越过 -180°，mapshaper 不再当作经纬度，所以补缝、去碎片的面积按平方度写（0.016 ≈ 200 平方千米，0.00025 ≈ 3 平方千米）。
// 拼块另带 s：所在的州、省（Natural Earth 一级行政区英文名），UNIT_OVERRIDES 可写 '@州名' 或 '@今国名/州名' 把整州归一个种子点（近代各卷按州界划分时用）。
// 俄罗斯远东、冰岛与范围内的西非、伊比利亚边角放进 nb，只画陆地、不分拼块。拼块属性：n 名称，p 今国名（中文）。
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const dir = process.argv[2];
if (!dir) { console.error('用法：node tools/units-meizhou.js <数据目录>'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'basemaps', 'meizhou');
const rd = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const MS = path.join(__dirname, 'node_modules', '.bin', 'mapshaper');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'mz-'));
process.on('exit', () => { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} });

// 国家：[中文今国名, 每个拼块的目标面积（平方千米；0 = 不聚合；也可按州省名与中心写成函数）]
const GB = {
  USA: ['美国', (s, c) => (c[0] > -95 ? 9000 : 20000)], CAN: ['加拿大', 0], MEX: ['墨西哥', s => (MESO.includes(s) ? 900 : 8000)],
  GTM: ['危地马拉', 1500], BLZ: ['伯利兹', 1500], SLV: ['萨尔瓦多', 2500], HND: ['洪都拉斯', 2500], NIC: ['尼加拉瓜', 3000], CRI: ['哥斯达黎加', 3000], PAN: ['巴拿马', 3000],
  CUB: ['古巴', 3000], HTI: ['海地', 0], DOM: ['多米尼加', 2500], JAM: ['牙买加', 2000],
  COL: ['哥伦比亚', 10000], VEN: ['委内瑞拉', 12000], ECU: ['厄瓜多尔', 4000], PER: ['秘鲁', 6000], BOL: ['玻利维亚', 8000], CHL: ['智利', 0],
  ARG: ['阿根廷', 25000], PRY: ['巴拉圭', 15000], URY: ['乌拉圭', 8000], BRA: ['巴西', 40000], GUY: ['圭亚那', 0], SUR: ['苏里南', 0],
};
// 墨西哥中部与南部（中美洲文明的核心区）拼块细一些
const MESO = ['México', 'Distrito Federal', 'Morelos', 'Tlaxcala', 'Puebla', 'Hidalgo', 'Veracruz', 'Oaxaca', 'Chiapas', 'Tabasco', 'Campeche', 'Yucatán', 'Quintana Roo', 'Guerrero', 'Michoacán', 'Querétaro', 'Guanajuato'];
// 整块作拼块的国家与属地
const WHOLE = { BHS: '巴哈马', PRI: '波多黎各', TTO: '特立尼达和多巴哥', GRL: '格陵兰', BMU: '百慕大', FLK: '福克兰群岛', TCA: '特克斯和凯科斯群岛', CYM: '开曼群岛',
  ABW: '阿鲁巴', CUW: '库拉索', SXM: '荷属圣马丁', MAF: '法属圣马丁', BLM: '圣巴泰勒米', AIA: '安圭拉', VGB: '英属维尔京群岛', VIR: '美属维尔京群岛', KNA: '圣基茨和尼维斯',
  ATG: '安提瓜和巴布达', MSR: '蒙特塞拉特', DMA: '多米尼克', LCA: '圣卢西亚', VCT: '圣文森特和格林纳丁斯', GRD: '格林纳达', BRB: '巴巴多斯', SPM: '圣皮埃尔和密克隆',
  USG: '古巴', SPI: '智利', SGS: '南乔治亚和南桑威奇群岛' };
const ADM1_FROM = { FRA: { 'Guyane française': '法属圭亚那', Martinique: '马提尼克', Guadeloupe: '瓜德罗普' }, NLD: { Bonaire: '荷属加勒比', 'St. Eustatius': '荷属加勒比', Saba: '荷属加勒比' } };
const SHIFT = new Set(['USA', 'RUS']); // 东经部分减 360°
const BIG = [-200, -60, -12, 84];

const shiftG = g => { const m = c => (typeof c[0] === 'number' ? (c[0] > 0 ? [c[0] - 360, c[1]] : c) : c.map(m)); return { ...g, coordinates: m(g.coordinates) }; };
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

const ADM0 = rd('ne_10m_admin_0_countries.geojson').features.filter(f => f.geometry).map(f => (SHIFT.has(f.properties.ADM0_A3) ? { ...f, geometry: shiftG(f.geometry) } : f));
const A1 = rd('ne_10m_admin_1_states_provinces.geojson').features.filter(f => f.geometry).map(f => (SHIFT.has(f.properties.adm0_a3) ? { ...f, geometry: shiftG(f.geometry) } : f));
const units = [], nb = [];
let seq = 0;
for (const [a3, [cn, target]] of Object.entries(GB)) {
  const ctry = ADM0.find(f => f.properties.ADM0_A3 === a3);
  const i = path.join(T, `g${seq}.json`), c = path.join(T, `c${seq}.json`), o = path.join(T, `o${seq++}.json`);
  const src = rd(`gb-${a3}-ADM2.geojson`); if (SHIFT.has(a3)) for (const f of src.features) if (f.geometry) f.geometry = shiftG(f.geometry);
  fs.writeFileSync(i, JSON.stringify(src));
  fs.writeFileSync(c, JSON.stringify({ type: 'FeatureCollection', features: [ctry] }));
  execFileSync(MS, ['-i', i, 'snap', '-clip', c, '-o', o, 'format=geojson'], { stdio: 'pipe' });
  const st = A1.filter(f => f.properties.adm0_a3 === a3);
  const items = JSON.parse(fs.readFileSync(o, 'utf8')).features.filter(f => f.geometry).map(f => {
    const cc = centroid(f.geometry); let s = st.find(s => inGeom(cc, s.geometry));
    if (!s && st.length) s = st.reduce((a, b) => (dist2(centroid(a.geometry), cc) < dist2(centroid(b.geometry), cc) ? a : b));
    return { f, c: cc, area: Math.max(1, areaKm(f.geometry)), s: s ? s.properties.name : '', n: f.properties.shapeName.replace(/^(Municipio|Provincia( de| del)?|Arrondissement de( la| l')?|Departamento( de)?) /i, '').trim() };
  });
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
for (const f of A1) { const m = ADM1_FROM[f.properties.adm0_a3]; if (m && m[f.properties.name]) units.push({ type: 'Feature', properties: { n: f.properties.name, p: m[f.properties.name], s: f.properties.name, g: f.properties.adm1_code }, geometry: f.geometry }); }
for (const f of ADM0) {
  const a3 = f.properties.ADM0_A3; if (GB[a3]) continue;
  if (WHOLE[a3]) { units.push({ type: 'Feature', properties: { n: f.properties.NAME_EN || f.properties.NAME, p: WHOLE[a3], s: f.properties.NAME_EN || f.properties.NAME, g: 'u-' + a3 }, geometry: f.geometry }); continue; }
  if (ADM1_FROM[a3] || ['UMI', 'BJN', 'SER', 'CLP', 'BRI', 'ATA'].includes(a3)) continue;
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  nb.push({ type: 'Feature', properties: { n: f.properties.NAME_EN || f.properties.NAME, g: 'nb-' + a3 }, geometry: f.geometry });
}
// 同名拼块加州、省名（或今国名）区分
const ids = {}; for (const u of units) ids[u.properties.g] = u;
const nm = {}; for (const u of Object.values(ids)) (nm[u.properties.n] = nm[u.properties.n] || new Set()).add(u.properties.g);
const label = {};
for (const u of Object.values(ids)) { const n = u.properties.n; label[u.properties.g] = nm[n].size > 1 || u.properties.p === '美国' || u.properties.p === '巴西' ? `${n} (${u.properties.s || u.properties.p})` : n; }
const cnt2 = {}; for (const l of Object.values(label)) cnt2[l] = (cnt2[l] || 0) + 1;
for (const g of Object.keys(label)) if (cnt2[label[g]] > 1) label[g] = `${label[g]} ${g.slice(-2).replace('-', '')}`;
for (const u of units) u.properties.n = label[u.properties.g];

const all = { type: 'FeatureCollection', features: [...units.map(f => ({ ...f, properties: { ...f.properties, k: 'u' } })), ...nb.map(f => ({ ...f, properties: { ...f.properties, k: 'nb' } }))] };
fs.writeFileSync(path.join(T, 'all.json'), JSON.stringify(all));
console.log('原始拼块', units.length, '· 范围外', nb.length);
execFileSync(MS, ['-i', path.join(T, 'all.json'), 'snap', 'snap-interval=0.0002', '-clip', 'bbox=' + BIG.join(','),
  '-dissolve2', 'g', 'copy-fields=n,p,s,k',
  '-clean', 'gap-fill-area=0.016', 'snap-interval=0.0002',
  '-simplify', 'weighted', 'percentage=' + (process.env.MZ_SIMPLIFY || '4%'), 'keep-shapes',
  '-clean',
  '-filter-slivers', 'min-area=0.00025',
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
