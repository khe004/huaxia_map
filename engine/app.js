// 舆图引擎：读取 BOOK（书的配置与数据）和 BASEMAP（底图配置），不含任何具体某本书的内容。
(() => {
const B = BOOK;
const [W, H] = BASEMAP.size, [Y0, Y1] = B.range;
// 合集里的位置（单本构建时 SERIES 为 null）
const SER = SERIES && SERIES.books.findIndex(b => b.id === B.id) >= 0 ? SERIES : null;
const serIdx = SER ? SER.books.findIndex(b => b.id === B.id) : -1;
const $ = s => document.querySelector(s);
// 民生：户口、赋役、财政、灾荒、移民等经济社会之事，与战事、政事、外交同在史事一线
const KIND = { war: '战事', pol: '政事', dip: '外交', eco: '民生', cul: '文化' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 年份：公元前用负数，没有公元 0 年
// B.approxBefore：此年以前的年代只是约数，显示“约”，不推干支
const APPROX = y => B.approxBefore != null && y < B.approxBefore;
const fmtYear = y => (APPROX(y) ? '约' : '') + (y < 0 ? `前${-y}` : `${y}`);
const fmtYearFull = y => (APPROX(y) ? '约' : '') + (y < 0 ? `公元前 ${-y} 年` : `公元 ${y} 年`);
// 时间轴的年份。B.yearStride = [[起年, 间隔], …] 时按段抽稀（如史前每百年一格），事件、疆域变化、阶段、城邑增删改名与势力改名的年份总会保留
const YEARS = [];
if (B.yearStride) {
  const keep = new Set([Y0, Y1, ...EVENTS.map(e => e.y), ...SNAPSHOTS.map(s => s[0]), ...PHASES.flatMap(p => [p[0], p[1]]),
    ...(typeof CITIES === 'undefined' ? [] : CITIES).flatMap(c => [...c.n, ...(Array.isArray(c.cap) ? c.cap : [])].map(([yy]) => Math.floor(yy)))]);
  // 势力的名称、地图标签、分组按 t 切换：逐月比较，变化所在的年份保留
  const lab = (f, t) => { const F0 = FACTIONS[f]; return [F0.name(t), F0.mapName ? F0.mapName(t) : '', typeof F0.realm === 'function' ? F0.realm(t) : F0.realm].join('|'); };
  for (const f of Object.keys(FACTIONS)) { let a = lab(f, Y0);
    for (let k = 1; k <= (Y1 - Y0 + 1) * 12; k++) { const t = Y0 + k / 12, b = lab(f, t); if (b !== a) keep.add(Math.floor(t + 1e-9)); a = b; } }
  B.yearStride.forEach(([a, k], j) => { const b = (B.yearStride[j + 1] || [Y1 + 1])[0]; for (let y = a; y < b; y += k) keep.add(y); });
  YEARS.push(...[...keep].filter(y => y >= Y0 && y <= Y1 && y !== 0).sort((a, b) => a - b));
} else for (let y = Y0; y <= Y1; y++) if (y !== 0) YEARS.push(y);

// ---------- data prep ----------
const SEEDS = SEEDS_RAW.split(/\s{2,}|\n+/).map(s => s.trim()).filter(Boolean).map(s => {
  const [z, n, c] = s.split('|'); const [lon, lat] = c.split(',').map(Number); return { z, n, lon, lat };
});
const byName = new Map();
SEEDS.forEach((s, i) => { if (s.z !== 'x') byName.set(s.n, i); });

function resolve(tok, cur) {
  const out = [];
  for (const t of tok.split(/\s+/).filter(Boolean)) {
    if (t === '*') SEEDS.forEach((s, i) => s.z !== 'x' && out.push(i));
    else if (t[0] === '@') SEEDS.forEach((s, i) => s.z === t.slice(1) && out.push(i));
    else if (t[0] === '#') cur.forEach((f, i) => f === t.slice(1) && out.push(i));
    else if (byName.has(t)) out.push(byName.get(t));
    else console.warn('unknown seed', t);
  }
  return out;
}
const tOf = (y, m) => y + (m - 1) / 12;

const PEOPLE = new Map(PEOPLE_RAW.map(([n, f, zi, life, bio]) => [n, { n, f, zi, life, bio, ev: [], live: [], stops: [] }]));
// 行迹补点（构建时由 books/_stops.js 注入）：没有单独成事件的任职、贬谪、居住地点，只画进人物行迹（空心点），并列在人物页的经历里，不编号
(typeof STOPS_INJ === 'undefined' ? [] : STOPS_INJ).forEach(([n, y, mo, p, m, ll, note]) => { const P = PEOPLE.get(n); if (P) P.stops.push({ y, mo, p, m, ll, note, t: tOf(y, mo) }); });
PEOPLE.forEach(P => P.stops.sort((a, b) => a.t - b.t));
// post：事件发生时此人已故（追尊、图像、平反，或事件开头追述其生前之事）。行迹、交汇图、同场人物、编号都只计 live（在世时的事件）
const isPost = (e, n) => !!(e.post && e.post.includes(n));
// 事件没写今地名 m 的（南洋、西域、非洲诸卷）：取同名城邑注释里“今……”的一段，没有就留空，显示时省去括号
EVENTS.forEach(e => { if (e.m == null) { const c = (typeof CITIES === 'undefined' ? [] : CITIES).find(c => c.n.some(x => x[1] === e.p)), mm = c && c.m && c.m.match(/今[^，；。]*/); e.m = mm ? mm[0] : ''; } });
const pm = (p, m) => (m ? `${p}（${m}）` : p);
EVENTS.forEach((e, i) => { e.i = i; e.who.forEach(n => { const p = PEOPLE.get(n); if (p) { p.ev.push(i); if (!isPost(e, n)) p.live.push(i); } else console.warn('missing person', n); }); });

// 时间轴步进：每年一个“年初”步，其后是当年各事件（按月份）。疆域按步计算，同一年内可多次变化。
const STEPS = [], YEAR_STEP = {}, EV_STEP = [];
for (const y of YEARS) {
  // 年初一步排在当年正月事件之前：当年有正月事件时 t 取略早于 y，否则写成 t < y 的改名阈值、(y, 1) 的疆域快照会在年初一步就生效，比正月的那个事件早一步
  YEAR_STEP[y] = STEPS.length; STEPS.push({ y, t: tOf(y, 1) - (EVENTS.some(e => e.y === y && e.mo <= 1) ? 1e-6 : 0), ev: null });
  EVENTS.filter(e => e.y === y).sort((a, b) => a.mo - b.mo || a.i - b.i)
    .forEach(e => { EV_STEP[e.i] = STEPS.length; STEPS.push({ y, t: tOf(y, e.mo), ev: e.i }); });
}
// 快照的依据与存疑：[年, 月, [[势力, 范围, 注?], …], 注?]，注写成字符串（依据）或 { ref: 依据, q: 存疑说明 }；
// 范围一项的注与整条快照的注合并，前者优先。存疑的地块在地图上加斜线纹
const snapNote = (si, pi) => {
  const s = SNAPSHOTS[si], o = n => (n == null ? {} : typeof n === 'string' ? { ref: n } : n);
  const n = { ...o(s[3]), ...o(s[2][pi][2]) };
  return n.ref || n.q ? n : null;
};
// STATES：每一步各种子点的势力；PROVS：此刻的归属来自哪条快照的哪一项（快照序号 × 256 + 项序号，-1 为 baseFaction）；SNAP_STEP：每条快照生效的那一步
const STATES = [], PROVS = [], SNAP_STEP = [];
{
  let cur = SEEDS.map(s => (s.z === 'x' ? 'x' : B.baseFaction)), prov = new Int32Array(SEEDS.length).fill(-1);
  const apply = si => SNAPSHOTS[si][2].forEach(([f, tok], pi) => resolve(tok, cur).forEach(i => { cur[i] = f; prov[i] = si * 256 + pi; }));
  // 第一条快照是开局形势：不论写的是几月，都从卷首第一步起生效（否则卷首年初一步全图退回 baseFaction 底色）
  if (SNAPSHOTS.length) { apply(0); SNAP_STEP[0] = 0; }
  let si = SNAPSHOTS.length ? 1 : 0;
  for (const st of STEPS) {
    while (si < SNAPSHOTS.length && tOf(SNAPSHOTS[si][0], SNAPSHOTS[si][1]) <= st.t + 1e-9) { apply(si); SNAP_STEP[si] = STATES.length; si++; }
    STATES.push(cur.slice()); PROVS.push(prov.slice());
  }
}
const QSET = PROVS.map(pr => { const q = new Set(); pr.forEach((c, i) => { if (c >= 0) { const n = snapNote(c >> 8, c & 255); if (n && n.q) q.add(i); } }); return q; });
const EV_ALL = EVENTS.slice().sort((a, b) => EV_STEP[a.i] - EV_STEP[b.i]);
// 两条事件线：史事（战事、政事、外交）与文化。时间轴圆点、地图标记、播放、上下翻页与本年大事只走当前一条线，疆域照常逐年推进
const HAS_CUL = EVENTS.some(e => e.k === 'cul');
let LINE = 'main';
const lineOf = e => (e.k === 'cul' ? 'cul' : 'main');
const onLine = e => lineOf(e) === LINE;
let EV_SORTED = EV_ALL.filter(onLine);
// 人物页签只列当前一条线上出场的人；切换线时通知人物交汇图重画
const onLineP = p => p.ev.some(i => onLine(EVENTS[i]));
const lineCnt = p => p.ev.filter(i => onLine(EVENTS[i])).length;
const LINE_HOOKS = [];

// ---------- calendar ----------
const DIG = '〇一二三四五六七八九';
function cnNum(n) {
  if (n === 1) return '元';
  if (n < 10) return DIG[n];
  const t = Math.floor(n / 10), o = n % 10;
  return (t === 1 ? '' : DIG[t]) + '十' + (o ? DIG[o] : '');
}
// 年号：BOOK.calendar.eras / spans（[起年, 年号, 起年记作第几年]，第三项缺省为 1，用于不立年号、以帝号接续纪年的“明帝二年”）；也可以直接给 BOOK.calendar.label(y) 返回 [{d, s}]
// 唐天宝三载至至德三载（744–758）称“载”：BOOK.calendar.zai = [744, 758]（各家都写“载”），或 { 唐: [744, 758] }（只有这一家）
function eras(y, t) { return erasFor(B.calendar || {}, y, t); }
// 干支：按天文纪年（公元前 1 年 = 0 年）推算；BOOK.calendar.ganzhi = false 时不用（西方各卷）
function ganzhi(y) { if (APPROX(y) || (B.calendar || {}).ganzhi === false) return ''; const a = y < 0 ? y + 1 : y; const i = ((a - 4) % 60 + 60) % 60; return '甲乙丙丁戊己庚辛壬癸'[i % 10] + '子丑寅卯辰巳午未申酉戌亥'[i % 12]; }
function phaseOf(y) { return PHASES.find(p => y >= p[0] && y <= p[1]) || [y, y, '']; }
/*CAL*/
// 时间轴与年份标题只列 BOOK.calendar.axis 中的几家（五代十国并存的年号太多）；事件详情仍按家补全
function eraLine(y, sep = ' · ', t) { const ax = (B.calendar || {}).axis, es = eras(y, t).filter(x => !ax || ax.includes(x.d)); return !es.length ? '' : es.length === 1 ? es[0].s : es.map(eraFmt).join(sep); }
const calLine = e => calText(e, B.calendar || {}, B.range, eras);
// t：当前一步的时间（年中换届、改元的 calendar.label 按它取），时间轴与年份标题传 STEPS[state.step].t
const yearLine = (y, sep = ' · ', t) => [ganzhi(y) && ganzhi(y) + '年', eraLine(y, sep, t)].filter(Boolean).join(sep);
const fName = (f, y) => FACTIONS[f].name(y);
// 所属：FACTIONS[f].realm（字符串或 t => 字符串）。同一所属的势力之间只画细边界，图例和面板按 BOOK.realms 分组
const realmOf = (f, t) => { const r = FACTIONS[f] && FACTIONS[f].realm; return (typeof r === 'function' ? r(t) : r) || null; };
// B.looseRealms 中的所属只用于图例分组，彼此之间仍画粗线（如互相攻伐的群雄）
// FACTIONS 的 of：附属于另一势力（唐的羁縻府州、明的羁縻卫所、清的藩部等），与所属势力之间不画势力界线，只留郡界；粗线只画在真正的邻国之间
// of 可以写成按时刻取值的函数（如西藏 1720 年起附属于清）；附属关系不论所属（realm）是否相同都只留郡界
const subOf = (f, t) => { const o = FACTIONS[f] && FACTIONS[f].of; return (typeof o === 'function' ? o(t) : o) || null; };
const nested = (a, b, t) => { const x = subOf(a, t), y = subOf(b, t); return x === b || y === a || (x != null && x === y); };
const sameRealm = (a, b, t) => { const r = realmOf(a, t); return r != null && r === realmOf(b, t) && !(B.looseRealms || []).includes(r); };
// 把 [[势力, 数]] 按 BOOK.realms 的顺序分组，返回 [[所属名或 null, 小计, [[势力, 数]…]]…]
// 附属势力（of）单列一组“羁縻 · 藩属”（BOOK.vassalRealm 可改名），排在宗主所在的组之后，不与粗线以外的四邻混在一起
function groupByRealm(counts, t) {
  if (!B.realms) return [[null, 0, counts]];
  const keys = Object.keys(B.realms), out = keys.map(k => [B.realms[k], 0, []]), rest = [B.otherRealm || '周边', 0, []], vas = [B.vassalRealm || '羁縻 · 藩属', 0, []];
  let host = -1;
  for (const fc of counts) {
    if (subOf(fc[0], t)) { vas[2].push(fc); vas[1] += fc[1]; if (host < 0) { let s = subOf(fc[0], t); while (subOf(s, t)) s = subOf(s, t); host = keys.indexOf(realmOf(s, t)); } continue; }
    const k = keys.indexOf(realmOf(fc[0], t)); const g = k >= 0 ? out[k] : rest; g[2].push(fc); g[1] += fc[1];
  }
  const all = [...out, rest];
  all.splice(host >= 0 ? host + 1 : 1, 0, vas);
  return all.filter(g => g[2].length);
}
// 地图上的势力名：可用 FACTIONS[f].mapName(t) 单独指定；BOOK.shortMapLabels 时去掉括号里的说明（如“齐（刘肥）”只标“齐”）
const mapName = (f, y) => FACTIONS[f].mapName ? FACTIONS[f].mapName(y) : B.shortMapLabels ? fName(f, y).replace(/（[^）]*）/g, '') : fName(f, y);
// 势力填充为不透明色：势力色与陆地底色按 --fo 混合，盖住下面的地形着色
let FILL = {};
function fillOf(f) {
  // blank：不着色（如史前聚落稀少之地），透出地形
  if (FACTIONS[f].blank) return 'transparent';
  if (!FILL[f]) {
    const cs = getComputedStyle(document.documentElement);
    FILL[f] = d3.interpolateRgb(cs.getPropertyValue('--land').trim(), FACTIONS[f].color)(+cs.getPropertyValue('--fo') || .56);
  }
  return FILL[f];
}
const fColor = f => FACTIONS[f].color;

// ---------- map ----------
// GeoJSON 采用逆时针外环（RFC 7946），d3-geo 需要顺时针，逐个多边形翻转
function rewind(fc) {
  for (const f of fc.features) {
    const g = f.geometry; if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const rings of polys) {
      if (d3.geoArea({ type: 'Polygon', coordinates: rings }) > 2 * Math.PI) rings.forEach(r => r.reverse());
    }
  }
}
// 陆地数据与拼块同在一份拓扑里时（UNITS.objects.nb），今省区、国界轮廓和周边国家都由拼块合并得到，与拼块外缘完全重合
if (UNITS.objects.nb) {
  // 拼块属性 c 为外国国家代码（朝鲜、越南、蒙古等）；没有 c 的是中国的地级行政区
  const ug = UNITS.objects.units.geometries, isCN = g => !g.properties.c;
  const byP = d3.group(ug, g => g.properties.p);
  const mergeFeat = (n, gs) => ({ type: 'Feature', properties: { n }, geometry: topojson.merge(UNITS, gs) });
  GEO.cn = { type: 'FeatureCollection', features: [...byP].filter(([, gs]) => isCN(gs[0])).map(([p, gs]) => mergeFeat(p, gs)) };
  GEO.cnout = { type: 'FeatureCollection', features: [mergeFeat('中国', ug.filter(isCN))] };
  GEO.nb = topojson.feature(UNITS, UNITS.objects.nb);
  GEO.nb.features = GEO.nb.features.filter(f => f.geometry);
  GEO.nb.features.push(...[...byP].filter(([, gs]) => !isCN(gs[0])).map(([p, gs]) => mergeFeat(p, gs)));
}
rewind(GEO.cn); rewind(GEO.nb); rewind(GEO.cnout);
const svg = d3.select('#map').attr('viewBox', `0 0 ${W} ${H}`);
const PJ = BASEMAP.projection;
// 球面（试点）：底图配置带 globeTerrain 时（构建时按 YUTU_GLOBE 加上），地图画成可转动的正射投影地球。
// 矢量仍用 SVG，每次转动、缩放按新投影重算各路径与标注的位置；海、陆地与地形画在 SVG 下面的画布上，地形明暗画在势力着色之上的另一张画布上
const GLOBE = !!BASEMAP.globeTerrain;
const proj = GLOBE ? d3.geoOrthographic().clipAngle(90).precision(0.35) : ({ conicEqualArea: d3.geoConicEqualArea, conicConformal: d3.geoConicConformal, mercator: d3.geoMercator, equirectangular: d3.geoEquirectangular, equalEarth: d3.geoEqualEarth, miller: (() => { const r = (l, p) => [l, 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * p))]; r.invert = (x, y) => [x, 2.5 * Math.atan(Math.exp(0.8 * y)) - 0.625 * Math.PI]; return () => d3.geoProjection(r); })() })[PJ.type]()
  .rotate(PJ.rotate || [0, 0]);
