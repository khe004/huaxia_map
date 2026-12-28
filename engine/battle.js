// 战役页引擎：读 BATTLE（battles/<战役>/battle.js）、所挂卷的底图包与开战时的疆域（META），画战役地图并按步推进。
// 部队的位置按步累积：pos 给出本步结束时的位置（第三项为确度），move 给出本步经由的点（从上一位置或 from 出发），gone 列出本步之后退出的部队。
const B = BATTLE, $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// **原文** 用 quoteLabel 作提示；**书名|原文** 写明另一出处（与卷页同一写法）
const rich = s => esc(s).replace(/\*\*(?:([^|*]{1,12})\|)?(.+?)\*\*/g, (_, src, q) => (src ? `<span class="q q2" title="《${src}》原文">${q}</span>` : `<span class="q" title="${esc(B.quoteLabel || '原文')}">${q}</span>`));
const [W, H] = BASEMAP.size, PJ = BASEMAP.projection;
const proj = ({ conicEqualArea: d3.geoConicEqualArea, mercator: d3.geoMercator, equirectangular: d3.geoEquirectangular, equalEarth: d3.geoEqualEarth,
  miller: (() => { const r = (l, p) => [l, 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * p))]; r.invert = (x, y) => [x, 2.5 * Math.atan(Math.exp(0.8 * y)) - 0.625 * Math.PI]; return () => d3.geoProjection(r); })() })[PJ.type]()
  .rotate(PJ.rotate || [0, 0]);
proj.fitExtent(PJ.fitPadding, { type: 'MultiPoint', coordinates: PJ.fitPoints });
const path = d3.geoPath(proj);
{ const n = { miller: '米勒投影', mercator: '墨卡托投影', equirectangular: '等距圆柱投影', conicEqualArea: '等积圆锥投影' }[PJ.type]; if (n) $('#projtag').textContent = n; }
function rewind(fc) { for (const f of fc.features) { const g = f.geometry; if (!g) continue;
  for (const rings of g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) if (d3.geoArea({ type: 'Polygon', coordinates: rings }) > 2 * Math.PI) rings.forEach(r => r.reverse()); } }
// 拼块按 tools/land.js 的口径拆开（多块的各算一块，属性 w 的整块算一块），序号与构建时算出的 META.terr 对应
const PIECES = UNITS.objects.units.geometries.flatMap(g => { const f = topojson.feature(UNITS, g); if (!f.geometry) return [];
  if (g.properties.w || f.geometry.type === 'Polygon') return [f];
  return f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.map(c => ({ type: 'Feature', properties: f.properties, geometry: { type: 'Polygon', coordinates: c } })) : []; });
const NB = UNITS.objects.nb ? topojson.feature(UNITS, UNITS.objects.nb).features.filter(f => f.geometry) : [];
rewind({ features: PIECES }); rewind({ features: NB });
// 底图太粗没画出的小岛（战役数据 isles，按高程数据补画）：当陆地画，f 为所属，开战时的疆域按它着淡色
const ISLES = (B.isles || []).map(x => ({ type: 'Feature', properties: { n: x.n, f: x.f }, geometry: { type: 'Polygon', coordinates: [[...x.p, x.p[0]]] } }));
rewind({ features: ISLES });
const RV = GEO.rv ? GEO.rv.features : [], LK = GEO.lk ? GEO.lk.features : [];
rewind({ features: LK });

const svg = d3.select('#map');
// viewBox 的高度随地图框的宽高比变（手机竖屏时更高），取景按实际可见的范围计算
let VH = H;
const setVB = () => { const r = svg.node().getBoundingClientRect(); VH = r.width ? W * r.height / r.width : H; svg.attr('viewBox', `0 0 ${W} ${VH}`); };
setVB();
const root = svg.append('g');
root.append('rect').attr('x', -8 * W).attr('y', -8 * H).attr('width', 17 * W).attr('height', 17 * H).attr('fill', 'var(--sea)');
const defs = svg.append('defs');
defs.append('clipPath').attr('id', 'landclip').selectAll('path').data([...PIECES, ...NB, ...ISLES]).join('path').attr('d', path);
// 海岸细化（战役数据 coast）：bbox 内不用底图的粗海岸，改用高程数据的陆地轮廓。做成遮罩：先白底图陆地，再把 bbox 涂黑，再白画细海岸
const COAST = (B.coast || []).map(c => ({ bbox: c.bbox, land: c.land.map(r => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...r, r[0]]] } })) }));
COAST.forEach(c => rewind({ features: c.land }));
const LANDREF = COAST.length ? 'mask' : 'clip-path', LANDURL = COAST.length ? 'url(#landmask)' : 'url(#landclip)';
if (COAST.length) { const m = defs.append('mask').attr('id', 'landmask').attr('maskUnits', 'userSpaceOnUse').attr('x', -8 * W).attr('y', -8 * H).attr('width', 17 * W).attr('height', 17 * H);
  m.selectAll('path.a').data([...PIECES, ...NB]).join('path').attr('class', 'a').attr('fill', '#fff').attr('d', path);
  COAST.forEach(c => { const [w, s, e, n] = c.bbox, a = proj([w, n]), b = proj([e, s]);
    m.append('rect').attr('x', a[0]).attr('y', a[1]).attr('width', b[0] - a[0]).attr('height', b[1] - a[1]).attr('fill', '#000');
    c.land.forEach(f => m.append('path').attr('fill', '#fff').attr('d', path(f))); });
  m.selectAll('path.i').data(ISLES).join('path').attr('class', 'i').attr('fill', '#fff').attr('d', path); }
