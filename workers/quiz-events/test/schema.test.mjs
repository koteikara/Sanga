// src/schema.js（検証と行への変換）のテスト。node:test で、wrangler なしに動く。
// ルートの npm run check:workers（check:static から呼ぶ）で走る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_RUN_ID, parseEvent, readConfig, toDataPoint } from '../src/schema.js';

const config = readConfig({
  ALLOWED_ORIGIN: 'https://sangasanga.stars.ne.jp',
  ALLOWED_QUIZZES: 'career-quiz',
  MAX_QUESTION: '100',
});

const answered = { v: 1, event: 'quiz_answered', quiz: 'career-quiz', runId: 1, q: 3, result: 'correct', difficulty: 'normal' };
const shared = { v: 1, event: 'quiz_share_clicked', quiz: 'career-quiz', target: 'x' };
const finished = {
  v: 2, event: 'quiz_finished', quiz: 'career-quiz', runId: 1,
  score: 73, correct: 8, total: 10, mode: 'school', target: 'ob', difficulty: 'normal',
};

const without = (object, key) => {
  const copy = { ...object };
  delete copy[key];
  return copy;
};
const rejects = (raw) => assert.equal(parseEvent(raw, config), null, JSON.stringify(raw));

// 行に人を見分ける値が入っていないこと。列は index 1 つ・blob・double だけで、
// blob はイベントの欄の決まった値（と版・空文字）だけ。IP・UA・国・URL などが入る余地が無いことを確かめる。
const BLOB_VOCABULARY = new Set([
  'quiz_answered', 'quiz_share_clicked', 'quiz_finished', 'career-quiz', 'v1', 'v2', '',
  'correct', 'incorrect', 'skip', 'easy', 'normal', 'hard', 'mixed',
  'x', 'line', 'copy', 'native', 'school', 'pro', 'proOnly', 'current', 'ob', 'all',
  'era1994', 'era1995', 'era2000', 'era2005', 'era2010', 'era2015', 'era2020', 'era2025',
]);
function assertNoPersonalColumns(point) {
  assert.deepEqual(Object.keys(point).sort(), ['blobs', 'doubles', 'indexes']);
  assert.deepEqual(point.indexes, ['career-quiz']);
  assert.ok(point.blobs.length <= 6);
  for (const value of point.blobs) assert.ok(BLOB_VOCABULARY.has(value), `想定外の blob: ${value}`);
  assert.ok(point.doubles.length <= 4);
  for (const value of point.doubles) assert.ok(Number.isInteger(value) && value >= 0);
}

test('設定: vars を読む。読めない値は受け付けない向き・既定値に倒す', () => {
  assert.equal(config.allowedOrigin, 'https://sangasanga.stars.ne.jp');
  assert.deepEqual([...config.allowedQuizzes], ['career-quiz']);
  assert.equal(config.maxQuestion, 100);
  const broken = readConfig({ ALLOWED_QUIZZES: ' career-quiz , BAD NAME,,other-quiz ', MAX_QUESTION: 'abc' });
  assert.equal(broken.allowedOrigin, '');
  assert.deepEqual([...broken.allowedQuizzes], ['career-quiz', 'other-quiz']);
  assert.equal(broken.maxQuestion, 100);
  assert.equal(readConfig(undefined).allowedQuizzes.size, 0);
});

test('quiz_answered: runId あり、difficulty あり・なし・mixed は通り、表どおりの行になる', () => {
  for (const difficulty of ['easy', 'normal', 'hard', 'mixed', undefined]) {
    const raw = difficulty === undefined ? without(answered, 'difficulty') : { ...answered, difficulty };
    const event = parseEvent(raw, config);
    assert.deepEqual(event, raw);
    const point = toDataPoint(event);
    assert.deepEqual(point, {
      indexes: ['career-quiz'],
      blobs: ['quiz_answered', 'career-quiz', 'correct', difficulty ?? '', 'v1'],
      doubles: [3, 1],
    });
    assert.equal(point.blobs.length, 5);
    assert.equal(point.doubles.length, 2);
    assertNoPersonalColumns(point);
  }
  for (const result of ['correct', 'incorrect', 'skip']) {
    assert.equal(toDataPoint(parseEvent({ ...answered, result }, config)).blobs[2], result);
  }
  // 境界
  assert.notEqual(parseEvent({ ...answered, q: 1 }, config), null);
  assert.notEqual(parseEvent({ ...answered, q: 100 }, config), null);
  assert.notEqual(parseEvent({ ...answered, runId: MAX_RUN_ID }, config), null);
  assert.deepEqual(toDataPoint(parseEvent({ ...answered, runId: 42, q: 7 }, config)).doubles, [7, 42]);
});