if (!GLOBE && PJ.parallels && proj.parallels) proj.parallels(PJ.parallels);
// 球面：GS 为当前视角（rot 旋转、k 缩放、tr 地球中心在 viewBox 里的位置）；k = 1 时整个地球恰好放进地图框
const R0 = Math.min(W, H) / 2 - 12;
const GS = { rot: [0, 0, 0], k: 1, tr: [W / 2, H / 2] };
if (GLOBE) { const c = B.view ? d3.geoCentroid({ type: 'MultiPoint', coordinates: B.view }) : [0, 0]; GS.rot = [-c[0], -c[1], 0]; proj.rotate(GS.rot).scale(R0).translate(GS.tr); }
else proj.fitExtent(PJ.fitPadding, { type: 'MultiPoint', coordinates: PJ.fitPoints });
const path = d3.geoPath(proj);
// 图廓右下角注明所用投影（球面不注）
const PJ_NAME = { miller: '米勒投影', mercator: '墨卡托投影', equirectangular: '等距圆柱投影', conicEqualArea: '等积圆锥投影', conicConformal: '兰伯特等角圆锥投影', equalEarth: '等地球投影' }[PJ.type];
{ const t = document.getElementById('projtag'); if (t && !GLOBE && PJ_NAME) { t.textContent = PJ_NAME; t.hidden = false; } }
// 球面：设置路径并登记几何，转动时按新投影重画（平面地图只设置一次）
const REG = new Map(), TREG = [];
const setD = (sel, g) => { sel.each(function (d) { const geo = g === undefined ? d : g; if (GLOBE) REG.set(this, geo); this.setAttribute('d', path(geo) || ''); }); return sel; };
const gCenter = () => [-GS.rot[0], -GS.rot[1]];
const vis = ll => !GLOBE || d3.geoDistance(ll, gCenter()) < Math.PI / 2 - 0.02;
const tp = ll => (vis(ll) ? `translate(${proj(ll)})` : 'translate(-99999,-99999)');
const setT = (sel, llf) => { sel.attr('transform', d => tp(llf(d))); if (GLOBE) TREG.push([sel, llf]); return sel; };
// 标注、标记的缩放：平面地图整组按 1 / K 缩放抵消放大；球面不缩放整组，字号随缩放略增
// 势力名、古代地区名随放大略为变大，但到 FCAP 为止（相对初始视野），免得越放大越压住底下的城名与事件
const FCAP = () => Math.max(1, Math.sqrt(HOME.k || 1)) * 1.25;
const kS = () => (GLOBE ? 1 : 1 / K), kF = () => (GLOBE ? Math.min(1.8, Math.sqrt(K)) : Math.min(Math.sqrt(K), FCAP()) / K);
let svg2 = null, cvBase = null, cvRel = null;
if (GLOBE) {
  const mw = svg.node().parentNode; mw.classList.add('globe');
  cvBase = document.createElement('canvas'); cvRel = document.createElement('canvas'); cvRel.className = 'terrain';
  mw.insertBefore(cvBase, svg.node());
  svg2 = d3.select(mw).insert('svg', () => svg.node().nextSibling).attr('id', 'map2').attr('viewBox', `0 0 ${W} ${H}`).attr('preserveAspectRatio', 'xMidYMid meet').attr('aria-hidden', 'true');
  mw.insertBefore(cvRel, svg2.node());
  document.head.insertAdjacentHTML('beforeend', `<style>
.mapwrap.globe { background: var(--bg); }
.mapwrap.globe > canvas, .mapwrap.globe > #map, .mapwrap.globe > #map2 { position: absolute; inset: 0; width: 100%; height: 100%; }
.mapwrap.globe > canvas, .mapwrap.globe > #map2 { pointer-events: none; }
.mapwrap.globe > canvas.terrain { opacity: var(--terrain-o); }
.mapwrap.globe .hide-terrain-c { display: none; }
#map2 .ev, #map2 .city { pointer-events: visiblePainted; }
</style>`);
}
const svgC = GLOBE ? d3.selectAll([svg.node(), svg2.node()]) : svg;

const root = svg.append('g');
if (!GLOBE) root.append('rect').attr('x', -8 * W).attr('y', -8 * H).attr('width', 17 * W).attr('height', 17 * H).attr('fill', 'var(--sea)');
const gLand = root.append('g');
// 底图范围（basemap.json 的 globeCover 各框）以外的全球陆地：画成不上色的陆地，地图不在框边截断。
// 框内由底图自己的拼块与周边陆地负责，全球陆地用遮罩挡掉；南极洲不画（圆锥投影里会变形成一圈）
// 经度跨度超过 120° 的框按经度切成几段（如 world 底图的全经度框）：整框的球面面积超过半球，会被 rewind 当成反向的补集
// 相邻两块互相压 0.05°，免得接边处抗锯齿留下一道细缝
const splitBox = ([x0, y0, x1, y1]) => { const n = Math.ceil((x1 - x0) / 120), w = (x1 - x0) / n, e = 0.05; return d3.range(n).map(i => [i ? x0 + i * w - e : x0, y0, i === n - 1 ? x1 : x0 + (i + 1) * w + e, y1]); };
const BOXES = WORLD ? (BASEMAP.globeCover || []).flatMap(splitBox).map(([x0, y0, x1, y1]) => ({ type: 'Polygon', coordinates: [d3.geoGraticule().extent([[x0, y0], [x1, y1]]).precision(0.5).outline().coordinates[0]] })) : [];
BOXES.forEach(g => { if (d3.geoArea(g) > 2 * Math.PI) g.coordinates[0].reverse(); });
const WORLD_LAND = WORLD ? (() => { const f = topojson.feature(WORLD, WORLD.objects.land), polys = [];
  for (const x of f.features) { const g = x.geometry; for (const p of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) if (d3.max(p[0], c => c[1]) > -55) polys.push(p); }
  const fc = { type: 'FeatureCollection', features: polys.map(p => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: p } })) }; rewind(fc); return fc; })() : null;
let terrainLayer = () => {};
if (!GLOBE) {
if (WORLD_LAND) {
  const m = svg.append('defs').append('mask').attr('id', 'outcover').attr('maskUnits', 'userSpaceOnUse').attr('x', -8 * W).attr('y', -8 * H).attr('width', 17 * W).attr('height', 17 * H);
  m.append('rect').attr('x', -8 * W).attr('y', -8 * H).attr('width', 17 * W).attr('height', 17 * H).attr('fill', '#fff');
  m.selectAll('path').data(BOXES).join('path').attr('d', path).attr('fill', '#000');
  gLand.append('path').attr('class', 'land-x').attr('mask', 'url(#outcover)').attr('d', path(WORLD_LAND));
}
gLand.selectAll('path.nb').data(GEO.nb.features).join('path').attr('class', 'land-x').attr('d', path);
gLand.selectAll('path.cn').data(GEO.cn.features).join('path').attr('class', 'land').attr('d', path);
// 地形：底图配置里的图层，base 位于势力着色之下，relief（中性明暗）叠在之上
// 地形图只画在陆地上（按陆地轮廓裁切，海面不出现阴影）
svg.append('defs').append('clipPath').attr('id', 'landclip').selectAll('path').data([...GEO.cn.features, ...GEO.nb.features]).join('path').attr('d', path);
// world: true 的一层（terrain-world.webp，tools/terrain.js 用 z4 全球瓦片渲染）是底图地形图以外的地形，画两份：
// 一份在 globeCover 框外的全球陆地上，一份在框内底图陆地上、其他地形图（terrain-wide 等）的范围以外
if (WORLD_LAND) {
  const d = svg.select('defs');
  d.append('clipPath').attr('id', 'worldclip').append('path').attr('d', path(WORLD_LAND));
  const tm = d.append('mask').attr('id', 'terrout').attr('maskUnits', 'userSpaceOnUse').attr('x', -8 * W).attr('y', -8 * H).attr('width', 17 * W).attr('height', 17 * H);
  tm.append('rect').attr('x', -8 * W).attr('y', -8 * H).attr('width', 17 * W).attr('height', 17 * H).attr('fill', '#fff');
  // 底图自带的地形图边缘有约 50 个单位的羽化渐隐，挖空的范围向内缩 25，让全球地形垫在渐隐带下面，不留淡色缝
  const IN = 25;
  BASEMAP.terrain.filter(t => !t.world && t.layer === 'base').forEach(t => tm.append('rect').attr('x', t.ext[0] + IN).attr('y', t.ext[1] + IN).attr('width', Math.max(0, t.ext[2] - t.ext[0] - 2 * IN)).attr('height', Math.max(0, t.ext[3] - t.ext[1] - 2 * IN)).attr('fill', '#000'));
}
terrainLayer = (g, layer) => BASEMAP.terrain.filter(t => t.layer === layer && (!t.world || WORLD_LAND)).flatMap(t => t.world ? [[t, 'worldclip', 'outcover'], [t, 'landclip', 'terrout']] : [[t, 'landclip', null]]).forEach(([t, clip, mask]) => g.append('image').attr('class', 'terrain')
  .attr('clip-path', `url(#${clip})`).attr('mask', mask && `url(#${mask})`).attr('href', t.href)
  .attr('x', t.ext[0]).attr('y', t.ext[1]).attr('width', t.ext[2] - t.ext[0]).attr('height', t.ext[3] - t.ext[1]).attr('preserveAspectRatio', 'none'));
terrainLayer(root, 'base');
}
// 拼块与周边陆地之间的缝（底图生成时没有拼严，如西伯利亚拼块以北、库页岛北部）：合并全部陆地后内部的洞，
// 中心落在 WORLDC（BOOK.outer 列出的国家）某国境内的按该国上色，海岸线与拼块外缘在缝边不画；里海等落在各国之外的不动
const GAPS = (() => { const out = []; if (!WORLD_LAND || typeof WORLDC === 'undefined' || !WORLDC || !UNITS.objects.nb || !B.outer) return out;
  const ws = WORLDC.features.filter(f => f.geometry && B.outer[f.properties.n]); if (!ws.length) return out;
  rewind({ features: ws });
  const mg = topojson.merge(UNITS, [...UNITS.objects.units.geometries, ...UNITS.objects.nb.geometries]);
  for (const poly of mg.coordinates) for (const h of poly.slice(1)) {
    let g = { type: 'Polygon', coordinates: [h] }; if (d3.geoArea(g) > 2 * Math.PI) g = { type: 'Polygon', coordinates: [h.slice().reverse()] };
    const c = d3.geoCentroid(g), w = ws.find(f => d3.geoContains(f, c));
    if (w) out.push({ type: 'Feature', properties: { n: w.properties.n }, geometry: g });
  }
  return out; })();
// 拼块外缘里与周边陆地只是贴着、没有共用边界的一段（如西伯利亚拼块北缘与周边的俄罗斯）两侧都是陆地，不画：
// 把全部拼块与周边陆地按经纬度画到一张 0.1° 的屏外位图上，外缘每一小段的中点向两侧各偏 0.15°，两侧都落在陆地上就略去
// 陆地位图只画一次、多次调用共用（世界底图约 3600×1400 像素，每次重画要几十 MB 内存），用完即只留 alpha 一个通道
let LAND_BITS;
function landBits() {
  if (LAND_BITS !== undefined) return LAND_BITS;
  const fc = { type: 'FeatureCollection', features: [...topojson.feature(UNITS, UNITS.objects.units).features.filter(f => f.geometry), ...topojson.feature(UNITS, UNITS.objects.nb).features.filter(f => f.geometry), ...GAPS] };
  const cb = BASEMAP.globeCover || [], [[x0, y0], [x1, y1]] = cb.length ? [[d3.min(cb, b => b[0]), d3.min(cb, b => b[1])], [d3.max(cb, b => b[2]), d3.max(cb, b => b[3])]] : d3.geoBounds(fc), R = 10, cw = Math.ceil((x1 - x0) * R) + 4, ch = Math.ceil((y1 - y0) * R) + 4;
  if (!(cw > 0 && ch > 0 && cw * ch < 6e6)) return (LAND_BITS = null);
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const c = cv.getContext('2d');
  const pj = d3.geoEquirectangular().scale(180 / Math.PI * R).translate([-(x0 - 0.2) * R, (y1 + 0.2) * R]);
  c.beginPath(); d3.geoPath(pj, c)(fc); c.fill();
  const rgba = c.getImageData(0, 0, cw, ch).data, a = new Uint8Array(cw * ch); for (let i = 0; i < a.length; i++) a[i] = rgba[i * 4 + 3] > 128 ? 1 : 0;
  cv.width = cv.height = 0;
  // 横跨整圈经度的底图（世界底图），偏移点越过 ±180° 时绕回另一侧
  const wrap = x1 - x0 >= 359;
  return (LAND_BITS = { a, cw, ch, pj, wrap });
}
function landGap(m) { const L = landBits(); if (!L) return m;
  const { a, cw, ch, pj, wrap } = L, land = ll => { if (wrap) ll = [((ll[0] + 180) % 360 + 360) % 360 - 180, ll[1]]; const [x, y] = pj(ll).map(Math.floor); return x >= 0 && y >= 0 && x < cw && y < ch && a[y * cw + x] === 1; };
  const out = [];
  for (const l of m.coordinates) { let cur = [l[0]];
    for (let i = 1; i < l.length; i++) { const p = l[i - 1], q = l[i], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1, o = 0.15;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, gap = land([mx - dy / d * o, my + dx / d * o]) && land([mx + dy / d * o, my - dx / d * o]);
      if (gap) { if (cur.length > 1) out.push(cur); cur = [q]; } else cur.push(q); }
    if (cur.length > 1) out.push(cur); }
  return { type: 'MultiLineString', coordinates: out };
}
// 海岸线：所有陆地（拼块与周边国家）的外缘；周边国家彼此之间的陆上国界不画
// 海岸线去掉沿裁切框的直线段（周边陆地在 globeCover 框边截断、全球陆地在外扩框边截断，那里其实是陆地）
const CUT = WORLD_LAND ? BASEMAP.globeCover || [] : [];
const onCut = (p, q) => CUT.some(([x0, y0, x1, y1]) => [x0, x1].some(x => Math.abs(p[0] - x) < 0.02 && Math.abs(q[0] - x) < 0.02) || [y0, y1].some(y => Math.abs(p[1] - y) < 0.02 && Math.abs(q[1] - y) < 0.02));
const dropCut = m => { if (!CUT.length) return m; const out = [];
  for (const l of m.coordinates) { let cur = [l[0]]; for (let i = 1; i < l.length; i++) { if (onCut(l[i - 1], l[i])) { if (cur.length > 1) out.push(cur); cur = [l[i]]; } else cur.push(l[i]); } if (cur.length > 1) out.push(cur); }
  return { type: 'MultiLineString', coordinates: out }; };
if (!GLOBE && WORLD_LAND) root.append('path').attr('class', 'coast').attr('mask', 'url(#outcover)').attr('d', path({ type: 'MultiLineString', coordinates: WORLD_LAND.features.flatMap(f => f.geometry.coordinates) }));
if (!GLOBE && UNITS.objects.nb) root.append('path').attr('class', 'coast')
  .attr('d', path(landGap(dropCut(topojson.mesh(UNITS, { type: 'GeometryCollection', geometries: [...UNITS.objects.units.geometries, ...UNITS.objects.nb.geometries] }, (a, b) => a === b)))));

let pts = SEEDS.map(s => proj([s.lon, s.lat]));

// 古政区的范围：按 BOOK.scope 挑出现代地级行政区，再归入最近的种子点（或 UNIT_OVERRIDES 指定）拼合
const SC = B.scope || {};
// 有飞地的地级区（如伊犁州的奎屯、海西州的唐古拉山镇）拆成几块，各自归入最近的种子点；
// 属性 w 的拼块（冲绳的先岛诸岛、越南广宁的近海岛屿）整块归属，免得离岛被对岸的种子点分走
UNITS.objects.units.geometries = UNITS.objects.units.geometries.flatMap(g =>
  g.type === 'MultiPolygon' && g.arcs.length > 1 && !g.properties.w ? g.arcs.map(a => ({ type: 'Polygon', arcs: a, properties: { ...g.properties } })) : [g]);
