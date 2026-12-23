#!/usr/bin/env node

// Career Path SANGA（サンガ選手の経歴クイズ）の公開データ public/data/career-quiz.json の検証スクリプト。
// 決まりは docs/career-quiz.md の「データ」「出題できる条件」「検査」に書いてある。
//
// ここで見るのは公開 JSON と、クイズの公開ファイルだけ。もとの CSV はリポジトリに無いので、
// CSV との一致は生成のときに確かめる（docs/career-quiz.md の「データの作り方」）。

const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const publicDir = path.join(repoRoot, 'public');

const QUIZ_ID = 'career-quiz';
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const TOP_KEYS = ['version', 'generated', 'quiz', 'players'];
// nationality は形の上では任意。入れるなら全員に入れる（validateData で見る）。2026-12-06 からの公開データは全員にある（件数は EXPECTED.nationality）。
// kyotoYears（京都での在籍の最初と最後の年度。2026-12-06〜）は全員に必須。
const PLAYER_KEYS = ['id', 'name', 'group', 'position', 'stages', 'wikiOnly', 'proSource', 'proWikiOnly', 'eligible', 'nationality', 'kyotoYears'];
const NATIONALITY_PATTERN = /^[a-z]{2}$/;
const REQUIRED_PLAYER_KEYS = ['id', 'name', 'group', 'position', 'stages', 'eligible', 'kyotoYears'];
const KYOTO_YEARS_KEYS = ['from', 'to'];
// 在籍年度の下限。京都パープルサンガになった 1994 年。前身の京都紫光クラブの時代は京都に含めない（2026-12-06 の決定）。
const KYOTO_YEARS_MIN = 1994;
const SCHOOL_STAGE_KEYS = ['elementary', 'juniorHigh', 'high', 'university'];
const STAGE_KEYS = [...SCHOOL_STAGE_KEYS, 'pro'];
// schoolAndPro は学生時代＋プロで出せるか（2026-12-06 に足した。プロで出せる人は全員含む）
const ELIGIBLE_KEYS = ['school', 'pro', 'schoolAndPro', 'schoolStages'];
const GROUPS = ['now', 'ob'];
const POSITIONS = ['GK', 'DF', 'MF', 'FW'];
// 京都での登録が年で違う選手は「DF/MF」のように併記する（2026-12-06 の決定）。GK → DF → MF → FW の順で、重ねない。
function isPosition(value) {
  if (typeof value !== 'string') return false;
  const parts = value.split('/');
  return parts.every((part, index) => POSITIONS.includes(part) && (index === 0 || POSITIONS.indexOf(parts[index - 1]) < POSITIONS.indexOf(part)));
}
const PRO_SOURCES = ['official', 'official_and_wiki', 'wiki', 'wikidata'];

// 公開 JSON に入れない文字列。出典の URL や、出典サイトの名前を持ち込まないための網。
// proSource の値 "wikidata" は列挙値で、"wikidata.org" とは一致しない。
const FORBIDDEN_TEXT = ['http', '://', 'www.', 'wikipedia', 'wikidata.org'];

// 出題できるかどうかの規則で使う語（docs/career-quiz.md の「出題できる条件」）。
const SANGA_MARKS = ['京都サンガ', '京都パープルサンガ', 'パープルサンガ', 'サンガF.C', 'サンガFC', 'サンガユース', 'サンガU-'];
const HOME_CLUB = '京都';
const LOAN_SUFFIX = '（期限付き）';

// 学校名の表記（docs/career-quiz.md の「学校名の表記」）。値は CSV で直してから JSON を作り直す。
// ここでは戻りだけを落とす。中学・小学の市立・区立・町立・村立は公式の校名なので見ない。
const SCHOOL_LONG_FORM = '高等学校';
const HIGH_FORBIDDEN_PREFIXES = ['県立', '府立', '都立', '道立', '私立'];
// 高校段で「市立」を残すのは、通称としてよく使うこの3校だけ（完全一致）。
const HIGH_ALLOWED_CITY_SCHOOLS = ['市立船橋高校', '市立浦和高校', '市立西宮高校'];
// 中学段・小学段で、略称の「中」「小」のまま残してよい校名（完全一致）。公式の短い校名が見つかったときだけ足し、
// 足すときは理由を PR に書く。空なら、略称は1つも許さない。
const JUNIOR_ALLOWED_SHORT_SCHOOLS = [];

// クイズの公開ファイルから参照してはいけないもの。スカッド用の選手データと画像を、
// クイズに混ぜないための検査。
const FORBIDDEN_REFERENCES = ['players.json', 'assets/players/', 'assets/logos/', 'assets/thumbs/', 'assets/squad/'];
// クイズは利用者の端末に何も保存しない。
const FORBIDDEN_STORAGE_WORDS = ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie'];

