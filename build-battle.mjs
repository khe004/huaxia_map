// 战役页：node build-battle.mjs [战役…]，不写时构建 battles/ 下全部战役，输出 dist/series/battles/<战役>/index.html 与目录页 dist/series/battles/index.html（Pages 上即 /huaxia_map/battles/）。
// 战役数据写在 battles/<战役>/battle.js（格式见 ENGINE.md「战役页」）；底图、地形取所挂的卷所用的底图包，
// 开战时各方的疆域按该卷的快照（tools/land.js，与卷页同一归属规则）淡色画出；细部地形与水道由 tools/battle-terrain.mjs 预先生成。
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { land, stateAt } = require('./tools/land.js');
const R = new URL('./', import.meta.url), rd = f => readFileSync(new URL(f, R), 'utf8');
const PAGES = 'https://khe004.github.io/huaxia_map/';
const all = readdirSync(new URL('battles/', R)).filter(d => existsSync(new URL(`battles/${d}/battle.js`, R)));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : all;
const inScript = s => s.replace(/<\/(script)/gi, '<\\/$1');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const parseAt = s => { const m = String(s).match(/^(-?\d+)-(\d+(?:\.\d+)?)(?:-(\d+))?(?:T(\d+):(\d+))?$/); if (!m) return null;
  return { y: +m[1], mo: +m[2], d: m[3] ? +m[3] : null, h: m[4] ? +m[4] + m[5] / 60 : null }; };
