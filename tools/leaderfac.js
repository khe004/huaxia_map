// 用法：node tools/leaderfac.js [书 …]：找出在 FACTIONS 中有专属势力、人物表里却仍归在别的势力下的首领。
// 判定：势力在本卷任一时刻的图例名称或地图标签（name / mapName）里写出了某人的名字（两字以上），而此人在 PEOPLE_RAW 中不属于该势力。
// 另列出势力名里写出、本卷人物表却没有收录的人（名字取自全部各卷人物表与 books/_people.js）。
// 一人先后为几个势力之首的（如先属旧朝、后自立），人物表只能填一个：取其一生主要所属，核对后写进 OK：'书:人名'。
const fs = require('fs'), vm = require('vm'), path = require('path');
const R = require('./root.js').R;
const ids = process.argv.slice(2).length ? process.argv.slice(2) : require('./books.js')();
const OK = new Set([
  'sanshi:西班牙的腓力三世', 'sanshi:西班牙的腓力四世', 'sanshi:普法尔茨的腓特烈五世', // 腓特烈五世：普法尔茨选帝侯，只做了一冬波希米亚国王； // 兼领葡萄牙（1580–1640）
  'feili:西班牙的腓力二世', 'feili:查理五世', 'fuwang:西班牙的腓力二世', // 美洲卷七：腓力二世 1580 年兼领葡萄牙
  // 腓力二世 1580 年兼领葡萄牙；查理五世本卷开头已把帝国交给斐迪南
  'chuhan:韩信',  // 汉所封齐王、楚王，楚汉战争中一直是汉将
  'chuhan:彭越',  // 汉所封梁王，楚汉战争中附汉
  'chibi:张燕',
  'junshitanding:尤利安', // 先为高卢军团拥立的奥古斯都，后为唯一的皇帝
  'hanghai:哈布斯堡的马克西米利安', 'hanghai:查理五世', // 查理五世：本卷先为卡斯蒂利亚与阿拉贡国王，卷末当选皇帝
   'xianluo:哈布斯堡的马克西米利安', // 1477 年娶勃艮第的玛丽，勃艮第遗产的共同统治者；本卷主要作为皇帝之子出现
  'kelaodi:加尔巴', 'kelaodi:维特利乌斯', 'kelaodi:韦斯巴芗', // 四帝之年：先为起兵一方之首，后为罗马皇帝   // 黑山军 205 年降曹，本卷（200–220）主要是曹操部属
]);
// 势力名里写出、但不必收入人物表的（只作年代标识或泛称）：'书:人名'
const NAMED_OK = new Set(['saman:马蒙', 'saman:塔希尔', // 西域卷八：花剌子模的马蒙家族、塔希尔王朝，是家族与王朝名，不是阿拔斯的马蒙与塔希尔本人
  'zhimindi:佩德罗二世', 'zhengba:佩德罗二世', // 美洲卷八、九：葡萄牙国王佩德罗二世，与巴西皇帝同名，本卷事件不涉其本人
  'chahetai:察合台', 'chahetai:穆扎法尔', 'tiemuer:穆扎法尔', 'tiemuer:察合台', 'xibanni:察合台', 'zhunge:察合台', 'aolang:苏莱曼一世', 'akeba:沙·米尔', 'zhusudan:沙·米尔', 'haidu:察合台', 'nanpo:察合台', 'hongjin:察合台', 'poyang:察合台', 'buyuer:察合台', 'jingnan:察合台', 'tumu:察合台', 'duomen:察合台', 'gengxu:察合台', 'erzhan:侯赛因','erzhan:奥斯曼','erzhan:阿里','erzhan:鲁米','erzhan:若阿尚·缪拉','erzhan:侯赛因·本·阿里', 'yizhan:奥斯曼', 'yizhan:威廉二世', 'yizhan:鲁米', 'yizhan:若阿尚·缪拉', 'hanghai:腓特烈三世', 'diguo:若阿尚·缪拉', 'diguo:鲁米', 'diguo:威廉二世', 'diguo:奥斯曼', 'diguo:斯坦尼斯瓦夫·奥古斯特·波尼亚托夫斯基', 'diguo:乔治一世', 'diguo:亚历山大三世', 'daqiyi:亚历山大三世', 'yingshu:亚历山大三世', 'napolun:威廉一世', 'salading:威廉一世', 'tongyi:奥斯卡一世', 'tongyi:若阿尚·缪拉', 'tongyi:利奥波德二世', 'tongyi:斐迪南二世', 'tongyi:阿里', 'tongyi:奥斯曼', 'tongyi:穆罕默德', 'tongyi:奥托', 'tongyi:穆罕默德·阿里', 'tongyi:斯坦尼斯瓦夫·奥古斯特·波尼亚托夫斯基', 'tongyi:利奥波德一世', 'weiyena:若阿尚·缪拉', 'weiyena:奥斯曼', 'weiyena:亚历山大一世', 'weiyena:斯坦尼斯瓦夫·奥古斯特·波尼亚托夫斯基', 'weiyena:利奥波德一世', 'napolun:斯坦尼斯瓦夫·奥古斯特·波尼亚托夫斯基', 'napolun:亚历山大一世', 'napolun:奥斯曼', 'geming:乔治三世', 'geming:奥斯曼', 'geming:玛丽亚一世', 'meiguo:奥斯曼', 'meiguo:腓特烈二世', 'xuren:乔治二世', 'pulushi:腓力五世', 'pulushi:彼得一世', 'pulushi:彼得', 'pulushi:奥斯曼', 'pulushi:腓特烈二世', 'beide:彼得一世', 'beide:彼得', 'beide:苏莱曼一世', 'beide:奥斯曼', 'beide:腓力五世', 'taiyang:彼得一世', 'taiyang:彼得', 'taiyang:阿方索六世', 'taiyang:苏莱曼一世', 'taiyang:奥斯曼', 'taiyang:腓力四世', 'sanshi:弗雷德里克三世', 'sanshi:亨利四世', 'sanshi:腓力二世', 'sanshi:穆罕默德', 'sanshi:奥斯曼', 'sanshi:腓力三世', 'sanshi:腓力四世', 'feili:西班牙的腓力三世', 'feili:亨利四世', 'feili:腓力二世', 'feili:奥斯曼', 'feili:亨利二世', 'feili:亨利三世', 'feili:腓力三世', 'gaige:腓力二世', 'gaige:帖木儿', 'gaige:奥斯曼', 'gaige:路易二世', 'gaige:亨利二世', 'gaige:曼努埃尔一世', 'hanghai:盖隆', 'hanghai:帖木儿', 'hanghai:奥斯曼', 'hanghai:路易二世', 'hanghai:安娜', 'hanghai:曼努埃尔一世', 'hanghai:亨利七世', 'xianluo:盖隆', 'xianluo:亨利六世', 'xianluo:帖木儿', 'xianluo:奥斯曼', 'xianluo:弗拉基米尔', 'luoma:马麦', 'buni:马麦', 'zhende:亨利四世', 'zhende:亨利五世', 'zhende:亨利六世', 'zhende:奥斯曼', 'zhende:弗拉基米尔', 'heisi:约翰二世', 'heisi:查理五世', 'heisi:查理六世', 'heisi:弗拉基米尔', 'heisi:阿森', 'heisi:奥斯曼', 'dongjin:腓力六世', 'aka:奥斯曼', 'aka:亨利三世', 'aka:弗拉基米尔', 'aka:赞吉', 'aka:阿森', 'jiaohuang:马略', 'jiaohuang:亨利三世', 'jiaohuang:弗拉基米尔', 'jiaohuang:赞吉', 'jiaohuang:阿森', 'weijing:赞吉', 'salading:马略', 'salading:法蒂玛', 'salading:弗拉基米尔', 'salading:鲁本', 'salading:威廉二世', 'salading:熙德', 'xuren:马略', 'xuren:法蒂玛', 'qiannian:法蒂玛', 'weijing:罗曼努斯二世', 'qiannian:马蒙', 'qiannian:阿尔帕德', 'weijing:法蒂玛', 'weijing:鲁斯塔姆', 'weijing:塔希尔', 'chaliman:君士坦丁', 'chaliman:米海尔三世', 'chaliman:鲁斯塔姆', 
  'zhaoxuan:狐鹿姑单于', 'zhaoxuan:乌珠留若鞮单于', // 匈奴图例按年标注在位单于，本卷事件不涉其本人
  'qunxiong:檀石槐', 'chibi:檀石槐',               // “檀石槐后裔诸部”是泛称
  'sanguo:刘焉', 'sanguo:士燮', 'sanguo:张杨', 'sanguo:公孙度', // 《三国演义》单行本：图例沿用割据者名，演义情节未写其人
  'bawang:王伦',                                   // “赵王伦”里的“王伦”，与南宋使臣王伦同名，不是其人
  'yuanjia:刘义',
  'beifa:达赖喇嘛',
  'kangzhan:溥仪', 'kangzhan:热振',                // 伪满、西藏的图例名沿用前后各卷，本卷没有其事件
  'buni:托勒密二世', 'buni:安提柯二世',            // 西方卷十三：希腊化诸王国的图例按年标注在位君主，本卷事件不涉其本人
  'buni:欧迈尼斯一世', 'buni:托勒密三世', 'buni:托勒密五世', 'dongjin:托勒密五世', 'dongjin:塞琉古四世', 'dongjin:托勒密六世', 'dongjin:托勒密八世', // 同上（卷十三、十四）：这些君主在希腊化卷里有传
  'qingtong:加尔巴',                                  // “哈尼加尔巴特”里的“加尔巴”，不是罗马皇帝加尔巴
  'junshitanding:马克西米努斯',                    // “马克西米努斯·代亚”里的“马克西米努斯”，不是卷二十的色雷斯人马克西米努斯
  'wuxian:卡西乌斯',                               // “阿维狄乌斯·卡西乌斯”里的“卡西乌斯”，不是刺杀恺撒的卡西乌斯
  'buni:盖塔', 'dongjin:盖塔', 'sula:盖塔', 'kaisa:盖塔', 'aogusidu:盖塔', 'kelaodi:盖塔', // 民族名“盖塔人”里的“盖塔”，不是卷二十的皇帝盖塔
  'buni:欧迈尼斯', 'sula:欧迈尼斯',                // “欧迈尼斯一世 / 三世”里的“欧迈尼斯”，不是卷十一的卡尔迪亚人欧迈尼斯
  'bosi:阿里', 'jiye:阿里',                        // “阿里亚”“阿里阿拉特一世”里的“阿里”，不是卷二十四的哈里发阿里
  'wuxian:萨摩',
  'weimaya:君士坦丁',                               // “君士坦丁四世 / 五世”里的“君士坦丁”，不是君士坦丁大帝                                   // “萨摩斯”里的“萨摩”，不是卷二十四的斯拉夫王萨摩
  'jiduo:旃陀罗笈多',                               // “旃陀罗笈多一世 / 二世”里的“旃陀罗笈多”，不是孔雀王朝的旃陀罗笈多
  'jiduo:龙树',                                     // 地名“龙树山”里的“龙树”
  'kangzhan:甘宁', 'shengli:甘宁',                                 // “陕甘宁边区”里的“甘宁”，与三国吴将甘宁同名，不是其人                               // 西藏的图例名沿用前后各卷，本卷没有西藏的事件                                  // “刘义符”里的“刘义”，与南宋襄阳别将刘义同名，不是其人
]);
const ALL = new Set();
{ const pc = {}; vm.createContext(pc); vm.runInContext(fs.readFileSync(R + '/books/_people.js', 'utf8') + ';this.P=PEOPLE_COMMON', pc); Object.keys(pc.P).forEach(k => ALL.add(k));
  for (const id of require('./books.js')()) { const c = {}; vm.createContext(c); vm.runInContext(fs.readFileSync(`${R}/books/${id}/book.js`, 'utf8') + ';this.R=PEOPLE_RAW', c); c.R.forEach(p => ALL.add(p[0])); } }
