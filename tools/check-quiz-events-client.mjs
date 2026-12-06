// クイズの計測の送信ヘルパー public/assets/quiz-events.js のテスト。
//
// 使い方: node tools/check-quiz-events-client.mjs（npm run check:workers から呼ぶ。check:static の中）
//
// DOM は使わない。vm の文脈に location・navigator・window を差し替えて読み込み、
// navigator.sendBeacon に渡された送り先と本文を見る。決まりは docs/quiz-events.md。

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import * as schema from "../workers/quiz-events/src/schema.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const helperPath = path.join(repoRoot, "public", "assets", "quiz-events.js");
const helperSource = fs.readFileSync(helperPath, "utf8");
const wranglerPath = path.join(repoRoot, "workers", "quiz-events", "wrangler.jsonc");

const PRODUCTION_HOST = "sangasanga.stars.ne.jp";
const ENDPOINT = "https://sanga-quiz-events.koteikara.workers.dev/";

// 1 ページ表示ぶんの文脈を作って、ヘルパーを読み込む。
function load({ hostname = PRODUCTION_HOST, beacon = true, beaconResult = true } = {}) {
  const calls = [];
  const navigator = {};
  if (beacon) {
    navigator.sendBeacon = (url, data) => {
      calls.push({ url, data, body: JSON.parse(data) });
      return beaconResult;
    };
  }
  const context = { location: { hostname }, navigator };
  context.window = context;
  vm.createContext(context);
  // シェアの連打判定の時刻だけを差し替える（本文には時刻を入れない）。
  vm.runInContext("globalThis.__now = 1000000; Date.now = function () { return globalThis.__now; };", context);
  vm.runInContext(helperSource, context, { filename: helperPath });
  const api = context.window.SangaQuizEvents;
  return {
    api,
    calls,
    bodies: () => calls.map((call) => call.body),
    advance: (ms) => {
      context.__now += ms;
    },
    setBeaconResult: (value) => {
      beaconResult = value;
    },
  };
}

const answer = { quiz: "career-quiz", runId: 1, q: 3, result: "correct", difficulty: "normal" };
const finish = { quiz: "career-quiz", runId: 1, score: 73, correct: 8, total: 10, mode: "school", target: "ob", difficulty: "normal" };

test("関数は 3 つあり、どのホストでも呼べる", () => {
  for (const hostname of [PRODUCTION_HOST, "koteikara.github.io", "localhost"]) {
    const { api } = load({ hostname });
    assert.deepEqual(Object.keys(api).sort(), ["answered", "finished", "shareClicked"]);
    for (const name of Object.keys(api)) assert.equal(typeof api[name], "function");
  }
});

test("本番ホスト以外（GitHub Pages・手元）では sendBeacon を呼ばない", () => {
  for (const hostname of ["koteikara.github.io", "localhost", "127.0.0.1", "www.sangasanga.stars.ne.jp", ""]) {
    const page = load({ hostname });
    page.api.answered(answer);
    page.api.shareClicked({ quiz: "career-quiz", target: "x" });
    page.api.finished(finish);
    assert.equal(page.calls.length, 0, hostname);
  }
});

test("sendBeacon が無いブラウザでは送らず、例外も出さない", () => {
  const page = load({ beacon: false });
  assert.doesNotThrow(() => {
    page.api.answered(answer);
    page.api.shareClicked({ quiz: "career-quiz", target: "x" });
    page.api.finished(finish);
  });
});

test("answered: 本番ホストで正しい本文（runId・mixed を含む）を 1 回だけ、決まった送り先へ送る", () => {
  const page = load();
  page.api.answered({ ...answer, difficulty: "mixed" });
  assert.equal(page.calls.length, 1);
  assert.equal(page.calls[0].url, ENDPOINT);
  assert.equal(new URL(page.calls[0].url).hostname, "sanga-quiz-events.koteikara.workers.dev");
  assert.equal(typeof page.calls[0].data, "string");
  assert.deepEqual(page.calls[0].body, {
    v: 1, event: "quiz_answered", quiz: "career-quiz", runId: 1, q: 3, result: "correct", difficulty: "mixed",
  });
  // 欄の並びも決まった形（ID・時刻・URL などを足していない）
  assert.equal(page.calls[0].data, '{"v":1,"event":"quiz_answered","quiz":"career-quiz","runId":1,"q":3,"result":"correct","difficulty":"mixed"}');
});

