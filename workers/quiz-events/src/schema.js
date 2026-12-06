// クイズの計測イベントの検証と、Analytics Engine の行への変換（純粋関数）。
//
// 決まりは docs/quiz-events.md。Worker（src/index.js）とテスト（test/schema.test.mjs）から読む。
// 送信ヘルパー public/assets/quiz-events.js も同じ規則で値を確かめる（ブラウザ用に書き直してある。
// 規則を変えるときは両方とテストを同じ PR で直す）。
//
// 人を追える情報（Cookie、端末やセッションの ID、IP、ブラウザの種類、国、URL）は欄に無く、行にも書かない。
// runId は「ページを開いてからの回の番号」（1 始まり。保存しない）で、多くの人が同じ値を送る。

// 本文の上限（バイト）。これを超えたら 413。
export const MAX_BODY_BYTES = 1024;
// runId の上限。wrangler の vars にはしない（docs/quiz-events.md）。
export const MAX_RUN_ID = 10000;
// MAX_QUESTION（vars）が読めないときの値。1 回の問題数の上限は未定で、仮に 100。
export const DEFAULT_MAX_QUESTION = 100;
// クイズの識別子の形。許す識別子そのものは vars の ALLOWED_QUIZZES で持つ。
export const QUIZ_PATTERN = /^[a-z0-9-]{1,32}$/;

// 値の候補。送信ヘルパーの同名の定数と同じであることを tools/check-quiz-events-client.mjs が確かめる
// （そのために export している。Worker の中では schema.js だけが使う）。
export const RESULTS = Object.freeze(['correct', 'incorrect', 'skip']);
export const DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard', 'mixed']);
export const SHARE_TARGETS = Object.freeze(['x', 'line', 'copy', 'native']);
// mode の proOnly（プロのみ）と、target の年代 era1994〜era2025 は 2026-12-06 に足した（Career Path SANGA の設定）。
// target の ob はクイズでは使わなくなったが、候補からは消さない（それまでの行と同じ値を受けられるように）。
export const MODES = Object.freeze(['school', 'pro', 'proOnly']);
export const AUDIENCES = Object.freeze([
  'current', 'ob', 'all',
  'era1994', 'era1995', 'era2000', 'era2005', 'era2010', 'era2015', 'era2020', 'era2025',
]);

// イベントごとに、許す版と欄。ここに無いイベント・版・欄は捨てる。
// 版はイベントごとに持つ（quiz_answered と quiz_share_clicked は 1、quiz_finished は 2）。
const EVENTS = {
  quiz_answered: {
    v: 1,
    required: ['v', 'event', 'quiz', 'runId', 'q', 'result'],
    optional: ['difficulty'],
  },
  quiz_share_clicked: {
    v: 1,
    required: ['v', 'event', 'quiz', 'target'],
    optional: [],
  },
  quiz_finished: {
    v: 2,
    required: ['v', 'event', 'quiz', 'runId', 'score', 'correct', 'total', 'mode', 'target'],
    optional: ['difficulty'],
  },
};

