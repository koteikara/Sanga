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
// 京都の在籍年（years）を省くと、2026/2027シーズンのチームは 2024〜2026 年、OB は 2009〜2011 年
// （2005〜2009年と 2010〜2014年の 2 つの年代に入る）。
function makePlayer({ group = "ob", position, stageCount = 0, stages, pro = "", name, wikiOnly, proWikiOnly, nationality, years }) {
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
  player.kyotoYears = years || (group === "now" ? { from: 2024, to: 2026 } : { from: 2009, to: 2011 });
  return player;
}

// 30 通りの設定をひととおり試すための選手たち。
// 2026/2027シーズンのチームは（学校段 5 通り × プロ 4 通り）を 1 人ずつで 20 人（2024〜2026 年）。
// OB は同じ 20 通りを 3 人ずつで 60 人。1 人目は 1993〜1996 年（〜1994年と 1995〜1999年）、2 人目は 2009〜2011 年
// （2005〜2009年と 2010〜2014年）、3 人目は 2016 年（2015〜2019年）。
// さらに、同じ名前の OB を 2 人（学校段 0、プロあり。1995〜1999年）足す。合わせて 82 人。2000〜2004年には誰もいない。
const OB_YEARS = [
  { from: 1993, to: 1996 },
  { from: 2009, to: 2011 },
  { from: 2016, to: 2016 },
];
function makeLeague() {
  const players = [];
  for (const [group, each] of [["now", 1], ["ob", 3]]) {
    for (let stageCount = 0; stageCount <= 4; stageCount += 1) {
      for (const pro of PRO_KINDS) {
        for (let i = 0; i < each; i += 1) {
          // 学校段 0 の人はプロ経歴だけなので、クラブ名にも番号を付けて経歴を分ける
          players.push(
            makePlayer({ group, stageCount, pro: pro.replace("クラブ", `クラブ${players.length}`), years: group === "ob" ? OB_YEARS[i] : undefined })
          );
        }
      }
    }
  }
  players.push(makePlayer({ group: "ob", position: "FW", pro: "北クラブ→京都", name: "同名選手", years: { from: 1995, to: 1996 } }));
  players.push(makePlayer({ group: "ob", position: "FW", pro: "西クラブ→京都（期限付き）", name: "同名選手", years: { from: 1997, to: 1999 } }));
  return players;
}

const LEAGUE = makeLeague();

// makeLeague() の作り方から手で数えた人数。[ヒント, 対象, 人数, 名前の種類]
// 学生時代のみに出せるのは学校段 2 つ以上（5 通りのうち 3 通り）× プロ 4 通り = 12 人。
// 学生時代＋プロとプロのみに出せるのは、京都のほかのクラブがある 2 通り × 学校段 5 通り = 10 人（どれもクラブが 2 つ以上）。
const LEAGUE_POOLS = [];
for (const mode of ["school", "proOnly", "pro"]) {
  const each = mode === "school" ? 12 : 10;
  const twins = mode === "school" ? 0 : 2;
  const counts = {
    current: [each, each],
    era1994: [each, each],
    era1995: [each + twins, each + twins / 2],
    era2000: [0, 0],
    era2005: [each, each],
    era2010: [each, each],
    era2015: [each, each],
    era2020: [each, each],
    era2025: [each, each],
    all: [each * 4 + twins, each * 4 + twins / 2],
  };
  for (const [target, [size, names]] of Object.entries(counts)) LEAGUE_POOLS.push([mode, target, size, names]);
}

function settingKey(setting) {
  return `${setting.mode}/${setting.target}`;
}

// 遊べる設定だけ（作り物では 2000〜2004年の 3 通りが遊べない）
function playableSettings(players) {
  return core.settings().filter((setting) => core.poolInfo(players, setting).playable);
}

// テストの側で、対象の範囲（2026/2027シーズンのチーム / 年代 / 全員）を数え直す
function inTarget(player, target) {
  if (target === "current") return player.group === "now";
  if (target === "all") return true;
  const era = core.ERAS.find((entry) => entry.value === target);
  return player.kyotoYears.from <= era.to && player.kyotoYears.to >= era.from;
}

// ポジションが同じか。「DF/MF」のような併記は、登録が 1 つでも重なれば同じ（2026-12-06 の決定）。
function sharesPosition(a, b) {
  return a.split("/").some((position) => b.split("/").includes(position));
}