root.append('g').attr(LANDREF, LANDURL).selectAll('path').data(NB).join('path').attr('class', 'land-x').attr('d', path);
root.append('g').attr(LANDREF, LANDURL).selectAll('path').data([...PIECES, ...ISLES, ...COAST.flatMap(c => c.land)]).join('path').attr('class', 'land').attr('d', path);
// 细部地形（hi）叠在底图地形之上，边缘有羽化
const terrain = layer => { const g = root.append('g').attr(LANDREF, LANDURL);
  BASEMAP.terrain.filter(t => t.layer === layer).forEach(t => g.append('image').attr('class', 'terrain').attr('href', t.href).attr('preserveAspectRatio', 'none')
    .attr('x', t.ext[0]).attr('y', t.ext[1]).attr('width', t.ext[2] - t.ext[0]).attr('height', t.ext[3] - t.ext[1])); };
terrain('base');
// 开战时的疆域（淡色）
root.append('g').attr(LANDREF, LANDURL).selectAll('path').data(PIECES.map((f, i) => [f, META.terr[i]]).filter(d => d[1])).join('path').attr('class', 'terr').attr('d', d => path(d[0])).attr('fill', d => META.faction[d[1]].color);
root.append('g').attr(LANDREF, LANDURL).selectAll('path').data(ISLES.filter(f => f.properties.f && META.faction[f.properties.f])).join('path').attr('class', 'terr').attr('d', path).attr('fill', f => META.faction[f.properties.f].color);
terrain('relief');
root.append('g').selectAll('path').data(LK).join('path').attr('class', 'lake').attr('d', path);
root.append('g').selectAll('path').data(RV).join('path').attr('class', 'river').attr('d', path).attr('stroke-width', d => (d.properties && (d.properties.r ?? 9) <= 4 ? 2 : 1.2));
// 由高程推算的水道：只在细部地形范围内，汇流面积越大线越粗
const gStream = root.append('g');
gStream.selectAll('path').data(STREAMS).join('path').attr('class', 'stream').attr('d', s => path({ type: 'LineString', coordinates: s.p }))
  .attr('stroke-width', s => Math.min(2.6, 0.5 + Math.log10(s.a / 50) * 1.1));
(B.waters || []).forEach(w => root.append('path').attr('class', 'river ' + (w.c > 1 ? 'c' + w.c : '')).attr('stroke-width', 2.4).attr('d', path({ type: 'LineString', coordinates: w.p })).append('title').text(w.n + (w.d ? '：' + w.d : '')));
// 攻占区：某一方在本步占领或控制的对方地方，用该方颜色的斜线标出（与舆图里“归属存疑”的斜线同一画法）
const HATCH = new Map(B.sides.map(x => { const id = 'occ-' + x.k, c = META.faction[x.fac].color;
  const p = defs.append('pattern').attr('id', id).attr('patternUnits', 'userSpaceOnUse').attr('width', 9).attr('height', 9);
  p.append('path').attr('d', 'M-1,1 l2,-2 M0,9 l9,-9 M8,10 l2,-2').attr('stroke', c).attr('stroke-width', 2.2).attr('stroke-opacity', .75);
  return [x.k, p]; }));
