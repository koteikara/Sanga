// クイズの計測（Cloudflare Workers Analytics Engine）。決まりは docs/quiz-events.md。
//
// Cookie も端末の ID も使わない。送るのは「何問目に、正解/不正解/スキップ」（と回の番号 runId）、
// 「どのシェアボタンを押した」、1 回を遊び終えたときの点数（finished。呼び出し側は Q4 まで無い）だけ。
// runId はページを開いてからの回の番号（1 始まり。「もう一度遊ぶ」ごとに増やす）で、呼び出し側がメモリ上で持つ。
// 人を見分ける ID ではない（多くの人が同じ 1 を送る）。ここでもブラウザには何も保存しない。
//
// 本番ホスト以外、または ENDPOINT が空のあいだは何もしない（analytics.js と同じ考え方）。
// 値は受け口の Worker（workers/quiz-events/src/schema.js）と同じ規則で確かめ、だめなら送らない。
// 例外を投げず、console にも出さない。送るのは navigator.sendBeacon だけ（無いブラウザでは送らない）。
// ID・時刻・URL・画面サイズなどは付けない。
//
// このファイルを読んでよいのはクイズのページ（career-quiz.html）だけ（tools/check-static-assets.mjs）。
(function () {
  var ENDPOINT = "https://sanga-quiz-events.koteikara.workers.dev/";
  var HOST = "sangasanga.stars.ne.jp";
  // 1 回の問題数の上限（仮）。Worker の vars MAX_QUESTION と同じ値にする。
  var MAX_QUESTION = 100;
  // runId の上限。Worker の MAX_RUN_ID と同じ。
  var MAX_RUN_ID = 10000;
  // 同じシェアボタンの連打を 1 回にまとめる間隔（ミリ秒）。
  var SHARE_INTERVAL_MS = 1000;

  var QUIZ_PATTERN = /^[a-z0-9-]{1,32}$/;
  var RESULTS = ["correct", "incorrect", "skip"];
  var DIFFICULTIES = ["easy", "normal", "hard", "mixed"];
  var SHARE_TARGETS = ["x", "line", "copy", "native"];
  var MODES = ["school", "pro", "proOnly"];
  var AUDIENCES = ["current", "ob", "all", "era1994", "era1995", "era2000", "era2005", "era2010", "era2015", "era2020", "era2025"];

  // このページ表示の中だけで覚える（保存しない）。
  var sentAnswers = new Set(); // quiz + runId + q
  var sentFinished = new Set(); // quiz + runId
  var lastShareAt = new Map(); // quiz + target → 最後に送った時刻

  function isInt(value, min, max) {
    return typeof value === "number" && isFinite(value) && Math.floor(value) === value && value >= min && value <= max;
  }

  function isOneOf(value, list) {
    return typeof value === "string" && list.indexOf(value) !== -1;
  }

  function isQuiz(value) {
    return typeof value === "string" && QUIZ_PATTERN.test(value);
  }

  // undefined と null は「送らない」（今のチームなど、難易度を選ばない設定）。
  function difficultyOf(options) {
    var value = options.difficulty;
    if (value === undefined || value === null) return { ok: true, value: undefined };
    return { ok: isOneOf(value, DIFFICULTIES), value: value };
  }

  function canSend() {
    return (
      Boolean(ENDPOINT) &&
      typeof location !== "undefined" &&
      location.hostname === HOST &&
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    );
  }

  function send(payload) {
    return navigator.sendBeacon(ENDPOINT, JSON.stringify(payload)) === true;
  }

  // answered({ quiz, runId, q, result, difficulty })。同じ quiz + runId + q は 1 回だけ送る。
  function answered(options) {
    try {
      if (!canSend() || !options || typeof options !== "object") return;
      var difficulty = difficultyOf(options);
      if (
        !isQuiz(options.quiz) ||
        !isInt(options.runId, 1, MAX_RUN_ID) ||
        !isInt(options.q, 1, MAX_QUESTION) ||
        !isOneOf(options.result, RESULTS) ||
        !difficulty.ok
      ) {
        return;
      }
      var key = options.quiz + " " + options.runId + " " + options.q;
      if (sentAnswers.has(key)) return;
      var payload = { v: 1, event: "quiz_answered", quiz: options.quiz, runId: options.runId, q: options.q, result: options.result };
      if (difficulty.value !== undefined) payload.difficulty = difficulty.value;
      if (send(payload)) sentAnswers.add(key);
    } catch (error) {
      // 計測の失敗でクイズを止めない。
    }
  }

  // shareClicked({ quiz, target })。押すたびに送る。同じボタンの 1 秒以内の連打は 1 回にまとめる。
  function shareClicked(options) {
    try {
      if (!canSend() || !options || typeof options !== "object") return;
      if (!isQuiz(options.quiz) || !isOneOf(options.target, SHARE_TARGETS)) return;
      var key = options.quiz + " " + options.target;
      var now = Date.now();
      var last = lastShareAt.get(key);
      if (last !== undefined && now - last < SHARE_INTERVAL_MS) return;
      if (send({ v: 1, event: "quiz_share_clicked", quiz: options.quiz, target: options.target })) lastShareAt.set(key, now);
    } catch (error) {
      // 計測の失敗でクイズを止めない。
    }
  }

  // finished({ quiz, score, correct, total, mode, target, difficulty, runId })。同じ quiz + runId は 1 回だけ。
  // 1 問の得点は 1〜10 点なので、score は correct 以上 10×correct 以下、かつ 10×total 以下。
  function finished(options) {
    try {
      if (!canSend() || !options || typeof options !== "object") return;
      var difficulty = difficultyOf(options);
      if (
        !isQuiz(options.quiz) ||
        !isInt(options.runId, 1, MAX_RUN_ID) ||
        !isInt(options.total, 1, MAX_QUESTION) ||
        !isInt(options.correct, 0, options.total) ||
        !isInt(options.score, 0, 100) ||
        options.score > 10 * options.total ||
        options.score < options.correct ||
        options.score > 10 * options.correct ||
        !isOneOf(options.mode, MODES) ||
        !isOneOf(options.target, AUDIENCES) ||
        !difficulty.ok
      ) {
        return;
      }
      var key = options.quiz + " " + options.runId;
      if (sentFinished.has(key)) return;
      var payload = {
        v: 2,
        event: "quiz_finished",
        quiz: options.quiz,
        runId: options.runId,
        score: options.score,
        correct: options.correct,
        total: options.total,
        mode: options.mode,
        target: options.target
      };
      if (difficulty.value !== undefined) payload.difficulty = difficulty.value;
      if (send(payload)) sentFinished.add(key);
    } catch (error) {
      // 計測の失敗でクイズを止めない。
    }
  }

  window.SangaQuizEvents = Object.freeze({
    answered: answered,
    shareClicked: shareClicked,
    finished: finished
  });
})();
