// Jリーグチケットのクラブページに発売予定が1件も無い日を、取り込みの失敗にしないことを確かめる（2026-12-21）。
// - 発売予定0件のページは取得の成功（終了コード0）。HTMLは書かず、<出力先>.no-sales だけを置く
// - メンテナンス画面・別のページ・ページ構成の変更は、これまでどおり失敗（終了コード1）
// - 0件の日に、アウェイ・ホームの4つのCSVが空で上書きされない
// 外へは1リクエストも出さない。手元に立てたサーバーへ --url で向ける。
// 使い方: node --test-reporter=spec tools/check-away-tickets-no-sales.mjs（npm run check:away-tickets から呼ぶ）

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const fetchTool = path.join(repoRoot, "tools", "fetch-away-tickets.js");
const parseTool = path.join(repoRoot, "tools", "parse-away-tickets.js");
const { classifyHtml } = require(fetchTool);

const fixture = (name) => fs.readFileSync(path.join(repoRoot, "tools", "fixtures", name), "utf8");
const FIXTURES = {
  listing: "away-tickets.sample.html",
  "no-sales": "away-tickets.no-sales.sample.html",
  maintenance: "away-tickets.maintenance.sample.html",
  "other-page": "away-tickets.other-page.sample.html",
  "changed-layout": "away-tickets.changed-layout.sample.html",
};

/** 0件の日に前回の値のまま残すべき4つのCSV。 */
const KEPT_CSVS = [
  "away-tickets.current.csv",
  "away-sales.current.csv",
  "home-tickets.current.csv",
  "home-sales.current.csv",
].map((name) => path.join(repoRoot, "docs", "sheets", name));

const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

function run(script, args) {
  return new Promise((resolve) => {
    // 子のプロセスがこのテストのサーバーへ繋ぐので、同期の実行（spawnSync）は使わない。
    execFile(process.execPath, [script, ...args], { cwd: repoRoot }, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code ?? 1) : 0, stdout, stderr });
    });
  });
}

/** パスごとに fixture を返す手元のサーバー。受けた回数も数える。 */
async function startServer() {
  const hits = {};
  const server = http.createServer((req, res) => {
    const name = req.url.replace(/^\//, "").split("?")[0];
    hits[name] = (hits[name] || 0) + 1;
    if (!FIXTURES[name]) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("not found");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(fixture(FIXTURES[name]));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return { url: (name) => `http://127.0.0.1:${port}/${name}`, hits, close: () => new Promise((r) => server.close(r)) };
}

function tempOutput() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "away-tickets-"));
  return { dir, out: path.join(dir, "away-tickets.html") };
}

test("見分け方: 目印ありは listing、0件の一文があるこのクラブのページは no-sales", () => {
  assert.equal(classifyHtml(fixture(FIXTURES.listing)), "listing");
  assert.equal(classifyHtml(fixture(FIXTURES["no-sales"])), "no-sales");
});

test("見分け方: メンテナンス画面・別のページ・ページ構成の変更は unexpected（失敗）", () => {
  assert.equal(classifyHtml(fixture(FIXTURES.maintenance)), "unexpected");
  // 0件の一文があっても、題がこのクラブのページでなければ0件と読まない
  assert.equal(classifyHtml(fixture(FIXTURES["other-page"])), "unexpected");
  // 題がこのクラブのページでも、一文がコメントやスクリプトの中にしか無ければ0件と読まない
  assert.equal(classifyHtml(fixture(FIXTURES["changed-layout"])), "unexpected");
  assert.equal(classifyHtml(""), "unexpected");
});

test("0件のページは取得の成功。HTMLは書かず .no-sales を置き、前の取得のHTMLも消す", async (t) => {
  const server = await startServer();
  t.after(server.close);
  const { dir, out } = tempOutput();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // 前の日に取ったHTMLが残っている状態から始める
  fs.writeFileSync(out, fixture(FIXTURES.listing));

  const result = await run(fetchTool, [out, "--force", "--url", server.url("no-sales")]);

  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /発売予定0件（前回の値のまま）/);
  assert.equal(fs.existsSync(`${out}.no-sales`), true, ".no-sales が置かれていない");
  assert.equal(fs.existsSync(out), false, "0件の日にHTMLが残っている（後ろの解析が古いHTMLを読む）");
  assert.equal(fs.existsSync(`${out}.unexpected.html`), false, "0件のHTMLを unexpected として残している");
  assert.equal(fs.existsSync(`${out}.fetched-at`), true);
  assert.equal(server.hits["no-sales"], 1, "0件のページを取り直している");
});

