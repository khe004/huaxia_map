// 人物别名：目录页检索用。书中人名用通行的中文译名，读者常用的另一种写法登记在这里，检索时与人名同等对待，结果里注“又称”
const ALIAS = {
  阿育王: ['阿输迦', 'Ashoka', 'Asoka', '天爱喜见王'], 旃陀罗笈多: ['月护王', 'Chandragupta', '桑德罗科托斯', 'Sandrocottus', 'Androcottus'],
  宾头娑罗: ['Bindusara', '阿弥特罗卡特斯'], 考底利耶: ['遮那迦', 'Chanakya', 'Kautilya', '阇那迦'], 麦加斯梯尼: ['Megasthenes'],
  摩哂陀: ['Mahinda', 'Mahendra'], 僧伽蜜多: ['Sanghamitta', 'Sanghamitra'], 天爱帝须: ['Devanampiya Tissa'], 波鲁斯: ['Porus'], 安比: ['塔克西莱斯', 'Taxiles', 'Ambhi'],
  普士亚密多罗: ['Pushyamitra', '弗沙密多罗'], 目犍连子帝须: ['Moggaliputta Tissa'], 亚历山大三世: ['亚历山大', '亚历山大大帝'], 塞琉古一世: ['塞琉古'],
};
// 同名异人：键写作“名|生年”，只给生年相符的那一位
const aliasOf = (n, life) => { const m = String(life || '').match(/^约?(前)?(\d+)/), y = m ? (m[1] ? '-' : '') + m[2] : '';
  return ALIAS[n + '|' + y] || ALIAS[n] || []; };
