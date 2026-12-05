// Career Path SANGA（サンガ選手の経歴クイズ）の見出しの明朝に、描く字が全部入っているかを確かめる。
//
// 使い方: node tools/check-career-quiz-fonts.mjs（npm run check:career-quiz から呼ぶ。check:static に含まれる）
//
// 見出しの明朝 public/assets/fonts/shippori-mincho-semibold-subset.woff2 は、ASCII（U+0020–007E）と、
// 同じ場所の shippori-mincho-semibold-subset-chars.txt に書いた字だけのサブセット。無い字は端末の明朝で
// こっそり出てしまうので、明朝で描く文字列を集めて、全部がこの字の中にあることを確かめる。
//   - career-quiz.css で font-family: var(--font-heading) を使うクラスの、career-quiz.html の中の文字
//   - career-quiz.js が見出しに入れる文字（答え合わせの「正解」「不正解」「スキップ」= CareerQuizCore.LABELS.result）
//   - 結果の画像のタイトルと副題（CareerQuizCore.NAME と SUBTITLE。career-quiz-share-image.js が明朝で描くのはこの 2 つだけ）
// 字の一覧とフォントの中身が合っていることは、作り直したときに fontTools で確かめる（docs/career-quiz.md「フォント」）。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...parts) => fs.readFileSync(path.join(repoRoot, ...parts), "utf8");

const errors = [];
const fail = (message) => errors.push(message);

// ── 使える字 ──────────────────────────────────────────

const charsFile = "public/assets/fonts/shippori-mincho-semibold-subset-chars.txt";
const listed = Array.from(read(charsFile).trim());
const allowed = new Set(listed);
for (let code = 0x20; code <= 0x7e; code += 1) allowed.add(String.fromCharCode(code));
if (new Set(listed).size !== listed.length) fail(`${charsFile}: 同じ字が 2 回以上ある`);
for (const char of listed) {
  if (char.charCodeAt(0) <= 0x7e) fail(`${charsFile}: ASCII の字（${char}）は書かない（ASCII は別に全部入っている）`);
}

// ── 明朝を使うクラス ───────────────────────────────────

const EXPECTED_CLASSES = [".page-title", ".sheet-title", ".sub-title", ".screen-title", ".answer-title"];
const css = read("public/assets/career-quiz.css").replace(/\/\*[\s\S]*?\*\//g, "");
const headingClasses = [];
for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  if (!/font-family:\s*var\(--font-heading\)/.test(match[2])) continue;
  for (const selector of match[1].split(",")) headingClasses.push(selector.trim());
}
if (JSON.stringify([...headingClasses].sort()) !== JSON.stringify([...EXPECTED_CLASSES].sort())) {
  fail(
    `career-quiz.css で明朝（--font-heading）を使うセレクタが変わった: ${headingClasses.join(", ")}。` +
      "このファイルの EXPECTED_CLASSES と、文字の集め方を直す"
  );
}

// ── 集める文字列 ───────────────────────────────────────

const strings = []; // [出どころ, 文字列]

const html = read("public/career-quiz.html");
const found = new Map(EXPECTED_CLASSES.map((name) => [name, 0]));
for (const match of html.matchAll(/<(\w+)\b([^>]*\bclass="([^"]*)"[^>]*)>/g)) {
  const target = match[3]
    .split(/\s+/)
    .map((name) => "." + name)
    .find((name) => found.has(name));
  if (!target) continue;
  const tag = match[1].toLowerCase();
  // 見出しの要素だけに付ける前提（見出しの中に同じ要素は入らないので、最初の閉じタグまでが中身）
  if (!/^h[1-6]$/.test(tag)) {
    fail(`career-quiz.html: ${target} が見出しでない要素（${tag}）に付いている。ここで集める文字列を直す`);
    continue;
  }
  found.set(target, found.get(target) + 1);
  const start = match.index + match[0].length;
  const end = html.indexOf(`</${tag}>`, start);
  const text = html
    .slice(start, end)
    .replace(/<span class="visually-hidden">[\s\S]*?<\/span>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  if (text) strings.push([`career-quiz.html ${target}`, text]);
}
for (const [name, count] of found) {
  if (count === 0) fail(`career-quiz.html に ${name} の要素が無い（検査が古いか、HTML が変わった）`);
}

// career-quiz.js が見出しに入れる文字。いまは答え合わせの見出し（#answer-title）に、core の結果の名前を入れるだけ
const HEADING_ELEMENTS = ["setupTitle", "questionTitle", "answerTitle", "resultTitle", "dialogTitle"];
const js = read("public/assets/career-quiz.js");
const titleWrites = [...js.matchAll(/els\.(\w+)\.(textContent|innerHTML|innerText)\s*=\s*([^;]+);/g)]
  .filter((match) => HEADING_ELEMENTS.includes(match[1]))
  .map((match) => `${match[1]} = ${match[3].trim()}`);
if (JSON.stringify(titleWrites) !== JSON.stringify(["answerTitle = outcome.label"])) {
  fail(`career-quiz.js が見出しに入れる文字が変わった: ${titleWrites.join(" / ")}。ここで集める文字列を直す`);
}
for (const match of js.matchAll(/make\("[^"]+",\s*"([^"]*)"/g)) {
  const made = match[1].split(/\s+/).map((name) => "." + name).find((name) => EXPECTED_CLASSES.includes(name));
  if (made) fail(`career-quiz.js が ${made} の要素を作っている。ここで集める文字列を直す`);
}

const context = {};
context.globalThis = context;
vm.createContext(context);
vm.runInContext(read("public/assets/career-quiz-core.js"), context);
const Core = context.CareerQuizCore;
for (const label of Object.values(Core.LABELS.result)) strings.push(["CareerQuizCore.LABELS.result", label]);
strings.push(["CareerQuizCore.NAME（結果の画像のタイトル）", Core.NAME]);
strings.push(["CareerQuizCore.SUBTITLE（結果の画像の副題）", Core.SUBTITLE]);

// 結果の画像で明朝（heading(...)）を使って描くのは、タイトルと副題だけ
const image = read("public/assets/career-quiz-share-image.js");
const headingDraws = [...image.matchAll(/ctx\.font = heading\(\d+\);\s*ctx\.fillText\(([^,]+),/g)].map((match) => match[1]);
const headingUses = [...image.matchAll(/ctx\.font = heading\(/g)].length;
if (JSON.stringify(headingDraws) !== JSON.stringify(["options.name", "options.subtitle"]) || headingUses !== 2) {
  fail(`career-quiz-share-image.js が明朝で描くものが変わった: ${headingDraws.join(", ")}。ここで集める文字列を直す`);
}

// ── 確かめる ──────────────────────────────────────────

for (const [where, text] of strings) {
  const missing = [...new Set(Array.from(text).filter((char) => !allowed.has(char)))];
  if (missing.length) fail(`${where}「${text}」: サブセットに無い字 ${missing.join("")}`);
}

if (errors.length) {
  console.error("見出しの明朝の字の検査: 失敗");
  for (const message of errors) console.error("  - " + message);
  console.error("字を足すときは docs/career-quiz.md「フォント」の手順でサブセットと字の一覧を作り直す。");
  process.exit(1);
}
console.log(`見出しの明朝の字の検査: OK（文字列 ${strings.length} 件、サブセットの字 ${listed.length} 字 + ASCII）`);
