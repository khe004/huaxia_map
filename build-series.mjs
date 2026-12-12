// 组装合集：node build-series.mjs
// 按 series.json 的卷目逐卷以 --series 方式构建到 dist/series/<书>/，再生成目录页 dist/series/index.html。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { overview, dynasties } from './engine/overview.mjs';
import { territory, writeData } from './engine/export.mjs';
import { loadStops, stopsFor } from './engine/stops.mjs';
const r = f => readFileSync(new URL(f, import.meta.url), 'utf8');
// 合集根目录：环境变量 YUTU_SERIES（如 series/west）指定另一套合集；默认为仓库根目录（华夏舆图）。引擎文件仍从仓库根目录读
const ROOT = new URL(process.env.YUTU_SERIES ? process.env.YUTU_SERIES.replace(/\/?$/, '/') : './', import.meta.url);
const rd = f => readFileSync(new URL(f, ROOT), 'utf8');
const S = JSON.parse(rd('./series.json'));
// 输出目录：dist/<series.json 的 out>，默认 dist/series
const OUT = `./dist/${S.out || 'series'}/`;
const cn = n => { const D = '〇一二三四五六七八九', t = Math.floor(n / 10), o = n % 10; return n < 10 ? D[n] : (t === 1 ? '' : D[t]) + '十' + (o ? D[o] : ''); };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const fy = y => (y < 0 ? `前 ${-y}` : `${y}`);
let prevLast = null, prevFirst = null;
// 目录页检索用的索引：全部事件与人物（跨卷人物合为一条，列出所在各卷）
const pcx = {}; vm.createContext(pcx); vm.runInContext(rd('./books/_people.js') + ';this.PC = commonOf;', pcx);
// 引文 **…** 改为引号：已在引号里的（如 “**…**。”、“诸将易得耳。**…**。”）不再加，免得引号重复或不成对
// **译文||原文** 只留译文
const plain = s => String(s).replace(/\*\*([^*|]+?)\|\|[^*]*\*\*/g, '**$1**').replace(/\*\*(?:[^|*]{1,6}\|)?([^*]*)\*\*/g, (m, x, i, all) => {
  const before = all.slice(0, i), open = (before.match(/“/g) || []).length - (before.match(/”/g) || []).length;
  // 引文里本身带引号的（“时号“李铁枪””），外加引号时里层换成单引号
  return open > 0 ? x : '“' + x.replace(/“/g, '‘').replace(/”/g, '’') + '”';
});
// 人物别名（本名、号、庙号、年号等）见 books/_alias.js
const acx = {}; vm.createContext(acx); vm.runInContext(rd('./books/_alias.js') + ';this.A = ALIAS; this.aliasOf = aliasOf;', acx);
// alias 在各卷人物收齐后按人物的键（同名异人各自一条）填入
const IDX = { books: [], events: [], people: {}, alias: {} };
// 行迹补点（books/_stops.js）：按卷取各人的补点，写进 people.json
const STOPS_ALL = loadStops(ROOT);
// 数据下载（dist/series/data/）：全部事件、人物与各卷疆域变化，见 engine/export.mjs
const EXP = { events: [], territory: [] };
// 事件纪年的写法与引擎共用 engine/cal.js
const [CALTEXT, ERASFOR] = (() => { const c = {}; vm.createContext(c); vm.runInContext(r('./engine/cal.js') + ';this.f = [calText, erasFor];', c); return c.f; })();
const rows = S.books.map((b, i) => {
  execFileSync(process.execPath, [new URL('./build.mjs', import.meta.url).pathname, b.id, '--series'], { stdio: 'inherit' });
  const c = {}; vm.createContext(c);
  vm.runInContext(rd(`./books/${b.id}/book.js`) + '\n;this.__ = { BOOK, EVENTS, PEOPLE_RAW, FACTIONS, SNAPSHOTS, SEEDS_RAW, CITIES: typeof CITIES === "undefined" ? [] : CITIES };', c);
  const { BOOK, EVENTS, PEOPLE_RAW, FACTIONS, SNAPSHOTS, SEEDS_RAW, CITIES } = c.__;
  // 没写今地名（e.m）的事件：与引擎 app.js 同样从 CITIES 的说明里取“今…”，取不到就留空，免得检索里显示“（null）”
  EVENTS.forEach(e => { if (e.m == null) { const ct = CITIES.find(x => x.n.some(n => n[1] === e.p)), mm = ct && ct.m && ct.m.match(/今[^，；。]*/); e.m = mm ? mm[0] : ''; } });
  // 王年、年号纪年：与引擎 eras() 同一算法（BOOK.calendar.label 或 eras/spans），事件没写 cal 时也能按纪年检索
  const CAL = BOOK.calendar || {};
  const erasOf = (y, t) => ERASFOR(CAL, y, t);
  const calOf = e => CALTEXT(e, CAL, BOOK.range, erasOf);
  IDX.books.push([b.id, BOOK.brand, BOOK.approxBefore ?? null]);
  const evOf = new Map(), postOf = new Map();
  for (const e of EVENTS) EXP.events.push([i, e, plain(e.d), calOf(e)]);
  EXP.territory.push(territory(b.id, BOOK, EVENTS, FACTIONS, SNAPSHOTS, SEEDS_RAW));
  for (const e of EVENTS) {
    // 多卷重复收录的同一事件（同年同月同题，如相邻两卷的交界，或地域重叠的两卷）在检索里只列一次，指向先出现的一卷
    if (!IDX.events.some(x => x[0] < i && x[1] === e.y && x[2] === e.mo && x[3] === e.t)) IDX.events.push([i, e.y, e.mo, e.t, e.p, e.m, e.k, e.who.join('、'), plain(e.d), calOf(e)]);
    // 人物的各卷事件数只计在世时的事件（post 身后出场不算）
    for (const n of e.who) if (!(e.post || []).includes(n)) evOf.set(n, (evOf.get(n) || []).concat(e)); else postOf.set(n, (postOf.get(n) || 0) + 1);
  }
  for (const [n, f, zi, life, bio] of PEOPLE_RAW) {
    const cm = pcx.PC(n, b.id), es = (evOf.get(n) || []).sort((u, v) => u.y - v.y || u.mo - v.mo), t = es.length ? es[0].y + (es[0].mo - 1) / 12 : BOOK.range[0];
    let fn = f; try { fn = FACTIONS[f].name(t).replace(/（[^）]*）/g, ''); } catch (err) {}
    // 跨卷合并只认 books/_people.js 登记的人物；未登记的同名者（如西晋刘毅与东晋刘毅）按生卒分作两人，
    // 生卒不详（如 '?–?'）的未登记者再按卷区分，免得不同时代的同名者并成一人
    const key = cm ? (cm[3] ? n + '\u0001' + cm[3].join(',') : n) : n + '\u0001' + (/\d/.test(life) ? life : b.id);
    const P = IDX.people[key] || (IDX.people[key] = [cm ? cm[0] : zi, cm ? cm[1] : life, plain(cm ? cm[2] : bio), []]);
    if (!IDX.alias[key]) { const al = acx.aliasOf(n, P[1]); if (al.length) IDX.alias[key] = al; }
    if (!cm && bio && !P[2]) P[2] = plain(bio);
    // [卷序, 势力名, 在世事件数, 首个在世事件的时间, 身后被提及的事件数]：人物页签按首次出场先后排列
    P[3].push([i, fn, es.length, es.length ? +t.toFixed(3) : null, postOf.get(n) || 0, []]);
  }
  {
    for (const [n, y, mo, pl, m, ll, note] of stopsFor(STOPS_ALL, b.id, BOOK, PEOPLE_RAW, pcx.PC).list) {
      const cm = pcx.PC(n, b.id), life = (PEOPLE_RAW.find(p => p[0] === n) || [])[3];
      const key = cm ? (cm[3] ? n + '\u0001' + cm[3].join(',') : n) : n + '\u0001' + (/\d/.test(life) ? life : b.id);
      const v = IDX.people[key] && IDX.people[key][3].find(v => v[0] === i); if (v) v[5].push([y, mo, pl, m, ll, note]); } }
  // 与上一卷时间重叠（上卷末事件晚于本卷首事件）时，在年份后注明
  const es = EVENTS.slice().sort((u, v) => u.y - v.y || u.mo - v.mo), f = es[0], l = es[es.length - 1];
  // 重叠段取两卷都覆盖的部分：较晚的开头到较早的结尾
  const oy0 = prevFirst ? Math.max(f.y, prevFirst.y) : f.y, oy1 = prevLast ? Math.min(prevLast.y, l.y) : 0;
  const ov = prevLast && prevLast.y + (prevLast.mo - 1) / 12 > f.y + (f.mo - 1) / 12 ? `与上卷重叠 ${oy0 === oy1 ? fy(oy0) + ' 年' : fy(oy0) + ' – ' + fy(oy1)}` : '';
  prevLast = l; prevFirst = f;
  return `<li${b.era !== S.books[i - 1]?.era ? ' class="era-start"' : ''}>
  <span class="era">${b.era !== S.books[i - 1]?.era ? esc(b.era) : ''}</span>
  <a class="vol" href="${b.id}/index.html?at=start">
    <span class="seal">${esc(BOOK.seal || b.era[0])}</span>
    <span class="body">
      <span class="no">卷${cn(i + 1)}</span>
      <span class="name">${esc(BOOK.brand)}</span>
      <span class="yrs">${esc(b.years)}${ov ? `<em class="ovl">${ov}</em>` : ''}</span>
      <span class="blurb">${esc(b.blurb)}</span>
      <span class="meta">${metaLine(EVENTS, PEOPLE_RAW)}</span>
    </span>
    <span class="go" aria-hidden="true">›</span>
  </a>
</li>`;
});
// 卷目的统计：有文化事件的卷把史事与文化分开写，人数按各自事件里出场的人计（两边都出场的各算一次）
function metaLine(EVENTS, PEOPLE_RAW) {
  const cul = EVENTS.filter(e => e.k === 'cul');
  if (!cul.length) return `${EVENTS.length} 事件 · ${PEOPLE_RAW.length} 人物`;
  const main = EVENTS.filter(e => e.k !== 'cul'), np = es => new Set(es.flatMap(e => e.who)).size;
  return `史事 ${main.length} 件 · ${np(main)} 人　文化 ${cul.length} 件 · ${np(cul)} 人`;
}
// 人物所在各卷只保留有在世事件的卷：只在身后被提及的卷（如马援之于卷十四）不算跨卷；一件在世事件都没有的人保留原样
for (const P of Object.values(IDX.people)) if (P[3].some(b => b[2])) P[3] = P[3].filter(b => b[2]);
const searchJs = `(() => {
const CN = n => { const D = '〇一二三四五六七八九', t = Math.floor(n / 10), o = n % 10; return n < 10 ? D[n] : (t === 1 ? '' : D[t]) + '十' + (o ? D[o] : ''); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const B = IDX.books, vol = k => '卷' + CN(k + 1);
const fy = (y, k) => (B[k][2] != null && y < B[k][2] ? '约' : '') + (y < 0 ? '前' + -y : y);
const KN = { war: '战事', pol: '政事', dip: '外交', eco: '民生', cul: '文化' };
const EV = IDX.events.map(([k, y, mo, t, p, m, kind, who, d, cal]) => ({ k, y, mo, t, p, m, kind, who, d, cal }));
const PP = Object.entries(IDX.people).map(([k, [zi, life, bio, bk]]) => ({ n: k.split('\\u0001')[0], al: IDX.alias[k] || [], zi, life, bio, bk, ne: bk.reduce((a, b) => a + b[2], 0) }));
const $ = s => document.querySelector(s), q = $('#q'), res = $('#res'), opts = $('#sopts'), cnt = $('#cnt'), volSel = $('#vol');
// 页签：卷目 / 人物 / 事件 / 检索，当前页签与筛选记在地址的 # 后面
const TABS = ['vols', 'overview', 'people', 'events', 'search', 'about'], tabs = [...document.querySelectorAll('[role=tab]')];
const pf = { v: '', x: false }, ef = { v: '', k: 'all' }, done = {};
function setHash(tab) {
  let h = tab === 'vols' ? '' : 'tab=' + tab;
  if (tab === 'people') h += (pf.v !== '' ? '&v=' + pf.v : '') + (pf.x ? '&x=1' : '');
  if (tab === 'events') h += (ef.v !== '' ? '&v=' + ef.v : '') + (ef.k !== 'all' ? '&k=' + ef.k : '');
  try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (err) {}
}
function show(tab, keep) {
  tabs.forEach(b => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('#' + b.getAttribute('aria-controls')).hidden = !on; });
  if (tab === 'overview' && !done.o) { done.o = 1; renderO(); }
  if (tab === 'people' && !done.p) { done.p = 1; renderP(); }
  if (tab === 'events' && !done.e) { done.e = 1; renderE(); }
  if (!keep) { if (tab === 'search') run(); else setHash(tab); }
}
$('#tabs').addEventListener('click', ev => { const b = ev.target.closest('[role=tab]'); if (b) show(b.dataset.tab); });
$('#tabs').addEventListener('keydown', ev => { const i = tabs.indexOf(document.activeElement), d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
  if (i < 0 || !d) return; ev.preventDefault(); const b = tabs[(i + d + tabs.length) % tabs.length]; b.focus(); show(b.dataset.tab); });
const head = (k, n, unit) => '<h3><span class="hv">' + vol(k) + '</span>' + esc(B[k][1]) + '<small>' + n + ' ' + unit + '</small></h3>';
function renderP() {
  const v = pf.v === '' ? null : +pf.v, g = new Map();
  for (const p of PP) {
    if (pf.x && p.bk.length < 2) continue;
    const b = v != null ? p.bk.find(b => b[0] === v) : p.bk[0]; if (!b) continue;
    (g.get(b[0]) || g.set(b[0], []).get(b[0])).push([p, b]);
  }
  let n = 0, h = '';
  for (const [k, arr] of [...g].sort((a, b) => a[0] - b[0])) {
    arr.sort((a, b) => (a[1][3] ?? 1e9) - (b[1][3] ?? 1e9)); n += arr.length;
    h += '<section class="grp">' + head(k, arr.length, '位') + '<div class="pg">' + arr.map(([p, b]) => {
      const k0 = v != null ? v : p.bk.slice().sort((a, b) => b[2] - a[2])[0][0];
      return '<a class="pc" href="' + pHref(p.n, k0) + '" title="' + esc((p.zi ? ZI + p.zi + '。' : '') + p.bio) + '"><b>' + esc(p.n) + '</b>' + (p.life ? '<span>' + esc(p.life) + '</span>' : '')
        + (p.ne ? '' : '<i class="po" title="' + p.bk.map(b => vol(b[0]) + evCnt(b)).join('，') + '">身后</i>')
        + (p.bk.length > 1 ? '<i title="出现在 ' + p.bk.map(b => vol(b[0])).join('、') + '">' + p.bk.length + ' 卷</i>' : '') + '</a>'; }).join('') + '</div></section>';
  }
  $('#pcnt').textContent = n + ' 位人物';
  $('#plist').innerHTML = h || '<p class="empty">没有符合条件的人物。</p>';
}
function renderE() {
  const v = ef.v === '' ? null : +ef.v, g = new Map();
  for (const e of EV) if ((v == null || e.k === v) && (ef.k === 'all' || e.kind === ef.k)) (g.get(e.k) || g.set(e.k, []).get(e.k)).push(e);
  let n = 0, h = '';
  for (const [k, arr] of [...g].sort((a, b) => a[0] - b[0])) {
    arr.sort((a, b) => a.y - b.y || a.mo - b.mo); n += arr.length;
    h += '<section class="grp">' + head(k, arr.length, '个') + '<div class="el">' + arr.map(e => '<a class="er" href="' + evHref(e) + '"' + (e.cal ? ' title="' + esc(e.cal) + '"' : '') + '><span class="y">' + fy(e.y, e.k) + '</span><span class="t"><i class="k ' + e.kind + '" title="' + KN[e.kind] + '"></i>' + esc(e.t) + '</span><span class="pl">' + esc(e.p) + '</span></a>').join('') + '</div></section>';
  }
  $('#ecnt').textContent = n + ' 个事件';
  $('#elist').innerHTML = h || '<p class="empty">没有符合条件的事件。</p>';
}
$('#pvol').addEventListener('change', ev => { pf.v = ev.target.value; renderP(); setHash('people'); });
$('#pcross').addEventListener('click', ev => { pf.x = !pf.x; ev.currentTarget.setAttribute('aria-pressed', pf.x); renderP(); setHash('people'); });
$('#evol').addEventListener('change', ev => { ef.v = ev.target.value; renderE(); setHash('events'); });
$('#ekind').addEventListener('click', ev => { const b = ev.target.closest('button[data-k]'); if (!b) return; ef.k = b.dataset.k;
  $('#ekind').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderE(); setHash('events'); });
let filt = 'all', lim = { p: 12, e: 30 };
// 检索词里数字与文字之间的空格可有可无：“前209年”能匹配正文的“前 209 年”，反之亦然
const RX = new Map(), rx = t => { let r = RX.get(t);
  // “年”与“载”等价（天宝三年 = 天宝三载）
  if (!r) RX.set(t, r = new RegExp(t.replace(/[.*+?^$(){}|[\\]\\\\]/g, '\\\\$&').replace(/(\\d)(?=[^\\d])|([^\\d\\s])(?=\\d)/g, '$1$2\\\\s*').replace(/[年载]/g, '[年载]'), ${S.foldCase ? "'gi'" : "'g'"}));
  r.lastIndex = 0; return r; };
const has = (s, t) => !!s && rx(t).test(s);
// 高亮：先在原文上找出各检索词命中的区间并合并重叠，再逐段转义，免得后一个词匹配进前一轮插入的标签或转义字符
const mk = (s, terms) => { s = String(s); const iv = [];
  for (const t of terms) { const r = rx(t); let m; while ((m = r.exec(s))) { if (!m[0].length) { r.lastIndex++; continue; } iv.push([m.index, m.index + m[0].length]); } }
  iv.sort((a, b) => a[0] - b[0]); const mg = []; for (const x of iv) { const l = mg[mg.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else mg.push(x.slice()); }
  let h = '', k = 0; for (const [a, b] of mg) { h += esc(s.slice(k, a)) + '<mark>' + esc(s.slice(a, b)) + '</mark>'; k = b; } return h + esc(s.slice(k)); };
const snip = (s, terms, n = 46) => { let i = -1; for (const t of terms) { const m = rx(t).exec(s), j = m ? m.index : -1; if (j >= 0 && (i < 0 || j < i)) i = j; }
  if (i < 0) return s.length > n * 2 ? s.slice(0, n * 2) + '…' : s; const a = Math.max(0, i - n), b = Math.min(s.length, i + n);
  return (a ? '…' : '') + s.slice(a, b) + (b < s.length ? '…' : ''); };
const evHref = e => B[e.k][0] + '/index.html?ev=' + encodeURIComponent(e.t);
const evCnt = b => (b[2] ? b[2] + ' 个事件' : b[4] ? '仅身后提及 ' + b[4] + ' 次' : '无事件');
const pHref = (n, k) => B[k][0] + '/index.html?p=' + encodeURIComponent(n);
// 公元年份：208、208年、公元208年、前209、公元前209年（“755载”同“755年”）；纪年检索里“载”与“年”等价（天宝三年 = 天宝三载）
const yearOf = t => { const m = t.match(/^(公元)?(前)?(\\d{1,4})[年载]?$/); return m ? (m[2] ? -m[3] : +m[3]) : null; };
// 生卒年：形如 155–220、?–208?、前259–前210，取出生年与卒年
const lifeYears = l => { const m = String(l || '').match(/^约?(前)?(\\d+)?\\??\\s*[–-]\\s*约?(前)?(\\d+)?/); return m ? [m[2] ? (m[1] ? -m[2] : +m[2]) : null, m[4] ? (m[3] ? -m[4] : +m[4]) : null] : []; };
// 生卒年里与检索年份相同的年份加高亮（检索词写作“公元前210年”“155年”时也按年份比对，不按字面）
const lifeHtml = (l, ys) => esc(l || '').replace(/(前)?(\\d+)/g, (m, q, d) => (ys.includes(q ? -d : +d) ? '<mark>' + m + '</mark>' : m));
// 检索词命中别名时，在人名后注“又称……”
const aka = (p, terms) => { const a = p.al.filter(x => terms.some(t => ${S.foldCase ? 'has(x, t)' : 'x.includes(t)'})); return a.length ? '<small>又称' + mk(a.join('、'), terms) + '</small>' : ''; };
function scoreP(p, terms) { let s = 0; for (const t of terms) {
  const yr = yearOf(t);
  if (p.n === t) s += 100; else if (${S.foldCase ? 'p.al.some(a => a.toLowerCase() === t.toLowerCase())' : 'p.al.includes(t)'}) s += 90; else if (p.n.startsWith(t)) s += 60; else if (p.n.includes(t)) s += 40; else if (yr != null && lifeYears(p.life).includes(yr)) s += 40;
  else if (p.al.some(a => ${S.foldCase ? 'has(a, t)' : 'a.includes(t)'})) s += 35; else if (p.zi && ${S.foldCase ? 'has(p.zi, t)' : 'p.zi.includes(t)'}) s += 30; else if (has(p.bio, t) || p.bk.some(b => b[1].includes(t))) s += 5; else return 0; } return s + Math.min(p.ne, 20) / 10; }
function scoreE(e, terms) { let s = 0; for (const t of terms) {
  const yr = yearOf(t);
  if (yr != null && e.y === yr) s += 40; else if (has(e.t, t)) s += 50; else if (e.who.split('、').includes(t)) s += 30; else if (has(e.p, t) || has(e.m, t) || has(e.cal, t)) s += 20;
  else if (e.who.includes(t)) s += 15; else if (has(e.d, t)) s += 5; else return 0; } return s; }
function run() {
  const raw = q.value.trim(), terms = raw.replace(/(公元|前)\\s+(?=前|\\d)/g, '$1').replace(/(\\d)\\s+年/g, '$1年').split(/\\s+/).filter(Boolean), v = volSel.value === '' ? null : +volSel.value;
  try { history.replaceState(null, '', raw ? '#q=' + encodeURIComponent(raw) + (v != null ? '&v=' + v : '') : '#tab=search'); } catch (err) {}
  const on = terms.length > 0; res.hidden = opts.hidden = !on; $('#shint').hidden = on; if (!on) return;
  const psS = filt === 'e' ? [] : PP.filter(p => v == null || p.bk.some(b => b[0] === v)).map(p => [p, scoreP(p, terms)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]), ps = psS.map(x => x[0]);
  const esS = filt === 'p' ? [] : EV.filter(e => v == null || e.k === v).map(e => [e, scoreE(e, terms)]).filter(x => x[1]).sort((a, b) => b[1] - a[1] || a[0].y - b[0].y || a[0].mo - b[0].mo), es = esS.map(x => x[0]);
  // 两类都有结果时，人物只先列 6 位；最佳匹配更好的一类排在前面
  const lp = filt === 'all' && es.length && lim.p < 1e9 ? 6 : lim.p, evFirst = esS.length && (!psS.length || esS[0][1] > psS[0][1]);
  cnt.textContent = (filt !== 'e' ? ps.length + ' 位人物' : '') + (filt === 'all' ? ' · ' : '') + (filt !== 'p' ? es.length + ' 个事件' : '');
  let hp = '', he = '';
  if (ps.length) hp = '<div><h2><span>人物</span></h2><div class="rl">' + ps.slice(0, lp).map(p => { const k0 = (v != null ? p.bk.find(b => b[0] === v) : p.bk.slice().sort((a, b) => b[2] - a[2])[0])[0];
    return '<div class="hit" data-href="' + pHref(p.n, k0) + '"><span class="y">' + lifeHtml(p.life, terms.map(yearOf).filter(y => y != null)) + '</span><a class="t" href="' + pHref(p.n, k0) + '">' + mk(p.n, terms) + (p.zi ? '<small>' + ZI + mk(p.zi, terms) + '</small>' : '') + aka(p, terms) + '</a>'
      + '<span class="s">' + mk(snip(p.bio, terms), terms) + '</span><span class="m">' + p.bk.map(b => { const [k, f] = b; return '<a class="vb" href="' + pHref(p.n, k) + '" title="' + esc(B[k][1]) + ' · ' + esc(f) + ' · ' + evCnt(b) + '">' + vol(k) + ' ' + esc(B[k][1]) + '</a>'; }).join('') + '</span></div>'; }).join('')
    + '</div>' + (ps.length > lp ? '<button class="more" data-more="p">显示全部 ' + ps.length + ' 位 ›</button>' : '') + '</div>';
  if (es.length) he = '<div><h2><span>事件</span></h2><div class="rl">' + es.slice(0, lim.e).map(e => '<a class="hit" href="' + evHref(e) + '"><span class="y">' + fy(e.y, e.k) + '</span><span class="t"><i class="k ' + e.kind + '"></i>' + mk(e.t, terms) + '</span>'
      + '<span class="s">' + mk(snip(e.d, terms), terms) + '</span><span class="m"><span>' + vol(e.k) + '《' + esc(B[e.k][1]) + '》</span><span>' + mk(e.m ? e.p + '（' + e.m + '）' : e.p, terms) + '</span>' + (e.cal ? '<span>' + mk(e.cal, terms) + '</span>' : '') + '<span>' + KN[e.kind] + '</span>' + (e.who ? '<span>' + mk(e.who.length > 40 ? e.who.slice(0, 40) + '…' : e.who, terms) + '</span>' : '') + '</span></a>').join('')
    + '</div>' + (es.length > lim.e ? '<button class="more" data-more="e">显示全部 ' + es.length + ' 个 ›</button>' : '') + '</div>';
  const h = evFirst ? he + hp : hp + he;
  res.innerHTML = h || '<p class="empty">没有找到“' + esc(raw) + '”。${S.emptyHint || '可以换个写法，如人名、字、古地名、今地名或年号。'}</p>';
  kb = -1;
}
let kb = -1, timer;
q.addEventListener('input', () => { lim = { p: 12, e: 30 }; clearTimeout(timer); timer = setTimeout(run, 80); });
volSel.addEventListener('change', run);
opts.addEventListener('click', ev => { const b = ev.target.closest('button[data-f]'); if (!b) return; filt = b.dataset.f; opts.querySelectorAll('button[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); run(); });
res.addEventListener('click', ev => { const b = ev.target.closest('[data-more]'); if (b) { lim[b.dataset.more] = 1e9; run(); return; }
  const h = ev.target.closest('div.hit'); if (h && !ev.target.closest('a')) location.href = h.dataset.href; });
q.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); q.value = ''; run(); return; }
  const hs = [...res.querySelectorAll('.hit')]; if (!hs.length) return;
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); kb = Math.max(0, Math.min(hs.length - 1, kb + (ev.key === 'ArrowDown' ? 1 : -1))); hs.forEach((h, i) => h.classList.toggle('kb', i === kb)); hs[kb].scrollIntoView({ block: 'nearest' }); }
  if (ev.key === 'Enter') { const h = hs[kb >= 0 ? kb : 0]; location.href = h.dataset.href || h.href; }
});
document.addEventListener('keydown', ev => { if (ev.key === '/' && document.activeElement !== q && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { ev.preventDefault(); show('search'); q.focus(); } });
const hp = new URLSearchParams(location.hash.slice(1)), t0 = hp.get('q') ? 'search' : TABS.includes(hp.get('tab')) ? hp.get('tab') : 'vols';
if (t0 === 'search' && hp.get('q')) { q.value = hp.get('q'); if (hp.get('v') != null) volSel.value = hp.get('v'); }
if (t0 === 'people') { pf.v = $('#pvol').value = hp.get('v') ?? ''; pf.x = hp.get('x') === '1'; $('#pcross').setAttribute('aria-pressed', pf.x); }
if (t0 === 'events') { ef.v = $('#evol').value = hp.get('v') ?? ''; const k = hp.get('k'); if (KN[k]) { ef.k = k; $('#ekind').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.k === k)); } }
show(t0, true); if (t0 === 'search') run();
// 页内链接只改 #tab= 时（不重新载入）也切到对应页签
addEventListener('hashchange', () => { const t = new URLSearchParams(location.hash.slice(1)).get('tab') || 'vols'; if (TABS.includes(t)) show(t, true); });
})();`;
// 目录页发布为 artifact 的主页面，发布时会套上文档骨架（doctype 等），这里只写片段；编码与 viewport 仍写上，便于本地直接打开
// 目录页“凡例”（engine/about.html）：引文核对的总数取自 tools/quotes-log.json
const ABOUT = (() => { const L = JSON.parse(process.env.YUTU_SERIES && existsSync(new URL('./quotes-log.json', ROOT)) ? rd('./quotes-log.json') : r('./tools/quotes-log.json')), ids = new Set(S.books.map(b => b.id)); let q = 0, f = 0;
  for (const [k, v] of Object.entries(L)) if (ids.has(k) || k === '_people') { q += v.quotes; f += v.found; }
  // 合集根目录下有 about.html 的用它，否则用 engine/about.html（华夏舆图的凡例）
  return (existsSync(new URL('./about.html', ROOT)) && process.env.YUTU_SERIES ? rd('./about.html') : r('./engine/about.html')).replace(/<!--[\s\S]*?-->\n?/, '').replace('{{books}}', cn(S.books.length))
    // 全书没有引文（quotes-log.json 为空）时，删去“全书 0 条，找到 0 条”这一条
    .replace(/\s*<li>[^<]*(?:<(?!\/li>)[^<]*)*\{\{q_all\}\}[\s\S]*?<\/li>/, m => (q ? m : '')).replace('{{q_all}}', q).replace('{{q_found}}', f).replace('{{q_miss}}', q - f); })();
