// 生成非洲舆图底图包的陆地拼块 basemaps/feizhou/units.topo.json。
// 用法：node tools/units-feizhou.js <数据目录>（在 tools/ 下 npm i 之后）
// 数据目录里放：
//   ne_10m_admin_1_states_provinces.geojson、ne_10m_admin_0_countries.geojson   Natural Earth 1:1000 万（https://github.com/nvkelso/natural-earth-vector）
//   gb-<国>-ADM2.geojson   geoBoundaries 二级行政区（gbOpen 简化版）：
//     https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/<国>/ADM2/geoBoundaries-<国>-ADM2_simplified.geojson
// 拼块：
//   撒哈拉以南各国、埃及与也门用 geoBoundaries 的二级行政区，在同一省、州之内按面积聚块（中心点 k-means），聚成的拼块以最靠近中心的那个区命名；每国都裁到 Natural Earth 的国界以内。
//   马格里布、利比亚、沙特、阿曼与加那利、马德拉、留尼汪、马约特用 Natural Earth 一级行政区；西撒哈拉、佛得角、毛里求斯、塞舌尔、圣赫勒拿整个作一块。范围内其余地方放进 nb，只画陆地、不分拼块。
// 拼块另带 s：所在的都道府县、道、省、州（Natural Earth 一级行政区英文名），UNIT_OVERRIDES 可写 '@名' 或 '@今国名/名' 把整个一级行政区归一个种子点。
// 拼块属性：n 名称，p 今国名（中文）。
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const dir = process.argv[2];
if (!dir) { console.error('用法：node tools/units-feizhou.js <数据目录>'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'basemaps', 'feizhou');
const rd = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const MS = path.join(__dirname, 'node_modules', '.bin', 'mapshaper');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'fz-'));
process.on('exit', () => { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} });

// 国家：geoBoundaries 文件代号 → [中文今国名, 每个拼块的目标面积（平方千米；0 = 不聚合；也可按一级行政区名与中心写成函数）, 只取这些一级行政区（不写则全取）, 层级, Natural Earth 国代号（不同时写）, 另并入裁切的 Natural Earth 国]
// 尼罗河谷、尼日利亚、大湖地区、埃塞俄比亚高原、东非沿海细一些，撒哈拉粗一些。
const EGY_T = s => (/Wadi al Jadid|Matrouh|Red Sea|Janub Sina|Shamal Sina/.test(s) ? 30000 : 2500);
const SDN_T = s => (/Northern|River Nile|Khartoum|Gezira|Sennar|White Nile|Blue Nile/.test(s) ? 7000 : 14000);
const GB = {
  EGY: ['埃及', EGY_T], SDN: ['苏丹', SDN_T], SSD: ['南苏丹', 0, null, 'ADM2', 'SDS'],
  ETH: ['埃塞俄比亚', 8000, null, 'ADM3'], ERI: ['厄立特里亚', 5000], DJI: ['吉布提', 6000], SOM: ['索马里', 15000, null, 'ADM2', 'SOM', ['SOL']],
  KEN: ['肯尼亚', 7000], UGA: ['乌干达', 5000], TZA: ['坦桑尼亚', 9000], RWA: ['卢旺达', 3000], BDI: ['布隆迪', 3000],
  COD: ['刚果（金）', 16000], COG: ['刚果（布）', 0], CAF: ['中非', 0], CMR: ['喀麦隆', 0], TCD: ['乍得', 0],
  NGA: ['尼日利亚', 5000], NER: ['尼日尔', 20000, null, 'ADM3'], MLI: ['马里', 0], BFA: ['布基纳法索', 0], MRT: ['毛里塔尼亚', 0],
  SEN: ['塞内加尔', 5000], GMB: ['冈比亚', 3000], GNB: ['几内亚比绍', 4000], GIN: ['几内亚', 0], SLE: ['塞拉利昂', 0], LBR: ['利比里亚', 6000],
  CIV: ['科特迪瓦', 0], GHA: ['加纳', 5000], TGO: ['多哥', 4000], BEN: ['贝宁', 4000],
  GAB: ['加蓬', 0], GNQ: ['赤道几内亚', 4000], STP: ['圣多美和普林西比', 2000],
  AGO: ['安哥拉', 16000], ZMB: ['赞比亚', 14000], MWI: ['马拉维', 5000], MOZ: ['莫桑比克', 10000], ZWE: ['津巴布韦', 9000],
  BWA: ['博茨瓦纳', 0], NAM: ['纳米比亚', 25000], ZAF: ['南非', 0, null, 'ADM3'], LSO: ['莱索托', 6000], SWZ: ['斯威士兰', 4000],
  MDG: ['马达加斯加', 10000], COM: ['科摩罗', 2000], YEM: ['也门', 8000],
};
// 用 Natural Earth 一级行政区作拼块（不聚合），裁到国界以内：[中文今国名, 只取这些一级行政区（不写则全取）]
const NE1 = {
  MAR: ['摩洛哥'], DZA: ['阿尔及利亚'], TUN: ['突尼斯'], LBY: ['利比亚'], SAU: ['沙特阿拉伯'], OMN: ['阿曼'],
  ESP: ['西班牙', ['Santa Cruz de Tenerife', 'Las Palmas', 'Ceuta', 'Melilla']], PRT: ['葡萄牙', ['Madeira']], FRA: ['法国', ['La Réunion', 'Mayotte']],
};
const WHOLE = { SAH: '西撒哈拉', BRT: '比尔泰维勒', CPV: '佛得角', MUS: '毛里求斯', SYC: '塞舌尔', SHN: '圣赫勒拿' };
const A1WHOLE = {};
// 按网格切开的一级行政区：[一级行政区名的正则, 网格边长（度）]
const SPLIT = { SDN: [/^(Northern|River Nile)$/, 0.6], MLI: [/^(Timbuktu|Gao|Tombouctou)$/, 1] };
const BIG = [-26, -36, 60, 38];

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
const jobs = [...Object.entries(GB).map(([g, [cn, target, keep, lvl, ne, extra]]) => ({ g, cn, target, keep, lvl, a3: ne || g, extra: extra || [], split: SPLIT[g] })),
  ...Object.entries(NE1).map(([a3, [cn, keep]]) => ({ cn, target: 0, keep, a3, extra: [], ne1: true }))];
