#!/usr/bin/env node

/**
 * 過ぎた締切が再抽出されても、公開JSONとフィードで生き返らないことを確かめる。
 *
 * 2026-11-23 の取り込み（PR #409）で起きたことの再現。入力は
 * `tools/fixtures/past-news-times/`（README に出どころ）。ネットワークは使わない。
 *
 * 1. 前回のフィードで `news-22070-sec19-entry-1200` が CANCELLED・SEQUENCE 1
 * 2. 前回のJSONにはそのUIDが無い（#407 後の main）
 * 3. news-times に締切 2026-11-12 12:00 の行が戻ってくる（同期は 2026-11-23）
 *
 * 結果として、JSONに出ず、フィードでは CANCELLED のまま版が1以上であること。
 * まだ来ていない予定は、これまでどおり CONFIRMED で出ること。
 * 加えて、作り物の場合として「墓標になった未来の予定が戻ったとき、版が下がらない」ことも見る。
 *
 * 2026-11-30 に足したもの（記事22105が一覧の6ページ目に落ちて取り消された件）:
 * - news-times に行が無くても、手直しの add 行から同じUIDで出る。フィードは墓標から CONFIRMED・版+1
 * - 次の同期でも版と中身が動かない。記事が窓に戻って 17:15 の行が来ても add が勝つ
 * - 試合後は出さず、フィードは墓標（版は下がらない）。add 行の間違いは生成を止める
 *
 * 2026-11-24 に足したもの:
 * - 種類「場内の催し」（記事22058、11/28 11:00）が警告なしで公開JSONに出る
 * - 同期時点を実行時刻で決めない。販売CSVの retrieved_at_jst が読めなくても news-times の時刻で決まり、
 *   実行時の時計をずらしても同じ結果になる。どれも読めなければ止まり、JSONを書かない
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const repoRoot = path.resolve(__dirname, '..');
const fixtures = path.join(repoRoot, 'tools', 'fixtures', 'past-news-times');
const generator = path.join(repoRoot, 'tools', 'generate-calendar-events.js');
const feedBuilder = path.join(repoRoot, 'tools', 'build-ics-feed.js');
// 書き換えないスナップショット（AGENTS.md）。チケットの行はこの確認では見ない。
const ticketCsv = path.join(repoRoot, 'docs', 'sheets', 'ticket-sales.2026-08-28.csv');
const matchesPath = path.join(repoRoot, 'public', 'data', 'matches.json');
const emptyManual = path.join(fixtures, 'news-times.manual.empty.csv');

const failures = [];
function expect(condition, message) {
  if (!condition) failures.push(message);
}

function run(script, args, { preload } = {}) {
  const nodeArgs = preload ? ['--require', preload] : [];
  return execFileSync(process.execPath, [...nodeArgs, script, ...args], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** フィードを UID ごとの { status, sequence } にする。 */
function readFeed(feedPath) {
  const text = fs.readFileSync(feedPath, 'utf8').replace(/\r\n[ \t]/g, '');
  const index = new Map();
  let current = null;
  text.split('\r\n').forEach((line) => {
    if (line === 'BEGIN:VEVENT') current = {};
    else if (line === 'END:VEVENT') { if (current && current.uid) index.set(current.uid, current); current = null; }
    else if (current) {
      const at = line.indexOf(':');
      const name = line.slice(0, at);
      const value = line.slice(at + 1);
      if (name === 'UID') current.uid = value.split('@')[0];
      if (name === 'STATUS') current.status = value;
      if (name === 'SEQUENCE') current.sequence = Number(value);
      if (name === 'DTSTART') current.dtstart = value;
    }
  });
  return index;
}

/**
 * 1回分の同期を、作業用のディレクトリで回す。
 * 前回のJSONとフィードを出力先に置いてから生成するのは、実際の取り込みと同じ。
 */
