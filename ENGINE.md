# 舆图引擎

把一本书（演义或史书）做成可交互的历史地图：随时间变化的势力疆域、按年和事件推进的时间轴、事件与人物互相跳转、人物行迹，以及人物交汇图。

```
yutu/
├─ build.mjs              node build.mjs <书>  →  dist/<书>/index.html（含地形图片）
├─ engine/                与具体书无关的页面与交互
│  ├─ page.html           页面模板（{{title}} 等占位符由 build 填入）
│  ├─ app.js              地图、时间轴、面板
│  ├─ story.js            人物交汇图
│  ├─ cal.js              事件纪年的写法（引擎与目录页检索共用）
│  └─ music.js            背景音（原创合成，或播放本地音频）
├─ basemaps/china/        底图包：投影、地形、现代行政区
│  ├─ basemap.json        投影参数、地形图层范围、国名标注
│  ├─ geo.json            河流、湖泊（中国内地主要水系取自 OpenStreetMap，境外及边疆由 tools/waters.js 补入）
│  ├─ units.topo.json     陆地：地级行政区拼块（全国 + 朝鲜、韩国、越南）与周边国家，同一份拓扑；今省界、国界、海岸线都由它合并得到
│  └─ terrain*.webp       与投影对齐的地形图
├─ books/
│  ├─ sanguo/book.js      《三国演义》
│  └─ _template/book.js   新书模板（极简楚汉示例，演示公元前年份与《史记》篇目）
└─ tools/                 重新生成底图与检查数据的脚本（npm i 于 tools/ 下）
```

## 新增一本书

1. 复制 `books/_template/` 为 `books/<书名>/`，改写 `book.js`。
2. `node build.mjs <书名>`。构建时会校验：事件里的人物都在人物表中、人物的势力已定义、事件年份在时间轴范围内且不为 0。
3. `node tools/palette.js <书名>` 检查同时期势力的配色是否容易混淆（ΔE < 25 标 ✗）。
4. 合集构建后（独立书另跑 `node build.mjs <书>`），`node tools/adjcolor.js [书 …]` 默认检查合集各卷和独立书，按页面实际的拼块求出地图上接壤的势力，逐个时间步检查相邻色块的色差（ΔE < 20 标 ✗，需要本机 Chrome）。同一势力键在各卷用同一颜色，改色时各卷一起改。

## book.js 数据格式

所有字段都是普通的全局常量，按下面的名字定义。

### `BOOK` 配置

| 字段 | 说明 |
|---|---|
| `id` `title` `brand` `seal` `subtitle` | 标识、标签页标题、页头大字、印章字、副标题 |
| `basemap` | 使用的底图包（`basemaps/` 下的目录名）：`china`、`europe`、`eurasia`、`southasia`、`dongya`、`mideast`、`africa`、`nanya`、`world`、`tianzhu` |
| `range` `startYear` | 时间轴起止年、打开时停留的年份。公元前写负数，没有 0 年 |
| `approxBefore` | 可选。此年以前的年份只是约数：显示为“约前…”，不推算干支 |
| `yearStride` `axisTicks` | 可选。`yearStride: [[起年, 间隔], …]` 让时间轴分段抽稀（如史前每 40 年一格），事件、疆域变化、阶段所在的年份总会保留；`axisTicks` 指定时间轴下方标出的年份 |
| `baseFaction` | 所有种子点的初始势力 |
| `scope` | 纳入本书的现代行政区：`provinces` 整省；`partial` 省内部分地级市；`minLat` 外国按纬度截取（如 `{ 越南: 15.4 }`）。不在范围内的省区地图上始终显示“今某省” |
| `regions` | 古政区说明：`toggle` 地图开关文字、`unit` 种子点单位（郡）、`group` 分组单位（州）、`legendNote` 图例说明、`order` 交汇图中分组的上下顺序 |
| `calendar` | 纪年：`eras` 每个朝代的 `[[起始年, 年号], …]`（不立年号、以帝号接续纪年的写成 `[558, '明帝', 2]`，第三项为起始年记作第几年），`spans` 每个朝代在本书中的起止年（可写第三项“停用的公历月份”，如 `[589, 618, 4]` 表示隋的纪年到 618 年 4 月为止，此后的事件不再补出这一家；不写时卷末之前结束的最后一年整年不补）；`eras` 的每项还可写第四项“改元的公历月份”（如 `[757, '天成', 1, 11]`，事件详情据此按月份取他家的新旧年号；事件没写 `cal` 时也按此取年号；同一月先后改元的可写小数，如 6.5），年号写作 `null` 表示这一家从此年起中断纪年；同一年先后改元的，时间轴合写作“嗣圣、文明、光宅元年”，事件详情按月份取当时已生效的一个（契丹 947 年先改大同、后改天禄）；接续他家年号的写第三、四项（石敬瑭起兵后沿用长兴，写作 `[936, '长兴', 7, 6]`），只认第七年以后，改元月份之前不补；两家同名年号推出同一年的（晋、汉都有天福十二年），事件的 `cal` 归后起的一家；`axis: ['后梁', '契丹', …]` 让时间轴与年份标题只列这几家（并存年号太多时用），事件详情仍补出各家；`zai: [744, 757]` 让这些年份写作“载”（唐天宝三载至至德二载；758 年二月已改元乾元，按年标注时不能再写“载”），写成 `{ 唐: [744, 757] }` 则只用于这一家；或者直接写 `label(y)` 返回 `[{ d: 朝代, s: '某某几年' }]` |
| `source` | 出处：`type: 'chapters'`（章回，`refs` 为回数，`titles` 为回目数组 `[[上句, 下句], …]`，`unit` 默认“回”）或 `type: 'sections'`（篇目，`refs` 为篇名，`titles` 为 `{ 篇名: 说明 }`）；`heading` 为详情页小标题 |
| `tags` | 事件 `src` 字段到标签文字的映射，如 `{ 演义: '演义情节' }` |
| `peopleGroups` `otherGroup` | 人物页的阵营分组 `[[势力, 组名], …]` 及其余人物的组名 |
| `storyDefault` | 交汇图默认显示的人物 |
| `searchHint` `notes` `musicTitle` | 搜索框提示、本年面板底部说明、背景音按钮的悬停文字 |
| `outsideLabels` | 设为 false 时，范围外的今国名、今省名不常显，只在放大或打开今行政区时显示（世界底图各卷用） |
| `outer` | 可选。底图范围以外的周边陆地（`units.topo.json` 的 `nb`，如西伯利亚、日本本土）按势力上色：`{ 周边陆地名: 势力 \| [[起始时刻, 势力或 null], …] }`；只上色，不设种子点、不计入势力的地块数 |

