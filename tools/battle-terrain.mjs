// 战役页的细部地形与水道：node tools/battle-terrain.mjs <战役> [瓦片缓存目录，默认 /tmp/terrarium]
// 读 battles/<战役>/battle.js 的 BATTLE.hires（[{ bbox: [西, 南, 东, 北], z }]），对每一块：
//   1. 下载 AWS Terrarium 高程瓦片（z 级）；
//   2. 用 tools/terrain.js 按底图包的同一投影渲染 base（山体阴影 + 高程着色）与 relief（中性明暗）两层，
//      存为 battles/<战役>/terrain-<序号>.webp、relief-<序号>.webp，ext（底图坐标）记入 battles/<战役>/terrain.json；
//   3. 由同一份高程算水流（填洼 + D8 流向 + 汇流累积），汇流面积超过阈值的格子连成水道线，
//      存为 battles/<战役>/streams.json（[{ a: 汇流面积 km², p: [[经度, 纬度], …] }]）。水道只示意地形，古今河道不同处由战役数据的 waters 另画。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(new URL('./package.json', import.meta.url));
const { PNG } = require('pngjs'), d3 = require('d3-geo');
const [id, cache = '/tmp/terrarium'] = process.argv.slice(2);
const REPO = new URL('../', import.meta.url), dir = new URL(`battles/${id}/`, REPO);
const c = {}; vm.createContext(c); vm.runInContext(readFileSync(new URL('battle.js', dir), 'utf8') + ';this.B = BATTLE;', c);
const B = c.B, BM = JSON.parse(readFileSync(new URL(`basemaps/${B.basemap}/basemap.json`, REPO), 'utf8')), PJ = BM.projection;
const proj = ({ conicEqualArea: d3.geoConicEqualArea, mercator: d3.geoMercator, equirectangular: d3.geoEquirectangular, miller: (() => { const r = (l, p) => [l, 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * p))]; r.invert = (x, y) => [x, 2.5 * Math.atan(Math.exp(0.8 * y)) - 0.625 * Math.PI]; return () => d3.geoProjection(r); })() })[PJ.type]().rotate(PJ.rotate || [0, 0]);
proj.fitExtent(PJ.fitPadding, { type: 'MultiPoint', coordinates: PJ.fitPoints });
mkdirSync(cache, { recursive: true });
const tx = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), ty = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
const meta = [], streams = [];
for (const [k, h] of B.hires.entries()) {
  const [w, s, e, n] = h.bbox, z = h.z;
  // 后一块（更细）的范围内，前面各块算出的水道让给后一块：把落在其中的点切掉
  { const inside = ([x, y]) => x > w && x < e && y > s && y < n, kept = [];
    for (const st of streams.splice(0)) { let run = []; for (const q of st.p) { if (inside(q)) { if (run.length >= 2) kept.push({ a: st.a, p: run }); run = []; } else run.push(q); } if (run.length >= 2) kept.push({ a: st.a, p: run }); }
    streams.push(...kept); }
  const X0 = tx(w, z), X1 = tx(e, z), Y0 = ty(n, z), Y1 = ty(s, z);
  for (let x = X0; x <= X1; x++) for (let y = Y0; y <= Y1; y++) {
    const f = `${cache}/${z}_${x}_${y}.png`;
    if (!existsSync(f)) execFileSync('curl', ['-sf', '--retry', '3', '-o', f, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`]);
  }
  // 底图坐标范围：四角投影后的外接框
  const pts = [[w, s], [w, n], [e, s], [e, n], [(w + e) / 2, n], [(w + e) / 2, s]].map(p => proj(p));
  const ext = [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))].map(v => +v.toFixed(2));
  // 每单位像素数：使输出宽约 h.px（默认 2400）像素
  const sc = +((h.px || 2400) / (ext[2] - ext[0])).toFixed(2), feather = +((ext[2] - ext[0]) * 0.12).toFixed(2);
  const cfg = { z, tiles: [X0, X1, Y0, Y1], ext, sc, feather, zf: h.zf || (z >= 12 ? 1.6 : 2.6) };
  const tjs = new URL('tools/terrain.js', REPO).pathname;
  execFileSync('node', [tjs, cache, new URL(`terrain-${k}.webp`, dir).pathname, JSON.stringify(cfg), B.basemap], { stdio: 'inherit' });
  execFileSync('node', [tjs, cache, new URL(`relief-${k}.webp`, dir).pathname, JSON.stringify({ ...cfg, mode: 'shade' }), B.basemap], { stdio: 'inherit' });
  meta.push({ base: `terrain-${k}.webp`, relief: `relief-${k}.webp`, ext });
  // —— 水流 ——
  const TW = (X1 - X0 + 1) * 256, TH = (Y1 - Y0 + 1) * 256, E = new Float32Array(TW * TH).fill(NaN);
  for (let x = X0; x <= X1; x++) for (let y = Y0; y <= Y1; y++) {
    const p = PNG.sync.read(readFileSync(`${cache}/${z}_${x}_${y}.png`));
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const q = (j * 256 + i) * 4; E[((y - Y0) * 256 + j) * TW + (x - X0) * 256 + i] = p.data[q] * 256 + p.data[q + 1] + p.data[q + 2] / 256 - 32768; }
  }
  const N = TW * TH, filled = new Float32Array(N), dirTo = new Int32Array(N).fill(-1), order = new Int32Array(N), seen = new Uint8Array(N);
  // 优先队列（二叉堆）填洼：从边缘与海面（高程 ≤ 0）开始，按高程由低到高向内淹，每格流向把它淹到的那一格
  const hv = new Float64Array(N + 8), hi = new Int32Array(N + 8); let hn = 0;
  const push = (v, i) => { let k2 = hn++; while (k2 > 0) { const pa = (k2 - 1) >> 1; if (hv[pa] <= v) break; hv[k2] = hv[pa]; hi[k2] = hi[pa]; k2 = pa; } hv[k2] = v; hi[k2] = i; };
  const pop = () => { const r = hi[0], v = hv[--hn], ii = hi[hn]; let k2 = 0; for (;;) { let ch = 2 * k2 + 1; if (ch >= hn) break; if (ch + 1 < hn && hv[ch + 1] < hv[ch]) ch++; if (hv[ch] >= v) break; hv[k2] = hv[ch]; hi[k2] = hi[ch]; k2 = ch; } hv[k2] = v; hi[k2] = ii; return r; };
  for (let i = 0; i < N; i++) { const x = i % TW, y = (i / TW) | 0; if (x === 0 || y === 0 || x === TW - 1 || y === TH - 1 || !(E[i] > 0)) { seen[i] = 1; filled[i] = E[i] > 0 ? E[i] : 0; push(filled[i], i); } }
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let on = 0;
  while (hn) { const i = pop(); order[on++] = i; const x = i % TW, y = (i / TW) | 0;
    for (const [dx, dy] of D8) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= TW || yy >= TH) continue; const j = yy * TW + xx; if (seen[j]) continue;
      seen[j] = 1; filled[j] = Math.max(E[j], filled[i] + 1e-3); dirTo[j] = i; push(filled[j], j); } }
  // 汇流累积：按淹没顺序倒序把每格的面积加给下游
  const lat0 = (y) => { const n2 = Math.PI - 2 * Math.PI * (Y0 * 256 + y + 0.5) / (256 * 2 ** z); return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n2) - Math.exp(-n2))); };
  const lonOf = x => (X0 * 256 + x + 0.5) / (256 * 2 ** z) * 360 - 180;
  const cellKm2 = y => { const m = 40075.016 * Math.cos(lat0(y) * Math.PI / 180) / (256 * 2 ** z); return m * m; };
  const acc = new Float32Array(N); for (let i = 0; i < N; i++) acc[i] = cellKm2((i / TW) | 0);
  for (let k2 = on - 1; k2 >= 0; k2--) { const i = order[k2]; if (dirTo[i] >= 0) acc[dirTo[i]] += acc[i]; }
  // 水道：汇流面积 ≥ 阈值、且在 bbox 内、陆地上的格子；从上游端沿流向追到已追过的格子或出界
  const TH0 = h.minArea || 60, used = new Uint8Array(N), inB = i => { const lo = lonOf(i % TW), la = lat0((i / TW) | 0); return lo >= w && lo <= e && la >= s && la <= n && E[i] > 0; };
  const isCh = i => acc[i] >= TH0 && inB(i);
  const heads = []; for (let i = 0; i < N; i++) if (isCh(i)) heads.push(i);
  heads.sort((a, b) => acc[a] - acc[b]);
  for (const h0 of heads) { if (used[h0]) continue; const line = []; let i = h0, aMax = 0;
    while (i >= 0 && isCh(i)) { line.push([+lonOf(i % TW).toFixed(4), +lat0((i / TW) | 0).toFixed(4)]); aMax = acc[i]; if (used[i]) break; used[i] = 1; i = dirTo[i]; }
    if (line.length >= 4) streams.push({ a: Math.round(aMax), p: line });
  }
}
// 抽稀：相邻点距离小于一格半的略去（首尾保留），再做一次三点平滑
for (const s of streams) { const p = s.p, out = [p[0]]; for (let i = 1; i < p.length - 1; i++) { const q = out[out.length - 1]; if (Math.hypot(p[i][0] - q[0], p[i][1] - q[1]) > 0.004) out.push(p[i]); } out.push(p[p.length - 1]);
  s.p = out.map((q, i) => (i && i < out.length - 1 ? [+((out[i - 1][0] + 2 * q[0] + out[i + 1][0]) / 4).toFixed(4), +((out[i - 1][1] + 2 * q[1] + out[i + 1][1]) / 4).toFixed(4)] : q)); }
writeFileSync(new URL('terrain.json', dir), JSON.stringify(meta, null, 1) + '\n');
writeFileSync(new URL('streams.json', dir), JSON.stringify(streams) + '\n');
console.log(`${streams.length} 条水道，${streams.reduce((n, s) => n + s.p.length, 0)} 点`);
