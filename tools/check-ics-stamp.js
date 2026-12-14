#!/usr/bin/env node

/**
 * 購読フィードの DTSTAMP と、新しい墓標の LAST-MODIFIED が巻き戻らないかを確かめる。
 * ネットワークは使わない。
 *
 * 2026-11-30 の取り込み（#422）で、いちばん新しかった予定が消えたとき、フィードの DTSTAMP が
 * 全件 11/25 から 11/9 へ戻り、その回に墓標になった予定の LAST-MODIFIED も元より古くなった
 * （docs/archive/audits/pr422.md の 3）。DTSTAMP を「JSONに残る予定の更新時刻のいちばん新しいもの」
 * だけで決めていたため。
 *
 * 作り物の試合と予定で、実際に tools/build-ics-feed.js を2回動かして確かめる。
 * 1回目は予定A（9/1 更新）と予定B（9/10 更新）、2回目はBを消してAだけにする。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const builder = path.join(__dirname, 'build-ics-feed.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ics-stamp-'));
const matchesPath = path.join(dir, 'matches.json');
const eventsPath = path.join(dir, 'calendar-events.json');
const feedPath = path.join(dir, 'timeline.ics');

const failures = [];
function expect(condition, message) {
  if (!condition) failures.push(message);
}

fs.writeFileSync(matchesPath, JSON.stringify([
  { id: 'sec90', match_date: '2030-12-20', round: '第90節', opponent: 'テスト', home_away: 'H' },
]));

function eventOf(slug, lastModified) {
  return {
    id: `ticket-sec90-${slug}`,
    type: 'ticket_sale',
    title: `作り物の販売 ${slug}`,
    starts_at: '2030-12-01T12:00:00+09:00',
    date_precision: 'datetime',
    match_ids: ['sec90'],
    calendar_sequence: 0,
    calendar_last_modified: lastModified,
  };
}

function build(events, extra = []) {
  fs.writeFileSync(eventsPath, JSON.stringify({ meta: { updated_at: '2030-09-01' }, events }));
  return spawnSync(process.execPath, [builder, feedPath, '--events', eventsPath, '--matches', matchesPath, ...extra], { encoding: 'utf8' });
}

/** UIDごとに DTSTAMP・LAST-MODIFIED・STATUS・SEQUENCE を読む。 */
function readFeed() {
  const unfolded = fs.readFileSync(feedPath, 'utf8').replace(/\r\n[ \t]/g, '');
  const events = new Map();
  let current = null;
  unfolded.split('\r\n').forEach((line) => {
    if (line === 'BEGIN:VEVENT') current = {};
    else if (line === 'END:VEVENT') { if (current && current.uid) events.set(current.uid.split('@')[0], current); current = null; }
    else if (current) {
      const at = line.indexOf(':');
      const name = line.slice(0, at);
      const value = line.slice(at + 1);
      if (name === 'UID') current.uid = value;
      else if (name === 'DTSTAMP') current.dtstamp = value;
      else if (name === 'LAST-MODIFIED') current.lastModified = value;
      else if (name === 'STATUS') current.status = value;
      else if (name === 'SEQUENCE') current.sequence = Number(value);
    }
  });
  return events;
}

try {
  const first = build([eventOf('a', '2030-09-01T00:00:00Z'), eventOf('b', '2030-09-10T00:00:00Z')]);
  expect(first.status === 0, `1回目の生成に失敗しました: ${first.stderr}`);
  const before = readFeed();
  const stampBefore = before.get('ticket-sec90-a') && before.get('ticket-sec90-a').dtstamp;
  expect(stampBefore === '20300910T000000Z', `1回目の DTSTAMP はBの更新時刻 20300910T000000Z のはず（${stampBefore}）`);

  // B が消える。Aの更新時刻は9/1のまま。
  const second = build([eventOf('a', '2030-09-01T00:00:00Z')]);
  expect(second.status === 0, `2回目の生成に失敗しました: ${second.stderr}`);
  const after = readFeed();
  const a = after.get('ticket-sec90-a');
  const b = after.get('ticket-sec90-b');
  expect(a && a.dtstamp >= stampBefore, `Bが消えても DTSTAMP は前回（${stampBefore}）より戻らないはず（${a && a.dtstamp}）`);
  expect(b && b.status === 'CANCELLED' && b.sequence === 1, `Bは墓標（CANCELLED、SEQUENCE:1）になるはず（${b && b.status} / ${b && b.sequence}）`);
  expect(b && b.lastModified >= '20300910T000000Z',
    `墓標になったBの LAST-MODIFIED は、元の更新時刻 20300910T000000Z より戻らないはず（${b && b.lastModified}）`);
  expect(b && a && b.dtstamp === a.dtstamp, 'DTSTAMP は全件同じはず');

  // 書いた結果を読み戻して作り直しても変わらない（--check が通る）。
  const check = build([eventOf('a', '2030-09-01T00:00:00Z')], ['--check']);
  expect(check.status === 0, `作り直しで差分が出ないはず（--check）: ${check.stderr}`);

  // 新しい予定が来れば、DTSTAMP はその時刻へ進む。
  const third = build([eventOf('a', '2030-09-01T00:00:00Z'), eventOf('c', '2030-09-20T00:00:00Z')]);
  expect(third.status === 0, `3回目の生成に失敗しました: ${third.stderr}`);
  const later = readFeed().get('ticket-sec90-c');
  expect(later && later.dtstamp === '20300920T000000Z', `新しい予定が来たら DTSTAMP は 20300920T000000Z へ進むはず（${later && later.dtstamp}）`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`DTSTAMP の巻き戻りの確認に失敗しました（${failures.length}件）`);
  failures.forEach((line) => { console.error(`  ${line}`); });
  process.exit(1);
}
console.log('DTSTAMP の確認OK: いちばん新しい予定が消えても DTSTAMP と新しい墓標の LAST-MODIFIED は前回より戻らない。新しい予定が来れば進む。作り直しても変わらない。');