// 1 回ぶんが決まりを守っているか（実データでも使う）。
function assertRunIsSound(players, setting, state, label) {
  const members = core.pool(players, setting);
  const byId = new Map(players.map((player) => [player.id, player]));
  const memberIds = new Set(members.map((player) => player.id));
  const info = core.poolInfo(players, setting);

  assert.equal(state.questions.length, info.questions, `${label}: 問数`);
  const answerIds = state.questions.map((question) => question.player.id);
  const answerNames = state.questions.map((question) => question.player.name);
  assert.equal(new Set(answerIds).size, answerIds.length, `${label}: 同じ id が 2 度出た`);
  assert.equal(new Set(answerNames).size, answerNames.length, `${label}: 正解に同じ名前が 2 度出た`);

  const shown = new Map(); // 名前 → 不正解の候補に出た回数
  for (const question of state.questions) {
    const answer = byId.get(question.player.id);
    assert.ok(memberIds.has(answer.id), `${label}: 正解が対象の外`);
    assert.ok(question.boxes.length >= 1, `${label}: 枠が無い問`);
    assert.equal(question.choices.length, core.CHOICE_COUNT, `${label}: 四択の数`);
    const names = question.choices.map((choice) => choice.name);
    assert.equal(new Set(names).size, names.length, `${label}: 四択に同じ名前`);
    assert.equal(question.choices.filter((choice) => choice.id === answer.id).length, 1, `${label}: 四択に正解が 1 人`);
    for (const choice of question.choices) {
      const player = byId.get(choice.id);
      assert.ok(player, `${label}: データに無い人`);
      assert.equal(choice.name, player.name, `${label}: 名前に何か足されている`);
      assert.deepEqual(Object.keys(choice), ["id", "name", "profile"], `${label}: 選択肢の項目`);
      assert.equal(choice.profile.id, choice.id, `${label}: 選択肢の情報が別の人`);
      if (choice.id !== answer.id) shown.set(choice.name, (shown.get(choice.name) || 0) + 1);
    }
    // 同じ経歴（その問の段階で見える枠の並び）の人どうしが、四択に並ばない（2026-12-06 案 A）。
    const keys = question.choices.map((choice) => core.careerKey(byId.get(choice.id), setting.mode));
    assert.equal(new Set(keys).size, keys.length, `${label}: 四択に同じ経歴の人が並んだ（${question.choices.map((choice) => choice.id).join(", ")}）`);
  }
  // 候補を広げずにすんだ回は、その回の正解の人を不正解に出さず、同じ人を上限より多く出さない（UX 改善リスト 5）
  if (state.questions.every((question) => !question.relaxed)) {
    const answerSet = new Set(answerNames);
    for (const [name, count] of shown) {
      assert.ok(!answerSet.has(name), `${label}: その回の正解の ${name} が不正解に出た`);
      assert.ok(count <= core.MAX_DISTRACTOR_REPEAT, `${label}: ${name} が不正解に ${count} 回出た`);
    }
  }
  return shown;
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

test("ヒントは 3 つ（学生時代のみ・プロのみ・学生時代＋プロ）。値 pro は学生時代＋プロのまま", () => {
  assert.deepEqual(core.MODES, ["school", "proOnly", "pro"]);
  assert.deepEqual(core.LABELS.mode, { school: "学生時代のみ", proOnly: "プロのみ", pro: "学生時代＋プロ" });
  for (const mode of core.MODES) assert.ok(core.LABELS.modeNote[mode].endsWith("枠になります") || core.LABELS.modeNote[mode].includes("続きます"), mode);
});

test("対象は 2026/2027シーズンのチーム・暦に固定した 5 年の年代 8 つ・全員の 10 個。OB は無い", () => {
  assert.deepEqual(core.TARGETS, ["current", "era1994", "era1995", "era2000", "era2005", "era2010", "era2015", "era2020", "era2025", "all"]);
  assert.deepEqual(
    core.ERAS.map((era) => [era.value, era.label, era.from, era.to]),
    [
      ["era1994", "〜1994年", -Infinity, 1994],
      ["era1995", "1995〜1999年", 1995, 1999],
      ["era2000", "2000〜2004年", 2000, 2004],
      ["era2005", "2005〜2009年", 2005, 2009],
      ["era2010", "2010〜2014年", 2010, 2014],
      ["era2015", "2015〜2019年", 2015, 2019],
      ["era2020", "2020〜2024年", 2020, 2024],
      ["era2025", "2025年〜", 2025, 2029],
    ]
  );
  assert.deepEqual(
    core.targetOptions().map((option) => option.label),
    ["2026/2027シーズンのチーム", "〜1994年", "1995〜1999年", "2000〜2004年", "2005〜2009年", "2010〜2014年", "2015〜2019年", "2020〜2024年", "2025年〜", "全員"]
  );
  assert.ok(!core.TARGETS.includes("ob"));
  assert.equal(core.LABELS.group.ob, "OB", "掲載選手の一覧の区分には OB の呼び名を残す");
});

test("選べる設定は 30 通り（ヒント 3 × 対象 10）。難易度は無い", () => {
  const keys = core.settings().map(settingKey);
  assert.deepEqual(keys.slice().sort(), LEAGUE_POOLS.map(([mode, target]) => `${mode}/${target}`).sort());
  assert.equal(keys.length, 30);
  assert.equal(new Set(keys).size, 30);
  for (const setting of core.settings()) {
    assert.ok(core.isValidSetting(setting));
    assert.deepEqual(Object.keys(setting), ["mode", "target"]);
  }
  for (const word of ["difficultyOptions", "DEFAULT_DIFFICULTY", "DIFFICULTIES", "tierOf"]) {
    assert.equal(core[word], undefined, `${word} はなくした`);
  }
  assert.ok(!coreSource.includes("tierOf"), "学校段の数で難易度を決める関数はなくした");
});

test("選べない設定をはじく", () => {
  const invalid = [
    { mode: "school", target: "ob" },
    { mode: "pro", target: "ob" },
    { mode: "school", target: "era1990" },
    { mode: "school", target: "era2030" },
    { mode: "both", target: "all" },
    { mode: "pro", target: "everyone" },
    { mode: "school", target: "all", difficulty: "normal" },
    { mode: "pro", target: "current", difficulty: "mixed" },
    null,
  ];
  for (const setting of invalid) {
    assert.equal(core.isValidSetting(setting), false, JSON.stringify(setting));
    assert.deepEqual(core.pool(LEAGUE, setting), []);
    assert.equal(core.start(LEAGUE, setting, seeded(1)), null);
    assert.equal(core.poolInfo(LEAGUE, setting).playable, false);
  }
  // 難易度のキーがあっても null か undefined なら受け付け、持ち越さない
  for (const difficulty of [null, undefined]) {
    assert.ok(core.isValidSetting({ mode: "school", target: "current", difficulty }));
    assert.deepEqual(core.start(LEAGUE, { mode: "school", target: "current", difficulty }, seeded(1)).setting, {
      mode: "school",
      target: "current",
    });
  }
});

test("設定の呼び名: ヒント・対象。年代は「〜の選手」", () => {
  assert.equal(core.settingLabel({ mode: "school", target: "current" }), "学生時代のみ・2026/2027シーズンのチーム");
  assert.equal(core.settingLabel({ mode: "proOnly", target: "era1995" }), "プロのみ・1995〜1999年の選手");
  assert.equal(core.settingLabel({ mode: "pro", target: "era2025" }), "学生時代＋プロ・2025年〜の選手");
  assert.equal(core.settingLabel({ mode: "pro", target: "era1994" }), "学生時代＋プロ・〜1994年の選手");
  assert.equal(core.settingLabel({ mode: "school", target: "all" }), "学生時代のみ・全員");
});

// ── 出題の対象 ──────────────────────────────────────────

test("30 通りの設定の人数（作り物）", () => {
  for (const [mode, target, size, names] of LEAGUE_POOLS) {
    const setting = { mode, target };
    const info = core.poolInfo(LEAGUE, setting);
    assert.equal(core.pool(LEAGUE, setting).length, size, settingKey(setting));
    assert.deepEqual(info, { size, names, questions: Math.min(10, names), playable: names >= 4 }, settingKey(setting));
  }
  assert.equal(playableSettings(LEAGUE).length, 27, "2000〜2004年の 3 通りだけ遊べない");
});

test("対象の絞り方: 区分か年代、出題できるか。年代は京都の在籍が 1 年でも重なれば入る", () => {
  const ids = (setting) => new Set(core.pool(LEAGUE, setting).map((player) => player.id));
  for (const player of LEAGUE) {
    assert.equal(ids({ mode: "school", target: "current" }).has(player.id), player.group === "now" && player.eligible.school);
    assert.equal(ids({ mode: "pro", target: "all" }).has(player.id), player.eligible.pro);
    for (const era of core.ERAS) {
      const overlaps = player.kyotoYears.from <= era.to && player.kyotoYears.to >= era.from;
      assert.equal(ids({ mode: "school", target: era.value }).has(player.id), overlaps && player.eligible.school, `${player.id} ${era.value}`);
    }
  }
  // 境目: 1994 年の人は〜1994年、1995 年の人は 1995〜1999年。2029 年までは 2025年〜
  const edge = (from, to) => makePlayer({ stageCount: 2, years: { from, to } });
  const cases = [
    [edge(1966, 1990), ["era1994"]],
    [edge(1994, 1994), ["era1994"]],
    [edge(1995, 1995), ["era1995"]],
    [edge(1999, 2000), ["era1995", "era2000"]],
    [edge(1990, 2026), core.ERAS.map((era) => era.value)],
    [edge(2025, 2026), ["era2025"]],
  ];
  for (const [player, eras] of cases) {
    const inEras = core.ERAS.filter((era) => core.pool([player], { mode: "school", target: era.value }).length === 1).map((era) => era.value);
    assert.deepEqual(inEras, eras, `${player.kyotoYears.from}〜${player.kyotoYears.to}`);
  }
  // 在籍年が無い選手は、どの年代にも入らない（全員と 2026/2027シーズンのチームには入る）
  const { kyotoYears, ...noYears } = makePlayer({ stageCount: 2 });
  assert.equal(core.ERAS.some((era) => core.pool([noYears], { mode: "school", target: era.value }).length > 0), false);
  assert.equal(core.pool([noYears], { mode: "school", target: "all" }).length, 1);
});

test("プロのみ: 学生時代＋プロで出せて、在籍したクラブが 2 つ以上ある選手。学校段は枠にしない", () => {
  const two = makePlayer({ stageCount: 3, pro: "北クラブ→京都" });
  const one = makePlayer({ stageCount: 3, pro: "北クラブ" }); // 作り物。京都の無いプロ経歴（実データには無い形）
  const kyotoOnly = makePlayer({ stageCount: 3, pro: "京都" });
  const pool = (player) => core.pool([player], { mode: "proOnly", target: "all" }).length;
  assert.equal(pool(two), 1);
  assert.equal(one.eligible.pro, true);
  assert.equal(pool(one), 0, "クラブが 1 つだと 1 枠目で答えが決まる");
  assert.equal(pool(kyotoOnly), 0);
  assert.deepEqual(core.boxes(two, "proOnly").map((box) => box.label), ["プロ1", "プロ2"]);
  assert.deepEqual(core.boxes(two, "pro").map((box) => box.label), ["小学", "中学", "高校", "プロ1", "プロ2"]);
});

test("学生時代＋プロ: eligible.schoolAndPro で決める（2026-12-06 に「枠が2つ以上」にゆるめた）。キーが無い前の形のデータでは eligible.pro", () => {
  const pool = (player, mode) => core.pool([player], { mode, target: "all" }).length;
  // 学校段 1 つ + プロ経歴が京都だけ（実データのデイビッジ・シルバ、福西範宏と同じ形）
  const kyotoOnly = makePlayer({ stageCount: 1, pro: "京都" });
  assert.equal(kyotoOnly.eligible.pro, false);
  assert.equal(pool(kyotoOnly, "pro"), 0, "schoolAndPro が無ければ eligible.pro のまま");
  kyotoOnly.eligible.schoolAndPro = true;
  assert.equal(pool(kyotoOnly, "pro"), 1);
  assert.equal(pool(kyotoOnly, "proOnly"), 0, "プロのみは eligible.pro のまま（京都のほかのクラブが要る）");
  assert.equal(pool(kyotoOnly, "school"), 0, "学生時代のみは学校段 2 つ以上のまま");
  assert.deepEqual(core.boxes(kyotoOnly, "pro").map((box) => box.text).slice(-1), ["京都"]);
  assert.equal(core.boxes(kyotoOnly, "pro").length, 2);
  // schoolAndPro が false なら、eligible.pro が真でも学生時代＋プロには出さない（キーがあればそちらを見る）
  const withPro = makePlayer({ stageCount: 2, pro: "北クラブ→京都" });
  withPro.eligible.schoolAndPro = false;
  assert.equal(pool(withPro, "pro"), 0);
  assert.equal(pool(withPro, "proOnly"), 1);
  // 形: schoolAndPro は省くか真偽。ほかの値は受け付けない
  const players = groupedLeague(4);
  const good = { version: 1, generated: "test", quiz: "career-quiz", players };
  assert.equal(core.isValidData(good), true);
  const withFlag = players.map((player) => ({ ...player, eligible: { ...player.eligible, schoolAndPro: player.eligible.pro } }));
  assert.equal(core.isValidData({ ...good, players: withFlag }), true);
  for (const bad of ["true", 1, null]) {
    const data = { ...good, players: withFlag.map((player, index) => (index === 0 ? { ...player, eligible: { ...player.eligible, schoolAndPro: bad } } : player)) };
    assert.equal(core.isValidData(data), false, `schoolAndPro: ${JSON.stringify(bad)}`);
  }
});

test("対象が 10 人未満ならその人数だけ出し、名前が 4 種類未満なら遊べない", () => {
  const setting = { mode: "school", target: "era2010" };
  const seven = Array.from({ length: 7 }, () => makePlayer({ stageCount: 2 }));
  assert.deepEqual(core.poolInfo(seven, setting), { size: 7, names: 7, questions: 7, playable: true });
  assert.equal(core.start(seven, setting, seeded(3)).questions.length, 7);

  const four = seven.slice(0, 4);
  assert.deepEqual(core.poolInfo(four, setting), { size: 4, names: 4, questions: 4, playable: true });
  const state = core.start(four, setting, seeded(3));
  assert.equal(state.questions.length, 4);
  for (const question of state.questions) {
    assert.deepEqual(question.choices.map((choice) => choice.id).sort(), four.map((player) => player.id).sort());
    assert.equal(question.relaxed, true, "4 人しかいないので、ほかの問の正解も候補に出す");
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

test("枠: 空の学校段は枠もラベルも作らず、ラベルを詰め直さない。値のある段どうしの間の空きは gapsBefore に持つ", () => {
  const player = makePlayer({ stages: { juniorHigh: "北中学校", university: "西大学" }, wikiOnly: ["university"] });
  assert.deepEqual(core.boxes(player, "school"), [
    { key: "juniorHigh", label: "中学", text: "北中学校", wikiOnly: false, gapsBefore: [] },
    { key: "university", label: "大学", text: "西大学", wikiOnly: true, gapsBefore: ["高校"] },
  ]);
  const all = makePlayer({ stageCount: 4 });
  assert.deepEqual(core.boxes(all, "school").map((box) => box.label), ["小学", "中学", "高校", "大学"]);
  assert.ok(core.boxes(all, "school").every((box) => box.gapsBefore.length === 0));
  assert.deepEqual(core.boxes(makePlayer({ stageCount: 0 }), "school"), []);
  // 先頭の前（小学が無い）と、最後の後（大学に行かずにプロ）は空きとして数えない
  const late = makePlayer({ stages: { high: "東高等学校" }, pro: "北クラブ→京都" });
  assert.ok(core.boxes(late, "pro").every((box) => box.gapsBefore.length === 0));
  const twoGaps = makePlayer({ stages: { elementary: "第一少年団", university: "西大学" } });
  assert.deepEqual(core.boxes(twoGaps, "school")[1].gapsBefore, ["中学", "高校"]);
});

test("枠: 学校段の中の「→」は分けず、1 段 1 枠のまま", () => {
  const player = makePlayer({ stages: { elementary: "第一少年団→第二少年団（南小学校）", high: "東高等学校" } });
  assert.deepEqual(core.boxes(player, "school").map((box) => box.text), ["第一少年団→第二少年団（南小学校）", "東高等学校"]);
});

test("枠: 学生時代＋プロでは 1 クラブ 1 枠。前後の空白と空の要素を除き、京都と（期限付き）は残す", () => {
  const player = makePlayer({
    stages: { high: "東高等学校" },
    pro: " 京都 →南クラブ（期限付き）→→ 京都→東クラブ ",
    proWikiOnly: [1, 3],
  });
  const pro = [
    { key: "pro1", label: "プロ1", text: "京都", wikiOnly: false, gapsBefore: [] },
    { key: "pro2", label: "プロ2", text: "南クラブ（期限付き）", wikiOnly: true, gapsBefore: [] },
    { key: "pro3", label: "プロ3", text: "京都", wikiOnly: false, gapsBefore: [] },
    { key: "pro4", label: "プロ4", text: "東クラブ", wikiOnly: true, gapsBefore: [] },
  ];
  assert.deepEqual(core.boxes(player, "pro"), [{ key: "high", label: "高校", text: "東高等学校", wikiOnly: false, gapsBefore: [] }].concat(pro));
  assert.deepEqual(core.boxes(player, "proOnly"), pro, "プロのみは学校段を出さない");
});

test("枠: 学生時代のみにはプロの枠が出ない。プロ経歴が無ければ学生時代＋プロでも出ない", () => {
  const withPro = makePlayer({ stageCount: 2, pro: "北クラブ→京都", proWikiOnly: [0, 1] });
  assert.deepEqual(core.boxes(withPro, "school").map((box) => box.key), ["juniorHigh", "high"]);
  assert.deepEqual(core.boxes(withPro, "pro").map((box) => box.key), ["juniorHigh", "high", "pro1", "pro2"]);
  assert.deepEqual(core.boxes(withPro, "proOnly").map((box) => box.key), ["pro1", "pro2"]);
  assert.deepEqual(core.boxes(makePlayer({ stageCount: 3 }), "pro").map((box) => box.key), ["elementary", "juniorHigh", "high"]);
});

test("選手の情報（答え合わせ用）: 学校段とプロの全部の枠。京都とサンガのユースを強調し、国籍と在籍年を名前で持つ", () => {
  const player = makePlayer({
    stages: { juniorHigh: "京都サンガF.C.U-15", high: "東高等学校" },
    pro: "京都→南クラブ（期限付き）→京都（期限付き）",
    wikiOnly: ["high"],
    proWikiOnly: [1],
    nationality: "br",
    years: { from: 2005, to: 2008 },
    position: "DF",
  });
  assert.deepEqual(core.profile(player), {
    id: player.id,
    name: player.name,
    position: "DF",
    nationality: "ブラジル",
    kyotoYears: { from: 2005, to: 2008 },
    career: [
      { label: "中学", text: "京都サンガF.C.U-15", home: true, wikiOnly: false },
      { label: "高校", text: "東高等学校", home: false, wikiOnly: true },
      { label: "プロ1", text: "京都", home: true, wikiOnly: false },
      { label: "プロ2", text: "南クラブ（期限付き）", home: false, wikiOnly: true },
      { label: "プロ3", text: "京都（期限付き）", home: true, wikiOnly: false },
    ],
  });
  assert.equal(core.profile(makePlayer({ stageCount: 2, nationality: "zz" })).nationality, "ZZ", "表に無いコードは大文字のまま");
  const { nationality, kyotoYears, ...bare } = makePlayer({ stageCount: 2 });
  assert.equal(core.profile(bare).nationality, null);
  assert.equal(core.profile(bare).kyotoYears, null);
  // 「京都」で始まる別のクラブは強調しない
  assert.equal(core.profile(makePlayer({ pro: "京都府警→京都" })).career[0].home, false);
  assert.equal(core.yearsText({ from: 1998, to: 1999 }), "1998〜1999年");
  assert.equal(core.yearsText({ from: 2026, to: 2026 }), "2026年");
  assert.equal(core.yearsText(null), "");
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
  const setting = { mode: "school", target: "era2010" };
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
  const setting = { mode: "school", target: "era2010" };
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
      const same = others.filter((choice) => sharesPosition(positionOf.get(choice.id), mine));
      assert.equal(same.length, Math.min(3, reachable[mine]), `seed ${seed} ${mine}`);
    }
    assertRunIsSound(members, setting, state, `seed ${seed}`);
  }
});

test("四択: 不正解は、同じ対象の範囲（年代・2026/2027シーズンのチーム）から引く。ほかの年代の人を混ぜない", () => {
  for (const setting of playableSettings(LEAGUE)) {
    for (let seed = 1; seed <= 50; seed += 1) {
      for (const question of core.start(LEAGUE, setting, seeded(seed)).questions) {
        for (const choice of question.choices) {
          const player = LEAGUE.find((entry) => entry.id === choice.id);
          assert.ok(inTarget(player, setting.target), `${settingKey(setting)} seed ${seed}: ${choice.id} は範囲の外`);
        }
      }
    }
  }
});

test("同じ回の中で: ほかの問の正解の人を不正解に出さず、同じ人を不正解に出すのは 2 回まで（候補が足りるとき）", () => {
  assert.equal(core.MAX_DISTRACTOR_REPEAT, 2);
  for (const target of ["all", "era2010", "current"]) {
    const setting = { mode: "school", target };
    let relaxed = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = core.start(LEAGUE, setting, seeded(seed));
      relaxed += state.questions.filter((question) => question.relaxed).length;
      const answers = new Set(state.questions.map((question) => question.player.name));
      const shown = assertRunIsSound(LEAGUE, setting, state, `${target} seed ${seed}`);
      if (target === "all") {
        for (const [name, count] of shown) {
          assert.ok(!answers.has(name) && count <= 2, `${target} seed ${seed}: ${name}`);
        }
      }
    }
    if (target === "all") assert.equal(relaxed, 0, "48 人いれば、広げずにすむ");
  }
});

test("候補が足りないときだけ: 同じ範囲の中で、ほかの問の正解の人や上限に達した人も出す（ほかの年代へは広げない）", () => {
  // 1995〜1999年の学生時代のみは 12 人で 10 問。範囲には学生時代に出せない人が 10 人いる
  const setting = { mode: "school", target: "era1995" };
  let relaxed = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    const state = core.start(LEAGUE, setting, seeded(seed));
    assertRunIsSound(LEAGUE, setting, state, `seed ${seed}`);
    relaxed += state.questions.filter((question) => question.relaxed).length;
    for (const question of state.questions) {
      for (const choice of question.choices) {
        assert.ok(inTarget(LEAGUE.find((player) => player.id === choice.id), "era1995"), `seed ${seed}: 範囲の外から足した`);
      }
    }
  }
  assert.ok(relaxed > 0, "狭い年代では、広げる問がある");
});