const UALL = topojson.feature(UNITS, UNITS.objects.units); rewind(UALL);
const inScope = f => {
  // 底图里少数要素没有几何（如越南昆仑岛），不纳入
  if (!f.geometry) return false;
  const { n, p } = f.properties;
  if ((SC.provinces || []).includes(p)) return true;
  if ((SC.partial || {})[p]) return SC.partial[p].includes(n);
  if ((SC.minLat || {})[p] != null) return d3.geoCentroid(f)[1] >= SC.minLat[p];
  return false;
};
const keep = UALL.features.map(inScope);
const UOBJ = { type: 'GeometryCollection', geometries: UNITS.objects.units.geometries.filter((g, k) => keep[k]) };
const UF = { type: 'FeatureCollection', features: UALL.features.filter((f, k) => keep[k]) };
UF.features.forEach((f, k) => {
  // 不同国家有同名一级区（如沙特阿拉伯与埃及的 Ash Sharqiyah）时，可写成「国家/区名」精确指定，优先于只写区名
  // 拼块带所在州省 s 时（美洲底图），还可写 '@今国名/州名' 或 '@州名' 把整州归一个种子点，优先级低于逐块指定
  const UO = typeof UNIT_OVERRIDES !== 'undefined' ? UNIT_OVERRIDES : {}, o = UO[f.properties.p + '/' + f.properties.n] ?? UO[f.properties.n] ?? (f.properties.s ? UO['@' + f.properties.p + '/' + f.properties.s] ?? UO['@' + f.properties.s] : undefined);
  // 值写成用空格隔开的几个种子点名（如 '@Tottori': '因幡 伯耆'）时，在这几个种子点里取最近的一个
  const cand = o != null && o.includes(' ') ? o.split(/\s+/).map(n => byName.get(n)).filter(i => i != null && i >= 0) : null;
  let j = o != null && !cand ? byName.get(o) : -1;
  if (j == null || j < 0) {
    const c = d3.geoCentroid(f); let bd = Infinity;
    (cand && cand.length ? cand : SEEDS.map((_, i) => i)).forEach(i => { const s = SEEDS[i], dx = (((s.lon - c[0]) % 360 + 540) % 360 - 180) * Math.cos(c[1] * Math.PI / 180), dy = s.lat - c[1], d = dx * dx + dy * dy; if (d < bd) { bd = d; j = i; } });
  }
  f.properties.j = j; UOBJ.geometries[k].properties.j = j;
});
const HAS_LAND = new Set(UF.features.map(f => f.properties.j));
const meshG = fn => topojson.mesh(UNITS, UOBJ, fn);
// 底图范围以外的周边陆地（UNITS.objects.nb，如俄罗斯西伯利亚、日本本土）按 BOOK.outer 上色：
// { 周边陆地名: 势力 | [[起始时刻, 势力或 null], …] }；只上色，不分种子点、不计入势力的地块数
const OUTER = B.outer || {};
const outerOf = (n, t) => { const v = OUTER[n]; if (!v) return null; if (typeof v === 'string') return v; let f = null; for (const [t0, g] of v) if (t0 <= t + 1e-9) f = g; return f; };
const NBG = UNITS.objects.nb ? UNITS.objects.nb.geometries : [];
const OUTF = UNITS.objects.nb ? topojson.feature(UNITS, UNITS.objects.nb).features.map((f, k) => ({ ...f, k })).filter(f => f.geometry && OUTER[f.properties.n]) : [];
// 底图范围（globeCover 框）以外的同名国家（WORLDC，构建时按 BOOK.outer 挑出）：一并上色，只画在框外，与框内的周边陆地接上
const OUTW = WORLD_LAND && typeof WORLDC !== 'undefined' && WORLDC ? WORLDC.features.filter(f => f.geometry && OUTER[f.properties.n]).map(f => ({ ...f, w: 1 })) : [];
if (OUTW.length && GLOBE) {
  // 球面：框外的遮罩随转动重画
  const m = svg.append('defs').append('mask').attr('id', 'outcoverG').attr('maskUnits', 'userSpaceOnUse').attr('x', -8 * W).attr('y', -8 * H).attr('width', 17 * W).attr('height', 17 * H);
  m.append('rect').attr('x', -8 * W).attr('y', -8 * H).attr('width', 17 * W).attr('height', 17 * H).attr('fill', '#fff');
  m.selectAll('path').data(BOXES).join('path').attr('fill', '#000').call(setD);
}
OUTF.push(...OUTW);
OUTF.push(...GAPS);
rewind({ features: OUTF });
const outerCells = root.append('g').selectAll('path').data(OUTF).join('path').attr('class', 'cell').attr('fill', 'transparent').attr('mask', d => (d.w ? `url(#${GLOBE ? 'outcoverG' : 'outcover'})` : null)).call(setD);
const gTerr = root.append('g');
const cells = gTerr.selectAll('path').data(UF.features).join('path').attr('class', 'cell').call(setD);
// 底图简化时被删空几何的微型国家与小岛（图瓦卢、梵蒂冈、马尔代夫各环礁等，拼块只剩名字，经 UNIT_OVERRIDES 指到种子点）：
// 该种子点没有别的拼块时，在种子点画一个随势力上色的小圆点代替
const MICRO = (() => { const UO = typeof UNIT_OVERRIDES !== 'undefined' ? UNIT_OVERRIDES : {}, out = new Set();
  for (const f of UALL.features) { if (f.geometry) continue; const { n, p, s } = f.properties;
    if (!((SC.provinces || []).includes(p) || ((SC.partial || {})[p] || []).includes(n))) continue;
    const o = UO[p + '/' + n] ?? UO[n] ?? (s ? UO['@' + p + '/' + s] ?? UO['@' + s] : undefined), j = o != null ? byName.get(o.split(/\s+/)[0]) : null;
    if (j != null && j >= 0 && !HAS_LAND.has(j)) out.add(j); }
  return [...out]; })();
const microG = setT(gTerr.append('g').attr('class', 'micro').selectAll('g').data(MICRO).join('g'), j => [SEEDS[j].lon, SEEDS[j].lat]);
// 与城邑点同处的圆点放大成环，免得被城邑点盖住
const MICRO_SET = new Set(MICRO), SHOWN = j => HAS_LAND.has(j) || MICRO_SET.has(j);
const microR = j => ((typeof CITIES === 'undefined' ? [] : CITIES).some(c => Math.hypot((c.ll[0] - SEEDS[j].lon) * Math.cos(SEEDS[j].lat * Math.PI / 180), c.ll[1] - SEEDS[j].lat) < 0.4) ? 6 : 3.4);
microG.append('g').attr('class', 'sc').append('circle').attr('r', microR).attr('stroke', 'var(--ink2)').attr('stroke-width', 0.7);
// 存疑的地块：势力色上叠一层斜线纹（线宽随缩放保持不变）
const hatch = svg.append('defs').append('pattern').attr('id', 'yutu-hatch').attr('patternUnits', 'userSpaceOnUse').attr('width', 7).attr('height', 7);
hatch.append('path').attr('d', 'M-1,1 l2,-2 M0,7 l7,-7 M6,8 l2,-2').attr('class', 'hatch-ln');
const qCells = root.append('g').attr('class', 'qcells').selectAll('path').data(UF.features).join('path').call(setD).attr('fill', 'url(#yutu-hatch)').style('display', 'none');
// 势力着色之上只叠中性的局部明暗（已去掉大范围明暗），同一势力内颜色保持一致
terrainLayer(root, 'relief');
const rootT = GLOBE ? svg2.append('g') : root;
setD(rootT.append('path').attr('class', 'junline'), meshG((a, b) => a !== b && a.properties.j !== b.properties.j));
setD(rootT.append('path').attr('class', 'zhouline'), meshG((a, b) => a !== b && SEEDS[a.properties.j].z !== SEEDS[b.properties.j].z));
const facBorderIn = rootT.append('path').attr('class', 'fborder-in');
const facBorder = rootT.append('path').attr('class', 'fborder');
// 拼块外缘：与不上色的陆地相邻的一段按势力国界画粗线，临海的一段画细线
let OUTER_BORDER = null;
if (UNITS.objects.nb) {
  const ALL = { type: 'GeometryCollection', geometries: [...UNITS.objects.units.geometries, ...UNITS.objects.nb.geometries] };
  const inS = g => g.properties && g.properties.j != null;
  // 与周边陆地相邻的一段：周边陆地按 BOOK.outer 上色且与拼块同属一势力时不画国界（renderTerritory 里按时刻更新）
  const outerBorder = rootT.append('path').attr('class', 'fborder');
  const outerEdge = (st, T) => topojson.mesh(UNITS, ALL, (a, b) => {
    if (a === b || (inS(a) && inS(b))) return false;
    // 两块周边陆地之间：有一边上色、两边势力不同时画国界（如俄国与日本的千岛）
    if (!inS(a) && !inS(b)) { const fa = a.properties && outerOf(a.properties.n, T), fb = b.properties && outerOf(b.properties.n, T); return (fa || fb) ? fa !== fb : false; }
    const u = inS(a) ? a : b, o = inS(a) ? b : a;
    return !(o.properties && st[u.properties.j] === outerOf(o.properties.n, T));
  });
  setD(outerBorder, outerEdge(STATES[0], STEPS[0].t));
  if (OUTF.length) OUTER_BORDER = (st, T) => setD(outerBorder, outerEdge(st, T));
  setD(rootT.append('path').attr('class', 'frontier'), landGap(topojson.mesh(UNITS, ALL, (a, b) => a === b && inS(a))));
} else setD(rootT.append('path').attr('class', 'frontier'), meshG((a, b) => a === b));
// 主区外缘（华夏舆图为今中国国界）；底图配置 natline: false 时不画
if (BASEMAP.natline !== false) setD(rootT.append('path').attr('class', 'natline'), GEO.cnout);

// 水系：河流取自 OpenStreetMap（长江、黄河等主要河流，至入海口），湖泊取自 Natural Earth
rewind(GEO.lk);
// 明清才形成的大湖（洪泽湖、微山湖，属性 y0 为大致形成年代）：本卷在此之前的不画
rootT.append('g').selectAll('path').data(GEO.lk.features.filter(f => !(f.properties.y0 > B.range[1]))).join('path').attr('class', 'lake').call(setD);
rootT.append('g').selectAll('path').data(GEO.rv.features).join('path')
  .attr('class', d => 'river' + (d.properties.m ? ' major' : '')).call(setD)
  .append('title').text(d => d.properties.n);
// 线状图层（books/_lines.js，构建时按本卷年代注入 LINES）：长城与边墙、运河、道路、丝路、航线，按当前时刻显示 y[0] ≤ t < y[1] + 1 的各条（带 x 的到 y[1] 为止），可在页头关掉
const LK = { wall: '长城', canal: '运河', road: '道路', silk: '丝路', sea: '航线' };
const lineName = (l, t) => { if (typeof l.n === 'string') return l.n; let n = l.n[0][1]; for (const [yy, nn] of l.n) if (yy <= t + 1e-9) n = nn; return n; };
const yrTxt = y => (y < 0 ? '前' + -y : '' + y);
const lineOn = (l, t) => l.y[0] <= t + 1e-9 && t < l.y[1] + (l.x ? 0 : 1);  // x：被后继线路在 y[1] 年接替，该年起不再画
const lineG = rootT.append('g').attr('class', 'lines').selectAll('g').data(LINES).join('g').attr('class', d => 'ln ln-' + d.k);
lineG.each(function (d) {
  const g = d3.select(this), dd = { type: 'MultiLineString', coordinates: d.p };
  // 粗而透明的一条承接鼠标；长城在实线上再叠一层短齿
  setD(g.append('path').attr('class', 'ln-hit'), dd);
  setD(g.append('path').attr('class', 'ln-base'), dd);
  if (d.k === 'wall') setD(g.append('path').attr('class', 'ln-tick'), dd);
});
lineG.on('mousemove', (ev, d) => showTip(ev, `<b>${esc(lineName(d, curT()))}</b><div class="s">${LK[d.k]} · ${yrTxt(d.y[0])}–${d.y[1] >= 1949 ? '' : yrTxt(d.y[1])}</div><div class="tq">${esc(d.d)}</div>${d.r ? `<div class="s">依据：${esc(d.r)}</div>` : ''}`)).on('mouseleave', hideTip);
const gModern = rootT.append('g').attr('class', 'modern');
gModern.selectAll('path').data(GEO.cn.features).join('path').call(setD);

const gLabels = rootT.append('g');
// 不在本书范围内（或只部分纳入）的今省区，始终显示省名（BOOK.outsideLabels 为 false 时不常显，如世界底图各卷）
const OUTSIDE = new Set(GEO.cn.features.map(f => f.properties.n).filter(n => !(SC.provinces || []).includes(n)));
const provLbl = gLabels.append('g').selectAll('text').data(GEO.cn.features.filter(f => f.geometry && (proj(d3.geoCentroid(f)) || [NaN]).every(Number.isFinite) && !(BASEMAP.noProvLabel || ['香港', '澳门']).includes(f.properties.n))).join('text')
  .attr('class', f => 'lbl prov-lbl' + (OUTSIDE.has(f.properties.n) && BOOK.outsideLabels !== false ? ' always' : '')).attr('text-anchor', 'middle')
  .call(setT, f => f.cen || (f.cen = d3.geoCentroid(f)))
  .text(f => '今' + f.properties.n);
const zhouLbl = gLabels.append('g').selectAll('text').data(ZHOU_LABELS).join('text')
  .attr('class', 'lbl zhou').attr('text-anchor', 'middle').call(setT, d => [d[1], d[2]]).text(d => d[0]);
const junLbl = gLabels.append('g').selectAll('text').data(SEEDS.filter(s => HAS_LAND.has(byName.get(s.n)))).join('text')
  .attr('class', 'lbl jun-lbl').attr('text-anchor', 'middle').call(setT, d => [d.lon, d.lat]).attr('dy', 13).text(d => d.n);
const countryLbl = gLabels.append('g').selectAll('text').data(BASEMAP.countryLabels || []).join('text')
  .attr('class', 'lbl country-lbl').attr('text-anchor', 'middle').call(setT, d => [d[1], d[2]]).text(d => '今' + d[0]);

const gCity = rootT.append('g');
const cityG = gCity.selectAll('g').data(CITIES).join('g').attr('class', 'city')
  .call(setT, d => d.ll);
const cityInner = cityG.append('g').attr('class', 'sc');
const cityDot = cityInner.append('circle');
const cityText = cityInner.append('text').attr('class', 'lbl').attr('x', 5).attr('y', -4);
cityG.on('mousemove', (ev, d) => showTip(ev, `<b>${esc(cityName(d, curT()))}</b><div class="s">${esc(d.m)}</div>`)).on('mouseleave', hideTip);
// 城邑名随时间变化，按当前一步的时刻 t（年 + (月 − 1) / 12，与 FACTIONS 的阈值同一口径）判断，阈值写成对应事件的 t 即落在该事件上；
// 整数年份从该年年初一步起生效（当年有正月事件时，年初一步取 y − 1e-6，则落在正月事件上）；不晚于卷首 Y0 的从第一步起就显示（与开局快照一致）。
// 第一个阈值之前、或名字写作空串时不显示该城
const cityName = (d, t) => { let n = ''; for (const [yy, nn] of d.n) if (yy <= t + 1e-9 || yy <= Y0) n = nn; return n; };
// 都城：cap: 1 全卷为都；迁都的写成 [[阈值, 1 或 0], …]，与城名同一口径
const cityCap = (d, t) => { if (!Array.isArray(d.cap)) return !!d.cap; let c = 0; for (const [yy, v] of d.cap) if (yy <= t + 1e-9 || yy <= Y0) c = v; return !!c; };

const gFac = rootT.append('g');
const gPath = rootT.append('g');
const gEv = rootT.append('g');

