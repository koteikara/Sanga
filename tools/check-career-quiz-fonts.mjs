// Career Path SANGA（サンガ選手の経歴クイズ）の書体の検査。
//
// 使い方: node tools/check-career-quiz-fonts.mjs（npm run check:career-quiz から呼ぶ。check:static に含まれる）
//
// 2026-12-06 に、書体を SUPPORTER TIMELINE にそろえた。本文・見出し・数字はシステムのゴシック、
// 題「Career Path SANGA」だけ DM Serif Display（Timeline と同じ自己ホストのファイル。ラテン部分だけで、かなが無い）。
// それまでの Shippori Mincho・JetBrains Mono は消した。ここで確かめること:
//   (a) career-quiz.css に、Shippori・JetBrains・--font-heading・--font-num・外部の書体の URL が無い
//   (b) career-quiz.css の @font-face はちょうど 1 つで、DM Serif Display、src は dm-serif-display-latin.woff2、
//       そのファイルが public/assets/ にある。DM Serif（--font-title）を使うのは題（.page-title-name）だけで、題の字は ASCII
//   (c) CareerQuizCore.NAME（画像のタイトル）が ASCII（U+0020–007E）だけ
//   (d) 結果の画像（career-quiz-share-image.js）が明朝・JetBrains で描かない。DM Serif で描くのはタイトル（options.name）の 1 か所だけ
// 消したフォントのフォルダ（public/assets/fonts/）が戻っていないことも見る。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...parts) => fs.readFileSync(path.join(repoRoot, ...parts), "utf8");
const stripCssComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "");
const stripJsComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
const isAscii = (text) => typeof text === "string" && text.length > 0 && /^[ -~]+$/.test(text);

const errors = [];
const fail = (message) => errors.push(message);

const TITLE_FAMILY = "DM Serif Display";
const TITLE_FILE = "dm-serif-display-latin.woff2";
const RETIRED = [/shippori/i, /jetbrains/i, /--font-heading\b/, /--font-num\b/, /mincho/i, /明朝/];

// ── (a) と (b): career-quiz.css ───────────────────────────

const cssRaw = read("public/assets/career-quiz.css");
const css = stripCssComments(cssRaw);
for (const pattern of RETIRED) {
  if (pattern.test(css)) fail(`career-quiz.css: 消した書体の名残（${pattern}）がある`);
}
if (/@import\b/.test(css)) fail("career-quiz.css: @import がある（書体も CSS も外から読まない）");
for (const match of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
  if (/^(https?:)?\/\//i.test(match[1])) fail(`career-quiz.css: 外部の URL を読んでいる（${match[1]}）`);
}

const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((match) => match[1]);
if (faces.length !== 1) {
  fail(`career-quiz.css: @font-face が ${faces.length} 個ある（DM Serif Display の 1 つだけにする）`);
}
for (const face of faces) {
  const family = (face.match(/font-family:\s*["']?([^;"']+)["']?\s*;/) || [])[1];
  const sources = [...face.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((match) => match[1]);
  if (family !== TITLE_FAMILY) fail(`career-quiz.css: @font-face の書体が「${family}」（${TITLE_FAMILY} だけにする）`);
  if (sources.length !== 1 || sources[0] !== TITLE_FILE) {
    fail(`career-quiz.css: @font-face の src が ${sources.join(", ") || "無し"}（${TITLE_FILE} だけにする）`);
  }
}
if (!fs.existsSync(path.join(repoRoot, "public", "assets", TITLE_FILE))) {
  fail(`public/assets/${TITLE_FILE} が無い（Timeline と同じファイルを読む）`);
}
if (fs.existsSync(path.join(repoRoot, "public", "assets", "fonts"))) {
  fail("public/assets/fonts/ がある（2026-12-06 に消した。クイズはそこの書体を使わない）");
}

// 題の書体を使うのは .page-title-name だけ（DM Serif にはかなが無いので、日本語の要素に付けない）
const titleSelectors = [];
for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  if (!/font-family:\s*var\(--font-title\)/.test(match[2])) continue;
  for (const selector of match[1].split(",")) titleSelectors.push(selector.trim());
}
if (JSON.stringify(titleSelectors) !== JSON.stringify([".page-title-name"])) {
  fail(`career-quiz.css: 題の書体（--font-title）を使うセレクタが「${titleSelectors.join(", ")}」（.page-title-name だけにする）`);
}
if (/DM Serif/i.test(css.replace(/@font-face\s*\{[^}]*\}/g, "").replace(/--font-title:[^;]*;/, ""))) {
  fail("career-quiz.css: DM Serif Display を --font-title を通さずに指定している");
}