test("同じ名前の 2 人: 正解としては 1 回に 1 人だけ。1 つの四択に並ばない。名前に区別のラベルを付けない", () => {
  const setting = { mode: "pro", target: "era1995" };
  const twins = LEAGUE.filter((player) => player.name === "同名選手");
  assert.equal(twins.length, 2);
  const twinIds = new Set(twins.map((player) => player.id));
  let appeared = 0;
  for (let seed = 1; seed <= 300; seed += 1) {
    const state = core.start(LEAGUE, setting, seeded(seed));
    assert.equal(state.questions.length, 10, "12 人で名前は 11 種類。10 問");
    const asAnswer = state.questions.filter((question) => twinIds.has(question.player.id));
    assert.ok(asAnswer.length <= 1, `seed ${seed}: 同じ回に 2 人とも正解として出た`);
    appeared += asAnswer.length;
    for (const question of state.questions) {
      const inChoices = question.choices.filter((choice) => twinIds.has(choice.id));
      assert.ok(inChoices.length <= 1, `seed ${seed}: 1 つの四択に 2 人とも並んだ`);
      for (const choice of inChoices) assert.equal(choice.name, "同名選手");
    }
  }
  assert.ok(appeared > 200, "名前が 11 種類で 10 問なので、たいていどちらか 1 人が出る");
});

