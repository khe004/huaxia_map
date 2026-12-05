// 生成天竺舆图底图包的陆地拼块 basemaps/tianzhu/units.topo.json。投影、取景与地形和 basemaps/southasia 相同，只是拼块细到县一级（古代的列国与行省比今天的邦、省小得多）。
// 用法：node tools/units-tianzhu.js <数据目录>（在 tools/ 下 npm i 之后）
// 数据目录里放：
//   ne_10m_admin_1_states_provinces.geojson、ne_10m_admin_0_countries.geojson   Natural Earth 1:1000 万（https://github.com/nvkelso/natural-earth-vector）
//   gb-<国>-ADM2.geojson   geoBoundaries 二级行政区（gbOpen 简化版）：
//     https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/<国>/ADM2/geoBoundaries-<国>-ADM2_simplified.geojson
// 拼块：
//   印度、巴基斯坦、孟加拉国、尼泊尔、斯里兰卡用 geoBoundaries 的县（district）。每国的县都裁到 Natural Earth 的国界（实际管辖线）以内，
//     所以克什米尔各县按实际管辖分属两国，阿克赛钦不在印度的拼块里；名称照 geoBoundaries，不表示归属。
//   同名的县（如比哈尔与马哈拉施特拉都有 Aurangabad）在名称后加今邦名，写作 “Aurangabad (Bihar)”。
//   阿富汗、不丹、马尔代夫、缅甸，以及伊朗东部、土库曼斯坦、乌兹别克斯坦、塔吉克斯坦用 Natural Earth 一级行政区；锡亚琴冰川补作一个拼块。
// 其余国家按国家放进 nb，只画陆地、不分拼块。拼块属性：n 名称，p 今国名（中文）。
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const dir = process.argv[2];
if (!dir) { console.error('用法：node tools/units-tianzhu.js <数据目录>'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'basemaps', 'tianzhu');
const rd = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const MS = path.join(__dirname, 'node_modules', '.bin', 'mapshaper');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'tz-'));
process.on('exit', () => { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} });

const GB = { IND: '印度', PAK: '巴基斯坦', BGD: '孟加拉国', NPL: '尼泊尔', LKA: '斯里兰卡' };
const NE1 = { AFG: '阿富汗', BTN: '不丹', MDV: '马尔代夫', MMR: '缅甸', TKM: '土库曼斯坦', UZB: '乌兹别克斯坦', TJK: '塔吉克斯坦' };
// 伊朗只取东部几省（格德罗西亚、德兰吉亚纳、阿里亚与帕提亚东部），其余留在 nb
const IRN = ['Sistan and Baluchestan', 'Kerman', 'South Khorasan', 'Razavi Khorasan', 'North Khorasan', 'Hormozgan', 'Yazd'];
const BIG = [40, -12, 125, 50];

const bboxOf = g => { let a = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = c => (typeof c[0] === 'number' ? (a = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[0]), Math.max(a[3], c[1])]) : c.forEach(walk));
  walk(g.coordinates); return a; };
const centroid = g => { let A = 0, X = 0, Y = 0;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const p of polys) for (const [k, r] of p.entries()) { const sg = k ? -1 : 1;
    for (let i = 0; i + 1 < r.length; i++) { const c = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; A += sg * c; X += sg * (r[i][0] + r[i + 1][0]) * c; Y += sg * (r[i][1] + r[i + 1][1]) * c; } }
  return A ? [X / (3 * A), Y / (3 * A)] : bboxOf(g).slice(0, 2); };
const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j];
  if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const inGeom = (pt, g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h)));