const html = read("public/career-quiz.html");
const titleTexts = [...html.matchAll(/<span class="page-title-name">([^<]*)<\/span>/g)].map((match) => match[1]);
if (titleTexts.length !== 1) fail(`career-quiz.html: .page-title-name が ${titleTexts.length} 個ある（1 つにする）`);
for (const text of titleTexts) {
  if (!isAscii(text)) fail(`career-quiz.html: 題「${text}」に ASCII 以外の字がある（DM Serif Display はラテン部分だけ）`);
}
if (/class="[^"]*\bpage-title-name\b[^"]*"/.test(html.replace(/<span class="page-title-name">/g, ""))) {
  fail("career-quiz.html: .page-title-name がほかの形の要素にも付いている");
}

// ── (c): 画像のタイトル ────────────────────────────────

const context = {};
context.globalThis = context;
vm.createContext(context);
vm.runInContext(read("public/assets/career-quiz-core.js"), context);
const Core = context.CareerQuizCore;
if (!isAscii(Core.NAME)) fail(`CareerQuizCore.NAME「${Core.NAME}」に ASCII（U+0020–007E）以外の字がある`);
for (const text of titleTexts) {
  if (text !== Core.NAME) fail(`career-quiz.html の題「${text}」と CareerQuizCore.NAME「${Core.NAME}」が違う`);
}

// ── (d): 結果の画像 ────────────────────────────────────

const image = stripJsComments(read("public/assets/career-quiz-share-image.js"));
for (const pattern of RETIRED) {
  if (pattern.test(image)) fail(`career-quiz-share-image.js: 消した書体の名残（${pattern}）がある`);
}
if (/monospace/.test(image)) fail("career-quiz-share-image.js: 等幅の書体を指定している（数字も本文のゴシック）");
const familyMentions = image.split(TITLE_FAMILY).length - 1;
if (familyMentions !== 1) {
  fail(`career-quiz-share-image.js: 「${TITLE_FAMILY}」が ${familyMentions} 回出てくる（書体の定数の 1 回だけにする）`);
}
// 題の書体（titleFont(...)）で描くのはタイトルだけ。ctx.font に入れたあと、次に描く文字が options.name であること
const titleDraws = [...image.matchAll(/ctx\.font\s*=\s*titleFont\([^)]*\);\s*(?:ctx\.\w+\s*=\s*[^;]+;\s*)*ctx\.fillText\(([^,]+),/g)].map(
  (match) => match[1].trim()
);
const titleSets = [...image.matchAll(/ctx\.font\s*=\s*titleFont\(/g)].length;
const titleRuns = [...image.matchAll(/font:\s*titleFont\(/g)].length;
if (titleSets !== 1 || titleRuns !== 0 || JSON.stringify(titleDraws) !== JSON.stringify(["options.name"])) {
  fail(
    `career-quiz-share-image.js: 題の書体で描くものが変わった（ctx.font ${titleSets} 回、runs ${titleRuns} 回、描く文字 ${titleDraws.join(", ") || "不明"}）。` +
      "タイトル（options.name）の 1 か所だけにする"
  );
}

// ── 結果 ─────────────────────────────────────────────

if (errors.length) {
  console.error("クイズの書体の検査: 失敗");
  for (const message of errors) console.error("  - " + message);
  console.error("書体の決まりは docs/career-quiz.md「フォント」と docs/design/career-sanga-DESIGN.md §3。");
  process.exit(1);
}
console.log(`クイズの書体の検査: OK（@font-face 1 つ = ${TITLE_FAMILY}、題「${Core.NAME}」、画像の題の書体は 1 か所）`);
