#!/usr/bin/env node

/**
 * 記事の本文から日時を読み、CSVにする。
 *
 * 設計は docs/supporter-timeline-design.md の「イベント・配布・物販の取り込み」を正とする。
 *
 * ## 分類してから読む
 *
 * 全記事に1つの規則を当てると、時刻を含む行の3分の2が雑音だった（2026-09-11 実測）。
 * **先に記事を分類すると、種類ごとに読み方が決まる。** 手元の9本では8本から読めた。
 *
 * | 規則 | いつ効くか | 何を出すか |
 * | --- | --- | --- |
 * | タイムスケジュール | 「タイムスケジュール」の見出しがある | 入場開始・場外ブース開始など |
 * | 当日券 | 種類が「当日券」 | 当日券の発売 |
 * | 物販ブース | 種類が「グッズの発売」 | ブースの営業開始 |
 * | 応募の締切 | 種類が「応募・抽選」「交通・駐車」 | 応募・申込の締切 |
 * | 催しの開始 | 種類が「場内の催し」 | 場内の催しの開始（`配布時間` などのラベルの付いた時刻） |
 * | 来場特典 | 種類が「来場特典」 | 受け取りの開始（`news-gifts.js`。試合日まで前回の行を残す） |
 *
 * タイムスケジュールだけは種類で絞らない。**見出しという構造が手掛かり**なので、
 * 記事の分類より確かだから。実際、その記事は題からは「交通・駐車」に分類された。
 *
 * ## 出さないほうを厚く決める
 *
 * - キックオフと試合終了は matches.json に持っている。二重に出さない
 * - 事務局や店舗の営業時間、駅の発着は落とす。語彙が閉じていて増えない
 * - 意味の分からない行は捨てる。時刻だけあっても役に立たない
 * - ファンクラブの入会期間（「ご入会」「入会(決済完了)」）は応募の締切にしない
 * - ACLアウェイの記事は現地の時刻で書く。キックオフの「日本時間」の併記から時差を求めて JST に直し、
 *   併記が無ければ行を出さずに警告する（`readTimeOffset()`、2026-12-11）
 *
 * **本文とタイトルは保存も転載もしない。** 出すのは日時と、こちらの語彙のラベルだけ。
 */

const fs = require('fs');
const path = require('path');
const {
  EXTRACTABLE_KINDS, DEADLINE_KINDS, HAPPENING_KINDS, HAPPENING_LABELS, HAPPENING_LABEL_INLINE,
  ACL_AWAY_TICKET_KINDS, GATE_LABELS, GIFT_KIND, KIND_SLUGS,
  labelOfTimetableItem, placeOfTicket,
  DATED_HAPPENING_LABELS,
  DATED_HAPPENING_LABEL_INLINE,
} = require('./news-kinds.js');
const { GIFT_WORD, readGifts } = require('./news-gifts.js');

const repoRoot = path.resolve(__dirname, '..');
const DEFAULT_NEWS = path.join(repoRoot, 'docs', 'sheets', 'news.current.csv');
const DEFAULT_ARTICLES = path.join(repoRoot, 'tmp', 'news-articles');
const DEFAULT_MATCHES = path.join(repoRoot, 'public', 'data', 'matches.json');
const DEFAULT_OUTPUT = path.join(repoRoot, 'docs', 'sheets', 'news-times.current.csv');
const DEFAULT_AWAY_SALES_MANUAL = path.join(repoRoot, 'docs', 'sheets', 'away-sales.manual.csv');

const HEADER = 'event_id,article_id,match_id,kind,label,starts_at,source_url,retrieved_at_jst';

/**
 * 落とす行。**語彙が閉じていて、これ以上増えない。**
 * 事務局・店舗・電話窓口の営業時間と、列車の発着。どれも予定ではない。
 */
const DENY = /平日|月[〜～~]金|火[〜～~]金|営業|TEL|お電話番号|年末年始|祝日除|駅発|駅着|特急|号車/;

const TIME = /(\d{1,2})[:：](\d{2})/;

/**
 * 入会期間。応募・申込の締切ではない。
 * 記事22119は「2026年9月30日(水)23:59までにご入会(決済完了)」を締切として出していた。
 */
