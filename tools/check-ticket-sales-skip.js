#!/usr/bin/env node

/**
 * parse-ticket-sales.js が、節番号の無い見出しを決めたとおりに扱うかを、作り物の入力で確かめる。
 *
 * 2026-12-09 から、公式の販売スケジュールに天皇杯の見出し（２回戦 / ３回戦 / ラウンド１６）が載った。
 * 節番号が無く、販売表も無い（dd が空）。解析が「節番号が見つかりません」で止まり、
 * ほかの試合も取り込めなくなった。そこで、節番号が無く dd が空の見出しだけを読み飛ばす。
 * 表や文字があれば、販売のある試合を黙って捨てないよう今までどおり失敗させる。
 *
 * 入力: tools/fixtures/ticket-sales.sample.html（見出し6件。5件目・6件目が節番号なし・dd が空）
 *       5件目の dd を差し替えた入力は、ここで tmp/ に作る。
 *
 * 1. 節番号なし＋空の dd → 読み飛ばす。行は増えず、試合の件数は見出しの数より少ない
 * 2. 節番号なし＋表のある dd → 失敗する（節番号が見つかりません）
 * 3. 節番号なし＋文字だけの dd、画像だけの dd → 失敗する（読み飛ばすのは「空」だけ）
 * 4. 読み飛ばしの行は標準エラーにだけ出す。標準出力は、ワークフローが取り込みPRの本文に使う
 *    （tmp/parse-result.txt → tools/build-import-pr-body.js）
 * 5. 見出しがすべて読み飛ばしの対象なら失敗する（空のCSVで掲載済みの行を消さない）
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const parser = path.join(__dirname, 'parse-ticket-sales.js');
const fixtureHtml = path.join(__dirname, 'fixtures', 'ticket-sales.sample.html');
const fixtureCsv = path.join(__dirname, 'fixtures', 'ticket-sales.sample.csv');
const workDir = path.join(repoRoot, 'tmp', 'ticket-sales-skip');
const RETRIEVED_AT = '2030-07-01T10:00:00+09:00';

const SKIP_PREFIX = '読み飛ばしました（節番号なし・販売表なし）: ';
const EXPECTED_SKIPPED = [
  '架空カップ ノックアウトステージ ２回戦 8.21 (水) 19:00 テスト第五クラブ',
  '架空カップ ノックアウトステージ ラウンド１６ 11.13 (水) 19:00 テスト第六クラブ',
];
/** 行を作る見出しの数（第1節〜第4節）。fixture の見出しは6件。 */
const EXPECTED_MATCH_COUNT = 4;
const EXPECTED_ROW_COUNT = 18;

const problems = [];

