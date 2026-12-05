// 人物别名：目录页检索用。书中人名用通行的中文译名，读者常用的另一种写法登记在这里，检索时与人名同等对待，结果里注“又称”
const ALIAS = {
  阿育王: ['阿输迦', 'Ashoka', 'Asoka', '天爱喜见王'], 旃陀罗笈多: ['月护王', 'Chandragupta', '桑德罗科托斯', 'Sandrocottus', 'Androcottus'],
  宾头娑罗: ['Bindusara', '阿弥特罗卡特斯'], 考底利耶: ['遮那迦', 'Chanakya', 'Kautilya', '阇那迦'], 麦加斯梯尼: ['Megasthenes'],
  摩哂陀: ['Mahinda', 'Mahendra'], 僧伽蜜多: ['Sanghamitta', 'Sanghamitra'], 天爱帝须: ['Devanampiya Tissa'], 波鲁斯: ['Porus'], 安比: ['塔克西莱斯', 'Taxiles', 'Ambhi'],
  普士亚密多罗: ['Pushyamitra', '弗沙密多罗'], 目犍连子帝须: ['Moggaliputta Tissa'], 亚历山大三世: ['亚历山大', '亚历山大大帝'], 塞琉古一世: ['塞琉古'],
  佛陀: ['释迦牟尼', '乔达摩·悉达多', '悉达多', 'Buddha', 'Gautama'], 大雄: ['筏驮摩那', 'Mahavira', 'Vardhamana'], 迦腻色伽: ['Kanishka'],
  旃陀罗笈多二世: ['超日王', 'Chandragupta II', 'Vikramaditya'], 沙摩陀罗笈多: ['海护王', 'Samudragupta'], 迦梨陀娑: ['Kalidasa'],
  戒日王: ['曷利沙伐弹那', '喜增', 'Harsha', 'Harshavardhana'], 玄奘: ['唐三藏', '三藏法师', 'Xuanzang'], 法显: ['Faxian'], 商羯罗: ['Shankara', 'Adi Shankara'],
  比鲁尼: ['Al-Biruni', 'Biruni'], 罗阇罗阇一世: ['Rajaraja I'], 帖木儿: ['跛子帖木儿', 'Timur', 'Tamerlane'], 巴布尔: ['Babur'], 胡马雍: ['Humayun'],
  舍尔沙: ['舍尔汗', 'Sher Shah', 'Sher Shah Suri'], 阿克巴: ['阿克巴大帝', 'Akbar'], 贾汉吉尔: ['Jahangir'], 沙贾汉: ['沙贾汗', '沙·贾汗', 'Shah Jahan'],
  奥朗则布: ['阿拉姆吉尔', 'Aurangzeb', 'Alamgir'], 希瓦吉: ['西瓦吉', 'Shivaji'], 海德尔·阿里: ['Hyder Ali', 'Haidar Ali'], 蒂普苏丹: ['提普苏丹', 'Tipu Sultan'],
  兰吉特·辛格: ['旁遮普之狮', 'Ranjit Singh'], 拉克希米·巴伊: ['詹西女王', 'Rani of Jhansi', 'Lakshmibai'], 斯瓦米·维韦卡南达: ['辨喜', 'Vivekananda'],
  莫罕达斯·甘地: ['甘地', '圣雄甘地', 'Mahatma Gandhi', 'Gandhi'], 贾瓦哈拉尔·尼赫鲁: ['尼赫鲁', 'Nehru'], 穆罕默德·阿里·真纳: ['真纳', 'Jinnah'],
  罗宾德拉纳特·泰戈尔: ['泰戈尔', 'Tagore'], 'B·R·安贝德卡尔': ['安贝德卡尔', 'Ambedkar'], 苏巴斯·钱德拉·鲍斯: ['鲍斯', 'Subhas Chandra Bose'], 瓦拉巴伊·帕特尔: ['帕特尔', '萨达尔·帕特尔', 'Patel'],
};
// 同名异人：键写作“名|生年”，只给生年相符的那一位
const aliasOf = (n, life) => { const m = String(life || '').match(/^约?(前)?(\d+)/), y = m ? (m[1] ? '-' : '') + m[2] : '';
  return ALIAS[n + '|' + y] || ALIAS[n] || []; };
