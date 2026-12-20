#!/usr/bin/env node
// 本番の公開ファイルを main（手元の public/）と sha256 で照合する。
//
//   node tools/guardrail/verify-production.mjs [--mode verify|diff] [--base <URL>]
//        [--root public] [--files <一覧ファイル>] [--pages index.html,timeline.html,squad.html]
//
// - 本番から `?t=<時刻>` を付けて取り、手元の同じファイルと sha256 を比べる（AGENTS.md の確認 7 と同じ方法）。
// - --files を省くと public/ の全ファイルを見る。`.` で始まるファイル・フォルダ（.htaccess など）は
//   Web から取れないので数えるだけにして照合しない。
// - --mode verify（既定）: 食い違い・取れない・主要ページが 200 以外なら 1 で終わる。本番反映のあとに使う。
// - --mode diff: 照合して、食い違いがあるかを GITHUB_OUTPUT の differs に書くだけ（いつも 0 で終わる）。
//   自動の本番反映で「反映が要るか」を決めるのに使う。取れなかったファイルも「食い違い」に数える。
// - 本番を書き換えない。読むだけ。
//
// 説明は docs/deploy-policy.md の「自動の本番反映」。

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_BASE = "https://sangasanga.stars.ne.jp";
export const DEFAULT_PAGES = ["index.html", "timeline.html", "squad.html"];

export function listFiles(root) {
  const out = [];
  const skipped = [];
  (function walk(dir, rel) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.name.startsWith(".")) {
        if (entry.isFile()) skipped.push(relPath);
        else if (entry.isDirectory()) skipped.push(`${relPath}/`);
        continue;
      }
      if (entry.isDirectory()) walk(path.join(dir, entry.name), relPath);
      else if (entry.isFile()) out.push(relPath);
    }
  })(root, "");
  return { files: out, skipped };
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function urlFor(base, rel, stamp) {
  const encoded = rel.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/+$/, "")}/${encoded}?t=${stamp}`;
}

async function fetchWithRetry(url, fetchImpl, tries = 3) {
  let lastError;
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      const res = await fetchImpl(url, { redirect: "manual", headers: { "Cache-Control": "no-cache", "User-Agent": "sanga-verify-production" } });
      if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (error) {
      lastError = error;
      if (attempt < tries) await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
  throw lastError;
}

async function pool(items, size, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next;
        next += 1;
        results[i] = await worker(items[i]);
      }
    }),
  );
  return results;
}

export async function verify({ base = DEFAULT_BASE, root = "public", files, pages = DEFAULT_PAGES, fetchImpl = fetch, stamp = Date.now(), concurrency = 6 }) {
  let skipped = [];
  if (!files) ({ files, skipped } = listFiles(root));
  else {
    const kept = [];
    for (const f of files) {
      if (f.split("/").some((seg) => seg.startsWith("."))) skipped.push(f);
      else kept.push(f);
    }
    files = kept;
  }
  const checks = await pool(files, concurrency, async (rel) => {
    const localPath = path.join(root, rel);
    if (!fs.existsSync(localPath)) return { file: rel, state: "local-missing" };
    const expected = sha256(fs.readFileSync(localPath));
    try {
      const res = await fetchWithRetry(urlFor(base, rel, stamp), fetchImpl);
      if (res.status !== 200) return { file: rel, state: "http", status: res.status };
      const actual = sha256(Buffer.from(await res.arrayBuffer()));
      return { file: rel, state: actual === expected ? "match" : "mismatch" };
    } catch (error) {
      return { file: rel, state: "error", detail: error.message };
    }
  });
  const pageChecks = await pool(pages, concurrency, async (page) => {
    try {
      const res = await fetchWithRetry(urlFor(base, page, stamp), fetchImpl);
      await res.arrayBuffer();
      return { page, status: res.status };
    } catch (error) {
      return { page, status: 0, detail: error.message };
    }
  });
  const problems = checks.filter((c) => c.state !== "match");
  const badPages = pageChecks.filter((p) => p.status !== 200);
  return {
    total: files.length,
    matched: checks.length - problems.length,
    skipped,
    problems,
    pages: pageChecks,
    badPages,
    ok: problems.length === 0 && badPages.length === 0,
  };
}

export function renderReport(report) {
  const lines = [
    `照合: ${report.total} 件中 ${report.matched} 件一致、食い違い・取れない ${report.problems.length} 件（照合しない ${report.skipped.length} 件: ${report.skipped.join(", ") || "なし"}）`,
    `主要ページ: ${report.pages.map((p) => `${p.page} ${p.status || "取れない"}`).join("、")}`,
  ];
  for (const p of report.problems.slice(0, 50)) {
    const why = { mismatch: "sha256 が違う", http: `HTTP ${p.status}`, error: `取れない（${p.detail}）`, "local-missing": "手元に無い" }[p.state];
    lines.push(`- ${p.file}: ${why}`);
  }
  if (report.problems.length > 50) lines.push(`- ほか ${report.problems.length - 50} 件`);
  return lines.join("\n");
}

function parseArgs(argv) {
  const args = { mode: "verify", base: DEFAULT_BASE, root: "public", pages: DEFAULT_PAGES };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--mode") args.mode = argv[++i];
    else if (a === "--base") args.base = argv[++i];
    else if (a === "--root") args.root = argv[++i];
    else if (a === "--files") args.filesFrom = argv[++i];
    else if (a === "--pages") args.pages = argv[++i].split(",").filter(Boolean);
    else throw new Error(`知らない引数: ${a}`);
  }
  if (!["verify", "diff"].includes(args.mode)) throw new Error(`--mode は verify か diff: ${args.mode}`);
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const files = args.filesFrom
    ? fs.readFileSync(args.filesFrom, "utf8").split("\n").map((s) => s.trim()).filter(Boolean)
    : undefined;
  const report = await verify({ base: args.base, root: args.root, files, pages: args.mode === "diff" ? [] : args.pages });
  const text = renderReport(report);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  if (args.mode === "diff") {
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `differs=${report.problems.length > 0}\n`);
    return;
  }
  if (!report.ok) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`照合できませんでした: ${error.message}`);
    process.exit(1);
  });
}