const MEMBERSHIP_JOIN = /ご入会|入会\s*[（(]\s*決済完了/;

/**
 * 年の無い月日を翌年にしてよい、公開日からの最大日数。
 *
 * 年をまたぐ締切（12月の記事の「1月5日」）だけを翌年にするため。
 * 11月16日の記事の「9月30日」を翌年の9月30日にすると300日以上先になるので、ここには入らない。
 */
const YEAR_ROLL_WINDOW_DAYS = 45;

function usage() {
  console.error('使い方: node tools/parse-news-times.js [出力CSV] [options]');
  console.error('  --check                  書き換えず、既存CSVと一致するかだけ確かめる');
  console.error('  --keep-unchanged         違いが取得日時だけなら書き換えない');
  console.error('  --news <csv>             一覧のCSV（既定: docs/sheets/news.current.csv）');
  console.error('  --articles <dir>         記事本文（既定: tmp/news-articles）');
  console.error('  --matches <path>         試合データ（既定: public/data/matches.json）');
  console.error('  --away-sales-manual <csv> 手入力のアウェイ席。重なる試合は記事から出さない');
  console.error('  --previous <csv>         前回の日時。来場特典を試合日まで残すために読む（既定: 出力CSV。--check では読まない）');
  console.error('  --retrieved-at <ISO8601> 取得日時（既定: 実行時刻）');
  console.error(`出力を省略した場合: ${DEFAULT_OUTPUT}`);
}

function pad(n) { return String(n).padStart(2, '0'); }

function jstStamp(date) {
  const jst = new Date(date.getTime() + 9 * 3600000);
  return `${jst.getUTCFullYear()}-${pad(jst.getUTCMonth() + 1)}-${pad(jst.getUTCDate())}`
    + `T${pad(jst.getUTCHours())}:${pad(jst.getUTCMinutes())}:${pad(jst.getUTCSeconds())}+09:00`;
}

function readRows(csvPath) {
  if (!fs.existsSync(csvPath)) return [];
  const text = fs.readFileSync(csvPath, 'utf8').replace(/^﻿/, '');
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  if (lines.length < 2) return [];
  const header = lines[0].split(',').map((name) => name.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(',');
    const row = {};
    header.forEach((name, index) => { row[name] = (cells[index] || '').trim(); });
    return row;
  });
}

function readMatches(matchesPath) {
  const raw = JSON.parse(fs.readFileSync(matchesPath, 'utf8'));
  const matches = Array.isArray(raw) ? raw : raw.matches;
  if (!Array.isArray(matches)) throw new Error('matches.json の形式が想定と違います');
  const byId = new Map();
  matches.forEach((match) => { byId.set(match.id, match); });
  return byId;
}

/** HTMLから本文の行を取り出す。関連ニュース以降は別の記事の題なので捨てる。 */
function bodyLines(html) {
  let text = html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<head[\s\S]*?<\/head>/g, ' ')
    .replace(/<header[\s\S]*?<\/header>/g, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/g, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/g, ' ');
  const start = text.indexOf('<main');
  if (start >= 0) {
    const end = text.indexOf('</main>', start);
    text = text.slice(start, end < 0 ? undefined : end);
  }
  text = text
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|dt|dd|table)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const lines = text.split('\n').map((line) => line.replace(/[ \t　]+/g, ' ').trim()).filter(Boolean);
  const cut = lines.findIndex((line) => line === '関連ニュース');
  return cut > 0 ? lines.slice(0, cut) : lines;
}