// 件数（データの基準日 2026-12-06。OB 18 人と国籍、加入内定の花城瑛汰とデューフエマニエル凛太朗、2026-12-23 に完全移籍で加入した真瀬拓海を足し、どれにも出ない 21 人を調べ直して 12 人のプロ経歴を足し、
// 残る 8 人の経歴とデイビッジ・シルバの高校年代を足して、学生時代＋プロの条件をゆるめた）。データを差し替えたら、数を確かめてから
// ここを書き換え、docs/career-quiz.md の人数の表も同じ数にする。総数だけは package.json の
// --expected-count で渡す。難易度は学校段の数で決まる（schoolTier / proTier）。
// 国籍は四択の区分（groupOf: jp / foreign）と同じ分け方で数える。
const EXPECTED = {
  groups: { now: 45, ob: 271 },
  distinctNames: 316,
  // 京都での登録が年で違う選手は併記（2026-12-06 の決定）。
  positions: { GK: 32, DF: 91, MF: 101, FW: 66, 'DF/MF': 12, 'MF/FW': 10, 'DF/FW': 3, 'DF/MF/FW': 1 },
  eligible: {
    school: {
      now: { easy: 29, normal: 6 },
      ob: { easy: 95, normal: 83 },
    },
    pro: {
      now: { easy: 21, normal: 6, hard: 8 },
      ob: { easy: 94, normal: 137, hard: 29 },
    },
    // 学生時代＋プロ（2026-12-06 にゆるめた）。プロで出せる 295 人に、プロ経歴が京都だけで学校段のある 21 人を足した数（全員）
    schoolAndPro: { now: 45, ob: 271, withoutPro: 21 },
  },
  // プロで出せるか・学生時代のみで出せるかの組み合わせ（neither の 2 人、福西範宏とデイビッジ・シルバは、学生時代＋プロでだけ出せる）
  overlap: { both: 194, schoolOnly: 19, proOnly: 101, neither: 2 },
  // 掲載選手の一覧に載る人（どれかのヒントで出せる）と、どれにも出ない人
  listed: { listed: 316, none: 0 },
  // 京都の枠を公式にしたので（2026-12-07）、全部の枠が Wikipedia のみ（wiki / wikidata）の選手はいない
  proSource: { official: 67, official_and_wiki: 249, wiki: 0, wikidata: 0 },
  proWikiOnly: { official_and_wiki: 249, wiki: 0, wikidata: 0 },
  nationality: {
    now: { jp: 34, foreign: 11 },
    ob: { jp: 234, foreign: 37 },
  },
  // 京都での在籍の最初の年度のいちばん古い年と、最後の年度のいちばん新しい年（2026-12-06〜）
  kyotoYears: { earliest: 1994, latest: 2026 },
};