test("乱数を固定すると同じ 1 回になる。乱数を省いても動く", () => {
  const setting = { mode: "pro", target: "all" };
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

test("30 通りの設定 × 乱数 200 通り: 遊べる 27 通りは決まりどおり。遊べない 3 通りは始まらない", () => {
  for (const setting of core.settings()) {
    const playable = core.poolInfo(LEAGUE, setting).playable;
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = core.start(LEAGUE, setting, seeded(seed * 7919));
      if (!playable) {
        assert.equal(state, null, settingKey(setting));
        continue;
      }
      assertRunIsSound(LEAGUE, setting, state, `${settingKey(setting)} seed ${seed}`);
      assert.deepEqual(state.setting, setting);
    }
  }
});

test("並びが偏らない: 正解は四択のどの位置にも出て、出題の順も不正解の顔ぶれも回ごとに変わる", () => {
  const setting = { mode: "school", target: "all" };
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
  assert.ok(askedFirst.size > members.length * 0.9, "1 問目に出ない選手が多い");

  // 不正解は、同じポジションの選手のなかで回ごとに変わる（同じポジションの全員が、いつかは並ぶ）。
  // その回のほかの問の正解の人を外すので、同じポジションが足りない問ではほかのポジションの人も並ぶ。
  for (const [id, seen] of wrongChoices) {
    const answer = byId.get(id);
    const candidates = members.filter((player) => player.id !== id && player.position === answer.position);
    assert.ok(candidates.length > 3, "この確認は、同じポジションが 4 人以上いる前提");
    for (const candidate of candidates) assert.ok(seen.has(candidate.id), `${id} の不正解に ${candidate.id} が 1 度も並ばない`);
    const samePosition = [...seen].filter((other) => byId.get(other).position === answer.position).length;
    assert.ok(samePosition >= seen.size / 2, `${id} の不正解の顔ぶれは、同じポジションが多い`);
  }
});

// ── 同じ経歴の人（案 A、2026-12-06） ─────────────────────────────

test("同じ経歴: careerKey はその段階で見える枠のラベルと中身で決まる", () => {
  const stages = { juniorHigh: "同じ中学校", high: "同じ高等学校" };
  const a = makePlayer({ stages, pro: "北クラブ→京都" });
  const b = makePlayer({ stages, pro: "南クラブ→京都" });
  const c = makePlayer({ stages: { juniorHigh: "同じ中学校", high: "別の高等学校" } });
  const d = makePlayer({ stages: { elementary: "同じ中学校", high: "同じ高等学校" } });
  const e = makePlayer({ stages: { high: "別の高等学校" }, pro: "北クラブ→京都" });
  assert.equal(core.careerKey(a, "school"), core.careerKey(b, "school"), "学生時代のみではプロ経歴を見ない");
  assert.notEqual(core.careerKey(a, "pro"), core.careerKey(b, "pro"), "学生時代＋プロではプロ経歴も見る");
  assert.equal(core.careerKey(a, "proOnly"), core.careerKey(e, "proOnly"), "プロのみでは学校を見ない");
  assert.notEqual(core.careerKey(a, "school"), core.careerKey(c, "school"), "1 枠でも中身が違えば別");
  assert.notEqual(core.careerKey(a, "school"), core.careerKey(d, "school"), "ラベル（段）が違えば別");
});

test("同じ経歴の 4 人: 1 人が正解のとき、残りの 3 人は四択に入らない。1 枠だけ違う人は入ってよい", () => {
  const setting = { mode: "school", target: "era2010" };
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
  // 設定は学生時代のみ・2010〜2014年（学校段 2、2009〜2011 年）。日本人は対象に 8 人。
  const players = [];
  for (let i = 0; i < 8; i += 1) players.push(makePlayer({ stageCount: 2, nationality: "jp" }));
  for (let i = 0; i < foreignInPool; i += 1) players.push(makePlayer({ stageCount: 2, nationality: "br" }));
  // 対象の外（同じ年代だが学校段が 1 つで、学生時代のみには出ない）
  for (let i = 0; i < foreignOutsidePool; i += 1) players.push(makePlayer({ stageCount: 1, nationality: "kr" }));
  // 範囲の外（2026/2027シーズンのチーム。2024〜2026 年）
  for (let i = 0; i < foreignNow; i += 1) players.push(makePlayer({ group: "now", stageCount: 2, nationality: "br" }));
  return players;
}

const GROUPED_SETTING = { mode: "school", target: "era2010" };

test("国籍の区分: 答えが外国籍なら 4 つとも外国籍、日本人なら 4 つとも日本人（対象で足りるとき）", () => {
  const players = groupedLeague(5);
  for (let seed = 1; seed <= 200; seed += 1) {
    const stages = assertGroupedRun(players, GROUPED_SETTING, core.start(players, GROUPED_SETTING, seeded(seed)), `seed ${seed}`);
    assert.deepEqual(stages, [0, 10, 0, 0, 0], `seed ${seed}: 対象だけで決まる`);
  }
});

test("国籍の区分: 対象で足りないときは、同じ範囲のデータ → データ全体 → 別の区分の順に広げる", () => {
  const cases = [
    // [説明, データ, 外国籍が正解の問で、いちばん外側の段]
    ["対象の外国籍 3 人。同じ年代の対象外に 2 人", groupedLeague(3, { foreignOutsidePool: 2 }), 2],
    ["対象の外国籍 1 人。同じ年代にはほかに居ず、2026/2027シーズンのチームに 3 人", groupedLeague(1, { foreignNow: 3 }), 3],
    ["データ全体でも外国籍が 2 人", groupedLeague(1, { foreignNow: 1 }), 4],
  ];
  for (const [label, players, expected] of cases) {
    const byId = new Map(players.map((player) => [player.id, player]));
    let seen = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const state = core.start(players, GROUPED_SETTING, seeded(seed));
      assertGroupedRun(players, GROUPED_SETTING, state, `${label} seed ${seed}`);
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
  const setting = { mode: "proOnly", target: "era2010" };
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

test("国籍の区分: 実データと同じ大きさの作り物（7 人に 1 人を外国籍）で 30 通り × 乱数 100 通り。段 4 は出ない", (t) => {
  // 実データの経歴に、作り物の国籍を機械的に付ける（id の並びで 7 人に 1 人）。本物の国籍ではない。
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const players = data.players.map((player, index) => ({ ...player, nationality: index % 7 === 3 ? "br" : "jp" }));
  assert.equal(core.isValidData({ ...data, players }), true);
  const stages = [0, 0, 0, 0, 0];
  for (const setting of core.settings()) {
    for (let seed = 1; seed <= 100; seed += 1) {
      const state = core.start(players, setting, seeded(seed * 7919));
      assert.ok(state, `${settingKey(setting)}: 始められる`);
      assertGroupedRun(players, setting, state, `${settingKey(setting)} seed ${seed}`).forEach(
        (count, stage) => (stages[stage] += count)
      );
    }
  }
  t.diagnostic(`四択のいちばん外側の段: 1=${stages[1]} 2=${stages[2]} 3=${stages[3]} 4=${stages[4]}`);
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
  playAll(core.start(LEAGUE, { mode: "pro", target: "all" }, seeded(9)), 3);
  assert.equal(JSON.stringify(LEAGUE), before);
});

// ── 問の進み方 ──────────────────────────────────────────

const RUN_SETTING = { mode: "pro", target: "all" };

// 1 問目の枠が 4 つ以上ある回を、種を 1 から順に試して探す（決まった回になる）
function longRun() {
  for (let seed = 1; seed < 1000; seed += 1) {
    const state = core.start(LEAGUE, RUN_SETTING, seeded(seed));
    if (state.questions[0].boxes.length >= 4) return state;
  }
  throw new Error("枠が 4 つ以上の問が見つからない");
}

test("出題: 1 枠目だけ開いて始まり、閉じた枠の中身と Wikipedia のみの印は渡さない", () => {
  const state = longRun();
  assert.equal(state.index, 0);
  assert.equal(state.opened, 1);
  assert.equal(state.phase, "question");
  assert.deepEqual(state.outcomes, []);

  const screen = core.view(state);
  const question = state.questions[0];
  const count = question.boxes.length;
  assert.equal(screen.number, 1);
  assert.equal(screen.total, 10);
  assert.equal(screen.answered, 0, "リングは答えた問の数で進む");
  assert.equal(screen.score, 0);
  assert.equal(screen.outcome, null);
  assert.equal(screen.canOpen, true);
  assert.equal(screen.opened, 1);
  assert.equal(screen.points, 10, "いま当てると 10 点");
  assert.equal(screen.nextPoints, core.score(count, 2), "次の枠を開いてから当てたときの点");
  assert.equal(screen.boxes.length, count);
  assert.deepEqual(screen.boxes[0], { key: question.boxes[0].key, label: question.boxes[0].label, open: true, text: question.boxes[0].text, gapsBefore: [] });
  for (const box of screen.boxes.slice(1)) {
    assert.equal(box.open, false);
    assert.equal(box.text, null);
    assert.ok(box.label.length > 0, "閉じた枠にもラベルはある");
  }
  assert.ok(!JSON.stringify(screen).includes("wikiOnly"), "出題中の画面に Wikipedia のみの印を渡さない");
  // 渡すのはこの項目だけ。どれが正解かと、ポジションと、選手の情報は入っていない。
  assert.deepEqual(Object.keys(screen), [
    "phase", "number", "total", "answered", "score", "boxes", "opened", "points", "nextPoints", "canOpen", "choices", "isLast", "outcome",
  ]);
  assert.deepEqual(screen.choices, question.choices.map(({ id, name }) => ({ id, name })));
  for (const choice of screen.choices) assert.deepEqual(Object.keys(choice), ["id", "name"]);
  assert.ok(!JSON.stringify(screen).includes("kyotoYears") && !JSON.stringify(screen).includes("career"), "出題中に選手の情報を渡さない");
});

test("次のヒント: 古い順に 1 枠ずつ開き、全部開いたらそれ以上は開かない。点は開くたびに次の点へ", () => {
  let state = longRun();
  const count = state.questions[0].boxes.length;
  for (let opened = 2; opened <= count; opened += 1) {
    const next = core.openNext(state);
    assert.notEqual(next, state);
    assert.equal(next.opened, opened);
    const screen = core.view(next);
    assert.deepEqual(screen.boxes.map((box) => box.open), Array.from({ length: count }, (_, index) => index < opened));
    assert.equal(screen.points, core.view(state).nextPoints, "開く前に見せた点と、開いたあとの点が合う");
    assert.equal(screen.nextPoints, opened < count ? core.score(count, opened + 1) : null);
    state = next;
  }
  assert.equal(core.view(state).canOpen, false);
  assert.equal(core.openNext(state), state, "全部開いたあとは同じ状態を返す");
});

test("ヒント: 閉じた枠はどれからでも開ける。点は開いた数だけで決まる。開いた枠・範囲外・数でない番号は同じ状態を返す", () => {
  const state = longRun();
  const question = state.questions[0];
  const count = question.boxes.length;
  const last = count - 1;
  const snapshot = JSON.stringify(state);

  const jumped = core.openBox(state, last);
  assert.equal(JSON.stringify(state), snapshot, "もとの状態は書き換えない");
  assert.equal(jumped.opened, 2);
  assert.deepEqual(jumped.openedBoxes, [0, last]);
  const screen = core.view(jumped);
  assert.deepEqual(screen.boxes.map((box) => box.open), Array.from({ length: count }, (_, index) => index === 0 || index === last));
  assert.equal(screen.boxes[last].text, question.boxes[last].text, "開いた枠の中身を渡す");
  for (let index = 1; index < last; index += 1) assert.equal(screen.boxes[index].text, null, "間の閉じた枠の中身は渡さない");
  assert.equal(screen.points, core.view(state).nextPoints, "どの枠を開いても、開く前に見せた点になる");
  assert.equal(screen.points, core.view(core.openNext(state)).points, "古い順に開いたときと同じ点");
  assert.equal(screen.nextPoints, core.score(count, 3));
  assert.equal(screen.canOpen, true);

  assert.equal(core.openBox(jumped, last), jumped, "開いた枠をもう一度開いても変わらない");
  assert.equal(core.openBox(jumped, 0), jumped, "はじめから開いている 1 枠目も同じ");
  assert.equal(core.openBox(jumped, count), jumped, "範囲外");
  assert.equal(core.openBox(jumped, -1), jumped, "範囲外");
  assert.equal(core.openBox(jumped, "1"), jumped, "数でない番号");
  assert.equal(core.openBox(jumped, 1.5), jumped, "整数でない番号");

  // 後ろから開いても、openedBoxes は小さい順。openNext は、まだ開いていない枠のうち古い枠を開く
  const both = core.openBox(jumped, 1);
  assert.deepEqual(both.openedBoxes, [0, 1, last]);
  assert.deepEqual(core.openNext(jumped).openedBoxes, [0, 1, last]);

  // 答えると、開いた枠の番号も記録し、発表ではその枠だけを「開いていた」と伝える
  const answered = core.answer(both, question.player.id);
  assert.equal(answered.outcomes[0].points, core.score(count, 3));
  assert.deepEqual(answered.outcomes[0].openedBoxes, [0, 1, last]);
  assert.deepEqual(
    core.view(answered).boxes.map((box) => box.open),
    Array.from({ length: count }, (_, index) => index <= 1 || index === last)
  );
  assert.equal(core.openBox(answered, 2), answered, "答えたあとは開けない");

  // 次の問は 1 枠目だけ開いて始まる
  const advanced = core.advance(answered);
  assert.deepEqual(advanced.openedBoxes, [0]);
  assert.equal(advanced.opened, 1);
});

test("回答: 1 回で判定し、正解は開いた枠の数で点が決まる。発表では全部の枠と、答えの選手の情報を見せる", () => {
  let state = longRun();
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
    openedBoxes: [0, 1, 2],
    chosenId: question.player.id,
    wikiNote: false,
  });

  const screen = core.view(answered);
  const player = LEAGUE.find((entry) => entry.id === question.player.id);
  assert.equal(screen.phase, "answered");
  assert.equal(screen.answered, 1);
  assert.equal(screen.score, core.score(count, 3));
  assert.equal(screen.canOpen, false);
  assert.equal(screen.points, null);
  assert.equal(screen.nextPoints, null);
  assert.deepEqual(screen.outcome, {
    result: "correct",
    label: "正解",
    points: core.score(count, 3),
    chosenId: question.player.id,
    wikiNote: false,
    name: question.player.name,
    position: question.player.position,
    profile: core.profile(player),
    chosen: null,
  });
  assert.deepEqual(screen.boxes.map((box) => box.text), question.boxes.map((box) => box.text), "開けなかった枠も見せる");
  assert.deepEqual(screen.boxes.map((box) => box.open), question.boxes.map((_, index) => index < 3));
  assert.deepEqual(screen.boxes.map((box) => box.wikiOnly), question.boxes.map((box) => box.wikiOnly), "答えたあとは印も渡す");

  // 答えたあとは、選び直しもヒントもスキップも効かない。
  assert.equal(core.answer(answered, wrongChoice(answered)), answered);
  assert.equal(core.openNext(answered), answered);
  assert.equal(core.skip(answered), answered);
});

test("回答: 不正解と「わからない」は 0 点で、その問は終わる。不正解なら選んだ人の情報も見せる。四択に無い id は無視する", () => {
  const state = core.start(LEAGUE, RUN_SETTING, seeded(11));
  assert.equal(core.answer(state, "どこにも無いid"), state);
  assert.equal(core.answer(state, undefined), state);
  assert.equal(core.advance(state), state, "答える前は次へ進めない");

  const wrongId = wrongChoice(state);
  const wrong = core.answer(state, wrongId);
  assert.equal(wrong.phase, "answered");
  assert.deepEqual(wrong.outcomes[0], { result: "incorrect", points: 0, opened: 1, openedBoxes: [0], chosenId: wrongId, wikiNote: false });
  const outcome = core.view(wrong).outcome;
  assert.equal(outcome.label, "不正解");
  assert.equal(outcome.name, state.questions[0].player.name);
  assert.deepEqual(outcome.chosen, core.profile(LEAGUE.find((player) => player.id === wrongId)));
  assert.equal(outcome.profile.id, state.questions[0].player.id);

  const skipped = core.skip(state);
  assert.equal(skipped.phase, "answered");
  assert.deepEqual(skipped.outcomes[0], { result: "skip", points: 0, opened: 1, openedBoxes: [0], chosenId: null, wikiNote: false });
  assert.equal(core.view(skipped).outcome.label, "わからない");
  assert.equal(core.view(skipped).outcome.chosen, null);
  assert.equal(core.LABELS.result.skip, "わからない");
});

test("次の問題へ: 1 枠目だけ開いた状態で始まり、最後の問のあとは結果になる", () => {
  let state = core.start(LEAGUE, RUN_SETTING, seeded(11));
  for (let number = 1; number <= 10; number += 1) {
    assert.equal(core.view(state).number, number);
    assert.equal(core.view(state).answered, number - 1);
    assert.equal(core.view(state).isLast, number === 10);
    assert.equal(state.opened, 1);
    state = core.openNext(state);
    state = number % 2 === 0 ? core.skip(state) : core.answer(state, state.questions[state.index].player.id);
    assert.equal(state.phase, "answered");
    assert.equal(core.view(state).answered, number);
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

test("Wikipedia のみ（開いた枠）: 開いた学校の枠が Wikipedia のみなら true。閉じたままなら、発表で見せても false", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 2, wikiOnly: ["high"] }));
  const state = wikiRun(players, { mode: "school", target: "era2010" });
  for (const how of HOW) {
    assert.equal(noteAfter(state, 1, how), false, `${how}: 中学だけ開いた`);
    assert.equal(noteAfter(state, 2, how), true, `${how}: 高校（Wikipedia のみ）まで開いた`);
  }
  const revealed = core.view(core.skip(state));
  assert.equal(revealed.boxes[1].text, `東高等学校（${state.questions[0].player.id}）`, "発表では閉じていた枠も見せる");
  assert.equal(revealed.boxes[1].wikiOnly, true, "発表では、閉じていた枠にも印を付ける");
  assert.equal(revealed.outcome.wikiNote, false);
});

test("Wikipedia のみ（開いた枠）: 飛ばして開いた枠だけを見る。間の閉じた枠が Wikipedia のみでも false", () => {
  // 小学・中学・高校の 3 枠。中学（2 枠目）だけが Wikipedia のみ
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 3, wikiOnly: ["juniorHigh"] }));
  const state = wikiRun(players, { mode: "school", target: "era2010" });
  const skipped = core.openBox(state, 2);
  assert.equal(core.answer(skipped, skipped.questions[0].player.id).outcomes[0].wikiNote, false, "高校だけ開いた");
  const middle = core.openBox(state, 1);
  assert.equal(core.answer(middle, middle.questions[0].player.id).outcomes[0].wikiNote, true, "中学を開いた");
});