### 地图与疆域

- `FACTIONS`：`{ 键: { color, name: t => 名称, hideLabel?: t => 布尔, mapName?: t => 地图上的短名 } }`。`BOOK.shortMapLabels: true` 时地图上自动去掉名称里括号中的说明（图例和面板仍显示全名）。
  - `realm?: 字符串 | t => 字符串`：势力的所属。配合 `BOOK.realms: { 键: '显示名', … }`（如 `{ han: '汉朝治下', pan: '起兵反叛' }`）：同一所属的势力之间只画细边界，不同所属之间画粗边界；图例和面板的势力列表按所属分组并给出小计，没有所属的归入 `BOOK.otherRealm`（默认“周边”）。`BOOK.looseRealms: ['键', …]` 中的所属只用于图例分组，彼此之间仍画粗边界（如互相攻伐的群雄）。`t` 为时间轴时刻 = 年 + (月 − 1) / 12，可据此按月改名。注意公元前为负数：前 206 年二月 = −206 + 1/12 ≈ −205.92，比较时要按这个数值写。
  - `blank: true`：该势力的地盘不着色、透出地形，用于“聚落稀少 · 文化面貌不明”之类的空白地区（可作为 `baseFaction`）。
- `BOOK.view`（可选）：若干 `[经度, 纬度]`，页面初始视野缩放到恰好容纳这些点，可以比默认画面更大（如需要看到漠北、西域的书），“复位”按钮回到这个视野。默认不放大到超过全图；只看局部地区的卷（如西方舆图卷一只看近东）可再写 `BOOK.viewMax`（如 3），允许初始视野放大到这个倍数。
- `SEEDS_RAW`：每行若干个 `分组|名称|经度,纬度`，用两个以上空格分隔。每个现代地级行政区归入最近的种子点，拼成古政区；分组即上一级（州）。
- `UNIT_OVERRIDES`（可选）：`{ 现代地级市名: 种子点名 }`，修正“最近”分错的情况。键也可以写成 `'国家/区名'`（拼块属性 `p/n`），先按它查，再按区名查，用于不同国家里同名的拼块。列国舆图写成 `Object.fromEntries([[种子点, [拼块名…]], …].flatMap(…))`；`build.mjs` 对两种写法都检查重复的键。底图简化时几何被删空的小国小岛，种子点没有别的拼块时在种子点画小圆点，与地块一样进图例、本年列表和疆域变动。
- `SNAPSHOTS`：`[年, 月, [[势力, 范围, 注?], …], 注?]`，按时间顺序累加。注写成字符串（依据，如“新唐书·地理志七下”）或 `{ ref: 依据, q: 存疑说明 }`，范围一项的注与整条快照的注合并、前者优先：鼠标移到地块上显示此刻的归属从哪一年哪个事件起、依据什么；带 `q` 的地块叠斜线纹，图例注明“归属存疑或只是名义”；事件详情的“疆域变动”列出这一步改变归属的郡和注。范围可写种子点名、`@分组`、`#势力`（该势力此刻的全部地盘）、`*`（全部），空格分隔。月份可以是小数，用于和同月事件排先后。
- `ZHOU_LABELS`：`[[名, 经度, 纬度], …]`，地图上的大区名。
- `CITIES`：`{ n: [[起始年, 名], …], ll: [经度, 纬度], m: '今地', cap: 1 }`，名字可随年份变化；第一个起始年之前不显示，名字写作 `''` 的年份起也不显示（用于废弃的都邑）。`cap: 1` 为全卷都城；迁都、亡国的写成 `cap: [[阈值, 1], [阈值, 0]]`，与城名同一口径（`tools/citystep.js`、`tools/facstep.js` 一并核对）；迁到别处的新都另设一点，不要靠改名把旧都的点挪作新都。同一城邑的宫城、新旧城不要另设相距很近的点，以免圆点与标签重叠。页面按级别显示城邑：都城与本卷有事件落在附近（0.35° 以内）的城邑一直显示，其余放大到 2.4 倍以后才显示；城名按都城、有事件、其余的顺序在屏幕上互相避让，挤不下的只留圆点（`engine/app.js` 的 `cityDeclutter`）。
- `PHASES`：`[[起年, 止年, 阶段名], …]`。

### 事件与人物