test('quiz_answered: 規則外は捨てる', () => {
  rejects({ ...answered, event: 'quiz_answer' });
  rejects({ ...answered, event: 'QUIZ_ANSWERED' });
  rejects({ ...answered, v: 2 });
  rejects({ ...answered, v: '1' });
  rejects(without(answered, 'v'));
  rejects({ ...answered, quiz: 'other-quiz' });
  rejects({ ...answered, quiz: 'Career-Quiz' });
  rejects({ ...answered, quiz: 'a'.repeat(33) });
  for (const q of [0, 101, 3.5, '3', -1, null, NaN, Infinity]) rejects({ ...answered, q });
  rejects(without(answered, 'q'));
  rejects(without(answered, 'runId'));
  for (const runId of [0, '1', 1.5, MAX_RUN_ID + 1, -1, null, true]) rejects({ ...answered, runId });
  for (const result of ['right', '', 'CORRECT', null, 1]) rejects({ ...answered, result });
  rejects(without(answered, 'result'));
  for (const difficulty of ['very-hard', '', 'Mixed', null, 0]) rejects({ ...answered, difficulty });
});

test('quiz_share_clicked: 通り、doubles は 1 個のまま', () => {
  for (const target of ['x', 'line', 'copy', 'native']) {
    const raw = { ...shared, target };
    const event = parseEvent(raw, config);
    assert.deepEqual(event, raw);
    const point = toDataPoint(event);
    assert.deepEqual(point, {
      indexes: ['career-quiz'],
      blobs: ['quiz_share_clicked', 'career-quiz', target, '', 'v1'],
      doubles: [0],
    });
    assertNoPersonalColumns(point);
  }
  for (const target of ['facebook', '', 'X', null]) rejects({ ...shared, target });
  rejects(without(shared, 'target'));
  rejects({ ...shared, v: 2 });
  // このイベントで使わない欄
  rejects({ ...shared, q: 1 });
  rejects({ ...shared, runId: 1 });
  rejects({ ...shared, result: 'correct' });
  rejects({ ...shared, difficulty: 'easy' });
});

test('知らない欄や形の違う本文は捨てる', () => {
  for (const key of ['uid', 'ts', 'ua', 'ip', 'country', 'url', 'sessionId', '__proto__']) {
    rejects(JSON.parse(JSON.stringify({ ...answered, [key]: 'abc' })));
    rejects(JSON.parse(JSON.stringify({ ...shared, [key]: 'abc' })));
    rejects(JSON.parse(JSON.stringify({ ...finished, [key]: 'abc' })));
  }
  rejects(JSON.parse(`{"v":1,"event":"quiz_answered","quiz":"career-quiz","runId":1,"q":3,"result":"correct","__proto__":{"x":1}}`));
  for (const raw of [null, [], [answered], 'quiz_answered', 1, true, {}]) rejects(raw);
  rejects({ ...answered, event: ['quiz_answered'] });
  rejects({ ...answered, event: 'toString' });
  rejects({ ...answered, event: 'constructor' });
});

test('許す識別子が空の設定では、何も通さない', () => {
  const empty = readConfig({ ALLOWED_QUIZZES: '' });
  assert.equal(parseEvent(answered, empty), null);
  assert.equal(parseEvent(shared, empty), null);
  assert.equal(parseEvent(finished, empty), null);
  assert.equal(parseEvent(answered, undefined), null);
});

test('MAX_QUESTION は vars から読む', () => {
  const small = readConfig({ ALLOWED_QUIZZES: 'career-quiz', MAX_QUESTION: '10' });
  assert.notEqual(parseEvent({ ...answered, q: 10 }, small), null);
  assert.equal(parseEvent({ ...answered, q: 11 }, small), null);
  assert.equal(parseEvent({ ...finished, total: 11, correct: 8, score: 73 }, small), null);
});