const gOcc = root.append('g');
// 工事线（战役数据 lines：{ n, s, p, step?, d? }）：自第 step 步起画出，粗线用一方的颜色
const gWork = root.append('g');
const occShape = z => (z.pieces ? { type: 'GeometryCollection', geometries: z.pieces.map(i => PIECES[i].geometry || PIECES[i]) } : z.length === 3 && typeof z[0] === 'number' ? d3.geoCircle().center([z[0], z[1]]).radius(z[2] / 111.2).precision(4)() : (g => (d3.geoArea(g) > 2 * Math.PI ? { type: 'Polygon', coordinates: [g.coordinates[0].slice().reverse()] } : g))({ type: 'Polygon', coordinates: [[...z, z[0]]] }));
const gTrail = root.append('g'), gArrow = root.append('g');
// 文字与标记：放大时按 1 / K 缩放，保持屏幕上的大小
const gLbl = root.append('g'), gFight = root.append('g'), gUnit = root.append('g');
let K = 1;
// 文字与标记按屏幕像素定大小：viewBox 的一个单位在屏幕上占多少像素（手机上远小于 1，字要相应放大）
const PXU = () => { const r = svg.node().getBoundingClientRect(); return r.width / W || 1; };
const SC = () => 1 / (K * PXU());
addEventListener('resize', () => { setVB(); fitTo(viewOf(B.steps[cur]), 0); rescale(); declutter(); });
const P = ll => proj([ll[0], ll[1]]);
// 地名：战役自己的 places 优先，卷的城邑在其 0.06° 以内的不重复
const PL = (B.places || []).map(([n, x, y, m]) => ({ n, ll: [x, y], m, key: 1 }));
for (const [n, x, y, m, cap] of META.cities) if (!PL.some(p => Math.hypot(p.ll[0] - x, p.ll[1] - y) < 0.06)) PL.push({ n, ll: [x, y], m, cap });
const place = gLbl.selectAll('g.place').data(PL).join('g').attr('class', d => 'place' + (d.key ? ' key' : '') + (d.cap ? ' cap' : ''));
place.append('circle').attr('r', 3.2); place.append('text').attr('class', 'lbl').attr('x', 6).attr('y', 4).text(d => d.n); place.append('title').text(d => d.n + (d.m ? '：' + d.m : ''));
const rlbl = gLbl.selectAll('text.rlbl').data(B.rivers || []).join('text').attr('class', 'rlbl').attr('text-anchor', 'middle').text(d => d[0]);

// —— 部队状态 ——
const SIDE = new Map(B.sides.map(s => [s.k, s])), UNIT = new Map(B.units.map(u => [u.id, u]));
const colorOf = u => META.faction[SIDE.get(UNIT.get(u).s).fac].color;
// 各步结束时：pos[u] = [经度, 纬度, 确度]，alive，各步的移动 [{u, pts, c}]
const STATE = []; { const pos = {}, gone = new Set(), occ = new Map(), str = {};
  B.steps.forEach((st, k) => { const moves = [];
    for (const [u, m] of Object.entries(st.move || {})) { const from = (st.from || {})[u] || pos[u]; const to = (st.pos || {})[u] || m.p[m.p.length - 1];
      if (!from || !to) continue; moves.push({ u, c: m.c || 2, pts: [from, ...m.p, to].map(p => [p[0], p[1]]) }); }
    for (const [u, p] of Object.entries(st.from || {})) if (!pos[u]) pos[u] = p;
    for (const [u, p] of Object.entries(st.pos || {})) pos[u] = p;
    for (const mv of moves) if (!(st.pos || {})[mv.u]) pos[mv.u] = mv.pts[mv.pts.length - 1];
    for (const id of st.unocc || []) occ.delete(id);
    for (const [id, z] of Object.entries(st.occ || {})) occ.set(id, z);
    Object.assign(str, st.str || {});
    const goneNow = new Set(st.gone || []);
    STATE.push({ pos: JSON.parse(JSON.stringify(pos)), moves, alive: Object.keys(pos).filter(u => !gone.has(u)), goneNow, str: { ...str }, occ: [...occ].map(([id, z]) => ({ id, s: z[0], z: z[1], n: z[2] || '' })) });
    goneNow.forEach(u => gone.add(u)); }); }
