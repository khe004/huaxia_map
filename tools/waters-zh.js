// 新底图（美洲、非洲、西域、东北亚、南洋、大洋洲）水系 geo.json 的河湖名汉化：Natural Earth 原名 → 中文通行译名。
// 用法：node tools/waters-zh.js（就地改写 basemaps/<底图>/geo.json；已是中文的名字不动，词表里没有的拉丁名会列出来）
// 重新生成某个底图的水系后再跑一遍即可。
const fs = require('fs'), path = require('path');
const COMMON = {
  // 美洲：湖泊
  'Baker Lake': '贝克湖', 'Cayuga Lake': '卡尤加湖', 'Churchill Lake': '丘吉尔湖', 'Cree Lake': '克里湖', 'Dubawnt Lake': '杜邦特湖',
  'Flathead Lake': '弗拉特黑德湖', 'Iliamna Lake': '伊利亚姆纳湖', 'Kasba Lake': '卡斯巴湖', 'Keuka Lake': '基尤卡湖', 'Lac la Martre': '马特尔湖',
  "Lac-à-l'Eau-Claire": '清水湖', 'Lago Argentino': '阿根廷湖', 'Lago Buenos Aires': '布宜诺斯艾利斯湖', 'Lago Llanquihue': '扬基韦湖',
  'Laguna Madre': '马德雷潟湖', 'Lake Claire': '克莱尔湖', 'Lake Manitoba': '马尼托巴湖', 'Lake Mistassini': '米斯塔西尼湖', 'Lake Nipigon': '尼皮贡湖',
  'Lake Nipissing': '尼皮辛湖', 'Lake Saint Clair': '圣克莱尔湖', 'Lake Sakami': '萨卡米湖', 'Lake Tahoe': '太浩湖', 'Lake Winnebago': '温尼贝戈湖',
  'Lake Winnipegosis': '温尼伯戈西斯湖', 'Mar Chiquita': '奇基塔湖', 'McLeod Bay': '麦克劳德湾', 'Nettilling Lake': '内蒂灵湖', 'North Channel': '北水道',
  'Oneida Lake': '奥奈达湖', 'Reindeer Lake': '驯鹿湖', 'Saginaw Bay': '萨吉诺湾', 'Salton Sea': '索尔顿湖', 'Scott Lake': '斯科特湖',
  'Seneca Lake': '塞尼卡湖', 'St. Marys River': '圣玛丽斯河', 'Teshekpuk Lake': '特舍克普克湖', 'Whitefish Bay': '怀特菲什湾',
  'Wollaston Lake': '沃拉斯顿湖', 'Yellowstone Lake': '黄石湖',
  // 美洲：河流
  Alabama: '亚拉巴马河', Albany: '奥尔巴尼河', Athabasca: '阿萨巴斯卡河', Back: '巴克河', Beaver: '比弗河', 'Braco Menor': '小布拉库河',
  Branco: '布朗库河', Chattahoochee: '查塔胡奇河', Chattooga: '查图加河', Chixoy: '奇绍伊河', Chubut: '丘布特河', Churchill: '丘吉尔河',
  Copper: '铜河', Coppermine: '科珀曼河', Culuene: '库鲁埃内河', 'Double Mountain Fork Brazos': '布拉索斯河双山支流', Finlay: '芬利河',
  'Great Pee Dee': '大皮迪河', Holston: '霍尔斯顿河', 'Indaiá': '因代亚河', Jequitinhonha: '热基蒂尼奥尼亚河', Juruena: '茹鲁埃纳河',
  Klamath: '克拉马斯河', Koyukuk: '科尤库克河', Kuskokwim: '卡斯科奎姆河', 'N. Fork Kuskokwim': '卡斯科奎姆河北支', 'La Grande': '拉格朗德河',
  Liard: '利亚德河', Madison: '麦迪逊河', Mendoza: '门多萨河', 'Neuquén': '内乌肯河', Paraiba: '帕拉伊巴河', 'Paranaíba': '巴拉那伊巴河',
  'Pend Orielle': '彭德奥雷利河', Pit: '皮特河', Porcupine: '波丘派恩河', Rainy: '雷尼河', Rupert: '鲁珀特河', 'S. Branch Potomac': '波托马克河南支',
  'Saint John': '圣约翰河', 'Santa Cruz': '圣克鲁斯河', Skeena: '斯基纳河', Sprague: '斯普拉格河', 'St. Clair': '圣克莱尔河', Stikine: '斯蒂金河',
  Susitna: '苏西特纳河', Tanana: '塔纳纳河', Teslin: '特斯林河', Thelon: '塞隆河', Trinity: '特里尼蒂河', Tugaloo: '图加卢河', Verde: '贝尔德河',
  Willamette: '威拉米特河', Winnipeg: '温尼伯河', Yadkin: '亚德金河',
  // 非洲（及图边的西亚几条）
  Akobo: '阿科博河', Alima: '阿利马河', 'Aoukalé': '奥卡莱河', Aruwimi: '阿鲁维米河', Atshan: '阿特尚河', Auob: '奥布河', 'Aïna': '艾纳河',
  'Bagoé': '巴戈埃河', 'Bahr Aouk': '奥克河', 'Bahr el  Zeraf': '宰拉夫河', Bakoy: '巴科伊河', Bamingui: '巴明吉河', Bandama: '邦达马河',
  'Bandama Blanc': '白邦达马河', Bani: '巴尼河', 'Baoulé': '巴乌莱河', Betsiboka: '贝齐布卡河', Bomu: '姆博穆河', Bunga: '本加河', Busira: '布西拉河',
  Caledon: '卡利登河', Cess: '塞斯河', Ceyhan: '杰伊汉河', Chambeshi: '钱贝西河', Chinko: '欣科河', Chobe: '乔贝河', Cuando: '宽多河', Cuito: '奎托河',
  Dja: '德贾河', Dongwe: '东圭河', Ebola: '埃博拉河', Fimi: '菲米河', Gamka: '甘卡河', Gamtoos: '甘图斯河', Gombe: '贡贝河', Gongola: '贡戈拉河',
  Gourits: '古里茨河', 'Great Kei': '大凯河', 'Great Ruaha': '大鲁阿哈河', Gwayi: '圭伊河', 'Gêba': '热巴河', Hadejia: '哈代贾河', Igombe: '伊贡贝河',
  Inkisi: '因基西河', Ituri: '伊图里河', Ivindo: '伊温多河', Jordan: '约旦河', Kabompo: '卡邦波河', Kaduna: '卡杜纳河', 'Kadéï': '卡代河',
  Kangen: '坎根河', Karkheh: '卡尔黑河', Kibali: '基巴利河', 'Komadugu Yobe': '约贝河', 'Komoé': '科莫埃河', Kotto: '科托河', Kouilou: '库伊卢河',
  Koukourou: '库库鲁河', Kwilu: '奎卢河', Licungo: '利昆古河', Ligonha: '利贡亚河', Linyanti: '林扬蒂河', Lobaye: '洛巴耶河', Lokoro: '洛科罗河',
  Lom: '洛姆河', Lomami: '洛马米河', Lua: '卢阿河', Luapula: '卢阿普拉河', Lucala: '卢卡拉河', Lufira: '卢菲拉河', Lukenie: '卢肯尼河',
  Lukuga: '卢库加河', Lungwebungu: '伦圭本古河', Luvua: '卢武阿河', Luwegu: '卢韦古河', 'Lúrio': '卢里奥河', Malagarasi: '马拉加拉西河',
  Mananantanana: '马纳南塔纳纳河', Mangoky: '曼戈基河', Mania: '马尼亚河', Maningory: '马宁古里河', Maputo: '马普托河', Marico: '马里科河',
  Mariga: '马里加河', Mazoe: '马佐埃河', Mbam: '姆巴姆河', Mbini: '姆比尼河', Mogalakwena: '莫加拉奎纳河', Molopo: '莫洛波河', Mongala: '蒙加拉河',
  Ngounie: '恩古涅河', Niari: '尼阿里河', Notwani: '诺特瓦尼河', Ogun: '奥贡河', Olifants: '奥勒芬兹河', Onilahy: '奥尼拉希河', Oti: '奥蒂河',
  'Oued Sebou': '塞布河', Ouham: '瓦姆河', 'Ouémé': '韦梅河', Pangani: '潘加尼河', Pibor: '皮博尔河', Pongola: '蓬戈拉河', 'Punguè': '蓬圭河',
  'Qezel Owzan': '克孜勒乌赞河', Rokel: '罗克尔河', Ruki: '鲁基河', Rungwa: '伦格瓦河', Rusizi: '鲁济济河', Sankuru: '桑库鲁河', Sassandra: '萨桑德拉河',
  Sefid: '塞菲德河', Semliki: '塞姆利基河', Shama: '沙马河', Shangani: '尚加尼河', Sokoto: '索科托河', Sous: '苏斯河', 'St. Paul': '圣保罗河',
  Tshuapa: '楚阿帕河', Tsiribihina: '齐里比希纳河', Tugela: '图盖拉河', Ugalla: '乌加拉河', Umzingwani: '姆津瓜尼河', Vina: '维纳河', Wami: '瓦米河',
  // 西域
  Beas: '比亚斯河', Chenab: '杰纳布河', Chulym: '丘雷姆河', Chulyshman: '丘雷什曼河', Dali: '大理河', Dam: '当曲', Don: '顿河', Hong: '红河',
  Hudi: '淮河', Kondoma: '孔多马河', 'Lower Tunguska': '下通古斯卡河', Mana: '马纳河', Maquan: '马泉河', Qumar: '楚玛尔河', 'Shishhid Gol': '锡什希德河',
  Sutlej: '萨特莱杰河', Wujia: '乌加河', Za: '扎曲', 'Za’gya': '扎加藏布',
  // 东北亚、南洋、大洋洲（中国东南诸江 + 婆罗洲、新几内亚、澳新）
  'Daguan Hu': '大官湖', 'Long Hu': '龙感湖', 'Liangzi Hu': '梁子湖', 'Poyang Hu': '鄱阳湖', 'Lake Disappointment': '失望湖', 'Lake Eyre North': '北艾尔湖',
  Krong: '斯雷博克河', Bajang: '拉让江', Baliem: '巴列姆河', Barito: '巴里托河', Barwon: '巴旺河', Bei: '北江', Blackwood: '布莱克伍德河', Buller: '布勒河',
  Cagayan: '卡加延河', 'Chang Jiang': '长江', Yangtze: '长江', Clarence: '克拉伦斯河', Daly: '戴利河', Dong: '东江', Fuchun: '富春江', Gan: '赣江',
  Hawea: '哈威亚河', Igan: '伊甘河', Kapuas: '卡普阿斯河', Katherine: '凯瑟琳河', Kawarau: '卡瓦劳河', Kayan: '卡扬河', Mackenzie: '麦肯齐河',
  Macquarie: '麦夸里河', Mahakam: '马哈坎河', Manawatu: '马纳瓦图河', Mataura: '马陶拉河', Min: '闽江', Mitchell: '米切尔河', Mohaka: '莫哈卡河',
  Oreti: '奥雷蒂河', Ou: '瓯江', Quan: '黔江', Rangitikei: '朗伊蒂凯河', Roper: '罗珀河', Taieri: '泰埃里河', Tamar: '塔马河', Taritatu: '塔里塔图河',
  Tongariro: '汤加里罗河', Waimakariri: '怀马卡里里河', Wairau: '怀劳河', Weir: '韦尔河', Xi: '西江', Xiang: '湘江', Xun: '浔江', Yu: '郁江', Yuan: '沅江',
};
// 个别底图的专名与无名要素（按 [类别, 序号]）
const LOCAL = {
  dongbeiya: { fix: { 'rv:15': '吴淞江', 'rv:40': '裕溪河', 'lk:4': '梁子湖', 'lk:5': '梁子湖' }, ren: { '通宁河': '图姆宁河' } },
};
const BMS = ['meizhou', 'feizhou', 'africa', 'xiyu', 'dongbeiya', 'nanyang', 'dayang'];
const latin = n => /[A-Za-z]/.test(n);
for (const b of BMS) {
  const f = path.join(__dirname, '..', 'basemaps', b, 'geo.json'), G = JSON.parse(fs.readFileSync(f, 'utf8')), L = LOCAL[b] || {};
  let n = 0; const miss = new Set();
  for (const k of ['rv', 'lk']) G[k].features.forEach((ft, i) => {
    const p = ft.properties, fx = (L.fix || {})[k + ':' + i];
    if (fx && p.n !== fx) { p.n = fx; n++; return; }
    if ((L.ren || {})[p.n]) { p.n = L.ren[p.n]; n++; return; }
    if (p.n && latin(p.n)) { if (COMMON[p.n]) { p.n = COMMON[p.n]; n++; } else miss.add(p.n); }
  });
  fs.writeFileSync(f, JSON.stringify(G));
  console.log(b, '改', n, miss.size ? '未收：' + [...miss].join('、') : '');
}
