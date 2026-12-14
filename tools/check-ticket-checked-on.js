#!/usr/bin/env node

/**
 * 公式の販売スケジュールの確認日（docs/sheets/ticket-sales.checked-on.txt）が、
 * 販売の中身が変わらない日も毎晩進むかを、作り物の入力で確かめる。
 *
 * 2026-12-14 まで、確認日は販売CSVの retrieved_at_jst から作っていた。CSVは中身が同じなら
 * 書き換えない（--keep-unchanged）ので、確認日は中身が変わった日（12/11）で止まっていた。
 * そこで、解析に成功した日の日付を別のファイルに書き、生成側はCSVの日付より新しければそちらを使う。
 *
 * 1. --keep-unchanged で中身が同じ日: CSVは1バイトも変えず、確認日のファイルだけ進む
 * 2. 古い取得日時で取り直しても、確認日のファイルは巻き戻らない
 * 3. 解析に失敗した日は、確認日のファイルを書かない
 * 4. 生成: 確認日のファイルが新しければ meta.updated_at・ticket_checked_at・各予定の source_checked_at が
 *    その日付になる。**版（calendar_sequence・calendar_last_modified）は変わらない**
 *    （購読フィードの DTSTAMP と版は確認日で動かさない。#488 の巻き戻り修正を壊さない）
 * 5. 確認日のファイルがCSVより古ければ、CSVの日付のまま
 * 6. 確認日のファイルを指定したのに無い、形が違う、は止める
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const parser = path.join(__dirname, 'parse-ticket-sales.js');
const generator = path.join(__dirname, 'generate-calendar-events.js');
const fixtureHtml = path.join(__dirname, 'fixtures', 'ticket-sales.sample.html');
const fixtureCsv = path.join(__dirname, 'fixtures', 'ticket-sales.sample.csv');
const realCsv = path.join(repoRoot, 'docs', 'sheets', 'ticket-sales.current.csv');
const workDir = path.join(repoRoot, 'tmp', 'ticket-checked-on');

const problems = [];
const check = (ok, message) => { if (!ok) problems.push(message); };

function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const read = (file) => fs.readFileSync(file, 'utf8');

fs.rmSync(workDir, { recursive: true, force: true });
fs.mkdirSync(workDir, { recursive: true });

// --- 1〜3. パーサ -----------------------------------------------------------

const csv = path.join(workDir, 'ticket-sales.csv');
const checkedOn = path.join(workDir, 'checked-on.txt');
fs.copyFileSync(fixtureCsv, csv);
fs.writeFileSync(checkedOn, '2030-07-01\n');
const before = read(csv);

let result = run(parser, [fixtureHtml, csv, '--keep-unchanged', '--retrieved-at', '2030-07-03T22:00:00+09:00', '--checked-on', checkedOn]);
check(result.status === 0, `1. 中身が同じ日の解析が失敗しました: ${result.stderr.trim()}`);
check(read(csv) === before, '1. 中身が同じ日にCSVを書き換えました');
check(read(checkedOn) === '2030-07-03\n', `1. 確認日のファイルが進んでいません: ${read(checkedOn).trim()}`);

result = run(parser, [fixtureHtml, csv, '--keep-unchanged', '--retrieved-at', '2030-07-02T22:00:00+09:00', '--checked-on', checkedOn]);
check(result.status === 0, `2. 古い取得日時での解析が失敗しました: ${result.stderr.trim()}`);
check(read(checkedOn) === '2030-07-03\n', `2. 確認日のファイルが巻き戻りました: ${read(checkedOn).trim()}`);

const brokenHtml = path.join(workDir, 'broken.html');
fs.writeFileSync(brokenHtml, '<html><body><p>画像だけの案内</p></body></html>');
result = run(parser, [brokenHtml, csv, '--keep-unchanged', '--retrieved-at', '2030-07-04T22:00:00+09:00', '--checked-on', checkedOn]);
check(result.status !== 0, '3. 表の無いページの解析が成功してしまいました');
check(read(checkedOn) === '2030-07-03\n', `3. 解析に失敗した日に確認日を書きました: ${read(checkedOn).trim()}`);

// --- 4〜6. 生成 -------------------------------------------------------------

// 取得日時（retrieved_at_jst）は最後の列で、全行同じ。1行目のデータの末尾から日付だけ取る。
const csvDate = ((read(realCsv).split('\n')[1] || '').trim().match(/,(\d{4}-\d{2}-\d{2})T[^,]*$/) || [])[1] || '';
check(/^\d{4}-\d{2}-\d{2}$/.test(csvDate), `販売CSVの取得日時を読めません: ${realCsv}`);

function generate(name, extra) {
  const out = path.join(workDir, `${name}.json`);
  const res = run(generator, [realCsv, out, ...extra]);
  return { ...res, data: res.status === 0 ? JSON.parse(read(out)) : null };
}

const versions = (data) => data.events.map((event) => `${event.id}|${event.calendar_sequence}|${event.calendar_last_modified}`).join('\n');

const plain = generate('plain', []);
check(plain.status === 0, `4. 確認日のファイルなしの生成が失敗しました: ${plain.stderr.trim()}`);

const newer = path.join(workDir, 'newer.txt');
fs.writeFileSync(newer, '2099-01-01\n');
const advanced = generate('advanced', ['--checked-on', newer]);
check(advanced.status === 0, `4. 確認日のファイルありの生成が失敗しました: ${advanced.stderr.trim()}`);

if (plain.data && advanced.data) {
  check(plain.data.meta.updated_at === csvDate, `4. ファイルなしの確認日がCSVの日付ではありません: ${plain.data.meta.updated_at}`);
  check(advanced.data.meta.updated_at === '2099-01-01', `4. meta.updated_at が進んでいません: ${advanced.data.meta.updated_at}`);
  check(advanced.data.meta.ticket_checked_at === '2099-01-01', `4. meta.ticket_checked_at が進んでいません: ${advanced.data.meta.ticket_checked_at}`);
  const officialTickets = advanced.data.events.filter((event) => event.type === 'ticket' && event.source === 'official');
  check(officialTickets.length > 0, '4. 公式の販売の予定がありません');
  check(officialTickets.some((event) => event.source_checked_at === '2099-01-01'), '4. 公式の販売の予定の source_checked_at が進んでいません');
  check(versions(plain.data) === versions(advanced.data), '4. 確認日だけの違いで版（calendar_sequence・calendar_last_modified）が変わりました');
}

const older = path.join(workDir, 'older.txt');
fs.writeFileSync(older, '2000-01-01\n');
const stale = generate('stale', ['--checked-on', older]);
check(stale.status === 0 && stale.data.meta.updated_at === csvDate, `5. 古い確認日のファイルでCSVの日付より古くなりました: ${stale.data && stale.data.meta.updated_at}`);

const missing = generate('missing', ['--checked-on', path.join(workDir, 'none.txt')]);
check(missing.status !== 0, '6. 確認日のファイルが無いのに生成が通りました');
const badFile = path.join(workDir, 'bad.txt');
fs.writeFileSync(badFile, '12/14\n');
const bad = generate('bad', ['--checked-on', badFile]);
check(bad.status !== 0, '6. 形の違う確認日のファイルで生成が通りました');

if (problems.length) {
  problems.forEach((line) => console.error(`NG ${line}`));
  process.exit(1);
}
console.log('OK: 確認日は中身が同じ日も進み、巻き戻らず、失敗した日は書かず、版を動かしません');
