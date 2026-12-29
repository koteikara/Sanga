// 来場特典の受け取り開始の読み取り（tools/news-gifts.js）と、試合日まで残す仕組みのテスト。
//
// 使い方: node tools/check-news-gifts.mjs（npm run check:news から呼ぶ）
//
// 記事も試合も作り物。公式の記事の HTML や文は置かない。書き方の並び（表・見出し・同じ記事に
// ほかの特典の時間が並ぶこと）だけをまねている。
// 仕様は docs/supporter-timeline-design.md の「来場特典の受け取り開始を読む」。

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const tools = path.dirname(fileURLToPath(import.meta.url));
const { build } = createRequire(import.meta.url)("./parse-news-times.js");
const { kindOfTitle } = createRequire(import.meta.url)("./news-kinds.js");

const game = (id, round, date, kickoff, extra = {}) => ({
  id, round, match_date: date, kickoff_time: kickoff, home_away: "H", opponent: `サンプル${id}`, ...extra,
});
const MATCHES = [
  game("g1", "第1節", "2030-02-09", "13:00"), // 土
  game("g2", "第3節", "2030-02-24", "15:00"), // 日
  game("g3", "第5節", "2030-03-09", "14:00"), // 土
];

const row = (cell, time) => `<tr><th rowspan="2"><span>${cell}</span></th><td><b>${time.slice(0, -1)}</b>～ハーフタイム</td><td>広場</td></tr>`
  + "<tr><td>ハーフタイム～試合終了後30分</td><td>14:00～別の場所</td></tr>";
const guide = (...rows) => "<h3>「冬」のシーズンプレゼント</h3><h4>対象試合・ブース実施時間</h4><table>"
  + `<tr><th>対象試合</th><th>実施時間</th><th>場所</th></tr>${rows.join("")}</table>`
  + "<p>お一人様1回限りです。</p><h3>別の特典</h3><h4>実施時間</h4><p>8:00～ハーフタイム</p>";
const G1 = row("第1節｜2/9(土)13:00<br>見本Ａ戦", "9:30 ");
const G2 = row("第3節｜2/24(日)15:00<br>見本Ｂ戦", "11:00 ");
const perMatch = (time, targets = "<p>①2/24(日)｜第3節</p><p>②3/9(土)｜第5節</p>") => "<h3>1. 秋のシーズンプレゼント</h3>"
  + `<h5>対象試合</h5>${targets}<p>いずれか1試合で受け取れます。</p><h4>ブース実施時間・場所【いつもと違います】</h4><dl><dt><img></dt></dl>`
  + `<h5>${time}</h5><p>広場</p><h5>ハーフタイム～試合終了後30分後まで</h5><h3>2. 別の特典</h3><h4>実施時間</h4><p>11:30～</p>`;

/** 1晩ぶんの取り込み。articles は { id: [公開日, 試合ID, 本文 or null] }、previous は前の晩の行。 */
function night(today, articles, previous = [], matches = MATCHES) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "news-gifts-"));
  const write = (name, text) => { const file = path.join(dir, name); fs.writeFileSync(file, text); return file; };
  const csv = (header, rows) => `${[header, ...rows.map((r) => header.split(",").map((key) => r[key] ?? "").join(","))].join("\n")}\n`;
  Object.entries(articles).forEach(([id, [, , html]]) => { if (html) write(`${id}.html`, `<main>${html}</main>`); });
  const options = {
    newsPath: write("news.csv", csv("article_id,published_on,kind,match_ids,source_url", Object.entries(articles)
      .map(([id, [on, ids]]) => ({ article_id: id, published_on: on, kind: "来場特典", match_ids: ids, source_url: `https://example.invalid/${id}` })))),
    previousPath: write("times.csv", csv("event_id,article_id,match_id,kind,label,starts_at,source_url,retrieved_at_jst", previous)),
    matchesPath: write("matches.json", JSON.stringify({ matches })),
    awaySalesManualPath: path.join(dir, "none.csv"),
    articlesDir: dir,
    today,
  };
  const picked = spawnSync(process.execPath, [path.join(tools, "fetch-news-articles.js"), "--dry-run", "--today", today,
    "--news", options.newsPath, "--times", options.previousPath, "--matches", options.matchesPath], { encoding: "utf8" });
  const { rows, warnings } = build(options);
  fs.rmSync(dir, { recursive: true, force: true });
  return { rows, warnings, ids: rows.map((r) => r.event_id), picked: picked.stdout.trim().split("\n").slice(1).map((line) => line.split(",")[0]) };
}

test("種類は「応募・抽選」より先に「来場特典」になる。ほかのプレゼントは変わらない", () => {
  assert.equal(kindOfTitle("冬のシーズンプレゼントのご案内", "ファンクラブ"), "来場特典");
  assert.equal(kindOfTitle("抽選で5名様にプレゼント", "ファンクラブ"), "応募・抽選");
});

test("表の案内: 題に試合が無くても、2試合の開始だけが出る", () => {
  const { rows, warnings, picked } = night("2029-12-27", { 101: ["2029-12-26", "", guide(G1, G2)] });
  assert.deepEqual(rows.map((r) => [r.event_id, r.starts_at]), [
    ["news-101-g1-happening-0930", "2030-02-09T09:30:00+09:00"],
    ["news-101-g2-happening-1100", "2030-02-24T11:00:00+09:00"],
  ]);
  assert.equal(rows[0].label, "冬の来場特典の受け取り開始（ファンクラブ会員向け、対象試合のうち1回だけ）");
  assert.deepEqual(warnings, []);
  assert.deepEqual(picked, ["101"]);
});