test("Wikipedia のみ（開いた枠）: 学生時代のみでは、プロ経歴だけが Wikipedia のみの選手に出さない", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 2, pro: "北クラブ→京都", proWikiOnly: [0, 1] }));
  const state = wikiRun(players, { mode: "school", target: "era2010" });
  for (const how of HOW) assert.equal(noteAfter(state, 2, how), false, how);
});

test("Wikipedia のみ（開いた枠）: プロの枠は位置で決まる。proWikiOnly が [1] なら、プロ2 を開いたときだけ", () => {
  // プロのみでも経歴が分かれるよう、クラブ名に番号を付ける
  const players = Array.from({ length: 5 }, (_, i) => makePlayer({ stageCount: 1, pro: `京都→北クラブ${i}`, proWikiOnly: [1] }));
  const state = wikiRun(players, { mode: "pro", target: "era2010" });
  assert.deepEqual(state.questions[0].boxes.map((box) => box.label), ["高校", "プロ1", "プロ2"]);
  for (const how of HOW) {
    assert.equal(noteAfter(state, 1, how), false, `${how}: 高校だけ`);
    assert.equal(noteAfter(state, 2, how), false, `${how}: プロ1（公式）まで`);
    assert.equal(noteAfter(state, 3, how), true, `${how}: プロ2（Wikipedia のみ）まで`);
  }
  const proOnly = wikiRun(players, { mode: "proOnly", target: "era2010" });
  assert.deepEqual(proOnly.questions[0].boxes.map((box) => box.label), ["プロ1", "プロ2"]);
  for (const how of HOW) assert.equal(noteAfter(proOnly, 2, how), true, `プロのみ ${how}`);
});

