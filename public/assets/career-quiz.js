// Career Path SANGA（サンガ選手の経歴クイズ）の画面（career-quiz.html）。
//
// 規則（出題、枠、四択、得点、シェア文）は career-quiz-core.js、計測の送信は quiz-events.js。
// このファイルが持つのは、画面の切り替え、ボタンの操作、フォーカスと読み上げ、計測の呼び出しだけ。
//
// ブラウザには何も保存しない（Cookie も、ブラウザの保存領域も使わない）。
// URL のクエリやハッシュも読み書きしない。設定や途中経過は、リロードすれば最初に戻る。
// 見た目の決まりは docs/design/career-sanga-DESIGN.md、挙動は docs/career-quiz.md。
(function () {
  "use strict";

  const Core = window.CareerQuizCore;
  const DATA_URL = "data/career-quiz.json?v=30e5b01c";

  // runId はページを開いてからの回の番号。メモリ上の変数だけで持ち、保存しない。
  // 最初は 1。最初の「はじめる」では増やさず、「もう一度遊ぶ」を押すたびに 1 増やす。
  // 10000 は 2026-12-05 の確かめの1行に使った番号で、集計の SQL は 10000 未満だけを数える。
  // だから 10000 は付けない。9999 の次に行きそうなら、増やさずに、それからの回は送らない。
  const RUN_ID_RESERVED = 10000;
  let runId = 1;
  let runIdUsable = true;

  // 枠がこの数以上なら、閉じたカードを詰めて並べる
  const MANY_BOXES = 7;

  const $ = (id) => document.getElementById(id);
  const els = {
    setup: $("setup"),
    setupTitle: $("setup-title"),
    form: $("setup-form"),
    difficultyField: $("difficulty-field"),
    difficultyOptions: $("difficulty-options"),
    difficultyNone: $("difficulty-none"),
    pool: $("pool-info"),
    status: $("setup-status"),
    start: $("start-button"),

    play: $("play"),
    dots: $("progress-dots"),
    number: $("progress-number"),
    total: $("progress-total"),
    score: $("progress-score"),
    playSetting: $("play-setting"),
    questionTitle: $("question-title"),
    answer: $("answer"),
    answerTitle: $("answer-title"),
    answerPoints: $("answer-points"),
    answerName: $("answer-name"),
    answerPosition: $("answer-position"),
    wikiNote: $("wiki-note"),
    nextQuestion: $("next-question"),
    boxStatus: $("box-status"),
    cards: $("cards"),
    hintBar: $("hint-bar"),
    nextHint: $("next-hint"),
    hintsDone: $("hints-done"),
    choicesTitle: $("choices-title"),
    choices: $("choices"),
    skipRow: $("skip-row"),
    skip: $("skip-button"),
    playLive: $("play-live"),

    result: $("result"),
    resultTitle: $("result-title"),
    resultSetting: $("result-setting"),
    resultScore: $("result-score"),
    resultCorrect: $("result-correct"),
    resultRows: $("result-rows"),
    shareText: $("share-text"),
    shareCopy: $("share-copy"),
    shareX: $("share-x"),
    shareLine: $("share-line"),
    shareNative: $("share-native"),
    shareStatus: $("share-status"),
    again: $("again-button"),
    resultLive: $("result-live"),
  };

  let players = null; // 読み込んだ選手（読めなければ null のまま）
  let state = null; // いまの 1 回（CareerQuizCore.start の戻り値）
  let chosenDifficulty = Core ? Core.DEFAULT_DIFFICULTY : "normal";

  // ── 小さな道具 ─────────────────────────────────────────

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // 数字は等幅の span に入れる（「問」「点」などの字は本文の書体のまま）
  function num(value) {
    return make("span", "num", String(value));
  }

  // 読み上げの領域に入れる。同じ文でも読み直されるよう、一度空にしてから入れる
  function announce(region, text) {
    region.textContent = "";
    window.setTimeout(() => {
      region.textContent = text;
    }, 50);
  }

  // 画面を切り替える。出す面に入場の動きを付ける（動きを減らす設定では CSS が止める）
  function show(section) {
    for (const node of [els.setup, els.play, els.result]) {
      const visible = node === section;
      node.hidden = !visible;
      node.classList.toggle("is-entering", visible);
    }
  }

  function focusAt(node, scrollTarget) {
    (scrollTarget || node).scrollIntoView({ block: "start" });
    node.focus({ preventScroll: true });
  }

  // ── 計測 ────────────────────────────────────────────
  // ヘルパー（quiz-events.js）があるときだけ呼ぶ。本番のホスト以外ではヘルパーが何も送らない。
  // 失敗してもクイズを止めない。送るのは仕様の欄だけ（選手の名前・ID、枠の数、点数は送らない）。

  function events() {
    const helper = window.SangaQuizEvents;
    return helper && typeof helper === "object" ? helper : null;
  }

  function sendAnswered(questionNumber, result, setting) {
    const helper = events();
    if (!helper || typeof helper.answered !== "function" || !runIdUsable) return;
    const payload = { quiz: Core.QUIZ_ID, runId, q: questionNumber, result };
    // 難易度のある設定（OB・全員）だけ。今のチームでは送らない
    if (setting.difficulty !== null) payload.difficulty = setting.difficulty;
    try {
      helper.answered(payload);
    } catch (error) {
      // 計測の失敗でクイズを止めない
    }
  }

  function sendShare(target) {
    const helper = events();
    if (!helper || typeof helper.shareClicked !== "function") return;
    try {
      helper.shareClicked({ quiz: Core.QUIZ_ID, target });
    } catch (error) {
      // 計測の失敗でクイズを止めない
    }
  }

  function nextRunId() {
    if (runId + 1 < RUN_ID_RESERVED) runId += 1;
    else runIdUsable = false;
  }

  // ── 設定 ────────────────────────────────────────────

  function checkedValue(name) {
    const input = els.form.querySelector(`input[name="${name}"]:checked`);
    return input ? input.value : null;
  }

  function currentSetting() {
    const mode = checkedValue("mode");
    const target = checkedValue("target");
    const options = Core.difficultyOptions(mode, target);
    return { mode, target, difficulty: options.length ? chosenDifficulty : null };
  }

  function poolSentence(info) {
    const sentence = document.createDocumentFragment();
    if (info.size < Core.MAX_QUESTIONS) {
      sentence.append("この設定は ", num(info.size), " 人。", num(info.questions), " 問で終わります。");
    } else {
      sentence.append("この設定で出る選手は ", num(info.size), " 人。1 回 ", num(info.questions), " 問です。");
    }
    return sentence;
  }

  // 難易度の選択肢を作り直す。今のチームでは出さない。学生時代のみでは「むずかしい」を置かない。
  // 4 人に満たない（四択が作れない）難易度は、無効にして理由を書く。
  function renderDifficulty() {
    const mode = checkedValue("mode");
    const target = checkedValue("target");
    const options = Core.difficultyOptions(mode, target);
    els.difficultyField.hidden = options.length === 0;
    els.difficultyNone.hidden = options.length !== 0;
    if (options.length === 0) {
      els.difficultyOptions.replaceChildren();
      return;
    }

    const infos = options.map((option) => ({
      option,
      info: players ? Core.poolInfo(players, { mode, target, difficulty: option.value }) : null,
    }));
    const playable = (entry) => !entry.info || entry.info.playable;
    // 選んでいた難易度がこの組で選べなければ、既定（ふつう）に戻す。それも選べなければ選べる最初のもの
    if (!infos.some((entry) => entry.option.value === chosenDifficulty && playable(entry))) {
      const fallback =
        infos.find((entry) => entry.option.value === Core.DEFAULT_DIFFICULTY && playable(entry)) || infos.find(playable);
      chosenDifficulty = fallback ? fallback.option.value : Core.DEFAULT_DIFFICULTY;
    }

    els.difficultyOptions.replaceChildren(
      ...infos.map(({ option, info }) => {
        const label = make("label", "option");
        const input = make("input");
        input.type = "radio";
        input.name = "difficulty";
        input.value = option.value;
        input.checked = option.value === chosenDifficulty;
        const text = make("span", "option-label", option.label);
        label.append(input, text);
        if (info) {
          const count = make("span", "option-count");
          count.append(num(info.size), " 人");
          label.append(count);
          if (!info.playable) {
            input.disabled = true;
            text.append(make("span", "option-reason", "出題できる選手が 4 人に満たないため選べません"));
          }
        }
        return label;
      })
    );
  }

  function renderPool() {
    if (!players) {
      els.pool.replaceChildren();
      els.start.disabled = true;
      return;
    }
    const setting = currentSetting();
    const info = Core.poolInfo(players, setting);
    if (info.playable) {
      els.pool.replaceChildren(poolSentence(info));
      els.start.disabled = false;
    } else {
      els.pool.textContent = `この設定は出題できる選手が ${info.size} 人で、四択が作れないため遊べません。ヒントか対象を変えてください。`;
      els.start.disabled = true;
    }
  }

  function renderSetup() {
    renderDifficulty();
    renderPool();
  }

  els.form.addEventListener("change", (event) => {
    if (!Core) return;
    if (event.target.name === "difficulty") {
      chosenDifficulty = event.target.value;
      renderPool();
      return;
    }
    renderSetup();
  });

  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!players || els.start.disabled) return;
    const setting = currentSetting();
    const started = Core.start(players, setting);
    if (!started) {
      els.status.textContent = "この設定では問題を作れませんでした。設定を変えてください。";
      els.status.classList.add("is-error");
      return;
    }
    state = started;
    els.playSetting.textContent = Core.settingLabel(state.setting);
    show(els.play);
    renderPlay({ newlyOpened: 0 });
    focusAt(els.questionTitle, els.play);
  });

  // ── 出題 ────────────────────────────────────────────

  function renderProgress(view) {
    els.dots.replaceChildren(
      ...Array.from({ length: view.total }, (unused, index) => {
        const done = index < view.number - 1 || (index === view.number - 1 && view.phase !== "question");
        const current = index === view.number - 1;
        return make("li", "dot" + (done ? " is-done" : "") + (current ? " is-current" : ""));
      })
    );
    els.number.textContent = String(view.number);
    els.total.textContent = String(view.total);
    els.score.textContent = String(view.score);
  }

  function renderCards(view, newlyOpened) {
    const answered = view.phase !== "question";
    els.cards.classList.toggle("is-many", view.boxes.length >= MANY_BOXES);
    els.cards.replaceChildren(
      ...view.boxes.map((box, index) => {
        const card = make("li", "card " + (box.open ? "is-open" : "is-closed"));
        if (answered && !box.open) card.classList.add("is-revealed");
        if (index === newlyOpened && !answered) card.classList.add("is-new");
        card.append(make("span", "card-tab", box.label));
        const body = make("div", "card-body");
        if (box.text !== null) {
          body.append(make("p", "card-text", box.text));
          // 発表で見せる、開く前に答えた枠。注記（ウィキのみ）はこの枠では出さない
          if (answered && !box.open) body.append(make("span", "card-note", "開く前に答えた枠"));
        } else {
          const redact = make("span", "redact");
          redact.setAttribute("aria-hidden", "true");
          body.append(redact, make("span", "card-closed", "まだ見えません"));
        }
        card.append(body);
        return card;
      })
    );
  }

  function renderBoxStatus(view) {
    const opened = view.boxes.filter((box) => box.open).length;
    const status = document.createDocumentFragment();
    status.append("開いた枠 ", num(opened), "/", num(view.boxes.length));
    if (view.phase === "question") {
      status.append("　いま当てると ", num(Core.score(view.boxes.length, opened)), " 点");
    }
    els.boxStatus.replaceChildren(status);
  }

  function renderChoices(view) {
    const outcome = view.outcome;
    els.choices.replaceChildren(
      ...view.choices.map((choice, index) => {
        const item = make("li");
        const button = make("button", "choice");
        button.type = "button";
        button.dataset.id = choice.id;
        button.append(make("span", "choice-num num", String(index + 1)), make("span", "choice-name", choice.name));
        if (outcome) {
          button.disabled = true;
          // 1 つの四択に同じ名前は並ばない（core が保証する）ので、名前で正解の候補が分かる
          if (choice.name === outcome.name) {
            button.classList.add("is-answer");
            button.append(make("span", "choice-mark", outcome.chosenId === choice.id ? "正解（あなたの答え）" : "正解"));
          } else if (outcome.chosenId === choice.id) {
            button.classList.add("is-wrong-pick");
            button.append(make("span", "choice-mark", "あなたの答え"));
          }
        }
        item.append(button);
        return item;
      })
    );
  }

  function renderAnswer(view) {
    const outcome = view.outcome;
    els.answer.hidden = !outcome;
    if (!outcome) return;
    els.answer.classList.remove("is-correct", "is-incorrect", "is-skip");
    els.answer.classList.add("is-" + outcome.result);
    els.answerTitle.textContent = outcome.label;
    els.answerPoints.textContent = String(outcome.points);
    els.answerName.textContent = outcome.name;
    els.answerPosition.textContent = `（${outcome.position}）`;
    els.wikiNote.hidden = !outcome.wikiNote;
    els.nextQuestion.textContent = view.isLast ? "結果を見る" : "次の問題へ";
  }

  function renderPlay(options) {
    const view = Core.view(state);
    const answered = view.phase !== "question";
    renderProgress(view);
    renderAnswer(view);
    renderBoxStatus(view);
    renderCards(view, options && options.newlyOpened);
    // 次のヒントは、全部開いたら消して「ヒントはすべて開きました」と書く。発表では両方とも出さない
    els.hintBar.hidden = answered;
    els.nextHint.hidden = !view.canOpenNext;
    els.hintsDone.hidden = view.canOpenNext || view.boxes.length <= 1;
    els.choicesTitle.textContent = answered ? "候補（答え合わせ）" : "候補";
    renderChoices(view);
    els.skipRow.hidden = answered;
    return view;
  }

  els.nextHint.addEventListener("click", () => {
    if (!state || state.phase !== "question") return;
    const before = state.opened;
    state = Core.openNext(state);
    if (state.opened === before) return;
    const view = renderPlay({ newlyOpened: state.opened - 1 });
    const box = view.boxes[state.opened - 1];
    announce(els.playLive, `${box.label}を開きました。${box.text}`);
    // 全部開いてボタンが消えたら、フォーカスを「ヒントはすべて開きました」へ移す（行き場をなくさない）
    if (!view.canOpenNext) els.hintsDone.focus();
  });

  function finishQuestion(next) {
    const questionNumber = state.index + 1;
    state = next;
    const outcome = state.outcomes[state.outcomes.length - 1];
    sendAnswered(questionNumber, outcome.result, state.setting);
    const view = renderPlay();
    const said = [
      `${view.outcome.label}。この問は ${view.outcome.points} 点。`,
      `答えは ${view.outcome.name}（${view.outcome.position}）。`,
    ];
    if (view.outcome.wikiNote) said.push("一部の経歴はウィキのみ（未確認）です。");
    announce(els.playLive, said.join(""));
    focusAt(els.answerTitle, els.answer);
  }

  els.choices.addEventListener("click", (event) => {
    const button = event.target.closest("button.choice");
    if (!button || button.disabled || !state || state.phase !== "question") return;
    const next = Core.answer(state, button.dataset.id);
    if (next !== state) finishQuestion(next);
  });

  els.skip.addEventListener("click", () => {
    if (!state || state.phase !== "question") return;
    finishQuestion(Core.skip(state));
  });

  els.nextQuestion.addEventListener("click", () => {
    if (!state || state.phase !== "answered") return;
    state = Core.advance(state);
    if (state.phase === "finished") {
      renderResult();
      return;
    }
    renderPlay({ newlyOpened: 0 });
    focusAt(els.questionTitle, els.play);
  });

  // ── 結果 ────────────────────────────────────────────

  function renderResult() {
    const summary = Core.summary(state);
    const text = Core.shareText(summary, state.setting);
    const links = Core.shareLinks(text);

    els.resultSetting.textContent = Core.settingLabel(state.setting);
    els.resultScore.textContent = String(summary.score);
    els.resultCorrect.replaceChildren(num(summary.correct), " 問正解 / ", num(summary.total), " 問");
    els.resultRows.replaceChildren(
      ...summary.rows.map((row) => {
        const item = make("li", "result-row is-" + row.result);
        const no = make("span", "result-no");
        no.append(num(row.number), " 問");
        const points = make("span", "result-points");
        points.append(num(row.points), " 点");
        item.append(no, make("span", "result-name", row.name), make("span", "result-text", row.text), points);
        return item;
      })
    );

    els.shareText.value = text;
    els.shareX.href = links.x;
    els.shareLine.href = links.line;
    els.shareNative.hidden = typeof navigator.share !== "function";
    els.shareStatus.textContent = "";

    show(els.result);
    // 文の長さに合わせて高さを広げ、スクロールせずに全文が読めるようにする（出したあとでないと測れない）
    els.shareText.style.height = "auto";
    els.shareText.style.height = els.shareText.scrollHeight + 2 + "px";
    announce(els.resultLive, `結果。${summary.score} 点。${summary.total} 問中 ${summary.correct} 問正解。`);
    focusAt(els.resultTitle, els.result);
  }

  // コピー。使えないブラウザでは、文を選んだ状態にして手でコピーしてもらう
  function selectShareText() {
    els.shareText.focus();
    els.shareText.select();
    els.shareStatus.textContent = "自動ではコピーできませんでした。選んだ文をコピーしてください。";
  }

  els.shareCopy.addEventListener("click", () => {
    sendShare("copy");
    const text = els.shareText.value;
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
      selectShareText();
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => {
        els.shareStatus.textContent = "コピーしました。";
      },
      () => selectShareText()
    );
  });

  els.shareX.addEventListener("click", () => sendShare("x"));
  els.shareLine.addEventListener("click", () => sendShare("line"));

  els.shareNative.addEventListener("click", () => {
    if (typeof navigator.share !== "function") return;
    sendShare("native");
    navigator.share({ text: els.shareText.value }).catch(() => {
      // 閉じられたときなど。何もしない
    });
  });

  // もう一度遊ぶ。設定の面に戻る（選んでいた設定はそのまま）。新しい回なので runId を 1 増やす
  els.again.addEventListener("click", () => {
    nextRunId();
    state = null;
    show(els.setup);
    renderSetup();
    focusAt(els.setupTitle, els.setup);
  });

  // ── 読み込み ──────────────────────────────────────────

  function fail(message) {
    els.setup.setAttribute("aria-busy", "false");
    els.status.textContent = message;
    els.status.classList.add("is-error");
    els.start.disabled = true;
    els.pool.replaceChildren();
  }

  if (!Core) {
    fail("クイズの部品を読み込めませんでした。ページを読み込み直してください。");
    return;
  }

  renderSetup();

  fetch(DATA_URL)
    .then((response) => {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then((data) => {
      if (!Core.isValidData(data)) throw new Error("形が違う");
      players = data.players;
      els.setup.setAttribute("aria-busy", "false");
      els.status.textContent = "";
      renderSetup();
    })
    .catch(() => {
      fail("選手のデータを読み込めませんでした。通信を確かめて、ページを読み込み直してください。");
    });
})();
