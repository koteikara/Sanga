// sanga-quiz-events: クイズの回答とシェアボタンの押下を、Workers Analytics Engine に 1 行ずつ数える受け口。
//
// 決まりは docs/quiz-events.md、置き場所とデプロイの手順は docs/workers.md。
// 本番のサイト（ALLOWED_ORIGIN と完全一致）から来た小さな JSON だけを受け、検証を通ったものだけを書く。
// IP・ブラウザの種類・国などは読まないし、書かない。ログにも出さない（console.error は固定のコードだけ）。

import { MAX_BODY_BYTES, parseEvent, readConfig, toDataPoint } from './schema.js';

const ALLOWED_CONTENT_TYPES = ['text/plain', 'application/json'];

function reply(status, origin, config, extra = {}) {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin', ...extra });
  if (origin !== null && origin === config.allowedOrigin) headers.set('Access-Control-Allow-Origin', origin);
  return new Response(null, { status, headers });
}

// 本文を MAX_BODY_BYTES まで読む。超えたら null（413）。UTF-8 として読めなければ例外（400）。
async function readBody(request) {
  const declared = request.headers.get('Content-Length');
  if (declared !== null && Number(declared) > MAX_BODY_BYTES) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

async function handle(request, env) {
  const config = readConfig(env);
  const origin = request.headers.get('Origin');

  if (new URL(request.url).pathname !== '/') return reply(404, origin, config);

  if (request.method === 'OPTIONS') {
    if (origin === null || origin !== config.allowedOrigin) return reply(403, origin, config);
    return reply(204, origin, config, {
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
  }

  if (request.method !== 'POST') return reply(405, origin, config, { Allow: 'POST, OPTIONS' });

  // sendBeacon の応答はページから読めないので、CORS のヘッダーでは守れない。ここで必ず照合する。
  if (origin === null || origin !== config.allowedOrigin) return reply(403, origin, config);

  const contentType = (request.headers.get('Content-Type') || '').trim().toLowerCase();
  if (!ALLOWED_CONTENT_TYPES.some((type) => contentType.startsWith(type))) return reply(415, origin, config);

  let raw;
  try {
    const text = await readBody(request);
    if (text === null) return reply(413, origin, config);
    raw = JSON.parse(text);
  } catch {
    return reply(400, origin, config);
  }

  // 書き込みの量を抑えるための概算の上限。キーは固定で、IP は使わない。バインディングが無ければ飛ばす。
  if (env && env.EVENTS_LIMIT && typeof env.EVENTS_LIMIT.limit === 'function') {
    let outcome;
    try {
      outcome = await env.EVENTS_LIMIT.limit({ key: 'events' });
    } catch {
      console.error('quiz-events: E_RATELIMIT');
      outcome = { success: true };
    }
    if (!outcome || outcome.success !== true) return reply(429, origin, config);
  }

  const event = parseEvent(raw, config);
  if (event === null) return reply(400, origin, config);

  if (!env || !env.EVENTS || typeof env.EVENTS.writeDataPoint !== 'function') {
    console.error('quiz-events: E_NO_DATASET');
    return reply(500, origin, config);
  }
  try {
    // await は要らない（すぐ戻り、書き込みは裏で行われる）。
    env.EVENTS.writeDataPoint(toDataPoint(event));
  } catch {
    console.error('quiz-events: E_WRITE');
    return reply(500, origin, config);
  }
  return reply(204, origin, config);
}

export default {
  fetch(request, env) {
    return handle(request, env);
  },
};