const ADM0 = rd('ne_10m_admin_0_countries.geojson').features.filter(f => f.geometry);
const A1 = rd('ne_10m_admin_1_states_provinces.geojson').features.filter(f => f.geometry);
const units = [], nb = [];
let seq = 0;
for (const [a3, cn] of Object.entries(GB)) {
  const ctry = ADM0.find(f => f.properties.ADM0_A3 === a3);
  const i = path.join(T, `g${seq}.json`), c = path.join(T, `c${seq}.json`), o = path.join(T, `o${seq++}.json`);
  fs.writeFileSync(i, JSON.stringify(rd(`gb-${a3}-ADM2.geojson`)));
  fs.writeFileSync(c, JSON.stringify({ type: 'FeatureCollection', features: [ctry] }));
  execFileSync(MS, ['-i', i, 'snap', '-clip', c, '-o', o, 'format=geojson'], { stdio: 'pipe' });
  const st = A1.filter(f => f.properties.adm0_a3 === a3);
  const fs0 = JSON.parse(fs.readFileSync(o, 'utf8')).features.filter(f => f.geometry);
  for (const f of fs0) {
    const cc = centroid(f.geometry), s = st.find(s => inGeom(cc, s.geometry));
    units.push({ type: 'Feature', properties: { n: f.properties.shapeName.replace(/ District$/, ''), p: cn, s: s ? s.properties.name : '', g: 'gb-' + f.properties.shapeID }, geometry: f.geometry });
  }
  console.log(a3, fs0.length, '县');
}
for (const f of A1) {
  const a3 = f.properties.adm0_a3, n = f.properties.name;
  if (NE1[a3] || (a3 === 'IRN' && IRN.includes(n))) units.push({ type: 'Feature', properties: { n, p: NE1[a3] || '伊朗', g: f.properties.adm1_code }, geometry: f.geometry });
}
for (const f of ADM0) {
  const a3 = f.properties.ADM0_A3;
  if (a3 === 'KAS') { units.push({ type: 'Feature', properties: { n: 'Siachen Glacier', p: '克什米尔', g: 'siachen' }, geometry: f.geometry }); continue; }
  if (GB[a3] || NE1[a3]) continue;
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  let g = f.geometry;
  if (a3 === 'IRN') { // 伊朗扣掉作拼块的东部几省
    const e = path.join(T, 'irn-e.json'), i = path.join(T, 'irn.json'), o = path.join(T, 'irn-o.json');
    fs.writeFileSync(e, JSON.stringify({ type: 'FeatureCollection', features: units.filter(u => u.properties.p === '伊朗').map(u => ({ type: 'Feature', properties: {}, geometry: u.geometry })) }));
    fs.writeFileSync(i, JSON.stringify({ type: 'FeatureCollection', features: [f] }));
    execFileSync(MS, ['-i', i, '-erase', e, '-o', o, 'format=geojson'], { stdio: 'pipe' });
    g = JSON.parse(fs.readFileSync(o, 'utf8')).features[0].geometry;
  }
  nb.push({ type: 'Feature', properties: { n: f.properties.NAME_EN || f.properties.NAME, g: 'nb-' + a3 }, geometry: g });
}
// 同名拼块加今邦名（或今国名）区分
const cnt = {}; for (const u of units) cnt[u.properties.n] = (cnt[u.properties.n] || 0) + 1;
for (const u of units) if (cnt[u.properties.n] > 1) u.properties.n = `${u.properties.n} (${u.properties.s || u.properties.p})`;
const cnt2 = {}; for (const u of units) cnt2[u.properties.n] = (cnt2[u.properties.n] || 0) + 1;
for (const u of units) if (cnt2[u.properties.n] > 1) u.properties.n = `${u.properties.n} ${u.properties.g.slice(-6)}`;
for (const u of units) delete u.properties.s;

const all = { type: 'FeatureCollection', features: [...units.map(f => ({ ...f, properties: { ...f.properties, k: 'u' } })), ...nb.map(f => ({ ...f, properties: { ...f.properties, k: 'nb' } }))] };
fs.writeFileSync(path.join(T, 'all.json'), JSON.stringify(all));
console.log('拼块', units.length, '· 范围外', nb.length);
execFileSync(MS, ['-i', path.join(T, 'all.json'), 'snap', 'snap-interval=0.0002', '-clip', 'bbox=' + BIG.join(','),
  '-dissolve2', 'g', 'copy-fields=n,p,k',
  '-clean', 'gap-fill-area=200km2', 'snap-interval=0.0002',
  '-simplify', 'weighted', 'percentage=5%', 'keep-shapes',
  '-clean',
  '-filter-slivers', 'min-area=3km2',
  '-each', 'delete g',
  '-split', 'k',
  '-each', 'delete k',
  '-o', path.join(T, 'out.topo.json'), 'format=topojson', 'quantization=60000', 'combine-layers'], { stdio: 'inherit' });
const topo = JSON.parse(fs.readFileSync(path.join(T, 'out.topo.json'), 'utf8'));
const o = topo.objects, key = v => Object.keys(o).find(k => k === v || k.endsWith('-' + v)), U = o[key('u')], N = o[key('nb')];
if (!U || !N) { console.error('拆层失败：', Object.keys(o)); process.exit(1); }
topo.objects = { units: U, nb: N };
for (const g of N.geometries) g.properties = { n: g.properties.n };
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'units.topo.json'), JSON.stringify(topo));
const names = U.geometries.map(g => g.properties.n), dup = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
console.log('units.topo.json', U.geometries.length, '拼块,', N.geometries.length, '范围外,', Math.round(fs.statSync(path.join(OUT, 'units.topo.json')).size / 1024), 'KB', dup.length ? '重名：' + dup.join('、') : '');
