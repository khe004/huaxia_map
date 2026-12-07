// 东北亚底图（东北亚舆图）：拼块由 tools/units-dongbeiya.js 生成；这里只是 tools/waters-ne.js 的水系配置
// 用法：node tools/waters-ne.js dongbeiya <数据目录>
module.exports = {
  WATERS: {
    BOX: [112, 22, 160, 56],
    ZH: { Amur: '黑龙江', 'Heilong Jiang': '黑龙江', Songhua: '松花江', 'Di’er Songhua': '松花江', Ussuri: '乌苏里江', Nen: '嫩江', Liao: '辽河', Xiliao: '西辽河', 'Xar Moron': '西拉木伦河', 'Tao’er': '洮儿河', Muling: '穆棱河', Erdao: '二道白河',
      Daling: '大凌河', Luan: '滦河', Hai: '海河', Yongding: '永定河', Huang: '黄河', Huai: '淮河', Yangtze: '长江', 'Chang Jiang': '长江', Zeya: '结雅河', Bikin: '比金河', Amgun: '阿姆贡河', 'Amgun’': '阿姆贡河', Tumnin: '通宁河', Poronay: '波罗奈河',
      Yalu: '鸭绿江', Tumen: '图们江', Han: '汉江', Namhan: '南汉江', Nakdong: '洛东江', Ishikari: '石狩川', Tone: '利根川', Mogami: '最上川' },
    RV_MAXRANK: 9,
    MAJOR: ['黑龙江', '黄河', '长江', '鸭绿江', '松花江'],
    SKIP_RV: ['Olëkma', 'Vitim', 'Ingoda', 'Shilka', 'Onon', 'Herlen', 'Uchur', 'Selemdzha', 'Uda', 'Kamchatka', 'Hailar', 'Argun’', 'Xi', 'Gan', 'Yuan', 'Bei', 'Min', 'Fuchun', 'Dong', 'Xiang', 'Mei', 'Jiulong', 'Fen', 'Sanggan', 'Qin', 'Zhang', 'Ou', 'Song’acha', 'Hudi', 'Nanweng', 'Shandian', 'Chaor', 'Nemor', 'Yi', 'Ying', 'Quan'],
    LZH: { 'Lake Khanka': '兴凯湖', 'Biwa Ko': '琵琶湖', 'Hulun Nuur': '呼伦湖', 'Buyr Nuur': '贝尔湖', 'Hongze Hu': '洪泽湖', 'Tai Hu': '太湖', 'Weishan Hu': '微山湖', 'Dongping Hu': '东平湖', 'Gaoyou Hu': '高邮湖', 'Chao Hu': '巢湖', 'Poyang Hu': '鄱阳湖' },
    SKIP_LK: 'Reservoir|Shuiku|Res\\.|Dam',
  },
};