// ---------- zoom ----------
let K = 1;
// 图层：读者在页头「图层」菜单里选择显示哪些底图要素与哪几类文字，记在本机（localStorage yutu-layers），各合集、各卷通用。
// 三个预设：简洁、标准（默认）、详尽。旧版单独记的线状图层开关（yutu-lines）沿用
const LY_STD = { terrain: 1, modern: 1, zhou: 1, lines: 0, fac: 1, cap: 1, cityev: 1, cityo: 1, jun: 0, modname: 1, evlbl: 1 };
const LY_PRE = { simple: { ...LY_STD, modern: 0, zhou: 0, cityo: 0, modname: 0 }, std: LY_STD, full: Object.fromEntries(Object.keys(LY_STD).map(k => [k, 1])) };
const LY = { ...LY_STD };
try {
  const sv = JSON.parse(localStorage.getItem('yutu-layers') || 'null');
  if (sv) for (const k in LY) { if (k in sv) LY[k] = sv[k] ? 1 : 0; }
  else if (localStorage.getItem('yutu-lines') === '1') LY.lines = 1;
} catch (e) {}
// 初始视野：BOOK.view 给出若干经纬度点（本卷要看的地区的边缘，不是经纬度矩形的四角：圆锥投影下矩形四角比边的中点偏北，会把视野推向北方），
// 缩放到恰好容纳它们（可以小于 1，用于需要看到漠北、西域的书）。按地图框实际的宽高比与底部图例遮住的高度来算，
// 宽屏时左右多出的地方也用上，图例压住的那一条不算可见区域
let HOME = d3.zoomIdentity;
function homeTransform() {
  if (GLOBE) return globeHome();
  if (!B.view) return d3.zoomIdentity;
  const ps = B.view.map(c => proj(c)), xs = ps.map(p => p[0]), ys = ps.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // 地图框在 viewBox 坐标中的可见范围：svg 按 preserveAspectRatio = meet 映射，可见的是外层 .mapwrap（svg 本身可能比它矮，内容溢出仍可见）；
  // 底部图例压住的一条不算
  const box = svg.node().getBoundingClientRect(), wrap = svg.node().parentNode.getBoundingClientRect();
  const cw = box.width || W, ch = box.height || H, s = Math.min(cw / W, ch / H);
  const ux = x => (W - cw / s) / 2 + (x - box.left) / s, uy = y => (H - ch / s) / 2 + (y - box.top) / s;
  const lg = $('#legend').getBoundingClientRect(), bottom = lg.height ? Math.min(wrap.bottom, lg.top - 6) : wrap.bottom;
  const pad = 12, ax0 = ux(wrap.left) + pad, ax1 = ux(wrap.right) - pad, ay0 = uy(wrap.top) + pad, ay1 = uy(bottom) - pad;
  // 默认不放大到超过全图（k ≤ 1）；只看局部地区的卷可设 BOOK.viewMax（如 2.5）允许初始视野放大
  const k = Math.min(B.viewMax || 1, (ax1 - ax0) / (x1 - x0), (ay1 - ay0) / (y1 - y0));
  return d3.zoomIdentity.translate((ax0 + ax1) / 2 - k * (x0 + x1) / 2, (ay0 + ay1) / 2 - k * (y0 + y1) / 2).scale(k);
}
// 可见范围（viewBox 坐标，扣去图例）：平面与球面共用
function visibleArea() {
  const box = svg.node().getBoundingClientRect(), wrap = svg.node().parentNode.getBoundingClientRect();
  const cw = box.width || W, ch = box.height || H, s = Math.min(cw / W, ch / H);
  const ux = x => (W - cw / s) / 2 + (x - box.left) / s, uy = y => (H - ch / s) / 2 + (y - box.top) / s;
  const lg = $('#legend').getBoundingClientRect(), bottom = lg.height ? Math.min(wrap.bottom, lg.top - 6) : wrap.bottom;
  const pad = 12;
  return [ux(wrap.left) + pad, ux(wrap.right) - pad, uy(wrap.top) + pad, uy(bottom) - pad];
}
// 球面的初始视角：转到本卷 view 各点的球面中心，缩放到恰好容纳它们，地球中心放在可见范围里使它们居中
function globeHome() {
  const c = B.view ? d3.geoCentroid({ type: 'MultiPoint', coordinates: B.view }) : gCenter(), rot = [-c[0], -c[1], 0];
  const [ax0, ax1, ay0, ay1] = visibleArea();
  if (!B.view) return { rot, k: 1, tr: [(ax0 + ax1) / 2, (ay0 + ay1) / 2] };
  // 地球中心总在可见范围的中央；view 各点的外框不居中时，把外框中心转到正中再算一次
  let k = 1;
  for (let it = 0; it < 3; it++) {
    const pj = d3.geoOrthographic().clipAngle(90).rotate(rot).scale(R0).translate([0, 0]);
    // 只取正面半球上的 view 点：背面的点会被正射投影折回正面，把缩放算错（世界底图的 view 横跨半个地球以上）
    const fr = B.view.filter(v => d3.geoDistance(v, [-rot[0], -rot[1]]) < Math.PI / 2 - 0.02);
    if (fr.length < 2) break;
    const ps = fr.map(v => pj(v)), xs = ps.map(p => p[0]), ys = ps.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    k = Math.min((ax1 - ax0) / (x1 - x0), (ay1 - ay0) / (y1 - y0));
    // 视野超过半个地球：整球放进可见范围，中心不再按正面的部分点迭代（会一路漂向极区）
    if (fr.length < B.view.length) { k = Math.min(k, 1); break; }
    const m = pj.invert([(x0 + x1) / 2, (y0 + y1) / 2]); if (!m || !isFinite(m[0]) || !isFinite(m[1])) break;
    rot[0] = -m[0]; rot[1] = -m[1];
  }
  return { rot, k: isFinite(k) ? Math.max(0.8, Math.min(14, k)) : 1, tr: [(ax0 + ax1) / 2, (ay0 + ay1) / 2] };
}
// 平移范围：底图配置的 pan 与本卷 view 的投影范围取并集（view 西北角超出 pan 时，全景不被挤偏）
const PAN = (() => {
  let p = BASEMAP.pan || [[0, 0], [W, H]];
  // 有全球陆地时可以拖到底图范围以外：放宽到全球陆地的投影范围，但不超过底图四周各 1.5 倍
  if (WORLD_LAND) { const b = path.bounds(WORLD_LAND);
    p = [[Math.min(p[0][0], Math.max(b[0][0], -1.5 * W)), Math.min(p[0][1], Math.max(b[0][1], -1.5 * H))], [Math.max(p[1][0], Math.min(b[1][0], 2.5 * W)), Math.max(p[1][1], Math.min(b[1][1], 2.5 * H))]]; }
  // 本卷事件点（如白令海峡、夏威夷）超出上面范围时也放宽到能拖过去（四周留 60）
  const ev = EVENTS.filter(e => e.ll).map(e => proj(e.ll)).filter(q => q && isFinite(q[0]) && isFinite(q[1]));
  if (ev.length) p = [[Math.min(p[0][0], ...ev.map(q => q[0] - 60)), Math.min(p[0][1], ...ev.map(q => q[1] - 60))], [Math.max(p[1][0], ...ev.map(q => q[0] + 60)), Math.max(p[1][1], ...ev.map(q => q[1] + 60))]];
  if (!B.view) return p;
  const ps = B.view.map(c => proj(c)), xs = ps.map(q => q[0]), ys = ps.map(q => q[1]);
  return [[Math.min(p[0][0], ...xs), Math.min(p[0][1], ...ys)], [Math.max(p[1][0], ...xs), Math.max(p[1][1], ...ys)]];
})();
const zoom = d3.zoom().scaleExtent([0.4, 9]).translateExtent(PAN)
  .on('zoom', e => {
    if (GLOBE) return globeZoom(e);
    root.attr('transform', e.transform); K = e.transform.k; hatch.attr('patternTransform', `scale(${1 / K})`);
    root.selectAll('.sc').attr('transform', `scale(${1 / K})`);
    gFac.selectAll('text').attr('transform', d => `translate(${d.p}) scale(${kF()})`);
    labelSizes();
    svg.classed('show-prov', K >= 1.8 && LY.modname);
    svg.classed('show-jun', K >= 2.4);
  })
  .on('end', () => { facLabels(); placeLabels(); });
svg.call(zoom).on('dblclick.zoom', null);
$('#zin').onclick = () => (GLOBE ? globeTo({ k: GS.k * 1.6 }) : svg.transition().duration(300).call(zoom.scaleBy, 1.6));
$('#zout').onclick = () => (GLOBE ? globeTo({ k: GS.k / 1.6 }) : svg.transition().duration(300).call(zoom.scaleBy, 1 / 1.6));
$('#zreset').onclick = () => { if (B.view) HOME = homeTransform(); if (GLOBE) globeTo(HOME, 600); else svg.transition().duration(400).call(zoom.transform, HOME); };

// ---------- globe ----------
// 拖动转动地球（缩放不变时，d3.zoom 的平移量换算成经纬度），滚轮与双指只缩放；按钮、复位与跳到事件用 globeTo 动画转过去
const GK = [0.8, 14];
let LZ = d3.zoomIdentity;
function globeZoom(e) {
  const t = e.transform;
  if (e.sourceEvent) {
    if (GT) { GT.stop(); GT = null; }   // 用户拖动、缩放时停下正在进行的转动动画
    if (Math.abs(t.k - LZ.k) < 1e-9) {
      const sc = 180 / Math.PI / (R0 * GS.k), dx = t.x - LZ.x, dy = t.y - LZ.y;
      GS.rot = [GS.rot[0] + dx * sc, Math.max(-85, Math.min(85, GS.rot[1] - dy * sc)), 0];
    } else GS.k = Math.max(GK[0], Math.min(GK[1], GS.k * t.k / LZ.k));
  }
  LZ = t; reproject();
}
let GT = null;
function globeTo(to, ms = 450) {
  if (GT) GT.stop();
  const k = to.k != null ? Math.max(GK[0], Math.min(GK[1], to.k)) : GS.k;
  const ir = d3.geoInterpolate(gCenter(), to.rot ? [-to.rot[0], -to.rot[1]] : gCenter()), ik = d3.interpolate(GS.k, k), it = d3.interpolate(GS.tr, to.tr || GS.tr);
  GT = d3.timer(el => { const u = d3.easeCubicInOut(Math.min(1, el / ms)), c = ir(u);
    GS.rot = [-c[0], -c[1], 0]; GS.k = ik(u); GS.tr = it(u); reproject();
    if (u >= 1) { GT.stop(); GT = null; placeLabels(); } });
}
let RAF = 0;
function reproject() { if (!RAF) RAF = requestAnimationFrame(reprojectNow); }
function reprojectNow() {
  RAF = 0;
  proj.rotate(GS.rot).scale(R0 * GS.k).translate(GS.tr);
  K = GS.k / (HOME.k || 1);
  for (const [n, g] of REG) n.setAttribute('d', path(g) || '');
  for (const [sel, llf] of TREG) sel.attr('transform', d => tp(llf(d)));
  gEv.selectAll('g.ev').attr('transform', d => tp(d.ll));
  pts = SEEDS.map(s => proj([s.lon, s.lat]));
  facLabels();
  renderPersonPath();
  placeLabels();
  labelSizes();
  svgC.classed('show-prov', K >= 1.8 && LY.modname);
  svgC.classed('show-jun', K >= 2.4);
  drawGlobe();
}
// 画布：cvBase 海、经纬网、陆地、地形与海岸线（SVG 势力着色之下）；cvRel 地形明暗（势力着色之上、边界与标注之下）
// 地形是两张经纬度等距贴图（与地球页同一套：全球一张，高清区一张），由 WebGL 按正射投影反算经纬度取样，再按陆地轮廓裁切
const GT_ = BASEMAP.globeTerrain || {};
const GRAT = d3.geoGraticule10();
const LANDS = GLOBE ? (() => {
  const world = WORLD_LAND ? { type: 'GeometryCollection', geometries: WORLD_LAND.features.map(f => f.geometry) } : null;
  return { world, boxes: BOXES, nb: GEO.nb.features, cn: GEO.cn.features,
    worldCoast: WORLD_LAND ? { type: 'MultiLineString', coordinates: WORLD_LAND.features.flatMap(f => f.geometry.coordinates) } : null,
    coast: UNITS.objects.nb ? landGap(dropCut(topojson.mesh(UNITS, { type: 'GeometryCollection', geometries: [...UNITS.objects.units.geometries, ...UNITS.objects.nb.geometries] }, (a, b) => a === b))) : null };
})() : null;
function terrainGL(canvas, worldSrc, hiSrc) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, alpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const vs = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const fs = `precision highp float; uniform sampler2D tw; uniform sampler2D th; uniform float hasW; uniform float hasH;
    uniform vec2 ctr; uniform float sc; uniform vec2 rot; uniform vec4 ext; uniform float hh;
    void main(){ vec2 q = vec2(gl_FragCoord.x - ctr.x, (hh - gl_FragCoord.y) - ctr.y) / sc; q.y = -q.y; float r2 = dot(q, q); if (r2 > 1.0) discard;
      float cz = sqrt(1.0 - r2); float lam = atan(q.x, cz), phi = asin(clamp(q.y, -1.0, 1.0));
      float x = cos(phi) * cos(lam), y = cos(phi) * sin(lam), z = sin(phi);
      float cp = cos(rot.y), sp = sin(rot.y);
      float xx = x * cp + z * sp; float lon = (abs(y) + abs(xx) < 1e-6 ? 0.0 : atan(y, xx)) - rot.x, lat = asin(clamp(z * cp - x * sp, -1.0, 1.0));
      lon = degrees(lon); lat = degrees(lat); lon = mod(lon + 180.0, 360.0) - 180.0;
      vec4 c = hasW > 0.5 ? texture2D(tw, vec2((lon + 180.0) / 360.0, (90.0 - lat) / 180.0)) : vec4(0.0);
      if (hasH > 0.5) {
        float d = min(min(lon - ext.x, ext.y - lon), min(lat - ext.z, ext.w - lat));
        if (d > 0.0) { vec4 h = texture2D(th, vec2((lon - ext.x) / (ext.y - ext.x), (ext.w - lat) / (ext.w - ext.z))); c = mix(c, h, smoothstep(0.0, 4.0, d)); }
      }
      if (c.a <= 0.0) discard;
      gl_FragColor = c; }`;
  const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; };
  const pg = gl.createProgram(); gl.attachShader(pg, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pg, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pg);
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) return null;
  gl.useProgram(pg);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pg, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pg, n);
  gl.uniform4f(U('ext'), GT_.lon[0], GT_.lon[1], GT_.lat[0], GT_.lat[1]);
  gl.uniform1i(U('tw'), 0); gl.uniform1i(U('th'), 1); gl.uniform1f(U('hasW'), 0); gl.uniform1f(U('hasH'), 0);
  let ready = false;
  const load = (src, unit, flag, wrap) => { if (!src) return; const img = new Image(); img.onload = () => {
    gl.activeTexture(gl.TEXTURE0 + unit); const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.uniform1f(U(flag), 1); ready = true; reproject();
  }; img.src = src; };
  load(worldSrc, 0, 'hasW', true); load(hiSrc, 1, 'hasH', false);
  gl.disable(gl.BLEND);
  return (cx, cy, sc) => {
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!ready) return false;
    gl.uniform2f(U('ctr'), cx, cy); gl.uniform1f(U('sc'), sc); gl.uniform1f(U('hh'), canvas.height);
    gl.uniform2f(U('rot'), GS.rot[0] * Math.PI / 180, GS.rot[1] * Math.PI / 180);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  };
}
const GC = GLOBE ? [0, 1].map(() => document.createElement('canvas')) : [], MK = GLOBE ? document.createElement('canvas') : null;
const GLR = GLOBE ? [terrainGL(GC[0], GT_.world && GT_.world.base, GT_.base), terrainGL(GC[1], GT_.world && GT_.world.relief, GT_.relief)] : [];
// WebGL 上下文丢失（显卡重置、标签页长期挂起）后重建地形着色器
if (GLOBE) [[GT_.world && GT_.world.base, GT_.base], [GT_.world && GT_.world.relief, GT_.relief]].forEach(([w, h], i) => {
  GC[i].addEventListener('webglcontextlost', e => e.preventDefault());
  GC[i].addEventListener('webglcontextrestored', () => { GLR[i] = terrainGL(GC[i], w, h); reproject(); });
});
function drawGlobe() {
  if (!GLOBE) return;
  const box = svg.node().getBoundingClientRect(), cw = box.width, ch = box.height; if (!cw || !ch) return;
  const DPR = Math.min(2, window.devicePixelRatio || 1), s = Math.min(cw / W, ch / H), ox = (cw - W * s) / 2, oy = (ch - H * s) / 2;
  const pw = Math.round(cw * DPR), ph = Math.round(ch * DPR);
  for (const c of [cvBase, cvRel, ...GC, MK]) if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
  const cs = getComputedStyle(document.documentElement), V = n => cs.getPropertyValue(n).trim();
  const showT = $('#tg-terrain').checked, to = +V('--terrain-o') || 1;
  const setX = c => c.setTransform(DPR * s, 0, 0, DPR * s, DPR * ox, DPR * oy);
  // 陆地形状：框外用全球陆地，框内扣掉后改用底图的拼块与周边陆地
  const landShape = (c, p, fillLand, clearSea) => {
    if (LANDS.world) { c.beginPath(); p(LANDS.world); fillLand(); c.beginPath(); for (const b of LANDS.boxes) p(b); clearSea(); }
    c.beginPath(); for (const f of LANDS.nb) p(f); for (const f of LANDS.cn) p(f); fillLand();
  };
  const ctx = cvBase.getContext('2d'), p0 = d3.geoPath(proj, ctx);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, pw, ph); setX(ctx);
  ctx.beginPath(); p0({ type: 'Sphere' }); ctx.fillStyle = V('--sea'); ctx.fill();
  ctx.beginPath(); p0(GRAT); ctx.strokeStyle = V('--ink2'); ctx.globalAlpha = 0.12; ctx.lineWidth = 0.6 / s; ctx.stroke(); ctx.globalAlpha = 1;
  if (LANDS.world) { ctx.save(); ctx.beginPath(); p0(LANDS.world); ctx.fillStyle = V('--land-x'); ctx.fill(); ctx.restore(); }
  // 框内：先用海色盖掉框里的全球陆地，再画底图自己的陆地
  if (LANDS.world) { ctx.save(); ctx.beginPath(); p0({ type: 'Sphere' }); ctx.clip(); ctx.beginPath(); for (const b of LANDS.boxes) p0(b); ctx.fillStyle = V('--sea'); ctx.fill(); ctx.restore(); }
  ctx.beginPath(); for (const f of LANDS.nb) p0(f); ctx.fillStyle = V('--land-x'); ctx.fill(); ctx.strokeStyle = V('--land-x'); ctx.lineWidth = 0.6 / s; ctx.stroke();
  ctx.beginPath(); for (const f of LANDS.cn) p0(f); ctx.fillStyle = V('--land'); ctx.fill();
  // 地形蒙版
  const mk = MK.getContext('2d'), pm = d3.geoPath(proj, mk);
  mk.setTransform(1, 0, 0, 1, 0, 0); mk.clearRect(0, 0, pw, ph); setX(mk); mk.fillStyle = '#000';
  landShape(mk, pm, () => { mk.globalCompositeOperation = 'source-over'; mk.fill(); }, () => { mk.globalCompositeOperation = 'destination-out'; mk.fill(); });
  mk.globalCompositeOperation = 'source-over';
  const cx = DPR * (ox + s * GS.tr[0]), cy = DPR * (oy + s * GS.tr[1]), sc = DPR * s * R0 * GS.k;
  const terr = (i, c, alpha) => { if (!showT || !GLR[i] || !GLR[i](cx, cy, sc)) return; c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = alpha;
    // 先在屏外画布上按蒙版裁好，再贴上来
    if (MKT.width !== pw || MKT.height !== ph) { MKT.width = pw; MKT.height = ph; }
    const t2 = MKT.getContext('2d'); t2.globalCompositeOperation = 'source-over'; t2.clearRect(0, 0, pw, ph); t2.drawImage(GC[i], 0, 0); t2.globalCompositeOperation = 'destination-in'; t2.drawImage(MK, 0, 0);
    c.drawImage(MKT, 0, 0); c.restore(); };
  terr(0, ctx, to);
  // 海岸线
  ctx.beginPath(); if (LANDS.worldCoast) { ctx.save(); ctx.beginPath(); p0({ type: 'Sphere' }); ctx.clip();
    // 框外的全球海岸线：用框外区域裁切
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 2e5); for (const b of LANDS.boxes) p0(b); ctx.clip('evenodd');
    ctx.beginPath(); p0(LANDS.worldCoast); ctx.strokeStyle = V('--ink2'); ctx.globalAlpha = 0.5; ctx.lineWidth = 0.8 / s; ctx.stroke(); ctx.restore(); }
  if (LANDS.coast) { ctx.beginPath(); p0(LANDS.coast); ctx.strokeStyle = V('--ink2'); ctx.globalAlpha = 0.5; ctx.lineWidth = 0.8 / s; ctx.stroke(); ctx.globalAlpha = 1; }
  ctx.beginPath(); p0({ type: 'Sphere' }); ctx.strokeStyle = V('--line'); ctx.lineWidth = 1 / s; ctx.stroke();
  const rc = cvRel.getContext('2d'); rc.setTransform(1, 0, 0, 1, 0, 0); rc.clearRect(0, 0, pw, ph);
  terr(1, rc, 1);
}
const MKT = GLOBE ? document.createElement('canvas') : null;
function focusPoint(p, ll) {
  if (GLOBE) {
    // 落点在背面或离可见范围边缘太近时转过去
    const q = proj(ll), [ax0, ax1, ay0, ay1] = visibleArea(), m = 40;
    if (vis(ll) && q[0] > ax0 + m && q[0] < ax1 - m && q[1] > ay0 + m && q[1] < ay1 - m) return;
    const c = gCenter(), iv = proj.invert([(ax0 + ax1) / 2, (ay0 + ay1) / 2]), sp = iv && isFinite(iv[0]) && isFinite(iv[1]) ? iv : c;
    // 让落点转到可见范围的中央：旋转量取落点与当前可见中心之差
    globeTo({ rot: [GS.rot[0] - (ll[0] - sp[0]), Math.max(-85, Math.min(85, GS.rot[1] - (ll[1] - sp[1]))), 0] }, 600);
    return;
  }
  const t = d3.zoomTransform(svg.node());
  const [x, y] = t.apply(p);
  // 全景缩放下只在落点出了屏幕时才平移；放大后离边缘不足 80 像素也平移
  const m = K < HOME.k * 1.15 ? 10 : 80;
  if (x > m && x < W - m && y > m && y < H - m) return;
  svg.transition().duration(500).call(zoom.translateTo, p[0], p[1]);
}