- `EVENTS`：`{ y, mo, t, p, m, ll, k, refs, src?, d, who }` —— 年、月、标题、古地名、今地、`[经度, 纬度]`、`war`|`pol`|`dip`|`eco`|`cul`（战事、政事、外交、民生、文化；民生指户口、赋役、财政、灾荒、移民等，与前三类同在史事一线，文化单独一线）、出处、可选标签、简介、参与人物。数组顺序不要求按时间，引擎按年月排序。
  可选 `cal`：原书纪年（如“汉三年十月”），显示在事件详情里，替代按年号推算的文字。适用于岁首不在正月的历法——年份 `y` 与月份 `mo` 仍按公历填写，保证排序正确。
- 简介中可以用 `**…**` 标出原书引文，页面上显示为加粗下划线，悬停提示 `BOOK.quoteLabel`（如“《史记》原文”）。另一出处写作 `**左传|…**`，显示为蓝色虚下划线，悬停提示“《左传》原文”。`node tools/quotes.js <书> <原文目录> [左传=原文目录 …]` 逐条核对引文是否出现在原文中。
  可选 `post: [人名, …]`：事件发生时其中的人已经去世，只是身后出现在事件中（追尊、图像、平反、改葬，作为复仇对象、身后被采纳的建议，或事件开头追述其生前之事），须同时写在 `who` 里。页面上这些人的人物标签显示虚线框和“身后”，人物页的经历里也标“身后”且不编号；地图行迹、生卒条、人物交汇图、同场人物都只计在世时的事件。`node tools/posthumous.js` 按生卒年列出卒年早于事件、却没标 `post` 的人物（带 `src` 标签的演义情节等虚构事件不查），应为 0；一个人自己的死亡事件应放在他去世的年份，不要并进几年后的事件里。
- `PEOPLE_RAW`：`[名, 势力, 字, 生卒, 简介]`。生卒写作 `161–223`、`?–220`、`前232–前202`。
- 目录页“总览”页签（`engine/overview.mjs` 生成数据，`engine/overview-client.js` 画）：历代疆域总览取各卷卷末一刻，另加谭图各册总图的年份（落在哪卷按哪卷），用 `tools/land.js` 的 `land`、`stateAt`（与引擎同一归属规则）给 `basemaps/china/overview.json` 的简化拼块上色，可拖动、播放，点“到这一卷的这一年”打开该卷的 `?y=`；地址可写 `#tab=overview&y=年份`。`overview.json` 由 `node tools/overview-geo.mjs [底图包，默认 china]` 生成（按底图投影逐条公共边简化，拼块顺序与 `land.js` 一致，入库），底图改了要重跑。下方的历代纪年条带取自 `books/_dynasties.js`：`[名, 起年, 止年, 类别]`，类别 p 时期、z 统一王朝与中原、n 南方与分立、b 北方民族、x 周边，构建时按类别分行。
- `books/_lines.js`（`LINES`）：全书共用的线状图层——长城与边墙、运河、道路、丝路、航线。每条写 `{ k: 类别, n: 名 | [[起始年, 名], …], y: [起年, 止年], p: [[[经度, 纬度], …], …], d: 说明, r: 依据 }`，名称随时代改换的写法与城邑相同；构建时只注入与本卷年代有交集的各条，页面按当前一步的时刻显示 `y[0] ≤ t < y[1] + 1` 的各条，悬停显示名称、年代、说明与依据，图例列出此刻可见的类别，页头“长城运河”可以关掉。走向按谭图描大致转折处，只示意。
- `books/_people.js`（`PEOPLE_COMMON`）：在多本书中出现的人物，字、生卒和简介统一写在这里，构建时覆盖各书 `PEOPLE_RAW` 中的同名人物（势力仍按各书）；各书中这些人物写作 `['名', '势力', '', '', '']`，不另写简介。同名异人（如曹魏王肃与北魏王肃）在条目第四项列出适用的卷 `['xiaowen', 'liuzhen']`，只覆盖并联动这些卷，其他卷的同名者各写各的。简介写此人一生；其中的引文一律注明出处（`**史记|…**`、`**汉书|…**` 等），构建时与该书默认出处相同的会去掉前缀。用 `node tools/quotes.js _people <史记目录> 史记=… 左传=… 汉书=… 后汉书=… 三国志=…` 核对。《三国志》语料含裴松之注，引用裴注所引诸书时在正文中注明出处。

## 底图与地形

各底图（含世界底图）一律用米勒投影（`basemap.json` 的 `projection.type: "miller"`，`rotate` 定中央经线，`fitPoints` 定取景；外围的大陆形状基本不变形，高纬度的放大比墨卡托小）。引擎、`tools/terrain.js`、`tools/overview-geo.mjs` 认得的投影：`miller`、`mercator`、`equirectangular`、`conicEqualArea`、`conicConformal`、`equalEarth`。改投影后要重渲染该底图的四张地形图、重跑 `tools/overview-geo.mjs`，并按新投影换算 `overviewView`。

`basemaps/china` 西起葱岭以西（约东经 73°），北达约北纬 58°，东到日本海、库页岛（外加一圈低清地形）；其余底图包见各合集的说明。范围以外的书（如《西游记》）需要新建底图包：调整 `basemap.json` 的投影，并用 `tools/terrain.js` 按同一投影重新渲染地形（脚本内的投影参数需同步修改）。

