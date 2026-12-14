#!/usr/bin/env node

/**
 * 購読フィード（`.ics`）を作る。段階2。
 *
 * 設計は docs/supporter-timeline-design.md の「購読フィード」を正とする。
 * 組み立ては public/assets/ics.js が受け持ち、ここは**何を出すかだけ**を決める。
 * 画面からのダウンロード（public/assets/timeline.js）と同じ `buildCalendar()` を
 * 呼ぶので、2つの出口で中身がズレない。
 *
 * **出力先のURLは変えない。** 購読者は最初に登録したURLを持ち続けるため、
 * `?v=` を付けず、置き場所も動かさない。`tools/asset-versions.mjs` は `.ics` を
 * 対象にしていないが、これは偶然ではなく決めごととして守る。
 *
 * **消えた予定は墓標として残す。** 生成物から消すだけでは、購読した人のカレンダーからは
 * 消えない。前回のフィードを読み、今回いなくなったUIDを STATUS:CANCELLED で出し続ける。
 * 残す期間は、その予定が結び付く試合の試合日から1週間後まで。
 */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const repoRoot = path.resolve(__dirname, '..');
const DEFAULT_EVENTS = path.join(repoRoot, 'public', 'data', 'calendar-events.json');
const DEFAULT_MATCHES = path.join(repoRoot, 'public', 'data', 'matches.json');
const PROD_ID = '-//SANGA TOOLBOX//SUPPORTER TIMELINE//JA';

/**
 * フィードは2本ある。
 *
 * **`main` のURLと中身は変えない。** いま登録している人は「チケットの発売開始と試合」が
 * 来ると思って登録しており、当日のブースや入場の時刻が黙って増えると、
 * 登録した覚えのないものが届くことになる。分割より悪い。
 *
 * **`events` は足すほう。** 記事から読み取った当日の予定だけを配る。1試合で10件を
 * 超えるので、チケットだけ見たい人と当日の動きまで入れたい人を分ける。
 * 選ぶ負担は「チケットだけ」か「当日の動きも」かの1択で、組み合わせにならない。
 *
 * 3本目を作るときは、この判断をもう一度やり直す。本数が増える方向に既定値を置かない
 * （docs/supporter-timeline-design.md の「2本目を足す」）。
 */
const FEEDS = {
  main: {
    output: path.join(repoRoot, 'public', 'timeline.ics'),
    // 名前だけで公式の配信と見分けが付くようにする。カレンダーの一覧には常時出る。
    name: 'SANGA SUPPORTER TIMELINE（非公式）',
    description: '京都サンガF.C. のチケット販売日程と試合日程（非公式）。出典は公式サイト。',
    // 特典チケットの引換は誰の予定か分からないため絞れない。記事から読んだ日時は2本目へ。
    select: (event) => event.ticket_kind !== 'benefit_exchange' && !event.derived_from,
    skipNote: (count) => `特典チケットの引換${count}件と、記事から読んだ日時は入れていません`,
  },
  events: {
    output: path.join(repoRoot, 'public', 'timeline-events.ics'),
    name: 'SANGA 試合当日の予定（非公式）',
    description: '京都サンガF.C. の試合当日の予定（非公式）。公式サイトの記事から機械が読み取ったもので、最終確認は公式サイトで。',
    select: (event) => !!event.derived_from,
    skipNote: (count) => `記事から読み取っていない${count}件は入れていません（こちらは当日の予定だけ）`,
  },
};

const DEFAULT_FEED = 'main';

/**
 * 取りに来る間隔の目安。**強制はできない**（決めるのはカレンダーアプリ側）。
 * 販売開始は日単位で動くため、半日あれば取りこぼさない。
 */
const REFRESH = 'PT12H';

/**
 * 墓標を残す期間。試合日から数える。
 *
 * 終わった試合の予定をいつまでも配る意味は無い。かといって即座に消すと、その間に
 * 同期しなかった端末には取り消しが届かない。1週間あれば行き渡る。
 */
const TOMBSTONE_DAYS = 7;

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