const ECH = { 集团军群: 'XXXXX', 军团: 'XXXX', 集团军: 'XXXX', 军: 'XXX', 师: 'XX', 旅: 'X', 团: 'III', 营: 'II' };
// 兵种记号（近代军事符号）：步兵画叉，骑兵画一条斜线，炮兵画实心圆点，装甲画履带（长圆），空降在框底画一对翅；近卫在框内注字
const symOf = (g, t, w, h) => {
  if (/步|inf/.test(t)) g.append('path').attr('class', 'sym').attr('d', `M${-w},${-h}L${w},${h}M${-w},${h}L${w},${-h}`);
  else if (/骑|cav/.test(t)) g.append('path').attr('class', 'sym').attr('d', `M${-w},${h}L${w},${-h}`);
  if (/炮|art/.test(t)) g.append('circle').attr('class', 'sym').attr('r', 3.2).attr('fill', '#fff');
  if (/装|arm/.test(t)) g.append('rect').attr('class', 'sym').attr('x', -w * 0.62).attr('y', -h * 0.42).attr('width', w * 1.24).attr('height', h * 0.84).attr('rx', h * 0.42);
  if (/伞|空降|abn/.test(t)) g.append('path').attr('class', 'sym').attr('d', `M${-w * 0.5},${h * 0.75}Q${-w * 0.25},${h * 0.35} 0,${h * 0.75}Q${w * 0.25},${h * 0.35} ${w * 0.5},${h * 0.75}`);
  // 舰队：框内画船身与桅杆（近代海战）
  if (/舰|nav/.test(t)) g.append('path').attr('class', 'sym').attr('fill', '#fff').attr('d', `M${-w * 0.65},${-h * 0.05}H${w * 0.65}L${w * 0.42},${h * 0.55}H${-w * 0.42}ZM0,${-h * 0.05}V${-h * 0.7}`);
};
// 部队标记：名称下面一行写兵力（史书原数或约数，units 的 str）
function drawUnit(g, u) { const U = UNIT.get(u), col = colorOf(u);
  g.selectAll('*').remove();
  if (B.style === 'nato') {
    g.append('rect').attr('class', 'box flagr').attr('x', -14).attr('y', -9.5).attr('width', 28).attr('height', 19).attr('fill', col);
    symOf(g, U.type || '', 14, 9.5);
    if (/近卫/.test(U.type || '')) g.append('text').attr('class', 'ch').attr('y', 4.8).attr('font-size', 11).text('近卫');
    if (U.ech) g.append('text').attr('class', 'ech-t').attr('text-anchor', 'middle').attr('y', -12.5).text(ECH[U.ech] || U.ech);
    const t = g.append('text').attr('class', 'nm').attr('text-anchor', 'middle').attr('y', 25).text(U.abbr || U.n);
    g.append('text').attr('class', 'nm str').attr('text-anchor', 'middle').attr('y', 40).text(U.str || '数不详');
  } else {
    g.append('line').attr('class', 'pole').attr('x1', -11).attr('y1', 14).attr('x2', -11).attr('y2', -20);
    g.append('path').attr('class', 'flagr').attr('d', 'M-11,-20H14L10,-11.5L14,-3H-11Z').attr('fill', col);
    g.append('text').attr('class', 'ch').attr('x', 0.5).attr('y', -6.2).text(U.flag || U.n[0]);
    g.append('text').attr('class', 'nm').attr('x', 18).attr('y', -9).text(U.n);
    g.append('text').attr('class', 'nm str').attr('x', 18).attr('y', 7).text(U.str || '数不详');
  }
  g.append('title').text(`${U.n}${U.cmd ? ' · ' + U.cmd : ''}${U.size ? ' · ' + U.size : ''}`);
}
const unitSel = gUnit.selectAll('g.unit').data(B.units.map(u => u.id), d => d).join('g').attr('class', 'unit').each(function (u) { drawUnit(d3.select(this), u); })
  .on('click', (ev, u) => { hl = hl === u ? null : u; render(cur, false, true); });
