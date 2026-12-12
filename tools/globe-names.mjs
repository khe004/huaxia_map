// 用法：node tools/globe-names.mjs [最小重合比例，默认 0.4]
// 寰宇页“双色”排查：同一时刻、同一块地，两卷（不同合集的同期卷，或同一合集前后相接的两卷在交接时刻）各画了一个有名势力、名字却不同（按 engine/globe.html 的 ALIAS 归并后），
// 而且两者大面积重合（重合格数 ÷ 较小一方格数 ≥ 比例）——多半是同一势力两套叫法，寰宇页上会一地两色、跨卷改名。
// 也会列出疆界画法不同（如一卷把费尔干纳单列、另一卷归喀喇汗）的情形，需要逐条判断。不标名的势力（hideLabel）不比：寰宇页让它们垫在有名势力之下。
// 按 0.25° 经纬格栅格化各底图拼块与周边陆地（nb），只用 node 自带模块；每卷取 25 个左右的年份抽样，全部跑完约一两分钟。
import { readFileSync } from 'node:fs';
import { globeData } from '../engine/globe.mjs';
const REPO = new URL('../', import.meta.url), rf = f => readFileSync(new URL(f, REPO), 'utf8');
const MIN = +(process.argv[2] || 0.4), RES = 0.25, LAT0 = -60, NX = 360 / RES, NY = (85 - LAT0) / RES;
const GJ = JSON.parse(rf('globe.json'));
const SERIES = GJ.series.map(S => ({ ...S, books: JSON.parse(rf(`${S.dir}series.json`)).books }));
const D = globeData(SERIES), V = D.vols, SN = D.series.map(s => s.name.replace(/舆图$/, ''));
const ALIAS = eval('(' + rf('engine/globe.html').match(/const ALIAS = (\{[\s\S]*?\});/)[1].replace(/\/\/.*/g, '') + ')');
const canon = n => ALIAS[n] || n;
// 底图栅格：每格记拼块序号（与 land.js、各卷 assign 同一拆法）与 nb 序号
function fill(grid, polys, val) {
  // 跨过 180° 经线、写成经度大于 180 的拼块（大洋洲底图 dayang 东经 180° 以东诸岛）：平移 360° 再填一遍
  if (polys.some(p => p.some(r => r.some(c => c[0] > 180)))) fill(grid, polys.map(p => p.map(r => r.map(c => [c[0] - 360, c[1]]))), val);
  for (const p of polys) {
    const edges = []; let y0 = 1e9, y1 = -1e9;
    for (const r of p) for (let i = 0; i + 1 < r.length; i++) { edges.push([r[i], r[i + 1]]); y0 = Math.min(y0, r[i][1]); y1 = Math.max(y1, r[i][1]); }
    for (let row = Math.max(0, Math.ceil((y0 - LAT0) / RES - 0.5)); row <= Math.min(NY - 1, Math.floor((y1 - LAT0) / RES - 0.5)); row++) {
      const y = LAT0 + (row + 0.5) * RES, xs = [];
      for (const [a, b] of edges) if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] + 180) / RES - 0.5)); c <= Math.min(NX - 1, Math.floor((xs[k + 1] + 180) / RES - 0.5)); c++) grid[row * NX + c] = val;
    }
  }
}
const G = D.topo.map(T => {
  const [sx, sy] = T.transform.scale, [tx, ty] = T.transform.translate;
  const arcs = T.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
  const ring = r => r.flatMap((i, k) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return k ? a.slice(1) : a; });
  const polys = g => (g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []);
  const u = new Int32Array(NX * NY).fill(-1), nb = new Int32Array(NX * NY).fill(-1); let ui = 0;
  for (const g of T.objects.units.geometries) { const P = polys(g); if (!P.length) { if (g.properties.w) ui++; continue; }
    if (g.properties.w) fill(u, P.map(p => p.map(ring)), ui++); else for (const p of P) fill(u, [p.map(ring)], ui++); }
  (T.objects.nb ? T.objects.nb.geometries : []).forEach((g, k) => fill(nb, polys(g).map(p => p.map(ring)), k));
  return { u, nb };
});
const at = (arr, t) => { let v = arr[0][1]; for (const [k, x] of arr) { if (k <= t + 1e-9) v = x; else break; } return v; };
const VC = V.map(v => { const g = G[v.bm], o = new Map(v.outer.map(([k, s]) => [k, s])), C = { cu: [], uu: [], cn: [], nn: [] };
  for (let c = 0; c < NX * NY; c++) { const u = g.u[c]; if (u >= 0 && v.assign[u] >= 0) { C.cu.push(c); C.uu.push(v.assign[u]); } else if (u < 0 && o.has(g.nb[c])) { C.cn.push(c); C.nn.push(o.get(g.nb[c])); } }
  return C; });