- `tools/units.js`：由 DataV 地级边界、geoBoundaries 一级行政区和 Natural Earth 1:1000 万国界生成 `units.topo.json`。所有陆地一起简化，拼块外缘、省界和海岸线完全重合；周边国家之间的陆上国界不画，地形图按陆地轮廓裁切。
- `tools/waters.js`：从 Natural Earth 1:1000 万河流、湖泊和少量 OpenStreetMap 河道（鄂尔浑河、土拉河、克鲁伦河、弱水等）给 `geo.json` 补上境外及边疆水系，补入的要素带 `s:'x'`，重跑时自动替换。有飞地的地级区（如伊犁州的奎屯）在页面里会拆成几块，各自归入最近的种子点。
- `tools/terrain.js`：由 AWS Terrarium 高程瓦片渲染地形（`base` 层与 `relief` 层）。
- 底图范围以外的地形 `terrain-world.webp`（`basemap.json` 的 `terrain` 里带 `"world": true` 的一项，范围为底图四周各外扩 1.5 倍 `[-1.5W, -1.5H, 2.5W, 2.5H]`）：用 z4 全球瓦片（x、y 均 0–15）渲染，`node tools/terrain.js <瓦片目录> basemaps/<底图>/terrain-world.webp '{"z":4,"tiles":[0,15,0,15],"ext":[…],"sc":0.55,"feather":0}' <底图>`。单卷页把它画在 `globeCover` 框外的全球陆地上，以及框内底图陆地上其他地形图范围以外的部分。
- `tools/units-ne.js`、`tools/waters-ne.js`：按 `tools/bm/<底图>.js` 的配置（范围、按一级行政区或整国作拼块的国家、切块、河湖译名）由 Natural Earth 生成新底图包的拼块与水系；`dongya`、`mideast`、`africa`、`nanya`、`world` 由它们生成。
- `tools/addunits.js`：在现有底图的周边陆地（`nb`）里按另一份底图的轮廓切出新拼块，原有拼块序号不变；之后跑 `tools/topo-retopo.js`，再用 `tools/land.js` 核对各卷原有拼块的归属没有变。
- `tools/palette.js`：检查配色；`tools/adjcolor.js`：在构建好的页面里检查相邻势力的色差（`--ci` 有撞色时以非零状态退出，CI 用）。

数据来源：DataV 行政区划、geoBoundaries、Natural Earth、OpenStreetMap（河流，ODbL）、AWS Terrarium 高程。

## 合集（连续阅读）

`series.json` 列出合集的卷目和顺序。`node build-series.mjs` 会把每卷构建到 `dist/series/<书>/index.html`，三张地形图只在 `dist/series/` 放一份，同时生成目录页 `dist/series/index.html`。

