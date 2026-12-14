// 用法：node tools/smoke-globe.js（先 node build-globe.mjs）
// 地球页冒烟测试：起一个本地 HTTP 服务（地球页用 fetch 按需载入数据，file:// 下不能用），在无头 Chrome 里打开 dist/series/<globe.json 的 out>/，
// 等首屏载入后转到几处视角与年份（各套合集的主场），再播放、复位，收集脚本报错。
// 脚本报错、未处理的 Promise 拒绝、console.error、“疆域数据没有载入”、资源加载失败都算失败；某个视角没有选到卷、势力图例为空也算失败。
const fs = require('fs'), path = require('path'), http = require('http'), { execFile } = require('child_process');
const { findChrome, tempDir } = require('./chrome.js');
const { REPO } = require('./root.js');
const GJ = JSON.parse(fs.readFileSync(path.join(REPO, 'globe.json'), 'utf8'));
const ROOT = path.join(REPO, 'dist', 'series'), DIR = GJ.out || 'globe';
if (!fs.existsSync(path.join(ROOT, DIR, 'index.html'))) { console.error(`没有找到 dist/series/${DIR}/index.html，先 node build-globe.mjs`); process.exit(1); }
const CHROME = findChrome(), TMP = tempDir('smoke-globe-');
// [年份, 经, 纬]：各套合集的主场各取一处
const VIEWS = [[-200, 110, 35], [1100, 115, 30], [-50, 12, 42], [1700, 10, 48], [1990, 30, 50], [1600, 80, 25], [1800, -90, 30], [1600, 135, 36], [1300, 70, 45], [1900, 105, 15], [1945, 140, -5], [1900, 30, 5]];
const HEAD = `<script>(function(){var E=window.__smokeErr=[];
addEventListener('error',function(e){var t=e.target;if(t&&t!==window&&(t.src||t.href)){var u=t.src||t.href;if(!/fonts\\.(googleapis|gstatic)\\.com/.test(u))E.push('资源加载失败：'+u);}else E.push('脚本错误：'+e.message+' @'+(e.filename||'').slice(-40)+':'+e.lineno);},true);
addEventListener('unhandledrejection',function(e){E.push('未处理的拒绝：'+(e.reason&&e.reason.message||e.reason));});
var ce=console.error,cw=console.warn;
console.error=function(){E.push('console.error：'+[].map.call(arguments,String).join(' '));ce.apply(console,arguments);};
console.warn=function(){var m=[].map.call(arguments,String).join(' ');if(/没有载入/.test(m))E.push('警告：'+m);cw.apply(console,arguments);};
})();</script>`;
const ACT = `<script>addEventListener('load',function(){var $=function(s){return document.querySelector(s)},E=window.__smokeErr,V=${JSON.stringify(VIEWS)},out=[],t0=Date.now();
function click(el){if(el)el.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
function done(){document.documentElement.setAttribute('data-smoke',JSON.stringify({err:E,views:out}));}
function view(i){if(i>=V.length){try{click($('#play'));}catch(x){E.push('操作出错：'+x.message);}setTimeout(function(){click($('#play'));click($('#home'));setTimeout(done,1500);},2500);return;}
  var v=V[i];location.hash='y='+v[0]+'&ll='+v[1]+','+v[2]+'&k=2';
  setTimeout(function(){var g=window.__globe;out.push([v[0],v[1],v[2],g&&g.active||null,document.querySelectorAll('#leg > *').length]);view(i+1);},2500);}
(function wait(){var ld=$('#ld');if(ld&&ld.hidden&&window.__globe)view(0);else if(ld&&/没有载入/.test(ld.textContent)){E.push(ld.textContent);done();}else if(Date.now()-t0>60000){E.push('首屏一分钟内没有载入');done();}else setTimeout(wait,300);})();});</script>`;
const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css' };
const page = (() => { const h = fs.readFileSync(path.join(ROOT, DIR, 'index.html'), 'utf8'), i = h.indexOf('<meta charset="utf-8">') + '<meta charset="utf-8">'.length, k = h.lastIndexOf('</body>');
  return h.slice(0, i) + HEAD + h.slice(i, k < 0 ? h.length : k) + ACT + h.slice(k < 0 ? h.length : k); })();
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split(/[?#]/)[0]);
  if (u === `/${DIR}/__smoke.html`) { r.writeHead(200, { 'content-type': MIME['.html'] }); return r.end(page); }
  const f = path.join(ROOT, path.normalize(u).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
srv.listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${srv.address().port}/${DIR}/__smoke.html`;
  execFile(CHROME, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--user-data-dir=' + path.join(TMP, 'p'), '--window-size=1400,900',
    '--virtual-time-budget=120000', '--dump-dom', url], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 300000 }, (err, out) => {
    srv.close();
    const m = (out || '').match(/data-smoke="([^"]*)"/);
    if (!m) { console.log('地球页没有返回结果' + (err ? '：' + err.message.split('\n')[0] : '')); console.log('共 1 处问题'); process.exit(1); }
    const r = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
    const fail = [...r.err];
    for (const [y, lo, la, id, n] of r.views) { console.log(`  ${y} 年 (${lo}, ${la})：${id || '（无）'}，势力 ${n} 个`); if (!id) fail.push(`${y} 年 (${lo}, ${la}) 没有选到卷`); else if (!n) fail.push(`${y} 年 (${lo}, ${la}) ${id} 势力图例为空`); }
    if (r.views.length < VIEWS.length) fail.push(`只转到了 ${r.views.length}/${VIEWS.length} 处视角`);
    fail.forEach(x => console.log('✗ ' + x));
    console.log(`地球页冒烟：共 ${fail.length} 处问题`);
    process.exit(fail.length ? 1 : 0);
  });
});
