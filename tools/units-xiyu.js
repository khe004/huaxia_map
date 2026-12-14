// 生成西域舆图底图包的陆地拼块 basemaps/xiyu/units.topo.json。
// 用法：node tools/units-xiyu.js <数据目录>（在 tools/ 下 npm i 之后）
// 数据目录里放：
//   ne_10m_admin_1_states_provinces.geojson、ne_10m_admin_0_countries.geojson   Natural Earth 1:1000 万（https://github.com/nvkelso/natural-earth-vector）
//   gb-<国>-ADM2.geojson   geoBoundaries 二级行政区（gbOpen 简化版）：
//     https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/<国>/ADM2/geoBoundaries-<国>-ADM2_simplified.geojson
// 拼块：
//   中亚五国用 geoBoundaries 的区（不聚合）；阿富汗、蒙古按面积聚块；伊朗只取东部诸省（呼罗珊三省、锡斯坦—俾路支斯坦、克尔曼、亚兹德、塞姆南、戈勒斯坦）；
//   中国取新疆、甘肃、青海、西藏，俄罗斯取伏尔加河下游到阿尔泰、图瓦的诸州（在同一省、州之内按面积聚块，中心点 k-means），
//   聚成的拼块以最靠近中心的那个县命名，后加省、州名；每国都裁到 Natural Earth 的国界（实际管辖线）以内。
//   范围内其余地方放进 nb，只画陆地、不分拼块。
// 拼块另带 s：所在的都道府县、道、省、州（Natural Earth 一级行政区英文名），UNIT_OVERRIDES 可写 '@名' 或 '@今国名/名' 把整个一级行政区归一个种子点。
// 拼块属性：n 名称，p 今国名（中文）。
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const dir = process.argv[2];
if (!dir) { console.error('用法：node tools/units-xiyu.js <数据目录>'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'basemaps', 'xiyu');
const rd = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const MS = path.join(__dirname, 'node_modules', '.bin', 'mapshaper');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'xy-'));
process.on('exit', () => { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} });