- 合集里的每卷，时间轴一栏会显示"卷几 / 共几卷"、"目录"、"‹ 上一卷"和"下一卷 ›"。读到最后一个事件，"下一卷"按钮会亮起。
- 阅读位置随时写进地址栏：事件为 `?ev=`，人物页为 `?p=`（沿行迹浏览时两个都写），年初一步为 `?y=年份`，复制地址即可回到这一步。
- 链接带 `?at=start`（从下一卷开头读起）或 `?at=end`（回到上一卷的最后一个事件）。
- 跨卷人物：只有登记在 `books/_people.js` 的人物才跨卷合并（各卷须写成同一个名字；同名异人在条目第四项列出适用的卷，如西晋王衍只用于两晋三卷，未登记的同名者各归各卷、在目录页按生卒分作两人）。登记的人物在两卷以上出现时，人物页的经历事件会按时间插入其他卷的事件，标“见卷几《…》”，点击跳到那一卷，链接带 `?ev=事件标题&p=人物`，打开该事件并沿此人的行迹浏览。
- 跨卷重叠：相邻两卷可以在时间上重叠（各从不同线索叙述，如卷二齐桓公与卷三晋献公、骊姬之乱的前 656–前 643 年）。上卷末事件晚于本卷首事件即视为重叠，同月首尾相接或以同一事件衔接的不算：时间轴一栏显示“与上卷重叠 某年–某年”，“下一卷”按钮的提示也会注明，目录页在年份后标出；人物页里，重叠处同名同年的事件本卷已有时，不再重复列出他卷的那一条。`series.json` 中某卷可写 `gap` 字段，作为该卷与上一卷之间的特别说明。
- 跨卷衔接：`node tools/seam.js` 比较相邻两卷交界处（上卷最后一个事件、下卷第一个事件）各地块的势力名称，列出不一致之处；按现代地级拼块对齐（与引擎一样考虑 `UNIT_OVERRIDES`，见 `tools/land.js`），两卷种子点不同时也能比较。新增或修改一卷后应跑一遍，名称以外的差异都要有史实依据。
- 地图变动要落在对应的事件上：地图在“第一个时间不早于快照的事件”处显示变化，所以快照的年月应与描述这次变动的事件一致（同月有几个事件时用小数月份排先后），事件简介里要写到这次变动；没有合适事件的，补一句简介或补一个事件。同一时刻的几处变动写在一条快照里（两条同年同月的快照在同一步一起生效，前一条会被后一条覆盖）。`node tools/snapev.js [书 …]` 列出显示事件的简介里没有提到变动地名的快照，逐条确认，同时检查快照是否按时间排序。
- `node tools/refs.js [书 …]` 列出事件 `refs` 里不在 `BOOK.source.titles` 中的篇名（篇名写法与篇目表一致，跨书引用带前缀如 `汉书·`、`后汉书·`），应为 0。
- `node tools/unlinked.js [书 …]` 列出事件简介里提到、却没写进该事件 `who` 的人物（本卷人物表里没有的标“＋”）。参与事件、有言行的人物应当挂上；典故、追述、亲属称谓、身后追尊，以及同名异人（如更始的王匡与王莽之子王匡、宦官曹节与曹操之女曹节）不挂，所以列表不会是 0，逐条确认即可。
- `node tools/evorder.js [书 …]` 检查事件先后是否自相矛盾（死亡事件的判断与 `posthumous.js` 共用 `tools/death.js`）：人物在自己的死亡事件之后又以生者身份出现、出现在出生之前，以及 `cal` 的月份与 `mo` 的换算和本卷其他事件不一致（夏正某月一般对应公历次月；王莽年号用丑正，不比较），应为 0。
- `node tools/thresholds.js [书 …]` 检查势力名称等按时间切换的阈值（`t < X`）：引擎的时刻是 年 + (月 − 1) / 12，阈值应不大于触发它的事件的时刻（如 220 年 11 月写 220.83，不能写成 220.85），应为 0。
- `node tools/noland.js [书 …]` 在无头 Chrome 里列出分不到任何地块的种子点（地级拼块比种子点粗时会出现），结果写入 `tools/noland.json`，`coexist.js`、`palette.js` 据此剔除这些种子点；改过种子坐标或 `scope` 后重跑，应为 0。种子点比地级区密的地方（山东、喀什、酒泉，以及燕云十六州南缘的沧州、保定、廊坊）已在 `tools/units.js` 里按县界切开。`noland.js`、`adjcolor.js` 用环境变量 `CHROME` 指定 Chrome，未指定时按平台查找（`tools/chrome.js`），临时目录在退出时删除。`snapev.js`、`legendname.js` 用 `tools/land.js` 按同样的规则剔除零地块种子。
- `node tools/caltext.js <书> [年份 …]` 列出各事件在页面上显示的纪年和该年的年号表，用来核对并列纪年与改元月份。
- 以上数据检查脚本默认处理合集各卷和 `books/` 下的独立书（如《三国演义》 `sanguo`，见 `tools/books.js`）。
- 引文核对记录：`node tools/fetch-corpus.js [书 …]` 按各卷 `source.titles` 从维基文库抓原文（分卷史书按卷数对页面，《三国志》的魏、蜀、吴书编号换成全书卷次；诗文、文献按篇名找同名页面，跟随重定向，消歧义页按作者挑选，展开嵌入的子页面、扫描本校对页和目录页的分章），缓存在 `tools/.corpus/`（不入库，只用 UA `yutu-map/1.0`，每次请求间隔 1.5 秒）。`node tools/quotecheck.js [书 …]` 逐卷核对，先在本卷篇目的原文里找，再到全部已抓原文里找，原文句间夹校注的按分句找；结果（引文数、找到数、未找到的原句、未对上页面的篇目、日期）写入 `tools/quotes-log.json`，入库留作记录。未找到的多是维基文库没有收录的诗文、近人文章，以及与通行本文字不同的版本，逐条看过即可；改了引文后重跑本卷。
- 跨河归属：`node tools/rivercross.js [书 …]`（在 check.sh 里）。拼块中心到所归种子点的连线若穿过大河（长江、金沙江、黄河、淮河、汉江、渭河、湘江、赣江、西江、松花江、黑龙江），而本岸 1.5 倍距离内另有种子点、且两者在某个快照分属不同势力，就报出来；大河从拼块中间穿过的不查。核过无误的写进脚本里的 `OK` 名单（注明理由），要改的在该卷 `UNIT_OVERRIDES` 指定。
- 页面冒烟测试：`node tools/smoke.js [书 …]`（先构建合集）在无头 Chrome 里打开各卷与目录页，模拟读者操作——各卷逐个翻完事件、打开人物页、切换右栏页签、人物交汇图与文化线，目录页逐个打开页签、在总览里翻帧和播放、检索一个词——收集脚本报错、未处理的 Promise 拒绝、console.error、引擎的 unknown seed / missing person 警告和资源加载失败（Google Fonts 除外，CDN 脚本加载失败重跑一次），地图没画出拼块也算失败。默认同时开 4 个（环境变量 `SMOKE_JOBS`），全书约一分钟；CI 在构建后跑这一步，有问题不发布。
- 数据下载：`build-series.mjs` 构建时调用 `engine/export.mjs`，在 `dist/series/data/` 写出 `events.csv/json`（全部事件，正文经 `plain` 把原文引文改为引号）、`people.csv/json`（与目录页同一套跨卷合并）和 `territory.json`（各卷种子点 `[州, 名, 经度, 纬度]`、势力的名称/颜色/所属按时刻取值、快照首条开局全量其后只记变化的种子点，解析规则与 `tools/land.js` 的 `stateAt` 相同）。CSV 带 BOM。凡例页与 README 链到 GitHub Pages 上的这些文件（artifact 查看器不允许下载，所以不用相对路径）。
- 目录页“凡例”页签的正文在 `engine/about.html`，引文核对总数构建时取自 `tools/quotes-log.json`。各卷事件与人物页末尾的“纠错”链接打开 GitHub 新 issue，预填卷名、条目、纪年与 `?ev=` / `?p=` 页面地址（`engine/app.js` 的 `fixLink`）。
- `node tools/orphans.js [书 …]` 列出人物表里没有挂到任何事件上的人物，应为 0。
- 目录页检索：`build-series.mjs` 把各卷的全部事件（标题、地名、纪年、人物、简介）和人物（跨卷人物合为一条，简介以 `_people.js` 为准）写进目录页，在搜索框里输入人名、字、古今地名、年号或事件，结果分人物和事件两组，可限定类别和卷；按 `/` 聚焦，方向键选择，回车打开。点事件打开该卷的这一事件（`?ev=`），点人物打开所选卷的人物页（`?p=人物`）。检索词保存在地址的 `#q=` 中，从卷里返回时结果仍在。
- 单本构建（`node build.mjs <书>`）不受影响，不显示这些导航。
- 发布时以目录页为主页，各卷的 index.html 和地形图作为附带文件一起发布。

