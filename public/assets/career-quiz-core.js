// Career Path SANGA（サンガ選手の経歴クイズ）の規則。
//
// 出題の対象、枠、四択、得点、Wikipedia のみの注記、シェア文、偏差値の計算を、ここ 1 本にまとめる。
// 画面にも通信にも端末の保存領域にも触れない。乱数は引数で受け取るので、同じ乱数からは
// 同じ 1 回ができる。規則を変えるときは tools/check-career-quiz-core.mjs のテストも直す。
// 仕様は docs/career-quiz.md。
(function (root) {
  "use strict";

  // ── 名前と決まった数 ─────────────────────────────────────
  // 名前は 2026-12-05 に決まった（Kou）。変えるときに触る場所は docs/career-quiz.md にまとめてある。
  // 計測の識別子 QUIZ_ID は名前と別で、career-quiz のまま（Worker の ALLOWED_QUIZZES と同じ値）。
  const QUIZ_ID = "career-quiz";
  const NAME = "Career Path SANGA";
  const SUBTITLE = "サンガ選手の経歴クイズ";
  const HASHTAG = "#キャリアパスサンガ";
  const PAGE_URL = "https://sangasanga.stars.ne.jp/career-quiz.html";

  const MAX_QUESTIONS = 10; // 1 回の問数の上限
  const CHOICE_COUNT = 4; // 四択
  const MAX_POINTS = 10; // 1 問の満点
  const DEVIATION_MIN_COUNT = 100; // 偏差値を出すのに要る回数（仮の線）
  const DEFAULT_DIFFICULTY = "normal";

  const MODES = ["school", "pro"];
  const TARGETS = ["current", "ob", "all"];
  const SCHOOL_STAGES = ["elementary", "juniorHigh", "high", "university"];
  const DIFFICULTIES = {
    school: ["easy", "normal", "mixed"],
    pro: ["easy", "normal", "hard", "mixed"],
  };

  const LABELS = Object.freeze({
    mode: Object.freeze({ school: "学生時代のみ", pro: "プロも含む" }),
    target: Object.freeze({ current: "2026/2027シーズンのチーム", ob: "OB", all: "全員" }),
    difficulty: Object.freeze({ easy: "やさしい", normal: "ふつう", hard: "むずかしい", mixed: "指定なし（混ぜる）" }),
    stage: Object.freeze({ elementary: "小学", juniorHigh: "中学", high: "高校", university: "大学" }),
    pro: "プロ",
    result: Object.freeze({ correct: "正解", incorrect: "不正解", skip: "スキップ" }),
  });

  // 正解は 🟣、不正解とスキップは ❌（2026-12-06 Kou。緑と赤の丸は紛らわしいため）。どちらも 1 つのコードポイント。
  const SHARE_MARKS = { correct: "🟣", incorrect: "❌", skip: "❌" };
  // シェア文の難易度だけは、指定なしを短く「混ぜる」と書く。画面の呼び名（LABELS）は変えない。
  const SHARE_DIFFICULTY_LABELS = Object.freeze(Object.assign({}, LABELS.difficulty, { mixed: "混ぜる" }));

  // ── 設定 ─────────────────────────────────────────────

  function hasDifficulty(target) {
    return target !== "current";
  }

  // 設定画面に出す難易度。2026/2027シーズンのチームには難易度が無い。
  function difficultyOptions(mode, target) {
    if (!MODES.includes(mode) || !TARGETS.includes(target) || !hasDifficulty(target)) return [];
    return DIFFICULTIES[mode].map((value) => ({ value, label: LABELS.difficulty[value] }));
  }

  // 選べる設定は 16 通り。
  function settings() {
    const list = [];
    for (const target of TARGETS) {
      for (const mode of MODES) {
        if (!hasDifficulty(target)) {
          list.push({ mode, target, difficulty: null });
          continue;
        }
        for (const difficulty of DIFFICULTIES[mode]) list.push({ mode, target, difficulty });
      }
    }
    return list;
  }

  function isValidSetting(setting) {
    if (!setting || !MODES.includes(setting.mode) || !TARGETS.includes(setting.target)) return false;
    if (!hasDifficulty(setting.target)) return setting.difficulty === null || setting.difficulty === undefined;
    return DIFFICULTIES[setting.mode].includes(setting.difficulty);
  }

  function normalizeSetting(setting) {
    return {
      mode: setting.mode,
      target: setting.target,
      difficulty: hasDifficulty(setting.target) ? setting.difficulty : null,
    };
  }

  // 設定の 1 行（ヒント・対象・難易度）。2026/2027シーズンのチームは難易度を省く。
  function joinSetting(setting, difficultyLabels) {
    const parts = [LABELS.mode[setting.mode], LABELS.target[setting.target]];
    if (hasDifficulty(setting.target)) parts.push(difficultyLabels[setting.difficulty]);
    return parts.join("・");
  }

  // 画面用。指定なしは「指定なし（混ぜる）」。
  function settingLabel(setting) {
    return joinSetting(setting, LABELS.difficulty);
  }

  // ── データ ────────────────────────────────────────────

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  // 読み込んだ JSON が、このクイズで使える形か。細かい検査は tools/validate-career-quiz.js の役目で、
  // ここでは「壊れたデータで遊ばせない」ための最低限だけを見る。
  function isValidData(data) {
    if (!isPlainObject(data) || data.version !== 1 || data.quiz !== QUIZ_ID) return false;
    if (!Array.isArray(data.players) || data.players.length === 0) return false;
    return data.players.every(
      (player) =>
        isPlainObject(player) &&
        typeof player.id === "string" &&
        player.id !== "" &&
        typeof player.name === "string" &&
        player.name !== "" &&
        typeof player.position === "string" &&
        (player.group === "now" || player.group === "ob") &&
        isPlainObject(player.stages) &&
        isPlainObject(player.eligible) &&
        typeof player.eligible.school === "boolean" &&
        typeof player.eligible.pro === "boolean" &&
        Number.isInteger(player.eligible.schoolStages) &&
        (player.nationality === undefined || isNationalityCode(player.nationality))
    ) && nationalityCoverage(data.players) !== "partial";
  }

  // ── 国籍の区分（四択を同じ区分でそろえるため） ─────────────────────
  // 任意のキー nationality（小文字 2 文字の国コード。jp / br / kr など）。基準は法律上の国籍で、
  // 帰化した人や日本国籍を持つ二重国籍の人は jp（2026-12-06 Kou）。名前の字面では決めない。
  // 全員に有るときだけ区分を使う。全員に無ければ区分を使わない。途中まで入ったデータは受け付けない。

  function isNationalityCode(value) {
    return typeof value === "string" && /^[a-z]{2}$/.test(value);
  }

  // "all"（全員に有る）、"none"（全員に無い）、"partial"（途中まで）
  function nationalityCoverage(players) {
    const count = players.filter((player) => isPlainObject(player) && player.nationality !== undefined).length;
    if (count === 0) return "none";
    return count === players.length ? "all" : "partial";
  }

  // 区分は 2 つだけ: 日本（jp）と外国（それ以外）。
  function groupOf(player) {
    return player.nationality === "jp" ? "jp" : "foreign";
  }

  // ── 出題の対象 ──────────────────────────────────────────

  // 難易度は学校段の数で決まる。
  function tierOf(player, mode) {
    const count = player.eligible.schoolStages;
    if (count >= 3) return "easy";
    if (mode === "school") return "normal";
    return count >= 1 ? "normal" : "hard";
  }

  function matchesTarget(player, target) {
    if (target === "current") return player.group === "now";
    if (target === "ob") return player.group === "ob";
    return true;
  }

  function pool(players, setting) {
    if (!Array.isArray(players) || !isValidSetting(setting)) return [];
    const { mode, target, difficulty } = normalizeSetting(setting);
    return players.filter((player) => {
      if (!isPlainObject(player) || !isPlainObject(player.eligible)) return false;
      if (!matchesTarget(player, target) || player.eligible[mode] !== true) return false;
      if (difficulty === null || difficulty === "mixed") return true;
      return tierOf(player, mode) === difficulty;
    });
  }

  function distinctNameCount(players) {
    return new Set(players.map((player) => player.name)).size;
  }

  // 人数、名前の種類、問数、遊べるか。同じ名前の選手は、正解としては 1 回に 1 人しか出さず、
  // 1 つの四択にも並べないので、問数と「四択が作れるか」は名前の種類で数える。
  function poolInfo(players, setting) {
    const members = pool(players, setting);
    const names = distinctNameCount(members);
    return {
      size: members.length,
      names,
      questions: Math.min(MAX_QUESTIONS, names),
      playable: names >= CHOICE_COUNT,
    };
  }

  // ── 枠 ──────────────────────────────────────────────

  function splitPro(value) {
    if (typeof value !== "string") return [];
    return value
      .split("→")
      .map((club) => club.trim())
      .filter((club) => club !== "");
  }

  // 学校段は値がある段だけ、1 段 1 枠。プロも含むのときは、続けて 1 クラブ 1 枠。
  // 空の段があってもラベルは詰め直さない（小学が空なら、最初の枠は「中学」）。
  function boxes(player, mode) {
    const stages = isPlainObject(player.stages) ? player.stages : {};
    const wikiOnly = Array.isArray(player.wikiOnly) ? player.wikiOnly : [];
    const proWikiOnly = Array.isArray(player.proWikiOnly) ? player.proWikiOnly : [];
    const list = [];

    for (const key of SCHOOL_STAGES) {
      const text = stages[key];
      if (typeof text !== "string" || text.trim() === "") continue;
      list.push({ key, label: LABELS.stage[key], text, wikiOnly: wikiOnly.includes(key) });
    }
    if (mode === "pro") {
      splitPro(stages.pro).forEach((club, index) => {
        list.push({
          key: "pro" + (index + 1),
          label: LABELS.pro + (index + 1),
          text: club,
          wikiOnly: proWikiOnly.includes(index),
        });
      });
    }
    return list;
  }

  // 同じ経歴か。その問の段階（mode）で見える枠のラベルと中身を、順につないで比べる。
  // 同じ経歴の別人を四択に並べると、見分ける手がかりが無いので、四択から外す（2026-12-06 Kou、案 A）。
  function careerKey(player, mode) {
    return boxes(player, mode)
      .map((box) => box.label + "\u0001" + box.text)
      .join("\u0002");
  }

  // ── 得点 ─────────────────────────────────────────────

  // 枠が n 個の問を k 個開いた時点で当てたときの点。10 × (n − k + 1) ÷ n の切り上げを、
  // 小数を使わずに計算する。
  function score(n, k) {
    if (!Number.isInteger(n) || !Number.isInteger(k) || n < 1 || k < 1 || k > n) return 0;
    return Math.floor((MAX_POINTS * (n - k + 1) + n - 1) / n);
  }

  // ── 1 回ぶんを組み立てる ───────────────────────────────────

  // ポジションは「MF」か、京都での登録が年で違う選手の「DF/MF」のような併記。
  function sharesPosition(a, b) {
    const mine = a.position.split("/");
    return b.position.split("/").some((position) => mine.includes(position));
  }

  function shuffle(list, rng) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.min(i, Math.floor(rng() * (i + 1)));
      const held = copy[i];
      copy[i] = copy[j];
      copy[j] = held;
    }
    return copy;
  }

  // 不正解の 3 人を選ぶ。どの段でも、答えやすでに選んだ人と同じ名前の人・同じ経歴（careerKey）の人は
  // 入れない。各段の中では、答えと同じポジションの人を先に引く。
  //
  // 国籍の区分が使えないデータ（いまの公開データ）: 設定の対象（members）から選ぶ（段 1）。
  //   乱数の使い方は、同じ経歴を外す前と同じ（同じ seed からは、同じ経歴の人の所だけが変わる）。
  //   足りないとき（ふつうは起きない）は、段 2・段 3 と同じ範囲から足す。
  // 区分が使えるデータ: 答えと同じ区分（日本 / 外国）の人だけで、次の順に広げる。
  //   段 1 設定の対象 → 段 2 同じ対象の範囲（2026/2027シーズンのチーム / OB / 全員）のデータ全体（出題の条件と難易度は見ない）
  //   → 段 3 データ全体。それでも足りないときだけ、段 4 で別の区分の人を設定の対象から足す。
  // 戻り値の stage は、3 人目が決まった段（テストで数えるため。画面には出さない）。
  function pickDistractors(context, answer, rng) {
    const { members, players, mode, target, useGroups } = context;
    const picked = [];
    const names = new Set([answer.name]);
    // 四択の 4 人は、経歴（その段階で見える枠の並び）がみな違う。同じ経歴の人は区別できないため。
    const keys = new Set([careerKey(answer, mode)]);
    let stage = 0;

    function take(list) {
      for (const player of list) {
        if (picked.length === CHOICE_COUNT - 1) return;
        const key = careerKey(player, mode);
        if (names.has(player.name) || keys.has(key)) continue;
        names.add(player.name);
        keys.add(key);
        picked.push(player);
      }
    }
    // 同じポジション = 登録が 1 つでも重なる（「DF/MF」の答えなら DF・MF・「MF/FW」の人も同じ）。
    function samePositionFirst(list) {
      const samePosition = shuffle(list.filter((player) => sharesPosition(player, answer)), rng);
      const rest = shuffle(list.filter((player) => !sharesPosition(player, answer)), rng);
      return samePosition.concat(rest);
    }
    function step(number, list) {
      if (picked.length === CHOICE_COUNT - 1) return;
      take(samePositionFirst(list.filter((player) => player.name !== answer.name && !names.has(player.name))));
      if (picked.length === CHOICE_COUNT - 1 && stage === 0) stage = number;
    }

    const group = groupOf(answer);
    const sameGroup = (player) => !useGroups || groupOf(player) === group;
    const inScope = (player) => matchesTarget(player, target);

    if (useGroups) {
      step(1, members.filter(sameGroup));
    } else {
      // 区分なし: 以前と同じく、同じ名前だけを除いた対象を 2 回のシャッフルで並べる
      take(samePositionFirst(members.filter((player) => player.name !== answer.name)));
      if (picked.length === CHOICE_COUNT - 1) stage = 1;
    }
    step(2, players.filter((player) => inScope(player) && sameGroup(player)));
    step(3, players.filter(sameGroup));
    if (useGroups) step(4, members);
    return { picked, stage };
  }

  // 1 回ぶんの問と四択を先に全部決める。乱数を使うのはここだけ。
  // 設定が選べないもの、または四択が作れない対象なら null。
  // 正解には、同じ名前の選手を 1 回に 1 人しか使わない。別の問の不正解に、同じ名前のもう 1 人が
  // 出ることはある（防ぐと、狭い対象で四択が作れなくなるおそれがあるため、防がない）。
  function start(players, setting, rng) {
    const random = typeof rng === "function" ? rng : Math.random;
    if (!isValidSetting(setting)) return null;
    const normalized = normalizeSetting(setting);
    const members = pool(players, normalized);
    if (distinctNameCount(members) < CHOICE_COUNT) return null;

    const answers = [];
    const usedNames = new Set();
    for (const player of shuffle(members, random)) {
      if (answers.length === MAX_QUESTIONS) break;
      if (usedNames.has(player.name)) continue;
      usedNames.add(player.name);
      answers.push(player);
    }

    const context = {
      members,
      players: players.filter((player) => isPlainObject(player) && isPlainObject(player.eligible)),
      mode: normalized.mode,
      target: normalized.target,
      useGroups: nationalityCoverage(players) === "all",
    };
    const questions = [];
    for (const answer of answers) {
      const { picked, stage } = pickDistractors(context, answer, random);
      if (picked.length !== CHOICE_COUNT - 1) return null; // データ全体でも四択が作れない（ふつうは起きない）
      const choices = shuffle([answer].concat(picked), random);
      questions.push({
        player: { id: answer.id, name: answer.name, position: answer.position },
        boxes: boxes(answer, normalized.mode),
        choices: choices.map((player) => ({ id: player.id, name: player.name })),
        choiceStage: stage,
      });
    }

    return { setting: normalized, questions, index: 0, opened: 1, phase: "question", outcomes: [] };
  }

  // ── 問の進み方 ──────────────────────────────────────────
  // どの関数も、もとの状態を書き換えずに新しい状態を返す。できない操作は同じ状態をそのまま返す。

  function currentQuestion(state) {
    return state.questions[state.index];
  }

  // 次のヒント。古い順に 1 枠ずつ開く。
  function openNext(state) {
    if (state.phase !== "question" || state.opened >= currentQuestion(state).boxes.length) return state;
    return Object.assign({}, state, { opened: state.opened + 1 });
  }

  // 注記を出すのは、答えた時点で開いていた枠に Wikipedia のみがあるときだけ。
  function hasOpenedWikiOnly(question, opened) {
    return question.boxes.slice(0, opened).some((box) => box.wikiOnly);
  }

  function finishQuestion(state, result, chosenId) {
    const question = currentQuestion(state);
    const outcome = {
      result,
      points: result === "correct" ? score(question.boxes.length, state.opened) : 0,
      opened: state.opened,
      chosenId,
      wikiNote: hasOpenedWikiOnly(question, state.opened),
    };
    return Object.assign({}, state, { phase: "answered", outcomes: state.outcomes.concat([outcome]) });
  }

  // 四択から 1 人選ぶ。1 回で判定し、不正解でもその問は終わる。
  function answer(state, choiceId) {
    if (state.phase !== "question") return state;
    const question = currentQuestion(state);
    if (!question.choices.some((choice) => choice.id === choiceId)) return state;
    return finishQuestion(state, choiceId === question.player.id ? "correct" : "incorrect", choiceId);
  }

  function skip(state) {
    if (state.phase !== "question") return state;
    return finishQuestion(state, "skip", null);
  }

  // 発表のあと、次の問へ。最後の問のあとは結果へ。
  function advance(state) {
    if (state.phase !== "answered") return state;
    if (state.index + 1 >= state.questions.length) return Object.assign({}, state, { phase: "finished" });
    return Object.assign({}, state, { index: state.index + 1, opened: 1, phase: "question" });
  }

  function totalScore(state) {
    return state.outcomes.reduce((total, outcome) => total + outcome.points, 0);
  }

  // いまの問を、画面に出す形にする。出題中は、閉じた枠の中身を渡さない。
  // 発表では全部の枠の中身を渡し、答えた時点で開いていたかどうかを open で伝える。
  function view(state) {
    const question = currentQuestion(state);
    const outcome = state.phase === "question" ? null : state.outcomes[state.index];
    const opened = outcome ? outcome.opened : state.opened;
    return {
      phase: state.phase,
      number: state.index + 1,
      total: state.questions.length,
      score: totalScore(state),
      boxes: question.boxes.map((box, index) => {
        const open = index < opened;
        return { key: box.key, label: box.label, open, text: open || outcome ? box.text : null };
      }),
      canOpenNext: state.phase === "question" && state.opened < question.boxes.length,
      choices: question.choices.map((choice) => ({ id: choice.id, name: choice.name })),
      isLast: state.index + 1 >= state.questions.length,
      outcome: outcome
        ? {
            result: outcome.result,
            label: LABELS.result[outcome.result],
            points: outcome.points,
            chosenId: outcome.chosenId,
            wikiNote: outcome.wikiNote,
            name: question.player.name,
            position: question.player.position,
          }
        : null,
    };
  }

  // ── 結果とシェア ─────────────────────────────────────────

  function resultText(result, boxCount, opened) {
    if (result === "correct") return boxCount + "枠中" + opened + "枠目で正解";
    return LABELS.result[result];
  }

  function summary(state) {
    const rows = state.outcomes.map((outcome, index) => {
      const question = state.questions[index];
      return {
        number: index + 1,
        name: question.player.name,
        result: outcome.result,
        points: outcome.points,
        opened: outcome.opened,
        boxCount: question.boxes.length,
        text: resultText(outcome.result, question.boxes.length, outcome.opened),
      };
    });
    return {
      score: totalScore(state),
      correct: rows.filter((row) => row.result === "correct").length,
      total: state.questions.length,
      finished: state.phase === "finished",
      rows,
    };
  }

  // シェア文。選手の名前と偏差値は入れない。2 行目は副題。4 行目（設定）の指定なしは「混ぜる」（画面の呼び名より短い）。
  function shareText(result, setting) {
    return [
      NAME + " " + result.total + "問チャレンジ " + result.score + "点（" + result.correct + "/" + result.total + "）",
      SUBTITLE,
      result.rows.map((row) => SHARE_MARKS[row.result]).join(""),
      joinSetting(setting, SHARE_DIFFICULTY_LABELS),
      HASHTAG,
      PAGE_URL,
    ].join("\n");
  }

  // X は text に URL も含める（url= は使わない）。追跡用のクエリは付けない。
  function shareLinks(text) {
    const encoded = encodeURIComponent(text);
    return {
      x: "https://x.com/intent/post?text=" + encoded,
      line: "https://line.me/R/msg/text/?" + encoded,
    };
  }

  // ── 偏差値 ────────────────────────────────────────────

  // 統計のなかから、同じ設定の項目を探す。無ければ null。
  function findStat(stats, setting) {
    if (!isPlainObject(stats) || !Array.isArray(stats.settings) || !isValidSetting(setting)) return null;
    const wanted = normalizeSetting(setting);
    const found = stats.settings.find(
      (entry) =>
        isPlainObject(entry) &&
        entry.mode === wanted.mode &&
        entry.target === wanted.target &&
        (entry.difficulty === undefined ? null : entry.difficulty) === wanted.difficulty
    );
    return found || null;
  }

  // 偏差値 = 50 + 10 × (点 − 平均) ÷ 標準偏差 を四捨五入。標準偏差は渡された値（母集団の標準偏差）を
  // そのまま使い、ここで作り直さない。次のどれかなら null:
  // 自分の回が 10 問でない（total が 10 でない、省略、数でない）、回数が足りない、標準偏差が 0 以下、数でない。
  function deviation(stat, points, total) {
    if (total !== MAX_QUESTIONS) return null;
    if (!isPlainObject(stat)) return null;
    const { n, mean, sd } = stat;
    if (![n, mean, sd, points].every((value) => typeof value === "number" && Number.isFinite(value))) return null;
    if (n < DEVIATION_MIN_COUNT || sd <= 0) return null;
    return Math.round(50 + (10 * (points - mean)) / sd);
  }

  root.CareerQuizCore = Object.freeze({
    QUIZ_ID,
    NAME,
    SUBTITLE,
    HASHTAG,
    PAGE_URL,
    MAX_QUESTIONS,
    CHOICE_COUNT,
    MAX_POINTS,
    DEVIATION_MIN_COUNT,
    DEFAULT_DIFFICULTY,
    LABELS,
    settings,
    difficultyOptions,
    isValidSetting,
    settingLabel,
    isValidData,
    pool,
    poolInfo,
    boxes,
    careerKey,
    groupOf,
    nationalityCoverage,
    score,
    start,
    openNext,
    answer,
    skip,
    advance,
    view,
    summary,
    shareText,
    shareLinks,
    findStat,
    deviation,
  });
})(typeof window !== "undefined" ? window : globalThis);
