#!/usr/bin/env node

// 入口ページのツール一覧 public/data/tools.json の検証スクリプト。
// docs/site-index.md の「検証」で決めた内容を実装する。
//
// 主目的はリンク切れを落とすこと。ページを削除・改名したときに、
// 入口が壊れたまま気づかない事態を防ぐ。
//
// section は3つ。
//   live / archive: このサイトのページ。href と thumb は public/ 内（外部URLは不可、thumb 必須）
//   community:      別のサポーターが運営する外部サイト（2026-12-03から）。href は https の絶対URLで、
//                   クエリ・フラグメント・認証情報・自サイトは不可。operator（運営者のX）が必須。
//                   thumb（こちらで撮った画面。public/ 内）と thumbAlt（何の画面か）も必須（2026-12-03から）

const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const publicDir = path.join(repoRoot, 'public');
const toolsPath = path.join(publicDir, 'data', 'tools.json');

const ALLOWED_SECTIONS = new Set(['live', 'archive', 'community']);
// 自サイトのホスト。community に自サイトを載せると「外部サイト」の表示と食い違う
const OWN_HOSTS = new Set(['sangasanga.stars.ne.jp', 'koteikara.github.io']);
// X のハンドル（英数字とアンダースコア、15文字まで）。データには先頭の @ を持たない
const X_HANDLE_PATTERN = /^[A-Za-z0-9_]{1,15}$/;
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ACCENT_PATTERN = /^#[0-9a-f]{6}$/i;
const REQUIRED_TEXT_KEYS = ['name', 'description'];

const errors = [];

function fail(message) {
  errors.push(message);
}

function readTools() {
  if (!fs.existsSync(toolsPath)) {
    fail('public/data/tools.json が見つかりません');
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(toolsPath, 'utf8'));
  } catch (error) {
    fail(`public/data/tools.json を解釈できません: ${error.message}`);
    return null;
  }
  if (!Array.isArray(parsed.tools)) {
    fail('tools が配列ではありません');
    return null;
  }
  return parsed;
}

// public/ の外や外部サイトを指していないかを見る。
// live / archive の href と、すべての thumb に使う。外部サイトは community だけが扱う。
function resolveInsidePublic(relativePath, label) {
  // 参照にはキャッシュ対策のクエリが付く（tools/asset-versions.mjs が付ける）。
  // 実在確認はクエリを外したパスで行う。
  relativePath = relativePath.split('?')[0];

  if (/^[a-z][a-z0-9+.-]*:/i.test(relativePath) || relativePath.startsWith('//')) {
    fail(`${label} は外部URLです: ${relativePath}`);
    return null;
  }
  if (relativePath.startsWith('/')) {
    fail(`${label} は public/ からの相対パスで書いてください: ${relativePath}`);
    return null;
  }
  const resolved = path.resolve(publicDir, relativePath);
  if (resolved !== publicDir && !resolved.startsWith(publicDir + path.sep)) {
    fail(`${label} が public/ の外を指しています: ${relativePath}`);
    return null;
  }
  return resolved;
}

function validateTool(tool, index) {
  const where = `tools[${index}]`;

  if (typeof tool.id !== 'string' || !ID_PATTERN.test(tool.id)) {
    fail(`${where}.id は英小文字・数字・ハイフンで書いてください: ${JSON.stringify(tool.id)}`);
  }

  for (const key of REQUIRED_TEXT_KEYS) {
    if (typeof tool[key] !== 'string' || tool[key].trim() === '') {
      fail(`${where}.${key} が空です`);
    }
  }

  if (!ALLOWED_SECTIONS.has(tool.section)) {
    fail(`${where}.section は ${[...ALLOWED_SECTIONS].join(' / ')} のいずれかです: ${JSON.stringify(tool.section)}`);
  }

  if (typeof tool.accent !== 'string' || !ACCENT_PATTERN.test(tool.accent)) {
    fail(`${where}.accent は #rrggbb で書いてください: ${JSON.stringify(tool.accent)}`);
  }

  if (tool.section === 'community') {
    // クラブ公式の Primary は年間スケジュールと観戦ガイド用。外部サイトを公式色で見せない
    if (typeof tool.accent === 'string' && tool.accent.toLowerCase() === '#72246c') {
      fail(`${where}.accent にクラブ公式の Primary（#72246c）は使えません`);
    }
    validateExternalHref(tool.href, `${where}.href`);
    validateOperator(tool.operator, `${where}.operator`);
    // サムネイルは現役と同じく必須。こちらで撮った画面を public/ 内に置く（外部URLの画像は不可）
    validateLocalFile(tool.thumb, `${where}.thumb`);
    // 別の人のサイトの画面なので、alt を空にしない（build-seo.mjs と index-page.js がこれを alt に出す）
    if (typeof tool.thumbAlt !== 'string' || tool.thumbAlt.trim() === '') {
      fail(`${where}.thumbAlt が空です（「〇〇の画面」のように何の画面かを書いてください）`);
    }
    return;
  }

  for (const key of ['operator', 'thumbAlt']) {
    if (tool[key] !== undefined) fail(`${where}.${key} は community のツールにだけ書けます`);
  }
  for (const key of ['href', 'thumb']) {
    validateLocalFile(tool[key], `${where}.${key}`);
  }
}