// ---------- tooltip ----------
const tip = $('#tip');
function showTip(ev, html) {
  tip.innerHTML = html; tip.hidden = false;
  let x = ev.clientX + 14, y = ev.clientY + 12;
  if (x + tip.offsetWidth > innerWidth - 6) x = ev.clientX - tip.offsetWidth - 12;
  if (y + tip.offsetHeight > innerHeight - 6) y = ev.clientY - tip.offsetHeight - 10;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
function hideTip() { tip.hidden = true; }
// 地块此刻的归属从何而来：哪一年哪个事件起、依据什么、是否存疑
function provHtml(j) {
  const c = PROVS[state.step][j]; if (c < 0) return '';
  const si = c >> 8, s = SNAPSHOTS[si], n = snapNote(si, c & 255), k = SNAP_STEP[si], e = k ? STEPS[k].ev : null;
  const when = si ? `自${fmtYear(s[0])}年${Math.floor(s[1])}月${e != null ? ` · ${esc(EVENTS[e].t)}` : ''}` : '卷首形势';
  return `<div class="s">${when}</div>${n && n.ref ? `<div class="s">依据：${esc(n.ref)}</div>` : ''}${n && n.q ? `<div class="tq">存疑：${esc(n.q)}</div>` : ''}`;
}
cells.on('mousemove', (ev, d) => {
  const j = d.properties.j, s = SEEDS[j], f = curSt()[j];
  // 拼块名是外文（欧洲底图的 NUTS 地区名）时与国名之间加间隔号
  const today = `今${d.properties.p}${!d.properties.n || d.properties.p === d.properties.n ? '' : (/[A-Za-z]/.test(d.properties.n) ? ' · ' : '') + d.properties.n}`;
  showTip(ev, `<b>${esc(s.n)}</b> <span class="s">· ${esc(s.z)}</span><div>属 <span style="color:${fColor(f)}">●</span> ${fName(f, curT())}</div>${provHtml(j)}<div class="s">${today}</div>`);
}).on('mouseleave', hideTip);
microG.on('mousemove', (ev, j) => {
  const s = SEEDS[j], f = curSt()[j];
  showTip(ev, `<b>${esc(s.n)}</b> <span class="s">· ${esc(s.z)}</span><div>属 <span style="color:${fColor(f)}">●</span> ${fName(f, curT())}</div>${provHtml(j)}<div class="s">底图上的面积过小，以圆点表示</div>`);
}).on('mouseleave', hideTip);
outerCells.on('mousemove', (ev, d) => {
  const f = outerOf(d.properties.n, curT()); if (!f) return hideTip();
  showTip(ev, `<b>${fName(f, curT())}</b><div class="s">底图范围以外，只按所属上色</div>`);
}).on('mouseleave', hideTip);

// ---------- state ----------
const state = { mode: 'map', step: 0, year: B.startYear || YEARS[0], view: { t: 'year' }, stack: [], person: null, sel: null, tab: 'year' };
const curSt = () => STATES[state.step];
const curT = () => STEPS[state.step].t;

// ---------- render: territory ----------
function renderTerritory() {
  const y = state.year, st = curSt(), T = curT();
  cells.transition().duration(450).attr('fill', d => fillOf(st[d.properties.j]));
  microG.select('circle').attr('fill', j => fillOf(st[j]));
  microG.select('.sc').attr('transform', `scale(${kS()})`);
  const Q = QSET[state.step];
  qCells.style('display', d => (Q.has(d.properties.j) && HAS_LAND.has(d.properties.j) ? null : 'none'));
  microG.select('circle').attr('stroke-dasharray', j => (Q.has(j) ? '1.6 1.2' : null)).attr('stroke-width', j => (Q.has(j) ? 1.1 : 0.7));
  outerCells.transition().duration(450).attr('fill', d => { const f = outerOf(d.properties.n, T); return f ? fillOf(f) : 'transparent'; });
  if (OUTER_BORDER) OUTER_BORDER(st, T);
  lineG.style('display', d => (lineOn(d, T) ? null : 'none'));
  const fa = (a, b) => a !== b && st[a.properties.j] !== st[b.properties.j];
  const nest = (a, b) => nested(st[a.properties.j], st[b.properties.j], T);
  setD(facBorder, meshG((a, b) => fa(a, b) && !nest(a, b) && !sameRealm(st[a.properties.j], st[b.properties.j], T)));
  setD(facBorderIn, meshG((a, b) => fa(a, b) && !nest(a, b) && sameRealm(st[a.properties.j], st[b.properties.j], T)));

  facLabels();
  // legend
  LEGEND();
}
// faction labels at the medoid of each faction's commanderies
// 球面：只用朝向读者一面的种子点，整个势力都在背面时不标
function facLabels() {
  const y = state.year, st = curSt(), T = curT();
  const tz = GLOBE ? d3.zoomIdentity : d3.zoomTransform(svg.node()), zk = GLOBE ? 1 : K;
  const evPts = EVENTS.filter(e => e.y === y && EV_STEP[e.i] <= state.step && onLine(e) && vis(e.ll)).map(e => tz.apply(proj(e.ll)));
  const groups = d3.group(st.map((f, i) => [f, i]).filter(([f, i]) => HAS_LAND.has(i) && !(typeof FACTIONS[f].hideLabel === 'function' ? FACTIONS[f].hideLabel(T) : FACTIONS[f].hideLabel)), d => d[0]);
  const labels = [];
  for (const [f, arr] of groups) {
    const idx = arr.map(d => d[1]).filter(i => vis([SEEDS[i].lon, SEEDS[i].lat]));
    if (!idx.length) continue;
    // 取最居中的郡，并避开当年事件标记
    const score = i => idx.reduce((s, j) => s + Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]), 0);
    const ranked = idx.map(i => [i, score(i)]).sort((a, b) => a[1] - b[1]).map(d => d[0]);
    // 按当前缩放在屏幕上估出字的外框，外框（外扩 12 像素）里不能有当年事件的标记
    const n = arr.length, fs = Math.max(15, Math.min(40, 12 + Math.sqrt(n) * 3.6)), name = mapName(f, T), px = fs * kF() * zk, hw = String(name).length * px / 2 + 12;
    const clear = i => { const [x, yy] = tz.apply([pts[i][0], pts[i][1] + 6]); return evPts.every(p => p[0] < x - hw || p[0] > x + hw || p[1] < yy - px - 12 || p[1] > yy + px * 0.3 + 12); };
    const best = ranked.find(clear) ?? ranked[0];
    labels.push({ f, p: [pts[best][0], pts[best][1] + 6], fs, name });
  }
  gFac.selectAll('text').data(labels, d => d.f).join(
    en => en.append('text').attr('class', 'fac-lbl').style('opacity', 0).call(s => s.transition().duration(400).style('opacity', null)),
    up => up, ex => ex.remove())
    .attr('transform', d => `translate(${d.p}) scale(${kF()})`)
    .attr('font-size', d => d.fs).text(d => d.name);
}
function LEGEND() {
  const st = curSt(), T = curT(), Q = QSET[state.step];
  // legend
  // 与 renderYear 一致：只计分得地块的种子点，没有地块的势力不进图例
  const counts = d3.rollups(st.filter((f, i) => f !== 'x' && SHOWN(i)), v => v.length, f => f).sort((a, b) => b[1] - a[1]);
  // 只占着周边陆地（BOOK.outer）的势力也列进图例
  for (const n of Object.keys(OUTER)) { const f = outerOf(n, T); if (f && !counts.some(c => c[0] === f)) counts.push([f, 0]); }
  $('#legend').innerHTML = groupByRealm(counts, T).map(([rn, , fs], gi) => (rn ? `${gi ? '<b class="br"></b>' : ''}<span class="rg">${rn}</span>` : '') + fs.map(([f]) => `<span><i style="background:${fColor(f)}"></i>${fName(f, T)}</span>`).join('')).join('') +
    [...new Set(LINES.filter(l => lineOn(l, T)).map(l => l.k))].map(k => `<span class="lk"><i class="lsw ln-${k}"></i>${LK[k]}</span>`).join('') +
    (Q.size ? `<span class="qn"><i class="hatch"></i>${B.hatchNote || '斜线：归属存疑或只是名义'}</span>` : '') +
    (B.regions?.legendNote ? `<span class="note">· ${B.regions.legendNote}</span>` : '');
  cityText.text(d => cityName(d, T));
  cityG.style('display', d => (cityName(d, T) ? null : 'none')).classed('cap', d => cityCap(d, T));
  cityDot.attr('r', d => (cityCap(d, T) ? 3.2 : 2.6));
  placeLabels();
}
// 城邑分级：都城为 0 级，本卷有事件落在附近（0.35°内）的为 1 级，其余为 2 级。
// 2 级只在放大到 CITY_K2 以后显示；显示的城名按级别与都城优先、在屏幕上互相避让，挤不下的只留圆点
const CITY_K2 = 2.4;
// 事件点在城邑 0.35° 以内算作该城有事件；经度差乘 cos(纬度)，高纬度不至于把东西方向的半径缩小
const CITY_EV = CITIES.map(c => EVENTS.some(e => e.ll && Math.hypot((e.ll[0] - c.ll[0]) * Math.cos(c.ll[1] * Math.PI / 180), e.ll[1] - c.ll[1]) < 0.35));
let syncGlobe = () => {};
// 地名的字号与描边：都按屏幕像素给定，换算成地图坐标（平面图除以缩放倍数 K；球面不缩放）
function labelSizes() {
  const z = GLOBE ? 1 : 1 / K, zf = GLOBE ? Math.min(1.8, Math.sqrt(K)) : Math.min(Math.sqrt(K), FCAP());
  zhouLbl.style('font-size', `${15 * zf * z}px`).style('stroke-width', `${3 * z}px`);
  provLbl.style('font-size', `${13 * z}px`).style('stroke-width', `${3 * z}px`);
  countryLbl.style('font-size', `${12 * z}px`).style('stroke-width', `${3 * z}px`);
  junLbl.style('font-size', `${14 * z}px`).style('stroke-width', `${3 * z}px`).attr('dy', 13 * z);
}
// 事件以外的地名统一避让（placeLabels 先放好势力名与当年事件，把占位 boxes 传进来）。先后：
// 都城 > 有事件的城邑 > 古代地区名 > 其他城邑 > 地块名 > 今地名，碰到前面已放下的就隐去（城邑留圆点），悬停仍可查看。
// 地块名与附近（1.5° 内）显示着的同名城邑、或同名势力名重复时不写。各类是否显示由图层菜单（LY）决定
function declutterRest(boxes, t, facNames) {
  const T = curT(), hit = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const rank = (d, i) => (cityCap(d, T) ? 0 : CITY_EV[i] ? 1 : 2);
  const cities = [], shown = new Map();
  cityG.each(function (d, i) {
    const r = rank(d, i), nm = cityName(d, T), on = !!nm && [LY.cap, LY.cityev, LY.cityo][r] && (r < 2 || K >= CITY_K2);
    this.style.display = on ? null : 'none';
    if (!on || !vis(d.ll)) return;
    cities.push({ el: this, r, nm, p: t.apply(proj(d.ll)) });
    if (!shown.has(nm)) shown.set(nm, []); shown.get(nm).push(d.ll);
  });
  cities.sort((a, b) => a.r - b.r || a.nm.length - b.nm.length);
  const placeCity = it => {
    const [x, y] = it.p, w = it.nm.length * 11 + 6, b = [x + 3, y - 16, x + 3 + w, y], ok = !hit(b);
    if (ok) boxes.push(b);
    it.el.lastChild.lastChild.style.display = ok ? null : 'none';
  };
  cities.filter(c => c.r < 2).forEach(placeCity);
  const zpx = 15 * (GLOBE ? Math.min(1.8, Math.sqrt(K)) : Math.min(Math.sqrt(K), FCAP()));
  zhouLbl.each(function (d) {
    if (!LY.zhou) { this.style.display = null; return; }
    const ll = [d[1], d[2]], [x, y] = t.apply(proj(ll)), w = d[0].length * zpx * 1.35, b = [x - w / 2, y - zpx * 0.85, x + w / 2, y + zpx * 0.2];
    const ok = vis(ll) && !facNames.has(d[0]) && !hit(b);
    if (ok) boxes.push(b);
    this.style.display = ok ? null : 'none';
  });
  cities.filter(c => c.r === 2).forEach(placeCity);
  const junOn = LY.jun && K >= 2.4;
  junLbl.each(function (d) {
    if (!junOn) { this.style.display = null; return; }
    const ll = [d.lon, d.lat], [x, y] = t.apply(proj(ll)), w = d.n.length * 14, b = [x - w / 2, y + 1, x + w / 2, y + 16];
    const dup = facNames.has(d.n) || (shown.get(d.n) || []).some(c => { const dx = Math.abs(c[0] - ll[0]) % 360; return Math.hypot(Math.min(dx, 360 - dx) * Math.cos(ll[1] * Math.PI / 180), c[1] - ll[1]) < 1.5; });
    const ok = vis(ll) && !dup && !hit(b);
    if (ok) boxes.push(b);
    this.style.display = ok ? null : 'none';
  });
  const modOne = (sel, px, on) => sel.each(function (d) {
    if (!LY.modname || !on(this)) { this.style.display = null; return; }
    const ll = d.cen || [d[1], d[2]], [x, y] = t.apply(proj(ll)), w = this.textContent.length * px * 1.15, b = [x - w / 2, y - px * 0.85, x + w / 2, y + px * 0.2];
    const ok = vis(ll) && !hit(b);
    if (ok) boxes.push(b);
    this.style.display = ok ? null : 'none';
  });
  modOne(provLbl, 13, el => K >= 1.8 || el.classList.contains('always'));
  modOne(countryLbl, 12, () => true);
}