// 目录页“总览”：历代疆域总览与朝代条带（engine/overview.mjs）
const OV = overview(S, r, rd), DY = dynasties(rd);
// 条带类别 p z n b x 之外，各合集自定的类别（非洲 e w、东北亚 k j、西域 o s、南洋 m i 等）按出现顺序配色，免得没有 --g 而画成纯黑
const DY_CSS = [...new Set(DY.rows.map(x => x[3]))].filter(g => !'pznbx'.includes(g)).map((g, i) => `.ovstrip .db.${g} { --g: ${['#a0522d', '#2e7d6b', '#8a6d1f', '#9c3d6b', '#4a7a9c'][i % 5]}; }`).join(' ');
// 总览图右下角注明投影（与各卷底图同一投影）
const OV_PJ = { miller: '米勒投影', mercator: '墨卡托投影', equirectangular: '等距圆柱投影', conicEqualArea: '等积圆锥投影', conicConformal: '兰伯特等角圆锥投影', equalEarth: '等地球投影' }[JSON.parse(r(`./basemaps/${S.basemap || 'china'}/basemap.json`)).projection?.type] || '';
const html = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(S.title)}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&family=Noto+Sans+SC:wght@400;500;700&family=Noto+Serif+SC:wght@500;700;900&display=swap">
<style>
:root {
  --bg: #e6e8e1; --panel: #f7f7f2; --chip: #ebece5; --ink: #1c2125; --ink2: #49525a; --muted: #747d84; --line: #b3bbba;
  --seal: #b3322a; --land: #f3f2eb; --hl: #d8941c; --dip: #2a7068; --eco: #9a6b14; --cul: #7a4fa8;
  --f-display: "Ma Shan Zheng", "STKaiti", "KaiTi", serif;
  --f-serif: "Noto Serif SC", "Songti SC", "SimSun", serif;
  --f-sans: "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --bg: #0f1317; --panel: #141920; --chip: #1f262c; --ink: #e8e5db; --ink2: #bcb9af; --muted: #868b8e; --line: #343d44; --seal: #e3624f; --land: #232a30; --hl: #f0b43c; --dip: #5fb3a6; --eco: #d9a640; --cul: #b394e0; color-scheme: dark; }
}
:root[data-theme="dark"] { --bg: #0f1317; --panel: #141920; --chip: #1f262c; --ink: #e8e5db; --ink2: #bcb9af; --muted: #868b8e; --line: #343d44; --seal: #e3624f; --land: #232a30; --hl: #f0b43c; --dip: #5fb3a6; --eco: #d9a640; --cul: #b394e0; color-scheme: dark; }
body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--f-sans); font-size: 14px; }
:focus-visible { outline: 2px solid var(--hl); outline-offset: 2px; }
main { max-width: 760px; margin: 0 auto; padding: 40px max(16px, env(safe-area-inset-left, 0px)) 56px; }
h1 { margin: 0; font-family: var(--f-display); font-weight: 400; font-size: 44px; letter-spacing: .06em; line-height: 1.1; }
h1 .seal { display: inline-grid; place-items: center; width: 38px; height: 38px; margin-left: 8px; background: var(--seal); color: var(--land); font-size: 22px; border-radius: 4px; vertical-align: 6px; }
.sub { margin: 10px 0 0; color: var(--muted); letter-spacing: .06em; }
.start { display: inline-block; margin-top: 20px; padding: 8px 18px; border-radius: 6px; background: var(--seal); color: var(--land); text-decoration: none; font-weight: 500; }
.start:hover { filter: brightness(1.08); }
.start.alt { margin-left: 10px; background: none; color: var(--seal); box-shadow: inset 0 0 0 1px var(--seal); }
ol { list-style: none; margin: 32px 0 0; padding: 0; display: grid; gap: 10px; }
li { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 12px; align-items: stretch; }
li.era-start:not(:first-child) { margin-top: 14px; }
.era { font-family: var(--f-display); font-size: 24px; color: var(--seal); padding-top: 14px; text-align: right; }
.vol { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 14px 16px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; color: inherit; text-decoration: none; transition: border-color .15s, transform .15s; }
.vol:hover { border-color: var(--seal); transform: translateX(2px); }
.vol .seal { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 4px; background: var(--chip); color: var(--seal); font-family: var(--f-display); font-size: 20px; }
.ovl { font-style: normal; color: var(--hl); margin-left: 8px; }
.body { display: grid; grid-template-columns: auto auto minmax(0, 1fr); column-gap: 10px; row-gap: 3px; align-items: baseline; }
.no { color: var(--muted); font-size: 12.5px; }
.name { font-family: var(--f-serif); font-weight: 700; font-size: 18px; }
.yrs { color: var(--ink2); font-size: 13px; }
.blurb { grid-column: 1 / -1; color: var(--ink2); }
.meta { grid-column: 1 / -1; color: var(--muted); font-size: 12px; }
.go { color: var(--muted); font-size: 22px; }
.vol:hover .go { color: var(--seal); }
.note { margin-top: 28px; color: var(--muted); font-size: 12.5px; line-height: 1.8; }
.tabs { display: flex; gap: 4px; margin-top: 28px; border-bottom: 1px solid var(--line); overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; }
.tabs button { font: inherit; font-family: var(--f-serif); font-weight: 700; font-size: 16px; letter-spacing: .1em; padding: 8px 16px 9px; margin-bottom: -1px; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--muted); cursor: pointer; white-space: nowrap; }
.tabs button:hover { color: var(--ink); }
.tabs button[aria-selected="true"] { color: var(--seal); border-bottom-color: var(--seal); }
.panel { margin-top: 18px; }
.panel[hidden] { display: none; }
.about { max-width: 760px; line-height: 1.85; }
.about .lead { font-size: 15px; color: var(--ink2); }
.about h3 { margin: 22px 0 6px; font-family: var(--f-serif); font-size: 16px; }
.about ul { margin: 0; padding-left: 1.3em; }
.about li { display: list-item; margin: 4px 0; padding: 0; border: 0; grid-template-columns: none; }
.about a { color: var(--seal); }
.about code { font-size: 12.5px; background: var(--chip); padding: 1px 4px; border-radius: 3px; }
.ov .ovhead { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 14px; margin-bottom: 8px; }
.ov .ovhead b { font-family: var(--f-serif); font-size: 26px; font-weight: 900; }
.ov .ovhead span { color: var(--ink2); }
.ov .ovhead .rep { color: var(--seal); font-weight: 700; margin-right: 8px; }
.ov .ovhead span > span:not(.rep) { color: var(--muted); margin-right: 8px; }
.ov .ovhead a { margin-left: auto; color: var(--seal); text-decoration: none; font-weight: 500; }
.ovwrap { position: relative; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
#ovmap { display: block; width: 100%; height: auto; }
.ovpj { position: absolute; right: 8px; top: 6px; font-size: 11px; color: var(--muted); pointer-events: none; }
.ovnb { fill: var(--chip); stroke: none; }
.ovu path { fill: var(--land); stroke: var(--land); stroke-width: .4; }
.ovl text { text-anchor: middle; fill: var(--ink); font-family: var(--f-serif); font-weight: 700; paint-order: stroke; stroke: var(--panel); stroke-width: 3px; stroke-opacity: .8; pointer-events: none; }
.ovl text.big { font-family: var(--f-display); font-weight: 400; letter-spacing: 2px; }
.ovleg { display: flex; flex-wrap: wrap; gap: 3px 12px; padding: 7px 10px; font-size: 12px; border-top: 1px solid var(--line); }
.ovleg span { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.ovleg i { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
.ovctl { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
.ovctl input { flex: 1; min-width: 0; accent-color: var(--seal); }
.ovctl button, .ovrep button { font: inherit; color: var(--ink); background: var(--chip); border: 1px solid var(--line); border-radius: 4px; padding: 4px 10px; cursor: pointer; }
.ovctl #ovplay { min-width: 84px; }
.ovrep { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.ovrep button { font-size: 12.5px; padding: 3px 8px; }
.ovrep button small { color: var(--muted); margin-left: 4px; }
.ovrep button.on { background: var(--seal); border-color: var(--seal); color: #fff; }
.ovrep button.on small { color: #fff; opacity: .8; }
.ovh { margin: 22px 0 6px; font-family: var(--f-serif); font-size: 15px; }
.ovstrip { overflow-x: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; cursor: pointer; }
.ovstrip svg { display: block; }
.ovstrip .tk { stroke: var(--line); stroke-width: 1; }
.ovstrip .tkl { font-size: 10.5px; fill: var(--muted); }
.ovstrip .db rect { fill: var(--g); opacity: .85; }
.ovstrip .db:hover rect { opacity: 1; }
.ovstrip .db text { font-size: 11.5px; fill: #fff; text-anchor: middle; pointer-events: none; font-weight: 500; }
.ovstrip .db.p { --g: var(--muted); } .ovstrip .db.z { --g: var(--seal); } .ovstrip .db.n { --g: var(--dip); } .ovstrip .db.b { --g: #3c5aa6; } .ovstrip .db.x { --g: #7a4fa8; } ${DY_CSS}
.ovstrip .cur { stroke: var(--hl); stroke-width: 2; }
@media (max-width: 640px) { .ov .ovhead a { margin-left: 0; } }
.vols ol { margin-top: 0; }
.panel > .sopts:first-child { margin: 0 0 6px; }
.seg { display: inline-flex; gap: 6px; flex-wrap: wrap; }
.sopts .k { margin-right: 5px; }
.grp { margin-top: 18px; }
.grp h3 { margin: 0 0 8px; font-family: var(--f-serif); font-size: 16px; font-weight: 700; display: flex; align-items: baseline; gap: 8px; position: sticky; top: 0; background: var(--bg); padding: 6px 0; z-index: 1; }
.grp h3 .hv { font-family: var(--f-sans); font-weight: 400; font-size: 12.5px; color: var(--seal); }
.grp h3 small { margin-left: auto; font-family: var(--f-sans); font-weight: 400; font-size: 12px; color: var(--muted); }
.pg { display: flex; flex-wrap: wrap; gap: 6px; }
.pc { display: inline-flex; align-items: baseline; gap: 6px; padding: 5px 10px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; color: inherit; text-decoration: none; }
.pc:hover { border-color: var(--seal); }
.pc b { font-family: var(--f-serif); font-weight: 700; font-size: 15px; }
.pc span { color: var(--muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.pc i { font-style: normal; font-size: 11px; color: var(--seal); border: 1px solid color-mix(in srgb, var(--seal) 40%, transparent); border-radius: 999px; padding: 0 5px; }
.pc i.po { color: var(--muted); border-color: var(--line); border-style: dashed; }
.el { display: grid; }
.er { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: 12px; align-items: baseline; padding: 6px 10px; margin-inline: -10px; border-radius: 6px; color: inherit; text-decoration: none; }
.er:hover { background: var(--chip); }
.er .y { color: var(--muted); font-size: 12.5px; font-variant-numeric: tabular-nums; }
.er .t { font-family: var(--f-serif); font-weight: 500; font-size: 15px; }
.er .pl { color: var(--muted); font-size: 12.5px; }
.k { display: inline-block; width: 7px; height: 7px; margin-right: 8px; vertical-align: 2px; background: var(--ink); border-radius: 50%; }
.k.war { background: var(--seal); border-radius: 0; transform: rotate(45deg); }
.k.dip { background: var(--dip); border-radius: 0; }
.k.eco { background: var(--eco); border-radius: 0; clip-path: polygon(35% 0, 65% 0, 65% 35%, 100% 35%, 100% 65%, 65% 65%, 65% 100%, 35% 100%, 35% 65%, 0 65%, 0 35%, 35% 35%); }
.k.cul { background: var(--cul); border-radius: 0; clip-path: polygon(50% 0, 100% 100%, 0 100%); }
.sbox { position: relative; }
.sbox input { width: 100%; box-sizing: border-box; font: inherit; font-size: 15px; padding: 11px 14px 11px 38px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--ink); }
.sbox input:focus { outline: none; border-color: var(--seal); box-shadow: 0 0 0 3px color-mix(in srgb, var(--seal) 18%, transparent); }
.sbox svg { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); width: 17px; height: 17px; color: var(--muted); pointer-events: none; }
.sbox kbd { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); font: 11px var(--f-sans); color: var(--muted); border: 1px solid var(--line); border-radius: 4px; padding: 1px 6px; }
.sbox input:not(:placeholder-shown) ~ kbd { display: none; }
.sopts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px; font-size: 13px; }
.sopts button, .sopts select { font: inherit; font-size: 13px; border: 1px solid var(--line); background: var(--panel); color: var(--ink2); border-radius: 999px; padding: 3px 12px; cursor: pointer; }
.sopts button[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: var(--land); }
.sopts select { border-radius: 6px; padding: 3px 8px; }
.sopts .cnt { margin-left: auto; color: var(--muted); font-size: 12.5px; }
.res { margin-top: 14px; display: grid; gap: 18px; }
.res[hidden], .vols[hidden] { display: none; }
.res h2 { margin: 0 0 6px; font-size: 13px; font-weight: 500; color: var(--muted); letter-spacing: .08em; display: flex; justify-content: space-between; }
.rl { display: grid; gap: 2px; }
.hit { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 2px 12px; padding: 9px 10px; margin-inline: -10px; border-radius: 6px; color: inherit; text-decoration: none; }
.hit:hover, .hit.kb { background: var(--chip); }
div.hit { cursor: pointer; }
.hit .y { color: var(--muted); font-size: 12.5px; font-variant-numeric: tabular-nums; padding-top: 2px; }
.hit .t { color: inherit; text-decoration: none; font-family: var(--f-serif); font-weight: 700; font-size: 15.5px; }
.hit .t small { font-family: var(--f-sans); font-weight: 400; font-size: 12.5px; color: var(--muted); margin-left: 6px; }
.hit .s { grid-column: 2; color: var(--ink2); font-size: 13px; line-height: 1.65; }
.hit .m { grid-column: 2; color: var(--muted); font-size: 12px; display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; }
.hit .k { display: inline-block; width: 7px; height: 7px; margin-right: 6px; vertical-align: 2px; background: var(--ink); border-radius: 50%; }
.hit .k.war { background: var(--seal); border-radius: 0; transform: rotate(45deg); }
.hit .k.dip { background: var(--dip); border-radius: 0; }
.hit .k.eco { background: var(--eco); border-radius: 0; clip-path: polygon(35% 0, 65% 0, 65% 35%, 100% 35%, 100% 65%, 65% 65%, 65% 100%, 35% 100%, 35% 65%, 0 65%, 0 35%, 35% 35%); }
.hit .k.cul { background: var(--cul); border-radius: 0; clip-path: polygon(50% 0, 100% 100%, 0 100%); }
.k.cul { background: var(--cul); border-radius: 0; clip-path: polygon(50% 0, 100% 100%, 0 100%); }
.hit .vb { border: 1px solid var(--line); border-radius: 999px; padding: 0 8px; color: var(--ink2); text-decoration: none; font-size: 12px; }
.hit .vb:hover { border-color: var(--seal); color: var(--seal); }
mark { background: color-mix(in srgb, var(--hl) 35%, transparent); color: inherit; border-radius: 2px; padding: 0 1px; }
.more { font: inherit; font-size: 13px; margin-top: 6px; border: 0; background: none; color: var(--seal); cursor: pointer; padding: 4px 0; }
.empty { color: var(--muted); padding: 10px 0; }
@media (max-width: 520px) {
  main { padding-top: 24px; }
  h1 { font-size: 34px; }
  li { grid-template-columns: 1fr; gap: 4px; }
  .era { text-align: left; padding-top: 0; font-size: 20px; }
  .era:empty { display: none; }
  .body { grid-template-columns: auto minmax(0, 1fr); }
  .yrs { grid-column: 1 / -1; }
  .hit { grid-template-columns: 1fr; }
  .hit .s, .hit .m { grid-column: 1; }
  .tabs { gap: 0; }
  .tabs button { padding-inline: 8px; letter-spacing: .04em; }
  .er { grid-template-columns: 52px minmax(0, 1fr); gap: 2px 10px; }
  .er .pl { grid-column: 2; }
}
@media (prefers-reduced-motion: reduce) { .vol { transition: none; } .vol:hover { transform: none; } }
</style>
<main>
  <h1>${esc(S.title)}<span class="seal">${esc(S.seal || '史')}</span></h1>
  <p class="sub">${esc(S.subtitle)}</p>
  <a class="start" href="${S.books[0].id}/index.html?at=start">从卷一读起 ›</a>${S.globe ? `<a class="start alt" href="${esc(S.globe)}" target="_blank" rel="noopener">在地球上看 ›</a>` : ''}
  <div class="tabs" id="tabs" role="tablist" aria-label="目录">
    <button type="button" role="tab" id="t-vols" data-tab="vols" aria-controls="vols" aria-selected="true">卷目</button><button type="button" role="tab" id="t-overview" data-tab="overview" aria-controls="overview" aria-selected="false" tabindex="-1">总览</button><button type="button" role="tab" id="t-people" data-tab="people" aria-controls="people" aria-selected="false" tabindex="-1">人物</button><button type="button" role="tab" id="t-events" data-tab="events" aria-controls="events" aria-selected="false" tabindex="-1">事件</button><button type="button" role="tab" id="t-search" data-tab="search" aria-controls="search" aria-selected="false" tabindex="-1">检索</button><button type="button" role="tab" id="t-about" data-tab="about" aria-controls="about" aria-selected="false" tabindex="-1">凡例</button>
  </div>
  <section class="panel ov" id="overview" role="tabpanel" aria-labelledby="t-overview" hidden>
    <div class="ovhead"><b id="ovy"></b><span id="ovn"></span><a id="ovgo" href="#">到这一卷的这一年 ›</a></div>
    <div class="ovwrap"><svg id="ovmap" viewBox="${OV.vb}" role="img" aria-label="历代疆域总览"></svg>${OV_PJ ? `<span class="ovpj">${OV_PJ}</span>` : ''}<div class="ovleg" id="ovleg"></div></div>
    <div class="ovctl"><button type="button" id="ovplay" aria-pressed="false">▶ 播放</button><button type="button" id="ovprev" aria-label="上一帧">‹</button><input type="range" id="ovr" min="0" value="0" aria-label="年代"><button type="button" id="ovnext" aria-label="下一帧">›</button></div>
    <div class="ovrep" id="ovrep" aria-label="${esc(S.overviewRepAria || '谭图各册总图的年份')}"></div>
    <h3 class="ovh">历代纪年</h3>
    <div class="ovstrip" id="ovstrip"></div>
    <p class="note">${S.overviewNote || `疆域取各卷卷末的一刻，另加谭其骧《中国历史地图集》各册总图的年份（标“总图之年”），按该年所在一卷的疆域快照上色，与各卷地图同一画法；总览只画今中国及周边，葱岭以西、漠北远处多在画面之外。点条带上的朝代跳到它年代里的一帧，“到这一卷的这一年”打开该卷并停在这一年。条带年代按通行说法，十六国、十国只画总的起讫。`}</p>
  </section>
  <section class="panel" id="people" role="tabpanel" aria-labelledby="t-people" hidden>
    <div class="sopts"><select id="pvol" aria-label="限定卷"><option value="">全部卷（按首次出场分组）</option>${S.books.map((b, i) => `<option value="${i}">卷${cn(i + 1)} ${esc(IDX.books[i][1])}</option>`).join('')}</select><button type="button" id="pcross" aria-pressed="false">只看跨卷人物</button><span class="cnt" id="pcnt"></span></div>
    <div id="plist"></div>
  </section>
  <section class="panel" id="events" role="tabpanel" aria-labelledby="t-events" hidden>
    <div class="sopts"><span id="ekind" class="seg"><button type="button" data-k="all" aria-pressed="true">全部</button><button type="button" data-k="war" aria-pressed="false"><i class="k war"></i>战事</button><button type="button" data-k="pol" aria-pressed="false"><i class="k pol"></i>政事</button><button type="button" data-k="dip" aria-pressed="false"><i class="k dip"></i>外交</button><button type="button" data-k="eco" aria-pressed="false"><i class="k eco"></i>民生</button><button type="button" data-k="cul" aria-pressed="false"><i class="k cul"></i>文化</button></span><select id="evol" aria-label="限定卷"><option value="">全部卷</option>${S.books.map((b, i) => `<option value="${i}">卷${cn(i + 1)} ${esc(IDX.books[i][1])}</option>`).join('')}</select><span class="cnt" id="ecnt"></span></div>
    <div id="elist"></div>
  </section>
  <section class="panel search" id="search" role="tabpanel" aria-labelledby="t-search" hidden>
    <div class="sbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="q" type="search" placeholder="检索全部 ${IDX.events.length} 个事件、${Object.keys(IDX.people).length} 位人物：${esc(S.searchTerms || '人名、字、地名、年号、事件')}……" autocomplete="off" aria-label="检索人物与事件"><kbd>/</kbd></div>
    <div class="sopts" id="sopts" hidden>
      <button type="button" data-f="all" aria-pressed="true">全部</button><button type="button" data-f="p" aria-pressed="false">人物</button><button type="button" data-f="e" aria-pressed="false">事件</button>
      <select id="vol" aria-label="限定卷"><option value="">全部卷</option>${S.books.map((b, i) => `<option value="${i}">卷${cn(i + 1)} ${esc(IDX.books[i][1])}</option>`).join('')}</select>
      <span class="cnt" id="cnt"></span>
    </div>
    <p class="empty" id="shint">${S.searchHint || `可以输入人名、字、古地名、今地名、公元年份（如 208、前 209）、王年或年号（如 周显王、建安十三年）或事件中的词，多个词用空格隔开。在其他页签按 / 也能跳到这里。`}</p>
    <div class="res" id="res" hidden></div>
  </section>
  <section class="panel" id="about" role="tabpanel" aria-labelledby="t-about" hidden>
${ABOUT}
  </section>
  <div class="panel vols" id="vols" role="tabpanel" aria-labelledby="t-vols">
  <ol>
${rows.join('\n')}
  </ol>
  <p class="note">每卷页头有上一卷、下一卷和目录的链接。读到一卷的最后一个事件，时间轴右侧的“下一卷”按钮会亮起，点它从下一卷的开头接着读。</p>
  </div>
</main>
<script>
const OV = ${JSON.stringify(OV).replace(/</g, '\\u003c')};
const DY = ${JSON.stringify(DY)};
${r('./engine/overview-client.js')}
</script>
<script>
const IDX = ${JSON.stringify({ ...IDX, people: Object.fromEntries(Object.entries(IDX.people).map(([k, P]) => [k, [P[0], P[1], P[2], P[3].map(b => b.slice(0, 5))]])) }).replace(/</g, '\\u003c')};
const ZI = ${JSON.stringify(S.ziLabel != null ? S.ziLabel : '字')};
${searchJs}
</script>
`;
writeFileSync(new URL(OUT + 'index.html', import.meta.url), html);
console.log(OUT.slice(2) + 'index.html', S.books.length, '卷');
writeData(new URL(OUT + 'data/', import.meta.url), S, IDX, EXP);
// 合并或改名的卷（series.json 的 moved）：旧目录放一个跳转页，旧链接仍能打开
for (const [from, to] of Object.entries(S.moved || {})) {
  mkdirSync(new URL(`${OUT}${from}/`, import.meta.url), { recursive: true });
  writeFileSync(new URL(`${OUT}${from}/index.html`, import.meta.url), `<!doctype html><meta charset="utf-8"><title>跳转</title><meta http-equiv="refresh" content="0; url=../${to}/index.html"><script>location.replace('../${to}/index.html' + location.search + location.hash)</script><a href="../${to}/index.html">本卷已并入新卷，点此前往</a>\n`);
}
