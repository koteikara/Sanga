// Career Path SANGA（サンガ選手の経歴クイズ）の規則。
//
// 出題の対象、枠、四択、得点、Wikipedia のみの印、答え合わせで見せる選手の情報、称号、シェア文、偏差値の計算を、
// ここ 1 本にまとめる。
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
  // 1 回の中で、同じ人が不正解の候補に出る回数の上限（UX 改善リスト 5、2026-12-06）。足りないときだけ超える
  const MAX_DISTRACTOR_REPEAT = 2;

  // ヒントは 3 つ（2026-12-06。それまでは学生時代のみ・プロも含むの 2 つ）。値 pro は「学生時代＋プロ」のまま
  // （計測の値を変えないため）。proOnly は学校段を出さず、在籍したクラブだけを枠にする。
  const MODES = ["school", "proOnly", "pro"];
  const SCHOOL_STAGES = ["elementary", "juniorHigh", "high", "university"];

  // 対象の年代（暦に固定した 5 年の区切り。2026-12-06）。京都に在籍した年（kyotoYears）が 1 年でも重なれば入る。
  // 一番古い区切りは「〜1994年」（データの一番古い在籍年度が 1994）。最後の区切り（2025年〜）は 2029 年までこのまま。
  // 2030 年になったら LAST_ERA_START を 2030 にして「2030年〜」を足す。値（era2025 など）は変えないので、
  // それまでの統計の行もそのまま使える（呼び名だけ「2025〜2029年」になる）。
  const FIRST_ERA_END = 1994;
  const LAST_ERA_START = 2025;
  const ERA_SPAN = 5;
  const ERAS = Object.freeze(
    (function () {
      const list = [{ value: "era" + FIRST_ERA_END, label: "〜" + FIRST_ERA_END + "年", from: -Infinity, to: FIRST_ERA_END }];
      for (let from = FIRST_ERA_END + 1; from <= LAST_ERA_START; from += ERA_SPAN) {
        const to = from + ERA_SPAN - 1;
        const label = from === LAST_ERA_START ? from + "年〜" : from + "〜" + to + "年";
        list.push({ value: "era" + from, label, from, to });
      }
      return list.map((era) => Object.freeze(era));
    })()
  );
  // 対象は、2026/2027シーズンのチーム・年代・全員（2026-12-06。それまでの OB はなくした）
  const TARGETS = ["current"].concat(ERAS.map((era) => era.value), ["all"]);

  const LABELS = Object.freeze({
    mode: Object.freeze({ school: "学生時代のみ", proOnly: "プロのみ", pro: "学生時代＋プロ" }),
    // 設定の選択肢に添える一言（何が枠になるか）
    modeNote: Object.freeze({
      school: "小学〜大学の学校が枠になります",
      proOnly: "在籍したクラブが枠になります",
      pro: "学校のあとに、在籍したクラブが続きます",
    }),
    target: Object.freeze(
      Object.assign(
        { current: "2026/2027シーズンのチーム", all: "全員" },
        Object.fromEntries(ERAS.map((era) => [era.value, era.label]))
      )
    ),
    group: Object.freeze({ now: "2026/2027シーズンのチーム", ob: "OB" }),
    stage: Object.freeze({ elementary: "小学", juniorHigh: "中学", high: "高校", university: "大学" }),
    pro: "プロ",
    result: Object.freeze({ correct: "正解", incorrect: "不正解", skip: "わからない" }),
  });

  // 国籍の表示名（答え合わせで出す。2026-12-06）。表に無いコードは大文字のコードのまま出す
  const NATIONALITY_LABELS = Object.freeze({
    jp: "日本",
    br: "ブラジル",
    kr: "韓国",
    ng: "ナイジェリア",
    nl: "オランダ",
    kp: "朝鮮民主主義人民共和国",
    bf: "ブルキナファソ",
    rs: "セルビア",
    nz: "ニュージーランド",
  });

  // 結果の称号（得点 ÷ 満点の割合で決める。上から順に見て、最初に満たしたもの）。
  // 2026-12-06 Kou: どの帯もサンガを応援する人として誇れる、前向きな名前にした（点の低い帯を「詳しくない人」扱いに
  // 読める名前をやめた。スタジアム名は古くなるので入れない）。それまでは「サンガ博士」「サンガ通」「スタジアムの常連」
  // 「ゴール裏の仲間」「観戦デビュー」「これから知っていこう」。帯の境目は変えていない
  const RANKS = Object.freeze([
    Object.freeze({ min: 1, title: "サンガの生き証人" }),
    Object.freeze({ min: 0.8, title: "紫の生き字引" }),
    Object.freeze({ min: 0.6, title: "紫の語り部" }),
    Object.freeze({ min: 0.4, title: "ゴール裏の仲間" }),
    Object.freeze({ min: 0.2, title: "紫の新星" }),
    Object.freeze({ min: 0, title: "伸びしろ無限大" }),
  ]);

  // 正解は 🟣、不正解と「わからない」は ❌（2026-12-06 Kou。緑と赤の丸は紛らわしいため）。どちらも 1 つのコードポイント。
  const SHARE_MARKS = { correct: "🟣", incorrect: "❌", skip: "❌" };

  // ── 設定 ─────────────────────────────────────────────

  function eraOf(target) {
    return ERAS.find((era) => era.value === target) || null;
  }

  // 設定画面に出す対象の選択肢（並び順）
  function targetOptions() {
    return TARGETS.map((value) => ({ value, label: LABELS.target[value], era: eraOf(value) !== null }));
  }

  // 選べる設定は 30 通り（ヒント 3 × 対象 10）。難易度は 2026-12-06 になくした（いつも全部から出す）。
  function settings() {
    const list = [];
    for (const target of TARGETS) {
      for (const mode of MODES) list.push({ mode, target });
    }
    return list;
  }

  // 難易度のキーがあっても、null か undefined なら受け付ける（それより前の形の設定を壊さないため）
  function isValidSetting(setting) {
    if (!setting || !MODES.includes(setting.mode) || !TARGETS.includes(setting.target)) return false;
    return setting.difficulty === null || setting.difficulty === undefined;
  }

  function normalizeSetting(setting) {
    return { mode: setting.mode, target: setting.target };
  }

  // 設定の 1 行（ヒント・対象）。年代は「1995〜1999年の選手」と書く
  function settingLabel(setting) {
    const target = eraOf(setting.target) ? LABELS.target[setting.target] + "の選手" : LABELS.target[setting.target];
    return [LABELS.mode[setting.mode], target].join("・");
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
        (player.eligible.schoolAndPro === undefined || typeof player.eligible.schoolAndPro === "boolean") &&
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

  // 京都に在籍した年が、その年代の区切りに 1 年でも重なるか。kyotoYears の無い選手は、どの年代にも入らない
  function inEra(player, era) {
    const years = player.kyotoYears;
    if (!isPlainObject(years) || !Number.isInteger(years.from) || !Number.isInteger(years.to)) return false;
    return years.from <= era.to && years.to >= era.from;
  }

  function matchesTarget(player, target) {
    if (target === "current") return player.group === "now";
    const era = eraOf(target);
    if (era) return inEra(player, era);
    return true;
  }

  // そのヒントで出題できるか。
  //  - 学生時代のみ: eligible.school（学校段が 2 つ以上で、見分けられる段が 1 つ以上）
  //  - 学生時代＋プロ: eligible.schoolAndPro（2026-12-06 Kou「枠が2つ以上」にゆるめた。プロ経歴があり、学校段とクラブを
  //    合わせて 2 枠以上で、見分けられる枠が 1 つ以上）。このキーが無い前の形のデータでは eligible.pro
  //  - プロのみ: eligible.pro（京都のほかのクラブがある）で、在籍したクラブが 2 つ以上
  //    （クラブが 1 つだけだと、最初の枠で答えが決まってしまうため）
  function eligibleFor(player, mode) {
    if (mode === "proOnly") return player.eligible.pro === true && splitPro(player.stages && player.stages.pro).length >= 2;
    if (mode === "pro") {
      const schoolAndPro = player.eligible.schoolAndPro;
      return typeof schoolAndPro === "boolean" ? schoolAndPro : player.eligible.pro === true;
    }
    return player.eligible[mode] === true;
  }

  function pool(players, setting) {
    if (!Array.isArray(players) || !isValidSetting(setting)) return [];
    const { mode, target } = normalizeSetting(setting);
    return players.filter((player) => {
      if (!isPlainObject(player) || !isPlainObject(player.eligible)) return false;
      return matchesTarget(player, target) && eligibleFor(player, mode);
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

  // 京都（サンガ）の枠か。答え合わせで強調する。プロ経歴の「京都」「京都（期限付き）」と、学校段のサンガのユース
  const HOME_PATTERN = /^京都(（期限付き）)?$|サンガ/;
  function isHome(text) {
    return HOME_PATTERN.test(text);
  }

  // 学校段は値がある段だけ、1 段 1 枠。学生時代＋プロでは、続けて 1 クラブ 1 枠。プロのみでは、クラブだけ。
  // 空の段があってもラベルは詰め直さない（小学が空なら、最初の枠は「中学」）。
  // gapsBefore は、その枠のすぐ前にある空の学校段（中学と大学の間の高校など。値のある段どうしの間だけ）。
  // 画面で「記録なし」と薄く出す（UX 改善リスト 20）。枠ではないので、数えない。
  function boxes(player, mode) {
    const stages = isPlainObject(player.stages) ? player.stages : {};
    const wikiOnly = Array.isArray(player.wikiOnly) ? player.wikiOnly : [];
    const proWikiOnly = Array.isArray(player.proWikiOnly) ? player.proWikiOnly : [];
    const list = [];

    if (mode !== "proOnly") {
      let gaps = [];
      for (const key of SCHOOL_STAGES) {
        const text = stages[key];
        if (typeof text !== "string" || text.trim() === "") {
          if (list.length > 0) gaps.push(LABELS.stage[key]);
          continue;
        }
        list.push({ key, label: LABELS.stage[key], text, wikiOnly: wikiOnly.includes(key), gapsBefore: gaps });
        gaps = [];
      }
    }
    if (mode === "pro" || mode === "proOnly") {
      splitPro(stages.pro).forEach((club, index) => {
        list.push({
          key: "pro" + (index + 1),
          label: LABELS.pro + (index + 1),
          text: club,
          wikiOnly: proWikiOnly.includes(index),
          gapsBefore: [],
        });
      });
    }
    return list;
  }

  // 答え合わせと結果で見せる、選手の情報（UX 改善リスト 4）。経歴はヒントの種類によらず全部（学校段とプロ）。
  // 出題中の画面には渡さない（view は答えたあとだけ入れる）。
  function profile(player) {
    const years = isPlainObject(player.kyotoYears) ? player.kyotoYears : null;
    const nationality = isNationalityCode(player.nationality) ? player.nationality : null;
    return {
      id: player.id,
      name: player.name,
      position: player.position,
      nationality: nationality ? NATIONALITY_LABELS[nationality] || nationality.toUpperCase() : null,
      kyotoYears: years && Number.isInteger(years.from) && Number.isInteger(years.to) ? { from: years.from, to: years.to } : null,
      career: boxes(player, "pro").map((box) => ({
        label: box.label,
        text: box.text,
        home: isHome(box.text),
        wikiOnly: box.wikiOnly,
      })),
    };
  }

  // 京都の在籍年の書き方（「1998〜1999年」「2026年」）
  function yearsText(years) {
    if (!years) return "";
    return years.from === years.to ? years.from + "年" : years.from + "〜" + years.to + "年";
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
  // 答えと同じ区分（日本 / 外国。国籍の区分が使えないデータでは区分を見ない）の人だけで、次の順に広げる。
  //   段 1 設定の対象 → 段 2 同じ対象の範囲（2026/2027シーズンのチーム / その年代 / 全員）のデータ全体（出題の条件は見ない）
  //   → 段 3 データ全体。それでも足りないときだけ、段 4 で別の区分の人を設定の対象から足す。
  //
  // avoid（名前の集まり）は、その回のほかの問の正解の人と、不正解の候補に上限まで出た人（UX 改善リスト 5）。
  // 段 1・段 2 をまず avoid を外して試し、足りなければ avoid も入れて試してから、段 3 へ広げる
  // （同じ対象の範囲の人を、ほかの年代の人より先に使う）。段 3・段 4 も同じく、外して試してから入れる。
  // 戻り値の stage は、選んだ人がいちばん外側のどの段から来たか。relaxed は、avoid の人を入れたか
  // （どちらもテストで数えるため。画面には出さない）。
  function pickDistractors(context, answer, rng, avoid) {
    const { members, players, mode, target, useGroups } = context;
    const avoided = avoid instanceof Set ? avoid : new Set();
    const picked = [];
    const names = new Set([answer.name]);
    // 四択の 4 人は、経歴（その段階で見える枠の並び）がみな違う。同じ経歴の人は区別できないため。
    const keys = new Set([careerKey(answer, mode)]);
    let stage = 0;
    let strict = true;
    let relaxed = false;

    function take(number, list) {
      for (const player of list) {
        if (picked.length === CHOICE_COUNT - 1) return;
        if (strict && avoided.has(player.name)) continue;
        const key = careerKey(player, mode);
        if (names.has(player.name) || keys.has(key)) continue;
        names.add(player.name);
        keys.add(key);
        picked.push(player);
        if (!strict) relaxed = true;
        if (number > stage) stage = number;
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
      take(number, samePositionFirst(list.filter((player) => player.name !== answer.name && !names.has(player.name))));
    }
    // avoid を外して試し、足りなければ avoid も入れてもう一度
    function tryBoth(run) {
      strict = true;
      run();
      if (picked.length < CHOICE_COUNT - 1 && avoided.size > 0) {
        strict = false;
        run();
        strict = true;
      }
    }

    const group = groupOf(answer);
    const sameGroup = (player) => !useGroups || groupOf(player) === group;
    const inScope = (player) => matchesTarget(player, target);

    tryBoth(() => {
      step(1, members.filter(sameGroup));
      step(2, players.filter((player) => inScope(player) && sameGroup(player)));
    });
    tryBoth(() => step(3, players.filter(sameGroup)));
    if (useGroups) tryBoth(() => step(4, members));
    return { picked, stage, relaxed };
  }

  // 1 回ぶんの問と四択を先に全部決める。乱数を使うのはここだけ。
  // 設定が選べないもの、または四択が作れない対象なら null。
  // 正解には、同じ名前の選手を 1 回に 1 人しか使わない。その回の正解の人（同じ名前の人も）は、なるべく
  // 不正解の候補に出さない。同じ人が不正解の候補に出るのは、なるべく 1 回に MAX_DISTRACTOR_REPEAT 回まで。
  // どちらも、候補が足りないときだけ超える（pickDistractors の avoid）。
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
    const answerNames = new Set(answers.map((player) => player.name));
    const shownAsWrong = new Map(); // 名前 → 不正解の候補に出た回数
    const questions = [];
    for (const answer of answers) {
      const avoid = new Set(Array.from(answerNames).filter((name) => name !== answer.name));
      for (const [name, count] of shownAsWrong) if (count >= MAX_DISTRACTOR_REPEAT) avoid.add(name);
      const { picked, stage, relaxed } = pickDistractors(context, answer, random, avoid);
      if (picked.length !== CHOICE_COUNT - 1) return null; // データ全体でも四択が作れない（ふつうは起きない）
      for (const player of picked) shownAsWrong.set(player.name, (shownAsWrong.get(player.name) || 0) + 1);
      const choices = shuffle([answer].concat(picked), random);
      questions.push({
        player: { id: answer.id, name: answer.name, position: answer.position },
        boxes: boxes(answer, normalized.mode),
        // 選んだ人の情報は、答え合わせで「あなたの答え」の経歴を並べるために持つ（出題中の view には入れない）
        choices: choices.map((player) => ({ id: player.id, name: player.name, profile: profile(player) })),
        choiceStage: stage,
        relaxed,
      });
    }

    return { setting: normalized, questions, index: 0, opened: 1, openedBoxes: [0], phase: "question", outcomes: [] };
  }

  // ── 問の進み方 ──────────────────────────────────────────
  // どの関数も、もとの状態を書き換えずに新しい状態を返す。できない操作は同じ状態をそのまま返す。

  function currentQuestion(state) {
    return state.questions[state.index];
  }

  // ヒント。閉じた枠を、どれからでも 1 枠ずつ開く（2026-12-06 Kou「任意の行から開ける形に」）。
  // 1 枠目（いちばん古い枠）は、はじめから開いている。点は開いた枠の数だけで決まり、どの枠を開いたかでは変わらない。
  // openedBoxes は開いた枠の番号（小さい順）。opened はその数。
  function openBox(state, index) {
    if (state.phase !== "question" || !Number.isInteger(index)) return state;
    if (index < 0 || index >= currentQuestion(state).boxes.length || state.openedBoxes.includes(index)) return state;
    const openedBoxes = state.openedBoxes.concat([index]).sort((a, b) => a - b);
    return Object.assign({}, state, { opened: openedBoxes.length, openedBoxes });
  }

  // まだ開いていない枠のうち、いちばん古い枠を開く
  function openNext(state) {
    if (state.phase !== "question") return state;
    const count = currentQuestion(state).boxes.length;
    for (let index = 0; index < count; index += 1) {
      if (!state.openedBoxes.includes(index)) return openBox(state, index);
    }
    return state;
  }

  // 答えた時点で開いていた枠に Wikipedia のみがあるか（計測には使わない。結果の注記を出すかに使う）
  function hasOpenedWikiOnly(question, openedBoxes) {
    return openedBoxes.some((index) => question.boxes[index].wikiOnly);
  }

  function finishQuestion(state, result, chosenId) {
    const question = currentQuestion(state);
    const outcome = {
      result,
      points: result === "correct" ? score(question.boxes.length, state.opened) : 0,
      opened: state.opened,
      openedBoxes: state.openedBoxes.slice(),
      chosenId,
      wikiNote: hasOpenedWikiOnly(question, state.openedBoxes),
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
    return Object.assign({}, state, { index: state.index + 1, opened: 1, openedBoxes: [0], phase: "question" });
  }

  function totalScore(state) {
    return state.outcomes.reduce((total, outcome) => total + outcome.points, 0);
  }

  // いまの問を、画面に出す形にする。出題中は、閉じた枠の中身と Wikipedia のみの印を渡さない。
  // 発表では全部の枠の中身と印を渡し、答えた時点で開いていたかどうかを open で伝える。
  // answered は答え終わった問の数（進行のリングに使う。UX 改善リスト 19）。
  // points は、いま当てたときの点。nextPoints は、もう 1 枠開いてから当てたときの点（開ける枠が無ければ null）。
  // どの枠を開いても nextPoints は同じ（点は開いた数だけで決まる）。canOpen は、まだ開ける枠があるか。
  function view(state) {
    const question = currentQuestion(state);
    const outcome = state.phase === "question" ? null : state.outcomes[state.index];
    const opened = outcome ? outcome.opened : state.opened;
    const openedBoxes = outcome ? outcome.openedBoxes : state.openedBoxes;
    const count = question.boxes.length;
    const chosen =
      outcome && outcome.result === "incorrect" ? question.choices.find((choice) => choice.id === outcome.chosenId) : null;
    const answerChoice = question.choices.find((choice) => choice.id === question.player.id);
    return {
      phase: state.phase,
      number: state.index + 1,
      total: state.questions.length,
      answered: state.outcomes.length,
      score: totalScore(state),
      // Wikipedia のみの印は、答えたあとだけ渡す（出題中は手がかりにならない印で気を散らさない。UX 改善リスト 12）
      boxes: question.boxes.map((box, index) => {
        const open = openedBoxes.includes(index);
        const entry = { key: box.key, label: box.label, open, text: open || outcome ? box.text : null, gapsBefore: box.gapsBefore.slice() };
        if (outcome) entry.wikiOnly = box.wikiOnly;
        return entry;
      }),
      opened,
      points: state.phase === "question" ? score(count, opened) : null,
      nextPoints: state.phase === "question" && opened < count ? score(count, opened + 1) : null,
      canOpen: state.phase === "question" && state.opened < count,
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
            profile: answerChoice ? answerChoice.profile : null,
            chosen: chosen ? chosen.profile : null,
          }
        : null,
    };
  }

  // ── 結果とシェア ─────────────────────────────────────────

  // 枠はどれからでも開けるので、「何枠目」ではなく「何枠開いて」と書く
  function resultText(result, boxCount, opened) {
    if (result === "correct") return boxCount + "枠中" + opened + "枠開いて正解";
    return LABELS.result[result];
  }

  // 称号（UX 改善リスト 13）。得点 ÷ 満点の割合で決める。満点は問数 × 10
  function rankOf(points, total) {
    const max = total * MAX_POINTS;
    const ratio = max > 0 ? points / max : 0;
    return (RANKS.find((rank) => ratio >= rank.min) || RANKS[RANKS.length - 1]).title;
  }

  function summary(state) {
    const rows = state.outcomes.map((outcome, index) => {
      const question = state.questions[index];
      const answerChoice = question.choices.find((choice) => choice.id === question.player.id);
      const chosen =
        outcome.result === "incorrect" ? question.choices.find((choice) => choice.id === outcome.chosenId) : null;
      return {
        number: index + 1,
        name: question.player.name,
        result: outcome.result,
        points: outcome.points,
        opened: outcome.opened,
        boxCount: question.boxes.length,
        text: resultText(outcome.result, question.boxes.length, outcome.opened),
        profile: answerChoice ? answerChoice.profile : null,
        chosen: chosen ? chosen.profile : null,
      };
    });
    const score = totalScore(state);
    const shown = (entry) => entry && entry.career.some((box) => box.wikiOnly);
    return {
      score,
      correct: rows.filter((row) => row.result === "correct").length,
      total: state.questions.length,
      finished: state.phase === "finished",
      rank: rankOf(score, state.questions.length),
      // 答え合わせで見せた経歴に Wikipedia のみの枠があったか（結果に注記を 1 回だけ出す。UX 改善リスト 12）
      wikiNote: rows.some((row) => shown(row.profile) || shown(row.chosen)),
      rows,
    };
  }

  // シェア文（2026-12-06 に組み直し）。1 行目はタイトル（＼ ／ で挟む。全角の記号）、2 行目は副題と問数、
  // 3 行目は称号（「称号：紫の語り部」）、4 行目は点（🏆 と満点）、5 行目は正誤の並びと正解数、6 行目は出題の設定（ヒント・対象）。
  // 称号は同じ日の Kou「画像シェアにも大きく表示したいね、普通のシェアにも」で足した（それまでは入れなかった）。
  // 称号は点と問数から決め直す（rankOf。結果の画面と同じ）。選手の名前と偏差値は入れない。
  function shareText(result, setting) {
    return [
      "＼ " + NAME + " ／",
      SUBTITLE + " " + result.total + "問チャレンジ",
      "称号：" + rankOf(result.score, result.total),
      "🏆 " + result.score + "点 / " + result.total * MAX_POINTS + "点",
      result.rows.map((row) => SHARE_MARKS[row.result]).join("") + "（" + result.correct + "/" + result.total + "）",
      "出題：" + settingLabel(setting),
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
    // 難易度の付いた項目（2026-12-06 より前の設定）は、いまの設定と合わない
    const found = stats.settings.find(
      (entry) =>
        isPlainObject(entry) &&
        entry.mode === wanted.mode &&
        entry.target === wanted.target &&
        (entry.difficulty === undefined || entry.difficulty === null)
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
    MAX_DISTRACTOR_REPEAT,
    MODES,
    TARGETS,
    ERAS,
    LABELS,
    RANKS,
    settings,
    targetOptions,
    isValidSetting,
    settingLabel,
    yearsText,
    rankOf,
    profile,
    isValidData,
    pool,
    poolInfo,
    boxes,
    careerKey,
    groupOf,
    nationalityCoverage,
    score,
    start,
    openBox,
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
