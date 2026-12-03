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
  "assets/home-guide.js",
  "assets/index-nebula.js",
]);
checkHtmlReferences("home-en.html", [
  "assets/away.css",
  "assets/home.css",
  "assets/topbar.css",
  "assets/home-guide.js",
  "assets/index-nebula.js",
]);
checkHtmlReferences("home-ko.html", [
  "assets/away.css",
  "assets/home.css",
  "assets/topbar.css",
  "assets/home-guide.js",
  "assets/index-nebula.js",
]);
checkHtmlReferences("index.html", [
  "assets/index.css",
  "assets/index-page.js",
  "assets/index-nebula.js",
  "assets/index-motion.js",
]);
checkIndexPrerenderedLinks();

checkAssetVersions();

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`エラー: ${error}`);
  }
  process.exit(1);
}

console.log("公開アセットの静的検証に合格しました。");
