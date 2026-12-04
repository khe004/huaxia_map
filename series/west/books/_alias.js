// 人物别名：目录页检索用。书中人名用通行的中文译名，读者常用的另一种叫法（拉丁或希腊原名、绰号、全名）登记在这里，检索时与人名同等对待，结果里注“又称”
const ALIAS = {
  汉尼拔: ['Hannibal', '汉尼拔·巴卡'], '哈米尔卡|-275': ['Hamilcar', '哈米尔卡·巴卡', '哈密尔卡'], 大西庇阿: ['西庇阿·阿非利加努斯', 'Scipio Africanus', '征服非洲者西庇阿'],
  小西庇阿: ['西庇阿·埃米利亚努斯', 'Scipio Aemilianus'], 费边: ['费边·马克西穆斯', 'Fabius Maximus', '拖延者费边', 'Cunctator'],
  马西尼萨: ['Masinissa', 'Massinissa', '马斯尼萨'], 西法克斯: ['Syphax'], 腓力五世: ['Philip V'], 安条克三世: ['安条克大帝', 'Antiochus III'],
  加图: ['老加图', '监察官加图', 'Cato'], 马塞卢斯: ['Marcellus'], 阿基米德: ['Archimedes'], 希伦二世: ['Hiero', '希耶罗'],
  雷古卢斯: ['Regulus', '阿提利乌斯·雷古卢斯'], 克桑提普斯: ['Xanthippus'], 波利比乌斯: ['Polybius', '波里比阿'],
  李维: ['Livy', '提图斯·李维'], 普鲁塔克: ['Plutarch'],
  托勒密四世: ['Ptolemy IV', '爱父者托勒密'], 特乌塔: ['Teuta'], 克利奥米尼三世: ['Cleomenes III'], 安提柯三世: ['安提柯·多松', 'Antigonus Doson'],
  // 古代近东、希腊与罗马
  汉谟拉比: ['Hammurabi'], 萨尔贡: ['阿卡德的萨尔贡', 'Sargon of Akkad'], 拉美西斯二世: ['拉美西斯大帝', 'Ramesses II'], 图坦卡蒙: ['Tutankhamun'],
  尼布甲尼撒二世: ['Nebuchadnezzar II'], 居鲁士二世: ['居鲁士大帝', 'Cyrus the Great'], 大流士一世: ['大流士大帝', 'Darius I'], 薛西斯一世: ['Xerxes I'],
  '亚历山大三世|-356': ['亚历山大大帝', '马其顿的亚历山大', 'Alexander the Great'], 苏格拉底: ['Socrates'], 柏拉图: ['Plato'], 亚里士多德: ['Aristotle'],
  希罗多德: ['Herodotus'], 修昔底德: ['Thucydides'], 荷马: ['Homer'], 西塞罗: ['Cicero', '图利乌斯·西塞罗'],
  恺撒: ['凯撒', '尤利乌斯·恺撒', 'Julius Caesar', 'Caesar'], 奥古斯都: ['屋大维', 'Octavian', 'Augustus', '盖乌斯·屋大维'], 克娄巴特拉七世: ['埃及艳后', '克利奥帕特拉', 'Cleopatra'],
  斯巴达克斯: ['Spartacus'], 尼禄: ['Nero'], 卡利古拉: ['Caligula'], 图拉真: ['Trajan'], 哈德良: ['Hadrian'], 马可·奥勒留: ['Marcus Aurelius', '奥勒留'],
  戴克里先: ['Diocletian'], 君士坦丁一世: ['君士坦丁大帝', 'Constantine the Great'], 奥古斯丁: ['希波的奥古斯丁', '圣奥古斯丁', 'Augustine'],
  // 中古
  阿提拉: ['Attila', '上帝之鞭'], 克洛维: ['克洛维一世', 'Clovis'], 狄奥多里克: ['狄奥多里克大王', 'Theodoric the Great'], 查士丁尼: ['查士丁尼一世', '查士丁尼大帝', 'Justinian'],
  贝利撒留: ['Belisarius'], 穆罕默德: ['先知穆罕默德', 'Muhammad'], 查理·马特: ['铁锤查理', 'Charles Martel'], 丕平: ['矮子丕平', 'Pepin the Short'],
  查理曼: ['查理大帝', 'Charlemagne', 'Karl der Große'], 哈伦·拉希德: ['Harun al-Rashid', '哈里发哈伦'], 奥托一世: ['奥托大帝', 'Otto the Great'],
  征服者威廉: ['威廉一世（英格兰）', 'William the Conqueror'], '腓特烈一世|1122': ['红胡子', '巴巴罗萨', 'Barbarossa'], 狮心王理查: ['理查一世', 'Richard the Lionheart'],
  萨拉丁: ['Saladin', '萨拉赫丁'], 成吉思汗: ['铁木真', 'Genghis Khan'], 拔都: ['Batu'], 但丁: ['但丁·阿利吉耶里', 'Dante'], 帖木儿: ['跛子帖木儿', 'Tamerlane', 'Timur'],
  贞德: ['圣女贞德', '奥尔良的少女', 'Joan of Arc'], 穆罕默德二世: ['征服者穆罕默德', 'Mehmed the Conqueror'],
  // 近代
  哥伦布: ['克里斯托弗·哥伦布', 'Columbus'], 列奥纳多·达·芬奇: ['达·芬奇', '达芬奇', 'Leonardo'], 米开朗琪罗: ['Michelangelo'], 马基雅维利: ['Machiavelli'],
  伊拉斯谟: ['Erasmus'], 马丁·路德: ['路德', 'Luther'], 加尔文: ['约翰·加尔文', 'Calvin'], 哥白尼: ['尼古拉·哥白尼', 'Copernicus'],
  苏莱曼一世: ['苏莱曼大帝', '立法者苏莱曼', 'Suleiman the Magnificent'], 伊凡四世: ['伊凡雷帝', 'Ivan the Terrible'], 伊丽莎白一世: ['童贞女王', 'Elizabeth I'],
  莎士比亚: ['Shakespeare'], 伽利略: ['Galileo'], 约翰内斯·开普勒: ['开普勒', 'Kepler'], 古斯塔夫二世·阿道夫: ['古斯塔夫·阿道夫', 'Gustavus Adolphus'],
  黎塞留: ['黎塞留枢机', 'Richelieu'], 奥利弗·克伦威尔: ['克伦威尔', 'Cromwell'], 路易十四: ['太阳王', 'Louis XIV'], 艾萨克·牛顿: ['牛顿', 'Newton'],
  彼得大帝: ['彼得一世（俄国）', 'Peter the Great'], 腓特烈大王: ['腓特烈二世（普鲁士）', 'Frederick the Great'], 叶卡捷琳娜二世: ['叶卡捷琳娜大帝', 'Catherine the Great'],
  伏尔泰: ['Voltaire'], 亚当·斯密: ['Adam Smith'], 乔治·华盛顿: ['华盛顿', 'Washington'], 托马斯·杰斐逊: ['杰斐逊', 'Jefferson'],
  马克西米连·罗伯斯庇尔: ['罗伯斯庇尔', 'Robespierre'], 拿破仑·波拿巴: ['拿破仑', '拿破仑一世', 'Napoleon'], 霍雷肖·纳尔逊: ['纳尔逊', 'Nelson'],
  '路易—拿破仑·波拿巴': ['拿破仑三世', 'Napoleon III'], 维多利亚女王: ['Queen Victoria'], 朱塞佩·加里波第: ['加里波第', 'Garibaldi'], 卡米洛·加富尔: ['加富尔', 'Cavour'],
  奥托·冯·俾斯麦: ['俾斯麦', '铁血宰相', 'Bismarck'], 卡尔·马克思: ['马克思', 'Marx'], 查尔斯·达尔文: ['达尔文', 'Darwin'], 亚伯拉罕·林肯: ['林肯', 'Lincoln'],
  // 二十世纪
  德皇威廉二世: ['威廉二世（德国）', 'Kaiser Wilhelm II'], 尼古拉二世: ['Nicholas II'], 弗拉基米尔·列宁: ['列宁', 'Lenin'], 列夫·托洛茨基: ['托洛茨基', 'Trotsky'],
  伍德罗·威尔逊: ['威尔逊', 'Woodrow Wilson'], 穆斯塔法·凯末尔: ['凯末尔', '阿塔图尔克', 'Atatürk'], 约瑟夫·斯大林: ['斯大林', 'Stalin'],
  阿道夫·希特勒: ['希特勒', 'Hitler'], 贝尼托·墨索里尼: ['墨索里尼', 'Mussolini'], 温斯顿·丘吉尔: ['丘吉尔', 'Churchill'], 富兰克林·罗斯福: ['罗斯福', 'FDR', 'Roosevelt'],
  夏尔·戴高乐: ['戴高乐', 'de Gaulle'], 弗朗西斯科·佛朗哥: ['佛朗哥', 'Franco'], 约瑟普·布罗兹·铁托: ['铁托', 'Tito'], 格奥尔吉·朱可夫: ['朱可夫', 'Zhukov'],
  埃尔温·隆美尔: ['隆美尔', '沙漠之狐', 'Rommel'], 德怀特·艾森豪威尔: ['艾森豪威尔', 'Eisenhower'], 阿尔伯特·爱因斯坦: ['爱因斯坦', 'Einstein'],
};
// 同名异人：键写作“名|生年”，只给生年相符的那一位
const aliasOf = (n, life) => { const m = String(life || '').match(/^约?(前)?(\d+)/), y = m ? (m[1] ? '-' : '') + m[2] : '';
  return ALIAS[n + '|' + y] || ALIAS[n] || []; };