// ---------- render: events ----------
function visibleEvents() {
  const y = state.year;
  // 人物行迹模式只显示此人在世时的事件；当前选中的事件（如点开的“身后”事件）也一并显示
  if (state.person) { const L = PEOPLE.get(state.person).live; return (state.sel != null && !L.includes(state.sel) ? L.concat(state.sel) : L).map(i => EVENTS[i]); }
  return EVENTS.filter(e => EV_STEP[e.i] <= state.step && onLine(e));
}
function renderEvents() {
  const y = state.year, focusP = state.person ? new Set(PEOPLE.get(state.person).live) : null;
  const evs = visibleEvents();
  const sel = gEv.selectAll('g.ev').data(evs, d => d.i).join(en => {
    const g = en.append('g').attr('transform', d => tp(d.ll));
    const s = g.append('g').attr('class', 'sc').attr('transform', `scale(${kS()})`);
    s.append('circle').attr('class', 'hit').attr('r', 11);
    s.append('circle').attr('class', 'ring').attr('r', 9);
    s.append('path').attr('class', 'mk');
    s.append('text');
    g.on('click', (ev, d) => { ev.stopPropagation(); openEvent(d.i, true); })
      .on('mousemove', (ev, d) => showTip(ev, `<b>${esc(d.t)}</b><div class="s">${fmtYear(d.y)} 年 · ${esc(pm(d.p, d.m))}</div>`))
      .on('mouseleave', hideTip);
    return g;
  });
  sel.attr('class', d => {
    const cur = focusP ? true : d.y === y;
    return `ev ${d.k}${cur ? ' cur' : ' past'}${state.sel === d.i ? ' sel' : ''}`;
  });
  sel.select('path.mk').attr('d', d => {
    const cur = focusP || d.y === y; const r = cur ? 6.5 : 3.2;
    return d.k === 'war' ? `M0,${-r * 1.15}L${r * 1.15},0L0,${r * 1.15}L${-r * 1.15},0Z` : d.k === 'dip' ? d3.symbol(d3.symbolSquare, 3.2 * r * r)() : d.k === 'cul' ? d3.symbol(d3.symbolTriangle, 3.6 * r * r)() : d.k === 'eco' ? d3.symbol(d3.symbolCross, 3.4 * r * r)() : d3.symbol(d3.symbolCircle, Math.PI * r * r)();
  });
  sel.sort((a, b) => (a.y === y) - (b.y === y) || (state.sel === a.i) - (state.sel === b.i));
  renderPersonPath();
  placeLabels();
}
function placeLabels() {
  const y = state.year, t = GLOBE ? d3.zoomIdentity : d3.zoomTransform(svg.node());
  const focus = !!state.person;
  const boxes = [], facNames = new Set();
  // 势力名最先占位（字的外框按字号估算：汉字约一字一个字号宽）
  if (LY.fac) gFac.selectAll('text').each(d => {
    const px = d.fs * kF() * (GLOBE ? 1 : K), [x, yy] = t.apply(d.p), w = d.name.length * px;
    boxes.push([x - w / 2, yy - px * 0.85, x + w / 2, yy + px * 0.15]); facNames.add(d.name);
  });
  const cur = gEv.selectAll('g.ev').filter(d => (focus || d.y === y || state.sel === d.i) && vis(d.ll)).data();
  // 事件标签图层关掉时（人物行迹模式除外）只给选中的事件写标签，其余只留标记
  const items = cur.filter(d => focus || LY.evlbl || state.sel === d.i)
    .sort((a, b) => (b.i === state.sel) - (a.i === state.sel) || a.ll[0] - b.ll[0]);
  // markers themselves are obstacles
  cur.forEach(d => { const [x, yy] = t.apply(proj(d.ll)); boxes.push([x - 7, yy - 7, x + 7, yy + 7]); });
  const pos = new Map();
  for (const d of items) {
    const [x, yy] = t.apply(proj(d.ll));
    const label = focus ? `${fmtYear(d.y)} ${d.t}` : d.t;
    const w = label.length * 12.5 * (focus ? 0.82 : 1) + 4, h = 15;
    const cands = [[10, 4, 'start', x + 9, yy - 9], [-10, 4, 'end', x - 9 - w, yy - 9], [0, -11, 'middle', x - w / 2, yy - 25], [0, 21, 'middle', x - w / 2, yy + 8],
      [10, -10, 'start', x + 8, yy - 23], [10, 18, 'start', x + 8, yy + 5], [-10, -10, 'end', x - 8 - w, yy - 23], [-10, 18, 'end', x - 8 - w, yy + 5]];
    let pick = null;
    for (const c of cands) {
      const b = [c[3], c[4], c[3] + w, c[4] + h];
      if (!boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) { pick = c; boxes.push(b); break; }
    }
    pos.set(d.i, pick ? { c: pick, label } : (d.i === state.sel ? { c: cands[0], label } : null));
  }
  gEv.selectAll('g.ev').each(function (d) {
    const txt = d3.select(this).select('text');
    const p = pos.get(d.i);
    if (!p) { txt.text(''); return; }
    txt.attr('x', p.c[0]).attr('y', p.c[1]).attr('text-anchor', p.c[2]).text(null);
    if (focus) { txt.append('tspan').attr('class', 'yr').text(fmtYear(d.y) + ' '); txt.append('tspan').text(d.t); }
    else txt.text(d.t);
  });
  // 行迹补点的标签排在事件标签之后，放不下的不显示（悬停仍可看）
  gPath.selectAll('g.pstop').each(function (d) {
    const txt = d3.select(this).select('text'); txt.text(null);
    if (!focus || !vis(d.ll)) return;
    const [x, yy] = t.apply(proj(d.ll)), s0 = d.items[0];
    const label = `${fmtYear(s0.y)} ${s0.note}${d.items.length > 1 ? ' 等' : ''}`, w = label.length * 11 * 0.82 + 4, h = 13;
    const cands = [[8, 4, 'start', x + 7, yy - 8], [-8, 4, 'end', x - 7 - w, yy - 8], [0, 16, 'middle', x - w / 2, yy + 5], [0, -8, 'middle', x - w / 2, yy - 20]];
    const c = cands.find(c => { const b = [c[3], c[4], c[3] + w, c[4] + h]; if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return false; boxes.push(b); return true; });
    if (!c) return;
    txt.attr('x', c[0]).attr('y', c[1]).attr('text-anchor', c[2]);
    txt.append('tspan').attr('class', 'yr').text(fmtYear(s0.y) + ' '); txt.append('tspan').text(s0.note + (d.items.length > 1 ? ' 等' : ''));
  });
  declutterRest(boxes, t, facNames);
}
function renderPersonPath() {
  gPath.selectAll('*').remove();
  if (!state.person) return;
  // 身后出现的事件不计入行迹；行迹补点按时间插在事件之间（同月的排在事件之前）
  const P = PEOPLE.get(state.person);
  const evs = P.live.map(i => EVENTS[i]).sort((a, b) => EV_STEP[a.i] - EV_STEP[b.i]).filter(e => vis(e.ll));
  const stops = P.stops.filter(s => vis(s.ll)), seq = [];
  { let k = 0; evs.forEach(e => { while (k < stops.length && stops[k].t <= tOf(e.y, e.mo)) seq.push(stops[k++]); seq.push(e); }); while (k < stops.length) seq.push(stops[k++]); }
  const ps = []; seq.forEach(e => { const p = proj(e.ll); const l = ps[ps.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 1) ps.push(p); });
  if (ps.length > 1) gPath.append('path').attr('class', 'ppath').attr('d', d3.line().curve(d3.curveCatmullRom.alpha(.5))(ps));
  // 补点：同一地点的几条合成一个空心点，与事件同地的也照画（标签由 placeLabels 排）
  const sg = new Map();
  stops.forEach(s => { const key = s.ll.join(); if (!sg.has(key)) sg.set(key, { ll: s.ll, p: s.p, m: s.m, items: [] }); sg.get(key).items.push(s); });
  const st = gPath.selectAll('g.pstop').data([...sg.values()]).join('g').attr('class', 'pstop').attr('transform', d => tp(d.ll))
    .on('mousemove', (ev, d) => showTip(ev, `<b>${esc(d.p)}</b><div class="s">${esc(d.m)} · 行迹补点（无单独事件）</div>${d.items.map(s => `<div>${fmtYear(s.y)} 年：${esc(s.note)}</div>`).join('')}`))
    .on('mouseleave', hideTip)
    .append('g').attr('class', 'sc').attr('transform', `scale(${kS()})`);
  st.append('circle').attr('r', 4.5);
  st.append('text');
  const nums = new Map();
  evs.forEach((e, k) => { const key = e.ll.join(); if (!nums.has(key)) nums.set(key, { p: proj(e.ll), n: [] }); nums.get(key).n.push(k + 1); });
  const g = gPath.selectAll('g.pnum').data([...nums.values()]).join('g').attr('class', 'pnum').attr('transform', d => `translate(${d.p[0]},${d.p[1]})`)
    .append('g').attr('class', 'sc').attr('transform', `scale(${kS()})`);
  g.append('circle').attr('r', 7.5).attr('cy', -15);
  g.append('text').attr('y', -11.5).text(d => d.n.length > 1 ? d.n[0] + '+' : d.n[0]);
}

// ---------- timeline ----------
const range = $('#year');
const NS = STEPS.length - 1;
range.min = 0; range.max = NS;
const at = k => `${k / NS * 100}%`;
const nextYearStep = b => { const i = YEARS.indexOf(b); return i >= 0 && i < YEARS.length - 1 ? YEAR_STEP[YEARS[i + 1]] : NS; };
$('#phases').innerHTML = PHASES.map(([a, b, n]) => `<div data-a="${a}" style="left:${at(YEAR_STEP[a])};width:${(nextYearStep(b) - YEAR_STEP[a]) / NS * 100}%">${n}</div>`).join('');
// 年份刻度：按时间跨度自动取整
{
  const span = Y1 - Y0, stepY = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(v => span / v <= 11) || 1000;
  let ticks = [Y0]; for (let y = Math.ceil((Y0 + 1) / stepY) * stepY; y < Y1; y += stepY) if (y !== 0 && y - Y0 > stepY * .65 && Y1 - y > stepY * .65) ticks.push(y);
  ticks.push(Y1);
  if (B.axisTicks) ticks = B.axisTicks.filter(y => YEAR_STEP[y] != null);
  $('#axis').innerHTML = ticks.map(y => `<span style="left:${at(YEAR_STEP[y])}">${fmtYear(y)}</span>`).join('');
  // 刻度按事件步数排布，事件稀疏的年份会挤在一起：窄屏上隐去与左边相撞的标签（首尾总保留），宽度变化时重算
  const thin = () => { const sp = [...$('#axis').children]; sp.forEach(x => x.style.visibility = '');
    let prev = null; sp.forEach((x, i) => { const r = x.getBoundingClientRect(); if (!r.width) return;
      if (prev && r.left < prev.right + 6) { if (i === sp.length - 1) prev.el.style.visibility = 'hidden'; else { x.style.visibility = 'hidden'; return; } }
      prev = { right: r.right, el: x }; }); };
  thin(); if (window.ResizeObserver) new ResizeObserver(thin).observe($('#axis'));
}
$('#ticks').innerHTML = EVENTS.map(e => `<button data-ev="${e.i}" class="${e.k === 'pol' ? '' : e.k}" style="left:${at(EV_STEP[e.i])};width:7px;height:7px;top:3.5px" title="${fmtYear(e.y)}：${esc(e.t)}" aria-label="${fmtYear(e.y)} ${esc(e.t)}"></button>`).join('');
$('#ticks').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { stop(); setStep(EV_STEP[+b.dataset.ev], state.view.t !== 'event'); } });
range.addEventListener('input', () => { setStep(+range.value); });
$('#prevEv').onclick = () => { stop(); const e = [...EV_SORTED].reverse().find(e => EV_STEP[e.i] < state.step); if (e) setStep(EV_STEP[e.i], state.view.t !== 'event'); };
$('#nextEv').onclick = () => { stop(); const e = EV_SORTED.find(e => EV_STEP[e.i] > state.step); if (e) setStep(EV_STEP[e.i], state.view.t !== 'event'); };
let timer = null;
function stop() { clearInterval(timer); timer = null; $('#play').textContent = '▶ 播放'; }
$('#play').onclick = () => {
  if (timer) return stop();
  // 播放时逐个事件推进，跳过没有大事的年份
  // 在事件详情页按播放：留在详情页，逐个事件换成该事件的详情（与上一事件、下一事件一致）
  const nextEv = () => EV_SORTED.find(e => EV_STEP[e.i] > state.step);
  const keep = () => state.view.t === 'event';
  // 已到最后一个事件：从头播放（详情页里直接换成第一个事件的详情）
  let shown = false;
  if (!nextEv()) { if (keep() && EV_SORTED.length) { setStep(EV_STEP[EV_SORTED[0].i], false); shown = true; } else setStep(0, true); }
  $('#play').textContent = '❚❚ 暂停';
  const tick = () => { const e = nextEv(); if (!e) return stop(); setStep(EV_STEP[e.i], !keep()); };
  if (!shown) tick(); timer = setInterval(tick, 1600);
};

// 合集：上一卷 / 下一卷。链接带 ?at=start|end，接着上一卷的结尾或从下一卷的开头读起
const bookHref = (b, at) => `../${b.id}/index.html${at ? '?at=' + at : ''}`;
// 相邻两卷的时间重叠：前卷末事件晚于后卷首事件（同月首尾相接、同一事件衔接的不算）。返回说明文字，没有重叠时为空
function overlapNote(a, b) {
  if (!a || !b || !a.last || !b.first) return '';
  const [y0, m0] = b.first, [y1, m1] = a.last;
  if (y1 + (m1 - 1) / 12 <= y0 + (m0 - 1) / 12) return '';
  // 后卷整个早于前卷的开头（南洋卷十三之后的大洋洲附卷一 1768–1850）：两段并不相交，不算重叠
  if (b.last && a.first && b.last[0] + (b.last[1] - 1) / 12 <= a.first[0] + (a.first[1] - 1) / 12) return '';
  return `在 ${ovSpan(b, a)} 重叠，两卷各从不同的线索叙述`;
}
function ovSpan(b, a) {
  // 重叠段取两卷都覆盖的部分：较晚的开头到较早的结尾（如后卷开头早于前卷开头时不从后卷开头算起）
  const y0 = Math.max(b.first[0], a.first ? a.first[0] : -Infinity), y1 = Math.min(a.last[0], b.last ? b.last[0] : Infinity);
  return y0 === y1 ? `${fmtYear(y0)} 年` : `${fmtYear(y0)}–${fmtYear(y1)} 年`;
}
if (SER) {
  const prev = SER.books[serIdx - 1], next = SER.books[serIdx + 1];
  const nav = $('#series'); nav.hidden = false;
  nav.innerHTML = `<span class="pos">卷${serIdx ? cnNum(serIdx + 1) : '一'} / ${SER.books.length === 1 ? '一' : cnNum(SER.books.length)}</span>`
    + `<a class="btn" href="../index.html" title="全部卷目">目录</a>`
    + (prev ? `<a class="btn" href="${bookHref(prev, 'end')}" title="上一卷：${esc(prev.brand)}（${esc(prev.years)}），从结尾读起">‹ ${esc(prev.brand)}</a>` : '')
    + (SER.globe ? `<a class="btn" id="toGlobe" href="${esc(SER.globe)}" target="_blank" rel="noopener" title="在地球上看本卷此年的疆域与各地区同年的形势">地球</a>` : '');
  // 地球页链接：带上当前年份与本卷地域中心（点开时才算，年份随读到的位置）
  // 中心优先取 BOOK.view 的中心，放大倍数按视野的角半径估算（全球卷约 1，局部卷放大）；href 随 setStep 同步，右键、中键打开也带当前年份
  if (SER.globe) {
    const V = B.view ? { type: 'MultiPoint', coordinates: B.view } : UF, c0 = d3.geoCentroid(V), c = c0.map(v => Math.round(v * 10) / 10);
    const pts = B.view || [], r = pts.length ? Math.max(...pts.map(p => d3.geoDistance(c0, p))) * 180 / Math.PI : 30;
    const gk = Math.round(Math.max(1, Math.min(4, 60 / Math.max(r, 10))) * 10) / 10;
    syncGlobe = () => { const a = $('#toGlobe'); if (a) a.href = SER.globe.split('#')[0] + `#y=${state.year}&ll=${c[0]},${c[1]}&k=${gk}`; };
    syncGlobe();
  }
  const ov = overlapNote(prev, SER.books[serIdx]);
  if (ov) nav.insertAdjacentHTML('beforeend', `<span class="ovl" title="与上一卷《${esc(prev.brand)}》${esc(ov)}">与上卷重叠 ${ovSpan(SER.books[serIdx], prev)}</span>`);
  if (next) {
    const a = $('#nextBook'); a.hidden = false; a.href = bookHref(next, 'start');
    a.textContent = `下一卷：${next.brand} ›`; const nov = overlapNote(SER.books[serIdx], next);
    a.title = [next.years, nov && `与本卷${nov}`, next.gap && `注意：${next.gap}`].filter(Boolean).join(' · ');
  }
}
function markBookEnd() { if (SER) $('#nextBook').classList.toggle('end', !EV_SORTED.some(e => EV_STEP[e.i] > state.step)); }