function usage() {
  console.error('使い方: node tools/validate-career-quiz.js <career-quiz.json> [--expected-count 件数]');
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const options = { filePath: '', expectedCount: null };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--expected-count') {
      const value = args[index + 1];
      if (!value || !/^\d+$/.test(value)) {
        throw new Error('--expected-count には正の整数を指定してください。');
      }
      options.expectedCount = Number(value);
      index += 1;
      continue;
    }

    if (arg.startsWith('--')) {
      throw new Error(`未対応のオプションです: ${arg}`);
    }

    if (options.filePath) {
      throw new Error(`入力ファイルは1つだけ指定してください: ${arg}`);
    }
    options.filePath = arg;
  }

  if (!options.filePath) {
    throw new Error('検証対象のJSONファイルを指定してください。');
  }

  return options;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isRealDate(value) {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function unknownKeys(object, allowed) {
  return Object.keys(object).filter((key) => !allowed.includes(key));
}

// ── 出題できるかどうか（生成スクリプトとは別に書いた計算）──────────────

// 「チーム名（学校名）」の末尾の全角括弧を外す。括弧が無ければ学校名は空。
function splitTrailingParens(element) {
  if (!element.endsWith('）')) return { team: element, school: '' };
  let depth = 0;
  for (let index = element.length - 1; index >= 0; index -= 1) {
    const char = element[index];
    if (char === '）') depth += 1;
    if (char === '（') {
      depth -= 1;
      if (depth === 0) {
        return { team: element.slice(0, index), school: element.slice(index + 1, -1) };
      }
    }
  }
  return { team: element, school: '' };
}

function isSangaTeamName(team) {
  for (const mark of SANGA_MARKS) {
    if (team.indexOf(mark) !== -1) return true;
  }
  return false;
}

// その段だけで出身が見分けられるか。サンガの下部組織の名前だけで、学校名も無い段は見分けられない。
function stageIsIdentifiable(value) {
  for (const raw of value.split('→')) {
    const { team, school } = splitTrailingParens(raw.trim());
    if (!isSangaTeamName(team)) return true;
    if (school.trim() !== '') return true;
  }
  return false;
}

function splitProClubs(value) {
  return typeof value === 'string' ? value.split('→').map((club) => club.trim()) : [];
}

function isHomeClub(club) {
  const name = club.endsWith(LOAN_SUFFIX) ? club.slice(0, -LOAN_SUFFIX.length) : club;
  return name.trim() === HOME_CLUB;
}

function recomputeEligible(stages) {
  let schoolStages = 0;
  let identifiable = 0;
  for (const key of SCHOOL_STAGE_KEYS) {
    if (typeof stages[key] !== 'string') continue;
    schoolStages += 1;
    if (stageIsIdentifiable(stages[key])) identifiable += 1;
  }

  let otherClubs = 0;
  const proClubs = splitProClubs(stages.pro).filter((club) => club !== '');
  for (const club of proClubs) {
    if (!isHomeClub(club)) otherClubs += 1;
  }

  return {
    school: schoolStages >= 2 && identifiable >= 1,
    pro: otherClubs >= 1,
    // 学生時代＋プロ（2026-12-06 Kou「枠が2つ以上」にゆるめた）: プロ経歴があり、学校段とクラブを合わせて 2 枠以上で、
    // 見分けられる枠（サンガの下部組織だけではない学校段か、京都のほかのクラブ）が 1 つ以上
    schoolAndPro: proClubs.length >= 1 && schoolStages + proClubs.length >= 2 && (identifiable >= 1 || otherClubs >= 1),
    schoolStages,
  };
}

function schoolTier(schoolStages) {
  return schoolStages >= 3 ? 'easy' : 'normal';
}

function proTier(schoolStages) {
  if (schoolStages >= 3) return 'easy';
  return schoolStages >= 1 ? 'normal' : 'hard';
}

// ── 選手 1 人の検査 ───────────────────────────────────────

// 学校段の表記の戻りを探す。stages.pro は見ない。
// 高校段は「→」で分け、末尾の全角括弧があればその中（学校名）、無ければ要素全体を見る。
function schoolNameProblems(stages, where, errors) {
  for (const key of SCHOOL_STAGE_KEYS) {
    const value = stages[key];
    if (typeof value !== 'string') continue;
    if (value.includes(SCHOOL_LONG_FORM)) {
      errors.push(`${where}: stages.${key} に「${SCHOOL_LONG_FORM}」が残っています（「高校」にそろえます）: ${JSON.stringify(value)}`);
    }
  }
  if (typeof stages.high !== 'string') return;
  for (const raw of stages.high.split('→')) {
    const element = raw.trim();
    const { school } = splitTrailingParens(element);
    const name = school !== '' ? school : element;
    const prefix = HIGH_FORBIDDEN_PREFIXES.find((word) => name.includes(word));
    if (prefix) {
      errors.push(`${where}: stages.high の「${name}」に「${prefix}」が残っています（県立・府立・都立・道立・私立は外します）。`);
    }
    if (name.includes('市立') && !HIGH_ALLOWED_CITY_SCHOOLS.includes(name)) {
      errors.push(`${where}: stages.high の「${name}」に「市立」があります（残すのは ${HIGH_ALLOWED_CITY_SCHOOLS.join('・')} だけです）。`);
    }
    // 略称の戻り。クラブ名は「高」で終わらないので、要素ごとに区別せずに見る。
    if (name.endsWith('高')) {
      errors.push(`${where}: stages.high の「${name}」が略称の「高」で終わっています（「高校」にそろえます）。`);
    }
  }
}

// 中学・小学の校名が、略称の「中」「小」で終わっているか（「中学校」「中等教育学校」「小学校」は略称ではない）。
function isJuniorSchoolAbbreviation(name) {
  if (name.endsWith('中')) return !name.endsWith('中学校') && !name.endsWith('中等教育学校');
  if (name.endsWith('小')) return !name.endsWith('小学校');
  return false;
}

// 中学・小学の学校名らしいか。クラブ名（セゾンＦＣ、京都サンガF.C. U-15 など）は当てはまらない。
function looksLikeJuniorSchool(text) {
  return /(中学校|小学校|中等教育学校|義務教育学校)$/.test(text)
    || /市立|区立|町立|村立|附属|付属/.test(text)
    || isJuniorSchoolAbbreviation(text);
}

// 要素から学校名を取り出す。取り出せなければ null（クラブだけの要素）。
// 「チーム名（学校名）」なら括弧の中、「学校名（夜間部）」のように括弧の中が学校名でなければ外側を見る。
function juniorSchoolName(part) {
  const paren = /^([^（）]*)（([^（）]*)）$/.exec(part);
  if (paren) {
    const [, outer, inner] = paren;
    if (looksLikeJuniorSchool(inner)) return inner;
    return looksLikeJuniorSchool(outer) ? outer : null;
  }
  if (/[（）]/.test(part)) return null;
  return looksLikeJuniorSchool(part) ? part : null;
}

// 中学段・小学段の略称の残りを探す。高校・大学・プロは見ない（高校は schoolNameProblems）。
// 値を「→」で分け、さらに「／」で分けた部分ごとに学校名を取り出す（「大津市立南郷中学校／セゾンFC」など）。
function juniorSchoolAbbreviationProblems(stages, where, errors) {
  for (const key of ['elementary', 'juniorHigh']) {
    const value = stages[key];
    if (typeof value !== 'string') continue;
    for (const element of value.split('→')) {
      for (const raw of element.split('／')) {
        const name = juniorSchoolName(raw.trim());
        if (name === null || !isJuniorSchoolAbbreviation(name) || JUNIOR_ALLOWED_SHORT_SCHOOLS.includes(name)) continue;
        const long = name.endsWith('中') ? '中学校' : '小学校';
        errors.push(`${where}: stages.${key} の「${name}」が略称の「${name.slice(-1)}」で終わっています（「${long}」にそろえます）: ${JSON.stringify(value)}`);
      }
    }
  }
}

function findForbiddenText(value, trail, errors) {
  if (typeof value === 'string') {
    const lowered = value.toLowerCase();
    const hit = FORBIDDEN_TEXT.find((text) => lowered.includes(text));
    if (hit) errors.push(`${trail}: URL や出典サイトを思わせる文字列（${hit}）が入っています。出典は公開 JSON に入れません。`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => findForbiddenText(item, `${trail}[${index}]`, errors));
    return;
  }
  if (isPlainObject(value)) {
    for (const [key, inner] of Object.entries(value)) findForbiddenText(inner, `${trail}.${key}`, errors);
  }
}

function validateProWikiOnly(player, where, errors) {
  const hasPro = typeof player.stages.pro === 'string';
  const boxCount = hasPro ? splitProClubs(player.stages.pro).length : 0;
  const positions = player.proWikiOnly;
  const source = player.proSource;
  let wellFormed = false;

  if (positions !== undefined) {
    if (!Array.isArray(positions) || positions.length === 0) {
      errors.push(`${where}: proWikiOnly は 1 つ以上の位置を持つ配列にしてください（該当が無いときはキーごと省きます）。`);
    } else {
      wellFormed = true;
      positions.forEach((position, index) => {
        if (!Number.isInteger(position)) {
          errors.push(`${where}: proWikiOnly の ${JSON.stringify(position)} は整数ではありません。`);
          wellFormed = false;
          return;
        }
        if (position < 0 || position >= boxCount) {
          errors.push(`${where}: proWikiOnly の ${position} は範囲外です（プロの枠は ${boxCount} 個で、位置は 0〜${boxCount - 1}）。`);
          wellFormed = false;
        }
        if (index > 0 && Number.isInteger(positions[index - 1])) {
          if (position === positions[index - 1]) {
            errors.push(`${where}: proWikiOnly に同じ位置（${position}）が 2 度あります。`);
            wellFormed = false;
          } else if (position < positions[index - 1]) {
            errors.push(`${where}: proWikiOnly が昇順ではありません（${positions[index - 1]} のあとに ${position}）。`);
            wellFormed = false;
          }
        }
      });
    }
  }

  // 京都の枠（期限付きを含む）は公式で確かめた枠。公式クラブ史の年ごとの登録選手表と全員を突き合わせてある
  // （2026-12-07 の決定）。proWikiOnly に入れない（答え合わせで ＊ を付けない）。
  if (wellFormed && hasPro) {
    const clubs = splitProClubs(player.stages.pro);
    for (const position of positions) {
      if (position < clubs.length && isHomeClub(clubs[position])) {
        errors.push(`${where}: proWikiOnly に京都の枠（${position}）があります。京都の枠は公式で確かめた枠として扱います（2026-12-07 の決定）。`);
      }
    }
  }

  if (!hasPro) {
    if (positions !== undefined) errors.push(`${where}: プロ経歴（stages.pro）が無いのに proWikiOnly があります。`);
    return;
  }
  if (source === undefined || source === 'official') {
    if (positions !== undefined) {
      errors.push(`${where}: proSource が ${source === undefined ? '無い' : 'official な'}のに proWikiOnly があります。`);
    }
    return;
  }
  if (source === 'wiki' || source === 'wikidata') {
    if (positions === undefined) {
      errors.push(`${where}: proSource が ${source} なのに proWikiOnly がありません（全部の枠を指すはずです）。`);
    } else if (wellFormed && positions.length !== boxCount) {
      errors.push(`${where}: proSource が ${source} なのに、proWikiOnly が全部の枠を指していません（${boxCount} 枠中 ${positions.length}）。`);
    }
    return;
  }
  if (source === 'official_and_wiki') {
    if (positions === undefined) {
      errors.push(`${where}: proSource が official_and_wiki なのに proWikiOnly がありません（公式の枠と Wikipedia の枠が両方あるはずです）。`);
    } else if (wellFormed && positions.length === boxCount) {
      errors.push(`${where}: proSource が official_and_wiki なのに、proWikiOnly が全部の枠（${boxCount} 個）を指しています（公式の枠が 1 つも無い）。`);
    }
  }
}

// kyotoYears の形。上限はデータの基準日（generated）の年。2026/2027シーズンのチームでも、期限付きで他クラブに出ている選手は
// 最後の年度が基準日の年より前のことがある（CSV の在籍年度のまま）ので、そこは見ない。
function kyotoYearsProblems(player, baseYear) {
  const value = player.kyotoYears;
  if (!isPlainObject(value)) return ['kyotoYears は { "from": 年, "to": 年 } にしてください。'];
  const found = [];
  for (const key of unknownKeys(value, KYOTO_YEARS_KEYS)) found.push(`kyotoYears に仕様に無いキー「${key}」があります。`);
  const { from, to } = value;
  if (!Number.isInteger(from) || !Number.isInteger(to)) return found.concat(['kyotoYears の from と to は整数（西暦）にしてください。']);
  if (from > to) found.push(`kyotoYears の from（${from}）が to（${to}）より後です。`);
  if (from < KYOTO_YEARS_MIN) found.push(`kyotoYears の from（${from}）が ${KYOTO_YEARS_MIN} より前です。`);
  if (Number.isInteger(baseYear) && to > baseYear) found.push(`kyotoYears の to（${to}）がデータの基準日の年（${baseYear}）より後です。`);
  return found;
}

function validatePlayer(player, index, seenIds, errors, baseYear) {
  if (!isPlainObject(player)) {
    errors.push(`players[${index}]: オブジェクトではありません。`);
    return false;
  }
  const where = `players[${index}] ${typeof player.id === 'string' ? player.id : '(idなし)'} ${typeof player.name === 'string' ? player.name : ''}`.trim();
  const before = errors.length;

  for (const key of unknownKeys(player, PLAYER_KEYS)) {
    errors.push(`${where}: 仕様に無いキー「${key}」があります。`);
  }
  for (const key of REQUIRED_PLAYER_KEYS) {
    if (!(key in player)) errors.push(`${where}: ${key} がありません。`);
  }

  if (typeof player.id !== 'string' || player.id.trim() === '') {
    errors.push(`${where}: id は空でない文字列にしてください。`);
  } else if (seenIds.has(player.id)) {
    errors.push(`${where}: id「${player.id}」が重複しています。`);
  } else {
    seenIds.add(player.id);
  }

  if (typeof player.name !== 'string' || player.name.trim() === '') {
    errors.push(`${where}: name は空でない文字列にしてください。`);
  } else if (player.name !== player.name.trim()) {
    errors.push(`${where}: name の前後に空白があります。`);
  }
  if (!GROUPS.includes(player.group)) {
    errors.push(`${where}: group は ${GROUPS.join(' / ')} のどれかにしてください（${JSON.stringify(player.group)}）。`);
  }
  if (!isPosition(player.position)) {
    errors.push(`${where}: position は ${POSITIONS.join(' / ')} のどれか、または「DF/MF」のような併記（この順で、重ねない）にしてください（${JSON.stringify(player.position)}）。`);
  }
  if (player.nationality !== undefined && (typeof player.nationality !== 'string' || !NATIONALITY_PATTERN.test(player.nationality))) {
    errors.push(`${where}: nationality は ISO 3166-1 の 2 文字（小文字。日本は jp）にしてください（${JSON.stringify(player.nationality)}）。`);
  }
  if ('kyotoYears' in player) {
    for (const message of kyotoYearsProblems(player, baseYear)) errors.push(`${where}: ${message}`);
  }
  if (player.proSource !== undefined && !PRO_SOURCES.includes(player.proSource)) {
    errors.push(`${where}: proSource は ${PRO_SOURCES.join(' / ')} のどれかにしてください（${JSON.stringify(player.proSource)}）。`);
  }

  if (!isPlainObject(player.stages)) {
    errors.push(`${where}: stages はオブジェクトにしてください（経歴が無い選手は {}）。`);
    return false;
  }
  for (const key of unknownKeys(player.stages, STAGE_KEYS)) {
    errors.push(`${where}: stages に仕様に無いキー「${key}」があります。`);
  }
  for (const key of STAGE_KEYS) {
    if (!(key in player.stages)) continue;
    const value = player.stages[key];
    if (typeof value !== 'string' || value.trim() === '') {
      errors.push(`${where}: stages.${key} は空でない文字列にしてください（空の段はキーごと省きます）。`);
    }
  }
  if (errors.length > before) return false;

  // ここから先は、形が正しいことを前提にした検査。
  if (player.proSource !== undefined && !('pro' in player.stages)) {
    errors.push(`${where}: プロ経歴（stages.pro）が無いのに proSource があります。`);
  }
  if ('pro' in player.stages && splitProClubs(player.stages.pro).some((club) => club === '')) {
    errors.push(`${where}: stages.pro を「→」で分けると空の要素があります（proWikiOnly の位置がずれます）。`);
  }

  if (player.wikiOnly !== undefined) {
    if (!Array.isArray(player.wikiOnly) || player.wikiOnly.length === 0) {
      errors.push(`${where}: wikiOnly は 1 つ以上の段を持つ配列にしてください（該当が無いときはキーごと省きます）。`);
    } else {
      player.wikiOnly.forEach((key, position) => {
        if (!SCHOOL_STAGE_KEYS.includes(key)) {
          errors.push(`${where}: wikiOnly の ${JSON.stringify(key)} は学校段のキー（${SCHOOL_STAGE_KEYS.join(' / ')}）ではありません。`);
        } else if (!(key in player.stages)) {
          errors.push(`${where}: wikiOnly の ${key} は、stages に無い段です。`);
        } else if (player.wikiOnly.indexOf(key) !== position) {
          errors.push(`${where}: wikiOnly に ${key} が 2 度あります。`);
        }
      });
    }
  }

  validateProWikiOnly(player, where, errors);

  // ヒントに答えが入っていないこと。中点を抜いた名前でも確かめる。
  const plainName = player.name.split('・').join('');
  for (const key of STAGE_KEYS) {
    const value = player.stages[key];
    if (typeof value !== 'string') continue;
    if (value.includes(player.name)) {
      errors.push(`${where}: stages.${key} に、答えの名前「${player.name}」が入っています。`);
    } else if (plainName !== '' && value.includes(plainName)) {
      errors.push(`${where}: stages.${key} に、答えの名前から中点を抜いた「${plainName}」が入っています。`);
    }
  }

  schoolNameProblems(player.stages, where, errors);
  juniorSchoolAbbreviationProblems(player.stages, where, errors);

  // eligible は、stages から計算し直した値と一致すること。
  const eligible = player.eligible;
  if (!isPlainObject(eligible)) {
    errors.push(`${where}: eligible はオブジェクトにしてください。`);
    return false;
  }
  for (const key of unknownKeys(eligible, ELIGIBLE_KEYS)) {
    errors.push(`${where}: eligible に仕様に無いキー「${key}」があります。`);
  }
  if (
    typeof eligible.school !== 'boolean' ||
    typeof eligible.pro !== 'boolean' ||
    typeof eligible.schoolAndPro !== 'boolean' ||
    !Number.isInteger(eligible.schoolStages)
  ) {
    errors.push(`${where}: eligible は { school: 真偽, pro: 真偽, schoolAndPro: 真偽, schoolStages: 整数 } の形にしてください。`);
    return false;
  }
  const computed = recomputeEligible(player.stages);
  for (const key of ELIGIBLE_KEYS) {
    if (eligible[key] !== computed[key]) {
      errors.push(`${where}: eligible.${key} が ${eligible[key]} ですが、stages から計算し直すと ${computed[key]} です。`);
    }
  }

  return errors.length === before;
}

// ── 件数 ───────────────────────────────────────────────

function countPlayers(players) {
  const counts = {
    total: players.length,
    groups: { now: 0, ob: 0 },
    distinctNames: new Set(players.map((player) => player.name)).size,
    positions: { GK: 0, DF: 0, MF: 0, FW: 0 },
    eligible: {
      school: { now: { easy: 0, normal: 0 }, ob: { easy: 0, normal: 0 } },
      pro: { now: { easy: 0, normal: 0, hard: 0 }, ob: { easy: 0, normal: 0, hard: 0 } },
      schoolAndPro: { now: 0, ob: 0, withoutPro: 0 },
    },
    overlap: { both: 0, schoolOnly: 0, proOnly: 0, neither: 0 },
    listed: { listed: 0, none: 0 },
    proSource: { official: 0, official_and_wiki: 0, wiki: 0, wikidata: 0 },
    proWikiOnly: { official_and_wiki: 0, wiki: 0, wikidata: 0 },
    nationality: { now: { jp: 0, foreign: 0 }, ob: { jp: 0, foreign: 0 } },
    kyotoYears: { earliest: Infinity, latest: -Infinity },
  };

  for (const player of players) {
    const { school, pro, schoolAndPro, schoolStages } = player.eligible;
    counts.groups[player.group] += 1;
    counts.positions[player.position] = (counts.positions[player.position] || 0) + 1;
    if (school) counts.eligible.school[player.group][schoolTier(schoolStages)] += 1;
    if (pro) counts.eligible.pro[player.group][proTier(schoolStages)] += 1;
    if (schoolAndPro) {
      counts.eligible.schoolAndPro[player.group] += 1;
      if (!pro) counts.eligible.schoolAndPro.withoutPro += 1;
    }
    counts.listed[school || pro || schoolAndPro ? 'listed' : 'none'] += 1;
    if (school && pro) counts.overlap.both += 1;
    else if (school) counts.overlap.schoolOnly += 1;
    else if (pro) counts.overlap.proOnly += 1;
    else counts.overlap.neither += 1;
    if (player.proSource !== undefined) counts.proSource[player.proSource] += 1;
    if (player.proWikiOnly !== undefined && player.proSource in counts.proWikiOnly) {
      counts.proWikiOnly[player.proSource] += 1;
    }
    if (player.nationality !== undefined) {
      counts.nationality[player.group][player.nationality === 'jp' ? 'jp' : 'foreign'] += 1;
    }
    counts.kyotoYears.earliest = Math.min(counts.kyotoYears.earliest, player.kyotoYears.from);
    counts.kyotoYears.latest = Math.max(counts.kyotoYears.latest, player.kyotoYears.to);
  }
  return counts;
}

function compareCounts(expected, actual, trail, errors) {
  for (const key of Object.keys(expected)) {
    const label = trail ? `${trail}.${key}` : key;
    if (isPlainObject(expected[key])) {
      compareCounts(expected[key], actual[key], label, errors);
    } else if (expected[key] !== actual[key]) {
      errors.push(`件数: ${label} が ${actual[key]} です（想定は ${expected[key]}）。`);
    }
  }
}

function sum(object) {
  return Object.values(object).reduce((total, value) => total + value, 0);
}

function summarize(counts) {
  const school = counts.eligible.school;
  const pro = counts.eligible.pro;
  const schoolEasy = school.now.easy + school.ob.easy;
  const schoolNormal = school.now.normal + school.ob.normal;
  const proEasy = pro.now.easy + pro.ob.easy;
  const proNormal = pro.now.normal + pro.ob.normal;
  const proHard = pro.now.hard + pro.ob.hard;
  return [
    `選手 ${counts.total}`,
    `今 ${counts.groups.now}`,
    `OB ${counts.groups.ob}`,
    `学校出題可 ${schoolEasy + schoolNormal}（やさしい ${schoolEasy}・ふつう ${schoolNormal}）`,
    `プロ出題可 ${proEasy + proNormal + proHard}（やさしい ${proEasy}・ふつう ${proNormal}・むずかしい ${proHard}）`,
    `学生時代＋プロ出題可 ${counts.eligible.schoolAndPro.now + counts.eligible.schoolAndPro.ob}（プロ出題可のほかに ${counts.eligible.schoolAndPro.withoutPro}）`,
    `どれにも出ない ${counts.listed.none}`,
    `proWikiOnly あり ${sum(counts.proWikiOnly)}（official_and_wiki ${counts.proWikiOnly.official_and_wiki}・wiki ${counts.proWikiOnly.wiki}・wikidata ${counts.proWikiOnly.wikidata}）`,
    `国籍 日本 ${counts.nationality.now.jp + counts.nationality.ob.jp}・外国 ${counts.nationality.now.foreign + counts.nationality.ob.foreign}`,
    `在籍年度 ${counts.kyotoYears.earliest}〜${counts.kyotoYears.latest}`,
  ].join(' / ');
}

// ── データ全体 ───────────────────────────────────────────

function validateData(data, options = {}) {
  const errors = [];

  if (!isPlainObject(data)) {
    return { errors: ['career-quiz.json のいちばん外側がオブジェクトではありません。'], counts: null };
  }
  for (const key of unknownKeys(data, TOP_KEYS)) {
    errors.push(`仕様に無いキー「${key}」がいちばん外側にあります。`);
  }
  if (data.version !== 1) errors.push(`version は 1 にしてください（${JSON.stringify(data.version)}）。`);
  if (data.quiz !== QUIZ_ID) errors.push(`quiz は "${QUIZ_ID}" にしてください（${JSON.stringify(data.quiz)}）。`);
  if (typeof data.generated !== 'string' || !DATE_PATTERN.test(data.generated) || !isRealDate(data.generated)) {
    errors.push(`generated は実在する日付を YYYY-MM-DD で書いてください（${JSON.stringify(data.generated)}）。データの基準日です。`);
  }
  findForbiddenText(data, 'career-quiz.json', errors);

  if (!Array.isArray(data.players)) {
    errors.push('players は配列にしてください。');
    return { errors, counts: null };
  }

  const seenIds = new Set();
  let allValid = true;
  const baseYear = typeof data.generated === 'string' && DATE_PATTERN.test(data.generated) ? Number(data.generated.slice(0, 4)) : null;
  data.players.forEach((player, index) => {
    if (!validatePlayer(player, index, seenIds, errors, baseYear)) allValid = false;
  });

  // 国籍は全員に有るか、全員に無いか。途中まで入ったデータは、四択の区分が偏るので受け付けない。
  const withNationality = data.players.filter((player) => isPlainObject(player) && player.nationality !== undefined).length;
  if (withNationality > 0 && withNationality !== data.players.length) {
    errors.push(`nationality: ${data.players.length} 人のうち ${withNationality} 人にしかありません。入れるなら全員に入れてください（CSV の「国籍」列）。`);
  }

  if (options.expectedCount !== null && options.expectedCount !== undefined && data.players.length !== options.expectedCount) {
    errors.push(`件数: 選手が ${data.players.length} 人です（--expected-count は ${options.expectedCount}）。`);
  }

  // 形が崩れた選手がいるあいだは、内訳を数えない（数えられないため）。
  if (!allValid) return { errors, counts: null };

  const counts = countPlayers(data.players);
  const beforeCounts = errors.length;
  compareCounts(EXPECTED, counts, '', errors);
  // 併記の組み合わせは EXPECTED に無いものが出ても気づけるように、実データの側からも見る。
  for (const position of Object.keys(counts.positions)) {
    if (!(position in EXPECTED.positions)) errors.push(`件数: positions.${position} が ${counts.positions[position]} です（想定に無い組み合わせ）。`);
  }
  if (errors.length > beforeCounts) {
    errors.push('件数: データを直したのなら、数を確かめてから tools/validate-career-quiz.js の EXPECTED と docs/career-quiz.md の表を直してください。');
  }
  return { errors, counts };
}

// ── クイズの公開ファイル ─────────────────────────────────────

function findQuizFiles() {
  const files = [];
  const page = path.join(publicDir, 'career-quiz.html');
  if (fs.existsSync(page)) files.push(page);

  const assetsDir = path.join(publicDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    for (const name of fs.readdirSync(assetsDir).sort()) {
      if (/^career-quiz.*\.js$/.test(name) || name === 'career-quiz.css') {
        files.push(path.join(assetsDir, name));
      }
    }
  }
  return files;
}

function validateQuizFiles() {
  const errors = [];
  for (const filePath of findQuizFiles()) {
    const label = path.relative(repoRoot, filePath);
    const text = fs.readFileSync(filePath, 'utf8');
    for (const reference of FORBIDDEN_REFERENCES) {
      if (text.includes(reference)) {
        errors.push(`${label}: 「${reference}」を参照しています。クイズは、スカッド用の選手データ・画像・ロゴを使いません。`);
      }
    }
    if (!label.endsWith('.css')) {
      for (const word of FORBIDDEN_STORAGE_WORDS) {
        if (text.includes(word)) {
          errors.push(`${label}: 「${word}」があります。クイズは端末に何も保存しません（コメントにも書かないでください）。`);
        }
      }
    }
  }
  return errors;
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv);
  } catch (error) {
    console.error(error.message);
    usage();
    process.exit(2);
  }

  let data;
  try {
    data = JSON.parse(fs.readFileSync(options.filePath, 'utf8'));
  } catch (error) {
    console.error(`${options.filePath} を JSON として読めません: ${error.message}`);
    process.exit(1);
  }

  const result = validateData(data, options);
  const errors = result.errors.concat(validateQuizFiles());

  if (errors.length > 0) {
    console.error(`Career Path SANGA の選手データに問題があります（${errors.length} 件）:`);
    errors.forEach((message) => console.error(`- ${message}`));
    process.exit(1);
  }

  console.log(`Career Path SANGA の選手データを検証しました: ${summarize(result.counts)}`);
}

if (require.main === module) {
  main();
}

module.exports = { EXPECTED, validateData, recomputeEligible, schoolTier, proTier };