test("answered: 同じ quiz+runId+q の 2 回目は送らない。runId を変えると同じ q をもう一度送る", () => {
  const page = load();
  page.api.answered({ ...answer, q: 1 });
  page.api.answered({ ...answer, q: 1, result: "incorrect" });
  assert.equal(page.calls.length, 1);
  page.api.answered({ ...answer, q: 1, runId: 2 });
  assert.equal(page.calls.length, 2);
  assert.deepEqual(page.bodies().map((body) => [body.runId, body.q]), [[1, 1], [2, 1]]);
  page.api.answered({ ...answer, q: 2 });
  assert.equal(page.calls.length, 3);
});

test("answered: sendBeacon が受け付けなかった回は、同じ問をもう一度送れる", () => {
  const page = load({ beaconResult: false });
  page.api.answered(answer);
  page.setBeaconResult(true);
  page.api.answered(answer);
  page.api.answered(answer);
  assert.equal(page.calls.length, 2);
});

test("answered: 難易度が無い（2026/2027シーズンのチーム）・null のときは difficulty を付けない", () => {
  const page = load();
  const { difficulty, ...noDifficulty } = answer;
  page.api.answered({ ...noDifficulty, runId: 1 });
  page.api.answered({ ...noDifficulty, runId: 2, difficulty: null });
  assert.deepEqual(page.bodies(), [
    { v: 1, event: "quiz_answered", quiz: "career-quiz", runId: 1, q: 3, result: "correct" },
    { v: 1, event: "quiz_answered", quiz: "career-quiz", runId: 2, q: 3, result: "correct" },
  ]);
});

test("answered: runId 無し・規則外の値では送らない（例外も出さない）", () => {
  const page = load();
  const { runId, ...noRunId } = answer;
  const bad = [
    noRunId,
    { ...answer, runId: 0 },
    { ...answer, runId: "1" },
    { ...answer, runId: 1.5 },
    { ...answer, runId: 10001 },
    { ...answer, q: 0 },
    { ...answer, q: 101 },
    { ...answer, q: "3" },
    { ...answer, q: 3.5 },
    { ...answer, result: "right" },
    { ...answer, difficulty: "very-hard" },
    { ...answer, difficulty: "" },
    { ...answer, quiz: "Career Quiz" },
    { ...answer, quiz: "" },
    undefined,
    null,
    "quiz_answered",
  ];
  assert.doesNotThrow(() => {
    for (const options of bad) page.api.answered(options);
  });
  assert.equal(page.calls.length, 0);
});

test("answered: 呼び出し側が渡した余分な欄は送らない", () => {
  const page = load();
  page.api.answered({ ...answer, uid: "abc", url: "https://example.com/?a=1", ts: 1 });
  assert.deepEqual(Object.keys(page.calls[0].body), ["v", "event", "quiz", "runId", "q", "result", "difficulty"]);
});

test("shareClicked: 押すたびに送る。同じボタンの 1 秒以内の連打は 1 回にまとめる", () => {
  const page = load();
  page.api.shareClicked({ quiz: "career-quiz", target: "x" });
  page.advance(500);
  page.api.shareClicked({ quiz: "career-quiz", target: "x" });
  page.api.shareClicked({ quiz: "career-quiz", target: "line" });
  page.advance(600);
  page.api.shareClicked({ quiz: "career-quiz", target: "x" });
  assert.deepEqual(page.bodies().map((body) => body.target), ["x", "line", "x"]);
  assert.deepEqual(page.bodies()[0], { v: 1, event: "quiz_share_clicked", quiz: "career-quiz", target: "x" });
  assert.equal(page.calls[0].url, ENDPOINT);
  for (const target of ["copy", "native"]) page.api.shareClicked({ quiz: "career-quiz", target });
  assert.equal(page.calls.length, 5);
  for (const target of ["facebook", "", undefined]) page.api.shareClicked({ quiz: "career-quiz", target });
  page.api.shareClicked({ quiz: "career-quiz", target: "x", runId: 1, q: 1 });
  assert.equal(page.calls.length, 5);
  page.advance(1000);
  page.api.shareClicked({ quiz: "career-quiz", target: "x", runId: 1, q: 1 });
  assert.deepEqual(page.bodies()[5], { v: 1, event: "quiz_share_clicked", quiz: "career-quiz", target: "x" });
});