test('quiz_finished（v2）: mixed と runId を含む正常系と、表どおりの行（double4 が runId）', () => {
  for (const difficulty of ['easy', 'normal', 'hard', 'mixed', undefined]) {
    const raw = difficulty === undefined ? without(finished, 'difficulty') : { ...finished, difficulty };
    const event = parseEvent(raw, config);
    assert.deepEqual(event, raw);
    const point = toDataPoint(event);
    assert.deepEqual(point, {
      indexes: ['career-quiz'],
      blobs: ['quiz_finished', 'career-quiz', 'school', difficulty ?? '', 'v2', 'ob'],
      doubles: [73, 8, 10, 1],
    });
    assertNoPersonalColumns(point);
  }
  const point = toDataPoint(parseEvent({ ...finished, runId: 37, difficulty: 'mixed', mode: 'pro', target: 'all' }, config));
  assert.equal(point.doubles[3], 37);
  assert.equal(point.blobs[3], 'mixed');
  assert.equal(point.blobs[2], 'pro');
  assert.equal(point.blobs[5], 'all');
  // 今のチーム（difficulty を送らない）
  assert.notEqual(parseEvent({ ...without(finished, 'difficulty'), target: 'current' }, config), null);
  // 2026-12-06 からの設定: ヒントのプロのみ（proOnly）と、対象の年代。difficulty は送らない。
  for (const target of ['era1994', 'era1995', 'era2000', 'era2005', 'era2010', 'era2015', 'era2020', 'era2025']) {
    for (const mode of ['school', 'pro', 'proOnly']) {
      const raw = { ...without(finished, 'difficulty'), mode, target };
      const event = parseEvent(raw, config);
      assert.deepEqual(event, raw);
      const row = toDataPoint(event);
      assert.deepEqual(row.blobs, ['quiz_finished', 'career-quiz', mode, '', 'v2', target]);
      assertNoPersonalColumns(row);
    }
  }
  // それまでの OB（ob）も受ける（候補から消していない）
  assert.notEqual(parseEvent({ ...finished, target: 'ob' }, config), null);
});

test('quiz_finished（v2）: 境界', () => {
  // score = 0（全問不正解）、score = 10 × total（全問 10 点）、score = correct（正解はすべて 1 点）
  assert.notEqual(parseEvent({ ...finished, score: 0, correct: 0 }, config), null);
  assert.notEqual(parseEvent({ ...finished, score: 100, correct: 10, total: 10 }, config), null);
  assert.notEqual(parseEvent({ ...finished, score: 8, correct: 8 }, config), null);
  assert.notEqual(parseEvent({ ...finished, score: 30, correct: 3, total: 3 }, config), null);
  assert.notEqual(parseEvent({ ...finished, score: 0, correct: 0, total: 1 }, config), null);
  // correct > total、score > 10 × total、score が correct より小さい・10 × correct より大きい
  rejects({ ...finished, correct: 11, total: 10, score: 73 });
  rejects({ ...finished, score: 31, correct: 3, total: 3 });
  rejects({ ...finished, score: 7, correct: 8 });
  rejects({ ...finished, score: 81, correct: 8 });
  rejects({ ...finished, score: 1, correct: 0 });
  rejects({ ...finished, score: 101, correct: 10, total: 100 });
  rejects({ ...finished, total: 0, correct: 0, score: 0 });
  rejects({ ...finished, total: 101 });
  for (const score of ['73', 73.5, -1, null]) rejects({ ...finished, score });
  for (const correct of ['8', 8.5, -1]) rejects({ ...finished, correct });
  for (const total of ['10', 10.5]) rejects({ ...finished, total });
  // runId 無し / 0 / "1" / 1.5 / 上限超え
  rejects(without(finished, 'runId'));
  for (const runId of [0, '1', 1.5, MAX_RUN_ID + 1]) rejects({ ...finished, runId });
  for (const mode of ['both', '', null, 'proonly', 'pro-only']) rejects({ ...finished, mode });
  for (const target of ['x', 'current-team', '', null, 'era2030', 'era1990', 'era', 'ERA2025']) rejects({ ...finished, target });
  rejects({ ...finished, difficulty: 'very-hard' });
  for (const key of ['score', 'correct', 'total', 'mode', 'target']) rejects(without(finished, key));
  rejects({ ...finished, q: 3 });
});

test('版とイベントの食い違いは捨てる', () => {
  rejects({ ...finished, v: 1 });
  rejects({ ...finished, v: '2' });
  rejects({ ...answered, v: 2 });
  rejects({ ...shared, v: 2 });
});