for (const { g, cn, target, keep, lvl, a3, extra, ne1, split } of jobs) {
  const ctrs = ADM0.filter(f => [a3, ...extra].includes(f.properties.ADM0_A3));
  const i = path.join(T, `g${seq}.json`), c = path.join(T, `c${seq}.json`), o = path.join(T, `o${seq++}.json`);
  let src;
  if (ne1) src = { type: 'FeatureCollection', features: A1.filter(f => f.properties.adm0_a3 === a3 && (!keep || keep.includes(f.properties.name))).map(f => ({ type: 'Feature', properties: { shapeName: f.properties.name }, geometry: f.geometry })) };
  else { src = rd(`gb-${g}-${lvl || 'ADM2'}.geojson`);
    if (keep) { const ks = A1.filter(f => f.properties.adm0_a3 === a3 && keep.includes(f.properties.name)); src.features = src.features.filter(f => f.geometry && ks.some(s => inGeom(centroid(f.geometry), s.geometry))); } }
  fs.writeFileSync(i, JSON.stringify(src));
  fs.writeFileSync(c, JSON.stringify({ type: 'FeatureCollection', features: ctrs }));
  execFileSync(MS, ['-i', i, 'snap', '-clip', c, '-o', o, 'format=geojson'], { stdio: 'pipe' });
  if (split) { // 沙漠里狭长的大区（尼罗河谷）按经纬网格切开，河谷各段才能分属不同的种子点
    const [re, cell] = split, all = JSON.parse(fs.readFileSync(o, 'utf8')), st0 = A1.filter(f => f.properties.adm0_a3 === a3 && re.test(f.properties.name));
    const isIn = f => st0.some(s => inGeom(centroid(f.geometry), s.geometry)), sp = all.features.filter(f => f.geometry && isIn(f));
    const b = sp.reduce((a, f) => { const x = bboxOf(f.geometry); return [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[2]), Math.max(a[3], x[3])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
    const cells = []; for (let x = Math.floor(b[0] / cell) * cell; x < b[2]; x += cell) for (let y = Math.floor(b[1] / cell) * cell; y < b[3]; y += cell)
      cells.push({ type: 'Feature', properties: { cid: `${x.toFixed(2)},${y.toFixed(2)}` }, geometry: { type: 'Polygon', coordinates: [[[x, y], [x + cell, y], [x + cell, y + cell], [x, y + cell], [x, y]]] } });
    const a = path.join(T, `sa${seq}.json`), gr = path.join(T, `sg${seq}.json`), so = path.join(T, `so${seq}.json`);
    fs.writeFileSync(a, JSON.stringify({ type: 'FeatureCollection', features: sp.map((f, k) => ({ ...f, properties: { ...f.properties, sk: k } })) }));
    fs.writeFileSync(gr, JSON.stringify({ type: 'FeatureCollection', features: cells }));
    execFileSync(MS, ['-i', a, gr, 'combine-files', '-union', `target=${path.basename(a, '.json')},${path.basename(gr, '.json')}`, '-filter', 'sk != null', '-o', so, 'format=geojson'], { stdio: 'pipe' });
    const parts = JSON.parse(fs.readFileSync(so, 'utf8')).features.filter(f => f.geometry && areaKm(f.geometry) > 30);
    for (const f of parts) f.properties.shapeName = sp[f.properties.sk].properties.shapeName + ' ' + f.properties.cid;
    all.features = [...all.features.filter(f => !(f.geometry && isIn(f))), ...parts];
    fs.writeFileSync(o, JSON.stringify(all)); }
  const st = A1.filter(f => [a3, ...extra].includes(f.properties.adm0_a3) && (!keep || keep.includes(f.properties.name)));
  const items = JSON.parse(fs.readFileSync(o, 'utf8')).features.filter(f => f.geometry).map(f => {
    const cc = centroid(f.geometry); let s = ne1 ? A1.find(x => x.properties.adm0_a3 === a3 && x.properties.name === f.properties.shapeName) : st.find(s => inGeom(cc, s.geometry));
    if (!s && st.length) s = st.reduce((a, b) => (dist2(centroid(a.geometry), cc) < dist2(centroid(b.geometry), cc) ? a : b));
    return { f, c: cc, area: Math.max(1, areaKm(f.geometry)), s: s ? s.properties.name : '', n: (/^[?]*$/.test(f.properties.shapeName || '') ? '' : f.properties.shapeName).replace(/ (District|Province|Regency|City|Municipality|Township|Local Municipality|Region)$/i, '').trim() };
  });
  const nn = {}; for (const it of items) if (!it.n) it.n = `${it.s || cn} ${(nn[it.s] = (nn[it.s] || 0) + 1)}`;
  const byS = {}; for (const it of items) (byS[it.s] = byS[it.s] || []).push(it);
  let nu = 0;
  for (const [s, arr] of Object.entries(byS)) {
    const tot = arr.reduce((a, b) => a + b.area, 0), w0 = arr.reduce((a, b) => a + b.area, 0);
    const cc = [arr.reduce((a, b) => a + b.c[0] * b.area, 0) / w0, arr.reduce((a, b) => a + b.c[1] * b.area, 0) / w0];
    const tg = (typeof target === 'function' ? target(s, cc) : target) * 0.6, k = tg ? Math.max(1, Math.round(tot / tg)) : arr.length;
    const as = k >= arr.length ? arr.map((_, j) => j) : kmeans(arr, k);
    const groups = {}; arr.forEach((it, j) => (groups[as[j]] = groups[as[j]] || []).push(it));
    // 组内的区叫 grp，不要遮蔽外层的国家代号 g：拼块编号要带国家前缀，否则不同国家同名一级区（Northern、Eastern……）的同号组会在 dissolve2 时并成一块
    for (const [gi, grp] of Object.entries(groups)) {
      const w = grp.reduce((a, b) => a + b.area, 0), cx = [grp.reduce((a, b) => a + b.c[0] * b.area, 0) / w, grp.reduce((a, b) => a + b.c[1] * b.area, 0) / w];
      const ctr = grp.reduce((a, b) => (dist2(a.c, cx) <= dist2(b.c, cx) ? a : b));
      const id = `gb-${g || a3}-${s}-${gi}`;
      for (const it of grp) units.push({ type: 'Feature', properties: { n: ctr.n, p: cn, s, g: id }, geometry: it.f.geometry });
      nu++;
    }
  }
  console.log(g || a3, items.length, '→', nu);
}
// 中国、俄罗斯在范围内而不取拼块的一级行政区：只画陆地
for (const f of A1) { const a3 = f.properties.adm0_a3;
  if (A1WHOLE[a3]) { const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
    if (A1WHOLE[a3][1].includes(f.properties.name)) units.push({ type: 'Feature', properties: { n: f.properties.name, p: A1WHOLE[a3][0], s: f.properties.name, g: 'a1-' + f.properties.adm1_code }, geometry: f.geometry });
    else nb.push({ type: 'Feature', properties: { n: f.properties.name, g: 'nb-' + f.properties.adm1_code }, geometry: f.geometry });
    continue; }
  const jb = jobs.find(j => j.a3 === a3 || j.extra.includes(a3)), keep = jb ? (jb.keep || null) : undefined; if (keep === undefined || !keep || keep.includes(f.properties.name)) continue;
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  nb.push({ type: 'Feature', properties: { n: f.properties.name, g: 'nb-' + f.properties.adm1_code }, geometry: f.geometry }); }
for (const f of ADM0) {
  const a3 = f.properties.ADM0_A3; if (jobs.some(j => j.a3 === a3 || j.extra.includes(a3)) || A1WHOLE[a3]) continue;
  if (WHOLE[a3]) { units.push({ type: 'Feature', properties: { n: f.properties.NAME_EN || f.properties.NAME, p: WHOLE[a3], s: f.properties.NAME_EN || f.properties.NAME, g: 'u-' + a3 }, geometry: f.geometry }); continue; }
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

const all = { type: 'FeatureCollection', features: [...units.map(f => ({ ...f, properties: { ...f.properties, k: 'u' } })), ...nb.map(f => ({ ...f, properties: { ...f.properties, k: 'nb' } }))] };
fs.writeFileSync(path.join(T, 'all.json'), JSON.stringify(all));
console.log('原始拼块', units.length, '· 范围外', nb.length);
execFileSync(MS, ['-i', path.join(T, 'all.json'), 'snap', 'snap-interval=0.0002', '-clip', 'bbox=' + BIG.join(','),
  '-dissolve2', 'g', 'copy-fields=n,p,s,k',
  '-clean', 'gap-fill-area=0.004', 'snap-interval=0.0002',
  '-simplify', 'weighted', 'percentage=' + (process.env.FZ_SIMPLIFY || '6%'), 'keep-shapes',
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
