// Career Path SANGA（サンガ選手の経歴クイズ）の規則 public/assets/career-quiz-core.js のテスト。
//
// 使い方: node tools/check-career-quiz-core.mjs（npm run check:career-quiz から呼ぶ）
//
// 選手は作り物で、実在の選手・学校・クラブではない。最後に実データ（public/data/career-quiz.json と
// tools/validate-career-quiz.js の件数）でも同じことを確かめる。ページ（career-quiz.html）が実データを
// 読むので、どちらかが無ければ失敗する（2026-12-05 まで、無いあいだは飛ばしていた）。
// 仕様は docs/career-quiz.md。

import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const corePath = path.join(repoRoot, "public", "assets", "career-quiz-core.js");
const dataPath = path.join(repoRoot, "public", "data", "career-quiz.json");
const validatorPath = path.join(repoRoot, "tools", "validate-career-quiz.js");

const coreSource = fs.readFileSync(corePath, "utf8");
// 同じ文脈で読む。別の文脈で読むと、返ってきた配列やオブジェクトが deepStrictEqual で別物になる。
vm.runInThisContext(coreSource, { filename: corePath });
const core = globalThis.CareerQuizCore;

// ── テストの道具 ─────────────────────────────────────────

// 種つきの疑似乱数（mulberry32）。同じ種からは同じ並びが出る。
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POSITIONS = ["GK", "DF", "MF", "FW"];
const STAGE_KEYS_BY_COUNT = [
  [],
  ["high"],
  ["juniorHigh", "high"],
  ["elementary", "juniorHigh", "high"],
  ["elementary", "juniorHigh", "high", "university"],
];
const STAGE_TEXT = { elementary: "第一少年団", juniorHigh: "北中学校", high: "東高等学校", university: "西大学" };
const PRO_KINDS = ["", "京都", "北クラブ→京都", "京都→南クラブ（期限付き）→京都→東クラブ"];

let serial = 0;

// 作り物の選手を 1 人作る。eligible は、作り物の学校名がどれも見分けられる前提で付ける。
// 学校名を指定しないときは、学校名の後ろに id を付けて、選手ごとに経歴が違うようにする
// （同じ経歴の人は四択に並べないため。同じ経歴を試すときは stages を渡す）。
function makePlayer({ group = "ob", position, stageCount = 0, stages, pro = "", name, wikiOnly, proWikiOnly, nationality }) {
  serial += 1;
  const id = `T${String(serial).padStart(3, "0")}`;
  const schoolStages = stages || Object.fromEntries(STAGE_KEYS_BY_COUNT[stageCount].map((key) => [key, `${STAGE_TEXT[key]}（${id}）`]));
  const count = Object.keys(schoolStages).length;
  const player = {
    id,
    name: name || `選手${id}`,
    group,
    position: position || POSITIONS[serial % POSITIONS.length],
    stages: { ...schoolStages, ...(pro ? { pro } : {}) },
    eligible: {
      school: count >= 2,
      pro: pro.split("→").some((club) => club !== "" && club.replace("（期限付き）", "") !== "京都"),
      schoolStages: count,
    },
  };
  if (wikiOnly) player.wikiOnly = wikiOnly;
  if (proWikiOnly) player.proWikiOnly = proWikiOnly;
  if (nationality) player.nationality = nationality;
  return player;
}

// 16 通りの設定をひととおり試すための選手たち。
// 2026/2027シーズンのチームは（学校段 5 通り × プロ 4 通り）を 1 人ずつで 20 人、OB は 3 人ずつで 60 人。
// さらに、同じ名前の OB を 2 人（学校段 0、プロあり）足す。合わせて 82 人。
function makeLeague() {
  const players = [];
  for (const [group, each] of [["now", 1], ["ob", 3]]) {
    for (let stageCount = 0; stageCount <= 4; stageCount += 1) {
      for (const pro of PRO_KINDS) {
        for (let i = 0; i < each; i += 1) {
          // 学校段 0 の人はプロ経歴だけなので、クラブ名にも番号を付けて経歴を分ける
          players.push(makePlayer({ group, stageCount, pro: pro.replace("クラブ", `クラブ${players.length}`) }));
        }
      }
    }
  }
  players.push(makePlayer({ group: "ob", position: "FW", pro: "北クラブ→京都", name: "同名選手" }));
  players.push(makePlayer({ group: "ob", position: "FW", pro: "西クラブ→京都（期限付き）", name: "同名選手" }));
  return players;
}

const LEAGUE = makeLeague();

// makeLeague() の作り方から手で数えた人数。[人数, 名前の種類]
const LEAGUE_POOLS = [
  ["school", "current", null, 12, 12],
  ["pro", "current", null, 10, 10],
  ["school", "ob", "easy", 24, 24],
  ["school", "ob", "normal", 12, 12],
  ["school", "ob", "mixed", 36, 36],
  ["pro", "ob", "easy", 12, 12],
  ["pro", "ob", "normal", 12, 12],
  ["pro", "ob", "hard", 8, 7],
  ["pro", "ob", "mixed", 32, 31],
  ["school", "all", "easy", 32, 32],
  ["school", "all", "normal", 16, 16],
  ["school", "all", "mixed", 48, 48],
  ["pro", "all", "easy", 16, 16],
  ["pro", "all", "normal", 16, 16],
  ["pro", "all", "hard", 10, 9],
  ["pro", "all", "mixed", 42, 41],
];

function settingKey(setting) {
  return `${setting.mode}/${setting.target}/${setting.difficulty}`;
}

// ポジションが同じか。「DF/MF」のような併記は、登録が 1 つでも重なれば同じ（2026-12-06 の決定）。
function sharesPosition(a, b) {
  return a.split("/").some((position) => b.split("/").includes(position));
}

// 1 回ぶんが決まりを守っているか（実データでも使う）。
function assertRunIsSound(players, setting, state, label) {
  const members = core.pool(players, setting);
  const memberIds = new Set(members.map((player) => player.id));
  const byId = new Map(members.map((player) => [player.id, player]));
  const info = core.poolInfo(players, setting);

  assert.equal(state.questions.length, info.questions, `${label}: 問数`);
  const answerIds = state.questions.map((question) => question.player.id);
  const answerNames = state.questions.map((question) => question.player.name);
  assert.equal(new Set(answerIds).size, answerIds.length, `${label}: 同じ id が 2 度出た`);
  assert.equal(new Set(answerNames).size, answerNames.length, `${label}: 正解に同じ名前が 2 度出た`);

  for (const question of state.questions) {
    const answer = byId.get(question.player.id);
    assert.ok(answer, `${label}: 正解が対象の外`);
    assert.ok(question.boxes.length >= 1, `${label}: 枠が無い問`);
    assert.equal(question.choices.length, core.CHOICE_COUNT, `${label}: 四択の数`);
    const names = question.choices.map((choice) => choice.name);
    assert.equal(new Set(names).size, names.length, `${label}: 四択に同じ名前`);
    assert.equal(question.choices.filter((choice) => choice.id === answer.id).length, 1, `${label}: 四択に正解が 1 人`);
    for (const choice of question.choices) {
      assert.ok(memberIds.has(choice.id), `${label}: 不正解が対象の外`);
      assert.equal(choice.name, byId.get(choice.id).name, `${label}: 名前に何か足されている`);
      assert.deepEqual(Object.keys(choice), ["id", "name"], `${label}: 選択肢に名前以外が入っている`);
    }
    // 同じ経歴（その問の段階で見える枠の並び）の人どうしが、四択に並ばない（2026-12-06 案 A）。
    const keys = question.choices.map((choice) => core.careerKey(byId.get(choice.id), setting.mode));
    assert.equal(new Set(keys).size, keys.length, `${label}: 四択に同じ経歴の人が並んだ（${question.choices.map((choice) => choice.id).join(", ")}）`);
    // 国籍の区分が無いデータでは、不正解はいつも設定の対象から決まる（段 1）。
    assert.equal(question.choiceStage, 1, `${label}: 不正解を対象の外から足した`);
    // 同じポジションを優先しているか。引ける人数のぶんだけ、同じポジションが入っているはず。
    // 引ける人数は、名前も経歴も答えと違う同じポジションの人の、名前の数と経歴の数の少ないほう。
    const answerKey = core.careerKey(answer, setting.mode);
    const samePosition = members.filter(
      (player) =>
        sharesPosition(player.position, answer.position) &&
        player.name !== answer.name &&
        core.careerKey(player, setting.mode) !== answerKey
    );
    const reachable = Math.min(
      new Set(samePosition.map((player) => player.name)).size,
      new Set(samePosition.map((player) => core.careerKey(player, setting.mode))).size
    );
    const picked = question.choices.filter(
      (choice) => choice.id !== answer.id && sharesPosition(byId.get(choice.id).position, answer.position)
    ).length;
    assert.equal(picked, Math.min(core.CHOICE_COUNT - 1, reachable), `${label}: 同じポジションの優先`);
  }
}

// いつも正解を、決まった枠数だけ開いてから答える。
function playAll(state, openCount = 1) {
  let current = state;
  while (current.phase !== "finished") {
    for (let i = 1; i < openCount; i += 1) current = core.openNext(current);
    current = core.answer(current, current.questions[current.index].player.id);
    current = core.advance(current);
  }
  return current;
}

function wrongChoice(state) {
  const question = state.questions[state.index];
  return question.choices.find((choice) => choice.id !== question.player.id).id;
}

// ── 読み込み ──────────────────────────────────────────

test("core は window があれば window に、無ければ globalThis に生える", () => {
  assert.equal(typeof core, "object");
  const sandbox = { window: {} };
  vm.runInNewContext(coreSource, sandbox);
  assert.equal(typeof sandbox.window.CareerQuizCore.start, "function");
  assert.equal(sandbox.CareerQuizCore, undefined);
  assert.ok(Object.isFrozen(core));
});

test("core は画面・通信・端末の保存領域に触れない", () => {
  const code = coreSource
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
  for (const word of ["document", "fetch(", "XMLHttpRequest", "navigator", "location", "localStorage", "sessionStorage", "indexedDB", "cookie", "Date"]) {
    assert.ok(!code.includes(word), `career-quiz-core.js に ${word} がある`);
  }
  assert.equal(code.split("Math.random").length - 1, 1, "Math.random は、乱数が渡されないときの既定の 1 か所だけ");
  assert.equal(code.split("window").length - 1, 2, "window は、最後の 1 行（生やす先を決める）だけ");
});