let hl = null;
const fightPath = 'M0,-9L2.6,-3.2L9,-3L4,1.4L5.8,8L0,4.2L-5.8,8L-4,1.4L-9,-3L-2.6,-3.2Z';
const lineCls = c => (c >= 3 ? 'c3' : c === 2 ? 'c2' : '');
// —— 视野与缩放 ——
const zoom = d3.zoom().scaleExtent([0.6, 400]).on('zoom', ev => { K = ev.transform.k; root.attr('transform', ev.transform); rescale(); }).on('end', () => declutter());
svg.call(zoom).on('dblclick.zoom', null);
function rescale() {
  const s = SC();
  place.attr('transform', d => `translate(${P(d.ll)}) scale(${s})`);
  rlbl.attr('transform', d => `translate(${P([d[1], d[2]])}) scale(${s})`);
  gFight.selectAll('g').attr('transform', d => `translate(${P(d)}) scale(${s})`);
  gArrow.selectAll('path.head').attr('transform', function () { const h = this.__h; return h ? `translate(${h[0]}) rotate(${h[1]}) scale(${s})` : null; });
  unitSel.attr('transform', function (u) { const p = this.__p; return p ? `translate(${p}) scale(${s})` : 'translate(-9999,-9999)'; });
  // 地名在放得较大时才显示卷里的一般城邑，避免远景时太挤
  place.style('display', d => (d.key || d.cap || K > 2.5 ? null : 'none'));
  gStream.style('display', K > 3 ? null : 'none');
  HATCH.forEach(p => p.attr('patternTransform', `scale(${s})`));
}
// 文字避让：部队标记一律显示；文字按 交战名 > 部队名 > 战役地名 > 河名 > 其他城邑 的先后，碰到已放下的就隐去（悬停仍有提示）
function declutter() {
  const placed = [], hit = r => placed.some(q => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top);
  const take = el => { const r = el.getBoundingClientRect(); if (!r.width) return; placed.push({ left: r.left - 2, right: r.right + 2, top: r.top - 1, bottom: r.bottom + 1 }); };
  const tryShow = el => { el.style.visibility = ''; const r = el.getBoundingClientRect(); if (!r.width) return; if (hit(r)) el.style.visibility = 'hidden'; else take(el); };
  unitSel.each(function () { if (this.__p) this.querySelectorAll('.flagr, .pole, .box').forEach(take); });
  // 兵力一行与部队标记一样总是显示（玩家最关心的数字），先占位，部队名等再避让它
  unitSel.each(function () { if (this.__p) this.querySelectorAll('.str').forEach(el => { el.style.visibility = ''; take(el); }); });
  gFight.selectAll('g').each(function () { take(this.querySelector('path')); });
  // 交战名：先贴着星标的右、左、上、下，再往外一圈依次试
  gFight.selectAll('text').each(function () { const el = this;
    for (const [x, y, a] of [[11, 4, 'start'], [-11, 4, 'end'], [0, -12, 'middle'], [0, 20, 'middle'], [26, 4, 'start'], [-26, 4, 'end'], [0, -26, 'middle'], [0, 34, 'middle'], [20, -16, 'start'], [-20, -16, 'end'], [20, 24, 'start'], [-20, 24, 'end']]) { el.setAttribute('x', x); el.setAttribute('y', y); el.setAttribute('text-anchor', a);
      const r = el.getBoundingClientRect(); if (!hit(r)) { el.style.visibility = ''; take(el); return; } }
    el.style.visibility = 'hidden'; });
  unitSel.each(function () { if (this.__p) this.querySelectorAll('.nm:not(.str)').forEach(tryShow); });
  // 战役地名：右侧放不下就试左、下、上，免得被部队旗号盖住
  place.filter(d => d.key).select('text').each(function () { const el = this;
    for (const [x, y, a] of [[6, 4, 'start'], [-6, 4, 'end'], [0, 19, 'middle'], [0, -8, 'middle'], [0, 32, 'middle']]) { el.setAttribute('x', x); el.setAttribute('y', y); el.setAttribute('text-anchor', a);
      const r = el.getBoundingClientRect(); if (!r.width) return; if (!hit(r)) { el.style.visibility = ''; take(el); return; } }
    el.setAttribute('x', 6); el.setAttribute('y', 4); el.setAttribute('text-anchor', 'start'); el.style.visibility = 'hidden'; });
  rlbl.each(function () { tryShow(this); });
  place.filter(d => !d.key).select('text').each(function () { tryShow(this); });
}
const viewOf = st => st.view || B.view;
function fitTo(bb, dur) { const a = P([bb[0][0], bb[1][1]]), b = P([bb[1][0], bb[0][1]]);
  const k = Math.min(W / (b[0] - a[0]), VH / (b[1] - a[1])) * (W / svg.node().getBoundingClientRect().width > 2 ? 0.84 : 0.92), t = d3.zoomIdentity.translate(W / 2, VH / 2).scale(k).translate(-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2);
  (dur ? svg.transition().duration(dur) : svg).call(zoom.transform, t); }
// —— 渲染一步 ——
let cur = 0, playing = null;
const fmtAt = s => { const m = String(s).match(/^(-?\d+)-(\d+)(?:\.\d+)?(?:-(\d+))?(?:T(\d+:\d+))?/); if (!m) return s; const y = +m[1];
  return `${y < 0 ? '前 ' + -y : y} 年 ${+m[2]} 月${m[3] ? ' ' + +m[3] + ' 日' : ''}${m[4] ? ' ' + m[4] : ''}`; };
