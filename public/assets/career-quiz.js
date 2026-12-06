// Career Path SANGA（サンガ選手の経歴クイズ）の画面（career-quiz.html）。
//
// 規則（出題、枠、四択、得点、シェア文）は career-quiz-core.js、計測の送信は quiz-events.js、
// 結果の画像を描くのは career-quiz-share-image.js。
// このファイルが持つのは、画面の切り替え、ボタンの操作、カルーセルとタブ、「次のヒント」の 2 回の操作、
// 進行のリング、紫の板、結果の画像のモーダル、フォーカスと読み上げ、計測の呼び出しだけ。
//
// ブラウザには何も保存しない（Cookie も、ブラウザの保存領域も使わない）。
// URL のクエリやハッシュも読み書きしない。設定や途中経過は、リロードすれば最初に戻る。
// 結果の画像は Blob の URL としてメモリに置くだけで、「もう一度遊ぶ」で捨てる。
// 見た目の決まりは docs/design/career-sanga-DESIGN.md、挙動は docs/career-quiz.md。
(function () {
  "use strict";

  const Core = window.CareerQuizCore;
  const DATA_URL = "data/career-quiz.json?v=283edba1";

  // runId はページを開いてからの回の番号。メモリ上の変数だけで持ち、保存しない。
  // 最初は 1。最初の「はじめる」では増やさず、「もう一度遊ぶ」を押すたびに 1 増やす。
  // 10000 は 2026-12-05 の確かめの1行に使った番号で、集計の SQL は 10000 未満だけを数える。
  // だから 10000 は付けない。9999 の次に行きそうなら、増やさずに、それからの回は送らない。
  const RUN_ID_RESERVED = 10000;
  let runId = 1;
  let runIdUsable = true;

  // 「次のヒント」の 1 回目のあと、2 回目が無ければ閉じた形に戻すまでの時間
  const HINT_TUCK_MS = 3000;
  // 「次のヒント」を隠さず 1 回で開く端末（PC: 幅 640px 以上で、マウスなど細かく指せるポインタ）。
  // この条件はここだけに書く。CSS はボタンの data-mode（pc / tap）を見る。
  // タブレット（pointer: coarse）は幅があっても 2 回の操作のまま
  const PC_HINT_QUERY = "(min-width: 640px) and (hover: hover) and (pointer: fine)";
  // 進行のリング（半径 27）と結果のリング（半径 66）の円周。弧は stroke-dasharray で描く
  const RING_LENGTH = 2 * Math.PI * 27;
  const RESULT_RING_LENGTH = 2 * Math.PI * 66;
  // 結果の画像のファイル名
  const IMAGE_FILE_NAME = "career-path-sanga-result.png";

  // 動きを減らす設定。CSS は media query と <html data-motion="off"> で止め、JS（カルーセルのスクロール、紫の板）はこれで見る。
  // data-motion は背景のネビュラが読む index-motion.js が入れる（入口で選んだ動きの設定。このページは書かない）
  const reducedMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const motionAllowed = () =>
    !(reducedMotion && reducedMotion.matches) && document.documentElement.getAttribute("data-motion") !== "off";
  const pcHintMedia = window.matchMedia ? window.matchMedia(PC_HINT_QUERY) : null;
  const hintOneStep = () => Boolean(pcHintMedia && pcHintMedia.matches);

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
    playerList: $("player-list"),
    playerListSummary: $("player-list-summary"),
    playerListGroups: $("player-list-groups"),

    play: $("play"),
    playSetting: $("play-setting"),
    questionTitle: $("question-title"),
    boxStatus: $("box-status"),
    tabsWrap: $("tabs-wrap"),
    tabs: $("tabs"),
    cards: $("cards"),
    hintsDone: $("hints-done"),
    answer: $("answer"),
    answerTitle: $("answer-title"),
    answerPoints: $("answer-points"),
    answerName: $("answer-name"),
    answerPosition: $("answer-position"),
    wikiNote: $("wiki-note"),
    nextQuestion: $("next-question"),
    playLive: $("play-live"),

    hintDock: $("hint-dock"),
    nextHint: $("next-hint"),

    playBar: $("play-bar"),
    ring: $("progress-ring"),
    ringArc: $("progress-arc"),
    number: $("progress-number"),
    total: $("progress-total"),
    score: $("progress-score"),
    barStatus: $("bar-status"),
    skip: $("skip-button"),
    choicesTitle: $("choices-title"),
    choices: $("choices"),

    curtain: $("curtain"),

    result: $("result"),
    resultTitle: $("result-title"),
    resultSetting: $("result-setting"),
    resultArc: $("result-arc"),
    resultScore: $("result-score"),
    resultMax: $("result-max"),
    resultCorrect: $("result-correct"),
    resultRows: $("result-rows"),
    shareImageOpen: $("share-image-open"),
    shareText: $("share-text"),
    shareCopy: $("share-copy"),
    shareX: $("share-x"),
    shareLine: $("share-line"),
    shareNative: $("share-native"),
    shareStatus: $("share-status"),
    again: $("again-button"),
    resultLive: $("result-live"),

    dialog: $("share-dialog"),
    image: $("share-image"),
    imageNote: $("share-image-note"),
    imageXNote: $("share-image-x-note"),
    imageStatus: $("share-image-status"),
    imageShare: $("share-image-share"),
    imageDownload: $("share-image-download"),
    imageClose: $("share-image-close"),
  };

  let players = null; // 読み込んだ選手（読めなければ null のまま）
  let state = null; // いまの 1 回（CareerQuizCore.start の戻り値）
  let chosenDifficulty = Core ? Core.DEFAULT_DIFFICULTY : "normal";

  // 出題の画面の状態（どれもメモリだけ）
  let currentCard = 0; // カルーセルの中央にある枠（0 から）
  let hintArmed = false; // 「次のヒント」の 1 回目を押して、全部出ているか
  let hintTimer = null; // 3 秒で引っ込めるタイマー
  let finishing = false; // 紫の板を動かしている間
  let shareText = ""; // いまの結果のシェア文（Core.shareText と同じ）
  let shareImage = null; // いまの結果の画像 { blob, file, url }。1 回の結果に 1 つだけ
  let focusImageWhenReady = false; // モーダルを開いたとき画像がまだ無ければ、出たところで画像にフォーカスする
  let imageJob = null; // 作っている途中の画像（Promise）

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

  // 下の固定バーと「次のヒント」の高さを :root に入れる。本文の下の余白と scroll-padding が使う
  function updateFixedHeights() {
    const root = document.documentElement.style;
    root.setProperty("--bar-h", (els.playBar.hidden ? 0 : els.playBar.offsetHeight) + "px");
    root.setProperty("--dock-h", (els.hintDock.hidden ? 0 : els.hintDock.offsetHeight) + "px");
  }

  if (typeof window.ResizeObserver === "function") {
    new window.ResizeObserver(updateFixedHeights).observe(els.playBar);
  }
  window.addEventListener("resize", updateFixedHeights);

  // 画面を切り替える。出す面に入場の動きを付ける（動きを減らす設定では CSS が止める）。
  // 固定バーは出題の間だけ出す
  function show(section) {
    for (const node of [els.setup, els.play, els.result]) {
      const visible = node === section;
      node.hidden = !visible;
      node.classList.toggle("is-entering", visible);
    }
    const playing = section === els.play;
    els.playBar.hidden = !playing;
    document.body.classList.toggle("is-playing", playing);
    if (!playing) {
      tuckHint();
      els.hintDock.hidden = true;
    }
    updateFixedHeights();
  }

  // 面の先頭へスクロールしてからフォーカスする。位置は offsetTop で測る
  // （入場の動きの transform がかかっている間に scrollIntoView で測ると、その分ずれるため）
  function focusAt(node, scrollTarget) {
    let top = 0;
    for (let target = scrollTarget || node; target; target = target.offsetParent) top += target.offsetTop;
    window.scrollTo(0, Math.max(0, top));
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
    // 難易度のある設定（OB・全員）だけ。2026/2027シーズンのチームでは送らない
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

  // 難易度の選択肢を作り直す。2026/2027シーズンのチームでは出さない。学生時代のみでは「むずかしい」を置かない。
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

  // 掲載選手の一覧（設定の面にだけ置く。出題・結果の面では、面ごと隠れる）。
  // 載せるのは、学生時代のみ・プロも含むのどちらかで出題できる選手（eligible.school || eligible.pro）。
  // 2026/2027シーズンのチーム → OB の順に、それぞれデータの並び（id の順）のまま名前だけを並べる。
  // 同じ名前の 2 人（パウリーニョ）は両方載せる。名前は textContent で入れる（HTML として解釈させない）。
  // 読みのデータは無いので、かなを推測して足さない。名前をコンソールに出さない。
  function renderPlayerList() {
    const listed = players.filter((player) => player.eligible.school || player.eligible.pro);
    const groups = [
      { group: "now", label: Core.LABELS.target.current },
      { group: "ob", label: Core.LABELS.target.ob },
    ];
    const parts = [];
    for (const { group, label } of groups) {
      const members = listed.filter((player) => player.group === group);
      if (members.length === 0) continue;
      const title = make("p", "list-group");
      title.append(label, "（", num(members.length), "人）");
      const names = make("ul", "names");
      names.append(...members.map((player) => make("li", null, player.name)));
      parts.push(title, names);
    }
    els.playerListSummary.replaceChildren("掲載選手の一覧（", num(listed.length), "人）");
    els.playerListGroups.replaceChildren(...parts);
    els.playerList.hidden = false;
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

  // ── 出題を始める ─────────────────────────────────────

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
    beginQuestion(false);
  });

  // 新しい問を出す。カルーセルとタブの行は先頭へすぐ戻す（アニメ無し）。フォーカスは問の見出し
  function beginQuestion(animateRing) {
    currentCard = 0;
    // 前の問の読み上げ（答えの結果、開いた枠）を残さない（N1、2026-12-06）
    els.playLive.textContent = "";
    renderPlay({ newlyOpened: 0, animateRing });
    els.cards.scrollLeft = 0;
    els.tabsWrap.scrollLeft = 0;
    focusAt(els.questionTitle, els.play);
  }

  // ── 出題の描画 ──────────────────────────────────────

  // 進行のリング。弧は「いまの問の番号 ÷ 問数」。次の問へ進むときだけ伸ばして数字を入れ替える
  function renderRing(view, animate) {
    const changed = els.number.textContent !== String(view.number) || els.total.textContent !== String(view.total);
    const moving = Boolean(animate) && changed && motionAllowed();
    const ratio = view.total > 0 ? view.number / view.total : 0;
    els.ring.classList.toggle("is-still", !moving);
    els.ringArc.setAttribute("stroke-dasharray", `${(RING_LENGTH * ratio).toFixed(2)} ${RING_LENGTH.toFixed(2)}`);

    if (moving) {
      // 古い数字の写しを重ねて消す（id は写さない）
      const text = els.number.parentElement;
      for (const old of els.ring.querySelectorAll(".ring-old")) old.remove();
      const old = text.cloneNode(true);
      old.classList.add("ring-old");
      for (const node of old.querySelectorAll("[id]")) node.removeAttribute("id");
      text.after(old);
      window.setTimeout(() => old.remove(), 450);
    }
    els.number.textContent = String(view.number);
    els.total.textContent = String(view.total);
    if (moving) {
      els.number.classList.remove("is-in");
      void els.number.offsetWidth; // 同じクラスでもう一度動かすため、いったん描く
      els.number.classList.add("is-in");
    }

    els.ring.setAttribute("aria-valuemax", String(view.total));
    els.ring.setAttribute("aria-valuenow", String(view.number));
    els.ring.setAttribute("aria-valuetext", `${view.total}問中${view.number}問目`);
  }

  // 「開いた枠 2/14　いま当てると 8 点」。見出しの下と、固定バーの 2 か所に同じ文を出す。
  // バーでは幅が狭いので、2 つを 1 行ずつに分ける（inBar）
  function boxStatus(view, inBar) {
    const opened = view.boxes.filter((box) => box.open).length;
    const status = document.createDocumentFragment();
    const first = inBar ? make("span", "bar-line") : status;
    first.append("開いた枠 ", num(opened), "/", num(view.boxes.length));
    if (inBar) status.append(first);
    if (view.phase === "question") {
      const second = inBar ? make("span", "bar-line") : status;
      second.append(inBar ? "" : "　", "いま当てると ", num(Core.score(view.boxes.length, opened)), " 点");
      if (inBar) status.append(second);
    }
    return status;
  }

  // 読み上げで足す、枠の状態
  function boxStateText(box, answered) {
    if (box.open) return "、開いています";
    if (answered) return "、開く前に答えた枠";
    return "、まだ見えません";
  }

  // タブの 1 行。書くのは枠のラベルだけ（閉じた枠のクラブ名・学校名は出さない）。枠が 1 つなら出さない
  function renderTabs(view) {
    const answered = view.phase !== "question";
    els.tabsWrap.hidden = view.boxes.length <= 1;
    els.tabs.replaceChildren(
      ...view.boxes.map((box, index) => {
        const item = make("li");
        const button = make("button", "tab " + (box.open ? "is-open" : "is-closed"));
        button.type = "button";
        button.dataset.index = String(index);
        const pill = make("span", "tab-pill", box.label);
        pill.append(make("span", "visually-hidden", boxStateText(box, answered)));
        button.append(pill);
        if (index === currentCard) button.setAttribute("aria-current", "true");
        item.append(button);
        return item;
      })
    );
  }

  // 長い経歴の文（クラブ→クラブ（学校）など。いまのデータで最長 43 字）は字を小さくして、
  // 320px の画面でもカードが「次のヒント」の位置まで伸びないようにする
  function textSizeClass(text) {
    const length = Array.from(text).length;
    if (length >= 34) return " is-longer";
    if (length >= 25) return " is-long";
    return "";
  }

  // 経歴のカルーセル（古い順）。閉じた枠の中身は DOM に出さない（view の text が null）
  function renderCards(view, newlyOpened) {
    const answered = view.phase !== "question";
    const count = view.boxes.length;
    els.cards.replaceChildren(
      ...view.boxes.map((box, index) => {
        const card = make("li", "card " + (box.open ? "is-open" : "is-closed"));
        const head = make("div", "card-head");
        head.append(make("span", "card-label", box.label), make("span", "card-count num", `${index + 1}/${count}`));
        card.append(head);
        if (box.text !== null) {
          card.append(make("p", "card-text" + textSizeClass(box.text), box.text));
          // 答え合わせで見せる、開く前に答えた枠。注記（Wikipedia のみ）はこの枠では出さない
          if (answered && !box.open) card.append(make("span", "card-note", "開く前に答えた枠"));
        } else {
          const bar = make("span", "card-bar");
          bar.setAttribute("aria-hidden", "true");
          card.append(make("span", "card-closed", "まだ見えません"), bar);
        }
        if (index === newlyOpened && !answered) card.classList.add("is-new");
        return card;
      })
    );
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

  // 「次のヒント」は、出題中で、まだ開ける枠があるときだけ出す。全部開いたら「ヒントはすべて開きました」
  function renderHint(view) {
    const question = view.phase === "question";
    const dock = question && view.canOpenNext && view.boxes.length > 1;
    if (!dock) tuckHint();
    els.hintDock.hidden = !dock;
    els.hintsDone.hidden = !(question && !view.canOpenNext && view.boxes.length > 1);
  }

  function renderPlay(options) {
    const opts = options || {};
    const view = Core.view(state);
    const answered = view.phase !== "question";
    renderRing(view, opts.animateRing);
    els.score.textContent = String(view.score);
    els.boxStatus.replaceChildren(boxStatus(view));
    els.barStatus.replaceChildren(boxStatus(view, true));
    renderTabs(view);
    renderCards(view, opts.newlyOpened);
    renderAnswer(view);
    renderHint(view);
    els.choicesTitle.textContent = answered ? "候補（答え合わせ）" : "候補";
    renderChoices(view);
    els.skip.hidden = answered;
    updateFixedHeights();
    return view;
  }

  // ── カルーセルとタブ ─────────────────────────────────

  // いま中央にある枠を変える。タブの aria-current と、タブの行の位置を合わせる
  function setCurrent(index) {
    currentCard = index;
    for (const button of els.tabs.querySelectorAll(".tab")) {
      if (Number(button.dataset.index) === index) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    }
    keepTabVisible(index);
  }

  // いまの枠のタブが見えるよう、タブの行だけを横に動かす（scrollIntoView はページも縦に動くので使わない）
  function keepTabVisible(index) {
    if (els.tabsWrap.hidden) return;
    const button = els.tabs.querySelector(`.tab[data-index="${index}"]`);
    if (!button) return;
    const wrap = els.tabsWrap.getBoundingClientRect();
    const box = button.getBoundingClientRect();
    const margin = 16;
    if (box.left < wrap.left + margin) els.tabsWrap.scrollLeft += box.left - wrap.left - margin;
    else if (box.right > wrap.right - margin) els.tabsWrap.scrollLeft += box.right - wrap.right + margin;
  }

  // その枠のカードを中央へ動かす。入れ物の scrollTo で計算する（.cards は position: relative）
  function scrollCardsTo(index, smooth) {
    const card = els.cards.children[index];
    if (!card) return;
    setCurrent(index);
    const left = card.offsetLeft - (els.cards.clientWidth - card.offsetWidth) / 2;
    els.cards.scrollTo({ left: Math.max(0, left), behavior: smooth && motionAllowed() ? "smooth" : "auto" });
  }

  // スクロールが止まったら、中心に最も近いカードを現在にする
  function settleCards() {
    const cards = els.cards.children;
    if (!cards.length) return;
    const center = els.cards.scrollLeft + els.cards.clientWidth / 2;
    let nearest = 0;
    let distance = Infinity;
    for (let index = 0; index < cards.length; index += 1) {
      const card = cards[index];
      const gap = Math.abs(card.offsetLeft + card.offsetWidth / 2 - center);
      if (gap < distance) {
        nearest = index;
        distance = gap;
      }
    }
    if (nearest !== currentCard) setCurrent(nearest);
  }

  if ("onscrollend" in window) {
    els.cards.addEventListener("scrollend", settleCards);
  } else {
    // scrollend の無い端末は 100ms の間引き
    let settleTimer = null;
    els.cards.addEventListener(
      "scroll",
      () => {
        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(settleCards, 100);
      },
      { passive: true }
    );
  }

  // フォーカスがあるとき ← → で 1 枚ずつ動く
  els.cards.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const last = els.cards.children.length - 1;
    const next = Math.min(last, Math.max(0, currentCard + (event.key === "ArrowRight" ? 1 : -1)));
    if (next !== currentCard) scrollCardsTo(next, true);
  });

  // タブを押すと、その枠のカードが中央へ動く（開く操作ではない。フォーカスは動かさない）
  els.tabs.addEventListener("click", (event) => {
    const button = event.target.closest("button.tab");
    if (!button) return;
    scrollCardsTo(Number(button.dataset.index), true);
  });

  // ── 「次のヒント」（1 回目で全部出る、2 回目で開く） ─────────

  function hintFocusVisible() {
    try {
      return els.nextHint.matches(":focus-visible");
    } catch (error) {
      return false;
    }
  }

  // 端末に合わせて「次のヒント」の形を決め直す（最初と、matchMedia が変わったとき）。
  // PC: 隠さない・1 回で開く・aria-expanded なし・タイマーなし。そのほか: 半分隠した形から 2 回の操作
  function applyHintMode() {
    window.clearTimeout(hintTimer);
    hintTimer = null;
    hintArmed = false;
    if (hintOneStep()) {
      els.nextHint.dataset.mode = "pc";
      els.nextHint.dataset.state = "open";
      els.nextHint.removeAttribute("aria-expanded");
    } else {
      els.nextHint.dataset.mode = "tap";
      els.nextHint.dataset.state = "tucked";
      els.nextHint.setAttribute("aria-expanded", "false");
    }
  }

  function armHint() {
    hintArmed = true;
    els.nextHint.dataset.state = "armed";
    els.nextHint.setAttribute("aria-expanded", "true");
    announce(els.playLive, "次のヒントを開くと点が下がります。もう一度押すと開きます。");
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      hintTimer = null;
      // キーボードで触っているあいだは引っ込めない（フォーカスが外れたとき、または Esc で戻す）
      if (hintFocusVisible()) return;
      tuckHint();
    }, HINT_TUCK_MS);
  }

  // 閉じた形に戻す。問が変わる、答える、スキップする、結果へ進むときは必ず呼ぶ（PC の形はそのまま）
  function tuckHint() {
    window.clearTimeout(hintTimer);
    hintTimer = null;
    hintArmed = false;
    if (hintOneStep()) return;
    els.nextHint.dataset.state = "tucked";
    els.nextHint.setAttribute("aria-expanded", "false");
  }

  applyHintMode();
  if (pcHintMedia) {
    if (typeof pcHintMedia.addEventListener === "function") pcHintMedia.addEventListener("change", applyHintMode);
    else if (typeof pcHintMedia.addListener === "function") pcHintMedia.addListener(applyHintMode);
  }

  els.nextHint.addEventListener("click", () => {
    if (!state || state.phase !== "question") return;
    // PC 以外: 1 回目は出すだけ。state は変えない（点は下がらない）
    if (!hintOneStep() && !hintArmed) {
      armHint();
      return;
    }
    tuckHint();
    const before = state.opened;
    state = Core.openNext(state);
    if (state.opened === before) return;
    const index = state.opened - 1;
    const view = renderPlay({ newlyOpened: index });
    scrollCardsTo(index, true);
    const box = view.boxes[index];
    announce(els.playLive, `${box.label}を開きました。${box.text}`);
    // 全部開いてボタンが消えたら、フォーカスを「ヒントはすべて開きました」へ移す（行き場をなくさない）
    if (!view.canOpenNext) els.hintsDone.focus();
  });

  els.nextHint.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && hintArmed) {
      event.preventDefault();
      tuckHint();
    }
  });

  els.nextHint.addEventListener("blur", () => {
    if (hintArmed) tuckHint();
  });

  // ── 答える ──────────────────────────────────────────

  function finishQuestion(next) {
    tuckHint();
    const questionNumber = state.index + 1;
    state = next;
    const outcome = state.outcomes[state.outcomes.length - 1];
    sendAnswered(questionNumber, outcome.result, state.setting);
    const view = renderPlay();
    const said = [
      `${view.outcome.label}。この問は ${view.outcome.points} 点。`,
      `答えは ${view.outcome.name}（${view.outcome.position}）。`,
    ];
    if (view.outcome.wikiNote) said.push("一部の経歴は Wikipedia のみ（未確認）です。");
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
    if (!state || state.phase !== "answered" || finishing) return;
    state = Core.advance(state);
    if (state.phase === "finished") {
      goToResult();
      return;
    }
    beginQuestion(true);
  });

  // ── 最後の問のあと（紫の板が閉じる） ─────────────────────

  // 板が閉じきったら結果に切り替え、板を開いて外す。動きを減らす設定では板を出さない。
  // 例外が出ても板は必ず外す。計測はここでは送らない（答えた時点で送っている）
  function goToResult() {
    tuckHint();
    if (!motionAllowed()) {
      renderResult();
      return;
    }
    finishing = true;
    els.nextQuestion.disabled = true;
    const curtain = els.curtain;
    const half = curtain.firstElementChild;
    let switched = false;
    let closeTimer = null;
    const onEnd = (event) => {
      if (event.target === half) afterClose();
    };
    function afterClose() {
      if (switched) return;
      switched = true;
      window.clearTimeout(closeTimer);
      curtain.removeEventListener("transitionend", onEnd);
      try {
        renderResult();
      } finally {
        openCurtain();
      }
    }
    curtain.hidden = false;
    void curtain.offsetWidth; // 開いた位置をいったん描いてから閉じる
    curtain.addEventListener("transitionend", onEnd);
    closeTimer = window.setTimeout(afterClose, 700);
    curtain.classList.add("is-closed");
  }

  function openCurtain() {
    const curtain = els.curtain;
    const half = curtain.firstElementChild;
    let done = false;
    let openTimer = null;
    const onEnd = (event) => {
      if (event.target === half) cleanup();
    };
    function cleanup() {
      if (done) return;
      done = true;
      window.clearTimeout(openTimer);
      curtain.removeEventListener("transitionend", onEnd);
      curtain.hidden = true;
      curtain.classList.remove("is-opening", "is-closed");
      finishing = false;
      els.nextQuestion.disabled = false;
    }
    try {
      curtain.addEventListener("transitionend", onEnd);
      openTimer = window.setTimeout(cleanup, 600);
      curtain.classList.add("is-opening");
      curtain.classList.remove("is-closed");
    } catch (error) {
      cleanup();
    }
  }

  // ── 結果 ────────────────────────────────────────────

  // 正誤の印（2026-12-06）。字ではなく SVG の形で描く: 正解は塗りの丸、不正解とスキップは ×。色だけにしない
  const SVG_NS = "http://www.w3.org/2000/svg";
  function resultMark(result) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "result-mark");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    let shape;
    if (result === "correct") {
      shape = document.createElementNS(SVG_NS, "circle");
      shape.setAttribute("cx", "10");
      shape.setAttribute("cy", "10");
      shape.setAttribute("r", "8");
    } else {
      shape = document.createElementNS(SVG_NS, "path");
      shape.setAttribute("d", "M5 5 L15 15 M15 5 L5 15");
    }
    svg.append(shape);
    return svg;
  }
  let xPostLink = ""; // いまの結果の X の投稿画面（Core.shareLinks と同じ）

  function renderResult() {
    const summary = Core.summary(state);
    const text = Core.shareText(summary, state.setting);
    const links = Core.shareLinks(text);
    // 満点は問数 × 10（10 人未満の設定では 100 より小さい）
    const max = summary.total * Core.MAX_POINTS;
    shareText = text;
    xPostLink = links.x;
    resetShareImage();

    els.resultSetting.textContent = Core.settingLabel(state.setting);
    els.resultScore.textContent = String(summary.score);
    els.resultMax.textContent = String(max);
    const ratio = max > 0 ? summary.score / max : 0;
    els.resultArc.setAttribute(
      "stroke-dasharray",
      `${(RESULT_RING_LENGTH * ratio).toFixed(2)} ${RESULT_RING_LENGTH.toFixed(2)}`
    );
    els.resultCorrect.replaceChildren(num(summary.correct), " 問正解 / ", num(summary.total), " 問");
    els.resultRows.replaceChildren(
      ...summary.rows.map((row) => {
        const item = make("li", "result-row is-" + row.result);
        const no = make("span", "result-no");
        no.append(num(row.number), " 問");
        const mark = resultMark(row.result);
        const points = make("span", "result-points");
        points.append(num(row.points), " 点");
        item.append(no, mark, make("span", "result-name", row.name), make("span", "result-text", row.text), points);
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

  // ── 結果の画像（ブラウザの中で作る。どこへも送らない） ─────────

  let imageToken = 0; // 結果が変わったら増やす。古い結果の画像が後から届いても使わない
  let imageMode = "native"; // "native"（navigator.share でファイルを渡す）か "x"（保存して X を開く）

  // いまの結果の画像を捨てる（Blob の URL を返す）
  function resetShareImage() {
    imageToken += 1;
    imageJob = null;
    if (shareImage) URL.revokeObjectURL(shareImage.url);
    shareImage = null;
    els.image.hidden = true;
    els.image.removeAttribute("src");
    els.image.alt = "";
    els.imageStatus.textContent = "";
    setImageButtons(false);
  }

  function setImageButtons(enabled) {
    els.imageShare.disabled = !enabled;
    els.imageDownload.disabled = !enabled;
  }

  // ファイルを共有できる端末か（スマホ、Safari、一部の Chrome）
  function canShareFile(file) {
    try {
      return (
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      );
    } catch (error) {
      return false;
    }
  }

  // 結果の画像を作る。1 回の結果に 1 つだけ作って持っておく
  function buildShareImage() {
    if (shareImage) return Promise.resolve(shareImage);
    if (imageJob) return imageJob;
    const maker = window.CareerQuizShareImage;
    if (!maker || typeof maker.render !== "function") return Promise.reject(new Error("画像の部品が無い"));
    const token = imageToken;
    const summary = Core.summary(state);
    const job = Promise.resolve()
      .then(() =>
        maker.render({
          summary,
          settingLabel: Core.settingLabel(state.setting),
          name: Core.NAME,
          subtitle: Core.SUBTITLE,
          hashtag: Core.HASHTAG,
          url: Core.PAGE_URL,
        })
      )
      .then((blob) => {
        if (token !== imageToken) return null;
        const file = new File([blob], IMAGE_FILE_NAME, { type: "image/png" });
        shareImage = { blob, file, url: URL.createObjectURL(blob), summary };
        return shareImage;
      });
    imageJob = job;
    job.then(
      () => {
        if (imageJob === job) imageJob = null;
      },
      () => {
        if (imageJob === job) imageJob = null;
      }
    );
    return job;
  }

  function showShareImage(image) {
    els.image.src = image.url;
    // 選手の名前は入れない（画像の中の名前は、画面の結果の行で読める）
    els.image.alt = `結果の画像。${image.summary.score} 点、${image.summary.correct} 問正解 / ${image.summary.total} 問`;
    els.image.hidden = false;
    const focusAt = document.activeElement;
    if (focusImageWhenReady && els.dialog.open && (focusAt === els.imageClose || !els.dialog.contains(focusAt))) {
      els.image.focus();
    }
    focusImageWhenReady = false;
    imageMode = canShareFile(image.file) ? "native" : "x";
    els.imageShare.textContent = imageMode === "native" ? "この画像をシェア" : "画像を保存して X で投稿";
    els.imageXNote.hidden = imageMode === "native";
    els.imageStatus.textContent = "";
    setImageButtons(true);
  }

  function prepareShareImage() {
    if (shareImage) {
      showShareImage(shareImage);
      return;
    }
    setImageButtons(false);
    els.imageStatus.textContent = "画像を作っています…";
    const token = imageToken;
    buildShareImage().then(
      (image) => {
        if (image && token === imageToken) showShareImage(image);
      },
      () => {
        if (token !== imageToken) return;
        els.imageStatus.textContent = "画像を作れませんでした。下の文章のシェアを使ってください。";
      }
    );
  }

  els.shareImageOpen.addEventListener("click", () => {
    if (!state || state.phase !== "finished") return;
    // 「長押しで保存」はタッチの端末だけに出す（マウスの端末は「画像をダウンロード」で保存する）
    els.imageNote.hidden = !(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    els.dialog.showModal();
    // 題（見出し）は置かない。ダイアログの名前は aria-label「結果の画像」。フォーカスは画像に置く。
    // 画像を作っている間は「閉じる」にあり、出来たところで画像へ移す
    focusImageWhenReady = true;
    prepareShareImage();
    if (!els.image.hidden) {
      focusImageWhenReady = false;
      els.image.focus();
    }
  });

  function downloadImage() {
    const link = document.createElement("a");
    link.href = shareImage.url;
    link.download = IMAGE_FILE_NAME;
    document.body.append(link);
    link.click();
    link.remove();
  }

  // X の投稿画面が新しいタブで開かない（ブロックされた）ときのためのリンク
  function showXFallback() {
    const link = make("a", "", "X の投稿画面が開かないときはこちら");
    link.href = xPostLink;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.append(make("span", "visually-hidden", "（新しいタブで開きます）"));
    els.imageStatus.replaceChildren("画像を保存しました。", link);
  }

  els.imageShare.addEventListener("click", () => {
    if (!shareImage) return;
    if (imageMode === "native") {
      // iOS の Safari はクリックのあとに非同期の処理を挟むと共有を許さないことがある。
      // だから画像は先に作っておき、ここでは await を挟まずに呼ぶ
      let sharing;
      try {
        sharing = navigator.share({ files: [shareImage.file], text: shareText });
      } catch (error) {
        sharing = Promise.reject(error);
      }
      sendShare("native");
      Promise.resolve(sharing).then(
        () => {},
        (error) => {
          if (error && error.name === "AbortError") return; // 取り消し
          els.imageStatus.textContent = "共有できませんでした。画像をダウンロードして投稿してください。";
        }
      );
      return;
    }
    // ファイルを共有できない端末（PC など）: 同じクリックの中で、保存して X の投稿画面を開く
    downloadImage();
    sendShare("x");
    window.open(xPostLink, "_blank", "noopener,noreferrer");
    showXFallback();
  });

  // ダウンロードは計測しない（受け口に種類が無い）
  els.imageDownload.addEventListener("click", () => {
    if (!shareImage) return;
    downloadImage();
    els.imageStatus.textContent = "画像をダウンロードしました。";
  });

  els.imageClose.addEventListener("click", () => els.dialog.close());

  // Esc でも閉じる（dialog の既定）。閉じたら、開いたボタンへフォーカスを戻す
  els.dialog.addEventListener("close", () => {
    focusImageWhenReady = false;
    if (!els.result.hidden) els.shareImageOpen.focus();
  });

  // もう一度遊ぶ。設定の面に戻る（選んでいた設定はそのまま）。新しい回なので runId を 1 増やす
  els.again.addEventListener("click", () => {
    nextRunId();
    resetShareImage();
    shareText = "";
    xPostLink = "";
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
      renderPlayerList();
    })
    .catch(() => {
      fail("選手のデータを読み込めませんでした。通信を確かめて、ページを読み込み直してください。");
    });
})();