test("名前・副題・ハッシュタグ・URL・識別子", () => {
  assert.equal(core.NAME, "Career Path SANGA");
  assert.equal(core.SUBTITLE, "サンガ選手の経歴クイズ");
  assert.equal(core.HASHTAG, "#キャリアパスサンガ");
  assert.equal(core.PAGE_URL, "https://sangasanga.stars.ne.jp/career-quiz.html");
  assert.equal(core.QUIZ_ID, "career-quiz");
  assert.equal(core.MAX_QUESTIONS, 10);
  assert.equal(core.CHOICE_COUNT, 4);
  assert.equal(core.DEVIATION_MIN_COUNT, 100);
});

// ── 設定 ─────────────────────────────────────────────

test("選べる設定は 16 通りで、2026/2027シーズンのチームには難易度が無い", () => {
  const keys = core.settings().map(settingKey);
  assert.deepEqual(keys.slice().sort(), LEAGUE_POOLS.map(([mode, target, difficulty]) => `${mode}/${target}/${difficulty}`).sort());
  assert.equal(keys.length, 16);
  assert.equal(new Set(keys).size, 16);
  for (const setting of core.settings()) {
    assert.ok(core.isValidSetting(setting));
    assert.equal(setting.difficulty === null, setting.target === "current");
  }
});

test("難易度の選択肢: 2026/2027シーズンのチームは無し、学生時代のみに「むずかしい」は無い、初期値は「ふつう」", () => {
  assert.deepEqual(core.difficultyOptions("school", "current"), []);
  assert.deepEqual(core.difficultyOptions("pro", "current"), []);
  for (const target of ["ob", "all"]) {
    assert.deepEqual(core.difficultyOptions("school", target), [
      { value: "easy", label: "やさしい" },
      { value: "normal", label: "ふつう" },
      { value: "mixed", label: "指定なし（混ぜる）" },
    ]);
    assert.deepEqual(core.difficultyOptions("pro", target), [
      { value: "easy", label: "やさしい" },
      { value: "normal", label: "ふつう" },
      { value: "hard", label: "むずかしい" },
      { value: "mixed", label: "指定なし（混ぜる）" },
    ]);
  }
  assert.equal(core.DEFAULT_DIFFICULTY, "normal");
  assert.deepEqual(core.difficultyOptions("school", "somewhere"), []);
});

test("選べない設定をはじく", () => {
  const invalid = [
    { mode: "school", target: "ob", difficulty: "hard" },
    { mode: "school", target: "all", difficulty: "hard" },
    { mode: "school", target: "current", difficulty: "easy" },
    { mode: "pro", target: "current", difficulty: "mixed" },
    { mode: "pro", target: "ob", difficulty: null },
    { mode: "pro", target: "ob" },
    { mode: "both", target: "ob", difficulty: "easy" },
    { mode: "pro", target: "everyone", difficulty: "easy" },
    null,
  ];
  for (const setting of invalid) {
    assert.equal(core.isValidSetting(setting), false, JSON.stringify(setting));
    assert.deepEqual(core.pool(LEAGUE, setting), []);
    assert.equal(core.start(LEAGUE, setting, seeded(1)), null);
    assert.equal(core.poolInfo(LEAGUE, setting).playable, false);
  }
  assert.ok(core.isValidSetting({ mode: "school", target: "current" }), "2026/2027シーズンのチームは difficulty を省いてもよい");
  assert.deepEqual(core.start(LEAGUE, { mode: "school", target: "current" }, seeded(1)).setting, {
    mode: "school",
    target: "current",
    difficulty: null,
  });
});

// ── 出題の対象 ──────────────────────────────────────────

test("16 通りの設定の人数（作り物）", () => {
  for (const [mode, target, difficulty, size, names] of LEAGUE_POOLS) {
    const setting = { mode, target, difficulty };
    const info = core.poolInfo(LEAGUE, setting);
    assert.equal(core.pool(LEAGUE, setting).length, size, settingKey(setting));
    assert.deepEqual(info, { size, names, questions: Math.min(10, names), playable: true }, settingKey(setting));
  }
});

test("「指定なし（混ぜる）」の人数は、やさしい・ふつう（・むずかしい）の合計", () => {
  for (const target of ["ob", "all"]) {
    for (const mode of ["school", "pro"]) {
      const sizes = Object.fromEntries(
        core.difficultyOptions(mode, target).map(({ value }) => [value, core.pool(LEAGUE, { mode, target, difficulty: value }).length])
      );
      const { mixed, ...tiers } = sizes;
      assert.equal(mixed, Object.values(tiers).reduce((a, b) => a + b, 0), `${mode}/${target}`);
    }
  }
});

test("対象の絞り方: 区分、出題できるか、学校段の数", () => {
  const ids = (setting) => new Set(core.pool(LEAGUE, setting).map((player) => player.id));
  for (const player of LEAGUE) {
    const count = player.eligible.schoolStages;
    assert.equal(ids({ mode: "school", target: "current", difficulty: null }).has(player.id), player.group === "now" && player.eligible.school);
    assert.equal(ids({ mode: "pro", target: "ob", difficulty: "mixed" }).has(player.id), player.group === "ob" && player.eligible.pro);
    assert.equal(ids({ mode: "school", target: "all", difficulty: "easy" }).has(player.id), player.eligible.school && count >= 3);
    assert.equal(ids({ mode: "school", target: "all", difficulty: "normal" }).has(player.id), player.eligible.school && count === 2);
    assert.equal(ids({ mode: "pro", target: "all", difficulty: "easy" }).has(player.id), player.eligible.pro && count >= 3);
    assert.equal(ids({ mode: "pro", target: "all", difficulty: "normal" }).has(player.id), player.eligible.pro && (count === 1 || count === 2));
    assert.equal(ids({ mode: "pro", target: "all", difficulty: "hard" }).has(player.id), player.eligible.pro && count === 0);
  }
});

test("対象が 10 人未満ならその人数だけ出し、名前が 4 種類未満なら遊べない", () => {
  const setting = { mode: "school", target: "ob", difficulty: "normal" };
  const seven = Array.from({ length: 7 }, () => makePlayer({ stageCount: 2 }));
  assert.deepEqual(core.poolInfo(seven, setting), { size: 7, names: 7, questions: 7, playable: true });
  assert.equal(core.start(seven, setting, seeded(3)).questions.length, 7);

  const four = seven.slice(0, 4);
  assert.deepEqual(core.poolInfo(four, setting), { size: 4, names: 4, questions: 4, playable: true });
  const state = core.start(four, setting, seeded(3));
  assert.equal(state.questions.length, 4);
  for (const question of state.questions) {
    assert.deepEqual(question.choices.map((choice) => choice.id).sort(), four.map((player) => player.id).sort());
  }

  const three = seven.slice(0, 3);
  assert.deepEqual(core.poolInfo(three, setting), { size: 3, names: 3, questions: 3, playable: false });
  assert.equal(core.start(three, setting, seeded(3)), null);

  // 4 人いても、同じ名前が 2 人なら名前は 3 種類。四択が作れない。
  const sameName = three.concat([makePlayer({ stageCount: 2, name: three[0].name })]);
  assert.deepEqual(core.poolInfo(sameName, setting), { size: 4, names: 3, questions: 3, playable: false });
  assert.equal(core.start(sameName, setting, seeded(3)), null);

  assert.deepEqual(core.poolInfo([], setting), { size: 0, names: 0, questions: 0, playable: false });
  assert.deepEqual(core.pool(null, setting), []);
});

// ── 枠 ──────────────────────────────────────────────

test("枠: 空の学校段は枠もラベルも作らず、ラベルを詰め直さない", () => {
  const player = makePlayer({ stages: { juniorHigh: "北中学校", university: "西大学" }, wikiOnly: ["university"] });
  assert.deepEqual(core.boxes(player, "school"), [
    { key: "juniorHigh", label: "中学", text: "北中学校", wikiOnly: false },
    { key: "university", label: "大学", text: "西大学", wikiOnly: true },
  ]);
  const all = makePlayer({ stageCount: 4 });
  assert.deepEqual(core.boxes(all, "school").map((box) => box.label), ["小学", "中学", "高校", "大学"]);
  assert.deepEqual(core.boxes(makePlayer({ stageCount: 0 }), "school"), []);
});

test("枠: 学校段の中の「→」は分けず、1 段 1 枠のまま", () => {
  const player = makePlayer({ stages: { elementary: "第一少年団→第二少年団（南小学校）", high: "東高等学校" } });
  assert.deepEqual(core.boxes(player, "school").map((box) => box.text), ["第一少年団→第二少年団（南小学校）", "東高等学校"]);
});

test("枠: プロも含むでは 1 クラブ 1 枠。前後の空白と空の要素を除き、京都と（期限付き）は残す", () => {
  const player = makePlayer({
    stages: { high: "東高等学校" },
    pro: " 京都 →南クラブ（期限付き）→→ 京都→東クラブ ",
    proWikiOnly: [1, 3],
  });
  assert.deepEqual(core.boxes(player, "pro"), [
    { key: "high", label: "高校", text: "東高等学校", wikiOnly: false },
    { key: "pro1", label: "プロ1", text: "京都", wikiOnly: false },
    { key: "pro2", label: "プロ2", text: "南クラブ（期限付き）", wikiOnly: true },
    { key: "pro3", label: "プロ3", text: "京都", wikiOnly: false },
    { key: "pro4", label: "プロ4", text: "東クラブ", wikiOnly: true },
  ]);
});

test("枠: 学生時代のみにはプロの枠が出ない。プロ経歴が無ければプロも含むでも出ない", () => {
  const withPro = makePlayer({ stageCount: 2, pro: "北クラブ→京都", proWikiOnly: [0, 1] });
  assert.deepEqual(core.boxes(withPro, "school").map((box) => box.key), ["juniorHigh", "high"]);
  assert.deepEqual(core.boxes(withPro, "pro").map((box) => box.key), ["juniorHigh", "high", "pro1", "pro2"]);
  assert.deepEqual(core.boxes(makePlayer({ stageCount: 3 }), "pro").map((box) => box.key), ["elementary", "juniorHigh", "high"]);
});