## 第二套合集：西方舆图

`series/west/` 是用同一引擎做的第二套合集，共 51 卷（50 卷正编，自乌鲁克起到第二次世界大战，另有《希腊化》一卷）。合集根目录由环境变量 `YUTU_SERIES` 指定，不设时为仓库根目录（华夏舆图）。

- 构建：`YUTU_SERIES=series/west node build-series.mjs`，输出到 `dist/series/west/`（`series.json` 的 `out`），单卷 `YUTU_SERIES=series/west node build.mjs <书> [--series]`。
- 检查：`YUTU_SERIES=series/west sh tools/check.sh`，各项与华夏舆图相同。
- 底图：`basemaps/europe/`（欧洲、北非、西亚的 NUTS-3 与各国一级行政区，`tools/units-europe.js` 生成拼块、`tools/waters-europe.js` 生成河湖）。底图配置 `natline: false` 不画主区外缘，`noProvLabel` 列出不标“今某某”的微型国家，`modernToggle` 改“今省界”开关的名字。
- 书的配置：`calendar.ganzhi: false` 不显示干支，纪年栏写罗马建城纪年与奥林匹亚纪年；`ziLabel: ''` 隐藏人物页的“字”；`linesToggle` 改“长城运河”开关的名字（西方各卷为罗马大道，数据在 `series/west/books/_lines.js`）；`quoteLabel` 改引文悬停的前缀。`series.json` 的 `ziLabel` 同样作用于目录页检索。
- 引文：正文写 `**译文||原文**`，页面显示译文、悬停显示英译原文。原文一侧用 `node tools/fetch-perseus.js` 抓的公有领域英译核对：`YUTU_SERIES=series/west node tools/quotes.js <书> tools/.corpus/west`。
- 地区：种子点按古代部族与城邦的中心摆放，现代 NUTS-3 / 一级行政区归入最近的种子点；个别拼块用 `UNIT_OVERRIDES` 指定（如比雷埃夫斯归阿提卡）。

## 第三套合集：列国舆图

`series/lieguo/` 画 1945 年以来的国家与疆界，按年代与地区分卷，共 14 卷，从《战后重划》（`zhanhou`，1945–1949）到《世纪之交》（`shiji`，1994–2011），已全部完成。规划（系列名、止于 2011 年、14 卷卷目、体例与取材规则）见项目的规划文档。

- 构建与检查同西方舆图：`YUTU_SERIES=series/lieguo node build-series.mjs`、`YUTU_SERIES=series/lieguo sh tools/check.sh`，发布在 `/lieguo/`。
- 底图：`basemaps/eurasia/`（北欧亚，原苏联 15 国的 Natural Earth 一级行政区，`tools/units-eurasia.js` 生成拼块、`tools/waters-eurasia.js` 生成河湖；南千岛群岛从萨哈林州拆出、拜科努尔补作哈萨克斯坦的拼块）。地形用 `tools/terrain.js … eurasia`，z6 瓦片。
- 各卷底图不同：`BOOK.basemap` 按地区取（欧洲卷用 `europe`，原苏联用 `eurasia`）。合集 `series.json` 的 `basemap` 只是默认值；地形图放在合集根目录共用，与默认底图不同的卷加底图名前缀（如 `europe-terrain.webp`）；目录页“总览”按帧换底图（`overviewVb` 可按底图改总览的取景）；`tools/rivercross.js` 按各卷的底图查。目录页纪年条带可写 `strip`、`stripPx`（每年像素，默认 1.3）、`stripTick`（刻度间隔，默认 100 年）。
- 《战后重划》：占领区、割让地区按今天的行政区取近似（德国 NUTS-2，奥地利、波兰 NUTS-3）；每个国家、占领区、待定地区一个种子点，拼块用 `UNIT_OVERRIDES` 逐块指定，只有与瑞士州名重名的 `Freiburg`、`Jura` 按最近种子点（`UNIT_OVERRIDES` 按名称匹配；要区分国家时写成 `'国家/区名'`）。小块的占领区、托管区用 `hideLabel` 不标势力名。
- 《南亚分治》：底图 `basemaps/southasia/`（Natural Earth 一级行政区，`tools/units-southasia.js`、`tools/waters-southasia.js`，锡亚琴冰川补作拼块；地形 z6）。印度、巴基斯坦都有名为 `Punjab` 的拼块，不写进 `UNIT_OVERRIDES`，靠两侧的种子点按最近归属；印度按地区多放几个种子点，国名标签才落在中部。
- 归属：现代国界就是当时的加盟共和国界，所以每个共和国只设一个种子点，拼块一律用 `UNIT_OVERRIDES` 指定，不靠“最近”；`tools/rivercross.js` 不检查已逐块指定的拼块。
- 体例：只记疆域变动与文化、科技大事，不写评价，各国领导人只写职务与任期；事件写到日（`mo` 用 `md(月, 日)` 排序，`cal` 显示日期）。已宣布独立而未获承认、或主权有争议的地块按实际管辖上色、加 `q` 叠斜线，图例文字用 `BOOK.hatchNote`。不收受版权保护的引文。
- `series.json` 可写 `seal` 改目录页印章字（默认“史”）；只有一卷的合集，卷首导航写“卷一 / 一”。