// 国家：[中文今国名, 每个拼块的目标面积（平方千米；0 = 不聚合；也可按一级行政区名与中心写成函数）, 只取这些一级行政区（不写则全取）]
const CN_KEEP = ['Xinjiang', 'Gansu', 'Qinghai', 'Xizang', 'Ningxia'];
const RU_KEEP = ["Astrakhan'", 'Kalmyk', 'Volgograd', 'Saratov', 'Samara', 'Orenburg', 'Bashkortostan', 'Tatarstan', "Ul'yanovsk", 'Chelyabinsk', 'Kurgan', "Tyumen'", 'Omsk', 'Novosibirsk', 'Altay', 'Gorno-Altay', 'Tuva', 'Khakass', 'Kemerovo', 'Tomsk', 'Buryat', 'Irkutsk', 'Krasnoyarsk', 'Sverdlovsk', 'Chita'];
const IR_KEEP = ['Razavi Khorasan', 'North Khorasan', 'South Khorasan', 'Sistan and Baluchestan', 'Kerman', 'Yazd', 'Semnan', 'Golestan'];
const GB = {
  KAZ: ['哈萨克斯坦', 0], UZB: ['乌兹别克斯坦', 0], TKM: ['土库曼斯坦', 0], KGZ: ['吉尔吉斯斯坦', 0], TJK: ['塔吉克斯坦', 0],
  AFG: ['阿富汗', 3000], IRN: ['伊朗', 6000, IR_KEEP], MNG: ['蒙古', 9000],
  CHN: ['中国', s => (s === 'Xinjiang' ? 9000 : s === 'Gansu' || s === 'Ningxia' ? 4000 : 25000), CN_KEEP],
  RUS: ['俄罗斯', s => (["Astrakhan'", 'Tatarstan', "Tyumen'"].includes(s) ? 8000 : ['Krasnoyarsk', 'Irkutsk', 'Tomsk', 'Sverdlovsk', 'Chita'].includes(s) ? 60000 : s === 'Buryat' ? 30000 : 22000), RU_KEEP],
};
const WHOLE = {};
// BIG：底图范围（经纬度框）。北界原为北纬 58 度，整齐裁切会在西伯利亚留下一条纬线（寰宇图上南方诸势力的北界成了直线），
// 现放到北冰洋（82 度）：取拼块的州（秋明、托木斯克、克拉斯诺亚尔斯克、伊尔库茨克等）各拼块保留完整轮廓；
// 质心在 NORTH（北纬 58 度）以北的区县并作该州的周边陆地（nb，只画陆地、不分拼块，名为「州名 north」），不再归入种子点；其余各州照旧作周边陆地。
const BIG = [44, 24.5, 120, 82], NORTH = 58;
// 拼块改名（与历来各卷写的 UNIT_OVERRIDES 保持一致）
const RENAME = { 'Karatal`skiy': "Karatal'skiy", "городской округ Тобольск (Tyumen')": "Tobolsk (Tyumen')" };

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
for (const [a3, [cn, target, keep]] of Object.entries(GB)) {
  const ctry = ADM0.find(f => f.properties.ADM0_A3 === a3);
  const i = path.join(T, `g${seq}.json`), c = path.join(T, `c${seq}.json`), o = path.join(T, `o${seq++}.json`);
  const src = rd(`gb-${a3}-ADM2.geojson`);
  if (keep) { const ks = A1.filter(f => f.properties.adm0_a3 === a3 && keep.includes(f.properties.name)); src.features = src.features.filter(f => f.geometry && ks.some(s => inGeom(centroid(f.geometry), s.geometry))); }
  fs.writeFileSync(i, JSON.stringify(src));
  fs.writeFileSync(c, JSON.stringify({ type: 'FeatureCollection', features: [ctry] }));
  execFileSync(MS, ['-i', i, 'snap', '-clip', c, '-o', o, 'format=geojson'], { stdio: 'pipe' });
  const st = A1.filter(f => f.properties.adm0_a3 === a3 && (!keep || keep.includes(f.properties.name)));
  const items = JSON.parse(fs.readFileSync(o, 'utf8')).features.filter(f => f.geometry).map(f => {
    const cc = centroid(f.geometry); let s = st.find(s => inGeom(cc, s.geometry));
    if (!s && st.length) s = st.reduce((a, b) => (dist2(centroid(a.geometry), cc) < dist2(centroid(b.geometry), cc) ? a : b));
    return { f, c: cc, area: Math.max(1, areaKm(f.geometry)), s: s ? s.properties.name : '', n: (/^[?]*$/.test(f.properties.shapeName || '') ? '' : f.properties.shapeName).replace(/ (Rayon|District|Raion|Gorodskoy Okrug|Urban Okrug)$/i, '').trim() };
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
      // _rn、_rc、_ra：这一块原来的区县名、质心、面积，北界拆分后给剩下的部分改名用，写出前删掉
      for (const it of g) units.push({ type: 'Feature', properties: { n: ctr.n, p: cn, s, g: id, _rn: it.n, _rc: it.c, _ra: it.area }, geometry: it.f.geometry });
      nu++;
    }
  }
  console.log(a3, items.length, '→', nu);
}
// 跨 NORTH 的州：逐个区县看质心，质心在 NORTH（北纬 58 度）以北的并作所在州的周边陆地，不再归入种子点。
// （原按聚成的拼块整块看南缘，南缘擦过 58 度的拼块就整块北伸，如伊尔库茨克的马姆—丘亚区伸到 64 度、秋明的乌瓦特区暴涨。）
for (let i = units.length - 1; i >= 0; i--) { const u = units[i]; if (centroid(u.geometry)[1] < NORTH) continue;
  units.splice(i, 1); nb.push({ type: 'Feature', properties: { n: u.properties.s + ' north', g: 'nb-north-' + u.properties.s }, geometry: u.geometry }); }