function sync(name, { previousFeed, now, ticket = ticketCsv, newsTimes = path.join(fixtures, 'news-times.csv'), manual = emptyManual, preload }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `past-news-times-${name}-`));
  const jsonPath = path.join(dir, 'calendar-events.json');
  const feedPath = path.join(dir, 'timeline-events.ics');
  fs.copyFileSync(path.join(fixtures, 'previous.calendar-events.json'), jsonPath);
  fs.writeFileSync(feedPath, previousFeed);

  const generateArgs = [ticket, jsonPath, '--matches', matchesPath,
    '--news-times', newsTimes, '--news-times-manual', manual];
  if (now) generateArgs.push('--now', now);
  // 生成の警告（知らない種類など）は標準エラーに出る。拾って返す。
  const generated = spawnSync(process.execPath, [...(preload ? ['--require', preload] : []), generator, ...generateArgs],
    { cwd: repoRoot, encoding: 'utf8' });
  if (generated.status !== 0) throw new Error(`${name}: 生成に失敗しました: ${generated.stderr}`);
  const feedArgs = [feedPath, '--feed', 'events', '--events', jsonPath, '--matches', matchesPath];
  run(feedBuilder, feedArgs);

  // 作り直しても同じになること。版が毎回動くと --check が通らない。
  try {
    run(generator, generateArgs.concat('--check'));
    run(feedBuilder, feedArgs.concat('--check'));
  } catch (error) {
    failures.push(`${name}: 2回目の生成で結果が変わりました（${(error.stderr || error.message).trim()}）`);
  }

  const text = fs.readFileSync(jsonPath, 'utf8');
  const json = JSON.parse(text);
  const events = new Map(json.events.map((event) => [event.id, event]));
  const feed = readFeed(feedPath);
  const feedText = fs.readFileSync(feedPath, 'utf8');
  fs.rmSync(dir, { recursive: true, force: true });
  return { events, feed, feedText, text, stdout: generated.stdout, stderr: generated.stderr };
}

function isLiveInJson(event) {
  return Boolean(event) && event.is_visible !== false && event.status === 'confirmed';
}

const previousFeed = fs.readFileSync(path.join(fixtures, 'previous.timeline-events.ics'), 'utf8');
const before = readFeed(path.join(fixtures, 'previous.timeline-events.ics'));
const UID = 'news-22070-sec19-entry-1200';

// 前提が崩れていたら、確認そのものが意味を失う。
expect(before.get(UID) && before.get(UID).status === 'CANCELLED' && before.get(UID).sequence === 1,
  `前提: 前回フィードの ${UID} は CANCELLED・SEQUENCE 1 のはず`);
const previousJson = JSON.parse(fs.readFileSync(path.join(fixtures, 'previous.calendar-events.json'), 'utf8'));
expect(!previousJson.events.some((event) => event.id === UID), `前提: 前回JSONに ${UID} は無いはず`);

// --- 22070 型の再現。同期時点は news-times の retrieved_at_jst（2026-11-23 05:08 JST）から決まる。
const real = sync('22070', { previousFeed });

expect(!isLiveInJson(real.events.get(UID)), `${UID}: 過ぎた締切が公開JSONに生きた予定として出ています`);
const grave = real.feed.get(UID);
expect(grave && grave.status === 'CANCELLED', `${UID}: フィードで CANCELLED のままのはず（${grave && grave.status}）`);
expect(grave && grave.sequence >= 1, `${UID}: SEQUENCE が下がりました（${grave && grave.sequence}）`);

// ほかの過ぎた締切も同じ規則。前回 CONFIRMED・版0 → 墓標・版1。
['news-22122-sec17-entry-2359', 'news-22125-sec20-entry-1200', 'news-22126-sec20-entry-1200'].forEach((id) => {
  expect(!isLiveInJson(real.events.get(id)), `${id}: 過ぎた締切が公開JSONに生きた予定として出ています`);
  const entry = real.feed.get(id);
  expect(entry && entry.status === 'CANCELLED', `${id}: フィードで CANCELLED になるはず（${entry && entry.status}）`);
  expect(entry && entry.sequence === before.get(id).sequence + 1, `${id}: 墓標の版は前回 +1 のはず（${entry && entry.sequence}）`);
});

// 場内の催し（記事22058、11/28 11:00）。同期時点より先なので、警告なしで生きた予定として出る。
const happening = real.events.get('news-22058-sec17-happening-1100');
expect(isLiveInJson(happening) && happening.type === 'event' && happening.action_type === 'information'
  && happening.starts_at === '2026-11-28T11:00:00+09:00',
  `news-22058-sec17-happening-1100: 場内の催しが公開JSONに event / information で出るはず（${happening && happening.type}）`);
expect(!/知らない種類/.test(real.stderr), `知らない種類の警告が出ています: ${real.stderr.trim()}`);

