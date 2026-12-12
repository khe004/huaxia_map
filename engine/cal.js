// 事件的纪年写法：引擎的事件详情与目录页检索共用（build.mjs 嵌入 app.js，build-series.mjs 直接执行）。
// C = BOOK.calendar，range = BOOK.range，eras(y) 返回该年各家纪年 [{d: 国号, s: '黄初二年'}]。
// 只有一家纪年时不加国号；多家并列时加国号（鲁庄公十年 · 周庄王十三年），s 已以国号开头的不重复。
// 各家在某年的纪年：引擎 eras() 与目录页 erasOf() 共用。C.eras 每项 [起年, 年号, 起年记作第几年 = 1, 改元的公历月份]；
// 同一年先后改元的（嗣圣、文明、光宅），这一年合写作“嗣圣、文明、光宅元年”；C.zai 让天宝三载至至德三载写“载”
const cnNumC = n => { const D = '〇一二三四五六七八九'; if (n === 1) return '元'; if (n < 10) return D[n];
  // 百以上（如周赧王、昭王纪年以外少见，备用）：一百零五、一百二十
  if (n >= 100) { const h = Math.floor(n / 100), r = n % 100; return D[h] + '百' + (r === 0 ? '' : r < 10 ? '〇' + D[r] : (r < 20 ? '一' : '') + cnNumC(r)); }
  const t = Math.floor(n / 10), o = n % 10; return (t === 1 ? '' : D[t]) + '十' + (o ? D[o] : ''); };
