#!/usr/bin/env node
// 自動マージの安全柵。PR の変更を GitHub API で読み、破壊的・機微な変更なら止める。
//
//   node tools/guardrail/check-pr.mjs --pr <番号> [--apply] [--action <イベントの種類>]
//
// - `.github/workflows/auto-merge-guardrail.yml` が pull_request_target で呼ぶ。
//   **PR のコードはチェックアウトも実行もしない。** 変更一覧と中身は API から「データ」として読む。
//   このスクリプト自身は main（base）側のものが動く。
// - 判定の規則は tools/guardrail/rules.mjs、しきい値は tools/guardrail/config.json。
// - --apply を付けると、commit status `guardrail`、ラベル、PR へのコメントを書く。
//   付けなければ判定結果を表示するだけ（手元での確かめ用）。
// - 読めない・落ちた・多すぎるときは、すべて「止める」側にする。
//
// 必要な環境変数: GH_TOKEN（または GITHUB_TOKEN）、GITHUB_REPOSITORY（--repo でも可）。
// 説明は docs/deploy-policy.md の「自動マージの安全柵」。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  addedLinesFromContents,
  addedLinesFromPatch,
  isBinary,
  jsonShrinkTargets,
  judge,
  renderReasons,
} from "./rules.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const COMMENT_MARKER = "<!-- sanga-guardrail -->";

