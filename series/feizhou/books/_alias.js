// 人物别名：目录页检索用。书中人名用通行的中文译名，读者常用的另一种写法登记在这里，检索时与人名同等对待，结果里注“又称”
const ALIAS = {
};
// 同名异人：键写作“名|生年”，只给生年相符的那一位
const aliasOf = (n, life) => { const m = String(life || '').match(/^约?(前)?(\d+)/), y = m ? (m[1] ? '-' : '') + m[2] : '';
  return ALIAS[n + '|' + y] || ALIAS[n] || []; };