function validateLocalFile(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`${label} が空です`);
    return;
  }
  const resolved = resolveInsidePublic(value, label);
  if (resolved === null) return;
  if (!fs.existsSync(resolved)) {
    fail(`${label} の参照先がありません: public/${value}`);
  }
}

// community の href。外部サイトへの案内なので https の絶対URLだけを許す。
// トラッキング用のクエリやアフィリエイトを紛れ込ませないよう、クエリとフラグメントも許さない。
function validateExternalHref(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`${label} が空です`);
    return;
  }
  if (!value.startsWith('https://')) {
    fail(`${label} は https:// で始まる絶対URLにしてください: ${value}`);
    return;
  }
  if (value.includes('?') || value.includes('#')) {
    fail(`${label} にクエリやフラグメントを付けないでください: ${value}`);
    return;
  }
  let url;
  try {
    url = new URL(value);
  } catch (error) {
    fail(`${label} をURLとして解釈できません: ${value}`);
    return;
  }
  if (url.username || url.password || value.slice('https://'.length).split('/')[0].includes('@')) {
    fail(`${label} に認証情報を含めないでください: ${value}`);
    return;
  }
  if (OWN_HOSTS.has(url.hostname)) {
    fail(`${label} は自サイトです。自サイトのページは live / archive に相対パスで書いてください: ${value}`);
  }
}

// 運営者のX。表示名は変わりうるので持たず、ハンドルだけで揃える。
function validateOperator(operator, label) {
  if (operator === null || typeof operator !== 'object' || Array.isArray(operator)) {
    fail(`${label} がありません（handle と profileUrl が必要です）`);
    return;
  }
  const { handle, profileUrl } = operator;
  if (typeof handle !== 'string' || !X_HANDLE_PATTERN.test(handle)) {
    fail(`${label}.handle は先頭の @ を付けないXのハンドルにしてください: ${JSON.stringify(handle)}`);
    return;
  }
  const expected = `https://x.com/${handle}`;
  if (profileUrl !== expected) {
    fail(`${label}.profileUrl は ${expected} にしてください: ${JSON.stringify(profileUrl)}`);
  }
}

const data = readTools();

if (data) {
  const seenIds = new Map();

  data.tools.forEach((tool, index) => {
    validateTool(tool, index);
    if (typeof tool.id === 'string') {
      if (seenIds.has(tool.id)) {
        fail(`id が重複しています: ${tool.id}（tools[${seenIds.get(tool.id)}] と tools[${index}]）`);
      } else {
        seenIds.set(tool.id, index);
      }
    }
  });

  if (data.tools.filter((tool) => tool.section === 'live').length === 0) {
    fail('現役のツールが1件もありません。入口ページに導線が出なくなります');
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(`エラー: ${error}`);
  process.exit(1);
}

const countOf = (section) => data.tools.filter((tool) => tool.section === section).length;
console.log(
  `ツール一覧の検証に成功しました。現役${countOf('live')}件、サポーター仲間のツール${countOf('community')}件、過去のページ${countOf('archive')}件です。`
);