// ── 得点 ─────────────────────────────────────────────

test("得点表", () => {
  const table = (n) => Array.from({ length: n }, (_, index) => core.score(n, index + 1));
  assert.deepEqual(table(1), [10]);
  assert.deepEqual(table(2), [10, 5]);
  assert.deepEqual(table(3), [10, 7, 4]);
  assert.deepEqual(table(4), [10, 8, 5, 3]);
  assert.deepEqual(table(5), [10, 8, 6, 4, 2]);
  assert.deepEqual(table(6), [10, 9, 7, 5, 4, 2]);
  assert.equal(core.score(22, 22), 1);
});

test("得点: 1 枠目は 10 点、正解は 1 点以上、開くほど増えない、整数で切り上げ", () => {
  for (let n = 1; n <= 40; n += 1) {
    assert.equal(core.score(n, 1), 10);
    for (let k = 1; k <= n; k += 1) {
      const points = core.score(n, k);
      assert.ok(Number.isInteger(points) && points >= 1 && points <= 10, `N=${n} k=${k}`);
      if (k > 1) assert.ok(points <= core.score(n, k - 1), `N=${n} k=${k} で増えた`);
      // 切り上げ: points は、points × n ≥ 10 × (n − k + 1) を満たすいちばん小さい整数。
      assert.ok(points * n >= 10 * (n - k + 1) && (points - 1) * n < 10 * (n - k + 1), `N=${n} k=${k}`);
    }
  }
});

test("得点: 範囲の外と整数でない値は 0 点", () => {
  for (const [n, k] of [[0, 1], [4, 0], [4, 5], [4, 1.5], [2.5, 1], ["4", 1], [4, NaN], [-3, 1]]) {
    assert.equal(core.score(n, k), 0, `N=${n} k=${k}`);
  }
});

// ── 四択 ─────────────────────────────────────────────

test("四択: 同じポジションを先に引き、足りないぶんは対象の全体から足す", () => {
  const setting = { mode: "school", target: "ob", difficulty: "normal" };
  const members = [
    ...["FW", "FW", "FW", "FW", "MF", "MF", "DF", "GK"].map((position) => makePlayer({ stageCount: 2, position })),
  ];
  const positionOf = new Map(members.map((player) => [player.id, player.position]));
  const expectedSame = { FW: 3, MF: 1, DF: 0, GK: 0 };
  const filled = new Map(members.map((player) => [player.id, new Set()])); // 正解の選手 → ほかのポジションから足された選手
  for (let seed = 1; seed <= 100; seed += 1) {
    const state = core.start(members, setting, seeded(seed));
    assert.equal(state.questions.length, 8);
    for (const question of state.questions) {
      const position = question.player.position;
      const others = question.choices.filter((choice) => choice.id !== question.player.id);
      const same = others.filter((choice) => positionOf.get(choice.id) === position);
      assert.equal(same.length, expectedSame[position], `seed ${seed} ${position}`);
      assert.equal(question.choices.length, 4);
      for (const choice of others) {
        if (positionOf.get(choice.id) !== position) filled.get(question.player.id).add(choice.id);
      }
    }
    assertRunIsSound(members, setting, state, `seed ${seed}`);
  }
  // 足すぶんは、ほかのポジションの全員から回ごとに選ぶ（決まった顔ぶれにならない）。FW は足さない。
  for (const player of members) {
    const candidates = player.position === "FW" ? [] : members.filter((other) => other.position !== player.position);
    assert.deepEqual([...filled.get(player.id)].sort(), candidates.map((other) => other.id).sort(), `${player.position} ${player.id} に足された選手`);
  }
});

test("四択: 併記のポジション（DF/MF）は、登録が 1 つでも重なる人を同じポジションとして先に引く", () => {
  const setting = { mode: "school", target: "ob", difficulty: "normal" };
  const members = ["DF/MF", "DF", "MF", "MF/FW", "GK", "GK", "GK", "FW", "FW"].map((position) => makePlayer({ stageCount: 2, position }));
  const positionOf = new Map(members.map((player) => [player.id, player.position]));
  // 重なる人（自分を除く）: DF/MF は DF・MF・MF/FW の 3 人、DF は DF/MF の 1 人、MF は DF/MF・MF/FW の 2 人、
  // MF/FW は DF/MF・MF・FW・FW の 4 人、GK はほかの GK の 2 人、FW は MF/FW とほかの FW の 2 人。
  const reachable = { "DF/MF": 3, DF: 1, MF: 2, "MF/FW": 4, GK: 2, FW: 2 };
  for (let seed = 1; seed <= 100; seed += 1) {
    const state = core.start(members, setting, seeded(seed));
    assert.equal(state.questions.length, 9);
    for (const question of state.questions) {
      const mine = question.player.position;
      const others = question.choices.filter((choice) => choice.id !== question.player.id);
      const same = others.filter((choice) => mine.split("/").some((position) => positionOf.get(choice.id).split("/").includes(position)));
      assert.equal(same.length, Math.min(3, reachable[mine]), `seed ${seed} ${mine}`);
    }
    assertRunIsSound(members, setting, state, `seed ${seed}`);
  }
});

test("四択: 不正解は同じ設定の対象からだけ引く", () => {
  const setting = { mode: "pro", target: "ob", difficulty: "hard" };
  const allowed = new Set(core.pool(LEAGUE, setting).map((player) => player.id));
  for (let seed = 1; seed <= 50; seed += 1) {
    for (const question of core.start(LEAGUE, setting, seeded(seed)).questions) {
      for (const choice of question.choices) assert.ok(allowed.has(choice.id), `seed ${seed}`);
    }
  }
});

test("同じ名前の 2 人: 正解としては 1 回に 1 人だけ。1 つの四択に並ばない。名前に区別のラベルを付けない", () => {
  const setting = { mode: "pro", target: "ob", difficulty: "hard" };
  const twins = LEAGUE.filter((player) => player.name === "同名選手");
  assert.equal(twins.length, 2);
  const twinIds = new Set(twins.map((player) => player.id));
  let appeared = 0;
  for (let seed = 1; seed <= 300; seed += 1) {
    const state = core.start(LEAGUE, setting, seeded(seed));
    assert.equal(state.questions.length, 7, "8 人いるが、名前は 7 種類なので 7 問");
    const asAnswer = state.questions.filter((question) => twinIds.has(question.player.id));
    assert.ok(asAnswer.length <= 1, `seed ${seed}: 同じ回に 2 人とも正解として出た`);
    appeared += asAnswer.length;
    for (const question of state.questions) {
      const inChoices = question.choices.filter((choice) => twinIds.has(choice.id));
      assert.ok(inChoices.length <= 1, `seed ${seed}: 1 つの四択に 2 人とも並んだ`);
      for (const choice of inChoices) assert.equal(choice.name, "同名選手");
    }
  }
  assert.equal(appeared, 300, "名前が 7 種類で 7 問なので、どちらか 1 人は毎回出る");
});

test("乱数を固定すると同じ 1 回になる。乱数を省いても動く", () => {
  const setting = { mode: "pro", target: "all", difficulty: "mixed" };
  const first = core.start(LEAGUE, setting, seeded(20261205));
  assert.deepEqual(first, core.start(LEAGUE, setting, seeded(20261205)));
  const others = [1, 2, 3, 4, 5].map((seed) => core.start(LEAGUE, setting, seeded(seed)));
  assert.ok(others.some((state) => JSON.stringify(state) !== JSON.stringify(first)));
  assertRunIsSound(LEAGUE, setting, core.start(LEAGUE, setting), "既定の乱数");
  // 乱数が端の値を返しても壊れない。
  assertRunIsSound(LEAGUE, setting, core.start(LEAGUE, setting, () => 0), "乱数が 0");
  assertRunIsSound(LEAGUE, setting, core.start(LEAGUE, setting, () => 1), "乱数が 1");
  assertRunIsSound(LEAGUE, setting, core.start(LEAGUE, setting, () => 0.999999999), "乱数がほぼ 1");
});

test("16 通りの設定 × 乱数 200 通り: 正解に同じ id・同じ名前が 2 度出ない、四択が決まりどおり", () => {
  for (const setting of core.settings()) {
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = core.start(LEAGUE, setting, seeded(seed * 7919));
      assertRunIsSound(LEAGUE, setting, state, `${settingKey(setting)} seed ${seed}`);
      assert.deepEqual(state.setting, setting);
    }
  }
});

test("並びが偏らない: 正解は四択のどの位置にも出て、出題の順も不正解の顔ぶれも回ごとに変わる", () => {
  const setting = { mode: "school", target: "ob", difficulty: "mixed" };
  const members = core.pool(LEAGUE, setting);
  const byId = new Map(members.map((player) => [player.id, player]));
  const runs = 400;
  const answerSlots = [0, 0, 0, 0]; // 正解が四択の何番目に出たか
  const asked = new Map(); // 選手 → 出題された回数
  const askedFirst = new Set(); // 1 問目に出た選手
  const wrongChoices = new Map(); // 正解の選手 → 不正解として並んだ選手

  for (let seed = 1; seed <= runs; seed += 1) {
    const state = core.start(LEAGUE, setting, seeded(seed * 2654435761));
    askedFirst.add(state.questions[0].player.id);
    for (const question of state.questions) {
      const id = question.player.id;
      answerSlots[question.choices.findIndex((choice) => choice.id === id)] += 1;
      asked.set(id, (asked.get(id) || 0) + 1);
      if (!wrongChoices.has(id)) wrongChoices.set(id, new Set());
      for (const choice of question.choices) {
        if (choice.id !== id) wrongChoices.get(id).add(choice.id);
      }
    }
  }

  // 正解の位置は、4 つにほぼ同じ回数ずつ（1 つあたり 25%）。
  const total = runs * 10;
  for (const [slot, count] of answerSlots.entries()) {
    assert.ok(count > total * 0.2 && count < total * 0.3, `正解が ${slot + 1} 番目に出た回数 ${count} / ${total}`);
  }

  // 対象の全員が出題され、回数も偏らない。1 問目も決まった選手にならない。
  assert.equal(asked.size, members.length, "1 度も出題されない選手がいる");
  const expected = total / members.length;
  for (const [id, count] of asked) {
    assert.ok(count > expected * 0.6 && count < expected * 1.4, `${id} の出題 ${count} 回（期待 ${expected.toFixed(1)} 回）`);
  }
  assert.equal(askedFirst.size, members.length, "1 問目に出ない選手がいる");

  // 不正解は、同じポジションの選手のなかで回ごとに変わる。
  for (const [id, seen] of wrongChoices) {
    const answer = byId.get(id);
    const candidates = members.filter((player) => player.id !== id && player.position === answer.position);
    assert.ok(candidates.length > 3, "この確認は、同じポジションが 4 人以上いる前提");
    assert.deepEqual([...seen].sort(), candidates.map((player) => player.id).sort(), `${id} の不正解の顔ぶれ`);
  }
});

