// src/index.js（受け口）の応答のテスト。Node の Request / Response で、wrangler なしに動く。
// Analytics Engine とレート制限のバインディングは作り物を渡し、何が書かれたかを見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

const ORIGIN = 'https://sangasanga.stars.ne.jp';
const URL_ROOT = 'https://sanga-quiz-events.koteikara.workers.dev/';
const VARS = { ALLOWED_ORIGIN: ORIGIN, ALLOWED_QUIZZES: 'career-quiz', MAX_QUESTION: '100' };
const ANSWERED = '{"v":1,"event":"quiz_answered","quiz":"career-quiz","runId":1,"q":1,"result":"correct"}';

function makeEnv({ limit } = {}) {
  const written = [];
  const env = { ...VARS, EVENTS: { writeDataPoint: (point) => written.push(point) } };
  if (limit) env.EVENTS_LIMIT = { limit: async (options) => limit(options) };
  return { env, written };
}

function post(body, { origin = ORIGIN, type = 'text/plain;charset=UTF-8', url = URL_ROOT, headers = {} } = {}) {
  const all = { ...headers };
  if (origin !== null) all.Origin = origin;
  if (type !== null) all['Content-Type'] = type;
  // 文字列の本文は Request が text/plain を自動で付けるので、Content-Type なしを試すときはバイト列で渡す。
  const payload = type === null && typeof body === 'string' ? new TextEncoder().encode(body) : body;
  return new Request(url, { method: 'POST', headers: all, body: payload });
}

async function send(request, envSet = makeEnv()) {
  const response = await worker.fetch(request, envSet.env);
  return { response, written: envSet.written };
}

test('正しい本文は 204 で、1 行だけ書く。本文なし、ヘッダーは no-store と Vary', async () => {
  const { response, written } = await send(post(ANSWERED));
  assert.equal(response.status, 204);
  assert.equal(await response.text(), '');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(response.headers.get('Vary'), 'Origin');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(written, [
    { indexes: ['career-quiz'], blobs: ['quiz_answered', 'career-quiz', 'correct', '', 'v1'], doubles: [1, 1] },
  ]);
});

test('application/json と quiz_finished（v2）も受け付ける', async () => {
  const body = '{"v":2,"event":"quiz_finished","quiz":"career-quiz","runId":2,"score":73,"correct":8,"total":10,"mode":"school","target":"ob","difficulty":"mixed"}';
  const { response, written } = await send(post(body, { type: 'application/json' }));
  assert.equal(response.status, 204);
  assert.deepEqual(written[0].doubles, [73, 8, 10, 2]);
});

test('ほかのオリジン・Origin なしは 403 で、書かない。許可オリジンのヘッダーも付けない', async () => {
  for (const origin of ['https://example.com', 'http://sangasanga.stars.ne.jp', 'https://www.sangasanga.stars.ne.jp', 'https://koteikara.github.io', `${ORIGIN}/`, null]) {
    const { response, written } = await send(post(ANSWERED, { origin }));
    assert.equal(response.status, 403, String(origin));
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(response.headers.get('Vary'), 'Origin');
    assert.equal(written.length, 0);
  }
});

test('ALLOWED_ORIGIN が無い設定では、すべて 403', async () => {
  const written = [];
  const env = { ALLOWED_QUIZZES: 'career-quiz', EVENTS: { writeDataPoint: (p) => written.push(p) } };
  const response = await worker.fetch(post(ANSWERED), env);
  assert.equal(response.status, 403);
  assert.equal(written.length, 0);
});

test('パス / 以外は 404、POST 以外は 405', async () => {
  assert.equal((await send(post(ANSWERED, { url: `${URL_ROOT}events` }))).response.status, 404);
  assert.equal((await send(new Request(`${URL_ROOT}favicon.ico`))).response.status, 404);
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const request = new Request(URL_ROOT, { method, headers: { Origin: ORIGIN } });
    const { response, written } = await send(request);
    assert.equal(response.status, 405, method);
    assert.equal(response.headers.get('Allow'), 'POST, OPTIONS');
    assert.equal(written.length, 0);
  }
});