/** `HH:MM` を試合日と組んで絶対時刻にする。25:00 のような表記は翌日に送る。 */
function atMatchDate(matchDate, hour, minute) {
  let day = matchDate;
  let h = hour;
  if (h >= 24) {
    h -= 24;
    const next = new Date(`${matchDate}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    day = next.toISOString().slice(0, 10);
  }
  if (h > 23 || minute > 59) return '';
  return `${day}T${pad(h)}:${pad(minute)}:00+09:00`;
}

/**
 * 当日のタイムスケジュールを読む。
 *
 * 「タイムスケジュール」の見出しの下に `HH:MM～ 説明` が並ぶ。説明を語彙に直せない行は
 * 捨てる。見出しから離れて時刻の無い行が2つ続いたら、表が終わったと見なす。
 */
function readTimetable(lines, match) {
  const found = [];
  let inside = false;
  let quiet = 0;
  lines.forEach((line) => {
    // 表の見出しは何度でも入口になる。**題にも「タイムスケジュール」が入る**ため、
    // 題で入ってしまってから本当の見出しに着く前に抜けることがある。
    const isHeading = /タイムスケジュール|当日のスケジュール/.test(line) && line.length < 40;
    if (isHeading) { inside = true; quiet = 0; return; }
    if (!inside) return;
    const m = line.match(/^(\d{1,2})[:：](\d{2})\s*[〜～]?\s*(.*)$/);
    if (!m) {
      quiet += 1;
      if (quiet >= 2) inside = false;
      return;
    }
    quiet = 0;
    if (DENY.test(line)) return;
    const label = labelOfTimetableItem(m[3]);
    if (!label) return; // キックオフ・試合終了・意味の分からない行
    const startsAt = atMatchDate(match.match_date, Number(m[1]), Number(m[2]));
    if (startsAt) found.push({ kind: '当日の流れ', label, starts_at: startsAt });
  });
  return found;
}

/**
 * 当日券。「試合当日 HH:MM〜」の形だけを採る。
 *
 * **どこで買えるかを必ず添える。** 1つの記事にオンラインと窓口が並び、実測では
 * 11時間ずれていた。場所が分からないと、開いていない窓口へ行くことになる。
 *
 * 記事は「売り場 → 販売時間 → 時刻」の順に並ぶので、**直前に出た売り場を使い、
 * 使ったら忘れる。** 手前へ何行か遡る作りだと、間に関係のない行があっても
 * 前の売り場を拾ってしまう。売り場が分からない時刻は採らない。
 */
function readSameDayTicket(lines, match) {
  const found = [];
  let place = null;
  lines.forEach((line) => {
    const seen = placeOfTicket(line);
    if (seen) { place = seen; return; }
    if (DENY.test(line)) return;
    const m = line.match(/試合当日\s*(\d{1,2})[:：]?(\d{2})?\s*(?:時)?\s*(頃)?\s*[〜～]/);
    if (!m) return;
    if (!place) return;
    const startsAt = atMatchDate(match.match_date, Number(m[1]), Number(m[2] || 0));
    if (!startsAt) { place = null; return; }
    const rough = m[3] ? '・時刻は目安' : '';
    found.push({ kind: '当日券', label: `当日券の発売（${place}${rough}）`, starts_at: startsAt });
    place = null;
  });
  return found;
}

/** 物販ブース。「（HH:MM〜HH:MM）」の開きの時刻だけを採る。 */
function readBooth(lines, match) {
  const found = [];
  lines.forEach((line) => {
    if (DENY.test(line)) return;
    const m = line.match(/[（(]\s*(\d{1,2})[:：](\d{2})\s*[〜～]\s*\d{1,2}[:：]\d{2}\s*[）)]/);
    if (!m) return;
    const startsAt = atMatchDate(match.match_date, Number(m[1]), Number(m[2]));
    if (startsAt) found.push({ kind: '物販ブース', label: 'グッズ販売開始', starts_at: startsAt });
  });
  return found;
}

/** 公開日の日付と、年・月・日との差。暦の日数。 */
function daysFromPublished(publishedOn, year, month, day) {
  const [py, pm, pd] = publishedOn.split('-').map(Number);
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(py, pm - 1, pd)) / 86400000);
}

function isRealDate(year, month, day) {
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() + 1 === month
    && date.getUTCDate() === day;
}

/**
 * 年が書いていない月日の年。
 *
 * 公開年を仮に置き、その日が公開日以降ならその年。
 * 公開日より前なら、翌年の同じ月日が公開日から YEAR_ROLL_WINDOW_DAYS 以内のときだけ翌年。
 * それより先へは送らない。過ぎてから日が空いた月日を、翌年の予定にしない。
 */
function yearOfNewsDate(month, day, publishedOn) {
  const publishedYear = Number(publishedOn.slice(0, 4));
  if (daysFromPublished(publishedOn, publishedYear, month, day) >= 0) return publishedYear;
  const nextYear = publishedYear + 1;
  if (daysFromPublished(publishedOn, nextYear, month, day) <= YEAR_ROLL_WINDOW_DAYS) return nextYear;
  return publishedYear;
}

/** 「2026年9月30日(水)23:59」「11/19(木)12:00」「2026/9/30 23:59」を、行の中から全部拾う。 */
function datedTimes(line) {
  const re = /(?:(\d{4})(?:年|[\/／]))?(\d{1,2})[\/／月](\d{1,2})日?\s*(?:[（(][日月火水木金土][）)])?\s*(\d{1,2})[:：](\d{2})/g;
  const hits = [];
  let match;
  while ((match = re.exec(line))) {
    hits.push({
      explicitYear: match[1] ? Number(match[1]) : 0,
      month: Number(match[2]),
      day: Number(match[3]),
      hour: Number(match[4]),
      minute: Number(match[5]),
    });
  }
  return hits;
}

/**
 * 締切側（行の最後の日付）の年。
 *
 * その日付に年があれば、それをそのまま使う。公開日との前後では動かさない。
 * 締切側に年が無く、同じ行の手前の日付に年があるときは、その範囲の年を使う。
 * 終わりの月日が始まり以上なら同じ年（「2026年5月28日～9月30日」）。
 * 終わりのほうが前なら、範囲が年をまたいでいる（「2026年12月28日～1月5日」は2027年）。
 * 行のどこにも年が無いときだけ yearOfNewsDate で補う。
 */
function yearForDeadline(hits, publishedOn) {
  const last = hits[hits.length - 1];
  if (last.explicitYear) return last.explicitYear;
  for (let index = hits.length - 2; index >= 0; index -= 1) {
    const start = hits[index];
    if (!start.explicitYear) continue;
    const startKey = start.month * 100 + start.day;
    const endKey = last.month * 100 + last.day;
    return endKey >= startKey ? start.explicitYear : start.explicitYear + 1;
  }
  return yearOfNewsDate(last.month, last.day, publishedOn);
}

/**
 * 応募の締切。
 *
 * 締切側は行の後ろに来る（「本日～11/19(木)12:00」「9月17日(木)15:00まで」）。
 * 入会期間の行は出さない。読めなければ出さない。
 */
function readEntryDeadline(lines, publishedOn) {
  const found = [];
  lines.forEach((line) => {
    if (MEMBERSHIP_JOIN.test(line)) return;
    if (DENY.test(line)) return;
    if (!/(まで|締切|締め切り)/.test(line) && !/[〜～]/.test(line)) return;
    if (!TIME.test(line)) return;
    const hits = datedTimes(line);
    if (!hits.length) return;
    const last = hits[hits.length - 1];
    if (last.hour > 23 || last.minute > 59) return;
    const year = yearForDeadline(hits, publishedOn);
    if (!isRealDate(year, last.month, last.day)) return;
    found.push({
      kind: '応募の締切',
      label: '応募の締切',
      starts_at: `${year}-${pad(last.month)}-${pad(last.day)}T${pad(last.hour)}:${pad(last.minute)}:00+09:00`,
    });
  });
  return found;
}

/**
 * 場内の催しの開始時刻。
 *
 * **ラベルの付いた時刻だけを読む。** ラベルは `HAPPENING_LABELS`（`tools/news-kinds.js`）の
 * 完全一致で、置かれ方は2つある。
 *
 * - 直前の行に単独で置かれる（`開催時間` → `14:00～ / 15:00～ …`、`配布時間` → `10:00～(キックオフ3時間前)`）。
 *   `<dt>`/`<dd>` や見出し＋本文は、本文にすると2行に分かれる
 * - 同じ行に時刻が続く（`配布時間10:00～`）。表の `<th>`/`<td>` は `bodyLines()` が
 *   `</td>` で改行しないので1行になる。**改行の規則は他の読み方の前提なので変えず、ここで読む**
 *
 * ラベルが無ければ何も出さない。時刻だけ拾うと、店舗の営業時間や受け取りの案内まで
 * 催しの開始として並ぶ。
 *
 * 1行に枠が並ぶことがある（実測で5枠）。**採るのは最初の1つだけ**にして、
 * 枠の数だけ添える。全部の枠を予定にすると、1つの催しで画面が埋まる。
 * 同じ開始時刻の配布・ブース・抽選は、呼び出し側（`build()`）が1件に畳む。
 */
function happeningFrom(value, match) {
  if (!value || DENY.test(value)) return null;
  const times = value.match(/\d{1,2}[:：]\d{2}/g);
  if (!times) return null;
  const first = times[0].match(/(\d{1,2})[:：](\d{2})/);
  const startsAt = atMatchDate(match.match_date, Number(first[1]), Number(first[2]));
  if (!startsAt) return null;
  // 「14:00～ / 15:00～ …」のように開始が並ぶときだけ枠数を添える。
  // 「16:00～19:00」は開始と終了なので枠ではない。**間に区切りが無い**ことで見分ける。
  const isRange = /\d{1,2}[:：]\d{2}\s*[〜～]\s*\d{1,2}[:：]\d{2}/.test(value);
  const slots = isRange ? 1 : times.length;
  return {
    kind: '場内の催し',
    label: slots > 1 ? `催しの開始（全${slots}枠）` : '催しの開始',
    starts_at: startsAt,
  };
}

/**
 * `日時` のように日付と時刻を一緒に書くラベルの値を読む（ラベルは `DATED_HAPPENING_LABELS`）。
 *
 * **行に書かれた月日が1つ以上あり、そのすべてが試合日と同じで、最初の月日の直後に時刻が
 * 続くとき**だけ、`happeningFrom()` と同じ規則で読む。`12月19日(土) 10:00 ～ 16:00 (予定)` は読む。
 * `12月1日(月)10:00～12月10日(水)23:59`（申込期間）や、月日の無い `10:00～` は読まない。
 * 年が書かれていれば、それも試合の年と同じであることを求める。
 */
const DATE_MENTION = /(?:(\d{4})(?:年|[\/／]))?(\d{1,2})[\/／月](\d{1,2})日?/g;

function datedHappeningFrom(value, match) {
  if (!value) return null;
  const [year, month, day] = String(match.match_date).split('-').map(Number);
  const dates = [...value.matchAll(DATE_MENTION)];
  if (!dates.length) return null;
  const allOnMatchDay = dates.every((d) => (
    Number(d[2]) === month && Number(d[3]) === day && (!d[1] || Number(d[1]) === year)
  ));
  if (!allOnMatchDay) return null;
  const first = datedTimes(value)[0];
  if (!first || first.month !== month || first.day !== day) return null;
  return happeningFrom(value, match);
}

function readHappening(lines, match) {
  const found = [];
  lines.forEach((line, index) => {
    let item = null;
    if (HAPPENING_LABELS.test(line)) {
      item = happeningFrom(lines[index + 1], match);
    } else if (DATED_HAPPENING_LABELS.test(line)) {
      item = datedHappeningFrom(lines[index + 1], match);
    } else {
      // 同じ行の形。ラベルより右を、次の行のときと同じ規則（DENY・枠と範囲）で読む。
      const head = line.match(HAPPENING_LABEL_INLINE);
      const datedHead = head ? null : line.match(DATED_HAPPENING_LABEL_INLINE);
      if (head) item = happeningFrom(line.slice(head[0].length), match);
      else if (datedHead) item = datedHappeningFrom(line.slice(datedHead[0].length), match);
    }
    if (item) found.push(item);
  });
  return found;
}

/** ACLアウェイかどうか。ここだけ記事が唯一の情報源になる。 */
function isAclAway(match) {
  return match.competition === 'ACL' && match.home_away === 'A';
}

/**
 * ACLアウェイの記事に書かれた時刻は、現地の時刻。
 *
 * 記事22105（12/1 ブリーラム戦、タイ UTC+7）は「開門時間 17:15」と書き、それは JST の 19:15 だった。
 * そのまま `+09:00` を付けると2時間早く出る（2026-11-30 発覚、そのときは手入力で直した）。
 *
 * **時差は記事自身から求める。** ACLアウェイの記事は日時を
 * `2026年12月1日(火)19:15キックオフ(日本時間 21:15)` の形で書く。キックオフの行の
 * 現地の時刻と日本時間の差が、その記事の時刻を JST に直す量になる。
 *
 * 日本時間の併記が無い記事は**ずらさず、行も出さない**（呼び出し側が警告する）。
 * 現地か日本時間か分からない時刻を出すより、出さないほうを選ぶ。
 *
 * 返すのは `{ offsetMinutes, local, jst }` か `{ problem }`。`offsetMinutes` は JST − 現地（分）。
 */
const KICKOFF_WORD = /キックオフ|KICK\s*OFF|試合開始/i;
const KICKOFF_WITH_JST = /(\d{1,2})[:：](\d{2})[^\d（(]{0,12}[（(]\s*日本時間\s*[:：]?\s*(\d{1,2})[:：](\d{2})\s*[）)]/;

function readTimeOffset(lines) {
  const found = [];
  lines.forEach((line) => {
    if (!KICKOFF_WORD.test(line)) return;
    const m = line.match(KICKOFF_WITH_JST);
    if (!m) return;
    const local = Number(m[1]) * 60 + Number(m[2]);
    const jst = Number(m[3]) * 60 + Number(m[4]);
    if (Number(m[1]) > 23 || Number(m[2]) > 59 || Number(m[3]) > 23 || Number(m[4]) > 59) return;
    found.push({ local, jst });
  });
  if (!found.length) return { problem: 'キックオフの「日本時間」の併記が無い' };

  const offsets = new Set();
  const results = found.map(({ local, jst }) => {
    // 差は -12時間〜+12時間に収める。現地 22:30 → 日本時間 0:30 は +2時間。
    let offset = ((jst - local) % 1440 + 1440) % 1440;
    if (offset > 720) offset -= 1440;
    offsets.add(offset);
    return { offsetMinutes: offset, local, jst };
  });
  if (offsets.size > 1) return { problem: 'キックオフの「日本時間」の併記が行によって食い違う' };

  const result = results[0];
  // 時差は15分刻み。それ以外は書き間違いか読み違いと見なす。
  if (result.offsetMinutes % 15 !== 0) return { problem: `時差が15分刻みでない（${result.offsetMinutes}分）` };
  // 現地と日本で試合の日付が変わる（現地 22:30 → 日本時間 翌0:30）と、記事の時刻をどの日に置くかが
  // matches.json の match_date（日本時間の日付）からは決まらない。ずらさず出さない。
  const jstOfKickoff = result.local + result.offsetMinutes;
  if (jstOfKickoff < 0 || jstOfKickoff >= 1440) return { problem: '現地と日本時間でキックオフの日付が変わる' };
  return result;
}

/** `YYYY-MM-DDTHH:MM:00+09:00` に現地の時刻として書かれたものを、JST に直す。 */
function shiftToJst(startsAt, offsetMinutes) {
  const m = startsAt.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):00\+09:00$/);
  if (!m) return '';
  const wall = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  const at = new Date(wall + offsetMinutes * 60000);
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`
    + `T${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}:00+09:00`;
}

/** 日本時間で書かれる種類。日本のクラブや旅行会社への申込の締切で、現地の時刻ではない。 */
const JST_ALREADY_KINDS = new Set(['応募の締切']);

/** `HH:MM` を分にする。 */
function minutesOf(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 分を `HH:MM` にする。 */
function hhmmOf(minutes) {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/**
 * ACLアウェイの記事から読んだ行を JST に直す。
 *
 * 現地の時刻で書かれた行（入場開始・当日券・前売など）だけをずらす。応募の締切はずらさない。
 * 日本時間の併記が無い・読めないときは、ずらすべき行を出さずに `warnings` に理由を足す。
 * 記事の日本時間と matches.json の `kickoff_time` が違うときは、記事の時差でずらしたうえで警告だけ出す
 * （時差は記事の中で閉じているので正しく、matches.json のほうが古い可能性がある）。
 */
function toJstForAclAway(items, lines, match, articleId, warnings) {
  const local = items.filter((item) => !JST_ALREADY_KINDS.has(item.kind));
  if (!local.length) return items;
  const offset = readTimeOffset(lines);
  const where = `記事${articleId}（${match.id}）`;
  if (offset.problem) {
    warnings.push(`${where}: ACLアウェイの記事で${offset.problem}ため、現地の時刻らしい${local.length}件を出しません`);
    return items.filter((item) => JST_ALREADY_KINDS.has(item.kind));
  }
  const expected = minutesOf(match.kickoff_time);
  if (expected !== null && expected !== offset.jst) {
    warnings.push(`${where}: 記事のキックオフ（日本時間 ${hhmmOf(offset.jst)}）が matches.json の ${match.kickoff_time} と違います。記事の時差でずらしました`);
  }
  return items.map((item) => {
    if (JST_ALREADY_KINDS.has(item.kind)) return item;
    const startsAt = shiftToJst(item.starts_at, offset.offsetMinutes);
    return startsAt ? { ...item, starts_at: startsAt } : null;
  }).filter(Boolean);
}

/**
 * ACLアウェイのチケット。
 *
 * **当日発売は試合当日**、**前売は行に書かれた日付**です。前売の日付は
 * `試合5日前（9/10）13:00～` のように括弧で添えられます。相対表記は採らず、
 * 括弧の中の月日を使います。年は応募の締切と同じ規則です。
 * 本文に年があればそれを使い、無いときだけ公開日から補います。
 */
function readAclAwayTicket(lines, match, publishedOn) {
  const found = [];
  lines.forEach((line) => {
    if (DENY.test(line)) return;

    // **キーワードから右だけを見る。** 「キックオフ2時間前」「試合5日前」のように
    // 相対表記の数字が途中に入るため、キーワードと時刻のあいだを「数字以外」で
    // つなぐ書き方だと当たらない。相対表記には `:` が無いので、右側で最初に見つかる
    // `HH:MM` が求める時刻になる。
    const sameDayAt = line.search(/当日(?:発売|券)/);
    if (sameDayAt >= 0) {
      const m = line.slice(sameDayAt).match(TIME);
      const startsAt = m && atMatchDate(match.match_date, Number(m[1]), Number(m[2]));
      if (startsAt) found.push({ kind: '当日券', label: 'アウェイ席 当日券の発売', starts_at: startsAt });
    }

    const advanceAt = line.search(/前売/);
    if (advanceAt >= 0) {
      const m = line.slice(advanceAt).match(/(?:(\d{4})(?:年|[\/／]))?(\d{1,2})[\/／月](\d{1,2})日?[^\d]{0,8}(\d{1,2})[:：](\d{2})/);
      if (m) {
        const month = Number(m[2]);
        const day = Number(m[3]);
        const hour = Number(m[4]);
        const minute = Number(m[5]);
        const year = m[1]
          ? Number(m[1])
          : yearOfNewsDate(month, day, publishedOn);
        if (hour <= 23 && minute <= 59 && isRealDate(year, month, day)) {
          found.push({
            kind: 'アウェイ席の前売',
            label: 'アウェイ席 前売の発売',
            starts_at: `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+09:00`,
          });
        }
      }
    }
  });
  return found;
}

/**
 * 開門時刻。ラベルが直前の行に単独で置かれる形だけを読む。
 *
 * ホーム戦の記事はタイムスケジュールの表に入場開始を書くが、ACLアウェイの記事は
 * `開門時間` というラベルで単独に書く。表が無くても読めるようにしておく。
 */
function readGateOpen(lines, match) {
  const found = [];
  lines.forEach((line, index) => {
    if (!GATE_LABELS.test(line)) return;
    const value = lines[index + 1];
    if (!value || DENY.test(value)) return;
    const m = value.match(/(\d{1,2})[:：](\d{2})/);
    if (!m) return;
    const startsAt = atMatchDate(match.match_date, Number(m[1]), Number(m[2]));
    if (startsAt) found.push({ kind: '当日の流れ', label: '入場開始', starts_at: startsAt });
  });
  return found;
}

function extract(article, match, lines) {
  let found = readTimetable(lines, match).concat(readGateOpen(lines, match));
  if (article.kind === '当日券') found = found.concat(readSameDayTicket(lines, match));
  if (article.kind === 'グッズの発売') found = found.concat(readBooth(lines, match));
  if (DEADLINE_KINDS.has(article.kind)) found = found.concat(readEntryDeadline(lines, article.published_on));
  if (HAPPENING_KINDS.has(article.kind)) found = found.concat(readHappening(lines, match));
  if (isAclAway(match) && ACL_AWAY_TICKET_KINDS.has(article.kind)) {
    found = found.concat(readAclAwayTicket(lines, match, article.published_on));
  }
  return found;
}

/** 手入力のアウェイ席と重なる種類。ここだけ手入力を優先する。 */
const TICKET_LIKE_KINDS = new Set(['当日券', 'アウェイ席の前売']);

/**
 * 来場特典の行を決める。**試合ごとに1件。**
 *
 * 案内から試合まで7〜9週あり、記事は一覧から先に落ちる。落ちたとたんに行を消すと、まだ来ていない
 * 予定が購読フィードで取り消されるので、**この回に時刻を読めなかった記事の行は、試合日まで前回のまま残す。**
 * 本文は取れたのに時刻が読めないとき（案内が消えた、書き方が変わった）も残し、警告する。
 * 残さないのは、試合の日付が変わったときと、記事の時刻がキックオフと食い違うとき（`contradicted`）だけ。
 *
 * 季節の案内（記事22139）と試合ごとの案内（記事22119）の両方に同じ受け取りが載る。同じ時刻なら
 * 先に出た記事の行を残し、違えば公開日の新しい記事を採って警告する。
 *
 * **一度配った `event_id` は、時刻や出典の記事が変わっても引き継ぐ。** 購読カレンダーでは同じ予定のまま
 * 時刻が動き、`news-times.manual.csv` の `edit`（題の手直し）も効き続ける。ID の末尾の時刻は最初のもの。
 *
 * `reads` は、本文を読めた記事の ID → キックオフと食い違った試合の集まり。
 */
function settleGifts(fresh, previous, reads, articles, matches, today, warnings) {
  const eventIds = new Map();
  const kept = previous.filter((row) => {
    if (row.kind !== GIFT_KIND) return false;
    eventIds.set(row.match_id, row.event_id);
    const match = matches.get(row.match_id);
    if (!match || match.is_visible === false || match.match_date < today
      || row.starts_at.slice(0, 10) !== match.match_date) return false;
    const read = reads.get(row.article_id);
    if (!read) return true;
    if (fresh.some((item) => item.article_id === row.article_id && item.match_id === row.match_id)) return false;
    const drop = read.has(row.match_id);
    warnings.push(`記事${row.article_id}: ${row.match_id} の来場特典の時刻を読めなくなりました。前回の ${row.starts_at.slice(11, 16)} を${drop ? '消します（キックオフと食い違うため）' : '残します'}`);
    return !drop;
  });
  const published = new Map(articles.map((article) => [article.article_id, article.published_on]));
  const age = (row) => `${published.get(row.article_id) || ''} ${row.article_id.padStart(8, '0')}`;
  const byMatch = new Map();
  [...fresh, ...kept].sort((a, b) => (age(a) < age(b) ? -1 : 1)).forEach((row) => {
    if (!byMatch.has(row.match_id)) byMatch.set(row.match_id, []);
    byMatch.get(row.match_id).push(row);
  });
  return [...byMatch.entries()].map(([matchId, rows]) => {
    const newest = rows[rows.length - 1];
    if (rows.some((row) => row.starts_at !== newest.starts_at)) {
      warnings.push(`${matchId}: 来場特典の開始が記事によって違います（${rows.map((row) => `${row.article_id} ${row.starts_at.slice(11, 16)}`).join('、')}）。新しい記事を採りました`);
    }
    const row = rows.find((item) => item.starts_at === newest.starts_at);
    return { ...row, event_id: eventIds.get(matchId) || row.event_id };
  });
}

function build(options) {
  const articles = readRows(options.newsPath);
  const previous = options.previousPath ? readRows(options.previousPath) : [];
  // 一覧から落ちた来場特典の記事。取り直した本文があれば読む。
  previous.filter((row) => row.kind === GIFT_KIND).forEach((row) => {
    const known = articles.find((article) => article.article_id === row.article_id);
    if (!known) articles.push({ article_id: row.article_id, kind: GIFT_KIND, match_ids: row.match_id, source_url: row.source_url });
    else if (!known.published_on) known.match_ids += ` ${row.match_id}`;
  });
  const matches = readMatches(options.matchesPath);
  options.manualAwayMatchIds = new Set(
    readRows(options.awaySalesManualPath).map((row) => row.match_id).filter(Boolean),
  );
  const rows = [];
  const seen = new Set();
  const warnings = [];
  const gifts = [];
  const giftsRead = new Map();
  let read = 0;

  articles.forEach((article) => {
    const file = path.join(options.articlesDir, `${article.article_id}.html`);
    if (!fs.existsSync(file)) return;
    const ids = (article.match_ids || '').split(' ').filter(Boolean);
    if (!ids.length && article.kind !== GIFT_KIND) return;

    const raw = fs.readFileSync(file, 'utf8');
    // メンテナンス画面などで中身が違うときは、読めなかったものとして前回の行を残す。
    if (article.kind === GIFT_KIND && raw.includes(GIFT_WORD)) {
      const { items, problems, contradicted } = readGifts(raw, ids, matches, bodyLines);
      giftsRead.set(article.article_id, contradicted);
      if (!items.length && !problems.length) problems.push('受け取りの開始の時刻が見つからない');
      problems.forEach((problem) => { warnings.push(`記事${article.article_id}: 来場特典の${problem}ため、この記事からは読みません`); });
      items.forEach((item) => {
        gifts.push({
          event_id: `news-${article.article_id}-${item.match_id}-${KIND_SLUGS[GIFT_KIND]}-${item.starts_at.slice(11, 16).replace(':', '')}`,
          article_id: article.article_id,
          kind: GIFT_KIND,
          source_url: article.source_url,
          ...item,
        });
      });
    }
    const aclAway = ids.some((id) => { const m = matches.get(id); return m && isAclAway(m); });
    // タイムスケジュールと開門は種類で絞らない。見出しとラベルという構造のほうが確かだから。
    // ACLアウェイのチケットは、記事が唯一の情報源なので種類の枠を広げる。
    const worthReading = (article.kind && EXTRACTABLE_KINDS.has(article.kind))
      || /タイムスケジュール/.test(raw)
      || raw.includes('開門')
      || (aclAway && ACL_AWAY_TICKET_KINDS.has(article.kind));
    if (!worthReading) return;
    read += 1;

    const lines = bodyLines(raw);
    ids.forEach((matchId) => {
      const match = matches.get(matchId);
      if (!match || !match.match_date) return;
      // **手で入れたアウェイ席があれば、記事から読んだチケットは出さない。**
      // 人がクラブ公式を見て決めたもののほうが確かで、同じ時刻が2件並ぶのも困る。
      const covered = options.manualAwayMatchIds.has(matchId);
      let items = extract(article, match, lines);
      // ACLアウェイの記事の時刻は現地の時刻。記事の「日本時間」の併記から JST に直す。
      if (isAclAway(match)) items = toJstForAclAway(items, lines, match, article.article_id, warnings);
      items.forEach((item) => {
        if (covered && TICKET_LIKE_KINDS.has(item.kind)) return;
        // 同じ記事・同じ試合・同じ種類・同じ時刻は1つにする。販売場所と受取場所で
        // 同じ時間が2度書かれる例がある。**種類を入れないと別のイベント同士がぶつかる。**
        const stamp = item.starts_at.slice(11, 16).replace(':', '');
        const slug = KIND_SLUGS[item.kind];
        if (!slug) return;
        const id = `news-${article.article_id}-${matchId}-${slug}-${stamp}`;
        if (seen.has(id)) return;
        seen.add(id);
        rows.push({
          event_id: id,
          article_id: article.article_id,
          match_id: matchId,
          kind: item.kind,
          label: item.label,
          starts_at: item.starts_at,
          source_url: article.source_url,
        });
      });
    });
  });

  rows.push(...settleGifts(gifts, previous, giftsRead, articles, matches, options.today, warnings));

  rows.sort((a, b) => (a.starts_at === b.starts_at
    ? (a.event_id < b.event_id ? -1 : 1)
    : (a.starts_at < b.starts_at ? -1 : 1)));
  return { rows, read, warnings };
}

function toCsv(rows, retrievedAt) {
  const lines = [HEADER];
  rows.forEach((row) => {
    lines.push([
      row.event_id, row.article_id, row.match_id, row.kind,
      row.label, row.starts_at, row.source_url, row.retrieved_at_jst || retrievedAt,
    ].join(','));
  });
  return `${lines.join('\n')}\n`;
}

function comparableCsv(csv) {
  return csv.split('\n').map((line) => line.replace(/,[^,]*$/, '')).join('\n');
}

function main(argv) {
  const options = {
    newsPath: DEFAULT_NEWS, articlesDir: DEFAULT_ARTICLES, matchesPath: DEFAULT_MATCHES,
    awaySalesManualPath: DEFAULT_AWAY_SALES_MANUAL, previousPath: null,
    retrievedAt: null, check: false, keepUnchanged: false,
  };
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { usage(); return 0; }
    if (arg === '--check') { options.check = true; continue; }
    if (arg === '--keep-unchanged') { options.keepUnchanged = true; continue; }
    if (arg === '--news') { options.newsPath = path.resolve(argv[i += 1]); continue; }
    if (arg === '--articles') { options.articlesDir = path.resolve(argv[i += 1]); continue; }
    if (arg === '--matches') { options.matchesPath = path.resolve(argv[i += 1]); continue; }
    if (arg === '--away-sales-manual') { options.awaySalesManualPath = path.resolve(argv[i += 1]); continue; }
    if (arg === '--previous') { options.previousPath = path.resolve(argv[i += 1]); continue; }
    if (arg === '--retrieved-at') { options.retrievedAt = argv[i += 1]; continue; }
    if (arg.startsWith('--')) { console.error(`不明なオプション: ${arg}`); usage(); return 1; }
    positional.push(arg);
  }

  if (positional.length > 1) { usage(); return 1; }
  const outputPath = positional[0] ? path.resolve(positional[0]) : DEFAULT_OUTPUT;
  const retrievedAt = options.retrievedAt || jstStamp(new Date());
  options.today = retrievedAt.slice(0, 10);
  if (!options.previousPath && !options.check) options.previousPath = outputPath;

  let built;
  try {
    built = build(options);
  } catch (error) {
    console.error(`解析できません: ${error.message}`);
    return 1;
  }

  // 警告は出力を止めない。GitHub Actions では注釈にして、実行の一覧から見えるようにする。
  const annotate = process.env.GITHUB_ACTIONS === 'true' ? '::warning::' : '警告: ';
  built.warnings.forEach((message) => { console.warn(`${annotate}${message}`); });

  const csv = toCsv(built.rows, retrievedAt);
  const existing = fs.existsSync(outputPath) ? fs.readFileSync(outputPath, 'utf8') : null;

  if (options.check) {
    if (existing === null) { console.error(`比べる相手がありません: ${path.relative(repoRoot, outputPath)}`); return 1; }
    if (comparableCsv(existing) !== comparableCsv(csv)) {
      console.error(`${path.relative(repoRoot, outputPath)} と一致しません`);
      return 1;
    }
    console.log(`${path.relative(repoRoot, outputPath)} と一致しました（${built.rows.length}件）`);
    return 0;
  }

  if (options.keepUnchanged && existing !== null && comparableCsv(existing) === comparableCsv(csv)) {
    console.log(`変化なし: ${path.relative(repoRoot, outputPath)} は書き換えていません（${built.rows.length}件）`);
    return 0;
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, csv);
  console.log(`${path.relative(repoRoot, outputPath)} を書きました（${built.rows.length}件 / 記事${built.read}本を読んだ）`);
  const byKind = {};
  built.rows.forEach((row) => { byKind[row.kind] = (byKind[row.kind] || 0) + 1; });
  Object.entries(byKind).sort((a, b) => b[1] - a[1]).forEach(([kind, count]) => {
    console.log(`  ${kind} ${count}件`);
  });
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { readTimeOffset, shiftToJst, toJstForAclAway, bodyLines, build };