// ── 同じ経歴の人（案 A、2026-12-06） ─────────────────────────────

test("同じ経歴: careerKey はその段階で見える枠のラベルと中身で決まる", () => {
  const stages = { juniorHigh: "同じ中学校", high: "同じ高等学校" };
  const a = makePlayer({ stages, pro: "北クラブ→京都" });
  const b = makePlayer({ stages, pro: "南クラブ→京都" });
  const c = makePlayer({ stages: { juniorHigh: "同じ中学校", high: "別の高等学校" } });
  const d = makePlayer({ stages: { elementary: "同じ中学校", high: "同じ高等学校" } });
  assert.equal(core.careerKey(a, "school"), core.careerKey(b, "school"), "学生時代のみではプロ経歴を見ない");
  assert.notEqual(core.careerKey(a, "pro"), core.careerKey(b, "pro"), "プロも含むではプロ経歴も見る");
  assert.notEqual(core.careerKey(a, "school"), core.careerKey(c, "school"), "1 枠でも中身が違えば別");
  assert.notEqual(core.careerKey(a, "school"), core.careerKey(d, "school"), "ラベル（段）が違えば別");
});

test("同じ経歴の 4 人: 1 人が正解のとき、残りの 3 人は四択に入らない。1 枠だけ違う人は入ってよい", () => {
  const setting = { mode: "school", target: "ob", difficulty: "normal" };
  const stages = { juniorHigh: "同じ中学校", high: "同じ高等学校" };
  const twins = ["甲", "乙", "丙", "丁"].map((mark) => makePlayer({ stages, position: "MF", name: `同経歴${mark}` }));
  const near = makePlayer({ stages: { juniorHigh: "同じ中学校", high: "別の高等学校" }, position: "MF", name: "一枠違い" });
  const others = Array.from({ length: 6 }, () => makePlayer({ stageCount: 2 }));
  const players = twins.concat([near], others);
  const twinIds = new Set(twins.map((player) => player.id));
  let asked = 0;
  let nearWithTwin = 0;
  for (let seed = 1; seed <= 300; seed += 1) {
    const state = core.start(players, setting, seeded(seed));
    assertRunIsSound(players, setting, state, `seed ${seed}`);
    for (const question of state.questions) {
      if (!twinIds.has(question.player.id)) continue;
      asked += 1;
      const ids = question.choices.map((choice) => choice.id);
      assert.equal(ids.filter((id) => twinIds.has(id)).length, 1, `seed ${seed}: 同じ経歴の人が四択に並んだ`);
      if (ids.includes(near.id)) nearWithTwin += 1;
    }
  }
  assert.ok(asked > 0, "同じ経歴の人が正解になる回があった");
  assert.ok(nearWithTwin > 0, "1 枠だけ違う人は、同じ経歴の人の四択に入ることがある");
  // 人数の表示は変えない（同じ経歴の人も出題の対象）
  assert.deepEqual(core.poolInfo(players, setting), { size: 11, names: 11, questions: 10, playable: true });
});

// 同じ経歴を外す前の四択の作り方（2026-12-05 の版）を、テストの中に写したもの。
// 経歴がみな違うデータでは、いまの版と同じ問題が出ること（乱数の使い方を変えていないこと）を確かめる。
function previousStart(players, setting, rng) {
  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.min(i, Math.floor(rng() * (i + 1)));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  const members = core.pool(players, setting);
  const answers = [];
  const used = new Set();
  for (const player of shuffle(members)) {
    if (answers.length === core.MAX_QUESTIONS) break;
    if (used.has(player.name)) continue;
    used.add(player.name);
    answers.push(player);
  }
  return answers.map((answer) => {
    const others = members.filter((player) => player.name !== answer.name);
    const samePosition = shuffle(others.filter((player) => player.position === answer.position));
    const rest = shuffle(others.filter((player) => player.position !== answer.position));
    const picked = [];
    const names = new Set();
    for (const player of samePosition.concat(rest)) {
      if (picked.length === core.CHOICE_COUNT - 1) break;
      if (names.has(player.name)) continue;
      names.add(player.name);
      picked.push(player);
    }
    return { answer: answer.id, choices: shuffle([answer].concat(picked)).map((player) => player.id) };
  });
}

test("国籍の区分が無く、経歴がみな違うデータでは、前の版と同じ問題が出る（乱数の使い方は変えていない）", () => {
  for (const setting of core.settings()) {
    for (let seed = 1; seed <= 50; seed += 1) {
      const now = core.start(LEAGUE, setting, seeded(seed * 31));
      const before = previousStart(LEAGUE, setting, seeded(seed * 31));
      assert.deepEqual(
        now.questions.map((question) => ({ answer: question.player.id, choices: question.choices.map((choice) => choice.id) })),
        before,
        `${settingKey(setting)} seed ${seed}`
      );
    }
  }
});

// ── 国籍の区分（2026-12-06 から実データにもある） ─────────────────────────

// 区分があるデータで、1 回ぶんが決まりを守っているか。段（stage）の数を返す。
function assertGroupedRun(players, setting, state, label) {
  const byId = new Map(players.map((player) => [player.id, player]));
  const members = new Set(core.pool(players, setting).map((player) => player.id));
  const stages = [0, 0, 0, 0, 0];
  for (const question of state.questions) {
    const answer = byId.get(question.player.id);
    assert.ok(members.has(answer.id), `${label}: 正解は設定の対象から`);
    assert.equal(question.choices.length, core.CHOICE_COUNT, `${label}: 四択の数`);
    const names = question.choices.map((choice) => choice.name);
    assert.equal(new Set(names).size, names.length, `${label}: 四択に同じ名前`);
    const keys = question.choices.map((choice) => core.careerKey(byId.get(choice.id), setting.mode));
    assert.equal(new Set(keys).size, keys.length, `${label}: 四択に同じ経歴`);
    stages[question.choiceStage] += 1;
    if (question.choiceStage < 4) {
      for (const choice of question.choices) {
        assert.equal(core.groupOf(byId.get(choice.id)), core.groupOf(answer), `${label}: ${answer.id} の四択に別の区分`);
      }
    }
  }
  return stages;
}

function groupedLeague(foreignInPool, { foreignOutsidePool = 0, foreignNow = 0 } = {}) {
  // 設定は学生時代のみ・OB・ふつう（学校段 2）。日本人は対象に 8 人。
  const players = [];
  for (let i = 0; i < 8; i += 1) players.push(makePlayer({ stageCount: 2, nationality: "jp" }));
  for (let i = 0; i < foreignInPool; i += 1) players.push(makePlayer({ stageCount: 2, nationality: "br" }));
  // 対象の外（OB だが学校段が 1 つで、学生時代のみには出ない）
  for (let i = 0; i < foreignOutsidePool; i += 1) players.push(makePlayer({ stageCount: 1, nationality: "kr" }));
  // 範囲の外（2026/2027シーズンのチーム）
  for (let i = 0; i < foreignNow; i += 1) players.push(makePlayer({ group: "now", stageCount: 2, nationality: "br" }));
  return players;
}

test("国籍の区分: 答えが外国籍なら 4 つとも外国籍、日本人なら 4 つとも日本人（対象で足りるとき）", () => {
  const setting = { mode: "school", target: "ob", difficulty: "normal" };
  const players = groupedLeague(5);
  for (let seed = 1; seed <= 200; seed += 1) {
    const stages = assertGroupedRun(players, setting, core.start(players, setting, seeded(seed)), `seed ${seed}`);
    assert.deepEqual(stages, [0, 10, 0, 0, 0], `seed ${seed}: 対象だけで決まる`);
  }
});

test("国籍の区分: 対象で足りないときは、同じ範囲のデータ → データ全体 → 別の区分の順に広げる", () => {
  const setting = { mode: "school", target: "ob", difficulty: "normal" };
  const cases = [
    // [説明, データ, 外国籍が正解の問で決まる段]
    ["対象の外国籍 3 人。範囲（OB）の対象外に 2 人", groupedLeague(3, { foreignOutsidePool: 2 }), 2],
    ["対象の外国籍 1 人。OB にはほかに居ず、2026/2027シーズンのチームに 3 人", groupedLeague(1, { foreignNow: 3 }), 3],
    ["データ全体でも外国籍が 2 人", groupedLeague(1, { foreignNow: 1 }), 4],
  ];
  for (const [label, players, expected] of cases) {
    const byId = new Map(players.map((player) => [player.id, player]));
    let seen = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = core.start(players, setting, seeded(seed));
      assertGroupedRun(players, setting, state, `${label} seed ${seed}`);
      for (const question of state.questions) {
        if (core.groupOf(byId.get(question.player.id)) !== "foreign") {
          assert.equal(question.choiceStage, 1, `${label}: 日本人の問は対象だけで決まる`);
          continue;
        }
        seen += 1;
        assert.equal(question.choiceStage, expected, `${label} seed ${seed}`);
        const foreign = question.choices.filter((choice) => core.groupOf(byId.get(choice.id)) === "foreign").length;
        if (expected < 4) assert.equal(foreign, 4, `${label}: 4 つとも外国籍`);
        else assert.equal(foreign, 2, `${label}: データにいる外国籍は全部入り、残りを日本人で足す`);
      }
    }
    assert.ok(seen > 0, `${label}: 外国籍の選手が正解になる回があった`);
  }
});