function usage() {
  console.error('使い方: node tools/build-ics-feed.js [output.ics] [options]');
  console.error('  --events <path>  イベント（既定: public/data/calendar-events.json）');
  console.error('  --matches <path> 試合データ（既定: public/data/matches.json）');
  console.error(`  --feed <名前>    ${Object.keys(FEEDS).join(' / ')}（既定: ${DEFAULT_FEED}）`);
  console.error('  --check          出力先と突き合わせ、差分があれば終了コード1');
  console.error('出力先を省略した場合: --feed で選んだフィードの既定の場所');
  Object.entries(FEEDS).forEach(([name, feed]) => {
    console.error(`  ${name}: ${path.relative(repoRoot, feed.output)}`);
  });
}

/** 日時が確定しているものだけ。候補日のままのものと日程未定は出さない。 */
function isDated(event) {
  return event.date_precision === 'datetime' || event.date_precision === 'date';
}

/**
 * **特典チケットの引換はフィードに出さない。**
 *
 * 引換は1試合につき3件（コース別）あり、全ホーム戦ぶんで50件を超える。画面からの
 * ダウンロードは「引き換え予定を決めた試合のぶんだけ」に絞れるが、**フィードは
 * 公開URL1本なので誰の予定かを知りようがなく、絞れない。** 全部入れると、使う予定の
 * ない予定でカレンダーが埋まる。SANGA CREW でない人には1件も関係がない。
 *
 * 引換を追いたい人は、画面から引き換え予定を決めてダウンロードする道が残っている。
 */


function matchIndexOf(matchesPath) {
  const raw = JSON.parse(fs.readFileSync(matchesPath, 'utf8'));
  const matches = Array.isArray(raw) ? raw : raw.matches;
  if (!Array.isArray(matches)) throw new Error('matches.json の形式が想定と違います');
  const index = new Map();
  matches.forEach((match) => { index.set(match.id, match); });
  return index;
}

function matchLabel(event, matches) {
  const ids = Array.isArray(event.match_ids) ? event.match_ids : [];
  if (!ids.length) return '';
  return ids.map((id) => {
    const match = matches.get(id);
    if (!match) return id;
    // 相手が決まっていない試合（勝ち上がり枠）を「未定戦」と呼ばない。
    if (!match.opponent || match.opponent === '未定') {
      return `${match.competition_label || ''} ${match.round || ''}`.trim() || id;
    }
    return `${match.round} ${match.opponent}戦`;
  }).join(' / ');
}

/**
 * カレンダーの題に付けるホーム／アウェイ。
 *
 * **画面と違い、カレンダーには印を添える場所がない。** 画面は試合名の後ろに
 * H / A のしるしを別に出せるが、ICSで月表示に出るのは SUMMARY だけ。
 * 会場名から察してもらうしかない状態だったので、題そのものに入れる。
 * 遠征が要るかどうかは、予定を見た人がまず知りたいこと。
 *
 * `home_away` が空の試合（勝ち上がり枠）には付けない。分からないものを言い切らない。
 */
function matchSideLabel(event, matches) {
  if (event.type !== 'match') return '';
  const ids = Array.isArray(event.match_ids) ? event.match_ids : [];
  if (ids.length !== 1) return '';
  const match = matches.get(ids[0]);
  if (!match) return '';
  if (match.home_away === 'H') return 'ホーム';
  if (match.home_away === 'A') return 'アウェイ';
  return '';
}

/**
 * 試合日。販売の予定は試合日と別の日に出るため、題だけではその試合がいつか分からない。
 * 画面（public/assets/timeline.js）と同じ書式にそろえる。
 */
