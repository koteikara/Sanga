#!/usr/bin/env node

// 公開アセットの静的な整合を検証する。
// これまでGitHub Actionsのステップ内にPythonで直書きしていた検証を、
// 手元でも同じコマンドで実行できるようにNodeへ移した。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { collectAssetVersionIssues } from "./asset-versions.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const errors = [];

function readPublicFile(relativePath) {
  const filePath = path.join(rootDir, "public", relativePath);
  if (!fs.existsSync(filePath)) {
    errors.push(`ファイルが見つかりません: public/${relativePath}`);
    return null;
  }
  return fs.readFileSync(filePath, "utf8");
}

function checkCssBraces(relativePath) {
  const css = readPublicFile(relativePath);
  if (css === null) return;

  const openCount = (css.match(/\{/g) || []).length;
  const closeCount = (css.match(/\}/g) || []).length;

  if (openCount !== closeCount) {
    errors.push(`波括弧の数が一致しません public/${relativePath}: {=${openCount}, }=${closeCount}`);
    return;
  }

  console.log(`波括弧OK public/${relativePath}: {=${openCount}, }=${closeCount}`);
}

function checkHtmlReferences(relativePath, requiredRefs) {
  const html = readPublicFile(relativePath);
  if (html === null) return;

  const missing = requiredRefs.filter((ref) => !html.includes(ref));

  if (missing.length > 0) {
    errors.push(`参照が見つかりません public/${relativePath}: ${missing.join(", ")}`);
    return;
  }

  console.log(`参照OK public/${relativePath}: ${requiredRefs.join(", ")}`);
}

// 入口ページのカードは tools/build-seo.mjs が tools.json から index.html に書く。
// 生成し忘れると検索エンジンとJavaScriptなしの人にだけ古い一覧が見えるため、突き合わせる。
function checkIndexPrerenderedLinks() {
  const html = readPublicFile("index.html");
  if (html === null) return;

  const toolsPath = path.join(rootDir, "public", "data", "tools.json");
  if (!fs.existsSync(toolsPath)) {
    errors.push("ファイルが見つかりません: public/data/tools.json");
    return;
  }

  let tools;
  try {
    tools = JSON.parse(fs.readFileSync(toolsPath, "utf8")).tools;
  } catch (error) {
    errors.push(`public/data/tools.json を解釈できません: ${error.message}`);
    return;
  }

  const block = /<!-- tools:begin[^>]*-->([\s\S]*?)<!-- tools:end -->/.exec(html);
  if (!block) {
    errors.push("public/index.html に <!-- tools:begin --> / <!-- tools:end --> がありません");
    return;
  }

  const inBlock = [...block[1].matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  const expected = tools.map((tool) => tool.href);
  // ツールの href 以外でブロック内にあってよいのは、サポーター仲間のツール（section: "community"）の
  // 運営者のXだけ。データに無い外部リンクがカードに紛れ込んだら落とす。
  const operatorLinks = [
    ...new Set(tools.filter((tool) => tool.section === "community" && tool.operator).map((tool) => tool.operator.profileUrl)),
  ];
  const allowed = new Set([...expected, ...operatorLinks]);

  const missing = [...expected, ...operatorLinks].filter((href) => !inBlock.includes(href));
  const extra = inBlock.filter((href) => !allowed.has(href));

  if (missing.length > 0 || extra.length > 0) {
    errors.push(
      `public/index.html のカードが tools.json と一致しません（node tools/build-seo.mjs を実行）` +
        (missing.length ? ` / 足りない: ${missing.join(", ")}` : "") +
        (extra.length ? ` / 余分: ${extra.join(", ")}` : "")
    );
    return;
  }

  console.log(
    `カードOK public/index.html: tools.json の ${expected.length}件と一致` +
      (operatorLinks.length ? `（運営者のリンク ${operatorLinks.length}件を含む）` : "")
  );
}

// お問い合わせは Google フォームへのリンクだけにしている（docs/site-index.md「お問い合わせとプライバシーポリシー」）。
// ページから Google の配信元のスクリプト・埋め込み・フォントなどを読むと、リンクを押す前から Google へ通信が出て、
// プライバシーポリシー（privacy.html）に書いたことと食い違う。<a href> は移動するだけなので対象外。
// 見る場所: HTML の src / srcset / <link href> / <object data> / <form action>、HTML と CSS の @import・url()、
// JavaScript で src に入れる・fetch する文字列。
const GOOGLE_HOST =
  /^(?:[a-z0-9-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?|gstatic\.com|googleapis\.com|googleusercontent\.com|googletagmanager\.com|google-analytics\.com|forms\.gle|goo\.gl)$/i;

function listPublicFiles(dir, predicate) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listPublicFiles(full, predicate));
    else if (predicate(entry.name)) found.push(full);
  }
  return found;
}