test("国籍の区分: 同じ名前の 2 人（外国籍）は同じ問に並ばない。広げた先から正解は出ない", () => {
  const setting = { mode: "pro", target: "ob", difficulty: "hard" };
  const players = [];
  for (let i = 0; i < 4; i += 1) players.push(makePlayer({ pro: `北クラブ${i}→京都`, nationality: "br" }));
  players.push(makePlayer({ pro: "西クラブ→京都", name: "同名外国籍", nationality: "br" }));
  players.push(makePlayer({ pro: "東クラブ→京都（期限付き）", name: "同名外国籍", nationality: "br" }));
  for (let i = 0; i < 6; i += 1) players.push(makePlayer({ stageCount: 2, pro: `南クラブ${i}→京都`, nationality: "jp" }));
  const members = new Set(core.pool(players, setting).map((player) => player.id));
  for (let seed = 1; seed <= 200; seed += 1) {
    const state = core.start(players, setting, seeded(seed));
    assertGroupedRun(players, setting, state, `seed ${seed}`);
    for (const question of state.questions) {
      assert.ok(members.has(question.player.id), "正解は設定の対象から");
      assert.ok(question.choices.filter((choice) => choice.name === "同名外国籍").length <= 1);
    }
  }
});

test("国籍の区分: 実データと同じ大きさの作り物（7 人に 1 人を外国籍）で 16 通り × 乱数 200 通り。段 4 は出ない", (t) => {
  // 実データの経歴に、作り物の国籍を機械的に付ける（id の並びで 7 人に 1 人）。本物の国籍ではない。
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const players = data.players.map((player, index) => ({ ...player, nationality: index % 7 === 3 ? "br" : "jp" }));
  assert.equal(core.isValidData({ ...data, players }), true);
  const stages = [0, 0, 0, 0, 0];
  for (const setting of core.settings()) {
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = core.start(players, setting, seeded(seed * 7919));
      assert.ok(state, `${settingKey(setting)}: 始められる`);
      assertGroupedRun(players, setting, state, `${settingKey(setting)} seed ${seed}`).forEach(
        (count, stage) => (stages[stage] += count)
      );
    }
  }
  t.diagnostic(`四択が決まった段: 1=${stages[1]} 2=${stages[2]} 3=${stages[3]} 4=${stages[4]}`);
  assert.equal(stages[4], 0, "別の区分から足すことは無い");
});

test("国籍の区分: 欄が全員に有るか、全員に無いか。途中までのデータと、形の違う値は受け付けない", () => {
  const players = groupedLeague(4);
  const good = { version: 1, generated: "test", quiz: "career-quiz", players };
  assert.equal(core.nationalityCoverage(players), "all");
  assert.equal(core.isValidData(good), true);
  const none = players.map(({ nationality, ...rest }) => rest);
  assert.equal(core.nationalityCoverage(none), "none");
  assert.equal(core.isValidData({ ...good, players: none }), true);
  const partial = none.slice(0, 5).concat(players.slice(5));
  assert.equal(core.nationalityCoverage(partial), "partial");
  assert.equal(core.isValidData({ ...good, players: partial }), false, "途中まで入ったデータ");
  for (const bad of ["JP", "jpn", "j", "", 1, null]) {
    const data = { ...good, players: players.map((player, index) => (index === 0 ? { ...player, nationality: bad } : player)) };
    assert.equal(core.isValidData(data), false, `nationality: ${JSON.stringify(bad)}`);
  }
  assert.equal(core.groupOf({ nationality: "jp" }), "jp");
  assert.equal(core.groupOf({ nationality: "kr" }), "foreign");
});

test("start は選手のデータを書き換えない", () => {
  const before = JSON.stringify(LEAGUE);
  playAll(core.start(LEAGUE, { mode: "pro", target: "all", difficulty: "mixed" }, seeded(9)), 3);
  assert.equal(JSON.stringify(LEAGUE), before);
});

// ── 問の進み方 ──────────────────────────────────────────

const RUN_SETTING = { mode: "pro", target: "ob", difficulty: "easy" };

test("出題: 1 枠目だけ開いて始まり、閉じた枠の中身は渡さない", () => {
  const state = core.start(LEAGUE, RUN_SETTING, seeded(11));
  assert.equal(state.index, 0);
  assert.equal(state.opened, 1);
  assert.equal(state.phase, "question");
  assert.deepEqual(state.outcomes, []);

  const screen = core.view(state);
  const question = state.questions[0];
  assert.equal(screen.number, 1);
  assert.equal(screen.total, 10);
  assert.equal(screen.score, 0);
  assert.equal(screen.outcome, null);
  assert.equal(screen.canOpenNext, true);
  assert.equal(screen.boxes.length, question.boxes.length);
  assert.deepEqual(screen.boxes[0], { key: question.boxes[0].key, label: question.boxes[0].label, open: true, text: question.boxes[0].text });
  for (const box of screen.boxes.slice(1)) {
    assert.equal(box.open, false);
    assert.equal(box.text, null);
    assert.ok(box.label.length > 0, "閉じた枠にもラベルはある");
  }
  assert.ok(!JSON.stringify(screen).includes("wikiOnly"), "出題中の画面に Wikipedia のみの印を渡さない");
  // 渡すのはこの項目だけ。どれが正解かと、ポジションは入っていない。
  assert.deepEqual(Object.keys(screen), ["phase", "number", "total", "score", "boxes", "canOpenNext", "choices", "isLast", "outcome"]);
  assert.deepEqual(screen.choices, question.choices);
  for (const choice of screen.choices) assert.deepEqual(Object.keys(choice), ["id", "name"]);
});

test("次のヒント: 古い順に 1 枠ずつ開き、全部開いたらそれ以上は開かない", () => {
  let state = core.start(LEAGUE, RUN_SETTING, seeded(11));
  const count = state.questions[0].boxes.length;
  assert.ok(count >= 4);
  for (let opened = 2; opened <= count; opened += 1) {
    const next = core.openNext(state);
    assert.notEqual(next, state);
    assert.equal(next.opened, opened);
    assert.deepEqual(core.view(next).boxes.map((box) => box.open), Array.from({ length: count }, (_, index) => index < opened));
    state = next;
  }
  assert.equal(core.view(state).canOpenNext, false);
  assert.equal(core.openNext(state), state, "全部開いたあとは同じ状態を返す");
});

test("回答: 1 回で判定し、正解は開いた枠の数で点が決まる。発表では全部の枠を見せる", () => {
  let state = core.start(LEAGUE, RUN_SETTING, seeded(11));
  const question = state.questions[0];
  const count = question.boxes.length;
  state = core.openNext(core.openNext(state));
  const snapshot = JSON.stringify(state);
  const answered = core.answer(state, question.player.id);
  assert.equal(JSON.stringify(state), snapshot, "もとの状態は書き換えない");

  assert.equal(answered.phase, "answered");
  assert.equal(answered.outcomes.length, 1);
  assert.deepEqual(answered.outcomes[0], {
    result: "correct",
    points: core.score(count, 3),
    opened: 3,
    chosenId: question.player.id,
    wikiNote: false,
  });

  const screen = core.view(answered);
  assert.equal(screen.phase, "answered");
  assert.equal(screen.score, core.score(count, 3));
  assert.equal(screen.canOpenNext, false);
  assert.deepEqual(screen.outcome, {
    result: "correct",
    label: "正解",
    points: core.score(count, 3),
    chosenId: question.player.id,
    wikiNote: false,
    name: question.player.name,
    position: question.player.position,
  });
  assert.deepEqual(screen.boxes.map((box) => box.text), question.boxes.map((box) => box.text), "開けなかった枠も見せる");
  assert.deepEqual(screen.boxes.map((box) => box.open), question.boxes.map((_, index) => index < 3));

  // 答えたあとは、選び直しもヒントもスキップも効かない。
  assert.equal(core.answer(answered, wrongChoice(answered)), answered);
  assert.equal(core.openNext(answered), answered);
  assert.equal(core.skip(answered), answered);
});

test("回答: 不正解とスキップは 0 点で、その問は終わる。四択に無い id は無視する", () => {
  const state = core.start(LEAGUE, RUN_SETTING, seeded(11));
  assert.equal(core.answer(state, "どこにも無いid"), state);
  assert.equal(core.answer(state, undefined), state);
  assert.equal(core.advance(state), state, "答える前は次へ進めない");

  const wrong = core.answer(state, wrongChoice(state));
  assert.equal(wrong.phase, "answered");
  assert.deepEqual(wrong.outcomes[0], { result: "incorrect", points: 0, opened: 1, chosenId: wrongChoice(state), wikiNote: false });
  assert.equal(core.view(wrong).outcome.label, "不正解");
  assert.equal(core.view(wrong).outcome.name, state.questions[0].player.name);

  const skipped = core.skip(state);
  assert.equal(skipped.phase, "answered");
  assert.deepEqual(skipped.outcomes[0], { result: "skip", points: 0, opened: 1, chosenId: null, wikiNote: false });
  assert.equal(core.view(skipped).outcome.label, "スキップ");
});

test("次の問題へ: 1 枠目だけ開いた状態で始まり、最後の問のあとは結果になる", () => {
  let state = core.start(LEAGUE, RUN_SETTING, seeded(11));
  for (let number = 1; number <= 10; number += 1) {
    assert.equal(core.view(state).number, number);
    assert.equal(core.view(state).isLast, number === 10);
    assert.equal(state.opened, 1);
    state = core.openNext(state);
    state = number % 2 === 0 ? core.skip(state) : core.answer(state, state.questions[state.index].player.id);
    assert.equal(state.phase, "answered");
    state = core.advance(state);
  }
  assert.equal(state.phase, "finished");
  assert.equal(core.advance(state), state);
  assert.equal(core.answer(state, state.questions[9].player.id), state);
  assert.equal(core.skip(state), state);
  assert.equal(core.openNext(state), state);
  assert.equal(state.outcomes.length, 10);
});

// ── Wikipedia のみの注記 ───────────────────────────────────────