export function loadConfig(file = path.join(HERE, "config.json")) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/** GitHub REST を呼ぶ関数を作る。テストでは同じ形の偽物を渡す。 */
export function makeApi({ token, repo, baseUrl = process.env.GITHUB_API_URL || "https://api.github.com", fetchImpl = fetch }) {
  return async function api(route, { method = "GET", body, raw = false, allow404 = false } = {}) {
    const url = route.startsWith("http") ? route : `${baseUrl}/repos/${repo}/${route}`;
    let lastError;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const res = await fetchImpl(url, {
          method,
          headers: {
            Accept: raw ? "application/vnd.github.raw" : "application/vnd.github+json",
            Authorization: `Bearer ${token}`,
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "sanga-guardrail",
            ...(body ? { "Content-Type": "application/json" } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        if (allow404 && res.status === 404) return null;
        if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
        if (!res.ok) {
          const text = await res.text();
          const error = new Error(`HTTP ${res.status} ${method} ${route}: ${text.slice(0, 200)}`);
          error.status = res.status;
          error.final = true;
          throw error;
        }
        if (res.status === 204) return null;
        return raw ? await res.text() : await res.json();
      } catch (error) {
        lastError = error;
        if (error.final) throw error;
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
    throw lastError;
  };
}

function encodePath(p) {
  return p.split("/").map(encodeURIComponent).join("/");
}

async function readAt(api, file, ref) {
  return api(`contents/${encodePath(file)}?ref=${encodeURIComponent(ref)}`, { raw: true, allow404: true });
}

/** PR の変更一覧と中身を集め、judge() に渡す形にする。どこかで読めなければ止める側の材料にする。 */
export async function collect(api, pr, config) {
  const input = { config, files: null, filesError: null, contentErrors: [], jsonPairs: {}, packageJson: null };
  const base = pr.base.sha;
  const head = pr.head.sha;
  let files = [];
  try {
    const maxPages = Math.ceil(config.max_files / 100);
    for (let page = 1; page <= maxPages; page += 1) {
      const batch = await api(`pulls/${pr.number}/files?per_page=100&page=${page}`);
      if (!Array.isArray(batch)) throw new Error("一覧の形が違う");
      files.push(...batch);
      if (batch.length < 100) break;
    }
  } catch (error) {
    input.filesError = error.message;
    return input;
  }
  if (typeof pr.changed_files === "number" && files.length !== pr.changed_files) {
    input.filesError = `PR の変更 ${pr.changed_files} 件のうち ${files.length} 件しか取れない`;
    return input;
  }

  for (const f of files) {
    if (f.status === "removed" || isBinary(f.filename, config)) continue;
    let lines = addedLinesFromPatch(f.patch);
    if (lines === null) {
      // 差分が大きいとパッチが付かない。前後の中身から足された行を出す。
      try {
        const before = f.status === "added" ? "" : await readAt(api, f.previous_filename || f.filename, base);
        const after = await readAt(api, f.filename, head);
        if (after == null) throw new Error("変更後の中身が無い");
        lines = addedLinesFromContents(before ?? "", after);
      } catch (error) {
        input.contentErrors.push({ file: f.filename, detail: `差分を読めない（${error.message}）` });
      }
    }
    f.addedLines = lines;
  }

  try {
    if (files.some((f) => f.filename === "package.json" || f.previous_filename === "package.json")) {
      input.packageJson = {
        base: await readAt(api, "package.json", base),
        head: await readAt(api, "package.json", head),
      };
    }
    for (const f of jsonShrinkTargets(files, config)) {
      const before = await readAt(api, f.previous_filename || f.filename, base);
      const after = await readAt(api, f.filename, head);
      if (before == null || after == null) throw new Error(`${f.filename} の前後を読めない`);
      input.jsonPairs[f.filename] = { base: before, head: after };
    }
  } catch (error) {
    input.contentErrors.push({ file: "-", detail: `中身を読めない（${error.message}）` });
  }
  input.files = files;
  return input;
}

/** kou-approved を付けたのが Kou 本人か（Issue イベントで、最後にそのラベルを付けた人を見る）。 */
export async function approvedByOwner(api, prNumber, config) {
  let last = null;
  for (let page = 1; page <= 10; page += 1) {
    const events = await api(`issues/${prNumber}/events?per_page=100&page=${page}`);
    for (const e of events) {
      if (e.event === "labeled" && e.label && e.label.name === config.labels.approve) last = e;
    }
    if (events.length < 100) break;
  }
  return Boolean(last && last.actor && last.actor.login === config.owner);
}

async function ensureLabel(api, name, color, description) {
  try {
    await api("labels", { method: "POST", body: { name, color, description } });
  } catch (error) {
    if (error.status !== 422) throw error; // 422 はすでにある
  }
}

async function upsertComment(api, prNumber, body) {
  let existing = null;
  for (let page = 1; page <= 10 && !existing; page += 1) {
    const comments = await api(`issues/${prNumber}/comments?per_page=100&page=${page}`);
    existing = comments.find((c) => typeof c.body === "string" && c.body.includes(COMMENT_MARKER)) || null;
    if (comments.length < 100) break;
  }
  if (existing) {
    if (existing.body !== body) await api(`issues/comments/${existing.id}`, { method: "PATCH", body: { body } });
    return { created: false, existing: true };
  }
  await api(`issues/${prNumber}/comments`, { method: "POST", body: { body } });
  return { created: true, existing: false };
}

export function commentBody(result, { approved, headSha }) {
  const lines = [COMMENT_MARKER, "## 自動マージの安全柵"];
  if (result.ok) {
    lines.push("", `先頭コミット \`${headSha.slice(0, 7)}\` では、安全柵に当たる変更は無くなりました。自動マージの対象に戻ります。`);
    return lines.join("\n");
  }
  if (approved) {
    lines.push("", `Kou が \`kou-approved\` を付けたので、下の変更を承認済みとして通します（先頭コミット \`${headSha.slice(0, 7)}\`）。新しい push があると承認は外れます。`);
  } else {
    lines.push(
      "",
      `次の変更があるため、自動マージを止めました（先頭コミット \`${headSha.slice(0, 7)}\`）。`,
      "Kou が中身を確かめて、よければ自分で `kou-approved` ラベルを付けてください（エージェントは付けません）。",
    );
  }
  lines.push("", renderReasons(result));
  return lines.join("\n");
}

function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

function summary(text) {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

export async function run({ api, prNumber, action, apply, config, runUrl, log = console.log }) {
  const pr = await api(`pulls/${prNumber}`);
  const input = await collect(api, pr, config);
  const result = judge(input);
  const labels = new Set((pr.labels || []).map((l) => l.name));
  const { stop: stopLabel, approve: approveLabel } = config.labels;

  let approved = false;
  if (!result.ok && labels.has(approveLabel)) {
    if (action === "synchronize") {
      // 承認は付けた時点の中身に対するもの。新しい push があれば外して、もう一度見てもらう。
      if (apply) await api(`issues/${prNumber}/labels/${encodeURIComponent(approveLabel)}`, { method: "DELETE", allow404: true });
      labels.delete(approveLabel);
    } else {
      approved = await approvedByOwner(api, prNumber, config);
    }
  }
  const pass = result.ok || approved;
  const wasStopped = labels.has(stopLabel);

  log(`PR #${prNumber}（${pr.head.sha.slice(0, 7)}）: ${result.ok ? "安全柵に当たらない" : approved ? "安全柵に当たるが Kou が承認済み" : "安全柵で止める"}`);
  for (const r of result.reasons) log(`  - [${r.label}] ${r.file}: ${r.detail}`);

  if (apply) {
    const description = result.ok
      ? "安全柵に当たる変更はありません"
      : approved
        ? "Kou が承認済み（kou-approved）"
        : `Kou の承認待ち: ${result.reasons.map((r) => r.label).filter((v, i, a) => a.indexOf(v) === i).join("・")}`;
    await api(`statuses/${pr.head.sha}`, {
      method: "POST",
      body: { state: pass ? "success" : "failure", context: config.status_context, description: description.slice(0, 140), target_url: runUrl || undefined },
    });
    if (!pass && !wasStopped) {
      await ensureLabel(api, stopLabel, "B60205", "安全柵で止まった。Kou の承認（kou-approved）が要る");
      await api(`issues/${prNumber}/labels`, { method: "POST", body: { labels: [stopLabel] } });
    }
    if (pass && wasStopped) {
      await api(`issues/${prNumber}/labels/${encodeURIComponent(stopLabel)}`, { method: "DELETE", allow404: true });
    }
    // コメントは1本だけ。止めたとき・承認で通したとき・止めていたのが解けたときに書き換える。
    if (!result.ok || wasStopped) {
      await upsertComment(api, prNumber, commentBody(result, { approved, headSha: pr.head.sha }));
    }
  }

  const newlyStopped = !pass && !wasStopped;
  setOutput("result", pass ? "pass" : "stop");
  setOutput("newly_stopped", String(newlyStopped));
  setOutput("approved", String(approved));
  summary(`### 安全柵: ${pass ? (approved ? "Kou が承認済み" : "通過") : "停止"}\n\n${renderReasons(result)}`);
  return { pr, result, approved, pass, newlyStopped };
}

function parseArgs(argv) {
  const args = { apply: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--apply") args.apply = true;
    else if (a === "--pr") args.pr = Number(argv[++i]);
    else if (a === "--action") args.action = argv[++i];
    else if (a === "--repo") args.repo = argv[++i];
    else if (a === "--reasons-out") args.reasonsOut = argv[++i];
    else throw new Error(`知らない引数: ${a}`);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const repo = args.repo || process.env.GITHUB_REPOSITORY;
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!repo || !token || !Number.isInteger(args.pr)) {
    throw new Error("--pr と GITHUB_REPOSITORY（または --repo）と GH_TOKEN が要ります");
  }
  const runUrl = process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL || "https://github.com"}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : "";
  const { result } = await run({
    api: makeApi({ token, repo }),
    prNumber: args.pr,
    action: args.action || "",
    apply: args.apply,
    config: loadConfig(),
    runUrl,
  });
  if (args.reasonsOut) fs.writeFileSync(args.reasonsOut, `${renderReasons(result)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`安全柵の判定に失敗しました: ${error.message}`);
    process.exit(1);
  });
}