function cells(vi, t) {
  const v = V[vi], C = VC[vi], st = [], out = new Map();
  for (let j = 0; j < v.snaps.length; j++) { const [ts, set] = v.snaps[j]; if (j > 0 && ts > t + 1e-9) break; for (const f in set) for (const i of set[f]) st[i] = f; }
  const lab = fk => { const F = v.fac[fk]; if (!F || F[2]) return null; const n = at(F[0], t); return n ? canon(n) + '#' + fk : null; };
  C.cn.forEach((c, k) => { let fk = null; for (const [t0, g] of C.nn[k]) if (t0 <= t + 1e-9) fk = g; const l = fk && lab(fk); if (l) out.set(c, l); });
  C.cu.forEach((c, k) => { const fk = st[C.uu[k]], l = fk && fk !== 'x' && lab(fk); if (l) out.set(c, l); else out.delete(c); });
  return out;
}
const R = new Map();
function cmp(a, b, ta, tb, y) {
  const ca = cells(a, ta), cb = cells(b, tb), na = new Map(), nb = new Map(), ov = new Map();
  for (const l of ca.values()) na.set(l, (na.get(l) || 0) + 1); for (const l of cb.values()) nb.set(l, (nb.get(l) || 0) + 1);
  for (const [c, la] of ca) { const lb = cb.get(c); if (lb) ov.set(la + '\u0001' + lb, (ov.get(la + '\u0001' + lb) || 0) + 1); }
  for (const [k, n] of ov) { const [la, lb] = k.split('\u0001'), [nA, fA] = la.split('#'), [nB, fB] = lb.split('#'); if (nA === nB) continue;
    const f = n / Math.min(na.get(la), nb.get(lb)); if (f < MIN || n < 40) continue;
    const key = `${SN[V[a].s]}「${nA}」× ${SN[V[b].s]}「${nB}」`, o = R.get(key) || { f: 0, ys: new Set(), w: new Set() };
    o.f = Math.max(o.f, f); o.ys.add(y); o.w.add(`${V[a].id}:${fA} / ${V[b].id}:${fB}`); R.set(key, o); }
}
const yr = v => [Math.floor(v.t0), Math.floor(v.t1)];
for (let a = 0; a < V.length; a++) for (let b = a + 1; b < V.length; b++) {
  const A = V[a], B = V[b];
  if (A.s === B.s) { const [e, l] = A.t0 <= B.t0 ? [a, b] : [b, a]; if (Math.abs(V[l].t0 - V[e].t1) <= 3) cmp(e, l, Math.min(V[e].t1, V[l].t0), V[l].t0 + 0.01, Math.floor(V[l].t0)); continue; }
  const y0 = Math.max(yr(A)[0], yr(B)[0]), y1 = Math.min(yr(A)[1], yr(B)[1]); if (y0 > y1) continue;
  const ys = new Set([y0, y1]); for (let y = y0; y <= y1; y += Math.max(1, Math.round((y1 - y0) / 25))) ys.add(y);
  for (const v of [A, B]) for (const [ts] of v.snaps) { const y = Math.floor(ts); if (y >= y0 && y <= y1) ys.add(y); }
  for (const y of ys) cmp(a, b, y + 0.5, y + 0.5, y);
}
const rows = [...R].map(([k, o]) => ({ k, ...o, y0: Math.min(...o.ys), y1: Math.max(...o.ys) })).sort((p, q) => q.f * Math.sqrt(q.ys.size) - p.f * Math.sqrt(p.ys.size));
for (const r of rows) console.log(`${r.f.toFixed(2)}  ${r.y0}~${r.y1}  ${r.k}  ${[...r.w].slice(0, 2).join('，')}`);
console.log(`共 ${rows.length} 对`);
