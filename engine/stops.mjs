// 行迹补点（books/_stops.js）：人物没有单独成事件的任职、贬谪、居住地点。build.mjs 注入各卷页面（STOPS_INJ），build-series.mjs 写进数据下载的 people.json。
// 键为本名的只用于登记在 _people.js 且适用该卷的人物，“名@卷”只用于该卷；只取年份在该卷时间轴内的各条。
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

export function loadStops(root) {
  const f = new URL('./books/_stops.js', root);
  if (!existsSync(f)) return {};
  const c = {}; vm.createContext(c); vm.runInContext(readFileSync(f, 'utf8') + '\n;this.S = STOPS;', c);
  return c.S;
}

// 返回 { list: [[名, 年, 月, 古地名, 今地, [经, 纬], 说明], …], problems: [] }
export function stopsFor(S, id, BOOK, PEOPLE_RAW, common) {
  const list = [], problems = [], raw = new Map(PEOPLE_RAW.map(p => [p[0], p]));
  for (const [key, entries] of Object.entries(S)) {
    const [n, bk] = key.split('@');
    if (bk ? bk !== id : !common(n, id)) continue;
    if (!raw.has(n)) continue;
    const life = common(n, id) ? common(n, id)[1] : raw.get(n)[3] || '';
    const lm = String(life).match(/^约?(前)?(\d+)?\??\s*[–-]\s*约?(前)?(\d+)?/);
    const a = lm && lm[2] ? (lm[1] ? -lm[2] : +lm[2]) : null, b = lm && lm[4] ? (lm[3] ? -lm[4] : +lm[4]) : null;
    for (const [y, mo, pl, m, ll, note] of entries) {
      if (y < BOOK.range[0] || y > BOOK.range[1]) continue;
      if (!(mo >= 1 && mo < 13) || !Array.isArray(ll) || ll.length !== 2 || !ll.every(Number.isFinite) || !pl || !note) problems.push(`行迹补点「${key}」${y} 年「${pl}」的格式不对`);
      if ((a != null && y < a) || (b != null && y > b + 1)) problems.push(`行迹补点「${key}」${y} 年「${pl}」不在生卒 ${life} 之内`);
      list.push([n, y, mo, pl, m || '', ll, note]);
    }
  }
  return { list, problems };
}