const index = [];
for (const id of ids) {
  const src = rd(`battles/${id}/battle.js`), c = {}; vm.createContext(c); vm.runInContext(src + ';this.B = BATTLE;', c);
  const B = c.B, problems = [];
  // 所挂的卷：书的数据（势力、种子、快照、城邑、人物、事件）
  const root = B.series ? B.series.replace(/\/?$/, '/') : '';
  const bc = {}; vm.createContext(bc);
  vm.runInContext(rd(`${root}books/${B.vol}/book.js`) + ';this.X = { BOOK, FACTIONS, SEEDS_RAW, SNAPSHOTS, EVENTS, PEOPLE_RAW, UNIT_OVERRIDES: typeof UNIT_OVERRIDES === "undefined" ? {} : UNIT_OVERRIDES, CITIES: typeof CITIES === "undefined" ? [] : CITIES };', bc);
  const X = bc.X, SER = JSON.parse(rd(`${root}series.json`)), out0 = SER.out || 'series';
  if (X.BOOK.basemap !== B.basemap) problems.push(`basemap「${B.basemap}」与卷「${B.vol}」的底图「${X.BOOK.basemap}」不同`);
  const ev = X.EVENTS.find(e => e.t === B.ev); if (!ev) problems.push(`卷「${B.vol}」没有事件「${B.ev}」`);
  // 校验：部队的所属、主将，各步的时刻、部队键
  const sides = new Map(B.sides.map(s => [s.k, s])), units = new Map(B.units.map(u => [u.id, u]));
  const people = new Set(X.PEOPLE_RAW.map(p => p[0]));
  B.sides.forEach(s => { X.FACTIONS[s.fac] || problems.push(`一方「${s.n}」的势力「${s.fac}」不在卷的 FACTIONS 中`); (s.cmd || []).forEach(n => people.has(n) || problems.push(`主将「${n}」不在卷的人物表中（只作文字显示）`)); });
  B.units.forEach(u => sides.has(u.s) || problems.push(`部队「${u.n}」的所属「${u.s}」未定义`));
  let last = -Infinity; const placed = new Set();
  B.steps.forEach((st, i) => { const a = parseAt(st.at); if (!a) return problems.push(`第 ${i + 1} 步的时刻「${st.at}」写法不对`);
    const t = a.y * 10000 + a.mo * 100 + (a.d || 0) + (a.h || 0) / 100; if (t < last) problems.push(`第 ${i + 1} 步「${st.t}」的时刻早于上一步`); last = t;
    for (const k of ['pos', 'move', 'from']) for (const u of Object.keys(st[k] || {})) units.has(u) || problems.push(`第 ${i + 1} 步「${st.t}」的 ${k} 有未定义的部队「${u}」`);
    for (const u of Object.keys(st.move || {})) if (!placed.has(u) && !(st.from || {})[u]) problems.push(`第 ${i + 1} 步「${st.t}」移动的部队「${u}」此前没有位置（写 from 给出出发点）`);
    for (const u of [...Object.keys(st.pos || {}), ...Object.keys(st.from || {})]) placed.add(u);
    for (const u of st.gone || []) units.has(u) || problems.push(`第 ${i + 1} 步「${st.t}」的 gone 有未定义的部队「${u}」`); });
  const warn = problems.filter(p => p.includes('只作文字显示')), hard = problems.filter(p => !warn.includes(p));
  warn.forEach(p => console.warn('提示：' + p));
  if (hard.length) { console.error(`battles/${id}:\n` + hard.join('\n')); process.exit(1); }
  // 开战时的疆域：拼块序号 → 势力键（不在本卷范围内的不写）
  const T0 = B.t0[0] + (B.t0[1] - 1) / 12, st0 = stateAt(X, T0), { assign } = land(X);
  const terr = {}; for (const a of assign) { const f = st0[a.j]; if (f && f !== 'x' && X.FACTIONS[f] && !X.FACTIONS[f].blank) terr[a.i] = f; }
  const used = [...new Set(Object.values(terr))];
  // 攻占区写成郡名（种子名，空格分隔）时，换成该郡所占的拼块序号，与卷页同一划分
  const L0 = land(X), seedIdx = new Map(L0.seeds.map((x, j) => [x.n, j]));
  B.steps.forEach((st, i) => { for (const [k, z] of Object.entries(st.occ || {})) if (typeof z[1] === 'string') {
    const js = z[1].split(/\s+/).map(n => { seedIdx.has(n) || problems.push(`第 ${i + 1} 步攻占区「${k}」的郡「${n}」不在卷的种子中`); return seedIdx.get(n); });
    st.occ[k] = [z[0], { pieces: L0.assign.filter(a => js.includes(a.j)).map(a => a.i) }, z[2]]; } });
  if (problems.some(p => p.includes('攻占区'))) { console.error(problems.filter(p => p.includes('攻占区')).join('\n')); process.exit(1); }
  const FAC = Object.fromEntries([...new Set([...used, ...B.sides.map(s => s.fac)])].map(k => { const f = X.FACTIONS[k], v = x => (typeof x === 'function' ? x(T0) : x);
    return [k, { color: f.color, name: v(f.name), short: f.mapName ? v(f.mapName) : v(f.name) }]; }));
  // 一方可写 color 覆盖卷的势力色（只在战役页生效），用于卷里不相邻、在战役里对阵却颜色相近的两方
  // 另指颜色：同一势力只有这一方时连疆域淡色一起改；同一势力有两方（如帝国军与巴伐利亚都属神圣罗马帝国）时，只给这一方另立一个颜色，疆域不变
  B.sides.forEach(s => {
    if (!s.color) return;
    if (B.sides.some(o => o !== s && o.fac === s.fac)) { const k = `${s.fac}@${s.k}`; FAC[k] = { ...FAC[s.fac], color: s.color }; s.fac = k; }
    else FAC[s.fac].color = s.color;
  });
  // 城邑：卷的 CITIES 在开战那年的名字（只取战役视野内的）
  const [[vw, vs], [ve, vn]] = B.view, pad = 2;
  const cities = X.CITIES.map(ct => { let n = null; for (const [y, nm] of ct.n) if (y <= B.t0[0]) n = nm; // cap 可以是分段数组 [[年, 是否都城]…]，按开战那年取值
    const cap = Array.isArray(ct.cap) ? ct.cap.reduce((v, [y, c]) => (y <= B.t0[0] + (B.t0[1] - 1) / 12 ? c : v), 0) : ct.cap;
    return n ? [n, ct.ll[0], ct.ll[1], ct.m || '', cap ? 1 : 0] : null; })
    .filter(x => x && x[1] >= vw - pad && x[1] <= ve + pad && x[2] >= vs - pad && x[2] <= vn + pad);
  const BM = JSON.parse(rd(`basemaps/${B.basemap}/basemap.json`));
  const hires = existsSync(new URL(`battles/${id}/terrain.json`, R)) ? JSON.parse(rd(`battles/${id}/terrain.json`)) : [];
  const streams = existsSync(new URL(`battles/${id}/streams.json`, R)) ? rd(`battles/${id}/streams.json`).trim() : '[]';
  const people2 = Object.fromEntries(X.PEOPLE_RAW.filter(p => B.sides.some(s => (s.cmd || []).includes(p[0]))).map(p => [p[0], [p[2], p[3]]]));
  const volUrl = `${PAGES}${out0.replace(/^series\/?/, '')}${out0 === 'series' ? '' : '/'}${B.vol}/`;
  const META = { volUrl, volBrand: X.BOOK.brand, evUrl: ev ? `${volUrl}?ev=${encodeURIComponent(ev.t)}` : volUrl, faction: FAC, terr, cities, people: people2, ev: ev ? { t: ev.t, y: ev.y, mo: ev.mo } : null, indexUrl: '../' };
  const outDir = new URL(`dist/series/battles/${id}/`, R); mkdirSync(outDir, { recursive: true });
  // 地形：底图包的 base / relief（不要 world 一层），加细部地形
  const terrain = BM.terrain.filter(t => !t.world).map(t => ({ ...t, href: `${B.basemap}-${t.href}` }));
  for (const t of BM.terrain.filter(t => !t.world)) copyFileSync(new URL(`basemaps/${B.basemap}/${t.href}`, R), new URL(`../${B.basemap}-${t.href}`, outDir));
  for (const h of hires) for (const k of ['base', 'relief']) { copyFileSync(new URL(`battles/${id}/${h[k]}`, R), new URL(h[k], outDir)); terrain.push({ href: h[k], layer: k, ext: h.ext, hi: 1 }); }
  const BASEMAP = { ...BM, terrain: terrain.map(t => (t.hi ? t : { ...t, href: '../' + t.href })) };
  const html = rd('engine/battle.html')
    .replace(/\{\{(\w+)\}\}/g, (_, k) => esc({ title: B.title, brand: B.brand, seal: B.seal || '', subtitle: B.subtitle || '' }[k] ?? ''))
    .replace('/*BASEMAP*/null', () => inScript(JSON.stringify(BASEMAP)))
    .replace('/*UNITS*/null', () => rd(`basemaps/${B.basemap}/units.topo.json`).trim())
    .replace('/*GEO*/null', () => rd(`basemaps/${B.basemap}/geo.json`).trim())
    .replace('/*STREAMS*/null', () => streams)
    .replace('/*META*/null', () => inScript(JSON.stringify(META)))
    .replace('/*DATA*/', () => inScript('const BATTLE = ' + JSON.stringify(B) + ';'))
    .replace('/*APP*/', () => rd('engine/battle.js'));
  writeFileSync(new URL('index.html', outDir), html);
  console.log(`dist/series/battles/${id}/index.html`, (html.length / 1024).toFixed(0) + ' KB', `· ${B.steps.length} 步 · ${B.units.length} 支部队`);
  const a = parseAt(B.steps[0].at);
  index.push({ id, brand: B.brand, subtitle: B.subtitle, y: a.y, vol: X.BOOK.brand, ser: SER.title, grade: B.grade });
}
// 目录页：只在构建全部战役时重写
if (!process.argv.slice(2).length) {
  index.sort((a, b) => a.y - b.y);
  const fy = y => (y < 0 ? `前 ${-y}` : y) + ' 年';
  writeFileSync(new URL('dist/series/battles/index.html', R), `<!doctype html>\n<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>战役图</title><meta name="claude:search" content="历史战役图的目录：每一场战役单独一页，按步展示双方的行军路线、部署与交战。列出年代、所属合集与史料等级。">
<style>body{margin:0;font-family:"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif;background:#e6e8e1;color:#1c2125}main{max-width:760px;margin:0 auto;padding:28px 18px}h1{font-family:"Noto Serif SC",serif;font-weight:700;margin:0 0 4px}p{color:#49525a;margin:0 0 20px}a.b{display:block;padding:14px 16px;margin:0 0 10px;background:#f7f7f2;border:1px solid #b3bbba;border-radius:8px;color:inherit;text-decoration:none}a.b:hover{border-color:#b3322a}a.b b{font-size:17px}a.b span{color:#747d84;font-size:13px;margin-left:8px}a.b div{color:#49525a;font-size:13px;margin-top:4px}
@media (prefers-color-scheme: dark){body{background:#0f1317;color:#e8e5db}a.b{background:#141920;border-color:#343d44}p,a.b div{color:#bcb9af}}</style>
<main><h1>战役图</h1><p>每一场战役单独一页：双方的行军路线、部署与交战，按步推进。疆域取所在一卷开战时的快照。</p>
${index.map(x => `<a class="b" href="${x.id}/index.html"><b>${esc(x.brand)}</b><span>${fy(x.y)} · ${esc(x.ser)}《${esc(x.vol)}》 · 史料 ${x.grade} 级</span><div>${esc(x.subtitle)}</div></a>`).join('\n')}
</main></html>\n`);
  console.log('dist/series/battles/index.html', index.length, '场');
}