// 対照: まだ来ていない予定は、これまでどおり出る。前回からある行は版も変えない。
[
  ['news-22107-sec19-entry-1200', 0],
  ['news-22107-sec20-entry-1200', 0],
  ['news-22105-acl-md6-flow-1715', 0],
  ['news-22128-acl-md5-booth-1600', 0],
].forEach(([id, sequence]) => {
  expect(isLiveInJson(real.events.get(id)), `${id}: 未来の予定が公開JSONから消えています`);
  const entry = real.feed.get(id);
  expect(entry && entry.status === 'CONFIRMED', `${id}: 未来の予定は CONFIRMED のはず（${entry && entry.status}）`);
  expect(entry && entry.sequence === sequence, `${id}: 未来の予定の版が変わりました（${entry && entry.sequence}）`);
});

// --now で同期時点を固定できること。締切より前に同期したなら、22070 は生きた予定。
const early = sync('now', { previousFeed, now: '2026-11-10T22:00:00+09:00' });
expect(isLiveInJson(early.events.get(UID)), `${UID}: --now で締切前に固定したのに公開JSONに出ていません`);
const revived = early.feed.get(UID);
expect(revived && revived.status === 'CONFIRMED' && revived.sequence === 2,
  `${UID}: 締切前に戻ったなら CONFIRMED・前回の版 +1（2）のはず（${revived && revived.status} ${revived && revived.sequence}）`);

// --- 作り物の場合: まだ来ていない予定が一度墓標になり、再抽出で戻ってきた。
// 前回フィードの 22105 だけを CANCELLED・SEQUENCE 1 に書き換える（実際には起きていない状態）。
const forged = previousFeed.replace(
  /(UID:news-22105-acl-md6-flow-1715@[^\r]*\r\n(?:(?!END:VEVENT)[^\r]*\r\n)*?)SEQUENCE:0\r\n((?:(?!END:VEVENT)[^\r]*\r\n)*?)STATUS:CONFIRMED/,
  '$1SEQUENCE:1\r\n$2STATUS:CANCELLED',
);
expect(forged !== previousFeed, '前提: 作り物のフィードを作れませんでした');
const back = sync('revive', { previousFeed: forged });
const future = back.feed.get('news-22105-acl-md6-flow-1715');
expect(future && future.status === 'CONFIRMED', `22105: 未来の予定は戻るはず（${future && future.status}）`);
expect(future && future.sequence === 2, `22105: 戻るときは前回の版 +1（2）のはず（${future && future.sequence}）`);

// --- 記事が取り込みの窓の外に出た（2026-11-30、記事22105）。
// 前回フィードでは 22105 が墓標（CANCELLED・SEQUENCE 1・17:15 JST）。news-times に 22105 の行が無い。
// 手直しの add 行（19:15 JST）で、同じUIDのまま 19:15 に戻ること。
const ADD_UID = 'news-22105-acl-md6-flow-1715';
const addManual = path.join(fixtures, 'news-times.manual.add-22105.csv');
const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'past-news-times-outside-'));
const timesWithout = path.join(outside, 'news-times.without-22105.csv');
fs.writeFileSync(timesWithout, fs.readFileSync(path.join(fixtures, 'news-times.csv'), 'utf8')
  .split('\n').filter((line) => !line.startsWith(`${ADD_UID},`)).join('\n'));
expect(!fs.readFileSync(timesWithout, 'utf8').includes(ADD_UID), '前提: news-times の写しから 22105 を外せていない');
expect(forged.includes('DTSTART:20261201T081500Z'), '前提: 前回フィードの 22105 は 17:15 JST（08:15Z）のはず');

// 1・2. 窓の外 + add。2回目の生成で変わらないことは sync() の --check が見る。
const outsideSync = sync('add-outside', { previousFeed: forged, now: '2026-11-30T06:00:00+09:00', newsTimes: timesWithout, manual: addManual });
const restored = outsideSync.events.get(ADD_UID);
expect(isLiveInJson(restored) && restored.starts_at === '2026-12-01T19:15:00+09:00'
  && restored.derived_from === 'news_article_edited' && restored.source_url === 'https://www.sanga-fc.jp/news/detail/22105'
  && restored.source_checked_at === '2026-11-30' && restored.title === 'ブリーラム・ユナイテッド戦 入場開始',
  `${ADD_UID}: 窓の外でも add で 19:15・confirmed・news_article_edited で出るはず（${restored && restored.starts_at} ${restored && restored.derived_from}）`);