function wikiRun(players, setting) {
  const state = core.start(players, setting, seeded(5));
  assert.ok(state, "作り物の対象で始められる");
  return state;
}

function noteAfter(state, openCount, how) {
  let current = state;
  for (let i = 1; i < openCount; i += 1) current = core.openNext(current);
  assert.equal(current.opened, openCount);
  if (how === "correct") current = core.answer(current, current.questions[current.index].player.id);
  if (how === "incorrect") current = core.answer(current, wrongChoice(current));
  if (how === "skip") current = core.skip(current);
  assert.equal(core.view(current).outcome.wikiNote, current.outcomes[0].wikiNote);
  return current.outcomes[0].wikiNote;
}

const HOW = ["correct", "incorrect", "skip"];

test("Wikipedia のみの注記: 開いた学校の枠が Wikipedia のみなら出す。閉じたままなら、発表で見せても出さない", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 2, wikiOnly: ["high"] }));
  const state = wikiRun(players, { mode: "school", target: "ob", difficulty: "normal" });
  for (const how of HOW) {
    assert.equal(noteAfter(state, 1, how), false, `${how}: 中学だけ開いた`);
    assert.equal(noteAfter(state, 2, how), true, `${how}: 高校（Wikipedia のみ）まで開いた`);
  }
  const revealed = core.view(core.skip(state));
  assert.equal(revealed.boxes[1].text, `東高等学校（${state.questions[0].player.id}）`, "発表では閉じていた枠も見せる");
  assert.equal(revealed.outcome.wikiNote, false);
});

test("Wikipedia のみの注記: 学生時代のみでは、プロ経歴だけが Wikipedia のみの選手に出さない", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 2, pro: "北クラブ→京都", proWikiOnly: [0, 1] }));
  const state = wikiRun(players, { mode: "school", target: "ob", difficulty: "normal" });
  for (const how of HOW) assert.equal(noteAfter(state, 2, how), false, how);
});

test("Wikipedia のみの注記: プロの枠は位置で決まる。proWikiOnly が [1] なら、プロ2 を開いたときだけ出す", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 1, pro: "京都→北クラブ", proWikiOnly: [1] }));
  const state = wikiRun(players, { mode: "pro", target: "ob", difficulty: "normal" });
  assert.deepEqual(state.questions[0].boxes.map((box) => box.label), ["高校", "プロ1", "プロ2"]);
  for (const how of HOW) {
    assert.equal(noteAfter(state, 1, how), false, `${how}: 高校だけ`);
    assert.equal(noteAfter(state, 2, how), false, `${how}: プロ1（公式）まで`);
    assert.equal(noteAfter(state, 3, how), true, `${how}: プロ2（Wikipedia のみ）まで`);
  }
});

test("Wikipedia のみの注記: proWikiOnly が無い選手は、プロの枠を全部開いても出さない", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 1, pro: "京都→北クラブ→京都" }));
  const state = wikiRun(players, { mode: "pro", target: "ob", difficulty: "normal" });
  for (const how of HOW) assert.equal(noteAfter(state, 4, how), false, how);
});

test("Wikipedia のみの注記: プロも含むでも、開いた学校の枠が Wikipedia のみなら出す", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 1, pro: "京都→北クラブ", wikiOnly: ["high"] }));
  const state = wikiRun(players, { mode: "pro", target: "ob", difficulty: "normal" });
  for (const how of HOW) assert.equal(noteAfter(state, 1, how), true, how);
});

// ── 結果とシェア ─────────────────────────────────────────

test("結果: 合計点は各問の和。全部 1 枠目で当てれば 10 問で 100 点", () => {
  const perfect = playAll(core.start(LEAGUE, RUN_SETTING, seeded(21)));
  assert.deepEqual(
    { score: core.summary(perfect).score, correct: core.summary(perfect).correct, total: core.summary(perfect).total, finished: core.summary(perfect).finished },
    { score: 100, correct: 10, total: 10, finished: true }
  );

  let state = core.start(LEAGUE, RUN_SETTING, seeded(21));
  const first = state.questions[0];
  state = core.advance(core.answer(core.openNext(state), first.player.id));
  state = core.advance(core.answer(state, wrongChoice(state)));
  state = core.skip(core.openNext(core.openNext(state)));
  const result = core.summary(state);
  assert.equal(result.finished, false);
  assert.equal(result.score, core.score(first.boxes.length, 2));
  assert.equal(result.correct, 1);
  assert.equal(result.total, 10);
  assert.deepEqual(result.rows.map((row) => [row.number, row.result, row.points, row.opened, row.text]), [
    [1, "correct", core.score(first.boxes.length, 2), 2, `${first.boxes.length}枠中2枠目で正解`],
    [2, "incorrect", 0, 1, "不正解"],
    [3, "skip", 0, 3, "スキップ"],
  ]);
  assert.deepEqual(result.rows.map((row) => row.name), state.questions.slice(0, 3).map((question) => question.player.name));
  assert.deepEqual(result.rows.map((row) => row.boxCount), state.questions.slice(0, 3).map((question) => question.boxes.length));
});

function fakeResult(marks, score) {
  const rows = Array.from(marks).map((mark, index) => ({ number: index + 1, result: mark === "o" ? "correct" : mark === "s" ? "skip" : "incorrect" }));
  return { score, correct: rows.filter((row) => row.result === "correct").length, total: rows.length, rows };
}

test("シェア文: 形は決まった 6 行（2 行目は副題）。選手の名前と偏差値は入れない", () => {
  const text = core.shareText(fakeResult("ooxoooxooo", 73), { mode: "school", target: "ob", difficulty: "normal" });
  assert.equal(
    text,
    [
      "Career Path SANGA 10問チャレンジ 73点（8/10）",
      "サンガ選手の経歴クイズ",
      "🟣🟣❌🟣🟣🟣❌🟣🟣🟣",
      "学生時代のみ・OB・ふつう",
      "#キャリアパスサンガ",
      "https://sangasanga.stars.ne.jp/career-quiz.html",
    ].join("\n")
  );
  assert.ok(!text.includes("偏差値"));
});

test("シェア文: 問数が 10 未満ならその数。スキップは ❌。2026/2027シーズンのチームは難易度を省く。指定なしは「混ぜる」", () => {
  const nine = core.shareText(fakeResult("oosoxoooo", 61), { mode: "pro", target: "current", difficulty: null }).split("\n");
  assert.equal(nine[0], "Career Path SANGA 9問チャレンジ 61点（7/9）");
  assert.equal(nine[1], "サンガ選手の経歴クイズ");
  assert.equal(nine[2], "🟣🟣❌🟣❌🟣🟣🟣🟣");
  assert.equal(Array.from(nine[2]).length, 9);
  assert.equal(nine[3], "プロも含む・2026/2027シーズンのチーム");

  const lines = (setting) => core.shareText(fakeResult("oooooooooo", 100), setting).split("\n");
  assert.equal(lines({ mode: "pro", target: "all", difficulty: "mixed" })[3], "プロも含む・全員・混ぜる");
  assert.ok(!core.shareText(fakeResult("oooooooooo", 100), { mode: "pro", target: "all", difficulty: "mixed" }).includes("指定なし"));
  assert.equal(lines({ mode: "school", target: "ob", difficulty: "mixed" })[3], "学生時代のみ・OB・混ぜる");
  assert.equal(lines({ mode: "school", target: "ob", difficulty: "normal" })[3], "学生時代のみ・OB・ふつう");
  assert.equal(lines({ mode: "pro", target: "current", difficulty: null })[3], "プロも含む・2026/2027シーズンのチーム");
  assert.equal(lines({ mode: "pro", target: "ob", difficulty: "hard" })[3], "プロも含む・OB・むずかしい");
  assert.equal(lines({ mode: "school", target: "all", difficulty: "easy" })[3], "学生時代のみ・全員・やさしい");
  assert.equal(lines({ mode: "school", target: "current" })[3], "学生時代のみ・2026/2027シーズンのチーム");
});

test("シェア文の「混ぜる」はシェア文だけ。画面の呼び名は「指定なし（混ぜる）」のまま", () => {
  for (const setting of core.settings()) {
    const settingLine = core.shareText(fakeResult("oooooooooo", 100), setting).split("\n")[3];
    const screen = core.settingLabel(setting);
    if (setting.difficulty === "mixed") {
      assert.ok(screen.endsWith("・指定なし（混ぜる）"), screen);
      assert.equal(settingLine, screen.replace(/指定なし（混ぜる）$/, "混ぜる"), settingKey(setting));
    } else {
      assert.equal(settingLine, screen, settingKey(setting));
    }
    assert.ok(!settingLine.includes("指定なし"), settingKey(setting));
  }
  assert.equal(core.settingLabel({ mode: "school", target: "ob", difficulty: "mixed" }), "学生時代のみ・OB・指定なし（混ぜる）");
  assert.equal(core.LABELS.difficulty.mixed, "指定なし（混ぜる）");
  const mixedOption = core.difficultyOptions("school", "ob").find((option) => option.value === "mixed");
  assert.equal(mixedOption.label, "指定なし（混ぜる）");
});

test("シェア文: 遊んだ 1 回からそのまま作れる", () => {
  const setting = { mode: "pro", target: "all", difficulty: "hard" };
  const finished = playAll(core.start(LEAGUE, setting, seeded(8)), 2);
  const result = core.summary(finished);
  assert.equal(result.total, 9, "10 人いるが、名前は 9 種類なので 9 問");
  const text = core.shareText(result, setting);
  assert.equal(text.split("\n")[0], `Career Path SANGA 9問チャレンジ ${result.score}点（9/9）`);
  assert.equal(text.split("\n")[1], "サンガ選手の経歴クイズ");
  assert.equal(text.split("\n")[2], "🟣".repeat(9));
  for (const question of finished.questions) assert.ok(!text.includes(question.player.name), "選手の名前を入れない");
});

