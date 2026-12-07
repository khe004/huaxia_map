// 西域底图（西域舆图）：拼块由 tools/units-xiyu.js 生成；这里只是 tools/waters-ne.js 的水系配置
// 用法：node tools/waters-ne.js xiyu <数据目录>（数据目录另放 ne_10m_lakes_historic.geojson）
module.exports = {
  WATERS: {
    BOX: [44, 24.5, 120, 58],
    ZH: { 'Amu  Darya': '阿姆河', Panj: '喷赤河', Pamir: '帕米尔河', 'Syr  Darya': '锡尔河', Naryn: '纳伦河', Zarafshon: '泽拉夫尚河', Volga: '伏尔加河', Kama: '卡马河', Belaya: '别拉亚河', Ural: '乌拉尔河',
      Ertis: '额尔齐斯河', Ertix: '额尔齐斯河', Irtysh: '额尔齐斯河', Ob: '鄂毕河', Biya: '比亚河', Katun: '卡通河', 'Tom’': '托木河', Tobol: '托博尔河', Esil: '伊希姆河', Ishim: '伊希姆河', Ile: '伊犁河', Künes: '巩乃斯河',
      Tarim: '塔里木河', Yarkant: '叶尔羌河', Aksu: '阿克苏河', Yurungkax: '玉龙喀什河', Qarqan: '车尔臣河', Konqi: '孔雀河', Toxkan: '托什干河', Huang: '黄河', Selenga: '色楞格河', Orhon: '鄂尔浑河', Herlen: '克鲁伦河', Onon: '鄂嫩河', Ideriyn: '伊德尔河',
      'Kyzyl-Khem': '叶尼塞河', 'Verkhniy Yenisey': '叶尼塞河', 'Malyy Yenisey': '小叶尼塞河', 'Bol’shoy Yenisey': '大叶尼塞河', Angara: '安加拉河', Helmand: '赫尔曼德河', Harirud: '哈里河', Atrek: '阿特拉克河', Indus: '印度河', Jhelum: '杰赫勒姆河', Wei: '渭河', Shiquan: '狮泉河', Yarlung: '雅鲁藏布江', Tongtian: '通天河', Jinsha: '金沙江', Tuotuo: '沱沱河' },
    RV_MAXRANK: 8,
    MAJOR: ['阿姆河', '锡尔河', '伏尔加河', '额尔齐斯河', '鄂毕河', '黄河', '印度河', '叶尼塞河'],
    SKIP_RV: ['Lena', 'Vitim', 'Olëkma', 'Chara', 'Katanga', 'Chuna', 'Vasyugan', 'Shilka', 'Ingoda', 'Argun’', 'Hailar', 'Gharraf Canal', 'Hindiyah Channel', 'Shatt al Hillah', 'Shatt al Arab', 'Euphrates', 'Tigris', 'Khopr', 'Buh', 'Oka', 'Sura', 'Vyatka', 'Chusovaya',
      'Yangtze', 'Chang Jiang', 'Han', 'Gan', 'Yuan', 'Xiang', 'Min', 'Fuchun', 'Dong', 'Bei', 'Jialing', 'Wu', 'Hongshui', 'Nanpan', 'Lancang', 'Nu', 'Nmai', 'Ayeyarwady', 'Chindwin', 'Dihang', 'Brahmaputra', 'Ganges', 'Yamuna', 'Chambal', 'Ghäghara', 'Gandak', 'Son', 'Betwa', 'Banas', 'Sapt', 'Tista', 'Huai', 'Hai', 'Yongding', 'Sanggan', 'Daling', 'Luan', 'Xar Moron', 'Shandian', 'Fen', 'Yi', 'Ying', 'Quan', 'Zi', 'Jiulong', 'Mei', 'Ou', 'Dan', 'Jing', 'Luhit', 'Zayü', 'Dadu', 'Yalong', 'Tuo', 'Qin', 'Zhang', 'Huan', 'Wuding', 'Kura', 'Aras', 'Qezel Owzan', 'Sefid', 'Karkheh', 'Talkeh', 'Mamas', 'Rong', 'Duliu', 'Da'],
    LZH: { 'Lake Balkhash': '巴尔喀什湖', 'Lake Baikal': '贝加尔湖', 'Issyk-Kul': '伊塞克湖', 'Aral Sea': '咸海', 'Lop Nur': '罗布泊', 'Lake Zaysan': '斋桑泊', 'Bosten Hu': '博斯腾湖', 'Qinghai Hu': '青海湖', 'Uvs Nuur': '乌布苏湖', 'Khövsgöl Nuur': '库苏古尔湖', 'Alakol': '阿拉湖', 'Ebinur Hu': '艾比湖', 'Khyargas Nuur': '吉尔吉斯湖', 'Har Us Nuur': '哈拉乌斯湖', 'Lake Chany': '恰内湖', 'Hulun Nuur': '呼伦湖', 'Buyr Nuur': '贝尔湖', 'Lake Urmia': '乌尔米耶湖', 'Lake Sevan': '塞凡湖', 'Tengiz Köli': '田吉兹湖', 'Ngoring Hu': '鄂陵湖', 'Gyaring Hu': '扎陵湖', 'Mapam Yumco': '玛旁雍错', 'Nam Co': '纳木错', 'Siling Co': '色林错', 'Hamun-e Puzak': '哈蒙湖', 'Hongze Hu': '洪泽湖', 'Tai Hu': '太湖', 'Poyang Hu': '鄱阳湖' },
    SKIP_LK: 'Reservoir|Shuiku|Res\\.|Dam|Bgeni|Qayroqum|Saktagychy|^South Aral Sea$|^North Aral Sea$|^Barsakelmes Lake$|Sarygamysh|Aydar|Daguan|^Long Hu|Liangzi',
    HIST: ['Aral Sea', 'Lop Nur'],
  },
};
