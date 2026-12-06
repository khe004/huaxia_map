// 美洲底图（美洲舆图）：拼块由 tools/units-meizhou.js 生成；这里只是 tools/waters-ne.js 的水系配置
// 用法：node tools/waters-ne.js meizhou <数据目录>
module.exports = {
  WATERS: {
    BOX: [-170, -57, -30, 75],
    ZH: { Mississippi: '密西西比河', Missouri: '密苏里河', Ohio: '俄亥俄河', Allegheny: '俄亥俄河', 'St. Lawrence': '圣劳伦斯河', Niagara: '尼亚加拉河', Mackenzie: '马更些河', Slave: '奴河', Peace: '皮斯河',
      Yukon: '育空河', Columbia: '哥伦比亚河', Snake: '斯内克河', Colorado: '科罗拉多河', 'Rio Grande': '格兰德河', Grande: '格兰德河', Arkansas: '阿肯色河', Red: '雷德河', Tennessee: '田纳西河', Cumberland: '坎伯兰河',
      Hudson: '哈得孙河', Mohawk: '莫霍克河', Delaware: '特拉华河', Susquehanna: '萨斯奎汉纳河', Potomac: '波托马克河', James: '詹姆斯河', Connecticut: '康涅狄格河', Savannah: '萨凡纳河', Platte: '普拉特河', 'North Platte': '普拉特河',
      Ottawa: '渥太华河', 'R. des Outaouais': '渥太华河', Saguenay: '萨格奈河', Richelieu: '黎塞留河', Nelson: '纳尔逊河', Saskatchewan: '萨斯喀彻温河', 'North Saskatchewan': '萨斯喀彻温河', 'South Saskatchewan': '萨斯喀彻温河', Fraser: '弗雷泽河',
      Sacramento: '萨克拉门托河', 'San Joaquin': '圣华金河', Gila: '希拉河', Pecos: '佩科斯河', Brazos: '布拉索斯河', Wabash: '沃巴什河', Illinois: '伊利诺伊河', Wisconsin: '威斯康星河', Yellowstone: '黄石河', Kansas: '堪萨斯河',
      Usumacinta: '乌苏马辛塔河', Grijalva: '格里哈尔瓦河', Balsas: '巴尔萨斯河', Lerma: '莱尔马河', 'Ro Grande de Santiago': '圣地亚哥河', Papaloapan: '帕帕洛阿潘河', Motagua: '莫塔瓜河', 'San Juan': '圣胡安河', Coco: '科科河', Pnuco: '帕努科河', Moctezuma: '帕努科河',
      Amazonas: '亚马孙河', Ucayali: '乌卡亚利河', 'Marañón': '马拉尼翁河', Negro: '内格罗河', Madeira: '马德拉河', 'Mamoré': '马莫雷河', 'Guaporé': '瓜波雷河', 'Purús': '普鲁斯河', 'Tapajós': '塔帕若斯河', Xingu: '欣古河', Tocantins: '托坎廷斯河', Araguaia: '阿拉瓜亚河',
      'São  Francisco': '圣弗朗西斯科河', 'Paraná': '巴拉那河', Paraguay: '巴拉圭河', Uruguay: '乌拉圭河', Pilcomayo: '皮尔科马约河', Bermejo: '贝尔梅霍河', Orinoco: '奥里诺科河', Apure: '阿普雷河', Meta: '梅塔河', Magdalena: '马格达莱纳河', Cauca: '考卡河',
      Napo: '纳波河', Putumayo: '普图马约河', 'Caquetá': '卡克塔河', 'Japurá': '卡克塔河', Huallaga: '瓦亚加河', Beni: '贝尼河', 'Madre de Dios': '马德雷德迪奥斯河', Essequibo: '埃塞奎博河', Desaguadero: '德萨瓜德罗河', 'Bío-Bío': '比奥比奥河', Salado: '萨拉多河' },
    RV_MAXRANK: 6,
    MAJOR: ['密西西比河', '密苏里河', '亚马孙河', '圣劳伦斯河', '巴拉那河', '奥里诺科河', '格兰德河', '俄亥俄河'],
    SKIP_RV: ['Panama Canal'],
    LZH: { 'Lake Superior': '苏必利尔湖', 'Lake Michigan': '密歇根湖', 'Lake Huron': '休伦湖', 'Lake Erie': '伊利湖', 'Lake Ontario': '安大略湖', 'Georgian Bay': '休伦湖', 'Great Bear Lake': '大熊湖', 'Great Slave Lake': '大奴湖',
      'Lake Winnipeg': '温尼伯湖', 'Lake Champlain': '尚普兰湖', 'Great Salt Lake': '大盐湖', 'Lago Titicaca': '的的喀喀湖', 'Lago de Nicaragua': '尼加拉瓜湖', 'Lago de Managua': '马那瓜湖', 'Lago de Chapala': '查帕拉湖', 'Lago de Izabal': '伊萨瓦尔湖',
      'Lake Okeechobee': '奥基乔比湖', 'Lake of the Woods': '伍兹湖', 'Lake Athabasca': '阿萨巴斯卡湖', 'Lagoa Mirim': '米林湖', 'Lago Enriquillo': '恩里基约湖' },
    SKIP_LK: 'Reservoir|Res\\.|Dam|Represa|Meer|Gatun',
  },
};
