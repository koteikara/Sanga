#!/usr/bin/env node
// 外部の GitHub Actions がタグではなくコミットハッシュ（40桁）で固定されているかを確かめる。
//
//   node tools/guardrail/check-pinned-actions.mjs [ワークフローのフォルダ]
//
// タグ（@v7 など）は持ち主が付け替えられるので、知らないうちに別の中身が動くことがある。
// 例外は tools/guardrail/config.json の pinned_actions.allow に、理由と一緒に書く。
// 同じフォルダのワークフロー（uses: ./.github/workflows/...）は対象外。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** ワークフローの本文から、固定されていない uses を返す。 */
export function unpinnedUses(text, allow = {}) {
  const out = [];
  text.split("\n").forEach((line, i) => {
    const m = line.match(/^\s*(?:-\s*)?uses:\s*['"]?([^'"\s#]+)/);
    if (!m) return;
    const ref = m[1];
    if (ref.startsWith("./") || ref.startsWith("docker://")) return;
    if (/@[0-9a-f]{40}$/.test(ref)) return;
    if (Object.prototype.hasOwnProperty.call(allow, ref)) return;
    out.push({ line: i + 1, ref });
  });
  return out;
}

function main() {
  const dir = process.argv[2] || ".github/workflows";
  const config = JSON.parse(fs.readFileSync(path.join(HERE, "config.json"), "utf8"));
  const allow = (config.pinned_actions && config.pinned_actions.allow) || {};
  let bad = 0;
  for (const name of fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort()) {
    for (const u of unpinnedUses(fs.readFileSync(path.join(dir, name), "utf8"), allow)) {
      console.error(`${dir}/${name}:${u.line}: ${u.ref} をコミットハッシュで固定してください`);
      bad += 1;
    }
  }
  if (bad > 0) process.exit(1);
  console.log(`外部の Action はすべてコミットハッシュで固定されています（例外 ${Object.keys(allow).length} 件）。`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
