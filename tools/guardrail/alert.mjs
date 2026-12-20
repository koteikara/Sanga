#!/usr/bin/env node
// 失敗・停止のときだけ Kou に知らせる Issue を書く。
//
//   node tools/guardrail/alert.mjs --kind <種類> --title <題> --body-file <本文のファイル>
//
// - ラベル `automation-alert` を付けた Issue を1本作る。同じ種類の開いている Issue があれば、
//   新しく立てずにコメントを足す（種類は本文の隠しコメントで見分ける）。
// - Issue を作ると Kou に GitHub の通知が届く。外部サービスへの通知はしない。
// - 秘密値や本番の認証情報を本文に書かないこと（呼び出し側の責任）。
//
// 必要な環境変数: GH_TOKEN（または GITHUB_TOKEN）、GITHUB_REPOSITORY。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, makeApi } from "./check-pr.mjs";

export function kindMarker(kind) {
  return `<!-- automation-alert:kind=${kind} -->`;
}

/** 種類は英小文字・数字・ハイフンだけ。本文の隠しコメントに入るので崩れないようにする。 */
export function normalizeKind(kind) {
  const k = String(kind || "").toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (!k) throw new Error("--kind が空です");
  return k;
}

export async function raiseAlert({ api, label, kind, title, body, runUrl }) {
  const k = normalizeKind(kind);
  const marker = kindMarker(k);
  const footer = runUrl ? `\n\n実行: ${runUrl}` : "";
  try {
    await api("labels", { method: "POST", body: { name: label, color: "D93F0B", description: "自動マージ・自動反映が失敗した、または安全柵で止まった" } });
  } catch (error) {
    if (error.status !== 422) throw error;
  }
  const open = await api(`issues?state=open&labels=${encodeURIComponent(label)}&per_page=100`);
  const same = open.find((i) => !i.pull_request && typeof i.body === "string" && i.body.includes(marker));
  if (same) {
    await api(`issues/${same.number}/comments`, { method: "POST", body: { body: `### ${title}\n\n${body}${footer}` } });
    return { issue: same.number, created: false };
  }
  const created = await api("issues", {
    method: "POST",
    body: { title: `【自動化】${title}`, labels: [label], body: `${marker}\n${body}${footer}\n\n直ったらこの Issue を閉じてください。開いているあいだ、同じ種類の知らせはここへコメントで足します。` },
  });
  return { issue: created.number, created: true };
}

async function main() {
  const args = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--kind") args.kind = argv[++i];
    else if (a === "--title") args.title = argv[++i];
    else if (a === "--body-file") args.bodyFile = argv[++i];
    else throw new Error(`知らない引数: ${a}`);
  }
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!repo || !token || !args.kind || !args.title || !args.bodyFile) {
    throw new Error("--kind --title --body-file と GITHUB_REPOSITORY・GH_TOKEN が要ります");
  }
  const config = loadConfig();
  const runUrl = process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL || "https://github.com"}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : "";
  const { issue, created } = await raiseAlert({
    api: makeApi({ token, repo }),
    label: config.labels.alert,
    kind: args.kind,
    title: args.title,
    body: fs.readFileSync(args.bodyFile, "utf8").trim(),
    runUrl,
  });
  console.log(`${created ? "Issue を作りました" : "開いている Issue にコメントを足しました"}: #${issue}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`知らせの Issue を書けませんでした: ${error.message}`);
    process.exit(1);
  });
}