test("Wikipedia のみ（開いた枠）: proWikiOnly が無い選手は、プロの枠を全部開いても出さない", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 1, pro: "京都→北クラブ→京都" }));
  const state = wikiRun(players, { mode: "pro", target: "era2010" });
  for (const how of HOW) assert.equal(noteAfter(state, 4, how), false, how);
});

test("Wikipedia のみ（開いた枠）: 学生時代＋プロでも、開いた学校の枠が Wikipedia のみなら出す", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 1, pro: "京都→北クラブ", wikiOnly: ["high"] }));
  const state = wikiRun(players, { mode: "pro", target: "era2010" });
  for (const how of HOW) assert.equal(noteAfter(state, 1, how), true, how);
});

// ── 結果とシェア ─────────────────────────────────────────

test("結果: 合計点は各問の和。全部 1 枠目で当てれば 10 問で 100 点", () => {
  const perfect = playAll(core.start(LEAGUE, RUN_SETTING, seeded(21)));
  const summary = core.summary(perfect);
  assert.deepEqual(
    { score: summary.score, correct: summary.correct, total: summary.total, finished: summary.finished, rank: summary.rank },
    { score: 100, correct: 10, total: 10, finished: true, rank: "サンガの生き証人" }
  );

  let state = core.start(LEAGUE, RUN_SETTING, seeded(21));
  const first = state.questions[0];
  state = core.advance(core.answer(core.openNext(state), first.player.id));
  const wrongId = wrongChoice(state);
  state = core.advance(core.answer(state, wrongId));
  state = core.skip(core.openNext(core.openNext(state)));
  const result = core.summary(state);
  assert.equal(result.finished, false);
  assert.equal(result.score, core.score(first.boxes.length, 2));
  assert.equal(result.correct, 1);
  assert.equal(result.total, 10);
  assert.deepEqual(result.rows.map((row) => [row.number, row.result, row.points, row.opened, row.text]), [
    [1, "correct", core.score(first.boxes.length, 2), 2, `${first.boxes.length}枠中2枠開いて正解`],
    [2, "incorrect", 0, 1, "不正解"],
    [3, "skip", 0, 3, "わからない"],
  ]);
  assert.deepEqual(result.rows.map((row) => row.name), state.questions.slice(0, 3).map((question) => question.player.name));
  assert.deepEqual(result.rows.map((row) => row.boxCount), state.questions.slice(0, 3).map((question) => question.boxes.length));
  // 結果の行を開くと、答えの選手の経歴（不正解なら選んだ人も）が見られる（UX 改善リスト 13）
  const byId = (id) => LEAGUE.find((player) => player.id === id);
  assert.deepEqual(result.rows.map((row) => row.profile), state.questions.slice(0, 3).map((question) => core.profile(byId(question.player.id))));
  assert.deepEqual(result.rows.map((row) => row.chosen && row.chosen.id), [null, wrongId, null]);
});

test("結果の称号: 得点 ÷ 満点の割合で 6 つ。境目はその帯に入る", () => {
  assert.deepEqual(core.RANKS.map((rank) => rank.title), ["サンガの生き証人", "紫の生き字引", "紫の語り部", "ゴール裏の仲間", "紫の新星", "伸びしろ無限大"]);
  const cases = [
    [100, 10, "サンガの生き証人"],
    [99, 10, "紫の生き字引"],
    [80, 10, "紫の生き字引"],
    [79, 10, "紫の語り部"],
    [60, 10, "紫の語り部"],
    [40, 10, "ゴール裏の仲間"],
    [20, 10, "紫の新星"],
    [19, 10, "伸びしろ無限大"],
    [0, 10, "伸びしろ無限大"],
    [70, 7, "サンガの生き証人"],
    [56, 7, "紫の生き字引"],
    [0, 0, "伸びしろ無限大"],
  ];
  for (const [points, total, title] of cases) assert.equal(core.rankOf(points, total), title, `${points}/${total}`);
});

test("結果の Wikipedia のみの注記: 答え合わせで見せた経歴に Wikipedia のみの枠があれば、結果に 1 回だけ", () => {
  const players = Array.from({ length: 5 }, () => makePlayer({ stageCount: 2 }));
  players[0].wikiOnly = ["high"];
  const state = playAll(core.start(players, { mode: "school", target: "era2010" }, seeded(4)));
  assert.equal(core.summary(state).wikiNote, true, "5 人とも四択に出るので、答えの経歴か選んだ経歴のどこかに入る");
  const clean = Array.from({ length: 5 }, () => makePlayer({ stageCount: 2 }));
  assert.equal(core.summary(playAll(core.start(clean, { mode: "school", target: "era2010" }, seeded(4)))).wikiNote, false);
});

function fakeResult(marks, score) {
  const rows = Array.from(marks).map((mark, index) => ({ number: index + 1, result: mark === "o" ? "correct" : mark === "s" ? "skip" : "incorrect" }));
  return { score, correct: rows.filter((row) => row.result === "correct").length, total: rows.length, rows };
}

test("シェア文: 形は決まった 8 行（タイトル、副題と問数、称号、点、正誤の並びと正解数、出題、ハッシュタグ、URL）。選手の名前と偏差値は入れない", () => {
  const text = core.shareText(fakeResult("ooxoooxooo", 73), { mode: "school", target: "era2010" });
  assert.equal(
    text,
    [
      "＼ Career Path SANGA ／",
      "サンガ選手の経歴クイズ 10問チャレンジ",
      "称号：紫の語り部",
      "🏆 73点 / 100点",
      "🟣🟣❌🟣🟣🟣❌🟣🟣🟣（8/10）",
      "出題：学生時代のみ・2010〜2014年の選手",
      "#キャリアパスサンガ",
      "https://sangasanga.stars.ne.jp/career-quiz.html",
    ].join("\n")
  );
  assert.ok(!text.includes("偏差値"));
});

