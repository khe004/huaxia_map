// 用法：node tools/ovsync.js：核对每个底图包的 overview.json（目录页疆域总览）与 units.topo.json 展开后的拼块数一致。
// 底图改了而没重跑 tools/overview-geo.mjs <底图包> 时，总览按序号对应各卷归属会整体错位。末行“共 N 处”。
const fs = require('fs'), path = require('path'), { units } = require('./land');
const B = path.join(__dirname, '..', 'basemaps');
let bad = 0;
for (const bm of fs.readdirSync(B).sort()) {
  const ov = path.join(B, bm, 'overview.json');
  if (!fs.existsSync(ov) || !fs.existsSync(path.join(B, bm, 'units.topo.json'))) continue;
  const n = units(bm).length, m = JSON.parse(fs.readFileSync(ov, 'utf8')).units.length;
  if (n !== m) { bad++; console.log(`${bm}: units.topo.json 展开 ${n} 块，overview.json ${m} 块（重跑 node tools/overview-geo.mjs ${bm}）`); }
}
console.log(`共 ${bad} 处`);