// keep：只换高亮（点部队），不重设视野，保留用户自己的缩放与平移
function render(k, animate, keep) {
  cur = k; const st = B.steps[k], S = STATE[k], prev = k ? STATE[k - 1] : null;
  // 以往各步的路线（淡）与本步的箭头
  gOcc.selectAll('path').data(S.occ, d => d.id).join('path').attr('class', 'occ').attr('fill', d => `url(#occ-${d.s})`).attr('stroke', d => META.faction[SIDE.get(d.s).fac].color)
    .attr('d', d => path(occShape(d.z))).each(function (d) { d3.select(this).selectAll('title').data([d]).join('title').text(d.n); });
  gWork.selectAll('path').data((B.lines || []).filter(l => (l.step || 1) <= k + 1), l => l.n).join('path').attr('class', 'work').attr('stroke', l => META.faction[SIDE.get(l.s).fac].color)
    .attr('d', l => path({ type: 'LineString', coordinates: l.p })).each(function (l) { d3.select(this).selectAll('title').data([l]).join('title').text(l.n + (l.d ? '：' + l.d : '')); });
  const trails = STATE.slice(0, k).flatMap(x => x.moves);
  gTrail.selectAll('path').data(trails).join('path').attr('class', d => 'trail ' + lineCls(d.c)).attr('stroke', d => colorOf(d.u)).attr('d', d => path({ type: 'LineString', coordinates: d.pts }));
  // 每步重画箭头：不复用上一步的元素，免得按何种方式到达本步（逐步、跳转、回退）画出的路线不同
  gArrow.selectAll('g').remove();
  const ar = gArrow.selectAll('g').data(S.moves).join(en => { const g = en.append('g');
    g.append('path').attr('class', 'acase').attr('d', d => path({ type: 'LineString', coordinates: d.pts }));
    g.append('path').attr('class', d => 'arrow ' + lineCls(d.c)).attr('stroke', d => colorOf(d.u)).attr('d', d => path({ type: 'LineString', coordinates: d.pts }));
    g.append('path').attr('class', 'head').attr('fill', d => colorOf(d.u)); return g; });
  // 箭头：画在本步路线终点，随缩放保持屏幕大小（rescale 里按 1 / K 缩放）
  ar.select('path.head').attr('d', 'M0,0L-11,-5.5L-11,5.5Z').each(function (d) { const n = d.pts.length, a = P(d.pts[n - 2]), b = P(d.pts[n - 1]); this.__h = [b, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI]; });
  // 本步路线淡入（不用虚线动画：线宽不随缩放变化时，虚线长度按屏幕计，与路径长度对不上）
  if (animate) ar.style('opacity', 0).transition().duration(500).style('opacity', 1);
  // 交战点
  gFight.selectAll('g').data(st.fight || [], d => d.join()).join(en => { const g = en.append('g').attr('class', 'fight'); g.append('path').attr('d', fightPath); g.append('text').attr('x', 11).attr('y', 4).attr('class', 'lbl').style('fill', 'var(--seal)').text(d => d[2] || ''); return g; });
  // 部队：在场的（含本步退出的，淡显）
  unitSel.each(function (u) { const p = S.pos[u], on = S.alive.includes(u);
    const el = d3.select(this).classed('gone', S.goneNow.has(u)).classed('unsure', !!(p && p[2] >= 3)).classed('hl', hl === u);
    // 先中断上一步未走完的位移动画，否则快速切步时已退场的部队会被动画写回图上
    if (!p || !on) { el.interrupt(); this.__p = null; el.attr('transform', 'translate(-9999,-9999)'); return; }
    const to = P(p), mv = S.moves.find(m => m.u === u);
    if (animate && mv) { const ln = document.createElementNS('http://www.w3.org/2000/svg', 'path'); ln.setAttribute('d', path({ type: 'LineString', coordinates: mv.pts })); const L = ln.getTotalLength(), node = this;
      el.transition().duration(1400).attrTween('transform', () => t => { const q = ln.getPointAtLength(t * L); node.__p = [q.x, q.y]; return `translate(${q.x},${q.y}) scale(${SC()})`; }); }
    else { el.interrupt(); this.__p = to; }
    this.__p = this.__p || to; if (!animate || !mv) this.__p = to; });
  rescale();
  if (!keep) fitTo(viewOf(st), animate ? 900 : 0);
  setTimeout(declutter, animate ? 1500 : 0);
  // 面板
  // 兵力：步里 str 可改写某部此后的兵力（如分兵之后的推算数）
  unitSel.each(function (u) { const t = this.querySelector('.str'); if (t) t.textContent = S.str[u] || UNIT.get(u).str || '数不详'; });
  const units = S.alive.filter(u => S.pos[u]);
  $('#panel').innerHTML = `<div class="kicker">${esc([st.cal, fmtAt(st.at)].filter(Boolean).join(' · '))} · 第 ${k + 1} / ${B.steps.length} 步</div>
    <h2>${esc(st.t)}</h2><p>${rich(st.d)}</p>${st.refs ? `<div class="src">依据：${esc(st.refs.join('；'))}</div>` : ''}
    <h3>本步在场的部队</h3><div class="ulist">${units.map(u => { const U = UNIT.get(u); return `<button data-u="${u}" class="${S.goneNow.has(u) ? 'gone' : ''}" title="${esc(U.cmd || '')} ${esc(U.size || '')}"><i style="background:${colorOf(u)}"></i>${esc(U.n)}</button>`; }).join('')}</div>
    ${hl && UNIT.has(hl) ? `<div class="unote">${esc(UNIT.get(hl).n)}：${esc([UNIT.get(hl).cmd && '主将 ' + UNIT.get(hl).cmd, UNIT.get(hl).size && '兵力 ' + UNIT.get(hl).size, UNIT.get(hl).note].filter(Boolean).join('；'))}</div>` : ''}
    ${k === B.steps.length - 1 && B.result ? `<h3>结局</h3><p>${rich(B.result.d)}</p>${(B.result.loss || []).map(([s, t, r]) => `<div class="side" style="border-color:var(--line)"><b>${esc(s)}</b>　${esc(t)}${r ? `<div class="l">${esc(r)}</div>` : ''}</div>`).join('')}` : ''}
    <h3>交战各方</h3>${B.campNote ? `<p class="campnote">${esc(B.campNote)}</p>` : ''}${B.sides.map(s => `<div class="side" style="border-color:${META.faction[s.fac].color}"><b>${esc(s.n)}</b>　${esc((s.cmd || []).join('、'))}<div><span class="l">史书所记：</span>${esc(s.src)}${s.ref ? `<span class="l">（${esc(s.ref)}）</span>` : ''}</div>${s.est ? `<div><span class="l">学界估计：</span>${esc(s.est)}</div>` : ''}</div>`).join('')}
    <h3>史料</h3><div class="grade">史料等级 <b>${esc(B.grade)}</b>。${esc(B.gradeNote || '')}</div>`;
  $('#panel').querySelectorAll('[data-u]').forEach(b => b.onclick = () => { hl = hl === b.dataset.u ? null : b.dataset.u; render(cur, false, true); });
  document.querySelectorAll('#steps button').forEach((b, i) => { b.classList.toggle('on', i === k); if (i === k) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  $('#prev').disabled = k === 0; $('#next').disabled = k === B.steps.length - 1;
  try { history.replaceState(null, '', `?s=${k + 1}`); } catch (e) { /* 离线 file:// 等环境不许改地址 */ }
}
// —— 图例、时间轴、按钮 ——
// 图例：先写阵营（谁和谁一边），再写兵种记号、路线确度
{ const camps = B.camps || B.sides.map(x => ({ n: x.n, sides: [x.k] }));
  const sideRow = k => { const x = B.sides.find(y => y.k === k); return `<div class="row"><i style="background:${META.faction[x.fac].color}"></i>${esc(x.n)}</div>`; };
  const nato = B.style === 'nato', sw = (t, lab) => `<div class="row"><svg width="26" height="18" viewBox="-15 -10 30 20"><rect x="-14" y="-9.5" width="28" height="19" fill="var(--muted)" stroke="var(--ink)"/>${/步/.test(t) ? '<path d="M-14,-9.5L14,9.5M-14,9.5L14,-9.5" stroke="#fff" stroke-width="1.4"/>' : ''}${/骑/.test(t) ? '<path d="M-14,9.5L14,-9.5" stroke="#fff" stroke-width="1.4"/>' : ''}${/近卫/.test(t) ? '<text y="4" font-size="10" fill="#fff" text-anchor="middle">近卫</text>' : ''}${/炮/.test(t) ? '<circle r="3.2" fill="#fff" stroke="#fff"/>' : ''}${/装/.test(t) ? '<rect x="-8.7" y="-4" width="17.4" height="8" rx="4" fill="none" stroke="#fff" stroke-width="1.4"/>' : ''}${/伞|空降/.test(t) ? '<path d="M-7,7Q-3.5,3 0,7Q3.5,3 7,7" fill="none" stroke="#fff" stroke-width="1.4"/>' : ''}${/舰/.test(t) ? '<path d="M-9.1,-0.5H9.1L5.9,5.2H-5.9ZM0,-0.5V-6.6" fill="#fff" stroke="#fff" stroke-width="1.4"/>' : ''}</svg>${lab}</div>`;
  const hasT = re => B.units.some(u => re.test(u.type || '')), ECHS = [...new Set(B.units.map(u => u.ech).filter(Boolean))];
  $('#legend').innerHTML = (camps.length < B.sides.length ? camps.map(c => `<div class="camp"><b>${esc(c.n)}</b>${c.d ? `<small>${esc(c.d)}</small>` : ''}${c.sides.map(sideRow).join('')}</div>`).join('<div class="vs">对阵</div>') : B.sides.map(x => sideRow(x.k)).join(''))
    + '<div class="lh">部队</div>'
    + (nato ? (hasT(/步/) ? sw('步', '步兵') : '') + (hasT(/骑/) ? sw('骑', '骑兵') : '') + (hasT(/近卫/) ? sw('步 近卫', '近卫步兵') : '') + (hasT(/炮/) ? sw('炮', '炮兵') : '') + (hasT(/装/) ? sw('装', '装甲兵') : '') + (hasT(/伞|空降/) ? sw('伞', '空降兵') : '') + (hasT(/舰/) ? sw('舰', '舰队、舰船') : '')
      + (ECHS.length ? `<div class="row"><span>${ECHS.map(e => `<b class="ek">${ECH[e] || ''}</b>${e}`).join('　')}（框上的记号表示规模）</span></div>` : '')
      : `<div class="row"><svg width="22" height="22" viewBox="-12 -21 28 36"><line x1="-11" y1="14" x2="-11" y2="-20" stroke="var(--ink)" stroke-width="1.6"/><path d="M-11,-20H14L10,-11.5L14,-3H-11Z" fill="var(--muted)"/></svg>旗上一字为主将，旁注部队名与兵力</div>`)
    + `<div class="row">名称下一行为兵力（史书原数或约数；带“估”字的是推算）</div>`
    + (B.lines ? `<div class="row"><svg width="26" height="10"><path d="M1,5H25" stroke="var(--ink)" stroke-width="3.4"/></svg>工事（壕沟与壁垒，位置示意）</div>` : '')
    + '<div class="lh">路线</div><div class="row"><i class="ln"></i>史料明载</div><div class="row"><i class="ln c2"></i>据史料推定</div><div class="row"><i class="ln c3"></i>示意（经由不详）</div>'
    + `<div class="row"><svg width="16" height="16" viewBox="-9 -9 18 18"><path d="${fightPath}" fill="var(--seal)"/></svg>交战</div>`
    + (B.steps.some(x => x.occ) ? `<div class="row"><svg width="22" height="16" viewBox="0 0 22 16"><defs><pattern id="lg-h" patternUnits="userSpaceOnUse" width="6" height="6"><path d="M-1,1 l2,-2 M0,6 l6,-6 M5,7 l2,-2" stroke="var(--ink)" stroke-width="1.4"/></pattern></defs><rect x="1" y="1" width="20" height="14" fill="url(#lg-h)" stroke="var(--ink)" stroke-dasharray="3 2"/></svg>斜线：被一方攻占或控制的对方地方（颜色为占领方）</div>` : '')
    + `<div class="row note">淡色地块为开战时各方疆域，取自《${esc(META.volBrand)}》卷</div>`;
  if (innerWidth < 700) $('.legend').open = false; }
$('#steps').innerHTML = B.steps.map((st, i) => `<button data-i="${i}"><small>${esc(st.cal || fmtAt(st.at))}</small><span>${esc(st.t)}</span></button>`).join('');
$('#steps').onclick = e => { const b = e.target.closest('button'); if (b) { stop(); render(+b.dataset.i, true); } };
$('#prev').onclick = () => { stop(); cur > 0 && render(cur - 1, false); };
$('#next').onclick = () => { stop(); cur < B.steps.length - 1 && render(cur + 1, true); };
const stop = () => { if (playing) { clearInterval(playing); playing = null; $('#play').textContent = '播放'; } };
$('#play').onclick = () => { if (playing) return stop(); if (cur === B.steps.length - 1) render(0, false);
  $('#play').textContent = '暂停'; playing = setInterval(() => { if (cur >= B.steps.length - 1) return stop(); render(cur + 1, true); }, 4200); };
document.addEventListener('keydown', e => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowRight') $('#next').click(); if (e.key === 'ArrowLeft') $('#prev').click(); if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); $('#play').click(); } });
$('#zin').onclick = () => svg.transition().duration(300).call(zoom.scaleBy, 1.6);
$('#zout').onclick = () => svg.transition().duration(300).call(zoom.scaleBy, 1 / 1.6);
$('#zhome').onclick = () => fitTo(viewOf(B.steps[cur]), 500);
$('#volLink').href = META.evUrl; $('#volLink').textContent = `回到卷《${META.volBrand}》`;
const s0 = (parseInt(new URLSearchParams(location.search).get('s'), 10) || 1) - 1;
render(Math.max(0, Math.min(B.steps.length - 1, s0)), false);
