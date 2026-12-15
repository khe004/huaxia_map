// 组装某本书的单文件页面：node build.mjs <书目录名>，例如 node build.mjs sanguo
// 输出 dist/<书>/index.html，并复制底图的地形图片。
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { loadStops, stopsFor } from './engine/stops.mjs';
const id = process.argv[2];
// 合集根目录：环境变量 YUTU_SERIES（如 series/west）指定另一套合集，其下有 books/、series.json 和共用数据；默认为仓库根目录（华夏舆图）
const ROOT = new URL(process.env.YUTU_SERIES ? process.env.YUTU_SERIES.replace(/\/?$/, '/') : './', import.meta.url);
const rd = f => readFileSync(new URL(f, ROOT), 'utf8');
// --series：作为合集的一卷输出到 dist/series/<书>/，地形图共用合集根目录的一份
const SERIES_MODE = process.argv.includes('--series');
if (!id || !existsSync(new URL(`./books/${id}/book.js`, ROOT))) {
  console.error('用法：node build.mjs <书目录名>，书目录在 books/ 下'); process.exit(1);
}
const r = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const bookSrc = rd(`./books/${id}/book.js`);
// 在沙箱里执行一次书的数据，读取配置并做基本校验
const ctx = {}; vm.createContext(ctx);
vm.runInContext(bookSrc + '\n;this.__ = { BOOK, FACTIONS, EVENTS, PEOPLE_RAW, SNAPSHOTS, SEEDS_RAW, PHASES: typeof PHASES === "undefined" ? [] : PHASES };', ctx);
const { BOOK, FACTIONS, EVENTS, PEOPLE_RAW, PHASES } = ctx.__;
const people = new Set(PEOPLE_RAW.map(p => p[0])), problems = [];
EVENTS.forEach(e => {
  e.who.forEach(w => people.has(w) || problems.push(`事件「${e.t}」的人物「${w}」不在人物表中`));
  // 稀疏数组（如 [, '某']）或空名：length 比实际人数多，详情的人数与悬浮提示的顿号都会错
  for (const k of ['who', 'post']) { const a = e[k] || []; if (Object.keys(a).length !== a.length || a.some(w => !w)) problems.push(`事件「${e.t}」的 ${k} 有空位或空名：${JSON.stringify(a)}`); }
  if (new Set(e.who).size !== e.who.length) problems.push(`事件「${e.t}」的 who 有重复人名：${JSON.stringify(e.who)}`);
  (e.post || []).forEach(w => e.who.includes(w) || problems.push(`事件「${e.t}」的身后人物「${w}」不在 who 中`));
  if (e.y === 0) problems.push(`事件「${e.t}」的年份为 0（没有公元 0 年）`);
  if (e.y < BOOK.range[0] || e.y > BOOK.range[1]) problems.push(`事件「${e.t}」的年份 ${e.y} 超出时间轴范围`);
  if (e.battle && !existsSync(new URL(`./battles/${e.battle}/battle.js`, import.meta.url))) problems.push(`事件「${e.t}」的战役页「${e.battle}」不存在（battles/${e.battle}/battle.js）`);
  if (!['war', 'pol', 'dip', 'eco', 'cul'].includes(e.k)) problems.push(`事件「${e.t}」的类别 k: '${e.k}' 不是 war/pol/dip/eco/cul 之一`);
});
PEOPLE_RAW.forEach(p => FACTIONS[p[1]] || problems.push(`人物「${p[0]}」的势力「${p[1]}」未定义`));
// 交汇图只画在世事件不少于 2 件的人物，storyDefault 里不够的人会被静默去掉，这里直接报出来
const liveN = n => EVENTS.filter(e => e.who.includes(n) && !(e.post || []).includes(n)).length;
(BOOK.storyDefault || []).forEach(n => (!people.has(n) ? problems.push(`storyDefault 的「${n}」不在人物表中`)
  : liveN(n) < 2 && problems.push(`storyDefault 的「${n}」在世事件只有 ${liveN(n)} 件（交汇图要求不少于 2 件）`)));
// BOOK 顶层键重复时后一个静默覆盖前一个（如两个 regions），按源码缩进两格的键检查
{ const m = bookSrc.match(/\nconst BOOK = \{\n([\s\S]*?)\n\};/), seen = new Set();
  if (m) for (const [, k] of m[1].matchAll(/^  (\w+)\s*:/gm)) seen.has(k) ? problems.push(`BOOK 的「${k}」重复定义`) : seen.add(k); }
