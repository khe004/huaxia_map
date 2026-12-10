// 用法：node tools/coexist.js [书 …] [--th=10]：同一时期并存（同时出现在图例中）的势力两两色差（CIELAB ΔE），
// 低于阈值（默认 10，几乎分不出）的列出。接壤势力另由 tools/adjcolor.js 按 ΔE 20 检查。
const fs = require('fs'), vm = require('vm'), path = require('path');
const R = require('./root.js').R;
const args = process.argv.slice(2), th = +((args.find(a => a.startsWith('--th=')) || '--th=10').slice(5));
const ids = args.filter(a => !a.startsWith('--')).length ? args.filter(a => !a.startsWith('--')) : require('./books.js')();
const lab = h => { let [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c > .04045 ? ((c + .055) / 1.055) ** 2.4 : c / 12.92));
  const x = (r * .4124 + g * .3576 + b * .1805) / .95047, y = r * .2126 + g * .7152 + b * .0722, z = (r * .0193 + g * .1192 + b * .9505) / 1.08883;
  const f = t => (t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]; };
const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const NL = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'noland.json'), 'utf8')); } catch (e) { return {}; } })();
// 已核对、两边都是别的合集里的定色、改哪一个都会让寰宇页一地两色的：'书:势力|势力'
const OK = new Set(['tuolemi:lepidus|urewe', 'tiemuer:astrakhan|guanxi', 'chahetai:goldenhorde|ming', 'tiemuer:goldenhorde|ming', 'xibanni:astrakhan|guanxi', 'funan:ruokai|xinan', 'suketai:ruokai|zhaowa', 'ayutuoye:ruokai|zhaowa', 'ayutuoye:bengal|srivijaya', 'ayutuoye:butuan|liangwang', 'putaoya:ruokai|zhaowa', 'putaoya:koch|zhancheng', 'helan:koch|zhancheng', 'helan:daxi|manlajia', 'helan:shang|zhancheng', 'helan:ahom|boni', 'gongbang:ahom|boni', 'haixia:ahom|boni', 'fayin:ahom|boni', 'feilvbin:ahom|boni', 'feilvbin:faguo|usa', 'feilvbin:dutch|nanjing', 'feilvbin:ph|yogya', 'feilvbin:burc|wangwei', 'feilvbin:bnb|wangwei', 'zhanling:burc|wangwei', 'zhanling:dutch|nanjing', 'zhanling:bnb|wangwei', 'zhanling:ph|yogya', 'guafen:faguo|usa', 'guafen:local|nz', 'putaoya:castile|zhancheng', 'helan:castile|zhancheng', 'helan:portugal|shang', 'gongbang:mughal|toungoo', 'gongbang:castile|zhancheng', 'haixia:castile|zhancheng', 'funan:liuzhang|pyu', 'fayin:english|yingguo', 'feilvbin:english|yingguo', 'zhanling:english|yingguo', 'feilvbin:mataram|xingui', 'zhanling:mataram|xingui', 'akeba:mughal|pagan', 'akeba:portugal|safavid', 'aolang:portugal|safavid', 'beide:portugal|safavid', 'chake:chile|dutch', 'daqiyi:mughal|toungoo', 'daqiyi:portugal|safavid', 'daqiyi:portugal|travancore', 'dazhan:chile|dutch', 'diguo:portugal|safavid', 'duli:portugal|safavid', 'duli:portugal|travancore', 'erzhan:portugal|safavid', 'feili:portugal|safavid', 'fuwang:portugal|valdivia', 'gaige:portugal|safavid', 'geming:chile|dutch', 'geming:portugal|safavid', 'gongsi:mughal|toungoo', 'gongsi:portugal|safavid', 'gongsi:portugal|travancore', 'hanghai:portugal|safavid', 'lamei:chile|dutch', 'malata:mughal|toungoo', 'malata:portugal|safavid', 'malata:portugal|travancore', 'meiduli:dutch|tupac', 'meiguo:portugal|safavid', 'meixi:chile|dutch', 'meizhou:ag|nlk', 'nanbei:chile|dutch', 'nanya2:bd|mo', 'napolun:portugal|safavid', 'pulushi:portugal|safavid', 'sanmeng:chile|dutch', 'sanshi:portugal|safavid', 'taiji:portugal|safavid', 'taiyang:portugal|safavid', 'tongyi:portugal|safavid', 'weiyena:portugal|safavid', 'xijin:chile|dutch', 'xike:mughal|toungoo', 'xike:portugal|safavid', 'xike:portugal|travancore', 'yingshu:portugal|safavid', 'yingshu:portugal|travancore', 'yizhan:portugal|safavid', 'zhengfu:portugal|valdivia', 'zhusudan:portugal|safavid', 'aksum:urewe|vandals', 'songhai:qarmatians|wattasids', 'daxi:darfur|ndongo', 'daxi:anjou|swahili', 'daxi:anjou|mutapa', 'asandi:darfur|ndongo', 'asandi:anjou|swahili', 'asandi:anjou|mutapa', 'shengzhan:darfur|ndongo', 'shengzhan:anjou|swahili', 'shengzhan:anjou|mutapa', 'tanxian:darfur|ndongo', 'tanxian:anjou|swahili', 'tanxian:anjou|mutapa', 'guafen:darfur|ndongo', 'guafen:anjou|swahili', 'guafen:anjou|mutapa', 'guafen:buganda|savoy', 'guafen:liberia|savoy', 'tanxian:liberia|savoy', 'shengzhan:liberia|savoy', 'shengzhan:liberia|mazrui', 'zhimin:darfur|ndongo', 'zhimin:anjou|swahili', 'zhimin:anjou|mutapa', 'zhimin:liberia|savoy', 'qianye:darfur|ndongo', 'qianye:anjou|swahili', 'qianye:anjou|mutapa', 'qianye:liberia|savoy']); // 乌雷韦文化与汪达尔王国（均为别卷颜色）一在大湖地区、一在北非； // 荷兰、葡萄牙改用华夏舆图的颜色后，与智利、萨法维、特拉凡哥尔等相隔遥远的势力色近； // 阿斯特拉罕汗国（西方舆图）与关西七卫（华夏舆图）相隔数千里；若开（华夏舆图）与哀牢（华夏舆图）只并存到 69 年，相隔千里；若开与满者伯夷（均为华夏舆图的颜色）相隔数千里；孟加拉（天竺舆图）与三佛齐只并存到 1377 年，相隔两千里；蒲端与梁王（华夏舆图）一在棉兰老、一在云南；科奇（天竺舆图）与占城相隔两千里；《荷兰东印度公司》卷里大西余部、尚之信、阿霍姆（均为别卷颜色）与柔佛、占城、渤泥相隔甚远
let n = 0;
for (const id of ids) {
  const c = {}; vm.createContext(c);
  vm.runInContext(fs.readFileSync(`${R}/books/${id}/book.js`, 'utf8') + ';this.D={BOOK,FACTIONS,SEEDS_RAW,SNAPSHOTS}', c);
  const { BOOK, FACTIONS, SEEDS_RAW, SNAPSHOTS } = c.D;
  const S = SEEDS_RAW.split(/\s{2,}|\n+/).map(s => s.trim()).filter(Boolean).map(s => s.split('|'));
  let cur = S.map(() => BOOK.baseFaction); const seen = new Map();
  for (const [y, , ops] of SNAPSHOTS) {
    for (const [f, t] of ops) { const out = [];
      for (const k of t.split(/\s+/).filter(Boolean)) { if (k === '*') S.forEach((s, i) => out.push(i)); else if (k[0] === '@') S.forEach((s, i) => s[0] === k.slice(1) && out.push(i));
        else if (k[0] === '#') cur.forEach((g, i) => g === k.slice(1) && out.push(i)); else out.push(S.findIndex(s => s[1] === k)); }
      out.filter(i => i >= 0).forEach(i => { cur[i] = f; }); }
    // 没有地块的种子点（tools/noland.js 的结果）不进图例，不算并存
    const nl = new Set(NL[id] || []), u = [...new Set(cur.filter((f, i) => !nl.has(S[i][1])))].filter(f => FACTIONS[f]);
    for (const a of u) for (const b of u) if (a < b && !seen.has(a + '|' + b)) { const d = dE(FACTIONS[a].color, FACTIONS[b].color); if (d < th) seen.set(a + '|' + b, [d, y]); }
  }
  for (const [k, [d, y]] of seen) { const [a, b] = k.split('|'); if (OK.has(id + ':' + k)) continue; console.log(`${id}: ${a} ${FACTIONS[a].color} — ${b} ${FACTIONS[b].color}  ΔE ${d.toFixed(1)}（${y} 年起并存）`); n++; }
}
console.log(`共 ${n} 对并存势力 ΔE < ${th}`);