let n = 0;
for (const id of ids) {
  const c = {}; vm.createContext(c);
  vm.runInContext(fs.readFileSync(`${R}/books/${id}/book.js`, 'utf8') + ';this.X={BOOK,FACTIONS,PEOPLE_RAW}', c);
  const { BOOK: B, FACTIONS: F, PEOPLE_RAW } = c.X, [Y0, Y1] = B.range;
  const lab = {};
  for (const f of Object.keys(F)) { const s = new Set();
    for (let t = Y0; t <= Y1 + 1; t += 1 / 12) { s.add(F[f].name(t)); if (F[f].mapName) s.add(F[f].mapName(t)); }
    // “某某专政 / 辅政”是该势力的权臣，不是首领，不算
    lab[f] = [...s].join('|').replace(/[^（）·|\s]+(专政|辅政)/g, ''); }
  const out = [];
  for (const [who, fac] of PEOPLE_RAW) {
    if (who.length < 2 || OK.has(`${id}:${who}`)) continue;
    const own = Object.keys(F).filter(f => lab[f].includes(who));
    if (own.length && !own.includes(fac)) out.push(`  ${who}：人物表归 ${fac}（${F[fac] ? F[fac].name(Y1) : '?'}），专属势力 ${own.map(f => `${f}（${lab[f].split('|').filter(x => x.includes(who))[0]}）`).join('、')}`);
  }
  const mine = new Set(PEOPLE_RAW.map(p => p[0]));
  // 只是本卷某个更长人名的一部分（如“刘武”之于“刘武周”）的不算
  const inLonger = (nm, s) => [...mine].some(m => m.length > nm.length && m.includes(nm) && s.split(m).join('').indexOf(nm) < 0);
  // 王号里的“王”字连着名字的（“东海王越”里的“王越”），不是名叫王某的人
  const inTitle = (nm, s) => nm[0] === '王' && [...s.matchAll(new RegExp(nm, 'g'))].every(m => m.index > 0 && /[\u4e00-\u9fff]/.test(s[m.index - 1]));
  for (const nm of ALL) if (nm.length >= 2 && !mine.has(nm) && !NAMED_OK.has(`${id}:${nm}`)) for (const f of Object.keys(F)) if (lab[f].includes(nm) && !inLonger(nm, lab[f]) && !inTitle(nm, lab[f])) out.push(`  ${nm}：写在势力 ${f}（${lab[f].split('|').find(x => x.includes(nm))}）的名称里，本卷人物表未收`);
  if (out.length) { console.log(`== ${id}`); out.forEach(l => console.log(l)); n += out.length; }
}
console.log(`共 ${n} 人`);