// FACTIONS、UNIT_OVERRIDES 与 BOOK.outer 的键重复时同样静默覆盖（曾致摩尔曼斯克归挪威），逐字扫描对象字面量第一层的键
{ const dupKeys = (src, start, label) => {
    let i = src.indexOf('{', start), d = 0, q = null, key = '', expectKey = true; const seen = new Set();
    for (; i < src.length; i++) { const ch = src[i];
      if (q) { if (ch === '\\') { i++; if (d === 1 && expectKey) key += src[i]; continue; } if (ch === q) { q = null; } else if (d === 1 && expectKey) key += ch; continue; }
      if (ch === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
      if (ch === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); if (i < 0) break; i++; continue; }
      if (ch === "'" || ch === '"' || ch === '`') { q = ch; if (d === 1 && expectKey) key = ''; continue; }
      if ('{[('.includes(ch)) { d++; continue; } if ('}])'.includes(ch)) { if (--d === 0) break; continue; }
      if (d !== 1) continue;
      if (ch === ':' && expectKey) { const k = key.trim(); if (k) seen.has(k) ? problems.push(`${label} 的「${k}」重复定义`) : seen.add(k); expectKey = false; key = ''; continue; }
      if (ch === ',') { expectKey = true; key = ''; continue; }
      if (expectKey && /[\p{L}\p{N}_$]/u.test(ch)) key += ch;
    } };
  for (const [re, label] of [[/\nconst FACTIONS = \{/, 'FACTIONS'], [/\nconst UNIT_OVERRIDES = \{/, 'UNIT_OVERRIDES'], [/\n  outer: \{/, 'BOOK.outer']]) {
    const m = re.exec(bookSrc); if (m) dupKeys(bookSrc, m.index, label); }
  // 列国舆图的 UNIT_OVERRIDES 写成 Object.fromEntries([[种子, [拼块名…]], …].flatMap(…))：同一拼块名列了两次时后一个覆盖前一个
  const fe = /\nconst UNIT_OVERRIDES = Object\.fromEntries\(\[/.exec(bookSrc);
  if (fe) { const seen = new Map(); let d = 0, q = null, str = '';
    for (let i = fe.index + fe[0].length - 1; i < bookSrc.length; i++) { const ch = bookSrc[i];
      if (q) { if (ch === '\\') { str += bookSrc[++i]; continue; } if (ch === q) { q = null; if (d === 3) { seen.has(str) ? problems.push(`UNIT_OVERRIDES 的拼块「${str}」重复列出`) : seen.set(str, 1); } } else str += ch; continue; }
      if (ch === '/' && bookSrc[i + 1] === '/') { i = bookSrc.indexOf('\n', i); if (i < 0) break; continue; }
      if (ch === '/' && bookSrc[i + 1] === '*') { i = bookSrc.indexOf('*/', i + 2); if (i < 0) break; i++; continue; }
      if (ch === "'" || ch === '"' || ch === '`') { q = ch; str = ''; continue; }
      if (ch === '[') d++; else if (ch === ']' && --d === 0) break;
    } } }
// 阶段按闭区间 [起年, 止年] 归入事件，相邻阶段不能共用同一年，否则该年的事件在大事记里出现两次
PHASES.forEach((ph, i) => { if (i && ph[0] <= PHASES[i - 1][1]) problems.push(`阶段「${PHASES[i - 1][2]}」与「${ph[2]}」在 ${ph[0]} 年重叠`); });
// 不落在任何阶段里的事件不会出现在大事记中（阶段之间留了空档）
if (PHASES.length) EVENTS.forEach(e => { if (!PHASES.some(([a, b]) => e.y >= a && e.y <= b)) problems.push(`事件「${e.t}」（${e.y} 年）不在任何阶段内，大事记里看不到`); });
// 引擎的时间步要求月份不小于 1（夏历十二月折成次年的写 1.x）
EVENTS.forEach(e => { if (!(e.mo >= 1)) problems.push(`事件「${e.t}」的月份 ${e.mo} 小于 1`); });
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
// 跨卷人物的统一简介（books/_people.js）：覆盖本书同名人物的字、生卒、简介；引文出处与本书默认出处相同的去掉前缀
const common = (() => { const c = {}; vm.createContext(c); vm.runInContext(rd('./books/_people.js') + '\n;this.p = commonOf;', c); return c.p; })();
const defSrc = ((BOOK.quoteLabel || '').match(/《(.+?)》/) || [])[1];
// 人物别名（books/_alias.js）：卷内人物页签的筛选也认本名、号、庙号等
const aliasOf = (() => { const c = {}; vm.createContext(c); vm.runInContext(rd('./books/_alias.js') + '\n;this.a = aliasOf;', c); return c.a; })();
// 同名异人按生年取别名（books/_alias.js 的“名|生年”键）
const aliasSub = Object.fromEntries(PEOPLE_RAW.map(([n, , , life]) => [n, aliasOf(n, common(n, id) ? common(n, id)[1] : life)]).filter(([, al]) => al.length));
const commonSub = {};
for (const [n] of PEOPLE_RAW) if (common(n, id)) commonSub[n] = common(n, id).slice(0, 3).map(v => (defSrc ? v.split(`**${defSrc}|`).join('**') : v));
// 卒年晚于本卷第一个事件、本卷却没有一件在世事件的人物（只在身后被提及），多半是漏标了他生前参与的事件
{ const t0 = Math.min(...EVENTS.map(e => e.y));
  for (const [n, , , life0] of PEOPLE_RAW) { const life = common(n, id) ? common(n, id)[1] : life0, m = String(life || '').match(/[–-]\s*约?(前)?(\d+)/);
    if (m && (m[1] ? -m[2] : +m[2]) > t0 && liveN(n) === 0) problems.push(`人物「${n}」（${life}）卒于本卷首个事件之后，却没有在世事件`); } }
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
// 没写 CITIES、PHASES 的书补空表，引擎各处直接遍历
const dataSrc = bookSrc + (/\bconst CITIES\b/.test(bookSrc) ? '' : '\nconst CITIES = [];') + (/\bconst PHASES\b/.test(bookSrc) ? '' : '\nconst PHASES = [];') + `\n// 跨卷人物的统一简介（构建时由 books/_people.js 注入）\nconst PEOPLE_COMMON = ${JSON.stringify(commonSub)};\nPEOPLE_RAW.forEach(p => { const c = PEOPLE_COMMON[p[0]]; if (c) [p[2], p[3], p[4]] = c; });\nconst PEOPLE_ALIAS = ${JSON.stringify(aliasSub)};\n`;

// 线状图层（books/_lines.js）：只注入与本卷年代有交集的各条
const LINES = (() => { const c = {}; vm.createContext(c); vm.runInContext(rd('./books/_lines.js') + '\n;this.L = LINES;', c); return c.L; })()
  .filter(l => l.y[0] <= BOOK.range[1] && l.y[1] + 1 > BOOK.range[0])
  // 几套底图的合集（如南洋与大洋洲）：一个点也不落在本卷底图范围（basemap.json 的 globeCover）里的线不注入，免得图层菜单与图例出现画面外的幽灵线
  .filter(l => { const cv = JSON.parse(r(`./basemaps/${BOOK.basemap}/basemap.json`)).globeCover;
    return !cv || l.p.some(seg => seg.some(([x, y]) => cv.some(([w, s, e, n]) => x >= w && x <= e && y >= s && y <= n))); });
// 行迹补点（books/_stops.js，见 engine/stops.mjs）：只注入本卷人物、年份在本卷时间轴内的各条
const { list: STOPS, problems: stopProblems } = stopsFor(loadStops(ROOT), id, BOOK, PEOPLE_RAW, common);
problems.push(...stopProblems);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
const dataSrcL = dataSrc + `const LINES = ${JSON.stringify(LINES)};\nconst STOPS_INJ = ${JSON.stringify(STOPS)};\n`;

const bm = `./basemaps/${BOOK.basemap}/`;
const BASEMAP = JSON.parse(r(bm + 'basemap.json'));
let SERIES = null;
if (SERIES_MODE) {
  SERIES = JSON.parse(rd('./series.json'));
  // 每卷的页头名取自各书的 BOOK.brand
  // 跨卷人物：在两卷以上出现的人物，记下各卷中参与的事件 [卷序, 年, 月, 标题]，人物页据此补全其他卷的经历
  const seen = {};
  SERIES.books.forEach((b, k) => {
    const c = {}; vm.createContext(c);
    vm.runInContext(rd(`./books/${b.id}/book.js`) + '\n;this.b = BOOK; this.p = PEOPLE_RAW; this.e = EVENTS;', c);
    b.brand = c.b.brand;
    // 首末事件 [年, 月, 标题]：相邻两卷时间重叠时，页面据此提示重叠的年份
    const es = c.e.slice().sort((u, v) => u.y - v.y || u.mo - v.mo), f = es[0], l = es[es.length - 1];
    b.first = [f.y, f.mo, f.t]; b.last = [l.y, l.mo, l.t];
    // 同名异人只计其条目适用的卷
    // 只收与本卷同一条目的那个人（同名而都跨卷的，各算各的）
    for (const [n] of c.p) if (common(n, b.id) && common(n, b.id) === common(n, id)) (seen[n] = seen[n] || []).push(k);
    for (const e of c.e) for (const n of e.who) if (common(n, b.id) && common(n, b.id) === common(n, id)) (seen['\0' + n] = seen['\0' + n] || []).push([k, e.y, e.mo, e.t, e.post && e.post.includes(n) ? 1 : 0]);
  });
  SERIES.people = {};
  // 只有 books/_people.js 登记的才算同一人；未登记的同名者（如西晋刘毅与东晋刘毅）各归各卷，不互相补全经历
  for (const n of Object.keys(seen)) if (n[0] !== '\0' && common(n, id) && new Set(seen[n]).size > 1) SERIES.people[n] = seen['\0' + n] || [];
  // 地形图放在合集根目录，各卷共用；与合集 basemap 不同的底图（如列国舆图各地区的卷）加底图名前缀，免得互相覆盖
  const pre = BOOK.basemap === (SERIES.basemap || 'china') ? '' : BOOK.basemap + '-';
  BASEMAP.terrain = BASEMAP.terrain.map(t => ({ ...t, src: t.href, href: '../' + pre + t.href }));
}
// 球面试点：YUTU_GLOBE=卷名[,卷名…] 时，这几卷画成可转动的地球，地形用地球页的经纬度等距贴图（basemaps/globe），复制到合集根目录加 globe- 前缀
const GLOBE_IDS = (process.env.YUTU_GLOBE || '').split(',').filter(Boolean);
const GLOBE_FILES = ['terrain-base.webp', 'terrain-relief.webp', 'world-base.webp', 'world-relief.webp'];
if (GLOBE_IDS.includes(id)) {
  const G = JSON.parse(r('./basemaps/globe/globe.json')).terrain, pre = SERIES_MODE ? '../globe-' : 'globe-';
  BASEMAP.globeTerrain = { lon: G.lon, lat: G.lat, base: pre + G.base, relief: pre + G.relief, world: { base: pre + G.world.base, relief: pre + G.world.relief } };
}
// 嵌进 <script> 的数据与代码：</script 写成 <\/script（在字符串里等价），免得提前结束脚本
const inScript = s => s.replace(/<\/(script)/gi, '<\\/$1');
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const html = r('./engine/page.html')
  .replace(/\{\{(\w+)\}\}/g, (_, k) => escAttr(({ title: BOOK.title, brand: BOOK.brand, seal: BOOK.seal || '', subtitle: BOOK.subtitle || '', regionToggle: BOOK.regions?.toggle || '古政区', modernToggle: BASEMAP.modernToggle || '今省界', linesToggle: BOOK.linesToggle || '长城运河' })[k] ?? ''))
  .replace('/*BASEMAP*/null', () => inScript(JSON.stringify(BASEMAP)))
  .replace('/*SERIES*/null', () => inScript(JSON.stringify(SERIES)))
  .replace('/*GEO*/null', () => r(bm + 'geo.json').trim())
  .replace('/*UNITS*/null', () => r(bm + 'units.topo.json').trim())
  // 全球陆地（Natural Earth 1:1.1 亿）：底图带 globeCover 时，单卷页在框外画成不上色的陆地
  .replace('/*WORLD*/null', () => (BASEMAP.globeCover ? r('./basemaps/globe/land-110m.json').trim() : 'null'))
  // 底图范围以外按 BOOK.outer 上色的国家（如苏联的欧洲部分）：取 Natural Earth 1:1.1 亿的国界，单卷页画在 globeCover 框外
  .replace('/*WORLDC*/null', () => { if (!BASEMAP.globeCover || !BOOK.outer) return 'null'; const ks = new Set(Object.keys(BOOK.outer)), fc = JSON.parse(r('./basemaps/globe/countries-110m.json'));
    fc.features = fc.features.filter(f => ks.has(f.properties.n)); return fc.features.length ? JSON.stringify(fc) : 'null'; })
  .replace('/*DATA*/', () => inScript(dataSrcL))
  .replace('/*APP*/', () => r('./engine/app.js').replace('/*STORY*/', () => r('./engine/story.js')).replace('/*CAL*/', () => r('./engine/cal.js')).replace('/*MUSIC*/', () => r('./engine/music.js')));
const OUT = SERIES_MODE ? SERIES.out || 'series' : '';
const out = new URL(SERIES_MODE ? `./dist/${OUT}/${id}/` : `./dist/${id}/`, import.meta.url);
mkdirSync(out, { recursive: true });
// 合集里的分卷是独立网页，要自带文档头
writeFileSync(new URL('index.html', out), `<!doctype html>\n<html lang="zh-CN">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n${html}`);
if (SERIES_MODE) for (const t of BASEMAP.terrain) copyFileSync(new URL(bm + t.src, import.meta.url), new URL(t.href, out));
else for (const t of BASEMAP.terrain) copyFileSync(new URL(bm + t.href, import.meta.url), new URL(t.href, out));
if (BASEMAP.globeTerrain) for (const f of GLOBE_FILES) copyFileSync(new URL('./basemaps/globe/' + f, import.meta.url), new URL((SERIES_MODE ? '../' : '') + 'globe-' + f, out));
console.log(SERIES_MODE ? `dist/${OUT}/${id}/index.html` : `dist/${id}/index.html`, (html.length / 1024).toFixed(1) + ' KB', `· ${EVENTS.length} 事件 · ${PEOPLE_RAW.length} 人物`);