test("finished: 本文に runId があり、同じ runId は 1 回だけ。runId を変えれば送る", () => {
  const page = load();
  page.api.finished(finish);
  page.api.finished(finish);
  page.api.finished({ ...finish, score: 50, correct: 5 });
  assert.equal(page.calls.length, 1);
  assert.equal(page.calls[0].url, ENDPOINT);
  assert.deepEqual(page.calls[0].body, {
    v: 2, event: "quiz_finished", quiz: "career-quiz", runId: 1,
    score: 73, correct: 8, total: 10, mode: "school", target: "ob", difficulty: "normal",
  });
  page.api.finished({ ...finish, runId: 2 });
  assert.equal(page.calls.length, 2);
  assert.equal(page.calls[1].body.runId, 2);
});

test("finished: 2026/2027シーズンのチーム相当では difficulty 無し、指定なし（混ぜる）では mixed", () => {
  const page = load();
  const { difficulty, ...noDifficulty } = finish;
  page.api.finished({ ...noDifficulty, target: "current", runId: 1 });
  page.api.finished({ ...noDifficulty, target: "current", runId: 2, difficulty: null });
  page.api.finished({ ...finish, target: "all", runId: 3, difficulty: "mixed" });
  page.api.finished({ ...finish, mode: "school", target: "ob", runId: 4, difficulty: "easy" });
  const bodies = page.bodies();
  assert.equal(bodies.length, 4);
  assert.equal("difficulty" in bodies[0], false);
  assert.equal("difficulty" in bodies[1], false);
  assert.equal(bodies[2].difficulty, "mixed");
  assert.equal(bodies[3].difficulty, "easy");
});

test("finished: 2026-12-06 からの設定（プロのみ・年代）を送る。difficulty は付けない", () => {
  const page = load();
  const { difficulty, ...noDifficulty } = finish;
  page.api.finished({ ...noDifficulty, mode: "proOnly", target: "era2010", runId: 1 });
  page.api.finished({ ...noDifficulty, mode: "pro", target: "era1994", runId: 2 });
  page.api.finished({ ...noDifficulty, mode: "school", target: "era2025", runId: 3 });
  const bodies = page.bodies();
  assert.equal(bodies.length, 3);
  assert.deepEqual(bodies.map((body) => [body.mode, body.target]), [
    ["proOnly", "era2010"],
    ["pro", "era1994"],
    ["school", "era2025"],
  ]);
  for (const body of bodies) assert.equal("difficulty" in body, false);
});

// クイズの設定（public/assets/career-quiz-core.js の MODES・TARGETS）が、受け口の値の候補に入っていること。
// 2030 年に年代（era2030）を足したのに受け口を直し忘れると、ここで落ちる。
test("クイズの設定の値（ヒント・対象）が、すべて受け口の値の候補にある", () => {
  const corePath = path.join(repoRoot, "public", "assets", "career-quiz-core.js");
  const context = {};
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(corePath, "utf8"), context, { filename: corePath });
  const core = context.window.CareerQuizCore;
  assert.ok(core && core.MODES.length > 0 && core.TARGETS.length > 0, "CareerQuizCore を読めること");
  for (const mode of core.MODES) assert.ok(schema.MODES.includes(mode), `mode ${mode} が受け口の MODES にある`);
  for (const target of core.TARGETS) assert.ok(schema.AUDIENCES.includes(target), `target ${target} が受け口の AUDIENCES にある`);
});

