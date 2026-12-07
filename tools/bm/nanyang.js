// 南洋底图（南洋舆图）：拼块由 tools/units-nanyang.js 生成；这里只是 tools/waters-ne.js 的水系配置
// 用法：node tools/waters-ne.js nanyang <数据目录>
module.exports = {
  WATERS: {
    BOX: [86, -12, 142, 30],
    ZH: { Mekong: '湄公河', Lancang: '澜沧江', Ayeyarwady: '伊洛瓦底江', 'Irrawaddy Delta': '伊洛瓦底江', Salween: '萨尔温江', Nu: '怒江', 'Chao Phraya': '湄南河', Hong: '红河', Da: '黑水河',
      Chindwin: '钦敦江', Xi: '西江', Xun: '浔江', Yu: '郁江', Zuo: '左江', You: '右江', Hongshui: '红水河', Nanpan: '南盘江', Liu: '柳江', Bei: '北江', Dong: '东江', Nmai: '恩梅开江', Mytinge: '密埃河', Mytitha: '密塔河', Sittong: '锡唐河', Kaladan: '加拉丹河',
      Ping: '滨河', Yom: '永河', Mun: '蒙河', Chi: '栖河', 'Mae Klong': '夜功河', 'Tonle Sap': '洞里萨河', Sreng: '斯伦河', Srepok: '斯雷博河', Kong: '色贡河', Ca: '蓝江', Ba: '巴河', Ou: '乌江（南乌江）', Ngun: '南俄河',
      Kapuas: '卡普阿斯河', Mahakam: '马哈坎河', Barito: '巴里托河', Kayan: '加央河', Baram: '巴兰河', Bajang: '拉让江', Igan: '伊干河', Pembuang: '彭布昂河', Indragi: '因德拉吉里河', Asahan: '阿沙汉河', Masi: '穆西河', Pahang: '彭亨河',
      Mamberamo: '曼伯拉莫河', Taritatu: '塔里塔图河', Digul: '迪古尔河', Baliem: '巴列姆河', Sepik: '塞皮克河', Fly: '弗莱河', Cagayan: '卡加延河', Brahmaputra: '布拉马普特拉河', Ganges: '恒河' },
    RV_MAXRANK: 8,
    MAJOR: ['湄公河', '伊洛瓦底江', '萨尔温江', '湄南河', '红河', '西江'],
    SKIP_RV: ['Chang Jiang', 'Yangtze', 'Jinsha', 'Dadu', 'Yalong', 'Min', 'Fuchun', 'Gan', 'Xiang', 'Yuan', 'Wu', 'Jialing', 'Tuo', 'Jiulong', 'Mei', 'Yarlung', 'Maquan', 'Dihang', 'Luhit', 'Zayü', 'Sapt', 'Brahmani', 'Mahäna Nadï', 'Tista', 'Duliu', 'Rong', 'Quan', 'Mamas', 'Yong', 'Balak'],
    LZH: { 'Tonlé Sap': '洞里萨湖', 'Danau Toba': '多巴湖', 'Laguna de Bay': '内湖', 'Lake Taal': '塔阿尔湖', 'Lake Murray': '默里湖', 'Kenohan Jempang': '仁邦湖', 'Poyang Hu': '鄱阳湖', 'Dongting Hu': '洞庭湖', 'Hong Hu': '洪湖', 'Yamzho Yumco': '羊卓雍错', 'Puma Yumco': '普莫雍错' },
    SKIP_LK: 'Reservoir|Shuiku|Res\\.|Dam|Kaptai',
  },
};