function matchDateLabel(event, matches) {
  const ids = Array.isArray(event.match_ids) ? event.match_ids : [];
  if (ids.length !== 1) return '';
  const match = matches.get(ids[0]);
  if (!match) return '';
  if (!match.match_date) return '試合日未定';
  const parts = String(match.match_date).split('-');
  if (parts.length !== 3) return '';
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return '';
  return `試合日 ${date.getMonth() + 1}/${date.getDate()}（${WEEK[date.getDay()]}）`;
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** 予定を、組み立て（assets/ics.js）が受け取る形に直す。 */
function specOf(event, matches, disclaimer) {
  const start = parseDate(event.starts_at);
  if (!start) return null;

  const description = [];
  let label = matchLabel(event, matches);
  // 試合そのものの予定では、予定の日付が試合日なので重ねて書かない。
  if (event.type !== 'match') {
    const matchDate = matchDateLabel(event, matches);
    if (matchDate) label = label ? `${label}（${matchDate}）` : matchDate;
  }
  if (label) description.push(label);
  if (event.source_url) description.push(event.source_url);
  // 断り書きは最後。読み飛ばされても、題と試合日と出典は先に目に入る。
  if (disclaimer) description.push(disclaimer);

  const side = matchSideLabel(event, matches);

  return {
    uid: event.id,
    start,
    end: parseDate(event.ends_at),
    allDay: event.date_precision === 'date',
    summary: side ? `【${side}】${event.title}` : event.title,
    description: description.join('\n'),
    sequence: event.calendar_sequence,
    lastModified: parseDate(event.calendar_last_modified),
  };
}

/**
 * DTSTAMP に書く時刻。
 *
 * **実行時刻を使わない。** 使うと、中身が同じでも作り直すたびにファイルが変わり、
 * `--check` が通らず、意味のない差分がコミットに乗る。イベントの更新時刻のうち
 * いちばん新しいものを使えば、中身が変わったときだけ動く。
 *
 * **前回のフィードの DTSTAMP より戻さない（2026-12-14）。** JSONに残る予定だけで決めると、
 * いちばん新しかった予定が消えた回に時刻が巻き戻る（2026-11-30 の #422 で 11/25 → 11/9）。
 * 前回の値と比べて大きいほうを使う。書いた結果を読み戻すと同じ値になるので `--check` は通る。
 */
function stampOf(events, meta, previous) {
  let newest = null;
  events.forEach((event) => {
    const at = parseDate(event.calendar_last_modified);
    if (at && (!newest || at > newest)) newest = at;
  });
  if (previous) {
    previous.forEach((event) => {
      const at = fromUtcStamp(event.dtstamp);
      if (at && (!newest || at > newest)) newest = at;
    });
  }
  if (newest) return newest;
  const fallback = parseDate(meta && meta.updated_at);
  return fallback || new Date(0);
}

/* ---------- 墓標 ---------- */

/**
 * 前回のフィードを読み、UIDごとに中身を取り出す。
 *
 * 自分で書いた形なので、1行1項目・折り返しは空白1つ、という前提で読む。
 * ここが唯一の「前回どこまで配ったか」の記録で、別ファイルを持たない。
 */
function readPreviousFeed(feedPath) {
  const index = new Map();
  if (!fs.existsSync(feedPath)) return index;

  // 折り返しをほどく。続きの行は空白1つで始まる（RFC 5545 3.1）。
  const unfolded = fs.readFileSync(feedPath, 'utf8').replace(/\r\n[ \t]/g, '');

  unfolded.split('\r\n').forEach((line) => {
    if (line === 'BEGIN:VEVENT') index.set('__current__', {});
    else if (line === 'END:VEVENT') {
      const event = index.get('__current__');
      index.delete('__current__');
      if (event && event.uid) index.set(event.uid, event);
    } else {
      const event = index.get('__current__');
      if (!event) return;
      const at = line.indexOf(':');
      if (at < 0) return;
      const name = line.slice(0, at);
      const value = line.slice(at + 1);
      if (name === 'UID') event.uid = value;
      else if (name === 'SEQUENCE') event.sequence = Number(value);
      else if (name === 'STATUS') event.status = value;
      else if (name === 'SUMMARY') event.summary = icsUnescape(value);
      else if (name === 'DESCRIPTION') event.description = icsUnescape(value);
      else if (name === 'DTSTART') event.dtstart = value;
      else if (name === 'DTSTART;VALUE=DATE') { event.dtstart = value; event.allDay = true; }
      else if (name === 'DTEND') event.dtend = value;
      else if (name === 'LAST-MODIFIED') event.lastModified = value;
      else if (name === 'DTSTAMP') event.dtstamp = value;
    }
  });

  index.delete('__current__');
  return index;
}

/**
 * 逃がした文字を元に戻す。**読み戻すときに必ず要る。**
 * 逃がしたまま渡すと組み立てでもう一度逃がされ、`\n` が `\\n` になって
 * 説明欄に文字として出てしまう。
 */
function icsUnescape(text) {
  return String(text).replace(/\\([\\;,nN])/g, (whole, char) => (
    char === 'n' || char === 'N' ? '\n' : char
  ));
}

/** `20260911T100000Z` を Date に戻す。 */
function fromUtcStamp(value) {
  const found = String(value).match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (found) {
    const [, y, mo, d, h, mi, sec] = found.map(Number);
    return new Date(Date.UTC(y, mo - 1, d, h, mi, sec));
  }
  const dateOnly = String(value).match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnly) {
    const [, y, mo, d] = dateOnly.map(Number);
    return new Date(y, mo - 1, d);
  }
  return null;
}