test("見出しの案内: ほかの特典の時間は拾わず、「②3/9」の丸数字を日付に混ぜない", () => {
  const { rows } = night("2030-03-04", { 102: ["2030-03-04", "g3", perMatch("10:00(試合開始4時間前)～ハーフタイムまで")] });
  assert.deepEqual(rows.map((r) => [r.event_id, r.label]), [
    ["news-102-g3-happening-1000", "秋の来場特典の受け取り開始（ファンクラブ会員向け、対象試合のうち1回だけ）"]]);
});

test("確かめられない時刻は出さず、警告だけ残す", () => {
  const silent = {
    "キックオフより後の開始": ["g3", perMatch("15:00～ハーフタイムまで")],
    "キックオフの6時間より前": ["g3", perMatch("7:30～ハーフタイムまで")],
    "「4時間前」と時刻の食い違い": ["g3", perMatch("9:00(試合開始4時間前)～ハーフタイムまで")],
    "時刻が無い": ["g3", perMatch("試合開始4時間前～ハーフタイムまで")],
    "対象試合に挙がっていない": ["g1", perMatch("9:00～ハーフタイムまで")],
    "題に2試合": ["g2 g3", perMatch("10:00～ハーフタイムまで")],
    "表の曜日違い": ["", guide(row("第1節｜2/9(日)13:00", "9:30 "))],
    "表の節違い": ["", guide(row("第2節｜2/9(土)13:00", "9:30 "))],
    "表のキックオフ違い": ["", guide(row("第1節｜2/9(土)19:00", "9:30 "))],
    "同じ試合に開始が2つ": ["", guide(G1, row("第1節｜2/9(土)13:00", "10:00 "))],
  };
  Object.entries(silent).forEach(([name, [ids, html]]) => {
    const { rows, warnings } = night("2030-02-01", { 103: ["2030-02-01", ids, html] });
    assert.deepEqual(rows, [], name);
    assert.ok(warnings.length > 0, `${name}: 警告が無い`);
  });
});

test("記事が一覧から落ちても試合日まで残り、近づいたら取り直す", () => {
  const first = night("2029-12-27", { 101: ["2029-12-26", "", guide(G1, G2)] }).rows.map((r) => ({ ...r, retrieved_at_jst: "2029-12-27T22:00:00+09:00" }));
  const gone = night("2030-01-15", {}, first);
  assert.deepEqual(gone.rows, first);
  assert.deepEqual(gone.picked, []);
  assert.deepEqual(night("2030-01-19", {}, first).picked, ["101"]);
  assert.deepEqual(night("2030-02-10", {}, first).ids, ["news-101-g2-happening-1100"]);
  // メンテナンス画面しか取れなかった晩も残す。
  assert.deepEqual(night("2030-01-19", { 101: ["2029-12-26", "", "<p>準備中です</p>"] }, first).rows, first);
  // 取り直した本文から時刻が消えても、黙って消さずに残して警告する。
  const lost = night("2030-01-19", { 101: ["2029-12-26", "", guide(G2)] }, first);
  assert.deepEqual(lost.ids, ["news-101-g1-happening-0930", "news-101-g2-happening-1100"]);
  assert.match(lost.warnings.join(), /g1 の来場特典の時刻を読めなくなりました。前回の 09:30 を残します/);
  // キックオフが変わって記事と食い違ったら、前回の時刻も出さない。試合の日付が変わっても残さない。
  const late = night("2030-01-19", { 101: ["2029-12-26", "", guide(G1, G2)] }, first, [{ ...MATCHES[0], kickoff_time: "19:00" }, MATCHES[1]]);
  assert.deepEqual(late.ids, ["news-101-g2-happening-1100"]);
  assert.match(late.warnings.join(), /消します/);
  assert.deepEqual(night("2030-01-15", {}, first, [game("g1", "第1節", "2030-02-10", "13:00"), MATCHES[1]]).ids, ["news-101-g2-happening-1100"]);
});

test("季節の案内と試合ごとの案内が重なっても、試合ごとに1件", () => {
  const first = night("2030-02-18", { 101: ["2029-12-26", "", guide(G2)] }).rows;
  const same = night("2030-02-19", { 104: ["2030-02-19", "g2", perMatch("11:00(試合開始4時間前)～")] }, first);
  assert.deepEqual(same.ids, ["news-101-g2-happening-1100"]);
  const moved = night("2030-02-19", { 104: ["2030-02-19", "g2", perMatch("10:30～")] }, first);
  assert.deepEqual(moved.rows.map((r) => [r.event_id, r.article_id, r.starts_at]), [["news-101-g2-happening-1100", "104", "2030-02-24T10:30:00+09:00"]]);
  assert.match(moved.warnings.join(), /記事によって違います/);
});

test("同じ記事の時刻が変わったら、同じIDのまま新しい時刻の1件になる", () => {
  const first = night("2029-12-27", { 101: ["2029-12-26", "", guide(G2)] }).rows;
  const changed = night("2029-12-28", { 101: ["2029-12-26", "", guide(row("第3節｜2/24(日)15:00", "10:30 "))] }, first);
  assert.deepEqual(changed.rows.map((r) => [r.event_id, r.starts_at]), [["news-101-g2-happening-1100", "2030-02-24T10:30:00+09:00"]]);
  assert.deepEqual(night("2030-01-15", {}, changed.rows).rows.map((r) => [r.event_id, r.starts_at]), changed.rows.map((r) => [r.event_id, r.starts_at]));
});