test("finished: 規則外は送らない（Worker と同じ整合の検査）", () => {
  const page = load();
  const { runId, ...noRunId } = finish;
  const bad = [
    noRunId,
    { ...finish, runId: 0 },
    { ...finish, runId: "1" },
    { ...finish, runId: 1.5 },
    { ...finish, score: "73" },
    { ...finish, score: 73.5 },
    { ...finish, score: 101 },
    { ...finish, correct: 11 },
    { ...finish, score: 31, correct: 3, total: 3 },
    { ...finish, score: 7, correct: 8 },
    { ...finish, score: 81, correct: 8 },
    { ...finish, score: 1, correct: 0 },
    { ...finish, total: 0, correct: 0, score: 0 },
    { ...finish, total: 101 },
    { ...finish, mode: "both" },
    { ...finish, mode: "proonly" },
    { ...finish, target: "x" },
    { ...finish, target: "era2030" },
    { ...finish, difficulty: "very-hard" },
    { ...finish, quiz: "career quiz" },
  ];
  assert.doesNotThrow(() => {
    for (const options of bad) page.api.finished(options);
  });
  assert.equal(page.calls.length, 0);
  // 境界は通る
  page.api.finished({ ...finish, runId: 1, score: 0, correct: 0 });
  page.api.finished({ ...finish, runId: 2, score: 100, correct: 10 });
  page.api.finished({ ...finish, runId: 3, score: 8, correct: 8 });
  assert.equal(page.calls.length, 3);
});

// ヘルパーの定数は IIFE の中の var で、外からは見えない（公開 API にはしない）。
// ソースから `var 名前 = 値;` の行を1つだけ探し、値の書き方そのものを読む。
function helperConstant(name) {
  const lines = [...helperSource.matchAll(new RegExp(`^\\s*var ${name} = (.+);\\s*$`, "gm"))];
  assert.equal(lines.length, 1, `quiz-events.js に var ${name} が1行だけあること`);
  return lines[0][1];
}

test("値の候補と上限が受け口（workers/quiz-events/src/schema.js）と同じ", () => {
  // 配列は JSON として読める書き方（二重引用符の文字列だけ）であることも確かめる。
  for (const name of ["MODES", "AUDIENCES", "RESULTS", "DIFFICULTIES", "SHARE_TARGETS"]) {
    assert.deepEqual(JSON.parse(helperConstant(name)), [...schema[name]], name);
  }
  assert.equal(Number(helperConstant("MAX_RUN_ID")), schema.MAX_RUN_ID, "MAX_RUN_ID");
  // 問題数の上限は、受け口では wrangler.jsonc の vars（読めないときは DEFAULT_MAX_QUESTION）。
  const maxQuestion = Number(helperConstant("MAX_QUESTION"));
  assert.equal(maxQuestion, schema.DEFAULT_MAX_QUESTION, "MAX_QUESTION と DEFAULT_MAX_QUESTION");
  const vars = [...fs.readFileSync(wranglerPath, "utf8").matchAll(/"MAX_QUESTION"\s*:\s*"(\d+)"/g)];
  assert.equal(vars.length, 1, "wrangler.jsonc に MAX_QUESTION が1つだけあること");
  assert.equal(maxQuestion, Number(vars[0][1]), "MAX_QUESTION と wrangler.jsonc の vars");
  const pattern = helperConstant("QUIZ_PATTERN").match(/^\/(.+)\/([a-z]*)$/);
  assert.ok(pattern, "QUIZ_PATTERN は正規表現リテラル");
  assert.equal(pattern[1], schema.QUIZ_PATTERN.source, "QUIZ_PATTERN の中身");
  assert.equal(pattern[2], schema.QUIZ_PATTERN.flags, "QUIZ_PATTERN のフラグ");
});

test("送り先は Cloudflare の受け口だけで、ID・時刻・URL・保存の道具を使わない", () => {
  // 行ごとのコメントを外してから見る（コメントの説明文に「Cookie」などの語があるため）。
  const code = helperSource.replace(/^\s*\/\/.*$/gm, "");
  assert.match(code, /var ENDPOINT = "https:\/\/sanga-quiz-events\.koteikara\.workers\.dev\/";/);
  assert.match(code, /var HOST = "sangasanga\.stars\.ne\.jp";/);
  for (const word of ["localStorage", "sessionStorage", "indexedDB", "document.cookie", "fetch(", "XMLHttpRequest", "location.href", "location.search", "userAgent", "screen.", "crypto", "Math.random", "console."]) {
    assert.ok(!code.includes(word), `quiz-events.js に ${word}`);
  }
});
