// ACLアウェイの記事の時差のテスト（tools/parse-news-times.js）。
//
// 使い方: node tools/check-news-times-acl-away.mjs（npm run check:news から呼ぶ）
//
// ACLアウェイの記事は時刻を現地の時刻で書く。記事22105（2026-12-01 ブリーラム戦、タイ UTC+7）の
// 「開門時間 17:15」は JST の 19:15 だったのに、パーサーは 17:15 JST として出していた。
// いまはキックオフの「日本時間」の併記から時差を求めて JST に直し、併記が無ければ行を出さずに警告する。
//
// 記事は作り物（tools/fixtures/news-articles/90015・90029〜90031）。公式の記事の HTML は置かない。
// 仕様は docs/supporter-timeline-design.md の「ACLアウェイの時刻は現地の時刻」。

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const parser = path.join(repoRoot, "tools", "parse-news-times.js");
const fixtures = path.join(repoRoot, "tools", "fixtures");

function runParser(newsCsv) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "news-acl-"));
  const out = path.join(dir, "out.csv");
  const result = spawnSync(process.execPath, [
    parser, out,
    "--news", path.join(fixtures, newsCsv),
    "--articles", path.join(fixtures, "news-articles"),
    "--matches", path.join(fixtures, "news-matches.sample.json"),
    "--away-sales-manual", path.join(fixtures, "away-sales.manual.empty.csv"),
    "--retrieved-at", "2030-07-01T10:00:00+09:00",
  ], { encoding: "utf8", env: { ...process.env, GITHUB_ACTIONS: "" } });
  const csv = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
  fs.rmSync(dir, { recursive: true, force: true });
  const rows = csv.trim().split("\n").slice(1).filter(Boolean).map((line) => {
    const [eventId, articleId, matchId, kind, label, startsAt] = line.split(",");
    return { eventId, articleId, matchId, kind, label, startsAt };
  });
  return { status: result.status, stderr: result.stderr, rows };
}

test("時差のある記事（現地 UTC+7・日本時間の併記あり）は JST に直る", () => {
  const { status, rows } = runParser("news-acl-away.sample.csv");
  assert.equal(status, 0);
  const of = (id) => rows.find((row) => row.eventId === id);
  // 開門・当日券 15:15（現地）→ 17:15 JST。IDの時刻も JST。
  assert.equal(of("news-90029-smp07-flow-1715")?.startsAt, "2026-08-15T17:15:00+09:00");
  assert.equal(of("news-90029-smp07-sameday-1715")?.startsAt, "2026-08-15T17:15:00+09:00");
  // 前売 8/10 23:00（現地）→ 8/11 1:00 JST。日付も進む。
  assert.equal(of("news-90029-smp07-advance-0100")?.startsAt, "2026-08-11T01:00:00+09:00");
  // 現地の時刻のまま出た行が無い。
  assert.ok(!rows.some((row) => row.matchId === "smp07" && /T15:15/.test(row.startsAt)));
});

test("日本時間の併記が無い記事は、現地の時刻の行を出さずに警告する", () => {
  const { status, rows, stderr } = runParser("news-acl-away.sample.csv");
  assert.equal(status, 0, "警告で失敗にはしない");
  const smp08 = rows.filter((row) => row.matchId === "smp08");
  // 開門・当日券は出ない。申込の締切は日本時間なので出る。
  assert.deepEqual(smp08.map((row) => row.kind), ["応募の締切"]);
  assert.equal(smp08[0].startsAt, "2026-08-12T17:00:00+09:00");
  assert.match(stderr, /記事90030（smp08）.*日本時間.*2件を出しません/);
  assert.match(stderr, /記事90031（smp08）.*日本時間.*1件を出しません/);
  assert.doesNotMatch(stderr, /記事90029/);
});

test("時差0の記事（日本と同じ時間帯）は時刻が変わらず、警告も出ない", () => {
  const { status, rows, stderr } = runParser("news-list.sample.csv");
  assert.equal(status, 0);
  const smp06 = rows.filter((row) => row.matchId === "smp06").map((row) => `${row.kind} ${row.startsAt}`).sort();
  assert.deepEqual(smp06, [
    "アウェイ席の前売 2026-07-27T13:00:00+09:00",
    "当日の流れ 2026-08-01T17:00:00+09:00",
    "当日券 2026-08-01T17:00:00+09:00",
  ]);
  assert.doesNotMatch(stderr, /警告/);
});

test("キックオフの行の書き方の違いと、読めない形", () => {
  const source = fs.readFileSync(parser, "utf8");
  // 直す前のコードは読み込むと main() が走り、既定の出力を書き換えるので読まない。
  assert.ok(source.includes("require.main === module"), "parse-news-times.js が関数を出していない");
  const { readTimeOffset, shiftToJst, toJstForAclAway } = createRequire(import.meta.url)(parser);

  // 記事22105 の形（半角の括弧）。
  assert.deepEqual(readTimeOffset(["2026年12月1日(火)19:15キックオフ(日本時間 21:15)"]),
    { offsetMinutes: 120, local: 19 * 60 + 15, jst: 21 * 60 + 15 });
  // 全角の括弧・空白なし・キックオフが前。
  assert.equal(readTimeOffset(["キックオフ 19:15（日本時間21:15）"]).offsetMinutes, 120);
  // 日本より東（オーストラリア東部の夏時間 UTC+11）は負の時差。
  assert.equal(readTimeOffset(["19:30キックオフ（日本時間 17:30）"]).offsetMinutes, -120);
  // 併記が無い・キックオフの行でない「日本時間」は使わない。
  assert.match(readTimeOffset(["19:00キックオフ"]).problem, /併記が無い/);
  assert.match(readTimeOffset(["受付 13:00（日本時間 15:00）"]).problem, /併記が無い/);
  // 行によって食い違う。
  assert.match(readTimeOffset(["19:15キックオフ(日本時間 21:15)", "19:00キックオフ(日本時間 21:15)"]).problem, /食い違う/);
  // 日付をまたぐ（現地 22:30 → 日本時間 0:30）と、記事の時刻をどの日に置くか決まらない。
  assert.match(readTimeOffset(["22:30キックオフ(日本時間 0:30)"]).problem, /日付が変わる/);
  // 15分刻みでない。
  assert.match(readTimeOffset(["19:00キックオフ(日本時間 21:10)"]).problem, /15分刻み/);

  assert.equal(shiftToJst("2026-12-01T17:15:00+09:00", 120), "2026-12-01T19:15:00+09:00");
  assert.equal(shiftToJst("2026-12-31T23:30:00+09:00", 120), "2027-01-01T01:30:00+09:00");
  assert.equal(shiftToJst("2026-12-01T01:00:00+09:00", -120), "2026-11-30T23:00:00+09:00");

  // 記事のキックオフ（日本時間）が matches.json と違えば、記事の時差でずらして警告だけ出す。
  const warnings = [];
  const shifted = toJstForAclAway(
    [{ kind: "当日の流れ", label: "入場開始", starts_at: "2026-12-01T17:15:00+09:00" }],
    ["2026年12月1日(火)19:15キックオフ(日本時間 21:15)"],
    { id: "acl-md6", kickoff_time: "21:00" }, "22105", warnings,
  );
  assert.equal(shifted[0].starts_at, "2026-12-01T19:15:00+09:00");
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /matches\.json の 21:00 と違います/);
});