test("シェア文: 問数が 10 未満ならその数で、満点も問数 × 10。称号はその満点との割合。「わからない」は ❌。6 行目は画面の設定の呼び名と同じ", () => {
  const nine = core.shareText(fakeResult("oosoxoooo", 61), { mode: "pro", target: "current" }).split("\n");
  assert.equal(nine[0], "＼ Career Path SANGA ／");
  assert.equal(nine[1], "サンガ選手の経歴クイズ 9問チャレンジ");
  assert.equal(nine[2], "称号：紫の語り部");
  assert.equal(nine[3], "🏆 61点 / 90点");
  assert.equal(nine[4], "🟣🟣❌🟣❌🟣🟣🟣🟣（7/9）");
  assert.equal(Array.from(nine[4].replace("（7/9）", "")).length, 9);
  assert.equal(nine[5], "出題：学生時代＋プロ・2026/2027シーズンのチーム");

  for (const setting of core.settings()) {
    const line = core.shareText(fakeResult("oooooooooo", 100), setting).split("\n")[5];
    assert.equal(line, "出題：" + core.settingLabel(setting), settingKey(setting));
    for (const word of ["やさしい", "ふつう", "むずかしい", "混ぜる", "OB"]) assert.ok(!line.includes(word), `${settingKey(setting)}: ${word}`);
  }
  assert.equal(core.shareText(fakeResult("oooooooooo", 100), { mode: "proOnly", target: "era1994" }).split("\n")[5], "出題：プロのみ・〜1994年の選手");
  assert.equal(core.shareText(fakeResult("oooooooooo", 100), { mode: "school", target: "all" }).split("\n")[5], "出題：学生時代のみ・全員");
});

// X の重み付きの文字数（twitter-text の規則の概算）。URL は 23、絵文字は 2、ラテン文字などの範囲は 1、ほかは 2。
function xWeightedLength(text) {
  let length = 0;
  const rest = text.replace(/https?:\/\/\S+/g, () => {
    length += 23;
    return "";
  });
  const light = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];
  for (const { segment } of new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(rest)) {
    if (/\p{Extended_Pictographic}/u.test(segment)) {
      length += 2;
      continue;
    }
    for (const char of segment) {
      const code = char.codePointAt(0);
      length += light.some(([from, to]) => code >= from && code <= to) ? 1 : 2;
    }
  }
  return length;
}

test("シェア文: どの設定でも X の上限（280）に、ひとこと足せるだけの余りがある", () => {
  let longest = 0;
  for (const setting of core.settings()) {
    longest = Math.max(longest, xWeightedLength(core.shareText(fakeResult("ooooooooox", 100), setting)));
  }
  // 2026-12-06 に称号の行（いちばん長い「称号：サンガの生き証人」で 23）を足したので、残す分を 60 から 55 にした
  assert.ok(longest <= 225, `いちばん長いシェア文が ${longest}（280 から 55 は残す）`);
});

test("シェア文: 遊んだ 1 回からそのまま作れる", () => {
  const setting = { mode: "proOnly", target: "era1995" };
  const finished = playAll(core.start(LEAGUE, setting, seeded(8)), 2);
  const result = core.summary(finished);
  assert.equal(result.total, 10);
  const text = core.shareText(result, setting);
  const lines = text.split("\n");
  assert.equal(lines[0], "＼ Career Path SANGA ／");
  assert.equal(lines[1], "サンガ選手の経歴クイズ 10問チャレンジ");
  assert.equal(lines[2], "称号：" + result.rank, "称号は結果の画面と同じ");
  assert.equal(lines[3], `🏆 ${result.score}点 / 100点`);
  assert.equal(lines[4], "🟣".repeat(10) + "（10/10）");
  for (const question of finished.questions) assert.ok(!text.includes(question.player.name), "選手の名前を入れない");
});