test('OPTIONS: 許可オリジンなら 204 と CORS のヘッダー、違えば 403', async () => {
  const ok = await send(new Request(URL_ROOT, { method: 'OPTIONS', headers: { Origin: ORIGIN } }));
  assert.equal(ok.response.status, 204);
  assert.equal(ok.response.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(ok.response.headers.get('Access-Control-Allow-Methods'), 'POST');
  assert.equal(ok.response.headers.get('Access-Control-Allow-Headers'), 'Content-Type');
  assert.equal(ok.response.headers.get('Vary'), 'Origin');
  const ng = await send(new Request(URL_ROOT, { method: 'OPTIONS', headers: { Origin: 'https://example.com' } }));
  assert.equal(ng.response.status, 403);
  assert.equal(ng.response.headers.get('Access-Control-Allow-Origin'), null);
});

test('Content-Type が text/plain・application/json 以外は 415', async () => {
  for (const type of ['application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'text/html', null]) {
    const { response, written } = await send(post(ANSWERED, { type }));
    assert.equal(response.status, 415, String(type));
    assert.equal(written.length, 0);
  }
});

test('1 KB を超える本文は 413、JSON として読めなければ 400', async () => {
  const big = JSON.stringify({ v: 1, event: 'quiz_answered', quiz: 'career-quiz', runId: 1, q: 1, result: 'correct', pad: 'x'.repeat(1100) });
  assert.equal((await send(post(big))).response.status, 413);
  // ちょうど 1024 バイトは 413 ではない（欄が多いので 400）
  const exact = JSON.stringify({ v: 1, pad: 'x'.repeat(1024 - JSON.stringify({ v: 1, pad: '' }).length) });
  assert.equal(new TextEncoder().encode(exact).byteLength, 1024);
  assert.equal((await send(post(exact))).response.status, 400);
  for (const body of ['', 'not json', '{"v":1,', '￿{}']) {
    const { response, written } = await send(post(body));
    assert.equal(response.status, 400, body);
    assert.equal(written.length, 0);
  }
  // UTF-8 として正しくないバイト列
  assert.equal((await send(post(new Uint8Array([0x7b, 0xff, 0x7d])))).response.status, 400);
});

test('検証に通らない本文は 400 で、書かない', async () => {
  const bodies = [
    '{"v":1,"event":"quiz_answered","quiz":"career-quiz","runId":1,"q":1,"result":"correct","uid":"abc"}',
    '{"v":1,"event":"quiz_answered","quiz":"career-quiz","q":1,"result":"correct"}',
    '{"v":1,"event":"quiz_answered","quiz":"other","runId":1,"q":1,"result":"correct"}',
    '{"v":1,"event":"quiz_share_clicked","quiz":"career-quiz","target":"x","runId":1}',
    '{"v":1,"event":"quiz_finished","quiz":"career-quiz","runId":1,"score":73,"correct":8,"total":10,"mode":"school","target":"ob"}',
    '[]',
    'null',
  ];
  for (const body of bodies) {
    const { response, written } = await send(post(body));
    assert.equal(response.status, 400, body);
    assert.equal(written.length, 0);
  }
});

test('レート制限: 固定キー "events" で数え、だめなら 429 で書かない。バインディングが無ければ飛ばす', async () => {
  const keys = [];
  const blocked = makeEnv({ limit: (options) => { keys.push(options); return { success: false }; } });
  const first = await send(post(ANSWERED), blocked);
  assert.equal(first.response.status, 429);
  assert.equal(first.written.length, 0);
  assert.deepEqual(keys, [{ key: 'events' }]);

  const allowed = makeEnv({ limit: () => ({ success: true }) });
  assert.equal((await send(post(ANSWERED), allowed)).response.status, 204);
  assert.equal(allowed.written.length, 1);

  // レート制限が例外を投げても、計測は止めない
  const broken = makeEnv({ limit: () => { throw new Error('x'); } });
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args.join(' '));
  try {
    assert.equal((await send(post(ANSWERED), broken)).response.status, 204);
  } finally {
    console.error = original;
  }
  assert.deepEqual(errors, ['quiz-events: E_RATELIMIT']);
});

test('データセットのバインディングが無ければ 500（固定コードだけをログに出す）', async () => {
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args.join(' '));
  try {
    const response = await worker.fetch(post(ANSWERED), { ...VARS });
    assert.equal(response.status, 500);
  } finally {
    console.error = original;
  }
  assert.deepEqual(errors, ['quiz-events: E_NO_DATASET']);
});
