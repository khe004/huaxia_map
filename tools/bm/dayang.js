// 大洋洲底图（南洋舆图附卷）：拼块由 tools/units-dayang.js 生成；这里只是 tools/waters-ne.js 的水系配置
// 用法：node tools/waters-ne.js dayang <数据目录>（河湖都在 180° 经线以西，不必平移经度）
module.exports = {
  WATERS: {
    BOX: [110, -50, 180, 30],
    ZH: { Murray: '墨累河', Darling: '达令河', Murrumbidgee: '马兰比吉河', Lachlan: '拉克兰河', Fitzroy: '菲茨罗伊河', Burdekin: '伯德金河', Flinders: '弗林德斯河', Diamantina: '迪亚曼蒂纳河', 'Cooper Creek': '库珀溪',
      Victoria: '维多利亚河', Ord: '奥德河', Gascoyne: '加斯科因河', Swan: '天鹅河', Hawkesbury: '霍克斯伯里河', Hunter: '亨特河', Brisbane: '布里斯班河', Derwent: '德文特河', Waikato: '怀卡托河', Clutha: '克卢萨河', Whanganui: '旺格努伊河',
      Sepik: '塞皮克河', Fly: '弗莱河', Purari: '普拉里河', Ramu: '拉穆河', Markham: '马卡姆河', Mamberamo: '曼伯拉莫河', Digul: '迪古尔河' },
    RV_MAXRANK: 8,
    MAJOR: ['墨累河', '达令河', '塞皮克河', '弗莱河'],
    SKIP_RV: [],
    LZH: { 'Lake Eyre': '艾尔湖', 'Lake Torrens': '托伦斯湖', 'Lake Gairdner': '盖尔德纳湖', 'Lake Frome': '弗罗姆湖', 'Lake Taupo': '陶波湖', 'Lake Te Anau': '蒂阿瑙湖', 'Lake Wakatipu': '瓦卡蒂普湖', 'Lake Murray': '默里湖', 'Lake Mackay': '麦凯湖', 'Lake Amadeus': '阿马迪厄斯湖' },
    SKIP_LK: 'Reservoir|Res\\.|Dam|Lake Argyle|Hume|Eucumbene',
  },
};
