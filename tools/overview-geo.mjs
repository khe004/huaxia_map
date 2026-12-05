// 目录页“疆域总览”用的简化底图：把 basemaps/china/units.topo.json 的地级拼块按底图投影（与引擎相同）投到平面，
// 逐条公共边（arc）做 Douglas–Peucker 简化（相邻拼块共用同一条边，简化后仍严丝合缝），输出 SVG 路径到 basemaps/china/overview.json（入库）。
// 拼块的顺序、多块拆分与 tools/land.js 的 units() 完全一致（合集构建时按序号对应各卷的归属）。
// 用法：node tools/overview-geo.mjs [底图包名，默认 china]（在 tools/ 下 npm i 之后；底图改了重跑）
import { readFileSync, writeFileSync } from 'fs';
import * as d3 from 'd3-geo';

// 底图包名：第一个参数，默认 china
const R = new URL(`../basemaps/${process.argv[2] || 'china'}/`, import.meta.url);
const T = JSON.parse(readFileSync(new URL('units.topo.json', R), 'utf8'));
const BM = JSON.parse(readFileSync(new URL('basemap.json', R), 'utf8'));
const PJ = BM.projection, [W, H] = BM.size;
const proj = ({ conicEqualArea: d3.geoConicEqualArea, conicConformal: d3.geoConicConformal, mercator: d3.geoMercator, equirectangular: d3.geoEquirectangular, equalEarth: d3.geoEqualEarth, miller: (() => { const r = (l, p) => [l, 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * p))]; r.invert = (x, y) => [x, 2.5 * Math.atan(Math.exp(0.8 * y)) - 0.625 * Math.PI]; return () => d3.geoProjection(r); })() })[PJ.type]().rotate(PJ.rotate || [0, 0]);
if (PJ.parallels) proj.parallels(PJ.parallels);
proj.fitExtent(PJ.fitPadding, { type: 'MultiPoint', coordinates: PJ.fitPoints });

const TOL = 0.9;  // 简化容差（像素，地图宽 1000）
const [sx, sy] = T.transform.scale, [tx, ty] = T.transform.translate;
const dp = (pts, tol) => {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  // 首尾重合的闭合边（海岛、飞地）先在离起点最远处断开，否则基线退化成一点，整条边被删光
  const n = pts.length - 1, [x0, y0] = pts[0], closed = Math.hypot(pts[n][0] - x0, pts[n][1] - y0) < 1e-9;
  let st = [[0, n]];
  if (closed) { let m = 1, md = -1; for (let i = 1; i < n; i++) { const d = Math.hypot(pts[i][0] - x0, pts[i][1] - y0); if (d > md) { md = d; m = i; } } keep[m] = 1; st = [[0, m], [m, n]]; }
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * (pts[i][0] - x1) - dx * (pts[i][1] - y1)) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
};
const raw = T.arcs.map(a => { let x = 0, y = 0; return a.map(([ddx, ddy]) => { x += ddx; y += ddy; return proj([x * sx + tx, y * sy + ty]); }); });
const arcs = raw.map(a => dp(a, TOL));
const r1 = v => Math.round(v * 10) / 10;
const ringPts = (r, A) => r.flatMap((i, k) => { const a = i < 0 ? A[~i].slice().reverse() : A[i]; return k ? a.slice(1) : a; });
// 简化后退化的小岛（如马尔代夫的环礁）改用未简化的边，免得在总览里消失
const ringD = r => { let pts = ringPts(r, arcs); if (pts.length < 4) pts = ringPts(r, raw);
  return pts.length < 4 ? '' : 'M' + pts.map(p => r1(p[0]) + ',' + r1(p[1])).join('L') + 'Z'; };
const polyD = p => p.map(ringD).join('');
// 质心（投影平面，外环减内环），供总览的势力标签取位置
const cent = (ps, A0 = arcs) => { let A = 0, X = 0, Y = 0;
  for (const p of ps) for (const [k, rr] of p.entries()) { const pts = rr.flatMap((i, j) => { const a = i < 0 ? A0[~i].slice().reverse() : A0[i]; return j ? a.slice(1) : a; }), sg = k ? -1 : 1;
    for (let i = 0; i + 1 < pts.length; i++) { const c = pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]; A += sg * c; X += sg * (pts[i][0] + pts[i + 1][0]) * c; Y += sg * (pts[i][1] + pts[i + 1][1]) * c; } }
  return A ? [r1(X / (3 * A)), r1(Y / (3 * A)), Math.round(Math.abs(A) / 2)] : A0 === arcs ? cent(ps, raw) : [0, 0, 0]; };
// 跨过投影反子午线的块（如 world 底图里的格陵兰、各底图周边陆地里的俄罗斯东端）：逐点投影会横贯整张图，
// 这些块改用带反子午线裁切的 d3.geoPath 画，面积与质心也按裁切后的路径算（不再与邻块共用简化后的边，只是极少数）
const torn = ps => ps.some(p => p.some(rr => { const pts = ringPts(rr, raw); return pts.some((q, i) => i && Math.abs(q[0] - pts[i - 1][0]) > W * 0.4); }));
const LL = T.arcs.map(a => { let x = 0, y = 0; return a.map(([ddx, ddy]) => { x += ddx; y += ddy; return [x * sx + tx, y * sy + ty]; }); });
const gp = d3.geoPath(proj.precision(0.3)), poly = ps => ({ type: 'MultiPolygon', coordinates: ps.map(p => p.map(rr => ringPts(rr, LL))) });
const rdD = d => (d || '').replace(/-?\d+\.?\d*(e-?\d+)?/g, v => String(r1(+v)));
// 质心取球面质心再投影：被反子午线切成左右两片的块（格陵兰）按平面平均会落到两片之间的别国境内
const geoUnit = ps => { const g = poly(ps), sc = proj(d3.geoCentroid(g)), c = sc && isFinite(sc[0]) ? sc : gp.centroid(g); return { d: rdD(gp(g)), c: [r1(c[0]), r1(c[1]), Math.round(gp.area(g))] }; };
// 与 tools/land.js 的 units() 同序：MultiPolygon 拆块（属性 w 的整块），无几何的跳过
const units = T.objects.units.geometries.flatMap(g => {
  const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
  const one = ps => (torn(ps) ? geoUnit(ps) : { d: ps.map(polyD).join(''), c: cent(ps) });
  return g.properties.w ? [one(polys)] : polys.map(p => one([p]));
});
const nb = (T.objects.nb ? T.objects.nb.geometries : []).flatMap(g => g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []).map(p => (torn([p]) ? geoUnit([p]).d : polyD(p))).join('');
// 总览地图的取景（viewBox）：basemap.json 的 overviewView（[x, y, 宽, 高]）；没有写的用页面的默认值
const vb = BM.overviewView ? { vb: BM.overviewView.join(' ') } : {};
writeFileSync(new URL('overview.json', R), JSON.stringify({ w: W, h: H, ...vb, units: units.map(u => u.d), c: units.map(u => u.c), nb }));
console.log('overview.json', units.length, '拼块', Math.round(JSON.stringify({ units, nb }).length / 1024), 'KB');