function setYear(y, toYearView) { setStep(YEAR_STEP[YEARS.reduce((b, v) => (Math.abs(v - y) < Math.abs(b - y) ? v : b), YEARS[0])], toYearView); }
function setStep(k, toYearView) {
  k = Math.max(0, Math.min(NS, k));
  const changed = k !== state.step;
  state.step = k; state.year = STEPS[k].y; range.value = k;
  syncGlobe();
  // 人物页拖动滑块：只选中与此人有关的事件，免得无关事件画进人物轨迹
  if (state.view.t === 'person' && state.person) { const L = PEOPLE.get(state.person).live; state.sel = STEPS[k].ev != null && L.includes(STEPS[k].ev) ? STEPS[k].ev : null; }
  else if (STEPS[k].ev != null || state.view.t === 'year' || state.view.t === 'events') state.sel = STEPS[k].ev;
  if (toYearView && (state.view.t === 'event' || state.view.t === 'person')) { state.person = null; state.sel = null; state.stack = []; state.view = { t: state.tab === 'people' ? 'people' : state.tab === 'events' ? 'events' : 'year' }; }
  // 事件详情页中翻到、拖到另一个事件：就地换成该事件的详情（不压入返回栈）
  // 拖到没有事件的年初一步：回到当年的年份视图（不压入返回栈）
  const swap = state.view.t === 'event' && STEPS[k].ev !== state.view.i;
  // 打开另一条线上的事件：切到那条线
  if (swap && STEPS[k].ev != null && !onLine(EVENTS[STEPS[k].ev])) setLine(lineOf(EVENTS[STEPS[k].ev]), true);
  if (swap) { if (STEPS[k].ev != null) state.view = { t: 'event', i: STEPS[k].ev }; else { state.view = { t: state.tab === 'people' ? 'people' : state.tab === 'events' ? 'events' : 'year' }; state.stack = []; state.sel = null; state.person = null; } }
  // 沿人物行迹浏览时翻到、拖到与此人无关的事件：退出行迹模式
  if (state.view.t === 'event' && state.person && !PEOPLE.get(state.person).ev.includes(state.view.i)) state.person = null;
  renderStamp();
  if (changed || toYearView) { renderTerritory(); }
  renderEvents();
  markTimeline();
  storyCursor();
  markBookEnd();
  if (state.view.t === 'year' || state.view.t === 'events' || swap) renderPanel();
  syncURL();
}
// 阅读位置写进地址栏，可以直接复制当前这一步：事件写 ?ev=，人物页写 ?p=（沿行迹浏览时两个都写），年初一步写 ?y=。
// 防抖，免得播放、拖动时频繁改写（Safari 限制 replaceState 的次数）；沙箱里改不了地址栏时静默跳过
let urlTimer = 0;
function syncURL() {
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => {
    try {
      const q = new URLSearchParams(location.search); ['at', 'ev', 'p', 'y'].forEach(k => q.delete(k));
      const ev = state.view.t === 'event' ? state.view.i : state.view.t === 'person' ? null : STEPS[state.step].ev;
      if (ev != null) q.set('ev', EVENTS[ev].t); else if (state.view.t !== 'person') q.set('y', state.year);
      if (state.person) q.set('p', state.person);
      history.replaceState(history.state, '', location.pathname + '?' + q.toString() + location.hash);
    } catch (e) {}
  }, 250);
}
function markTimeline() {
  const y = state.year, ev = STEPS[state.step].ev;
  document.querySelectorAll('#ticks button').forEach(b => b.classList.toggle('on', +b.dataset.ev === ev));
  document.querySelectorAll('#phases div').forEach(d => d.classList.toggle('on', +d.dataset.a === phaseOf(y)[0]));
}
function renderStamp() {
  const y = state.year;
  const ev = STEPS[state.step].ev != null && onLine(EVENTS[STEPS[state.step].ev]) ? STEPS[state.step].ev : null;
  const ph = phaseOf(y)[2];
  $('#stamp').innerHTML = `<div class="big">${fmtYear(y)}<small>年</small></div><div class="era">${yearLine(y, ' · ', STEPS[state.step].t)}</div>${ev != null ? `<div class="now">▸ ${EVENTS[ev].t}</div>` : ''}${ph ? `<div class="phase">${ph}</div>` : ''}`;
}

// ---------- panel ----------
const pbody = $('#pbody');
const fdot = f => `<i style="background:${fColor(f)}"></i>`;
// post：身后出现在事件中（追尊、图像、平反等），此人当时已故
const chip = (n, post) => { const p = PEOPLE.get(n); return `<button class="chip${post ? ' post' : ''}" data-person="${esc(n)}"${post ? ' title="此时已故，身后出现在这一事件中"' : ''}>${fdot(p.f)}${esc(n)}${p.zi ? `<small>${esc(p.zi)}</small>` : ''}${post ? '<em>身后</em>' : ''}</button>`; };
// 出处：chapters（章回体，回数 + 回目）或 sections（篇目名）
const SRC = B.source || { type: 'sections', heading: '出处' };
function chapterNum(n) {
  const h = Math.floor(n / 100), r = n % 100;
  if (!h) return n === 1 ? '一' : cnNum(n);
  // 一百零一、一百一十、一百一十五、一百二十
  return DIG[h] + '百' + (r ? (r < 10 ? '零' + DIG[r] : r < 20 ? '一' + cnNum(r) : cnNum(r)) : '');
}
function srcShort(refs) {
  if (!refs || !refs.length) return '';
  if (SRC.type === 'chapters') {
    const a = refs.slice().sort((x, y) => x - y), parts = []; let s = a[0], p = a[0];
    for (const n of a.slice(1).concat(null)) { if (n === p + 1) { p = n; continue; } parts.push(s === p ? s : `${s}–${p}`); s = p = n; }
    return `第${parts.join('、')}${SRC.unit || '回'}`;
  }
  return refs.map(r => `《${r}》`).join('');
}
function srcBlock(refs) {
  if (!refs || !refs.length) return '';
  const rows = SRC.type === 'chapters'
    ? refs.map(n => { const t = SRC.titles && SRC.titles[n - 1]; return `<div class="hui"><span class="hn">第${chapterNum(n)}${SRC.unit || '回'}</span><span class="ht">${t ? t.join('<br>') : ''}</span></div>`; })
    : refs.map(r => { const t = SRC.titles && SRC.titles[r]; return `<div class="hui"><span class="hn">《${r}》</span><span class="ht">${t || ''}</span></div>`; });
  return `<h3>${SRC.heading || '出处'} <span>${srcShort(refs)}</span></h3><div class="huis">${rows.join('')}</div>`;
}
// 正文中的原书引文：**…** → 加粗下划线
// 可写作 **左传|…** 注明另一出处：悬停显示“《左传》原文”，下划线换色
// 出处前缀限六字，书名长的用简称写，悬停时写出全名；各书可在 BOOK.srcFull 补充（如诗文的长题目）
const SRC_FULL = { 要录: '建炎以来系年要录', 长编: '续资治通鉴长编', 东征传: '唐大和上东征传', 名画记: '历代名画记' };
// 译文引文写作 **译文||原文**（原书不是中文时，正文写我们的译文，悬停显示原文，tools/quotes.js 核对原文一侧）
const rich = t => esc(t).replace(/\*\*([^*|]+?)\|\|([^*]+?)\*\*/g, (_, q, o) => `<b class="yw" title="${B.quoteLabel || '原文'}：${o}">${q}</b>`)
  .replace(/\*\*(?:([^|*]{1,6})\|)?(.+?)\*\*/g, (_, src, q) => src
  ? `<b class="yw yw2" title="《${(B.srcFull || {})[src] || SRC_FULL[src] || src}》原文">${q}</b>` : `<b class="yw" title="${esc(B.quoteLabel || '原文')}">${q}</b>`);
const tagOf = e => (e.src ? (B.tags || {})[e.src] || e.src : '');
const evItem = (e, on) => `<button class="item${on ? ' on' : ''}" data-event="${e.i}"><span class="y">${fmtYear(e.y)}</span><span class="t"><i class="${e.k}"></i>${esc(e.t)}</span><span class="s">${esc([e.m ? e.p + ' · ' + e.m : e.p, srcShort(e.refs), tagOf(e)].filter(Boolean).join(' · '))}</span></button>`;

function go(view) { state.stack.push({ view: state.view, person: state.person, sel: state.sel, line: LINE }); state.view = view; }
function back() {
  const s = state.stack.pop();
  if (!s) { state.view = { t: state.tab }; state.person = null; state.sel = null; }
  else { state.view = s.view; state.person = s.person; state.sel = s.sel; }
  // 打开事件时自动换了线的，返回时换回原来的线
  if (s && s.line && s.line !== LINE) { setLine(s.line, true); renderStamp(); markBookEnd(); }
  renderEvents(); renderPanel(); renderStory(); syncURL();
}
function openEvent(i, fromMap) {
  const e = EVENTS[i];
  if (fromMap && state.view.t !== 'person' && !(state.view.t === 'event' && state.person)) state.person = null;
  go({ t: 'event', i }); state.sel = i;
  // 打开另一条线上的事件（人物页、目录、深链）：切到那条线
  if (!onLine(e)) { setLine(lineOf(e), true); renderStamp(); markBookEnd(); }
  if (state.person && !PEOPLE.get(state.person).ev.includes(i)) state.person = null;
  if (EV_STEP[i] !== state.step) { state.step = EV_STEP[i]; state.year = e.y; range.value = state.step; syncGlobe(); renderStamp(); renderTerritory(); markTimeline(); }
  renderEvents(); renderPanel(); focusPoint(proj(e.ll), e.ll); storyCursor(); syncURL();
}
function openPerson(n) {
  go({ t: 'person', n }); state.person = n; state.sel = null;
  renderEvents(); renderPanel(); storyFocus(n); syncURL();
}
function setTab(t) {
  state.tab = t; state.stack = []; state.person = null; state.sel = null; state.view = { t };
  renderEvents(); renderPanel(); renderStory(); syncURL();
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.tab); });
pbody.addEventListener('click', e => {
  const t = e.target.closest('[data-event],[data-person],[data-year],.back');
  if (!t) return;
  if (t.classList.contains('back')) return back();
  if (t.dataset.event != null) return openEvent(+t.dataset.event);
  if (t.dataset.person) return openPerson(t.dataset.person);
  if (t.dataset.year) return setYear(+t.dataset.year, true);
});
pbody.addEventListener('input', e => { if (e.target.id === 'psearch') { state.q = e.target.value; renderPeopleList(); } });

function renderPanel() {
  document.querySelectorAll('#tabs button').forEach(b => { b.classList.toggle('on', b.dataset.tab === state.tab); b.setAttribute('aria-pressed', b.dataset.tab === state.tab); });
  const v = state.view;
  if (v.t === 'year') return renderYear();
  if (v.t === 'events') return renderEventList();
  if (v.t === 'people') return renderPeople();
  if (v.t === 'event') return renderEvent(v.i);
  if (v.t === 'person') return renderPerson(v.n);
}
function renderYear() {
  const y = state.year, evs = EVENTS.filter(e => e.y === y && onLine(e));
  const st = curSt().filter((f, i) => f !== 'x' && SHOWN(i));
  const counts = d3.rollups(st, v => v.length, f => f).sort((a, b) => b[1] - a[1]);
  const max = counts.length ? counts[0][1] : 1;
  let evHtml;
  if (evs.length) evHtml = `<div class="list">${evs.sort((a, b) => EV_STEP[a.i] - EV_STEP[b.i]).map(e => evItem(e, e.i === STEPS[state.step].ev)).join('')}</div>`;
  else {
    const pv = [...EV_SORTED].reverse().find(e => e.y < y)?.y, nx = EV_SORTED.find(e => e.y > y)?.y;
    evHtml = `<div class="empty">本年没有收录大事。地图上的灰点是此前发生过的事件。</div><div class="pnav">${pv != null ? `<button class="btn" data-year="${pv}">‹ ${fmtYear(pv)} 年</button>` : '<span></span>'}${nx != null ? `<button class="btn" data-year="${nx}">${fmtYear(nx)} 年 ›</button>` : ''}</div>`;
  }
  pbody.innerHTML = `
    <div class="yhead"><div class="n">${fmtYear(y)}</div><div class="e">${yearLine(y, '<br>', STEPS[state.step].y === y ? STEPS[state.step].t : undefined)}</div></div>
    <h3>本年大事 <span>${evs.length || ''}</span></h3>${evHtml}
    <h3>势力 <span>按所据${B.regions?.unit || '地'}数</span></h3>
    <div class="bars">${groupByRealm(counts, curT()).map(([rn, sum, fs]) => (rn ? `<div class="bargrp">${rn}<span>${sum}</span></div>` : '') + fs.map(([f, c]) => `<div class="bar"><span>${fName(f, curT())}</span><div class="track2"><div style="width:${c / max * 100}%;background:${fColor(f)}"></div></div><span class="c">${c}</span></div>`).join('')).join('')}</div>
    ${B.notes ? `<div class="note">${B.notes}</div>` : ''}`;
}
function renderEventList() {
  let html = '';
  for (const [a, b, n] of PHASES) {
    const evs = EV_SORTED.filter(e => e.y >= a && e.y <= b);
    // 这条线在本阶段没有事件（如文化线）：不列空的阶段标题
    if (!evs.length) continue;
    // 高亮当前这一步的事件；停在年初（不在事件上）时高亮当年各事件
    const cur = STEPS[state.step].ev;
    html += `<div class="grp">${n}<small>${fmtYear(a)}–${fmtYear(b)}</small></div><div class="list">${evs.map(e => evItem(e, cur != null && onLine(EVENTS[cur]) ? e.i === cur : e.y === state.year)).join('')}</div>`;
  }
  pbody.innerHTML = html;
  const on = pbody.querySelector('.item.on'); if (on) on.scrollIntoView({ block: 'center' });
}
const FORDER = Object.keys(FACTIONS);
const FGROUP = Object.fromEntries(B.peopleGroups || []);
function renderPeople() {
  pbody.innerHTML = `<input class="search" id="psearch" type="search" placeholder="${esc(B.searchHint || '搜索人物')}" value="${esc(state.q || '')}"><div id="plist" style="display:grid;gap:12px"></div>`;
  renderPeopleList();
}
function renderPeopleList() {
  const q = (state.q || '').trim();
  const list = [...PEOPLE.values()].filter(p => onLineP(p) && (!q || p.n.includes(q) || (p.zi && p.zi.includes(q)) || (PEOPLE_ALIAS[p.n] || []).some(x => x.includes(q))));
  const main = (B.peopleGroups || []).map(g => g[0]);
  const groups = d3.groups(list, p => (main.includes(p.f) ? p.f : 'other'));
  groups.sort((a, b) => (main.indexOf(a[0]) + 1 || 9) - (main.indexOf(b[0]) + 1 || 9));
  $('#plist').innerHTML = groups.map(([g, ps]) => {
    ps.sort((a, b) => lineCnt(b) - lineCnt(a) || FORDER.indexOf(a.f) - FORDER.indexOf(b.f));
    return `<div class="grp">${FGROUP[g] || B.otherGroup || '其他'}<small>${ps.length} 人</small></div><div class="chips">${ps.map(p => chip(p.n)).join('')}</div>`;
  }).join('') || '<div class="empty">没有找到这个人物。</div>';
}
// 这一步的疆域变动：按新归属的势力列出改变归属的郡，附上快照的依据与存疑说明
function mapChangeBlock(k) {
  if (!k) return '';
  const a = STATES[k - 1], b = STATES[k], by = new Map();
  b.forEach((f, j) => { if (f !== a[j] && f !== 'x' && SHOWN(j)) { if (!by.has(f)) by.set(f, []); by.get(f).push(SEEDS[j].n); } });
  if (!by.size) return '';
  const notes = [];
  SNAPSHOTS.forEach((s, si) => { if (si && SNAP_STEP[si] === k) s[2].forEach((_, pi) => { const n = snapNote(si, pi); if (n && !notes.some(m => m.ref === n.ref && m.q === n.q)) notes.push(n); }); });
  const T = STEPS[k].t, list = ns => esc(ns.length > 12 ? ns.slice(0, 12).join('、') + ` 等 ${ns.length} 处` : ns.join('、'));
  return `<h3>疆域变动</h3><div class="mapchg">${[...by].map(([f, ns]) => `<div>${fdot(f)}<b>${fName(f, T)}</b>　${list(ns)}</div>`).join('')}` +
    notes.map(n => (n.ref ? `<div class="s">依据：${esc(n.ref)}</div>` : '') + (n.q ? `<div class="tq">存疑：${esc(n.q)}</div>` : '')).join('') + '</div>';
}
// 战役页（build-battle.mjs 构建到 Pages 的 /battles/）：事件写 battle: '战役名' 时，详情里给出链接；用绝对地址，artifact 里也能打开
const BATTLE_BASE = 'https://khe004.github.io/huaxia_map/battles/';
// 纠错：在 GitHub 新开一条问题，预填卷名、条目与这一条的页面地址（地址栏的同步有延迟，这里直接拼 ?ev= / ?p=）
const ISSUE_URL = 'https://github.com/khe004/huaxia_map/issues/new';
const fixLink = (what, lines, q) => `<div class="fixrow"><a class="fixlink" target="_blank" rel="noopener" title="在 GitHub 上报告这一条的错误" href="${ISSUE_URL}?${new URLSearchParams({ title: `【${B.brand}】${what}`,
  body: [`卷：${B.brand}`, ...lines, `页面：${location.origin}${location.pathname}?${q}`, '', '问题：', '', '依据（请写明出处）：', ''].join('\n') }).toString().replace(/"/g, '%22')}">纠错</a></div>`;
function renderEvent(i) {
  const e = EVENTS[i];
  const backLabel = state.stack.length && state.stack[state.stack.length - 1].view.t === 'person' ? `‹ 返回 ${state.stack[state.stack.length - 1].view.n}` : '‹ 返回';
  // 沿人物行迹浏览时只在其在世事件间前后翻；当前是身后事件时，取时间上前后最近的在世事件
  const order = state.person ? PEOPLE.get(state.person).live.slice().sort((a, b) => EV_STEP[a] - EV_STEP[b]) : EV_SORTED.map(x => x.i);
  let k = order.indexOf(i), pv, nx;
  if (k >= 0) { pv = order[k - 1]; nx = order[k + 1]; } else { pv = [...order].reverse().find(j => EV_STEP[j] < EV_STEP[i]); nx = order.find(j => EV_STEP[j] > EV_STEP[i]); }
  pbody.innerHTML = `
    <button class="back">${backLabel}</button>
    <div class="kicker">${[fmtYearFull(e.y), ganzhi(e.y), calLine(e)].filter(Boolean).join(' · ')}</div>
    <h2>${e.t}</h2>
    <div class="meta"><span>${pm(e.p, e.m)}</span><span class="tag">${KIND[e.k] || '政事'}</span>${e.src ? `<span class="tag yy">${tagOf(e)}</span>` : ''}</div>
    <p>${rich(e.d)}</p>
    ${srcBlock(e.refs)}
    ${e.battle ? `<a class="btn battlelink" href="${BATTLE_BASE}${encodeURIComponent(e.battle)}/" target="_blank" rel="noopener" title="打开这场战役的单独一页：双方的行军路线、部署与交战，按步推进">战役图：行军与交战 ›</a>` : ''}
    ${mapChangeBlock(EV_STEP[i])}
    ${fixLink(e.t, [`事件：${e.t}（${fmtYearFull(e.y)}${e.cal ? ' · ' + e.cal : ''}）`], 'ev=' + encodeURIComponent(e.t))}
    <h3>参与人物 <span>${e.who.length} 人</span></h3>
    <div class="chips">${e.who.map(n => chip(n, isPost(e, n))).join('')}</div>
    <div class="pnav">${pv != null ? `<button class="btn" data-event="${pv}">‹ ${EVENTS[pv].t}</button>` : '<span></span>'}${nx != null ? `<button class="btn" data-event="${nx}">${EVENTS[nx].t} ›</button>` : ''}</div>
    ${state.person ? `<div class="note">正在沿 ${state.person} 的行迹浏览。</div>` : ''}`;
}
const otherItem = (x, n) => { const bk = SER.books[x.k];
  return `<a class="item other" href="${bookHref(bk)}?ev=${encodeURIComponent(x.t)}&p=${encodeURIComponent(n)}" title="打开卷${x.k ? cnNum(x.k + 1) : '一'}《${esc(bk.brand)}》中的这一事件"><span class="y">${fmtYear(x.y)}</span><span class="t">${esc(x.t)}${x.post ? '<em class="post" title="此时已故，身后出现在这一事件中">身后</em>' : ''}</span><span class="s">见卷${x.k ? cnNum(x.k + 1) : '一'}《${esc(bk.brand)}》 ›</span></a>`; };