function runParser(args) {
  const result = spawnSync(process.execPath, [parser, ...args, '--retrieved-at', RETRIEVED_AT], { encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function sameList(actual, expected) {
  return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
}

function reportAndExit() {
  if (problems.length === 0) return;
  problems.forEach((line) => console.error(`NG ${line}`));
  process.exit(1);
}

fs.rmSync(workDir, { recursive: true, force: true });
fs.mkdirSync(workDir, { recursive: true });

const html = fs.readFileSync(fixtureHtml, 'utf8');
const headingCount = (html.match(/<dt class="/g) || []).length;

// --- 1・4. 節番号なし＋空の dd は読み飛ばす --------------------------------

const output = path.join(workDir, 'sample.csv');
const first = runParser([fixtureHtml, output]);
if (first.status !== 0) {
  problems.push(`節番号なし・dd が空の見出しで解析が失敗しました（終了コード ${first.status}）: ${first.stderr.trim()}`);
  reportAndExit();
}

if (fs.readFileSync(output, 'utf8') !== fs.readFileSync(fixtureCsv, 'utf8')) {
  problems.push('読み飛ばした見出しのぶん、CSVが tools/fixtures/ticket-sales.sample.csv と変わりました（行を作らないはず）');
}
const counts = /試合: (\d+)件 \/ 行: (\d+)/.exec(first.stdout);
if (!counts) {
  problems.push(`標準出力に件数がありません: ${first.stdout.trim()}`);
} else {
  const [matchCount, rowCount] = [Number(counts[1]), Number(counts[2])];
  if (matchCount !== EXPECTED_MATCH_COUNT) problems.push(`試合の件数が ${matchCount}（期待 ${EXPECTED_MATCH_COUNT}）`);
  if (!(matchCount < headingCount)) problems.push(`試合の件数 ${matchCount} が見出しの数 ${headingCount} より減っていません`);
  if (rowCount !== EXPECTED_ROW_COUNT) problems.push(`行数が ${rowCount}（期待 ${EXPECTED_ROW_COUNT}）`);
}

const skippedLines = first.stderr.split('\n').filter((line) => line.startsWith(SKIP_PREFIX));
const skippedOnStderr = skippedLines.map((line) => line.slice(SKIP_PREFIX.length));
if (!sameList(skippedOnStderr, EXPECTED_SKIPPED)) {
  problems.push(`標準エラーの読み飛ばしが期待と違います: ${JSON.stringify(skippedOnStderr)}`);
}
if (first.stdout.includes('読み飛ばし')) {
  problems.push('標準出力に読み飛ばしの行が混ざっています（取り込みPRの本文に載ってしまう）');
}

// ワークフローと同じ --keep-unchanged の道でも、標準出力は「変化なし」だけになる。
const kept = path.join(workDir, 'kept.csv');
fs.copyFileSync(fixtureCsv, kept);
const keep = runParser([fixtureHtml, kept, '--keep-unchanged']);
if (keep.status !== 0) problems.push(`--keep-unchanged で失敗しました: ${keep.stderr.trim()}`);
if (!keep.stdout.startsWith('変化なし')) problems.push(`--keep-unchanged の標準出力が「変化なし」で始まりません: ${keep.stdout.trim()}`);
if (keep.stdout.includes('読み飛ばし')) problems.push('--keep-unchanged の標準出力に読み飛ばしの行が混ざっています');
if (!keep.stderr.includes(SKIP_PREFIX)) problems.push('--keep-unchanged で読み飛ばしが標準エラーに出ていません');

reportAndExit();

// 戻り値でも確かめる（読み飛ばした見出しの一覧を返す）。
const { parseSchedule } = require('./parse-ticket-sales.js');
const parsed = parseSchedule(html, { retrievedAt: RETRIEVED_AT });
if (parsed.matchCount !== EXPECTED_MATCH_COUNT) problems.push(`parseSchedule の matchCount が ${parsed.matchCount}（期待 ${EXPECTED_MATCH_COUNT}）`);
if (parsed.rows.length !== EXPECTED_ROW_COUNT) problems.push(`parseSchedule の行数が ${parsed.rows.length}（期待 ${EXPECTED_ROW_COUNT}）`);
if (!Array.isArray(parsed.skipped) || !sameList(parsed.skipped, EXPECTED_SKIPPED)) {
  problems.push(`parseSchedule の skipped が期待と違います: ${JSON.stringify(parsed.skipped)}`);
}
if (parsed.rows.some((row) => row.competition === '架空カップ')) {
  problems.push('読み飛ばした大会の行が作られています');
}

reportAndExit();
console.log(`節番号なし・dd が空: ${EXPECTED_SKIPPED.length}件を読み飛ばし、行は増えていません（試合${EXPECTED_MATCH_COUNT}件・${EXPECTED_ROW_COUNT}行）`);

// --- 2・3. dd に何かあれば失敗させる ---------------------------------------

/** 5件目（２回戦）の空の dd に中身を入れた入力を作る。 */
function withSecondRoundDd(inner) {
  const pattern = /(２回戦[\s\S]*?<dd class="aco_box">)\s*(<\/dd>)/;
  if (!pattern.test(html)) throw new Error('fixture に ２回戦 の空の dd が見つかりません');
  return html.replace(pattern, (_, open, close) => `${open}\n${inner}\n            ${close}`);
}

const FILLED_DD = [
  {
    name: '表のある dd',
    inner: [
      '<div class="inner"><table class="schedule__list__table">',
      '<thead><tr><th>受付・販売種別</th><th>受付・販売日程</th></tr></thead>',
      '<tbody><tr><th class="general">一般販売 </th><td>8月1日(木)　12:00～</td></tr></tbody>',
      '</table></div>',
    ].join('\n'),
  },
  {
    name: '文字だけの dd',
    inner: '<p>試合開催日決定後、チケット販売スケジュールをお知らせいたします。</p>',
  },
  {
    name: '画像だけの dd',
    inner: '<div class="inner"><img src="cup-ticket-schedule.png" alt=""></div>',
  },
];

FILLED_DD.forEach((variant, index) => {
  const variantHtml = path.join(workDir, `filled-${index + 1}.html`);
  const variantCsv = path.join(workDir, `filled-${index + 1}.csv`);
  fs.writeFileSync(variantHtml, withSecondRoundDd(variant.inner));
  const result = runParser([variantHtml, variantCsv]);
  if (result.status === 0) problems.push(`節番号なし・${variant.name} で、解析が成功してしまいました（失敗させるはず）`);
  if (!result.stderr.includes('節番号が見つかりません: 架空カップ ノックアウトステージ ２回戦')) {
    problems.push(`節番号なし・${variant.name} の失敗の理由が違います: ${result.stderr.trim()}`);
  }
  if (result.stderr.includes(SKIP_PREFIX)) problems.push(`節番号なし・${variant.name} を読み飛ばしたと出ています`);
  if (fs.existsSync(variantCsv)) problems.push(`節番号なし・${variant.name} で、CSVを書き出しています`);
});

reportAndExit();
console.log(`節番号なし・dd に中身あり: ${FILLED_DD.length}通り（表・文字・画像）とも、今までどおり失敗します`);

// --- 見出しがすべて読み飛ばしの対象なら失敗させる ---------------------------
// 空のCSVを書き出すと、掲載済みの行が黙って消える。

const onlyCupHtml = html.replace(
  /<dt class="[^"]*"[^>]*>((?:(?!<\/dt>)[\s\S])*)<\/dt>\s*<dd class="aco_box"[^>]*>[\s\S]*?<\/dd>/g,
  (block, dtInner) => (/第\d+節/.test(dtInner) ? '' : block),
);
if ((onlyCupHtml.match(/<dt class="/g) || []).length !== EXPECTED_SKIPPED.length) {
  throw new Error('節番号のある見出しを取り除けませんでした');
}
const onlyCupPath = path.join(workDir, 'only-cup.html');
const onlyCupCsv = path.join(workDir, 'only-cup.csv');
fs.writeFileSync(onlyCupPath, onlyCupHtml);
const onlyCup = runParser([onlyCupPath, onlyCupCsv]);
if (onlyCup.status === 0) problems.push('見出しがすべて読み飛ばしの対象なのに、解析が成功してしまいました');
if (!onlyCup.stderr.includes('行を作る試合が1件もありません')) {
  problems.push(`見出しがすべて読み飛ばしの対象のときの失敗の理由が違います: ${onlyCup.stderr.trim()}`);
}
if (fs.existsSync(onlyCupCsv)) problems.push('見出しがすべて読み飛ばしの対象なのに、CSVを書き出しています');

reportAndExit();
console.log('見出しがすべて読み飛ばしの対象: 空のCSVを書かずに失敗します');
