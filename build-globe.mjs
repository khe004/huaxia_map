// 地球入口页：node build-globe.mjs  →  dist/series/<globe.json 的 out>/index.html（默认 dist/series/globe/）
// 把 globe.json 列出的各套合集画在同一个可旋转的地球上（engine/globe.html、engine/globe.mjs），各卷页面不变。
// 链接按发布站点的目录关系写成相对地址（各合集的 site 相对站点根目录，地球页在站点根目录下的 out/）：
// 打开某卷 → ../<site><卷>/index.html，事件简介 → ../<site>data/events.json（构建合集时导出）。
// --standalone：单独发布（如 artifact）时用。卷的链接改为 globe.json 的 pages 绝对地址，并把各合集的 events.json 复制到地球页旁边。
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import { globeData } from './engine/globe.mjs';
const r = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const GJ = JSON.parse(r('./globe.json'));
const STANDALONE = process.argv.includes('--standalone');
const OUT = new URL(`./dist/series/${GJ.out || 'globe'}/`, import.meta.url);
mkdirSync(OUT, { recursive: true });
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const SERIES = GJ.series.map(S => ({ ...S, books: JSON.parse(r(`./${S.dir}series.json`)).books }));
const D = globeData(SERIES);
// 拆成三种文件，页面按需载入（一次全载要十几 MB、解析全部底图，首屏慢）：
// globe-data.json 选卷与时间轴要用的（各卷年代、中心、覆盖格，全部事件点，全球陆地，各底图的 globeCover）；
// vol/<序号>.json 一卷的着色数据（势力、拼块归属、快照、城邑、周边陆地），选到这一卷时才载入；
// bm/<序号>.json 一套底图的拼块拓扑与河湖，有卷用到时才载入
const DETAIL = ['fac', 'assign', 'snaps', 'cities', 'outer'];
for (const d of ['vol', 'bm']) { rmSync(new URL(d + '/', OUT), { recursive: true, force: true }); mkdirSync(new URL(d + '/', OUT)); }
D.vols.forEach((v, vi) => { const o = {}; for (const k of DETAIL) { o[k] = v[k]; delete v[k]; } writeFileSync(new URL(`vol/${vi}.json`, OUT), JSON.stringify(o)); });
D.topo.forEach((T, i) => writeFileSync(new URL(`bm/${i}.json`, OUT), JSON.stringify({ topo: T, water: D.water[i] })));
D.nbm = D.topo.length; delete D.topo; delete D.water;
writeFileSync(new URL('globe-data.json', OUT), JSON.stringify(D));
const TERR = ['world-base.webp', 'terrain-base.webp', 'world-relief.webp', 'terrain-relief.webp'];
for (const f of TERR) copyFileSync(new URL(`./basemaps/globe/${f}`, import.meta.url), new URL(f, OUT));

const conf = {
  data: 'globe-data.json', terrain: '',
  range: GJ.range, start: GJ.start, jump: GJ.jump,
  series: SERIES.map((S, i) => {
    const vol = STANDALONE ? GJ.pages + S.site.replace(/^\.\//, '') : '../' + S.site.replace(/^\.\//, '');
    let events = vol + 'data/events.json';
    if (STANDALONE) {
      const src = new URL(`./dist/series/${S.site.replace(/^\.\//, '')}data/events.json`, import.meta.url);
      if (existsSync(src)) { copyFileSync(src, new URL(`events-${i}.json`, OUT)); events = `events-${i}.json`; }
      else console.warn(`没有 ${src.pathname}（先构建这套合集），事件简介不可用`);
    }
    return { vol, events, color: S.color, dark: S.dark || S.color };
  }),
};
// 各合集的目录页
const nav = SERIES.map((S, i) => `<a href="${esc(conf.series[i].vol)}index.html">${esc(S.name)}目录</a>`).join('');
const html = r('./engine/globe.html')
  .replace('{{SUBTITLE}}', esc(GJ.subtitle)).replace('{{NAV}}', nav).replace(/寰宇舆图/g, esc(GJ.title))
  .replace('{{CONF}}', JSON.stringify(conf).replace(/</g, '\\u003c'));
// 疆域数据在 d3 等脚本下载、页面脚本运行之前就开始下载（地形贴图由页面按先后载入，不预载，免得慢网速下与疆域数据抢带宽）
const preload = `<link rel="preload" href="${conf.data}" as="fetch" crossorigin="anonymous">`;
const page = html.replace('{{PRELOAD}}', preload);
writeFileSync(new URL('index.html', OUT), page);
const kb = f => (readFileSync(new URL(f, OUT)).length / 1024).toFixed(0) + ' KB';
console.log(`${OUT.pathname}index.html · ${D.vols.length} 卷 · ${D.events.length} 事件 · 首屏数据 ${kb('globe-data.json')}（另有 vol/ ${D.vols.length} 个、bm/ ${D.nbm} 个按需载入）`);