function renderPerson(n) {
  const p = PEOPLE.get(n);
  const evs = p.ev.slice().sort((a, b) => EV_STEP[a] - EV_STEP[b]).map(i => EVENTS[i]);
  // 合集里，此人在其他卷的事件按时间插入，标明见第几卷，点击跳到那一卷的该事件
  // 两卷重叠处同一事件在本卷已有的，不再重复列出：同年，且标题有一段相同（如“商鞅变法”与“商鞅变法 · 徙木立信”、“魏拔邯郸 · 桂陵之战”与“桂陵之战 · 围魏救赵”）
  // 同年、月份相差不超过两个月，且标题有一段相同；或同月且某两段开头两字以上相同（“曹丕代汉”与“曹丕称帝”）
  const segs = t => t.split(' · '), pre = (u, v) => { let k = 0; while (k < u.length && u[k] === v[k]) k++; return k; };
  const sameEv = (e, y, mo, t) => e.y === y && Math.abs(e.mo - mo) <= 2 && (segs(e.t).some(s => segs(t).includes(s))
    || Math.floor(e.mo) === Math.floor(mo) && segs(e.t).some(s => segs(t).some(u => pre(s, u) >= 2)));
  const others = (SER && SER.people && SER.people[n] || []).filter(x => x[0] !== serIdx && !evs.some(e => sameEv(e, x[1], x[2], x[3]))).map(([k, y, mo, t, post]) => ({ k, y, mo, t, post }));
  const merged = [...evs.map(e => ({ e, y: e.y, mo: e.mo })), ...others, ...p.stops.map(s => ({ s, y: s.y, mo: s.mo - 0.01 }))].sort((u, v) => u.y - v.y || u.mo - v.mo || (u.e || u.s ? serIdx : u.k) - (v.e || v.s ? serIdx : v.k));
  const co = new Map();
  evs.filter(e => !isPost(e, n)).forEach(e => e.who.forEach(w => { if (w !== n && !isPost(e, w)) co.set(w, (co.get(w) || 0) + 1); }));
  const coTop = [...co].sort((a, b) => b[1] - a[1]).slice(0, 10);
  // 生卒年：形如 161–223、?–220、前232–前202、约前390–前338、?–约前200、531–?（卒年不详）
  const lm = p.life.match(/^约?(前)?(\d+)?\??\s*[–-]\s*约?(前)?(\d+)?/);
  const a = lm && lm[2] ? (lm[1] ? -lm[2] : +lm[2]) : null, b0 = lm && lm[4] ? (lm[3] ? -lm[4] : +lm[4]) : null;
  const liveEvs = evs.filter(e => !isPost(e, n)), tOf = e => e.y + (e.mo - 1) / 12,
    // 势力名按最后一个在世事件的时刻取（年中改号的，如杨行密死后淮南改称吴）
    fy = liveEvs.length ? tOf(liveEvs[liveEvs.length - 1]) : evs.length ? tOf(evs[0]) : state.year;
  // 按天文纪年（公元前 1 年 = 0 年）换算，跨公元前后的生卒条不多出一个不存在的 0 年
  const ast = v => (v < 0 ? v + 1 : v), pad = Math.max(10, (Y1 - Y0) * .3), lo = Y0 - pad, hi = Y1 + pad * .5, sc = v => (Math.max(ast(lo), Math.min(ast(hi), ast(v))) - ast(lo)) / (ast(hi) - ast(lo)) * 100;
  // 夏历十二月去世折成公历次年一二月，事件年份可能比卒年晚一年，寿命条画到最后一个在世事件为止（最多延长一年；演义等虚构情节不计）
  const hist = p.live.filter(i => !EVENTS[i].src), lastLive = hist.length ? Math.max(...hist.map(i => EVENTS[i].y)) : null;
  // 卒年不详的，寿命条画到最后一个在世事件
  const b = b0 != null ? b0 : a != null ? lastLive ?? a : null, b2 = b != null && lastLive != null && lastLive > b ? Math.min(lastLive, b + 1) : b;
  // 演义等虚构情节若落在生卒之外（如华佗卒后的刮骨疗毒），刻度画成虚线，并在提示里注明
  // 生年不详时左端默认按活 40 岁算，若有更早的在世事件则延伸到该事件
  const firstLive = hist.length ? Math.min(...hist.map(i => EVENTS[i].y)) : null, a2 = a != null ? a : b != null ? Math.min(b - 40, firstLive ?? b - 40) : null;
  // 卒于时间轴之前的（只在身后被提及）不画寿命条；生卒同年的至少画 2px
  const life = b != null && b2 >= lo ? `<div class="lifebar" title="生卒年"><div style="left:${sc(a2)}%;width:max(2px, ${sc(b2) - sc(a2)}%);background:${fColor(p.f)};${a != null && b0 != null ? '' : 'opacity:.45'}"></div>${evs.filter(e => !isPost(e, n)).map(e => (e.src && (e.y > b2 || e.y < a2)
    ? `<div class="fic" style="left:${sc(e.y)}%" title="${tagOf(e)}：${e.t}（${fmtYearFull(e.y)}，与史实生卒不合）"></div>`
    : `<div style="left:${sc(e.y)}%;width:2px;background:var(--ink)"></div>`)).join('')}</div>` : '';
  pbody.innerHTML = `
    <button class="back">‹ 返回</button>
    <h2>${n}${p.zi ? `<small>${B.ziLabel != null ? B.ziLabel : "字"}${p.zi}</small>` : ''}</h2>
    <div class="meta"><span class="chip" style="cursor:default">${fdot(p.f)}${fName(p.f, fy)}</span><span>${p.life}</span></div>
    ${life}
    <p>${rich(p.bio)}</p>
    ${fixLink(n, [`人物：${n}（${p.life || '生卒不详'}）`], 'p=' + encodeURIComponent(n))}
    <h3>经历事件 <span>${p.live.length} 件${evs.length > p.live.length ? `，身后 ${evs.length - p.live.length} 件` : ''}${others.length ? `，另有 ${others.length} 件见其他卷` : ''}${p.stops.length ? `，行迹补点 ${p.stops.length} 处` : ''}${p.live.length || p.stops.length ? ' · 地图上以金色虚线连出行迹，序号与金圈一致' + (p.stops.length ? '，空心点为行迹补点' : '') : ''}</span></h3>
    <div class="list">${(() => { let k = 0; return merged.map(x => {
      // 序号只给本卷在世时的事件，与地图上金圈的序号一致；他卷事件与身后事件不编号
      if (x.s) return `<div class="item stop" title="行迹补点：没有单独成事件，据人物简介与本传"><span class="y">${fmtYear(x.s.y)}</span><span class="t"><i></i>${esc(x.s.note)}</span><span class="s">${esc(x.s.p + ' · ' + x.s.m)} · 行迹补点</span></div>`;
      if (!x.e) return otherItem(x, n);
      if (isPost(x.e, n)) return evItem(x.e).replace('</span><span class="s">', '<em class="post" title="此时已故，身后出现在这一事件中">身后</em></span><span class="s">');
      return evItem(x.e).replace('<span class="y">', `<span class="y">${++k}. `); }).join(''); })()}</div>
    ${coTop.length ? `<h3>同场人物 <span>共同出现的事件数</span></h3><div class="chips">${coTop.map(([w, c]) => chip(w).replace('</button>', `<small>×${c}</small></button>`)).join('')}</div>` : ''}`;
}

// ---------- toggles ----------
// 文化事件（文学、学术、宗教、艺术、科技）可以从地图与时间轴上隐去，只看战事、政事、外交；本卷没有文化事件时不显示这个开关
// 图层菜单（LY 见上）：线状图层开关同时隐去图例里的线条一项；本卷没有线条时不显示该项
function applyLayers(save) {
  for (const k in LY) { const el = $('#tg-' + k); if (el) el.checked = !!LY[k]; }
  for (const [k, c] of [['terrain', 'hide-terrain'], ['modern', 'hide-modern'], ['zhou', 'hide-zhou'], ['lines', 'hide-lines'], ['fac', 'hide-fac'], ['jun', 'hide-jun'], ['modname', 'hide-modname']]) svgC.classed(c, !LY[k]);
  $('#legend').classList.toggle('hide-lines', !LY.lines);
  svgC.classed('show-prov', K >= 1.8 && LY.modname);
  document.querySelectorAll('#ly-menu [data-pre]').forEach(b => { const P = LY_PRE[b.dataset.pre], on = Object.keys(LY).every(k => (k === 'lines' && !LINES.length) || !!LY[k] === !!P[k]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  if (save) try { localStorage.setItem('yutu-layers', JSON.stringify(LY)); } catch (e) {}
  if (GLOBE) reproject(); else placeLabels();
}
document.querySelectorAll('#ly-menu input[type=checkbox]').forEach(el => el.addEventListener('change', () => { LY[el.id.slice(3)] = el.checked ? 1 : 0; applyLayers(true); }));
document.querySelectorAll('#ly-menu [data-pre]').forEach(b => b.addEventListener('click', () => { Object.assign(LY, LY_PRE[b.dataset.pre]); applyLayers(true); }));
if (!LINES.length) $('#tg-lines').parentNode.hidden = true;
{
  // 页头换行后按钮可能落在左端：右对齐展开会伸出视口左边，这时改为左对齐
  const btn = $('#ly-btn'), menu = $('#ly-menu'), set = o => { menu.hidden = !o; btn.setAttribute('aria-expanded', o);
    if (o) { menu.classList.remove('left'); if (menu.getBoundingClientRect().left < 4) menu.classList.add('left'); } };
  btn.addEventListener('click', e => { e.stopPropagation(); set(menu.hidden); });
  document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) set(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { set(false); btn.focus(); } });
}
applyLayers(false);
// 图例可折叠：收起后只留一个「图例」按钮；读者的选择记在本机（yutu-legend），各合集通用。窄屏默认收起
{
  const mw = $('#mapwrap'), bt = $('#lg-tog');
  let st = null; try { st = localStorage.getItem('yutu-legend'); } catch (e) {}
  const set = (o, save) => {
    mw.classList.toggle('lg-open', o); mw.classList.toggle('lg-closed', !o);
    bt.textContent = o ? '收起图例 ▾' : '图例 ▸'; bt.setAttribute('aria-expanded', o);
    if (save) try { localStorage.setItem('yutu-legend', o ? '1' : '0'); } catch (e) {}
  };
  set(st ? st === '1' : !matchMedia('(max-width: 860px)').matches, false);
  bt.addEventListener('click', () => set(!mw.classList.contains('lg-open'), true));
}
$('#music').title = B.musicTitle || '原创合成的背景音';
// 史事 / 文化 两条线的切换；读者手动选的线记在本机，翻到下一卷时沿用。
// 打开另一条线上的事件、深链跳转时自动换线（quiet）只换当前页面，不改记下的选择
function setLine(l, quiet) {
  LINE = HAS_CUL ? l : 'main';
  EV_SORTED = EV_ALL.filter(onLine);
  $('#ticks').classList.toggle('line-main', LINE === 'main'); $('#ticks').classList.toggle('line-cul', LINE === 'cul');
  document.querySelectorAll('#linesw button').forEach(b => { b.classList.toggle('on', b.dataset.line === LINE); b.setAttribute('aria-pressed', b.dataset.line === LINE); });
  if (!quiet) try { localStorage.setItem('yutu-line', LINE); } catch (e) {}
  LINE_HOOKS.forEach(f => f());
  if (quiet) return;
  stop();
  if (state.view.t === 'event' && !state.person && !onLine(EVENTS[state.view.i])) { state.view = { t: 'year' }; state.stack = []; state.sel = null; }
  renderStamp(); renderEvents(); markBookEnd(); renderPanel();
}
if (HAS_CUL) {
  $('#linesw').hidden = false;
  $('#linesw').addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.line !== LINE) setLine(b.dataset.line); });
}
{ let l = 'main'; try { l = localStorage.getItem('yutu-line') || 'main'; } catch (e) {} setLine(l === 'cul' ? 'cul' : 'main', true); }

// 主题切换时重算填充色
const refill = () => { FILL = {}; cells.interrupt().attr('fill', d => fillOf(curSt()[d.properties.j])); microG.select('circle').attr('fill', j => fillOf(curSt()[j])); outerCells.interrupt().attr('fill', d => { const f = outerOf(d.properties.n, curT()); return f ? fillOf(f) : 'transparent'; }); if (GLOBE) reproject(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refill);
new MutationObserver(refill).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/*STORY*/

/*MUSIC*/

// ---------- start ----------
state.step = YEAR_STEP[state.year];
// 从上一卷接着读或从目录进入：停在第一个事件（此时开篇的疆域快照已生效）；从下一卷倒回来：停在最后一个事件
// ?at=start|end、?ev=、?p= 深链：合集各卷与独立单卷都支持
const startAt = new URLSearchParams(location.search).get('at');
if (startAt === 'start') state.step = EV_STEP[EV_SORTED[0].i];
if (startAt === 'end') state.step = EV_STEP[EV_SORTED[EV_SORTED.length - 1].i];
if (startAt) { state.year = STEPS[state.step].y; state.sel = STEPS[state.step].ev; }
range.value = state.step; syncGlobe();
renderStamp(); renderTerritory(); renderEvents(); renderPanel(); markTimeline(); markBookEnd();
// 图例此时已画出：按它的高度算初始视野；最小缩放比初始视野再小一些，仍能拖出去看周边
// 有全球陆地时，最小缩放放宽到地图框刚好不超出平移范围（框外地形 terrain-world 只画到这个范围）
const K_FIT = WORLD_LAND ? 1.2 * Math.max(W / (PAN[1][0] - PAN[0][0]), H / (PAN[1][1] - PAN[0][1])) : 1; // 1.2：地图框比例与底图不同时两侧会多露一些
const applyHome = GLOBE ? () => { HOME = homeTransform(); GS.rot = HOME.rot.slice(); GS.k = HOME.k; GS.tr = HOME.tr.slice(); LZ = d3.zoomIdentity; svg.property('__zoom', LZ); reprojectNow(); placeLabels(); } : () => { HOME = homeTransform(); zoom.scaleExtent([WORLD_LAND ? Math.min(HOME.k, K_FIT) : Math.min(1, HOME.k) * 0.75, 9]); svg.call(zoom.transform, HOME); };
if (GLOBE) { zoom.scaleExtent([1e-6, 1e6]).translateExtent([[-Infinity, -Infinity], [Infinity, Infinity]]); if (!B.view) applyHome();
  if (window.ResizeObserver) new ResizeObserver(() => reproject()).observe(svg.node().parentNode); }
if (B.view) {
  applyHome();
  // 页面排版稳定前地图框的尺寸还会变（字体、右栏载入）：读者还没动过地图时，尺寸一变就重新对准初始视野
  let moved = false;
  zoom.on('start.home', e => { if (e.sourceEvent) moved = true; });
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!moved) applyHome(); }); ro.observe(svg.node()); ro.observe(svg.node().parentNode); }
}
// 没写 BOOK.view 的卷启动时不经过缩放事件：按当前缩放倍数补设一次地名字号，免得今省名先以样式表的 10px 显示、一缩放就跳到 13px
labelSizes();
// 从其他卷的人物页跳来：?ev=事件标题&p=人物，打开该事件，并沿此人的行迹浏览
{
  const q = new URLSearchParams(location.search), ei = EVENTS.findIndex(e => e.t === q.get('ev')), pn = q.get('p');
  if (ei >= 0) { if (pn && PEOPLE.has(pn)) { setTab('people'); openPerson(pn); } openEvent(ei); }
  // 只带 ?p=人物（如从目录页的检索进入）：打开此人的人物页
  else if (pn && PEOPLE.has(pn)) {
    // 时间轴与疆域跳到此人在本卷的第一个（在世）事件，与人物页、金色行迹一致
    const P = PEOPLE.get(pn), first = (P.live.length ? P.live : P.ev).slice().sort((a, b) => EV_STEP[a] - EV_STEP[b])[0];
    // 此人在当前这条线上没有事件（如记住的是文化线、此人只见于史事）：换到其事件所在的线
    if (first != null && !onLineP(P)) { setLine(lineOf(EVENTS[first]), true); renderEvents(); markBookEnd(); }
    if (first != null) setStep(EV_STEP[first]);
    setTab('people'); openPerson(pn);
  }
  // 只带 ?y=年份：跳到该年年初
  else if (q.get('y') && !isNaN(+q.get('y'))) setYear(+q.get('y'), true);
}
})();