test("シェアのリンク: X は text だけ、LINE は本文を URL エンコード。追跡用のクエリを付けない", () => {
  const text = core.shareText(fakeResult("ooxoooxooo", 73), { mode: "school", target: "ob", difficulty: "normal" });
  const links = core.shareLinks(text);
  assert.deepEqual(Object.keys(links), ["x", "line"]);

  const x = new URL(links.x);
  assert.equal(x.origin + x.pathname, "https://x.com/intent/post");
  assert.deepEqual(Array.from(x.searchParams.keys()), ["text"]);
  assert.equal(x.searchParams.get("text"), text);

  const prefix = "https://line.me/R/msg/text/?";
  assert.ok(links.line.startsWith(prefix));
  assert.equal(decodeURIComponent(links.line.slice(prefix.length)), text);
  for (const link of Object.values(links)) {
    assert.ok(!link.includes("utm_") && !link.includes("\n"));
  }
});

// ── 偏差値 ────────────────────────────────────────────

test("偏差値: 100 回未満と、標準偏差が 0 以下では出さない", () => {
  assert.equal(core.deviation({ n: 99, mean: 60, sd: 15 }, 75, 10), null);
  assert.equal(core.deviation({ n: 100, mean: 60, sd: 15 }, 75, 10), 60);
  assert.equal(core.deviation({ n: 142, mean: 61.4, sd: 17.2 }, 73, 10), 57);
  assert.equal(core.deviation({ n: 500, mean: 60, sd: 0 }, 75, 10), null);
  assert.equal(core.deviation({ n: 500, mean: 60, sd: -1 }, 75, 10), null);
});

test("偏差値: 自分の回が 10 問でなければ出さない（問数を省いたとき、数でないときも）", () => {
  const stat = { n: 100, mean: 60, sd: 15 };
  assert.equal(core.deviation(stat, 75, 10), 60);
  assert.equal(core.deviation(stat, 75, 9), null, "9 問の回");
  assert.equal(core.deviation(stat, 75), null, "問数を省いた");
  assert.equal(core.deviation(stat, 75, "10"), null, "文字の 10");
  for (const total of [0, 1, 11, 100, 9.5, NaN, Infinity, null, undefined, [10], { total: 10 }]) {
    assert.equal(core.deviation(stat, 75, total), null, String(total));
  }
  assert.equal(core.deviation({ n: 99, mean: 60, sd: 15 }, 75, 10), null, "10 問でも 100 回未満なら出さない");
  assert.equal(core.deviation(stat, 75, core.MAX_QUESTIONS), 60);
});

test("偏差値: 四捨五入する。渡された標準偏差をそのまま使い、標本の補正を掛けない", () => {
  assert.equal(core.deviation({ n: 100, mean: 50, sd: 20 }, 61, 10), 56, "55.5 は 56");
  assert.equal(core.deviation({ n: 100, mean: 50, sd: 20 }, 60, 10), 55);
  assert.equal(core.deviation({ n: 100, mean: 50, sd: 20 }, 39, 10), 45, "44.5 は 45");
  assert.equal(core.deviation({ n: 100, mean: 50, sd: 10 }, 50, 10), 50);
  // 標本の補正（÷(N−1)）を掛けると 95 になる。母集団の値のままなら 95.5 で 96。
  assert.equal(core.deviation({ n: 100, mean: 49.5, sd: 10 }, 95, 10), 96);
  assert.equal(core.deviation({ n: 100, mean: 90, sd: 5 }, 0, 10), -130, "0〜100 に丸めない");
});

test("偏差値: 数でない値、統計が無いときは出さない", () => {
  const broken = [
    null,
    undefined,
    [],
    {},
    { n: "100", mean: 60, sd: 15 },
    { n: 100, mean: "60", sd: 15 },
    { n: 100, mean: 60, sd: "15" },
    { n: 100, mean: NaN, sd: 15 },
    { n: 100, mean: 60, sd: Infinity },
    { n: NaN, mean: 60, sd: 15 },
    { mean: 60, sd: 15 },
  ];
  for (const stat of broken) assert.equal(core.deviation(stat, 75, 10), null, JSON.stringify(stat));
  assert.equal(core.deviation({ n: 100, mean: 60, sd: 15 }, "75", 10), null);
  assert.equal(core.deviation({ n: 100, mean: 60, sd: 15 }, NaN, 10), null);
});

test("統計から同じ設定の項目を探す。指定なしは指定なしの行だけ、2026/2027シーズンのチームは難易度なしの行", () => {
  const stats = {
    version: 1,
    generated: "2026-12-20",
    period: { from: "2026-09-22", to: "2026-12-20" },
    sdType: "population",
    settings: [
      { mode: "school", target: "ob", difficulty: "normal", n: 142, mean: 61.4, sd: 17.2 },
      { mode: "school", target: "ob", difficulty: "mixed", n: 210, mean: 58.1, sd: 18.0 },
      { mode: "pro", target: "current", difficulty: null, n: 120, mean: 55, sd: 12 },
      { mode: "school", target: "current", n: 130, mean: 50, sd: 10 },
    ],
  };
  assert.equal(core.findStat(stats, { mode: "school", target: "ob", difficulty: "normal" }).n, 142);
  assert.equal(core.findStat(stats, { mode: "school", target: "ob", difficulty: "mixed" }).n, 210);
  assert.equal(core.findStat(stats, { mode: "pro", target: "current", difficulty: null }).n, 120);
  assert.equal(core.findStat(stats, { mode: "pro", target: "current" }).n, 120);
  assert.equal(core.findStat(stats, { mode: "school", target: "current", difficulty: null }).n, 130, "行に difficulty のキーが無くても合う");
  assert.equal(core.findStat(stats, { mode: "school", target: "ob", difficulty: "easy" }), null);
  assert.equal(core.findStat(stats, { mode: "school", target: "all", difficulty: "normal" }), null);
  assert.equal(core.findStat(stats, { mode: "school", target: "ob", difficulty: "hard" }), null, "選べない設定");
  for (const empty of [null, undefined, [], {}, { settings: null }, { settings: "x" }, { version: 1, generated: null, period: null, sdType: "population", settings: [] }]) {
    assert.equal(core.findStat(empty, { mode: "school", target: "ob", difficulty: "normal" }), null);
  }
  assert.equal(core.findStat({ settings: [null, 3, "x"] }, { mode: "school", target: "ob", difficulty: "normal" }), null);
  assert.equal(core.deviation(core.findStat(stats, { mode: "school", target: "ob", difficulty: "normal" }), 73, 10), 57);
});

// ── データの形 ──────────────────────────────────────────

test("読み込んだデータが使える形かを見分ける", () => {
  const good = { version: 1, generated: "2026-12-04", quiz: "career-quiz", players: LEAGUE };
  assert.equal(core.isValidData(good), true);
  const broken = [
    null,
    [],
    "{}",
    { ...good, version: 2 },
    { ...good, quiz: "another-quiz" },
    { ...good, players: [] },
    { ...good, players: {} },
    { ...good, players: [null] },
    { ...good, players: [{ ...LEAGUE[0], id: "" }] },
    { ...good, players: [{ ...LEAGUE[0], name: 5 }] },
    { ...good, players: [{ ...LEAGUE[0], group: "current" }] },
    { ...good, players: [{ ...LEAGUE[0], stages: null }] },
    { ...good, players: [{ ...LEAGUE[0], eligible: undefined }] },
    { ...good, players: [{ ...LEAGUE[0], eligible: { school: "true", pro: false, schoolStages: 2 } }] },
    { ...good, players: [{ ...LEAGUE[0], eligible: { school: true, pro: false, schoolStages: 2.5 } }] },
  ];
  for (const data of broken) assert.equal(core.isValidData(data), false, JSON.stringify(data).slice(0, 80));
});

// ── 実データ ──────────────────────────────────────────

test("実データ: 公開データと検査がある（ページが読むので、無ければ失敗）", () => {
  assert.ok(fs.existsSync(dataPath), "public/data/career-quiz.json が無い");
  assert.ok(fs.existsSync(validatorPath), "tools/validate-career-quiz.js が無い");
});

test("データの検査（validate-career-quiz.js）も、国籍は全員か無しかで、形は小文字 2 文字", () => {
  const { validateData } = createRequire(import.meta.url)(validatorPath);
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  // 2026-12-06 からの公開データは全員に国籍がある
  assert.ok(data.players.every((player) => typeof player.nationality === "string"), "公開データに国籍が無い選手がいる");
  assert.deepEqual(validateData(data).errors, []);
  const partial = { ...data, players: data.players.map(({ nationality, ...rest }, index) => (index < 5 ? { ...rest, nationality } : rest)) };
  assert.ok(validateData(partial).errors.some((error) => error.startsWith("nationality:")), "途中まで入ったデータ");
  const bad = { ...data, players: data.players.map((player, index) => ({ ...player, nationality: index === 0 ? "JPN" : "jp" })) };
  assert.ok(validateData(bad).errors.some((error) => error.includes("nationality は")), "形の違う値");
});

test("在籍年度（kyotoYears）: 公開データの全員にあり、データの検査が形の違いを落とす", () => {
  const { validateData } = createRequire(import.meta.url)(validatorPath);
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const baseYear = Number(data.generated.slice(0, 4));
  for (const player of data.players) {
    const { from, to } = player.kyotoYears || {};
    assert.ok(Number.isInteger(from) && Number.isInteger(to) && from <= to && to <= baseYear, `${player.id}: kyotoYears`);
  }
  const broken = [
    ["無い", ({ kyotoYears, ...rest }) => rest],
    ["逆順", (player) => ({ ...player, kyotoYears: { from: 2000, to: 1999 } })],
    ["文字", (player) => ({ ...player, kyotoYears: { from: "1998", to: 1999 } })],
    ["余分なキー", (player) => ({ ...player, kyotoYears: { ...player.kyotoYears, spans: 2 } })],
    ["基準日より後", (player) => ({ ...player, kyotoYears: { from: 2020, to: baseYear + 1 } })],
  ];
  for (const [label, change] of broken) {
    const changed = { ...data, players: data.players.map((player, index) => (index === 0 ? change(player) : player)) };
    assert.ok(validateData(changed).errors.some((error) => error.includes("kyotoYears")), label);
  }
});

// ── 設定の面の文と、規則の突き合わせ（2026-12-06） ─────────────────