const restoredFeed = outsideSync.feed.get(ADD_UID);
expect(restoredFeed && restoredFeed.status === 'CONFIRMED' && restoredFeed.sequence === 2 && restoredFeed.dtstart === '20261201T101500Z',
  `${ADD_UID}: フィードは CONFIRMED・SEQUENCE 2・20261201T101500Z のはず（${restoredFeed && restoredFeed.status} ${restoredFeed && restoredFeed.sequence} ${restoredFeed && restoredFeed.dtstart}）`);
expect(/手で足した記事由来1件/.test(sync('add-log', { previousFeed: forged, now: '2026-11-30T06:00:00+09:00', newsTimes: timesWithout, manual: addManual }).stdout || ''),
  '要約ログに「手で足した記事由来1件」が出るはず');

// 2'. 次の同期（前回 = いま作ったフィード）でも、版も中身も動かない。
const nextSync = sync('add-next', { previousFeed: outsideSync.feedText, now: '2026-11-30T21:00:00+09:00', newsTimes: timesWithout, manual: addManual });
const nextFeed = nextSync.feed.get(ADD_UID);
expect(isLiveInJson(nextSync.events.get(ADD_UID)) && nextFeed && nextFeed.status === 'CONFIRMED' && nextFeed.sequence === 2
  && nextFeed.dtstart === '20261201T101500Z', `${ADD_UID}: 次の同期で版か中身が動きました（${nextFeed && nextFeed.sequence} ${nextFeed && nextFeed.dtstart}）`);

// 3. 記事が窓に戻り、current に 17:15 の行がある。add が勝ち、重複しない。
const backSync = sync('add-inside', { previousFeed: outsideSync.feedText, now: '2026-11-30T06:00:00+09:00', manual: addManual });
const inside = JSON.parse(backSync.text).events.filter((event) => event.id.includes('22105'));
expect(inside.length === 1 && inside[0].starts_at === '2026-12-01T19:15:00+09:00' && inside[0].derived_from === 'news_article_edited',
  `${ADD_UID}: current に 17:15 があっても 19:15 の1件だけのはず（${inside.map((event) => event.starts_at).join(' / ')}）`);
const insideFeed = backSync.feed.get(ADD_UID);
expect(insideFeed && insideFeed.sequence === 2 && insideFeed.dtstart === '20261201T101500Z',
  `${ADD_UID}: 窓に戻っても版と時刻は動かないはず（${insideFeed && insideFeed.sequence} ${insideFeed && insideFeed.dtstart}）`);

// 4. 試合後の同期。出さず、フィードは墓標で、版は前回（2）より上。
const afterSync = sync('add-after', { previousFeed: outsideSync.feedText, now: '2026-12-02T06:00:00+09:00', newsTimes: timesWithout, manual: addManual });
expect(!isLiveInJson(afterSync.events.get(ADD_UID)), `${ADD_UID}: 試合後は公開JSONに出さないはず`);
const afterFeed = afterSync.feed.get(ADD_UID);
expect(afterFeed && afterFeed.status === 'CANCELLED' && afterFeed.sequence >= 3,
  `${ADD_UID}: 試合後はフィードで墓標・版は前回より上のはず（${afterFeed && afterFeed.status} ${afterFeed && afterFeed.sequence}）`);

// 5. add 行の間違いは生成を止め、JSONを書かない。
[
  ['試合IDが無い', 'acl-md6,https://', 'acl-md99,https://', /matches\.json にない試合ID/],
  ['+09:00 が無い', '2026-12-01T19:15:00+09:00', '2026-12-01T19:15:00', /\+09:00 付き/],
  ['出典が記事でない', 'https://www.sanga-fc.jp/news/detail/22105', 'https://example.com/22105', /source_url/],
].forEach(([label, from, to, reason]) => {
  const broken = path.join(outside, `manual-${label}.csv`);
  fs.writeFileSync(broken, fs.readFileSync(addManual, 'utf8').replace(from, to));
  const out = path.join(outside, `calendar-events-${label}.json`);
  const result = spawnSync(process.execPath, [generator, ticketCsv, out, '--matches', matchesPath,
    '--news-times', timesWithout, '--news-times-manual', broken, '--now', '2026-11-30T06:00:00+09:00'], { cwd: repoRoot, encoding: 'utf8' });
  expect(result.status !== 0 && reason.test(result.stderr) && !fs.existsSync(out),
    `add の${label}: 生成が止まり、理由が出て、JSONを書かないはず（status ${result.status}: ${result.stderr.trim()}）`);
});
fs.rmSync(outside, { recursive: true, force: true });