// 拼块按最靠近中心的区县命名；那个区县拆到北边去了的，剩下的部分改按剩下区县里最靠近其中心的一个命名
// （否则伊尔库茨克南段 56–59°N 仍叫“马姆—丘亚区”，而马姆—丘亚区本身已并入周边陆地）
{ const byG = {}; for (const u of units) if (u.properties._rn != null) (byG[u.properties.g] = byG[u.properties.g] || []).push(u);
  for (const g of Object.values(byG)) { if (g.some(u => u.properties._rn === u.properties.n)) continue;
    const w = g.reduce((a, u) => a + u.properties._ra, 0), cx = [0, 1].map(k => g.reduce((a, u) => a + u.properties._rc[k] * u.properties._ra, 0) / w);
    const n = g.reduce((a, b) => (dist2(a.properties._rc, cx) <= dist2(b.properties._rc, cx) ? a : b)).properties._rn;
    console.log('北界拆分后改名', g[0].properties.n, '→', n); for (const u of g) u.properties.n = n; } }
for (const u of units) { delete u.properties._rn; delete u.properties._rc; delete u.properties._ra; }
// 中国、俄罗斯在范围内而不取拼块的一级行政区：只画陆地
for (const f of A1) { const a3 = f.properties.adm0_a3, keep = GB[a3] && GB[a3][2]; if (!keep || keep.includes(f.properties.name)) continue;
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  nb.push({ type: 'Feature', properties: { n: f.properties.name, g: 'nb-' + f.properties.adm1_code }, geometry: f.geometry }); }
for (const f of ADM0) {
  const a3 = f.properties.ADM0_A3; if (GB[a3]) continue;
  if (WHOLE[a3]) { units.push({ type: 'Feature', properties: { n: f.properties.NAME_EN || f.properties.NAME, p: WHOLE[a3], s: f.properties.NAME_EN || f.properties.NAME, g: 'u-' + a3 }, geometry: f.geometry }); continue; }
  const b = bboxOf(f.geometry); if (b[2] < BIG[0] || b[0] > BIG[2] || b[3] < BIG[1] || b[1] > BIG[3]) continue;
  nb.push({ type: 'Feature', properties: { n: f.properties.NAME_EN || f.properties.NAME, g: 'nb-' + a3 }, geometry: f.geometry });
}
// 同名拼块加州、省名（或今国名）区分
const ids = {}; for (const u of units) ids[u.properties.g] = u;
const nm = {}; for (const u of Object.values(ids)) (nm[u.properties.n] = nm[u.properties.n] || new Set()).add(u.properties.g);
const label = {};
for (const u of Object.values(ids)) { const n = u.properties.n; label[u.properties.g] = nm[n].size > 1 || u.properties.p === '中国' || u.properties.p === '俄罗斯' ? `${n} (${u.properties.s || u.properties.p})` : n; }
const cnt2 = {}; for (const l of Object.values(label)) cnt2[l] = (cnt2[l] || 0) + 1;
for (const g of Object.keys(label)) if (cnt2[label[g]] > 1) label[g] = `${label[g]} ${g.slice(-2).replace('-', '')}`;
for (const u of units) u.properties.n = RENAME[label[u.properties.g]] || label[u.properties.g];

const all = { type: 'FeatureCollection', features: [...units.map(f => ({ ...f, properties: { ...f.properties, k: 'u' } })), ...nb.map(f => ({ ...f, properties: { ...f.properties, k: 'nb' } }))] };
fs.writeFileSync(path.join(T, 'all.json'), JSON.stringify(all));
console.log('原始拼块', units.length, '· 范围外', nb.length);
execFileSync(MS, ['-i', path.join(T, 'all.json'), 'snap', 'snap-interval=0.0002', '-clip', 'bbox=' + BIG.join(','),
  '-dissolve2', 'g', 'copy-fields=n,p,s,k',
  '-clean', 'gap-fill-area=0.004', 'snap-interval=0.0002',
  // 简化阈值：原用 percentage=6%（范围到北纬 58 度时），扩到北冰洋后改用等效的固定阈值，南边各拼块的轮廓几乎不变
  '-simplify', 'weighted', ...(process.env.XY_SIMPLIFY || 'interval=5869.4').split(' '), 'keep-shapes',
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