function isInt(value, min, max) {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isOneOf(value, list) {
  return typeof value === 'string' && list.includes(value);
}

// JSON の -0 を 0 にそろえる（行に -0 を書かない）。
function plain(number) {
  return number === 0 ? 0 : number;
}

// Worker の vars を読む。読めない値は、受け付けない向き（オリジン・識別子）か、既定値（問題数）に倒す。
export function readConfig(env) {
  const source = env && typeof env === 'object' ? env : {};
  const allowedOrigin = typeof source.ALLOWED_ORIGIN === 'string' ? source.ALLOWED_ORIGIN.trim() : '';
  const allowedQuizzes = new Set(
    String(source.ALLOWED_QUIZZES ?? '')
      .split(',')
      .map((quiz) => quiz.trim())
      .filter((quiz) => QUIZ_PATTERN.test(quiz)),
  );
  const maxQuestion = Number(source.MAX_QUESTION);
  return {
    allowedOrigin,
    allowedQuizzes,
    maxQuestion: Number.isInteger(maxQuestion) && maxQuestion >= 1 ? maxQuestion : DEFAULT_MAX_QUESTION,
  };
}

// 本文（JSON.parse したもの）を確かめ、通れば欄をそろえた新しいオブジェクトを返す。だめなら null。
export function parseEvent(raw, config) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.event !== 'string' || !Object.hasOwn(EVENTS, raw.event)) return null;
  const spec = EVENTS[raw.event];
  if (raw.v !== spec.v) return null;

  for (const key of Object.keys(raw)) {
    if (!spec.required.includes(key) && !spec.optional.includes(key)) return null;
  }
  for (const key of spec.required) {
    if (!Object.hasOwn(raw, key)) return null;
  }

  if (typeof raw.quiz !== 'string' || !QUIZ_PATTERN.test(raw.quiz)) return null;
  if (!config || !config.allowedQuizzes || !config.allowedQuizzes.has(raw.quiz)) return null;
  const maxQuestion = config.maxQuestion;

  const hasDifficulty = Object.hasOwn(raw, 'difficulty');
  if (hasDifficulty && !isOneOf(raw.difficulty, DIFFICULTIES)) return null;

  if (raw.event === 'quiz_answered') {
    if (!isInt(raw.runId, 1, MAX_RUN_ID)) return null;
    if (!isInt(raw.q, 1, maxQuestion)) return null;
    if (!isOneOf(raw.result, RESULTS)) return null;
    const event = { v: 1, event: raw.event, quiz: raw.quiz, runId: raw.runId, q: raw.q, result: raw.result };
    if (hasDifficulty) event.difficulty = raw.difficulty;
    return event;
  }

  if (raw.event === 'quiz_share_clicked') {
    if (!isOneOf(raw.target, SHARE_TARGETS)) return null;
    return { v: 1, event: raw.event, quiz: raw.quiz, target: raw.target };
  }

  // quiz_finished（v2）。1 問の得点は 1〜10 点なので、score は correct 以上 10×correct 以下。
  if (!isInt(raw.runId, 1, MAX_RUN_ID)) return null;
  if (!isInt(raw.total, 1, maxQuestion)) return null;
  if (!isInt(raw.correct, 0, raw.total)) return null;
  if (!isInt(raw.score, 0, 100)) return null;
  if (raw.score > 10 * raw.total) return null;
  if (raw.score < raw.correct || raw.score > 10 * raw.correct) return null;
  if (!isOneOf(raw.mode, MODES)) return null;
  if (!isOneOf(raw.target, AUDIENCES)) return null;
  const event = {
    v: 2,
    event: raw.event,
    quiz: raw.quiz,
    runId: raw.runId,
    score: plain(raw.score),
    correct: plain(raw.correct),
    total: raw.total,
    mode: raw.mode,
    target: raw.target,
  };
  if (hasDifficulty) event.difficulty = raw.difficulty;
  return event;
}

// parseEvent() を通ったイベントを、Analytics Engine の 1 行にする（列の意味は docs/quiz-events.md）。
// index は 1 つだけ（複数渡すと記録されない）。時刻は Analytics Engine が付ける。
export function toDataPoint(event) {
  if (event.event === 'quiz_answered') {
    return {
      indexes: [event.quiz],
      blobs: ['quiz_answered', event.quiz, event.result, event.difficulty ?? '', 'v1'],
      doubles: [event.q, event.runId],
    };
  }
  if (event.event === 'quiz_share_clicked') {
    return {
      indexes: [event.quiz],
      blobs: ['quiz_share_clicked', event.quiz, event.target, '', 'v1'],
      doubles: [0],
    };
  }
  return {
    indexes: [event.quiz],
    blobs: ['quiz_finished', event.quiz, event.mode, event.difficulty ?? '', 'v2', event.target],
    doubles: [event.score, event.correct, event.total, event.runId],
  };
}