function googleHostOf(url) {
  const match = /^\s*(?:https?:)?\/\/([^/?#:\s]+)/i.exec(url);
  return match && GOOGLE_HOST.test(match[1]) ? match[1].toLowerCase() : null;
}

function checkNoGoogleEmbeds() {
  const publicDir = path.join(rootDir, "public");
  const found = [];
  const note = (file, what, host) => found.push(`public/${path.relative(publicDir, file).split(path.sep).join("/")}: ${what}（${host}）`);
  const cssUrls = (text) => [...text.matchAll(/(?:@import\s+(?:url\(\s*)?|url\(\s*)["']?([^"')\s;]+)/gi)].map((m) => m[1]);

  for (const file of listPublicFiles(publicDir, (name) => name.endsWith(".html"))) {
    const html = fs.readFileSync(file, "utf8");
    for (const tag of html.matchAll(/<(script|iframe|frame|img|source|track|video|audio|embed|object|link|input|form|button)\b[^>]*>/gi)) {
      const name = tag[1].toLowerCase();
      for (const attr of tag[0].matchAll(/\s(src|srcset|href|data|action|formaction|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
        const key = attr[1].toLowerCase();
        if (key === "href" && name !== "link") continue;
        const value = attr[2] ?? attr[3] ?? attr[4] ?? "";
        const urls = key === "srcset" ? value.split(",").map((part) => part.trim().split(/\s+/)[0]) : [value];
        for (const url of urls) {
          const host = googleHostOf(url);
          if (host) note(file, `<${name} ${key}>`, host);
        }
      }
    }
    for (const url of cssUrls(html)) {
      const host = googleHostOf(url);
      if (host) note(file, "CSS の @import / url()", host);
    }
  }

  for (const file of listPublicFiles(path.join(publicDir, "assets"), (name) => name.endsWith(".css"))) {
    for (const url of cssUrls(fs.readFileSync(file, "utf8"))) {
      const host = googleHostOf(url);
      if (host) note(file, "CSS の @import / url()", host);
    }
  }

  for (const file of listPublicFiles(path.join(publicDir, "assets"), (name) => /\.m?js$/.test(name))) {
    const js = fs.readFileSync(file, "utf8");
    const loads = /(?:\.src\s*=\s*|setAttribute\(\s*["']src["']\s*,\s*|fetch\(\s*|sendBeacon\(\s*|import\(\s*)["'`]([^"'`]+)/g;
    for (const match of js.matchAll(loads)) {
      const host = googleHostOf(match[1]);
      if (host) note(file, "JavaScript で読み込む URL", host);
    }
  }

  if (found.length > 0) {
    errors.push(
      "TOOLBOX のページから Google のスクリプトや埋め込みを読まない（お問い合わせはリンクだけ）: " + found.join(" / ")
    );
    return;
  }

  console.log("Google の配信元を読むページはありません（お問い合わせはリンクだけ）");
}

// 決まっていない値を「［未定: …］」の文字で残したまま本番に出さない。
// いまは privacy.html の最終更新日（デプロイする日に置き換える）。public/ のどの HTML でも落とす。
const UNDECIDED_MARK = "［未定";

function checkNoUndecidedMarks() {
  const publicDir = path.join(rootDir, "public");
  const found = [];
  for (const file of listPublicFiles(publicDir, (name) => name.endsWith(".html"))) {
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, index) => {
      if (line.includes(UNDECIDED_MARK)) found.push(`public/${path.relative(publicDir, file).split(path.sep).join("/")}:${index + 1}`);
    });
  }

  if (found.length > 0) {
    errors.push(`privacy.html の最終更新日が未定のまま（「${UNDECIDED_MARK}」が残っています: ${found.join(", ")}）`);
    return;
  }

  console.log(`「${UNDECIDED_MARK}」の残っているページはありません`);
}

// 決まったページだけが読んでよいスクリプト。
// - クイズの計測の送信ヘルパー（assets/quiz-events.js。docs/quiz-events.md）。ほかのページが読むと、
//   プライバシーポリシー（privacy.html「1-2」）に書いた範囲の外で計測が動く。
// - 結果の画像を描く部品（assets/career-quiz-share-image.js。docs/career-quiz.md）。クイズの結果だけを描く。
// いま読むのはクイズのページ（career-quiz.html。Career Path SANGA）だけ。
const PAGE_ONLY_SCRIPTS = [
  { script: "quiz-events.js", pages: new Set(["career-quiz.html"]) },
  { script: "career-quiz-share-image.js", pages: new Set(["career-quiz.html"]) },
];

function checkPageOnlyScript({ script, pages }) {
  const publicDir = path.join(rootDir, "public");
  if (!fs.existsSync(path.join(publicDir, "assets", script))) {
    errors.push(`public/assets/${script} がありません`);
    return;
  }
  const loaders = [];
  const found = [];
  for (const file of listPublicFiles(publicDir, (name) => name.endsWith(".html"))) {
    const relative = path.relative(publicDir, file).split(path.sep).join("/");
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, index) => {
      if (!line.includes(script)) return;
      if (pages.has(relative)) loaders.push(relative);
      else found.push(`public/${relative}:${index + 1}`);
    });
  }

  if (found.length > 0) {
    errors.push(`${script} を読んでよいのは ${[...pages].join("・")} だけです（${found.join(", ")}）`);
    return;
  }

  console.log(
    loaders.length > 0
      ? `${script} を読むのは ${[...new Set(loaders)].join("・")} だけです`
      : `${script} を読むページはありません（読んでよいのは ${[...pages].join("・")} だけ）`
  );
}

// CSSとJavaScriptの参照にはバージョンクエリを必ず付ける。
// 付け忘れると、中身を直しても再訪した人には古いファイルが使われ続ける。
// 実際に app.js からCDN依存を外したとき、参照側を上げ忘れていた。
// 値は tools/asset-versions.mjs が内容ハッシュから決めるので、
// 「付いているか」だけでなく「上げ忘れていないか」まで検出できる。
function checkAssetVersions() {
  const issues = collectAssetVersionIssues();
  if (issues.length > 0) {
    errors.push(...issues, "node tools/asset-versions.mjs を実行すると版数を揃えられます");
    return;
  }

  console.log("版数OK: CSS・JavaScriptの参照がすべて内容ハッシュと一致しています");
}

checkCssBraces("assets/style.css");
checkCssBraces("assets/squad.css");
checkCssBraces("assets/index.css");
checkCssBraces("assets/calendar.css");
checkCssBraces("assets/topbar.css");
checkCssBraces("assets/away.css");
checkCssBraces("assets/home.css");
checkCssBraces("assets/privacy.css");
checkCssBraces("assets/career-quiz.css");
checkHtmlReferences("sanga202627season.html", ["assets/style.css", "assets/app.js"]);
checkHtmlReferences("squad.html", ["assets/squad.css", "assets/squad-builder.js"]);
checkHtmlReferences("calendar.html", [
  "assets/calendar.css",
  "assets/topbar.css",
  "assets/calendar.js",
  "assets/index-nebula.js",
]);
checkHtmlReferences("home.html", [
  "assets/away.css",
  "assets/home.css",
  "assets/topbar.css",
  "assets/hotel-nights.js",
  "assets/home-guide.js",
  "assets/index-nebula.js",
]);
checkHtmlReferences("home-en.html", [
  "assets/away.css",
  "assets/home.css",
  "assets/topbar.css",
  "assets/hotel-nights.js",
  "assets/home-guide.js",
  "assets/index-nebula.js",
]);
checkHtmlReferences("home-ko.html", [
  "assets/away.css",
  "assets/home.css",
  "assets/topbar.css",
  "assets/hotel-nights.js",
  "assets/home-guide.js",
  "assets/index-nebula.js",
]);
checkHtmlReferences("index.html", [
  "assets/index.css",
  "assets/index-page.js",
  "assets/index-nebula.js",
  "assets/index-motion.js",
  "privacy.html",
  'data-site-link="contact-form"',
]);
checkHtmlReferences("privacy.html", [
  "assets/privacy.css",
  "assets/topbar.css",
  "assets/analytics.js",
  "index.html",
  'data-site-link="contact-form"',
]);
checkHtmlReferences("career-quiz.html", ["assets/topbar.css", "assets/career-quiz.css", "assets/career-quiz-core.js", "assets/career-quiz-share-image.js", "assets/career-quiz.js", "assets/quiz-events.js", "assets/analytics.js", "assets/index-nebula.js", "data-site-link=\"contact-form\"", "privacy.html", "index.html"]);
checkIndexPrerenderedLinks();
checkNoGoogleEmbeds();
checkNoUndecidedMarks();
PAGE_ONLY_SCRIPTS.forEach(checkPageOnlyScript);

checkAssetVersions();

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`エラー: ${error}`);
  }
  process.exit(1);
}

console.log("公開アセットの静的検証に合格しました。");