test("難易度の決め方（career-quiz.html の折りたたみ）の数が、規則（tierOf）と合う", () => {
  const html = fs.readFileSync(path.join(repoRoot, "public", "career-quiz.html"), "utf8");
  const block = html.match(/<details class="fold difficulty-help" id="difficulty-help">([\s\S]*?)<\/details>/);
  assert.ok(block, "career-quiz.html に #difficulty-help が無い");
  const text = block[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const school = text.match(/学生時代のみ: (\d) つ以上＝やさしい、(\d) つ＝ふつう（「むずかしい」はありません）/);
  const pro = text.match(/プロも含む: (\d) つ以上＝やさしい、(\d)〜(\d) つ＝ふつう、0（プロの経歴だけ）＝むずかしい/);
  assert.ok(school, "学生時代のみの行の形が変わった");
  assert.ok(pro, "プロも含むの行の形が変わった");
  assert.ok(text.includes("指定なし（混ぜる）: 区別せず、全部から出します"));

  // 学校段の数ごとに、どの難易度の対象に入るか（pool を通して tierOf を見る）
  function tierFor(mode, stageCount) {
    const player = makePlayer({ stageCount, pro: "北クラブ→京都" });
    player.eligible = { school: true, pro: true, schoolStages: stageCount };
    const tiers = ["easy", "normal", "hard"].filter(
      (difficulty) => core.pool([player], { mode, target: "ob", difficulty }).length === 1
    );
    assert.equal(tiers.length, 1, `${mode} ${stageCount}: 難易度がちょうど 1 つに決まる`);
    return tiers[0];
  }
  const easyFrom = Number(school[1]);
  const normalAt = Number(school[2]);
  for (let count = easyFrom; count <= 4; count += 1) assert.equal(tierFor("school", count), "easy", `学生時代のみ ${count}`);
  assert.equal(tierFor("school", normalAt), "normal", `学生時代のみ ${normalAt}`);
  assert.equal(normalAt, easyFrom - 1);
  // 学生時代のみで出せるのは学校段が 2 つ以上（データの検査の recomputeEligible と同じ条件）。それより少ない数は文に書かない
  const { recomputeEligible } = createRequire(import.meta.url)(validatorPath);
  const schoolStagesOf = (count) => Object.fromEntries(["elementary", "juniorHigh", "high", "university"].slice(0, count).map((key) => [key, `東${key}学校`]));
  assert.equal(recomputeEligible(schoolStagesOf(normalAt)).school, true, `学校段 ${normalAt} は学生時代のみで出せる`);
  assert.equal(recomputeEligible(schoolStagesOf(normalAt - 1)).school, false, `学校段 ${normalAt - 1} は学生時代のみで出せない`);

  const [, proEasy, proFrom, proTo] = pro.map(Number);
  for (let count = proEasy; count <= 4; count += 1) assert.equal(tierFor("pro", count), "easy", `プロも含む ${count}`);
  for (let count = proFrom; count <= proTo; count += 1) assert.equal(tierFor("pro", count), "normal", `プロも含む ${count}`);
  assert.equal(proTo, proEasy - 1);
  assert.equal(proFrom, 1);
  assert.equal(tierFor("pro", 0), "hard", "プロも含む 0");
});

test("掲載選手の一覧: 出題できる選手（学生時代のみ・プロも含むのどちらか）だけ。人数を docs と合わせる", () => {
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const listed = data.players.filter((player) => player.eligible.school || player.eligible.pro);
  const now = listed.filter((player) => player.group === "now");
  const ob = listed.filter((player) => player.group === "ob");
  // docs/career-quiz.md「掲載選手の一覧」に書いた数（2026-12-06、OB 18 人と加入内定の花城瑛汰を足したデータ）。データを差し替えたら両方を直す
  assert.deepEqual(
    { all: data.players.length, listed: listed.length, now: now.length, ob: ob.length, neither: data.players.length - listed.length },
    { all: 314, listed: 293, now: 42, ob: 251, neither: 21 }
  );
  // 同じ名前の 2 人は両方載る
  assert.deepEqual(listed.filter((player) => player.name === "パウリーニョ").map((player) => player.id), ["M201", "M398"]);
  // データの並び（id の順）のまま
  const ids = data.players.map((player) => player.id);
  assert.deepEqual(ids, ids.slice().sort(), "データが id の順に並んでいる");

  // 画面のコードは、名前を HTML として入れない。コンソールにも出さない
  const js = fs.readFileSync(path.join(repoRoot, "public", "assets", "career-quiz.js"), "utf8");
  for (const word of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "console."]) {
    assert.ok(!js.includes(word), `career-quiz.js に ${word} がある`);
  }
  assert.match(js, /eligible\.school \|\| player\.eligible\.pro/, "一覧に載せる条件が変わった（ここと docs を直す）");
});

test("結果の画像: 1200×630（OGP と同じ）で、<img> の大きさと合う。モーダルは見出しを持たず、画像にフォーカスできる", () => {
  const image = fs.readFileSync(path.join(repoRoot, "public", "assets", "career-quiz-share-image.js"), "utf8");
  const width = Number((image.match(/const WIDTH = (\d+);/) || [])[1]);
  const height = Number((image.match(/const HEIGHT = (\d+);/) || [])[1]);
  assert.deepEqual([width, height], [1200, 630], "画像の大きさ（docs/design/career-sanga-DESIGN.md §5.9）");

  const html = fs.readFileSync(path.join(repoRoot, "public", "career-quiz.html"), "utf8");
  const dialog = (html.match(/<dialog\b[^>]*id="share-dialog"[^>]*>[\s\S]*?<\/dialog>/) || [])[0];
  assert.ok(dialog, "結果の画像のモーダルが無い");
  assert.match(dialog, /^<dialog\b[^>]*\baria-label="結果の画像"/, "モーダルの名前は aria-label「結果の画像」");
  assert.doesNotMatch(dialog, /aria-labelledby|<h[1-6]\b/, "モーダルに見出しを置かない（2026-12-06 に消した）");
  const img = (dialog.match(/<img\b[^>]*id="share-image"[^>]*>/) || [])[0];
  assert.ok(img, "モーダルに画像が無い");
  assert.match(img, new RegExp(`width="${width}" height="${height}"`), "<img> の width / height を画像の大きさと合わせる");
  assert.match(img, /tabindex="-1"/, "開いたときに画像へフォーカスする");

  // 画面の結果の行の印は SVG の形（字の ○ × – に戻さない）
  const js = fs.readFileSync(path.join(repoRoot, "public", "assets", "career-quiz.js"), "utf8");
  assert.ok(!js.includes("RESULT_MARKS"), "結果の行の印を字で書いている");
  assert.match(js, /M5 5 L15 15 M15 5 L5 15/, "不正解とスキップの × の形");
});

test("実データ: 16 通りの設定の人数が、検査の件数と合う", () => {
  const { EXPECTED } = createRequire(import.meta.url)(validatorPath);
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  assert.equal(core.isValidData(data), true);

  const sum = (object) => Object.values(object).reduce((a, b) => a + b, 0);
  const groupsOf = { current: ["now"], ob: ["ob"], all: ["now", "ob"] };
  for (const setting of core.settings()) {
    const tiers = groupsOf[setting.target].map((group) => EXPECTED.eligible[setting.mode][group]);
    const expected =
      setting.difficulty === null || setting.difficulty === "mixed"
        ? tiers.reduce((total, tier) => total + sum(tier), 0)
        : tiers.reduce((total, tier) => total + tier[setting.difficulty], 0);
    const info = core.poolInfo(data.players, setting);
    assert.equal(info.size, expected, settingKey(setting));
    assert.equal(info.playable, true, `${settingKey(setting)}: 四択が作れない`);
  }
});

test("実データ: 16 通りの設定 × 乱数 200 通りを最後まで遊べる。四択に同じ名前・同じ経歴の組が無い", (t) => {
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const grouped = core.nationalityCoverage(data.players) === "all";
  const stages = [0, 0, 0, 0, 0];
  let withTwin = 0; // 正解と同じ経歴の人が対象にいた問（外したので四択には並ばない）
  for (const setting of core.settings()) {
    for (const player of core.pool(data.players, setting)) {
      const list = core.boxes(player, setting.mode);
      assert.ok(list.length >= 1, `${player.id}: 枠が無い`);
      if (setting.mode !== "pro") continue;
      const proBoxes = list.filter((box) => box.key.startsWith("pro")).length;
      for (const position of player.proWikiOnly || []) {
        assert.ok(position < proBoxes, `${player.id}: proWikiOnly が枠の外を指す`);
      }
    }
    const members = core.pool(data.players, setting);
    const keyCount = new Map();
    for (const player of members) {
      const key = core.careerKey(player, setting.mode);
      keyCount.set(key, (keyCount.get(key) || 0) + 1);
    }
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = core.start(data.players, setting, seeded(seed * 104729));
      const label = `${settingKey(setting)} seed ${seed}`;
      if (grouped) {
        // 実データに国籍がある（2026-12-06〜）ので、区分の決まりも実データで確かめる
        assertGroupedRun(data.players, setting, state, label).forEach((count, stage) => (stages[stage] += count));
      } else {
        assertRunIsSound(data.players, setting, state, label);
      }
      for (const question of state.questions) {
        const answer = members.find((player) => player.id === question.player.id);
        if (keyCount.get(core.careerKey(answer, setting.mode)) > 1) withTwin += 1;
      }
      const finished = playAll(state, 2);
      const result = core.summary(finished);
      assert.equal(result.correct, result.total);
      assert.ok(result.score >= result.total && result.score <= 10 * result.total);
      const text = core.shareText(result, setting);
      for (const question of finished.questions) {
        assert.ok(!text.includes(question.player.name), "シェア文に選手の名前を入れない");
      }
    }
  }
  t.diagnostic(`同じ経歴の人が対象にいた問: ${withTwin}（四択には 0 組）`);
  if (grouped) {
    t.diagnostic(`四択が決まった段: 1=${stages[1]} 2=${stages[2]} 3=${stages[3]} 4=${stages[4]}`);
    assert.equal(stages[4], 0, "実データでは別の区分から足すことは無い");
  } else {
    t.diagnostic("実データには国籍の欄が無い（区分はまだ使わない）");
  }
  assert.ok(withTwin > 0, "同じ経歴の人が正解になる問があった（除外が働く場面を通った）");
});
