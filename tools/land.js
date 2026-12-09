// 与引擎一致的“地块 → 种子点”归属，供 seam.js、snapev.js、legendname.js 使用（不依赖第三方包）：
// 按 BOOK.scope 挑出现代地级拼块，UNIT_OVERRIDES 指定的归指定种子，其余归质心最近的种子点（经度差乘 cos 纬度）。
// 质心按经纬度平面计算，与引擎的球面质心在极个别边界拼块上可能不同；以 noland.js（无头 Chrome 跑引擎）为准。
const fs = require('fs'), path = require('path');
const { REPO } = require('./root.js');
// 各底图包的拼块，按 BOOK.basemap 取（默认 china）
const CACHE = {};
function units(bm = 'china') {
  if (CACHE[bm]) return CACHE[bm];
  const T = JSON.parse(fs.readFileSync(`${REPO}/basemaps/${bm}/units.topo.json`, 'utf8')), [sx, sy] = T.transform.scale, [tx, ty] = T.transform.translate;
  const arcs = T.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
  const ring = r => r.flatMap((i, k) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return k ? a.slice(1) : a; });
  // 每个拼块（多块的拆开，与引擎一致）：名称、省区、质心
  const UNITS = T.objects.units.geometries.flatMap(g => {
    const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
    // 各块的质心（外环减内环）；属性 w 的拼块整块归属（与引擎一致），各块合起来算一个质心
    const cent = ps => {
      let A = 0, X = 0, Y = 0;
      for (const p of ps) for (const [k, rr] of p.entries()) { const r = ring(rr), sg = k ? -1 : 1;
        for (let i = 0; i + 1 < r.length; i++) { const c = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; A += sg * c; X += sg * (r[i][0] + r[i + 1][0]) * c; Y += sg * (r[i][1] + r[i + 1][1]) * c; } }
      // 5° 经纬格（序号 y * 72 + x）：外环顶点所在的格，加格心落在外环内的格；寰宇地球页按它判断焦点是否落在卷的覆盖范围内
      const cells = () => { const S = new Set(), ix = (lo, la) => Math.min(35, Math.max(0, Math.floor((la + 90) / 5))) * 72 + (Math.floor((lo + 180) / 5) % 72 + 72) % 72;
        for (const p of ps) { const r = ring(p[0]); let x0 = 180, x1 = -180, y0 = 90, y1 = -90;
          for (const [lo, la] of r) { S.add(ix(lo, la)); x0 = Math.min(x0, lo); x1 = Math.max(x1, lo); y0 = Math.min(y0, la); y1 = Math.max(y1, la); }
          for (let cy = Math.floor((y0 + 90) / 5); cy * 5 - 90 < y1; cy++) for (let cx = Math.floor((x0 + 180) / 5); cx * 5 - 180 < x1; cx++) {
            const px = cx * 5 - 177.5, py = cy * 5 - 87.5; if (px < x0 || px > x1 || py < y0 || py > y1) continue;
            let inn = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inn = !inn; }
            if (inn) S.add(cy * 72 + (cx % 72 + 72) % 72);
          } }
        return S; };
      return { n: g.properties.n, p: g.properties.p, s: g.properties.s, c: A ? [X / (3 * A), Y / (3 * A)] : ring(ps[0][0])[0], cells };
    };
    return g.properties.w ? [cent(polys)] : polys.map(p => cent([p]));
  });
  return (CACHE[bm] = UNITS);
}
// X：书的 { BOOK, SEEDS_RAW, UNIT_OVERRIDES }；返回 { seeds, assign: [{ n, p, j, i }], hasLand: Set(种子序号) }，i 为拼块在 units() 中的序号
function land(X) {
  const seeds = X.SEEDS_RAW.split(/\s{2,}|\n+/).map(s => s.trim()).filter(Boolean).map(s => { const [z, n, c] = s.split('|'); const [lon, lat] = c.split(',').map(Number); return { z, n, lon, lat }; });
  const by = new Map(); seeds.forEach((s, i) => by.set(s.n, i));
  const SC = X.BOOK.scope || {}, O = X.UNIT_OVERRIDES || {};
  const inScope = u => (SC.provinces || []).includes(u.p) || ((SC.partial || {})[u.p] ? SC.partial[u.p].includes(u.n) : (SC.minLat || {})[u.p] != null && u.c[1] >= SC.minLat[u.p]);
  const assign = units(X.BOOK.basemap).map((u, i) => ({ ...u, i })).filter(inScope).map(u => {
    // 「国家/区名」的键优先于只写区名（与引擎一致，用于不同国家的同名一级区）
    const o = O[u.p + '/' + u.n] ?? O[u.n] ?? (u.s ? O['@' + u.p + '/' + u.s] ?? O['@' + u.s] : undefined);
    // 值是用空格隔开的几个种子点名时，在这几个里取最近的（与引擎一致）
    const cand = o != null && o.includes(' ') ? o.split(/\s+/).filter(n => by.has(n)).map(n => by.get(n)) : null;
    let j = o != null && !cand && by.has(o) ? by.get(o) : -1;
    if (j < 0) { let bd = Infinity; (cand && cand.length ? cand : seeds.map((_, i) => i)).forEach(i => { const s = seeds[i], dx = (((s.lon - u.c[0]) % 360 + 540) % 360 - 180) * Math.cos(u.c[1] * Math.PI / 180), dy = s.lat - u.c[1], d = dx * dx + dy * dy; if (d < bd) { bd = d; j = i; } }); }
    return { n: u.n, p: u.p, s: u.s, j, i: u.i };
  });
  return { seeds, assign, hasLand: new Set(assign.map(a => a.j)) };
}
// 某一时刻（年 + (月 − 1) / 12）各种子点所属的势力键：与引擎一致，第一条快照是开局形势，不论写的是几月都从卷首生效
// X 另需 SNAPSHOTS；记号：* 全部、@州 某州全部种子、#势力 当前属该势力的种子、种子名
function stateAt(X, t) {
  const { seeds } = land(X), by = new Map(); seeds.forEach((s, i) => by.set(s.n, i));
  const cur = seeds.map(s => (s.z === 'x' ? 'x' : X.BOOK.baseFaction));
  for (const [j, [y, m, list]] of X.SNAPSHOTS.entries()) {
    if (j > 0 && y + (m - 1) / 12 > t + 1e-9) break;
    for (const [f, tok] of list) for (const k of tok.split(/\s+/).filter(Boolean)) {
      let idx = [];
      if (k === '*') seeds.forEach((s, i) => s.z !== 'x' && idx.push(i));
      else if (k[0] === '@') seeds.forEach((s, i) => s.z === k.slice(1) && idx.push(i));
      else if (k[0] === '#') cur.forEach((g, i) => g === k.slice(1) && idx.push(i));
      else if (by.has(k)) idx = [by.get(k)];
      idx.forEach(i => { cur[i] = f; });
    }
  }
  return cur;
}
module.exports = { land, stateAt, units };