## 第四套合集：天竺舆图

`series/tianzhu/` 画南亚次大陆（今印度、巴基斯坦、孟加拉国、尼泊尔、不丹、斯里兰卡，加上阿富汗与伊朗东部）从印度河文明到 1947 年，共 20 卷，从《印度河文明》（`yinduhe`，约前 2600–前 1300）到《走向独立》（`duli`，1919–1947）。

- 构建与检查同西方舆图：`YUTU_SERIES=series/tianzhu node build-series.mjs`、`YUTU_SERIES=series/tianzhu sh tools/check.sh`，发布在 `/tianzhu/`。
- 底图：`basemaps/tianzhu/`，投影、取景与四张地形图都与 `basemaps/southasia` 相同（直接复制），只是拼块细到县：印度、巴基斯坦、孟加拉国、尼泊尔、斯里兰卡用 geoBoundaries 的二级行政区，每国都裁到 Natural Earth 的国界（实际管辖线）以内；阿富汗、不丹、马尔代夫、缅甸、土库曼斯坦、乌兹别克斯坦、塔吉克斯坦与伊朗东部七省用 Natural Earth 一级行政区；锡亚琴冰川补作一个拼块。同名的县加今邦名，如 `Aurangabad (Bihar)`。生成：`node tools/units-tianzhu.js <数据目录>`，再 `node tools/overview-geo.mjs tianzhu`。
- 引文：只收公版英译（普鲁塔克、阿庇安、波利比乌斯），写法同西方舆图；原文放在 `tools/.corpus/tianzhu/`（由 `node tools/fetch-perseus.js` 抓到 `tools/.corpus/west/` 后复制），`YUTU_SERIES=series/tianzhu node tools/quotes-series.js tools/.corpus/tianzhu` 写 `series/tianzhu/quotes-log.json`。阿育王法敕与印度典籍只作转述。
- 年代：古代南亚的年代多是推算的，各卷用 `approxBefore` 标“约”；纪年栏用 `calendar.label` 写出在位年（阿育王按灌顶后的年数，与法敕一致）与塞琉古纪元。只见于后世宗教典籍的事件标 `src: '传说'`。
- 命名：与其他合集共有的势力与人物（如马其顿、东方诸总督、塞琉古、帕提亚、萨尔贡），名称、全称与颜色照抄已有各卷，取名前先在 `series/*/books/*/book.js` 里查。
- 史前与原史各卷（如《印度河文明》）的“势力”是考古学文化，种子点用重要遗址或地理名称，着色只表示文化的分布范围；不在本图的人物（如两河的君主）归一个不上图的势力 `meso`。

## 第五套合集：美洲舆图

`series/meizhou/` 画南北美洲与加勒比，从约前 2600 年的小北文化到 1945 年，共 18 卷，从《奥尔梅克与查文》（`aoermei`）到《二战中的美洲》（`dazhan`，1939–1945）。

- 构建与检查同西方舆图：`YUTU_SERIES=series/meizhou node build-series.mjs`、`YUTU_SERIES=series/meizhou sh tools/check.sh`，发布在 `/meizhou/`。
- 底图：`basemaps/meizhou/`，米勒投影。拼块由 `node tools/units-meizhou.js <数据目录>` 生成（说明见脚本开头）：美国、加拿大、墨西哥、中美洲、南美各国用 geoBoundaries 二级行政区，太碎的在同一州、省之内按面积聚成几块，以最靠近中心的县、市镇命名并加州、省名，如 `Albany (New York)`；法属与荷属加勒比各岛用 Natural Earth 一级行政区；阿留申群岛的东经部分减去 360°，与美洲连成一片。水系 `tools/bm/meizhou.js`，再 `node tools/overview-geo.mjs meizhou`。
- 整州归属：拼块带 `s`（所在州、省的 Natural Earth 英文名）。`UNIT_OVERRIDES` 的键写成 `'@州名'` 或 `'@今国名/州名'` 时，把整个州、省的拼块归一个种子点（近代各卷按州界、省界划分时用）；先查拼块名，再查 `'@今国名/州名'`、`'@州名'`。`app.js` 与 `tools/land.js` 同一规则，`tools/rivercross.js` 不检查这样指定的拼块。
- 限定范围的最近归属：`UNIT_OVERRIDES` 的值也可以写成用空格隔开的几个种子点名（如 `'@Tottori': '因幡 伯耆'`），拼块只在这几个种子点里取最近的一个。东北亚舆图用它把日本的市町村限定在所属都道府县的旧令制国之内。
- 纪年：近代各卷的纪年栏写美国总统（`calendar.label`），换届与势力改名的时刻都要等于某个事件的 `T(年, 月)`。
- 命名：与其他合集共有的势力（西班牙、葡萄牙、法兰西、英格兰、尼德兰、俄罗斯、日本）与人物，名称和颜色照抄已有各卷；末卷的国名与列国舆图的美洲卷衔接。
- 引文：只收公版作品；原住民的口传史与后世编年史转述，标明出处类别（编年史、书信日志、政府文书、科学考察、报刊）。

## 第六套合集：东北亚舆图

`series/dongbeiya/` 画朝鲜半岛、日本列岛、琉球、库页岛与千岛，以及中国东北与俄罗斯远东的沿海，从古朝鲜与弥生（约前 300 年）到 1945 年，计划 17 卷，第一卷《古朝鲜与弥生》（`gu`）。