// --- 同期時点を実行時刻で決めない（2026-11-24）。
// 販売CSVの retrieved_at_jst を全行で空にした写しを作る（作り物。元のスナップショットは書き換えない）。
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'past-news-times-clock-'));
const blankTicket = path.join(work, 'ticket-sales.blank-retrieved.csv');
fs.writeFileSync(blankTicket, fs.readFileSync(ticketCsv, 'utf8').replace(/,\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00(\r?\n|$)/g, ',$1'));
expect(!/T\d{2}:\d{2}:\d{2}\+09:00\s*$/m.test(fs.readFileSync(blankTicket, 'utf8')), '前提: 販売CSVの写しから取得日時を消せていない');
const blankTimes = path.join(work, 'news-times.blank-retrieved.csv');
fs.writeFileSync(blankTimes, fs.readFileSync(path.join(fixtures, 'news-times.csv'), 'utf8').replace(/,[^,\r\n]*(\r?\n)/g, (whole, eol, offset, all) => (
  offset < all.indexOf('\n') ? whole : `,${eol}`)));

// 実行時の時計をずらす。Date.now() と引数なしの new Date() だけを動かす。
function clockAt(iso) {
  const file = path.join(work, `clock-${iso.replace(/[^0-9]/g, '')}.js`);
  fs.writeFileSync(file, `const Real = Date; const fixed = new Real(${JSON.stringify(iso)}).getTime();
global.Date = class extends Real { constructor(...args) { if (args.length === 0) super(fixed); else super(...args); } static now() { return fixed; } };\n`);
  return file;
}

const late = sync('clock-late', { previousFeed, ticket: blankTicket, preload: clockAt('2027-01-15T12:00:00Z') });
const early2 = sync('clock-early', { previousFeed, ticket: blankTicket, preload: clockAt('2026-11-01T12:00:00Z') });
// 同期時点は news-times の 2026-11-23 05:08:36 JST。実行時刻（2027-01 / 2026-11-01）ではない。
expect(!isLiveInJson(late.events.get(UID)) && !isLiveInJson(early2.events.get(UID)),
  `${UID}: 販売CSVの取得日時が無くても、news-times の時刻で過ぎたと判定するはず`);
expect(isLiveInJson(late.events.get('news-22128-acl-md5-booth-1600')),
  'news-22128-acl-md5-booth-1600: 実行時刻（2027-01）で過ぎた判定をしてはいけない');
const added = late.events.get('news-22128-acl-md5-booth-1600');
expect(added && added.calendar_last_modified === '2026-11-22T20:08:36Z',
  `版の更新時刻は同期時点（2026-11-22T20:08:36Z）のはず（${added && added.calendar_last_modified}）`);
expect(late.text === early2.text, '実行時の時計をずらすと公開JSONが変わりました');

// どれも読めなければ止まり、JSONを書かない。
const nowhere = path.join(work, 'calendar-events.nowhere.json');
const stopped = spawnSync(process.execPath, [generator, blankTicket, nowhere, '--matches', matchesPath,
  '--news-times', blankTimes, '--news-times-manual', emptyManual], { cwd: repoRoot, encoding: 'utf8' });
expect(stopped.status !== 0, '取得日時がどれも読めないのに生成が成功しました');
expect(/同期時点を決められません/.test(stopped.stderr), `止まった理由が分かりません: ${stopped.stderr.trim()}`);
expect(!fs.existsSync(nowhere), '取得日時がどれも読めないのにJSONを書きました');
fs.rmSync(work, { recursive: true, force: true });

if (failures.length) {
  console.error(`過ぎた締切の確認に失敗しました（${failures.length}件）`);
  failures.forEach((line) => { console.error(`  ${line}`); });
  process.exit(1);
}
console.log('過ぎた締切の確認OK: 22070 型の再抽出で、公開JSONに出ず、フィードは CANCELLED のまま版も下がらない。未来の予定と場内の催しは出る。窓の外に出た記事は add で同じUIDのまま戻る。同期時点は実行時刻に左右されない。');
