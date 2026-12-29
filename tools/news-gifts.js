'use strict';

/**
 * 来場特典（ファンクラブのシーズンプレゼント）の受け取り開始を、記事の本文から読む。
 *
 * 仕様は docs/supporter-timeline-design.md の「来場特典の受け取り開始を読む」を正とする。
 *
 * 書き方は2つ。どちらも見出し（h3）に「シーズンプレゼント」とある節の中だけを見る。
 * 同じ記事に、ほかの特典の引換や配布の時間も並ぶため。
 *
 * - 表: 「対象試合」と「実施時間」の列がある（記事22139）。試合は表の日付から決める
 * - 見出し: 「ブース実施時間・場所」の次の行に時刻がある（記事22119）。試合は題から決まった1つ
 *
 * **確かめられないものは出さない。** 時刻が試合の `kickoff_time` と合わないときも、
 * 読まずに理由だけを返す（記事22034は14:00の試合に「15:00（試合開始4時間前）」と書いていた）。
 */

const GIFT_WORD = 'シーズンプレゼント';
const DATE = /(?<!\d)(\d{1,2})\/(\d{1,2})\(([日月火水木金土])\)/g;
/** 行の頭の開始時刻。`10:00(試合開始4時間前)~` の括弧は、キックオフとの突き合わせに使う。 */
const START = /^(\d{1,2}):(\d{2})\s*(?:\((?:試合開始|キックオフ)(\d+)時間(?:(\d+)分|(半))?前\))?\s*[~〜]/;
const TIME_HEADING = /^ブース実施時間(?:・場所)?(?:【[^】]*】)?$/;
const ONCE = /1回限り|いずれか1試合/;
/** キックオフの何分前までを受け取りの開始と認めるか。実測は3時間半〜4時間前。 */
const MAX_LEAD_MINUTES = 360;

/** 文字だけにする。丸数字は先に外す（「②9/11」を全角半角の統一にかけると「29/11」になる）。 */
function textOf(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/[①-⑳]/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .normalize('NFKC').replace(/\s+/g, ' ').trim();
}

/** 見出しに「シーズンプレゼント」とある節。次の h3 の手前まで。 */
function giftSections(html) {
  const body = html.replace(/<!--[\s\S]*?-->/g, '');
  const heads = [...body.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi)];
  return heads.map((head, i) => ({
    heading: textOf(head[1]),
    html: body.slice(head.index + head[0].length, i + 1 < heads.length ? heads[i + 1].index : undefined),
  })).filter((section) => section.heading.includes(GIFT_WORD));
}

/** 表をセルの格子にする。rowspan・colspan のセルは、かかる場所すべてに置く。 */
function gridOf(tableHtml) {
  const grid = [];
  [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].forEach((tr, y) => {
    grid[y] = grid[y] || [];
    let x = 0;
    [...tr[1].matchAll(/<t[hd]\b([^>]*)>([\s\S]*?)<\/t[hd]>/gi)].forEach((cell) => {
      const span = (name) => Number((cell[1].match(new RegExp(`${name}\\s*=\\s*["']?(\\d+)`, 'i')) || [])[1]) || 1;
      while (grid[y][x] !== undefined) x += 1;
      for (let dy = 0; dy < span('rowspan'); dy += 1) {
        grid[y + dy] = grid[y + dy] || [];
        for (let dx = 0; dx < span('colspan'); dx += 1) grid[y + dy][x + dx] = textOf(cell[2]);
      }
    });
  });
  return grid;
}