test("0件の日に、アウェイ・ホームの4つのCSVが前回の値のまま残る", async (t) => {
  const server = await startServer();
  t.after(server.close);
  const { dir, out } = tempOutput();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const before = KEPT_CSVS.map(sha256);

  const fetched = await run(fetchTool, [out, "--force", "--url", server.url("no-sales")]);
  assert.equal(fetched.code, 0, fetched.stderr);

  // ワークフローは .no-sales を見て解析を飛ばす。仮に解析が走っても、HTMLが無いので
  // 書かずに失敗する（空のCSVで上書きしない）ことを、写しのCSVで確かめる。
  for (const section of ["away", "home"]) {
    const name = section === "away" ? "away-tickets.current.csv" : "home-tickets.current.csv";
    const copy = path.join(dir, name);
    fs.copyFileSync(path.join(repoRoot, "docs", "sheets", name), copy);
    const copyBefore = sha256(copy);
    const parsed = await run(parseTool, [out, copy, "--section", section, "--keep-unchanged"]);
    assert.notEqual(parsed.code, 0, `${section} の解析が0件のHTMLで通ってしまう`);
    assert.equal(sha256(copy), copyBefore, `${name} の写しが書き換わった`);
  }

  assert.deepEqual(KEPT_CSVS.map(sha256), before, "docs/sheets の4つのCSVが書き換わった");
});

test("メンテナンス画面は、これまでどおり3回取り直して失敗する", async (t) => {
  const server = await startServer();
  t.after(server.close);
  const { dir, out } = tempOutput();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const result = await run(fetchTool, [out, "--force", "--url", server.url("maintenance"), "--retry-delay", "0"]);

  assert.equal(result.code, 1);
  assert.match(result.stderr, /目印（\/sales\/perform\/）がHTMLにありません/);
  assert.equal(server.hits.maintenance, 3);
  assert.equal(fs.existsSync(out), false, "失敗した日に出力が書かれている");
  assert.equal(fs.existsSync(`${out}.no-sales`), false, "メンテナンス画面を0件と扱っている");
  assert.equal(fs.existsSync(`${out}.unexpected.html`), true, "受け取ったHTMLが残っていない");
});

test("別のページ・ページ構成の変更も、これまでどおり失敗する", async (t) => {
  const server = await startServer();
  t.after(server.close);
  for (const name of ["other-page", "changed-layout"]) {
    const { dir, out } = tempOutput();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const result = await run(fetchTool, [out, "--force", "--url", server.url(name), "--retry-delay", "0"]);
    assert.equal(result.code, 1, `${name} が成功になっている`);
    assert.equal(fs.existsSync(`${out}.no-sales`), false, `${name} を0件と扱っている`);
    assert.equal(fs.existsSync(out), false);
  }
});

test("試合が載った日は、前回の .no-sales を消してHTMLを保存する", async (t) => {
  const server = await startServer();
  t.after(server.close);
  const { dir, out } = tempOutput();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(`${out}.no-sales`, "2030-07-01T00:00:00.000Z\n");

  const result = await run(fetchTool, [out, "--force", "--url", server.url("listing")]);

  assert.equal(result.code, 0, result.stderr);
  assert.equal(fs.readFileSync(out, "utf8"), fixture(FIXTURES.listing));
  assert.equal(fs.existsSync(`${out}.no-sales`), false, "前回の .no-sales が残っている");
});

test("取り直しの待ちを変えられるのは手元のサーバーへ向けたときだけ", async () => {
  const { dir, out } = tempOutput();
  try {
    const result = await run(fetchTool, [out, "--force", "--url", "https://www.jleague-ticket.jp/club/ks/?tab=away", "--retry-delay", "0"]);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /--retry-delay は確かめ用です/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