const zaiOfC = (C, y, k) => { const z = Array.isArray(C.zai) ? C.zai : (C.zai || {})[k]; return z && y >= z[0] && y <= z[1] ? '载' : '年'; };
// 不立年号的一家（中统以前的蒙古）：C.eras 写 [起年, '#干支']，按公历年的干支记作“丙寅年”
// 公元前的年份先换成天文纪年（前 1 年 = 0 年），公历没有 0 年
const ganzhiC = y => { const g = (((y < 0 ? y + 1 : y) - 4) % 60 + 60) % 60; return '甲乙丙丁戊己庚辛壬癸'[g % 10] + '子丑寅卯辰巳午未申酉戌亥'[g % 12]; };
const eraLabel = (C, k, it, y, all) => {
  if (it[1] === '#干支') return ganzhiC(y) + '年';
  const n = y - it[0] + (it[2] || 1) - (it[0] < 0 && y > 0 ? 1 : 0);
  const same = n === 1 && all ? all.filter(x => x[0] === y && (x[2] || 1) === 1) : [];
  return (same.length > 1 ? same.map(x => x[1]).join('、') : it[1]) + cnNumC(n) + zaiOfC(C, y, k);
};
// t：精确到月的时间（y + (月 - 1) / 12），给 C.label(y, t) 判断年中换届、改元（BOOK.calendar.label 按 T(年, 月) 比较的写 t）；不给时按 y
function erasFor(C, y, t) {
  if (C.label) return C.label(y, t ?? y) || [];
  const out = [];
  for (const k of Object.keys(C.eras || {})) {
    const span = (C.spans || {})[k]; if (span && (y < span[0] || y > span[1])) continue;
    let e = null; for (const it of C.eras[k]) if (it[0] <= y) e = it;
    // 年号写作 null 的一项表示这一家从此年起中断纪年（如武周代唐的 691–704 年）
    if (e && e[1]) out.push({ d: k, s: eraLabel(C, k, e, y, C.eras[k]) });
  }
  return out;
}
// 本年改元的 cur 尚未生效时，事件所在月份用的年号：往前找，同一年先后改元两次的（契丹大同、天禄）取月份已到的那一个
const prevEra = (list, cur, y, mon) => {
  // 没写改元月份的同年年号：只有这一家的第一个年号（建国当年，如南明弘光）算从年初起，其余的（唐隆）不知何时改元，跳过
  for (let i = list.indexOf(cur) - 1; i >= 0; i--) { const it = list[i]; if (it[0] < y || (it[0] === y && (it[3] ? mon >= it[3] : i === 0))) return it; }
  return null;
};
const eraFmt = x => (x.d && !x.s.startsWith(x.d) ? x.d : '') + x.s;
function calText(e, C, range, eras) {
  const es0 = eras(e.y, e.y + ((e.mo || 1) - 1) / 12);
  if (!e.cal) {
    // 没写原书纪年的事件：年中改元、建国的（eras 第四项），按事件月份取新旧年号，事件在建国之前的不列
    const es = es0.map(x => {
      const list = (C.eras || {})[x.d] || [], cur = list.filter(it => it[0] <= e.y).pop(), sp0 = (C.spans || {})[x.d];
      if (sp0 && sp0[2] && sp0[1] === e.y && e.mo >= sp0[2]) return null;
      if (!cur || cur[0] !== e.y || (cur[2] || 1) > 1 || !cur[3] || e.mo >= cur[3]) return x;
      const prev = prevEra(list, cur, e.y, e.mo), sp = (C.spans || {})[x.d];
      // 正月改元（第四项不大于 2）之前的一两个月是夏历上一年的岁末，旧年号按上一年记（中平六年十二月，不是“中平七年”）
      const py = cur[3] <= 2 ? (e.y === 1 ? -1 : e.y - 1) : e.y;
      return prev && prev[1] && !(sp && sp[0] === e.y && sp[0] > range[0]) ? { d: x.d, s: eraLabel(C, x.d, prev, py, null) } : null;
    }).filter(Boolean);
    return !es.length ? '' : es.length === 1 ? es[0].s : es.map(eraFmt).join(' · ');
  }
  // 春秋卷：cal 用鲁历，补周王纪年（王年踰年改元，按公历年即可）
  if (C.label) {
    const hit = es0.filter(x => e.cal.includes(x.s)); if (!hit.length) return e.cal;
    return [e.cal, ...es0.filter(x => !hit.some(h => h.d === x.d)).map(eraFmt)].join(' · ');
  }
  // 年号纪年：由 cal 开头的年号名与年数（“年”或天宝至德间的“载”）推出它实际所在的年份。年中改元（嘉平六年二月，公历年表已是正元元年）、
  // 夏历十二月折成公历次年（建兴六年十二月）时，这一年与事件的公历年不同；同名年号（蜀、吴都有建兴）按年份区分
  const N = '〇一二三四五六七八九', d1 = c => Math.max(0, N.indexOf(c || '〇'));
  const num = s => (s === '元' ? 1 : s.includes('十') ? (d1(s.split('十')[0]) || 1) * 10 + d1(s.split('十')[1]) : d1(s));
  // 上一年：公历无 0 年，公元 1 年的上一年是前 1 年（-1）
  const prevY = e.y === 1 ? -1 : e.y - 1, nextY = e.y === -1 ? 1 : e.y + 1;
  let own = null, yr = e.y, best = 0, ownSt = -Infinity, byGz = false;
  // cal 可以带国号（“魏正始十年”“后赵建武四年”）：去掉与该家国号相同的前缀再匹配年号名
  for (const d of Object.keys(C.eras || {})) for (const [st, name, n0 = 1] of C.eras[d]) {
    if (!name || name[0] === '#') continue;
    const body = e.cal.startsWith(d + name) ? e.cal.slice(d.length) : e.cal;
    // 两家同名年号推出同一年的（晋、汉都有天福十二年），取后起的一家
    if (name.length < best || !body.startsWith(name)) continue;
    const m = body.slice(name.length).match(/^(元|[〇一二三四五六七八九十]+)[年载]/); if (!m) continue;
    // 接续纪年（[936, '长兴', 7]）只认第 n0 年以后，长兴元年仍归原来的一家
    if (num(m[1]) < n0) continue;
    let y = st + num(m[1]) - n0; if (st < 0 && y >= 0) y++;
    // 周正的正月（夏历十一月）落在公历上一年末：年号所在年份比事件的公历年晚一年
    if ((y === e.y || y === prevY || y === nextY) && !(name.length === best && st <= ownSt)) { own = d; yr = y; best = name.length; ownSt = st; }
  }
  // 以干支记年的 cal（蒙古“十二年丁丑秋八月”“岁壬戌”“己未九月”）：由干支推出年份，归不立年号、按干支记年的一家（'#干支'）；
  // 那一年这一家还没开始干支记年的（1206 年以前），不归哪一家，其他各家照补
  if (!own) {
    const gm = e.cal.match(/^(?:岁|(?:元|[〇一二三四五六七八九十]+)年)?([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])/);
    const gy = gm && [e.y, prevY, nextY].find(y => ganzhiC(y) === gm[1]);
    if (gy != null) {
      yr = gy; own = ''; byGz = true;
      for (const d of Object.keys(C.eras || {})) { const it = C.eras[d].filter(x => x[0] <= gy).pop(); if (it && it[1] === '#干支') own = d; }
    }
  }
  if (own === null) {
    // 推不出年份（如“景元年间”）时，只按本年与上一年在用的年号名定所属，多家并列时加国号
    const nm = x => x.s.replace(/(元|[〇一二三四五六七八九十]+)[年载]$/, '');
    const ds = [...new Set([...es0, ...eras(prevY)].filter(x => nm(x) && (e.cal.startsWith(nm(x)) || e.cal.startsWith(x.d + nm(x)))).map(x => x.d))];
    return es0.length > 1 && ds.length === 1 && !e.cal.startsWith(ds[0]) ? ds[0] + e.cal : e.cal;
  }
  // 夏历十二月折成公历次年的（yr 比事件公历年早一年），e.y 才开始的一家若在 yr 年末已改元（第四项写 13），也要补出
  const es = eras(yr), es1 = yr < e.y ? eras(e.y).filter(x => !es.some(z => z.d === x.d)).map(x => ({ ...x, late: 1 })) : [];
  // 事件月份折算到 yr 这一年（夏历十二月折成公历次年的，算作 yr 的第 13 个月）
  const mon = e.mo + 12 * (e.y - yr);
  // 他家的元年（年中改元）与卷末之前结束的最后一年（年中亡国）未必覆盖事件所在月份，不补；纪年写到卷末只是本卷止于此年。
  // spans 写第三项（亡国或停用的公历月份）时，这一年在此月之前的事件照补
  const ends = x => { const sp = (C.spans || {})[x.d]; return sp && sp[1] === yr && (sp[2] ? mon >= sp[2] : sp[1] < range[1]); };
  // 他家这一年改元的：给了改元月份（C.eras 第四项）就按事件月份取新旧年号，没给的不补
  const other = x => {
    const list = (C.eras || {})[x.d] || [], cur = list.filter(it => it[0] <= yr).pop();
    if (x.late) {
      if (cur && cur[1] && cur[0] === yr && cur[3] && mon >= cur[3]) return eraLabel(C, x.d, cur, yr, null);
      // e.y 年初才建立的一家（中华民国 1912 年 1 月），事件在夏历上一年的岁末：按公历月份比对建立月份（第四项）
      const c2 = list.filter(it => it[0] <= e.y).pop();
      return c2 && c2[1] && c2[0] === e.y && c2[3] && e.mo >= c2[3] ? eraLabel(C, x.d, c2, e.y, null) : null;
    }
    if (!cur || !cur[1]) return null;
    // 第三项大于 1 的（[558, '明帝', 2]）是接续纪年，不是这一年改元
    if (cur[0] !== yr || ((cur[2] || 1) > 1 && !cur[3])) return x.s;
    if (!cur[3]) return null;
    if (mon >= cur[3]) return eraLabel(C, x.d, cur, yr, null);
    const prev = prevEra(list, cur, yr, mon);
    const sp = (C.spans || {})[x.d];
    return prev && prev[1] && !(sp && sp[0] === yr && sp[0] > range[0]) ? eraLabel(C, x.d, prev, yr, null) : null;
  };
  // cal 里已写了的不再补（干支记年的“己未年”，cal 写作“蒙古九年己未”也算写了）
  const said = t => e.cal.includes(t) || (/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]年$/.test(t) && e.cal.includes(t.slice(0, 2)));
  const more = [...es, ...es1].filter(x => x.d !== own && !ends(x)).map(x => ({ d: x.d, s: other(x) })).filter(x => x.s && !said(x.s));
  // 只剩本家一种纪年时不加国号；按干支推出的，这一年有几家并列时也加（“蒙古壬寅年秋七月（宋淳祐二年）”）
  const head = (more.length || (byGz && es.length > 1)) && own && !e.cal.startsWith(own) ? own + e.cal : e.cal;
  return [head, ...more.map(eraFmt)].join(' · ');
}