/**
 * UIDから試合を引く。**UIDを分解しない。**
 * 試合IDにハイフンを含むもの（`acl-md1`）があり、区切りで切ると壊れるため、
 * 実在する試合IDと突き合わせる。
 *
 * 形は3つ。`match-{試合ID}`、`ticket-{試合ID}-…`、記事由来の `news-{記事番号}-{試合ID}-…`
 * （`tools/parse-news-times.js` が作る。古い `news-21381-sec09-1200` も同じ頭）。
 * 記事由来も引けないと、その墓標は試合日を過ぎても消えない（2026-11-24 まではそうだった）。
 */
function matchOfUid(uid, matches) {
  const id = uid.split('@')[0];
  // 記事由来は `news-{記事番号}-{試合ID}-…`。記事番号は数字だけなので、そこまでは形で外せる。
  // 残りの頭を、実在する試合IDと突き合わせる（ハイフンで切って何番目かを決めない）。
  const news = id.match(/^news-\d+-(.+)$/);
  // 長いIDから見る。短いIDが長いIDの頭に重なっても取り違えない。
  const ids = Array.from(matches.keys()).sort((a, b) => b.length - a.length);
  for (const matchId of ids) {
    if (id === `match-${matchId}` || id.startsWith(`ticket-${matchId}-`)) return matches.get(matchId);
    if (news && news[1].startsWith(`${matchId}-`)) return matches.get(matchId);
  }
  return null;
}

/**
 * 墓標を残す期限。試合日の TOMBSTONE_DAYS 日後の終わり。
 * 試合日が分からないうちは消さない（まだ先の試合なので、消す理由がない）。
 */
function tombstoneExpiry(uid, matches) {
  const match = matchOfUid(uid, matches);
  if (!match || !match.match_date) return null;
  const parts = String(match.match_date).split('-');
  if (parts.length !== 3) return null;
  const until = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + TOMBSTONE_DAYS, 23, 59, 59);
  return Number.isNaN(until.getTime()) ? null : until;
}

/**
 * 今回いなくなったUIDを墓標にする。
 *
 * **版は墓標になった一度だけ上げる。** 上げないと取り消しが更新として届かず、
 * 毎回上げると同じ取り消しが何度も更新として届く。すでに墓標なら前回の版を持ち越す。
 */
function tombstonesFor(previous, liveUids, matches, now) {
  const specs = [];
  const expired = [];

  previous.forEach((event, uid) => {
    if (liveUids.has(uid)) return;

    const until = tombstoneExpiry(uid, matches);
    if (until && now > until) { expired.push(uid); return; }

    const start = fromUtcStamp(event.dtstart);
    if (!start) return;

    const wasCancelled = event.status === 'CANCELLED';
    specs.push({
      uid: uid.split('@')[0],
      start,
      end: fromUtcStamp(event.dtend),
      allDay: Boolean(event.allDay),
      summary: event.summary || '',
      description: event.description || '',
      sequence: wasCancelled ? event.sequence : (Number(event.sequence) || 0) + 1,
      // すでに墓標なら、取り消した時刻をそのまま持ち越す。毎回動かすと
      // 同じ取り消しが更新として何度も届く。新しく墓標にするときも、
      // 元の更新時刻より戻さない（2026-12-14。#422 で 11/25 → 11/9 に戻った）。
      lastModified: wasCancelled ? fromUtcStamp(event.lastModified) : laterOf(now, fromUtcStamp(event.lastModified)),
      status: 'CANCELLED',
    });
  });

  return { specs, expired };
}