const minutesOf = (hhmm) => {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * 表の「対象試合」のセルから試合を決める。日付・曜日と、節かキックオフの一致を求める。
 * キックオフだけが違う試合は `contradicted` に入れる。
 */
function matchOfCell(cell, matches, contradicted) {
  const dates = [...cell.matchAll(DATE)];
  if (dates.length !== 1) return null;
  const [written, month, day, weekday] = dates[0];
  const found = [...matches.values()].filter((match) => match.home_away === 'H' && match.is_visible !== false
    && String(match.match_date).slice(5) === `${month.padStart(2, '0')}-${day.padStart(2, '0')}`
    && '日月火水木金土'[new Date(`${match.match_date}T00:00:00Z`).getUTCDay()] === weekday);
  if (found.length !== 1) return null;
  const round = cell.match(/第?(\d+)節/);
  const kickoff = cell.slice(cell.indexOf(written) + written.length).match(/^\s*(\d{1,2}:\d{2})/);
  if (!round && !kickoff) return null;
  if (round && found[0].round !== `第${round[1]}節`) return null;
  if (kickoff && minutesOf(kickoff[1]) !== minutesOf(found[0].kickoff_time)) {
    contradicted.add(found[0].id);
    return null;
  }
  return found[0];
}

/** 開始時刻がキックオフと矛盾しないか。よければ `HH:MM`、だめなら null。 */
function checkedStart(start, match) {
  const kickoff = minutesOf(match.kickoff_time);
  const at = minutesOf(`${start[1]}:${start[2]}`);
  if (kickoff === null || at === null || Number(start[2]) > 59) return null;
  const lead = kickoff - at;
  if (lead <= 0 || lead > MAX_LEAD_MINUTES) return null;
  if (start[3] && Number(start[3]) * 60 + (start[5] ? 30 : Number(start[4] || 0)) !== lead) return null;
  return `${start[1].padStart(2, '0')}:${start[2]}`;
}

/** 画面の題。記事の言葉は写さず、季節・会員向け・1回だけ、の事実を決まった形で書く。 */
function labelOf(section) {
  const text = textOf(section.html);
  const seasons = new Set([...section.heading.matchAll(/([春夏秋冬])[」』]?のシーズンプレゼント/g)].map((m) => m[1]));
  const targets = new Set([...text.matchAll(DATE)].map((m) => m[0]));
  return `${seasons.size === 1 ? `${[...seasons][0]}の` : ''}来場特典の受け取り開始（ファンクラブ会員向け`
    + `${targets.size > 1 && ONCE.test(text) ? '、対象試合のうち1回だけ' : ''}）`;
}

/**
 * 記事から受け取り開始を読む。`toLines` は parse-news-times.js の bodyLines()。
 * 返すのは `items`（match と label と starts_at）と、読めなかった理由 `problems`、
 * キックオフと食い違った試合 `contradicted`（前回の時刻も当てにできない）。
 */
function readGifts(html, matchIds, matches, toLines) {
  const items = [];
  const problems = [];
  const contradicted = new Set();
  const starts = new Map(); // 試合ID → 開始時刻 → ラベル

  const note = (match, start, label) => {
    const at = checkedStart(start, match);
    if (!at) {
      contradicted.add(match.id);
      problems.push(`${match.id} の開始 ${start[1]}:${start[2]} がキックオフ（${match.kickoff_time || '未定'}）と合わない`);
      return;
    }
    if (!starts.has(match.id)) starts.set(match.id, new Map());
    starts.get(match.id).set(at, label);
  };

  giftSections(html).forEach((section) => {
    const label = labelOf(section);
    let hasTable = false;
    (section.html.match(/<table\b[\s\S]*?<\/table>/gi) || []).forEach((table) => {
      const [header = [], ...rows] = gridOf(table);
      const matchAt = header.indexOf('対象試合');
      const timeAt = header.indexOf('実施時間');
      if (matchAt < 0 || timeAt < 0) return;
      hasTable = true;
      rows.forEach((row) => {
        // 「ハーフタイム〜」のように時刻で始まらない行は、場所が移ったあとの続き。開始ではない。
        const start = (row[timeAt] || '').match(START);
        if (!start) return;
        const match = matchOfCell(row[matchAt] || '', matches, contradicted);
        if (match) note(match, start, label);
        else problems.push(`表の試合を1つに決められない（開始 ${start[1]}:${start[2]}）`);
      });
    });
    if (hasTable || matchIds.length !== 1) return;

    const match = matches.get(matchIds[0]);
    if (!match || match.home_away !== 'H') return;
    const [, month, day] = String(match.match_date).split('-').map(Number);
    // この試合が、節の中の対象試合に挙がっていること。
    if (![...textOf(section.html).matchAll(DATE)].some((m) => Number(m[1]) === month && Number(m[2]) === day)) return;
    const lines = toLines(section.html).map((line) => line.normalize('NFKC'));
    lines.forEach((line, i) => {
      const start = TIME_HEADING.test(line) && (lines[i + 1] || '').match(START);
      if (start) note(match, start, label);
    });
  });

  starts.forEach((times, matchId) => {
    if (times.size > 1) {
      problems.push(`${matchId} の開始が1つに決まらない（${[...times.keys()].join('・')}）`);
      return;
    }
    const [[at, label]] = times;
    items.push({ match_id: matchId, label, starts_at: `${matches.get(matchId).match_date}T${at}:00+09:00` });
  });
  return { items, problems, contradicted };
}

module.exports = { GIFT_WORD, readGifts };