- 构建与检查同西方舆图：`YUTU_SERIES=series/dongbeiya node build-series.mjs`、`YUTU_SERIES=series/dongbeiya sh tools/check.sh`，发布在 `/dongbeiya/`。
- 底图：`basemaps/dongbeiya/`，米勒投影。拼块由 `node tools/units-dongbeiya.js <数据目录>` 生成（说明见脚本开头）：日本用 geoBoundaries 的市町村（北海道按面积聚块），朝鲜、韩国用市郡，中国东北、内蒙古东部、河北、京津、山东与俄罗斯远东南部用县级区划按面积聚块；拼块带 `s`（都道府县、道、省的 Natural Earth 英文名）。水系 `tools/bm/dongbeiya.js`，再 `node tools/overview-geo.mjs dongbeiya`。
- 种子点：日本按旧令制国（陆奥、出羽、越后、肥前等再分几区），朝鲜半岛按主要州郡；各卷共用一套种子点与 `UNIT_OVERRIDES`，后者按今都道府县、道写成“在几个种子点里取最近”。
- 命名：与华夏舆图共有的势力（燕、秦、汉、卫氏朝鲜、乌桓 · 鲜卑、高句丽、夫余、三韩、百济、倭等）名称照抄华夏舆图；与华夏舆图重叠的事件只画本地区的视角，注明“详见华夏舆图”。
- 引文：暂不作引文，古代史书一律转述并注明出处。

## 球面模式（试点）

构建时设 `YUTU_GLOBE=卷名[,卷名…]`，这几卷画成可转动的正射投影地球（平面地图仍是默认）：地形用 `basemaps/globe` 的经纬度等距贴图，复制到合集根目录加 `globe-` 前缀。只在试点卷上用，各卷的数据不需要改。

## 地球入口页：寰宇舆图

`node build-globe.mjs` 把 `globe.json` 列出的各套合集画在同一个可旋转的地球上，输出到 `dist/series/globe/`（发布在站点的 `/globe/`）。各卷页面与数据都不改，地球页直接读各卷的 `book.js`。

- 交互：拖动转地球、滚轮或双指缩放；地球正中的十字是焦点。时间轴单独控制，转动不改年份。地址 `#y=年份&ll=经,纬&k=缩放` 可回到同一视角，各合集目录页的“在地球上看”按钮（线上地球页的完整地址）带上本地区的 `ll`。
- 选卷：这一年有书写的各卷（年份落在卷首、卷末事件之间）里，每套合集取一卷：焦点落在卷的覆盖范围（卷末着色拼块所在的 5° 经纬格及其四周）内的卷优先，其中地域半径（拼块到中心的最大角距离）小的专卷先于全球卷；都不覆盖焦点时取地域中心最近的一卷（中心为卷末着色拼块的球面平均；年代重叠、地域相同时减去“这一年靠近卷中段”的加分），各套都画；离焦点最近的一卷为当前卷，盖在其他卷上面，右栏显示它的势力、这一年的事件与“打开这一卷的这一年”（`?y=`）。切换留 4° 余量。
- 着色与引擎同一规则：拼块按 `tools/land.js` 的拆法与归属，快照、势力名称（`mapName`、`hideLabel`、去括号）、颜色、`blank` 都按时刻取值，填色按 `--fo` 与陆地底色混合。
- 地形：`node tools/globe-terrain.mjs`（`tools/` 下 `npm i`）由 AWS Terrarium 高程瓦片直接按经纬度等距渲染，画法与 `tools/terrain.js` 相同（base 层山体阴影与高程着色、relief 层中性明暗）：全球一张（`basemaps/globe/world-*.webp`，4096×2048）、欧亚高清区一张（`terrain-*.webp`，范围与每度像素见 `globe.json` 的 `terrain`），入库；瓦片缓存在 `tools/.dem/`。页面用 WebGL 按正射投影取样，高清区内取高清贴图、边缘 4° 内与全球贴图渐变。新地区要更清晰的地形时放大高清区，重跑脚本。
- 事件简介：点事件点或右栏的事件时，从各合集导出的 `data/events.json` 读取。
- 全球陆地轮廓：`basemaps/globe/land-110m.json`（world-atlas 2.0.2，Natural Earth 1:1.1 亿）。

### 加一个地区

1. 照西方舆图的做法新建合集目录（如 `series/india/`）和底图包，构建到站点下的子目录（`series.json` 的 `out`）。
2. 在 `globe.json` 的 `series` 里加一项：`name`、`dir`（合集根目录）、`site`（发布在站点下的子目录）、`color` / `dark`（时间条与标签的标识色），需要的话在 `jump` 里加快捷按钮，把 `range` 放宽。
3. 全球贴图已覆盖各地；新地区想要和欧亚一样清晰时，放大 `terrain` 的范围，重跑 `tools/globe-terrain.mjs`。
4. 该合集的 `series.json` 可写 `"globe": "https://khe004.github.io/huaxia_map/globe/index.html#ll=经,纬&k=2.2"`，目录页出现“在地球上看”按钮。写完整地址：目录页也作为 artifact 发布，那里相对地址打不开。
5. Pages 工作流里新合集的构建要放在 `node build-globe.mjs` 之前。

`node build-globe.mjs --standalone` 单独发布（如 artifact）时用：卷的链接改为 `globe.json` 的 `pages` 绝对地址，并把各合集的 `events.json` 复制到地球页旁边（需先构建各合集）。