/** 2つの時刻の新しいほう。片方が無ければもう片方。 */
function laterOf(a, b) {
  if (!a) return b;
  if (!b) return a;
  return b > a ? b : a;
}

/**
 * 試合を引けない墓標。期限が決まらないので、放っておくといつまでも配られる
 * （2026-10-06 に matches.json から行ごと消した `match-sec46`〜`match-sec49` は、
 * 2026-12-10 まで残っていた）。試合日がまだ無い試合の墓標は、引けているので含めない。
 *
 * 試合を取りやめるときは、行を消さずに `is_visible: false` にする
 * （docs/operation-flow.md「勝ち上がり枠が無くなったとき（敗退）」）。
 */
function orphanTombstones(specs, matches) {
  return specs.filter((spec) => !matchOfUid(spec.uid, matches));
}

/**
 * 今回も載る予定の版を、前回のフィードより下げない。
 *
 * 版は `tools/generate-calendar-events.js` が**前回のJSON**と見比べて決める。JSONには
 * 墓標が無いので、一度消えて墓標になったUIDが戻ると、JSON側では「新しいUID」として
 * 版0から始まる。そのまま書くと、前回 `SEQUENCE:1` の取り消しを `SEQUENCE:0` で上書きし、
 * カレンダーアプリは古い版として無視する（2026-11-23、記事22070で発覚）。
 *
 * - 前回が墓標なら、前回の版 +1。取り消しの取り消しも中身の変化なので上げる
 * - 前回が生きた予定で、JSONの版が前回より小さいなら、中身が同じなら前回の版、
 *   変わっていれば前回の版 +1
 * - JSONの版が前回以上なら、これまでどおりJSONの版を使う（ふだんはすべてこれ）
 *
 * 一度書いた結果を読み戻すと「前回が生きた予定・中身が同じ」になり、版は動かない。
 * 何度作り直しても同じファイルになるので `--check` が通る。
 */
function keepSequenceUp(spec, previousEvent, stamps) {
  if (!previousEvent) return spec;
  const previousSequence = Number.isFinite(previousEvent.sequence) ? Math.floor(previousEvent.sequence) : 0;
  const sequence = typeof spec.sequence === 'number' ? spec.sequence : 0;
  const wasCancelled = previousEvent.status === 'CANCELLED';
  if (!wasCancelled && sequence >= previousSequence) return spec;

  const start = spec.allDay ? stamps.toDateStamp(spec.start) : stamps.toUtcStamp(spec.start);
  const end = !spec.allDay && spec.end ? stamps.toUtcStamp(spec.end) : undefined;
  const same = !wasCancelled
    && previousEvent.dtstart === start
    && previousEvent.dtend === end
    && Boolean(previousEvent.allDay) === Boolean(spec.allDay)
    && previousEvent.summary === spec.summary
    && previousEvent.description === spec.description;

  const previousModified = fromUtcStamp(previousEvent.lastModified);
  let lastModified = spec.lastModified;
  if (previousModified && (!lastModified || previousModified > lastModified)) lastModified = previousModified;

  return Object.assign({}, spec, {
    sequence: Math.max(sequence, same ? previousSequence : previousSequence + 1),
    lastModified,
  });
}

