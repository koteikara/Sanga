// Career Path SANGA（サンガ選手の経歴クイズ）の画面（career-quiz.html）。
//
// 規則（出題、枠、四択、得点、選手の情報、称号、シェア文）は career-quiz-core.js、計測の送信は quiz-events.js、
// 結果の画像を描くのは career-quiz-share-image.js。
// このファイルが持つのは、画面の切り替え、ボタンの操作、経歴の縦の一覧（次に開く行がボタン）、固定バー
// （進行のリング・合計点・四択の欄の開け閉め）、答え合わせと結果の経歴、紫の板、結果の画像のモーダル、
// フォーカスと読み上げ、数字キー、計測の呼び出しだけ。
//
// ブラウザには何も保存しない（Cookie も、ブラウザの保存領域も使わない）。
// URL のクエリやハッシュも読み書きしない。設定や途中経過は、リロードすれば最初に戻る。
// 結果の画像は Blob の URL としてメモリに置くだけで、結果の面を離れるときに捨てる。
// 見た目の決まりは docs/design/career-sanga-DESIGN.md、挙動は docs/career-quiz.md。
(function () {
  "use strict";

  const Core = window.CareerQuizCore;
  const DATA_URL = "data/career-quiz.json?v=feaef2ac";

  // runId はページを開いてからの回の番号。メモリ上の変数だけで持ち、保存しない。
  // 最初は 1。最初の「はじめる」では増やさず、結果から「同じ設定でもう一度」「設定を変える」を押すたびに 1 増やす。
  // 10000 は 2026-12-05 の確かめの1行に使った番号で、集計の SQL は 10000 未満だけを数える。
  // だから 10000 は付けない。9999 の次に行きそうなら、増やさずに、それからの回は送らない。
  const RUN_ID_RESERVED = 10000;
  let runId = 1;
  let runIdUsable = true;

  // PC の 2 列（経歴を左、固定バーを右の列）。この条件は CSS の @media (min-width: 960px) と合わせる
  const WIDE_QUERY = "(min-width: 960px)";
  // マウスなど細かく指せる端末。次に開く行の文（クリック / タップ）だけに使う
  const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";
  // 進行のリング（半径 17）と結果のリング（半径 66）の円周。弧は stroke-dasharray で描く
  const RING_LENGTH = 2 * Math.PI * 17;
  const RESULT_RING_LENGTH = 2 * Math.PI * 66;
  // 合計点を数え上げる時間（動きを減らす設定では数え上げない）
  const COUNT_UP_MS = 500;
  // 新しい問の経歴の行を、学校からプロへ 1 行ずつ出す間（2026-12-06 Kou「3つとも入れて」）。
  // 行の多い問は、最後の行が出はじめるまでをこの長さに収めるよう間を詰める
  const ROW_STEP_MS = 150;
  const ROW_STAGGER_MAX_MS = 1050;
  // 結果の点の数え上げと弧、行の流れを始めるまでの間（紫の板が開きはじめてから）
  const RESULT_MOTION_DELAY_MS = 200;
  // 結果の画像のファイル名
  const IMAGE_FILE_NAME = "career-path-sanga-result.png";
  // 初期の対象
  const DEFAULT_TARGET = "all";

  // 動きを減らす設定。CSS は media query と <html data-motion="off"> で止め、JS（スクロール、数え上げ、紫の板）はこれで見る。
  // data-motion は背景のネビュラが読む index-motion.js が入れる（入口で選んだ動きの設定。このページは書かない）
  const reducedMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const motionAllowed = () =>
    !(reducedMotion && reducedMotion.matches) && document.documentElement.getAttribute("data-motion") !== "off";
  const wideMedia = window.matchMedia ? window.matchMedia(WIDE_QUERY) : null;
  const isWide = () => Boolean(wideMedia && wideMedia.matches);
  const finePointer = () => Boolean(window.matchMedia && window.matchMedia(FINE_POINTER_QUERY).matches);

  const $ = (id) => document.getElementById(id);
  const els = {
    setup: $("setup"),
    setupTitle: $("setup-title"),
    form: $("setup-form"),
    targetOptions: $("target-options"),
    quickSetting: $("quick-setting"),
    quickStart: $("quick-start"),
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
    career: $("career"),
    answer: $("answer"),
    answerTitle: $("answer-title"),
    answerPoints: $("answer-points"),
    answerPeople: $("answer-people"),
    wikiMarkNote: $("wiki-mark-note"),
    nextQuestion: $("next-question"),
    playLive: $("play-live"),

    playBar: $("play-bar"),
    choicesToggle: $("choices-toggle"),
    choicesToggleText: $("choices-toggle-text"),
    choicesArea: $("choices-area"),
    ring: $("progress-ring"),
    ringArc: $("progress-arc"),
    number: $("progress-number"),
    total: $("progress-total"),
    score: $("progress-score"),
    gain: $("progress-gain"),
    barNow: $("bar-now"),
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
    resultRank: $("result-rank"),
    againSame: $("again-same"),
    againSetup: $("again-setup"),
    resultRows: $("result-rows"),
    wikiNote: $("wiki-note"),
    shareImageOpen: $("share-image-open"),
    shareText: $("share-text"),
    shareCopy: $("share-copy"),
    shareX: $("share-x"),
    shareLine: $("share-line"),
    shareNative: $("share-native"),
    shareStatus: $("share-status"),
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
  let chosenTarget = DEFAULT_TARGET; // 選んでいる対象（ヒントを変えても持ち越す）

  // 出題の画面の状態（どれもメモリだけ）
  let choicesCollapsed = false; // 四択の欄を畳んでいるか（次の問で開き直す）
  let scoreShown = 0; // 固定バーに出している合計点（数え上げの途中の値）
  let countUpFrame = 0; // 数え上げの requestAnimationFrame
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

  // 下の固定バーの高さ（上に出ている「候補を隠す」のつまみを含む）を :root に入れる。
  // フォーカスやスクロールの先がバーの下に隠れないよう、scroll-padding-bottom が使う。
  // PC の 2 列では、バーは右の列にあって下を覆わないので 0
  function updateFixedHeights() {
    const root = document.documentElement.style;
    let height = 0;
    if (!els.playBar.hidden && !isWide()) {
      height = els.playBar.offsetHeight + (els.choicesToggle.offsetParent ? els.choicesToggle.offsetHeight : 0);
    }
    root.setProperty("--bar-h", height + "px");
  }

  if (typeof window.ResizeObserver === "function") {
    new window.ResizeObserver(updateFixedHeights).observe(els.playBar);
  }
  window.addEventListener("resize", updateFixedHeights);
  if (wideMedia) {
    if (typeof wideMedia.addEventListener === "function") wideMedia.addEventListener("change", updateFixedHeights);
    else if (typeof wideMedia.addListener === "function") wideMedia.addListener(updateFixedHeights);
  }

  // 画面を切り替える。出す面に入場の動きを付ける（動きを減らす設定では CSS が止める）。
  // 固定バーは出題の間だけ出す。出題の間はフッター（非公式の一文を含む）と副題を隠し、題を 1 行に縮める（CSS の body.is-playing）。
  // 結果の面も副題を隠す（body.is-result。2026-12-06）
  function show(section) {
    for (const node of [els.setup, els.play, els.result]) {
      const visible = node === section;
      node.hidden = !visible;
      node.classList.toggle("is-entering", visible);
    }
    const playing = section === els.play;
    els.playBar.hidden = !playing;
    document.body.classList.toggle("is-playing", playing);
    document.body.classList.toggle("is-result", section === els.result);
    updateFixedHeights();
  }

  // 面の先頭へスクロールしてからフォーカスする。位置は offsetTop で測る
  // （入場の動きの transform がかかっている間に scrollIntoView で測ると、その分ずれるため）
  function focusAt(node, scrollTarget) {
    let top = 0;
    for (let target = scrollTarget || node; target; target = target.offsetParent) top += target.offsetTop;
    window.scrollTo(0, Math.max(0, top - 8));
    node.focus({ preventScroll: true });
  }

  // ── 計測 ────────────────────────────────────────────
  // ヘルパー（quiz-events.js）があるときだけ呼ぶ。本番のホスト以外ではヘルパーが何も送らない。
  // 失敗してもクイズを止めない。送るのは仕様の欄だけ（選手の名前・ID、枠の数、点数は送らない）。
  // 難易度（difficulty）は 2026-12-06 になくしたので送らない（受け口では任意の欄のまま）

  function events() {
    const helper = window.SangaQuizEvents;
    return helper && typeof helper === "object" ? helper : null;
  }

  function sendAnswered(questionNumber, result) {
    const helper = events();
    if (!helper || typeof helper.answered !== "function" || !runIdUsable) return;
    try {
      helper.answered({ quiz: Core.QUIZ_ID, runId, q: questionNumber, result });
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
    return { mode: checkedValue("mode"), target: chosenTarget };
  }

  function poolSentence(info) {
    const sentence = document.createDocumentFragment();
    if (info.size < Core.MAX_QUESTIONS) {
      sentence.append("この設定は", num(info.size), "人。", num(info.questions), "問で終わります。");
    } else {
      sentence.append("この設定で出る選手は", num(info.size), "人。1回", num(info.questions), "問です。");
    }
    return sentence;
  }

  // 対象の選択肢（2026/2027シーズンのチーム・年代 8 つ・全員）。人数はいまのヒントで数える。
  // 4 人に満たない（四択が作れない）対象は、無効にして理由を書く。選んでいた対象が選べなければ全員に戻す
  function renderTargets() {
    const mode = checkedValue("mode");
    const entries = Core.targetOptions().map((option) => ({
      option,
      info: players ? Core.poolInfo(players, { mode, target: option.value }) : null,
    }));
    const playable = (entry) => !entry.info || entry.info.playable;
    if (!entries.some((entry) => entry.option.value === chosenTarget && playable(entry))) {
      const fallback = entries.find((entry) => entry.option.value === DEFAULT_TARGET && playable(entry)) || entries.find(playable);
      chosenTarget = fallback ? fallback.option.value : DEFAULT_TARGET;
    }
    els.targetOptions.replaceChildren(
      ...entries.map(({ option, info }) => {
        const label = make("label", "option target-option" + (option.era ? "" : " is-wide"));
        const input = make("input");
        input.type = "radio";
        input.name = "target";
        input.value = option.value;
        input.checked = option.value === chosenTarget;
        const text = make("span", "option-label", option.label);
        label.append(input, text);
        if (info) {
          const count = make("span", "option-count");
          count.append(num(info.size), "人");
          label.append(count);
          if (!info.playable) {
            input.disabled = true;
            text.append(make("span", "option-reason", "4人に満たないため選べません"));
          }
        }
        return label;
      })
    );
  }

  function renderPool() {
    if (!players) {
      els.pool.replaceChildren();
      els.quickSetting.textContent = "";
      els.start.disabled = true;
      els.quickStart.disabled = true;
      return;
    }
    const setting = currentSetting();
    const info = Core.poolInfo(players, setting);
    const quick = make("span", "quick-label", "いまの設定: ");
    els.quickSetting.replaceChildren(quick, Core.settingLabel(setting), "（", num(info.size), "人）");
    if (info.playable) {
      els.pool.replaceChildren(poolSentence(info));
    } else {
      els.pool.textContent = `この設定は出題できる選手が${info.size}人で、四択が作れないため遊べません。ヒントか対象を変えてください。`;
    }
    els.start.disabled = !info.playable;
    els.quickStart.disabled = !info.playable;
    updatePlayerList();
  }

  function renderSetup() {
    renderTargets();
    renderPool();
  }

  // 掲載選手の一覧（設定の面にだけ置く。出題・結果の面では、面ごと隠れる）。
  // 載せるのは、どれかのヒントで出題できる選手（eligible.school || eligible.pro || eligible.schoolAndPro。プロのみで出せる人は pro に、pro の人は schoolAndPro に含まれる）。
  // 2026/2027シーズンのチーム → OB の順に、それぞれデータの並び（id の順）のまま名前だけを並べる。
  // 同じ名前の選手がいても両方載せる（いまのデータにはいない）。名前は textContent で入れる（HTML として解釈させない）。
  // 読みのデータは無いので、かなを推測して足さない。名前をコンソールに出さない。
  // いまの設定で出ない人は、薄い字にして「出ません」と添える（色だけに頼らない。読み上げでは「この設定では出ません」。
  // 2026-12-06 Kou の案C）。設定を変えるたびに、renderPool() から updatePlayerList() で付け直す。
  let listed = []; // 一覧に載せる選手（データの並び）
  const listItems = new Map(); // 選手の id → 一覧の <li>
  const listGroups = []; // { group, title } 組の名前の <p>

  function renderPlayerList() {
    listed = players.filter((player) => player.eligible.school || player.eligible.pro || player.eligible.schoolAndPro === true);
    listItems.clear();
    listGroups.length = 0;
    const groups = [
      { group: "now", label: Core.LABELS.group.now },
      { group: "ob", label: Core.LABELS.group.ob },
    ];
    const parts = [make("p", "list-legend", "薄い字で「出ません」と付いた選手は、いまの設定では出ません。")];
    for (const { group, label } of groups) {
      const members = listed.filter((player) => player.group === group);
      if (members.length === 0) continue;
      const title = make("p", "list-group");
      listGroups.push({ group, label, title });
      const names = make("ul", "names");
      names.append(
        ...members.map((player) => {
          const item = make("li", null, player.name);
          listItems.set(player.id, item);
          return item;
        })
      );
      parts.push(title, names);
    }
    els.playerListGroups.replaceChildren(...parts);
    els.playerList.hidden = false;
    updatePlayerList();
  }

  function outMark() {
    const mark = make("span", "list-out");
    mark.append(make("span", "visually-hidden", "この設定では"), "出ません");
    return mark;
  }

  function updatePlayerList() {
    if (!players || listItems.size === 0) return;
    const inSetting = new Set(Core.pool(players, currentSetting()).map((player) => player.id));
    for (const player of listed) {
      const item = listItems.get(player.id);
      const out = !inSetting.has(player.id);
      item.classList.toggle("is-out", out);
      const mark = item.querySelector(".list-out");
      if (out && !mark) item.append(outMark());
      if (!out && mark) mark.remove();
    }
    const shown = listed.filter((player) => inSetting.has(player.id)).length;
    els.playerListSummary.replaceChildren("掲載選手の一覧（", num(listed.length), "人。この設定で出るのは", num(shown), "人）");
    for (const { group, label, title } of listGroups) {
      const members = listed.filter((player) => player.group === group);
      const shownInGroup = members.filter((player) => inSetting.has(player.id)).length;
      title.replaceChildren(label, "（", num(members.length), "人。この設定で出るのは", num(shownInGroup), "人）");
    }
  }

  els.form.addEventListener("change", (event) => {
    if (!Core) return;
    if (event.target.name === "target") {
      chosenTarget = event.target.value;
      renderPool();
      return;
    }
    renderSetup();
  });

  // ── 出題を始める ─────────────────────────────────────

  function startRun(setting) {
    const started = Core.start(players, setting);
    if (!started) {
      show(els.setup);
      els.status.textContent = "この設定では問題を作れませんでした。設定を変えてください。";
      els.status.classList.add("is-error");
      return;
    }
    state = started;
    els.playSetting.textContent = Core.settingLabel(state.setting);
    setScore(0, 0);
    show(els.play);
    beginQuestion(false);
  }

  // 上の「この設定ではじめる」も、下の「はじめる」も、このフォームを送る
  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!players || els.start.disabled) return;
    startRun(currentSetting());
  });

  // 新しい問を出す。四択の欄は開いた状態に戻す。フォーカスは問の見出し
  function beginQuestion(animateRing) {
    // 前の問の読み上げ（答えの結果、開いた枠）を残さない（N1、2026-12-06）
    els.playLive.textContent = "";
    els.gain.hidden = true;
    setCollapsed(false);
    renderPlay({ newlyOpened: -1, animateRing, cascade: motionAllowed() });
    focusAt(els.questionTitle, els.play);
  }

  // ── 出題の描画 ──────────────────────────────────────

  // 進行のリング。弧は「答えた問の数 ÷ 問数」（UX 改善リスト 19。10 問目の出題中に一周しない）。
  // 真ん中の数字はいまの問の番号。次の問へ進むときだけ伸ばして数字を入れ替える
  function renderRing(view, animate) {
    const changed = els.number.textContent !== String(view.number) || els.total.textContent !== String(view.total);
    const moving = Boolean(animate) && changed && motionAllowed();
    const ratio = view.total > 0 ? view.answered / view.total : 0;
    els.ring.classList.toggle("is-still", !moving);
    els.ringArc.setAttribute("stroke-dasharray", `${(RING_LENGTH * ratio).toFixed(2)} ${RING_LENGTH.toFixed(2)}`);
    els.number.textContent = String(view.number);
    els.total.textContent = String(view.total);
    if (moving) {
      els.number.classList.remove("is-in");
      void els.number.offsetWidth; // 同じクラスでもう一度動かすため、いったん描く
      els.number.classList.add("is-in");
    }
    els.ring.setAttribute("aria-valuemax", String(view.total));
    els.ring.setAttribute("aria-valuenow", String(view.answered));
    els.ring.setAttribute("aria-valuetext", `${view.total}問中${view.number}問目`);
  }

  // 合計点。正解で増えたときは、横に「+8」を出して数字を数え上げる（動きを減らす設定では、すぐ最後の数）。
  // UX 改善リスト 22
  function setScore(value, gained) {
    window.cancelAnimationFrame(countUpFrame);
    const from = scoreShown;
    scoreShown = value;
    if (gained > 0) {
      els.gain.textContent = "+" + gained;
      els.gain.hidden = false;
      els.gain.classList.remove("is-pop");
      void els.gain.offsetWidth;
      els.gain.classList.add("is-pop");
    }
    if (!(gained > 0) || !motionAllowed() || typeof window.requestAnimationFrame !== "function") {
      els.score.textContent = String(value);
      return;
    }
    const startedAt = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - startedAt) / COUNT_UP_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      els.score.textContent = String(Math.round(from + (value - from) * eased));
      if (t < 1) countUpFrame = window.requestAnimationFrame(step);
    };
    countUpFrame = window.requestAnimationFrame(step);
  }

  // 1 つ開くと何点下がるか。点は開いた数だけで決まるので、どの行を開いても同じ。開ける行が無ければ null。
  // 下がる点は枠の数で変わる（2 枠なら 5 点、枠の多い問では 1〜2 点。下がらない枠もある）
  function openCostText(view) {
    if (!view.canOpen) return null;
    const cost = view.points - view.nextPoints;
    return cost > 0 ? `1つ開くと−${cost}点` : "1つ開いても点は同じ";
  }

  // 読み上げ用の「開いた枠 2/14。いま当てると 8 点。1つ開くと−1点」と、固定バーの「いま当てると 8 点」「1つ開くと−1点」。
  // 開いたときに下がる点は、各行には書かず、ここ 1 か所にまとめる（2026-12-06 Kou）
  function renderStatus(view) {
    const count = view.boxes.length;
    let said = `開いた枠${view.opened}/${count}`;
    if (view.phase === "question") said += `。いま当てると${view.points}点`;
    const cost = view.phase === "question" ? openCostText(view) : null;
    if (cost) said += `。${cost}`;
    els.boxStatus.textContent = said;
    if (view.phase === "question") {
      const now = make("span", "bar-now-main");
      now.append(make("span", "bar-now-label", "いま当てると"), num(view.points), "点");
      els.barNow.replaceChildren(now);
      if (cost) els.barNow.append(make("span", "bar-now-cost", cost));
    } else {
      els.barNow.replaceChildren(make("span", "bar-now-label", view.outcome.label), num(view.outcome.points), "点");
    }
  }

  // 公式で確かめていない経歴の印（「＊」。データのキーは wikiOnly / proWikiOnly）。答えたあとの経歴にだけ付ける（UX 改善リスト 12）
  function wikiMark() {
    const mark = make("span", "wiki-mark");
    mark.append(make("span", null, "＊"));
    mark.firstChild.setAttribute("aria-hidden", "true");
    mark.append(make("span", "visually-hidden", "（公式で確かめていない経歴）"));
    return mark;
  }

  // 長い経歴の文（クラブ→クラブ（学校）など。いまのデータで最長 43 字）は字を小さくする
  function textSizeClass(text) {
    const length = Array.from(text).length;
    if (length >= 34) return " is-longer";
    if (length >= 25) return " is-long";
    return "";
  }

  // 経歴の縦の一覧（古い順。1 枠 1 行）。UX 改善リスト 1。
  // 開いた行はラベルと中身。まだ開いていない行は、どれも行全体が 1 つのボタンで「タップで開く」（PC は「クリックで開く」）。
  // どの行からでも開ける（2026-12-06 Kou「任意の行から開ける形に」。それまでは古い順に次の 1 行だけ）。
  // ボタンは aria-expanded="false" で閉じていることを伝える。開いた行はボタンでなくなる（閉じ直しはできない）。
  // 閉じた枠の中身は DOM に出さない。
  // 値のある学校段どうしの間の空いた段は、薄く「記録なし」（枠ではない。UX 改善リスト 20）。
  // cascade のとき（新しい問を出すとき）は、行を上から 1 行ずつ出す。間は CSS の --i と --row-step
  function renderCareer(view, newlyOpened, cascade) {
    const answered = view.phase !== "question";
    const verb = finePointer() ? "クリックで開く" : "タップで開く";
    const items = [];
    view.boxes.forEach((box, index) => {
      for (const gap of box.gapsBefore) {
        const row = make("li", "row is-gap");
        row.append(make("span", "row-label", gap), make("span", "row-text", "記録なし"));
        items.push(row);
      }
      if (box.text !== null) {
        const row = make("li", "row is-open" + (answered && !box.open ? " is-revealed" : ""));
        row.dataset.index = String(index);
        row.tabIndex = -1;
        const text = make("span", "row-text" + textSizeClass(box.text), box.text);
        if (answered && box.wikiOnly) text.append(wikiMark());
        row.append(make("span", "row-label", box.label), text);
        // 答え合わせで見せる、開く前に答えた枠
        if (answered && !box.open) row.append(make("span", "row-note", "開く前に答えた枠"));
        if (index === newlyOpened && !answered) row.classList.add("is-new");
        items.push(row);
        return;
      }
      const row = make("li", "row is-closed");
      const button = make("button", "row-open");
      button.type = "button";
      button.dataset.index = String(index);
      button.setAttribute("aria-expanded", "false");
      button.append(make("span", "row-label", box.label), make("span", "row-open-verb", verb));
      row.append(button);
      items.push(row);
    });
    if (cascade) {
      const step =
        items.length > 1 ? Math.min(ROW_STEP_MS, Math.floor(ROW_STAGGER_MAX_MS / (items.length - 1))) : ROW_STEP_MS;
      els.career.style.setProperty("--row-step", step + "ms");
      items.forEach((row, order) => {
        row.classList.add("is-cascade");
        row.style.setProperty("--i", String(order));
      });
    }
    els.career.replaceChildren(...items);
  }

  // justAnswered のとき（答えた直後の 1 回）は、選んだボタンだけを動かす。正解は紫の輪と一緒に弾み、不正解は左右に揺れる
  function renderChoices(view, justAnswered) {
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
            if (justAnswered && outcome.chosenId === choice.id) button.classList.add("is-bounce");
          } else if (outcome.chosenId === choice.id) {
            button.classList.add("is-wrong-pick");
            button.append(make("span", "choice-mark", "あなたの答え"));
            if (justAnswered) button.classList.add("is-shake");
          }
        }
        item.append(button);
        return item;
      })
    );
  }

  // 選手の情報（答え合わせと結果の行で使う）。名前・ポジション・国籍・京都の在籍年と、学校段とプロの全部の経歴。
  // 京都（サンガ）の枠を強調し、Wikipedia のみの枠に「＊」を付ける。UX 改善リスト 4
  function personCard(profile, role, kind) {
    const card = make("div", "person is-" + kind);
    card.append(make("p", "person-role", role));
    const name = make("p", "person-name");
    name.append(make("strong", null, profile.name), `（${profile.position}）`);
    card.append(name);
    const meta = [];
    if (profile.nationality) meta.push("国籍 " + profile.nationality);
    if (profile.kyotoYears) meta.push("京都 " + Core.yearsText(profile.kyotoYears));
    if (meta.length) card.append(make("p", "person-meta", meta.join("　")));
    if (profile.career.length) {
      const list = make("ol", "person-career");
      for (const box of profile.career) {
        const item = make("li", box.home ? "is-home" : null);
        const text = make("span", "person-text", box.text);
        if (box.wikiOnly) text.append(wikiMark());
        item.append(make("span", "person-label", box.label), text);
        list.append(item);
      }
      card.append(list);
    } else {
      card.append(make("p", "person-meta", "経歴の記録はありません"));
    }
    return card;
  }

  function hasWikiMark(profile) {
    return Boolean(profile && profile.career.some((box) => box.wikiOnly));
  }

  // justAnswered のとき（答えた直後の 1 回）は、答え合わせの札「正解」「不正解」も動かす。
  // 答えると画面がこのカードへ移るので、目が行く所で正誤が分かるように（2026-12-06 Kou「正解、不正解のアニメーションが感じられない」）。
  // 札の要素は問ごとに使い回すので、クラスを外して描き直させてから付け直す（同じ動きを毎回はじめから）
  function renderAnswer(view, justAnswered) {
    const outcome = view.outcome;
    els.answer.hidden = !outcome;
    els.answerTitle.classList.remove("is-pop", "is-shake");
    if (!outcome) return;
    els.answer.classList.remove("is-correct", "is-incorrect", "is-skip");
    els.answer.classList.add("is-" + outcome.result);
    els.answerTitle.textContent = outcome.label;
    if (justAnswered && (outcome.result === "correct" || outcome.result === "incorrect")) {
      void els.answerTitle.offsetWidth;
      els.answerTitle.classList.add(outcome.result === "correct" ? "is-pop" : "is-shake");
    }
    els.answerPoints.textContent = String(outcome.points);
    const people = [];
    if (outcome.profile) people.push(personCard(outcome.profile, "答え", "answer"));
    if (outcome.chosen) people.push(personCard(outcome.chosen, "あなたの答え", "chosen"));
    els.answerPeople.replaceChildren(...people);
    els.answerPeople.classList.toggle("is-pair", people.length > 1);
    const marked = view.boxes.some((box) => box.wikiOnly) || hasWikiMark(outcome.profile) || hasWikiMark(outcome.chosen);
    els.wikiMarkNote.hidden = !marked;
    els.nextQuestion.textContent = view.isLast ? "結果を見る" : "次の問題へ";
  }

  function renderPlay(options) {
    const opts = options || {};
    const view = Core.view(state);
    const answered = view.phase !== "question";
    renderRing(view, opts.animateRing);
    renderStatus(view);
    renderCareer(view, opts.newlyOpened, opts.cascade);
    renderAnswer(view, opts.justAnswered);
    els.choicesTitle.textContent = answered ? "候補（答え合わせ）" : "候補";
    renderChoices(view, opts.justAnswered);
    els.skip.hidden = answered;
    updateFixedHeights();
    return view;
  }

  // ── 四択の欄の開け閉め（スマホ。初期は開いたまま。UX 改善リスト 9） ─────────

  function setCollapsed(collapsed) {
    choicesCollapsed = collapsed;
    els.playBar.classList.toggle("is-collapsed", collapsed);
    els.choicesArea.hidden = collapsed;
    els.choicesToggle.setAttribute("aria-expanded", String(!collapsed));
    els.choicesToggleText.textContent = collapsed ? "候補を出す" : "候補を隠す";
    updateFixedHeights();
  }

  // 押したあともフォーカスはこのボタンに残す（描き直さない）
  els.choicesToggle.addEventListener("click", () => setCollapsed(!choicesCollapsed));

  // ── 枠を開く（一覧の中の、まだ開いていない行のボタン。どれからでも） ────────────

  els.career.addEventListener("click", (event) => {
    const button = event.target.closest("button.row-open");
    if (!button || !state || state.phase !== "question") return;
    const index = Number(button.dataset.index);
    const next = Core.openBox(state, index);
    if (next === state) return;
    state = next;
    const view = renderPlay({ newlyOpened: index });
    const box = view.boxes[index];
    const cost = openCostText(view);
    announce(els.playLive, `${box.label}を開きました。${box.text}。いま当てると${view.points}点` + (cost ? `。${cost}` : ""));
    // 続けて開けるよう、フォーカスは開いた行より後ろの、まだ開いていない行のボタンへ（無ければ前の行のボタン）。
    // 全部開いたら、開いた行へ（行き場をなくさない）
    const buttons = Array.from(els.career.querySelectorAll("button.row-open"));
    const after = buttons.find((item) => Number(item.dataset.index) > index) || buttons[buttons.length - 1];
    const opened = els.career.querySelector(`.row[data-index="${index}"]`);
    const target = after || opened;
    if (target) target.focus({ preventScroll: true });
    // 開いた行が、固定バーのすぐ上に見えるようにする（scroll-padding-bottom がバーの高さを持つ）
    if (opened) opened.scrollIntoView({ block: "nearest", behavior: motionAllowed() ? "smooth" : "auto" });
  });

  // ── 答える ──────────────────────────────────────────

  function finishQuestion(next) {
    const questionNumber = state.index + 1;
    const before = state.outcomes.reduce((total, outcome) => total + outcome.points, 0);
    state = next;
    const outcome = state.outcomes[state.outcomes.length - 1];
    sendAnswered(questionNumber, outcome.result);
    const view = renderPlay({ justAnswered: motionAllowed() });
    setScore(view.score, view.score - before);
    const said = [`${view.outcome.label}。この問は${view.outcome.points}点。`, `答えは${view.outcome.name}（${view.outcome.position}）。`];
    if (view.outcome.chosen) said.push(`あなたの答えは${view.outcome.chosen.name}。`);
    announce(els.playLive, said.join(""));
    focusAt(els.answerTitle, els.answer);
  }

  function answerWith(id) {
    if (!state || state.phase !== "question") return;
    const next = Core.answer(state, id);
    if (next !== state) finishQuestion(next);
  }

  els.choices.addEventListener("click", (event) => {
    const button = event.target.closest("button.choice");
    if (!button || button.disabled) return;
    answerWith(button.dataset.id);
  });

  els.skip.addEventListener("click", () => {
    if (!state || state.phase !== "question") return;
    finishQuestion(Core.skip(state));
  });

  // 数字キー 1〜4 で答える（PC。UX 改善リスト 15）。文字を打つ所やモーダルの中、修飾キー付きでは使わない
  document.addEventListener("keydown", (event) => {
    if (!state || state.phase !== "question" || els.play.hidden) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (els.dialog.open) return;
    const target = event.target;
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    const number = Number(event.key);
    if (!Number.isInteger(number) || number < 1 || number > Core.CHOICE_COUNT) return;
    const choice = Core.view(state).choices[number - 1];
    if (!choice) return;
    event.preventDefault();
    answerWith(choice.id);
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

  // 正誤の印（2026-12-06）。字ではなく SVG の形で描く: 正解は塗りの丸、不正解と「わからない」は ×。色だけにしない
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

  // 結果の 1 行。開くと、その問の答えの選手の経歴（不正解なら選んだ人も）が見られる（UX 改善リスト 13）。
  // 問の番号は画像と同じ「Q1」（UX 改善リスト 18）
  function resultRow(row) {
    const item = make("li", "result-row is-" + row.result);
    const details = make("details", "result-fold");
    const summary = make("summary", "result-summary");
    const points = make("span", "result-points");
    points.append(num(row.points), "点");
    summary.append(
      make("span", "result-no num", "Q" + row.number),
      resultMark(row.result),
      make("span", "result-name", row.name),
      make("span", "result-text", row.text),
      points
    );
    const detail = make("div", "result-detail");
    if (row.profile) detail.append(personCard(row.profile, "答え", "answer"));
    if (row.chosen) detail.append(personCard(row.chosen, "あなたの答え", "chosen"));
    details.append(summary, detail);
    item.append(details);
    return item;
  }

  // 結果の面の動き（2026-12-06 Kou「3つとも入れて」「結果の10人も上からシュパパパッと出したいね」）。
  // 合計点を 0 から数え上げ、弧を伸ばす。各問の行は上から順に流れ込み、正誤の印が 1 つずつ出る。
  // 行は、一覧が画面に入ってから流す（スマホでは一覧が下にあり、結果を出した時点では見えないため）。
  // 面を描き直すときと離れるときに止める。動きを減らす設定では何もしない（最後の形をすぐ出す）
  let resultTimer = 0;
  let resultFrame = 0;
  let resultObserver = null;

  function resultArcValue(ratio) {
    return `${(RESULT_RING_LENGTH * ratio).toFixed(2)} ${RESULT_RING_LENGTH.toFixed(2)}`;
  }

  function stopResultMotion() {
    window.clearTimeout(resultTimer);
    if (typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(resultFrame);
    if (resultObserver) resultObserver.disconnect();
    resultObserver = null;
    els.resultRows.classList.remove("is-waiting");
  }

  function playResultMotion(score, ratio) {
    els.resultArc.setAttribute("stroke-dasharray", resultArcValue(ratio));
    const startedAt = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - startedAt) / COUNT_UP_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      els.resultScore.textContent = String(Math.round(score * eased));
      if (t < 1) resultFrame = window.requestAnimationFrame(step);
    };
    resultFrame = window.requestAnimationFrame(step);
    const list = els.resultRows;
    if (typeof window.IntersectionObserver !== "function") {
      list.classList.remove("is-waiting");
      return;
    }
    resultObserver = new window.IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      list.classList.remove("is-waiting");
      if (resultObserver) resultObserver.disconnect();
      resultObserver = null;
    });
    resultObserver.observe(list);
  }

  function renderResult() {
    stopResultMotion();
    const moving = motionAllowed() && typeof window.requestAnimationFrame === "function";
    const summary = Core.summary(state);
    const text = Core.shareText(summary, state.setting);
    const links = Core.shareLinks(text);
    // 満点は問数 × 10（10 人未満の設定では 100 より小さい）
    const max = summary.total * Core.MAX_POINTS;
    shareText = text;
    xPostLink = links.x;
    resetShareImage();

    els.resultSetting.textContent = Core.settingLabel(state.setting);
    // 動かすときは 0 点・弧なしから始める（playResultMotion が最後の形まで動かす）
    els.resultScore.textContent = moving ? "0" : String(summary.score);
    els.resultMax.textContent = String(max);
    const ratio = max > 0 ? summary.score / max : 0;
    els.resultArc.setAttribute("stroke-dasharray", resultArcValue(moving ? 0 : ratio));
    els.resultCorrect.replaceChildren(num(summary.correct), "問正解 / ", num(summary.total), "問");
    els.resultRank.replaceChildren(make("span", "result-rank-label", "称号"), make("strong", null, summary.rank));
    const rows = summary.rows.map(resultRow);
    if (moving) {
      rows.forEach((row, order) => {
        row.classList.add("is-cascade");
        row.style.setProperty("--i", String(order));
      });
    }
    els.resultRows.classList.toggle("is-waiting", moving);
    els.resultRows.replaceChildren(...rows);
    els.wikiNote.hidden = !summary.wikiNote;

    els.shareText.value = text;
    els.shareX.href = links.x;
    els.shareLine.href = links.line;
    els.shareNative.hidden = typeof navigator.share !== "function";
    els.shareStatus.textContent = "";

    show(els.result);
    // 文の長さに合わせて高さを広げ、スクロールせずに全文が読めるようにする（出したあとでないと測れない）
    els.shareText.style.height = "auto";
    els.shareText.style.height = els.shareText.scrollHeight + 2 + "px";
    announce(els.resultLive, `結果。${summary.score}点。${summary.total}問中${summary.correct}問正解。称号は${summary.rank}。`);
    focusAt(els.resultTitle, els.result);
    if (moving) {
      void els.resultArc.getBoundingClientRect(); // 0 の弧をいったん描いてから伸ばす（transition を効かせる）
      resultTimer = window.setTimeout(() => playResultMotion(summary.score, ratio), RESULT_MOTION_DELAY_MS);
    }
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
    els.image.alt = `結果の画像。${image.summary.score}点、${image.summary.correct}問正解 / ${image.summary.total}問。称号は${image.summary.rank}`;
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

  // 結果の面を離れる。新しい回なので runId を 1 増やし、いまの結果の画像を捨てる
  function leaveResult() {
    stopResultMotion();
    nextRunId();
    resetShareImage();
    shareText = "";
    xPostLink = "";
  }

  // 同じ設定でもう一度（UX 改善リスト 8）。すぐ 1 問目へ
  els.againSame.addEventListener("click", () => {
    if (!state) return;
    const setting = state.setting;
    leaveResult();
    state = null;
    startRun(setting);
  });

  // 設定を変える。設定の面に戻る（選んでいた設定はそのまま）
  els.againSetup.addEventListener("click", () => {
    leaveResult();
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
    els.quickStart.disabled = true;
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