test("シェアのリンク: X は text だけ、LINE は本文を URL エンコード。追跡用のクエリを付けない", () => {
  const text = core.shareText(fakeResult("ooxoooxooo", 73), { mode: "school", target: "era2010" });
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

test("統計から同じ設定の項目を探す。難易度の付いた項目（2026-12-06 より前の設定）とは合わない", () => {
  const stats = {
    version: 1,
    generated: "2026-12-20",
    period: { from: "2026-09-22", to: "2026-12-20" },
    sdType: "population",
    settings: [
      { mode: "school", target: "ob", difficulty: "normal", n: 142, mean: 61.4, sd: 17.2 },
      { mode: "school", target: "all", difficulty: "mixed", n: 210, mean: 58.1, sd: 18.0 },
      { mode: "school", target: "all", n: 150, mean: 57, sd: 16 },
      { mode: "pro", target: "current", difficulty: null, n: 120, mean: 55, sd: 12 },
      { mode: "proOnly", target: "era1995", n: 130, mean: 50, sd: 10 },
    ],
  };
  assert.equal(core.findStat(stats, { mode: "school", target: "all" }).n, 150, "難易度の付いた行は飛ばす");
  assert.equal(core.findStat(stats, { mode: "pro", target: "current" }).n, 120, "difficulty が null の行は合う");
  assert.equal(core.findStat(stats, { mode: "proOnly", target: "era1995" }).n, 130);
  assert.equal(core.findStat(stats, { mode: "proOnly", target: "era2000" }), null);
  assert.equal(core.findStat(stats, { mode: "school", target: "ob", difficulty: "normal" }), null, "選べない設定");
  for (const empty of [null, undefined, [], {}, { settings: null }, { settings: "x" }, { version: 1, generated: null, period: null, sdType: "population", settings: [] }]) {
    assert.equal(core.findStat(empty, { mode: "school", target: "all" }), null);
  }
  assert.equal(core.findStat({ settings: [null, 3, "x"] }, { mode: "school", target: "all" }), null);
  assert.equal(core.deviation(core.findStat(stats, { mode: "proOnly", target: "era1995" }), 70, 10), 70);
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

test("設定の面: 遊び方は 3 行の手順。ヒントの選択肢は 3 つで、呼び名と一言が規則と合う。難易度の欄は無い", () => {
  const html = fs.readFileSync(path.join(repoRoot, "public", "career-quiz.html"), "utf8");
  const howTo = (html.match(/<ol class="how-to"[^>]*>([\s\S]*?)<\/ol>/) || [])[1];
  assert.ok(howTo, "career-quiz.html に遊び方の手順（ol.how-to）が無い");
  assert.equal((howTo.match(/<li\b/g) || []).length, 3, "手順は 3 行");
  const steps = howTo.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.ok(steps.includes("開いた枠がヒント"), "1 行目: 開いた枠がヒント");
  assert.ok(steps.includes("1問最大10点") && steps.includes("1回10問"), "3 行目: 点と問数（数字の前後に空きを入れない）");
  assert.equal(core.MAX_POINTS, 10);
  assert.equal(core.MAX_QUESTIONS, 10);

  const modes = [...html.matchAll(/<input type="radio" name="mode" value="([a-zA-Z]+)"[^>]*>\s*<span class="mode-text">\s*<span class="mode-title">([^<]+)<\/span>\s*<span class="mode-note">([^<]+)<\/span>/g)];
  assert.deepEqual(modes.map((match) => match[1]), ["proOnly", "school", "pro"], "並びはプロのみ・学生時代のみ・学生時代＋プロ");
  for (const [, value, title, note] of modes) {
    assert.equal(title, core.LABELS.mode[value], `${value} の呼び名`);
    assert.equal(note, core.LABELS.modeNote[value], `${value} の一言`);
  }
  assert.match(html, /name="mode" value="school"[^>]*\bchecked\b/, "初期は学生時代のみ");
  for (const word of ["difficulty", "難易度"]) assert.ok(!html.includes(word), `career-quiz.html に ${word} が残っている`);
});

test("掲載選手の一覧: 出題できる選手（どれかのヒントで出せる人）だけ。人数を docs と合わせる", () => {
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const listed = data.players.filter((player) => player.eligible.school || player.eligible.pro || player.eligible.schoolAndPro);
  const now = listed.filter((player) => player.group === "now");
  const ob = listed.filter((player) => player.group === "ob");
  // docs/career-quiz.md「掲載選手の一覧」に書いた数（2026-12-06、どれにも出ない 21 人を調べ直し、学生時代＋プロの条件をゆるめた
  // 316 人のデータ。どれにも出ない人はいなくなった。加入内定のデューフエマニエル凛太朗と、2026-12-23 に完全移籍で加入した真瀬拓海を足した）。データを差し替えたら両方を直す
  assert.deepEqual(
    { all: data.players.length, listed: listed.length, now: now.length, ob: ob.length, neither: data.players.length - listed.length },
    { all: 316, listed: 316, now: 45, ob: 271, neither: 0 }
  );
  // プロのみで出せる人は eligible.pro、eligible.pro の人は学生時代＋プロ（eligible.schoolAndPro）でも出せる（一覧の条件は変わらない）
  for (const player of data.players) {
    if (core.pool([player], { mode: "proOnly", target: "all" }).length) assert.ok(player.eligible.pro, player.id);
    if (player.eligible.pro) assert.ok(player.eligible.schoolAndPro, player.id);
    assert.equal(core.pool([player], { mode: "pro", target: "all" }).length === 1, player.eligible.schoolAndPro, player.id);
  }
  // 同じ登録名だった 2 人は、名前で区別する（2026-12-06 の決定。M398 は J リーグ公式の表記「パウリーニョ ボイア」から）。
  // いまのデータに同じ名前の選手はいない（同じ名前の扱いは、作り物の選手で確かめる）
  assert.deepEqual(listed.filter((player) => player.name.startsWith("パウリーニョ")).map((player) => [player.id, player.name]), [["M201", "パウリーニョ"], ["M398", "パウリーニョ・ボイア"]]);
  assert.equal(new Set(data.players.map((player) => player.name)).size, data.players.length, "同じ名前の選手がいる");
  // データの並び（id の順）のまま
  const ids = data.players.map((player) => player.id);
  assert.deepEqual(ids, ids.slice().sort(), "データが id の順に並んでいる");

  // 画面のコードは、名前を HTML として入れない。コンソールにも出さない
  const js = fs.readFileSync(path.join(repoRoot, "public", "assets", "career-quiz.js"), "utf8");
  for (const word of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "console."]) {
    assert.ok(!js.includes(word), `career-quiz.js に ${word} がある`);
  }
  assert.match(js, /eligible\.school \|\| player\.eligible\.pro \|\| player\.eligible\.schoolAndPro === true/, "一覧に載せる条件が変わった（ここと docs を直す）");
  // いまの設定で出ない人は、薄い字だけでなく文字でも示す（2026-12-06 の案C。色だけに頼らない）
  assert.match(js, /Core\.pool\(players, currentSetting\(\)\)/, "一覧の印は、いまの設定の出題の対象から付ける");
  assert.ok(js.includes('"この設定では"') && js.includes('"出ません"'), "出ない人に「この設定では出ません」の文字を添える");
  assert.match(js, /function renderPool\(\)[\s\S]*?updatePlayerList\(\);[\s\S]*?\n  \}/, "設定を変えるたびに一覧の印も付け直す");

  // 案C の人数（2026-12-06 のデータ。学生時代＋プロの条件をゆるめ、プロ経歴が空だった 3 人を足したあと。中谷勇介の小学・中学を足したあと）。学生時代のみ・全員では 103 人が出ず、学生時代＋プロ・全員では全員が出る
  const inSchoolAll = new Set(core.pool(data.players, { mode: "school", target: "all" }).map((player) => player.id));
  assert.equal(listed.filter((player) => !inSchoolAll.has(player.id)).length, 103);
  const inProAll = new Set(core.pool(data.players, { mode: "pro", target: "all" }).map((player) => player.id));
  assert.equal(listed.filter((player) => !inProAll.has(player.id)).length, 0);
});

test("結果の画像: 1200×630（OGP と同じ）で、<img> の大きさと合う。モーダルは見出しを持たず、画像にフォーカスできる", () => {
  const image = fs.readFileSync(path.join(repoRoot, "public", "assets", "career-quiz-share-image.js"), "utf8");
  const width = Number((image.match(/const WIDTH = (\d+);/) || [])[1]);
  const height = Number((image.match(/const HEIGHT = (\d+);/) || [])[1]);
  assert.deepEqual([width, height], [1200, 630], "画像の大きさ（docs/design/career-sanga-DESIGN.md §5.9）");
  // 称号を点の近く（リングの左）に大きく描く（2026-12-06 Kou）
  assert.match(image, /\bdrawRank\(ctx, summary\);/, "結果の画像に称号を描く");

  const html = fs.readFileSync(path.join(repoRoot, "public", "career-quiz.html"), "utf8");
  const dialog = (html.match(/<dialog\b[^>]*id="share-dialog"[^>]*>[\s\S]*?<\/dialog>/) || [])[0];
  assert.ok(dialog, "結果の画像のモーダルが無い");
  assert.match(dialog, /^<dialog\b[^>]*\baria-label="結果の画像"/, "モーダルの名前は aria-label「結果の画像」");
  assert.doesNotMatch(dialog, /aria-labelledby|<h[1-6]\b/, "モーダルに見出しを置かない（2026-12-06 に消した）");
  const img = (dialog.match(/<img\b[^>]*id="share-image"[^>]*>/) || [])[0];
  assert.ok(img, "モーダルに画像が無い");
  assert.match(img, new RegExp(`width="${width}" height="${height}"`), "<img> の width / height を画像の大きさと合わせる");
  assert.match(img, /tabindex="-1"/, "開いたときに画像へフォーカスする");
  // シェア文と画像の違いを書き分ける（UX 改善リスト 17）
  assert.ok(html.includes("シェア文には選手の名前は入りません。画像には入ります"), "シェア文と画像の説明");

  // 画面の結果の行の印は SVG の形（字の ○ × – に戻さない）
  const js = fs.readFileSync(path.join(repoRoot, "public", "assets", "career-quiz.js"), "utf8");
  assert.ok(!js.includes("RESULT_MARKS"), "結果の行の印を字で書いている");
  assert.match(js, /M5 5 L15 15 M15 5 L5 15/, "不正解と「わからない」の × の形");
});

// 実データの 30 通りの人数（2026-12-06、316 人のデータ（2026-12-23 に真瀬拓海を足した）。どれにも出ない 21 人の調べ直しと、学生時代＋プロの条件をゆるめたあと。
// 在籍年度で数えた）。データを差し替えたら docs/career-quiz.md と一緒に直す。
// 2026/2027シーズンのチームと全員は、データの検査の件数（EXPECTED.eligible）からも数え直す。
const REAL_POOLS = {
  school: { current: 35, era1994: 12, era1995: 46, era2000: 30, era2005: 39, era2010: 48, era2015: 53, era2020: 56, era2025: 45, all: 213 },
  proOnly: { current: 35, era1994: 19, era1995: 72, era2000: 53, era2005: 60, era2010: 59, era2015: 63, era2020: 74, era2025: 48, all: 295 },
  pro: { current: 45, era1994: 23, era1995: 81, era2000: 56, era2005: 61, era2010: 60, era2015: 65, era2020: 76, era2025: 58, all: 316 },
};

test("実データ: 30 通りの設定の人数。どれも 10 人以上で遊べる。2026/2027シーズンのチームと全員は検査の件数と合う", () => {
  const { EXPECTED } = createRequire(import.meta.url)(validatorPath);
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  assert.equal(core.isValidData(data), true);

  const sum = (object) => Object.values(object).reduce((a, b) => a + b, 0);
  for (const setting of core.settings()) {
    const info = core.poolInfo(data.players, setting);
    assert.equal(info.size, REAL_POOLS[setting.mode][setting.target], settingKey(setting));
    assert.equal(info.playable, true, `${settingKey(setting)}: 四択が作れない`);
    assert.ok(info.size >= 10, `${settingKey(setting)}: 10 人未満（隣の年代とまとめる）`);
    // 学生時代＋プロ（値 pro）は eligible.schoolAndPro、プロのみ（proOnly）は eligible.pro で数える（2026-12-06 から）
    const counted = { school: EXPECTED.eligible.school, proOnly: EXPECTED.eligible.pro }[setting.mode];
    const nowCount = counted ? sum(counted.now) : EXPECTED.eligible.schoolAndPro.now;
    const obCount = counted ? sum(counted.ob) : EXPECTED.eligible.schoolAndPro.ob;
    if (setting.target === "current") assert.equal(info.size, nowCount, settingKey(setting));
    if (setting.target === "all") assert.equal(info.size, nowCount + obCount, settingKey(setting));
  }
});

test("実データ: 30 通りの設定 × 乱数 100 通りを最後まで遊べる。四択に同じ名前・同じ経歴の組が無い。年代の候補は同じ年代から", (t) => {
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const byId = new Map(data.players.map((player) => [player.id, player]));
  const grouped = core.nationalityCoverage(data.players) === "all";
  const stages = [0, 0, 0, 0, 0];
  let withTwin = 0; // 正解と同じ経歴の人が対象にいた問（外したので四択には並ばない）
  let relaxed = 0; // ほかの問の正解の人や、上限に達した人も候補に入れた問
  let outside = 0; // 年代の設定で、ほかの年代の人を候補に入れた問
  let questions = 0;
  for (const setting of core.settings()) {
    for (const player of core.pool(data.players, setting)) {
      const list = core.boxes(player, setting.mode);
      assert.ok(list.length >= 1, `${player.id}: 枠が無い`);
      if (setting.mode === "school") continue;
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
    for (let seed = 1; seed <= 100; seed += 1) {
      const state = core.start(data.players, setting, seeded(seed * 104729));
      const label = `${settingKey(setting)} seed ${seed}`;
      assertRunIsSound(data.players, setting, state, label);
      if (grouped) {
        // 実データに国籍がある（2026-12-06〜）ので、区分の決まりも実データで確かめる
        assertGroupedRun(data.players, setting, state, label).forEach((count, stage) => (stages[stage] += count));
      }
      for (const question of state.questions) {
        questions += 1;
        const answer = members.find((player) => player.id === question.player.id);
        if (keyCount.get(core.careerKey(answer, setting.mode)) > 1) withTwin += 1;
        if (question.relaxed) relaxed += 1;
        if (question.choices.some((choice) => !inTarget(byId.get(choice.id), setting.target))) outside += 1;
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
  t.diagnostic(`候補を広げた問（正解の人・上限の人も入れた）: ${relaxed} / ${questions}`);
  t.diagnostic(`範囲の外から候補を足した問: ${outside} / ${questions}`);
  if (grouped) {
    t.diagnostic(`四択のいちばん外側の段: 1=${stages[1]} 2=${stages[2]} 3=${stages[3]} 4=${stages[4]}`);
    assert.equal(stages[4], 0, "実データでは別の区分から足すことは無い");
  } else {
    t.diagnostic("実データには国籍の欄が無い（区分はまだ使わない）");
  }
  assert.ok(withTwin > 0, "同じ経歴の人が正解になる問があった（除外が働く場面を通った）");
});