async function main(argv) {
  const options = { eventsPath: DEFAULT_EVENTS, matchesPath: DEFAULT_MATCHES, feed: DEFAULT_FEED, check: false };
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { usage(); return 0; }
    if (arg === '--check') { options.check = true; continue; }
    if (arg === '--events') { options.eventsPath = path.resolve(argv[i += 1]); continue; }
    if (arg === '--matches') { options.matchesPath = path.resolve(argv[i += 1]); continue; }
    if (arg === '--feed') { options.feed = argv[i += 1]; continue; }
    if (arg.startsWith('--')) { console.error(`知らない引数です: ${arg}`); usage(); return 1; }
    positional.push(arg);
  }

  if (positional.length > 1) { usage(); return 1; }
  const feed = FEEDS[options.feed];
  if (!feed) {
    console.error(`知らないフィードです: ${options.feed}（${Object.keys(FEEDS).join(' / ')}）`);
    return 1;
  }
  const outputPath = positional[0] ? path.resolve(positional[0]) : feed.output;

  let data;
  let matches;
  try {
    data = JSON.parse(fs.readFileSync(options.eventsPath, 'utf8'));
    matches = matchIndexOf(options.matchesPath);
  } catch (error) {
    console.error(`読めません: ${error.message}`);
    return 1;
  }

  // 組み立てはブラウザと共通。ESモジュールなので import() で読む。
  const icsPath = path.join(repoRoot, 'public', 'assets', 'ics.js');
  const { buildCalendar, UID_DOMAIN, DISCLAIMER, toUtcStamp, toDateStamp } = await import(pathToFileURL(icsPath).href);

  const all = data.events || [];
  const target = all.filter(isDated).filter(feed.select);
  // 前回配ったUIDのうち、今回いなくなったものを墓標にする。
  // 今回も載るものは、版を前回より下げない。
  const previous = readPreviousFeed(outputPath);
  const stamp = stampOf(target, data.meta, previous);
  const live = target.map((event) => specOf(event, matches, DISCLAIMER)).filter(Boolean)
    .map((spec) => keepSequenceUp(spec, previous.get(`${spec.uid}@${UID_DOMAIN}`), { toUtcStamp, toDateStamp }));
  const liveUids = new Set(live.map((spec) => `${spec.uid}@${UID_DOMAIN}`));
  const graves = tombstonesFor(previous, liveUids, matches, stamp);
  const orphans = orphanTombstones(graves.specs, matches);
  const orphanNote = (spec) => `    ${spec.uid} ${spec.summary}`;
  const orphanHint = '  matches.json の行を消さず is_visible: false にしてください（docs/operation-flow.md「勝ち上がり枠が無くなったとき（敗退）」）。';

  const specs = live.concat(graves.specs);

  const text = buildCalendar(specs, {
    now: stamp,
    calendarName: feed.name,
    prodId: PROD_ID,
    calendarDescription: feed.description,
    refreshInterval: REFRESH,
  });

  if (options.check) {
    if (orphans.length) {
      console.error(`試合を引けない墓標があります（${orphans.length}件）。期限が決まらず、いつまでも配られます:`);
      orphans.forEach((spec) => { console.error(orphanNote(spec)); });
      console.error(orphanHint);
      return 1;
    }
    if (!fs.existsSync(outputPath)) {
      console.error(`差分検出: ${path.relative(repoRoot, outputPath)} がありません。生成コマンドを実行してください。`);
      return 1;
    }
    if (fs.readFileSync(outputPath, 'utf8') !== text) {
      console.error(`差分検出: ${path.relative(repoRoot, outputPath)} が生成結果と一致しません。生成コマンドを実行して結果をコミットしてください。`);
      return 1;
    }
    console.log(`生成物OK: ${path.relative(repoRoot, outputPath)} は calendar-events.json から生成した結果と一致しています（${specs.length}件）`);
    return 0;
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, text);

  const skipped = all.filter(isDated).length - target.length;
  console.log(`生成しました: ${path.relative(repoRoot, outputPath)}（${specs.length}件）`);
  if (graves.specs.length) {
    console.log(`  うち墓標（取り消し）${graves.specs.length}件:`);
    graves.specs.forEach((spec) => { console.log(`    ${spec.uid} ${spec.summary}`); });
  }
  if (graves.expired.length) {
    console.log(`  試合日から${TOMBSTONE_DAYS}日が過ぎたため落とした墓標: ${graves.expired.length}件`);
  }
  if (orphans.length) {
    console.warn(`  注意: 試合を引けない墓標が${orphans.length}件あります。期限が決まらず、いつまでも配られます（--check は失敗します）:`);
    orphans.forEach((spec) => { console.warn(orphanNote(spec)); });
    console.warn(orphanHint);
  }
  if (skipped > 0) console.log(`  ${feed.skipNote(skipped)}`);
  console.log(`  日時が確定していない${all.length - all.filter(isDated).length}件も入れていません`);
  console.log('  このURLは変えないでください。購読者は最初に登録したURLを持ち続けます。');
  return 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}

module.exports = { matchOfUid, tombstoneExpiry, tombstonesFor, orphanTombstones };
