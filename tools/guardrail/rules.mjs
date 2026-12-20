// 自動マージの安全柵の判定規則（入出力なし・純粋な関数だけ）。
//
// GitHub から集めた変更一覧と中身は tools/guardrail/check-pr.mjs が渡す。ここは判定だけを行い、
// どこへも書き込まない。規則としきい値は tools/guardrail/config.json にある。
// 説明は docs/deploy-policy.md の「自動マージの安全柵」。
//
// 迷ったら止める向きに倒す。誤って止めても Kou が kou-approved を付ければ通せるが、
// 見逃して自動マージ・本番反映されたものは戻すのに手間がかかるため。

import path from "node:path";

export const RULE_LABELS = {
  workflow: "ワークフロー・CI・安全柵",
  secrets: "シークレット・認証",
  deletion: "大きな削除・破壊的な削除",
  external: "外部への送信・購入",
  review: "コード変更のレビュー",
  unknown: "判定できない",
};

const globCache = new Map();

/** `**`・`*`・`?` だけを持つ簡単なグロブを正規表現にする。 */
export function globToRegExp(glob, { caseInsensitive = false } = {}) {
  const key = `${caseInsensitive ? "i" : "s"}:${glob}`;
  if (globCache.has(key)) return globCache.get(key);
  let out = "";
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i];
    if (ch === "*") {
      if (glob[i + 1] === "*") {
        if (glob[i + 2] === "/") {
          out += "(?:.*/)?";
          i += 2;
        } else {
          out += ".*";
          i += 1;
        }
      } else {
        out += "[^/]*";
      }
    } else if (ch === "?") {
      out += "[^/]";
    } else {
      out += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  const re = new RegExp(`^${out}$`, caseInsensitive ? "i" : "");
  globCache.set(key, re);
  return re;
}

export function matchesAny(file, globs, options) {
  return (globs || []).some((glob) => globToRegExp(glob, options).test(file));
}

/** パッチ（unified diff）から足された行だけを取り出す。 */
export function addedLinesFromPatch(patch) {
  if (typeof patch !== "string") return null;
  return patch
    .split("\n")
    .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
    .map((line) => line.slice(1));
}

/** パッチが無いとき（大きすぎる差分）に、前後の中身から「後にだけある行」を出す。 */
export function addedLinesFromContents(baseText, headText) {
  const remaining = new Map();
  for (const line of (baseText ?? "").split("\n")) {
    remaining.set(line, (remaining.get(line) || 0) + 1);
  }
  const added = [];
  for (const line of (headText ?? "").split("\n")) {
    const n = remaining.get(line) || 0;
    if (n > 0) remaining.set(line, n - 1);
    else added.push(line);
  }
  return added;
}

export function isBinary(file, config) {
  const ext = path.posix.extname(file).toLowerCase();
  return (config.binary_extensions || []).includes(ext);
}

/** 削除・名前変更（元の名前が消える）を「消えたパス」として返す。 */
export function removedPaths(files) {
  const out = [];
  for (const f of files) {
    if (f.status === "removed") out.push(f.filename);
    else if (f.status === "renamed" && f.previous_filename) out.push(f.previous_filename);
  }
  return out;
}

/** 変更に関わるすべてのパス（名前変更は前後の両方）。 */
function touchedPaths(f) {
  const paths = [f.filename];
  if (f.previous_filename && f.previous_filename !== f.filename) paths.push(f.previous_filename);
  return paths;
}

// トークンらしき文字列。誤検知より見逃しを避ける。
const TOKEN_PATTERNS = [
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, "GitHub のトークン"],
  [/\bgithub_pat_[A-Za-z0-9_]{40,}/, "GitHub のトークン"],
  [/\bAKIA[0-9A-Z]{16}\b/, "AWS のアクセスキー"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, "Google の API キー"],
  [/\b[sr]k_(live|test)_[0-9A-Za-z]{16,}/, "Stripe のキー"],
  [/\bxox[abprs]-[0-9A-Za-z-]{10,}/, "Slack のトークン"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "秘密鍵"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, "JWT"],
];

const SECRETS_REF = /\bsecrets\.[A-Za-z_][A-Za-z0-9_]*/;
const PERMISSION_WIDEN = [
  /^\s*permissions\s*:\s*write-all\b/,
  /^\s*permissions\s*:\s*\{[^}]*\bwrite\b/,
  /^\s*[a-z-]+\s*:\s*write\s*(#.*)?$/,
];

// 外部への送信。api.github.com 宛ては除く。
const EXTERNAL_PATTERNS = [
  [/\bcurl\b.*(\s-X\s*(POST|PUT|PATCH|DELETE)\b|--request\s+(POST|PUT|PATCH|DELETE)\b|\s-d\s|\s--data\b|\s--data-\w+|\s-F\s|\s--form\b|\s--upload-file\b|\s-T\s)/i, "curl での送信"],
  [/\bmethod\s*[:=]\s*['"`](POST|PUT|PATCH|DELETE)['"`]/i, "fetch などでの送信（POST 等）"],
  [/\.open\s*\(\s*['"`](POST|PUT|PATCH|DELETE)['"`]/i, "XMLHttpRequest での送信"],
  [/<form\b[^>]*\bmethod\s*=\s*['"]?post\b/i, "フォームの POST 送信"],
  [/\bsendBeacon\s*\(/, "sendBeacon での送信"],
  [/\b(requests|httpx|session|aiohttp)\s*\.\s*(post|put|patch|delete)\s*\(/i, "Python からの送信"],
  [/\b(smtp|smtplib|sendmail|nodemailer)\b/i, "メールの送信"],
  [/(api\.twitter\.com|upload\.twitter\.com|api\.x\.com|graph\.facebook\.com|graph\.instagram\.com|api\.line\.me|notify-api\.line\.me|hooks\.slack\.com|slack\.com\/api\/|discord(app)?\.com\/api\/webhooks|api\.bsky\.app|bsky\.social\/xrpc)/i, "SNS・通知サービスの API"],
  [/(api\.stripe\.com|checkout\.stripe\.com|js\.stripe\.com|api(-m)?\.paypal\.com|api\.pay\.jp|squareup\.com\/v2)/i, "決済サービスの API"],
];

function scanContent(f, lines, config, reasons) {
  const file = f.filename;
  const ext = path.posix.extname(file).toLowerCase();
  const isYaml = ext === ".yml" || ext === ".yaml";
  const scanExternal = (config.rules.external.scan_extensions || []).includes(ext);
  const add = (rule, detail) => reasons.push({ rule, file, detail });
  let secretRef = false;
  let token = false;
  let perm = false;
  const externalSeen = new Set();
  for (const line of lines) {
    if (!secretRef && SECRETS_REF.test(line)) {
      secretRef = true;
      add("secrets", "シークレットの参照（secrets.*）が足されている");
    }
    if (!token) {
      const hit = TOKEN_PATTERNS.find(([re]) => re.test(line));
      if (hit) {
        token = true;
        add("secrets", `トークンらしき文字列（${hit[1]}）が足されている`);
      }
    }
    if (isYaml && !perm && PERMISSION_WIDEN.some((re) => re.test(line))) {
      perm = true;
      add("secrets", "permissions に書き込み権限が足されている");
    }
    if (scanExternal && !/api\.github\.com/i.test(line)) {
      for (const [re, what] of EXTERNAL_PATTERNS) {
        if (!externalSeen.has(what) && re.test(line)) {
          externalSeen.add(what);
          add("external", `${what}が足されている`);
        }
      }
    }
  }
}

/** JSON の配列の要素数を数える。最上位が配列ならそれ、オブジェクトなら直下の配列ごと。 */
export function arrayCounts(value) {
  if (Array.isArray(value)) return { "(全体)": value.length };
  const counts = {};
  if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (Array.isArray(v)) counts[key] = v.length;
    }
  }
  return counts;
}

function checkJsonShrink(file, pair, config, reasons) {
  const { ratio, min_base_items: minBase } = config.json_shrink;
  let base;
  let head;
  try {
    base = JSON.parse(pair.base);
    head = JSON.parse(pair.head);
  } catch (error) {
    reasons.push({ rule: "deletion", file, detail: `JSON を読めない（${error.message}）` });
    return;
  }
  const before = arrayCounts(base);
  const after = arrayCounts(head);
  for (const [key, n] of Object.entries(before)) {
    if (n < minBase) continue;
    const m = after[key] ?? 0;
    if (n - m >= n * ratio) {
      reasons.push({
        rule: "deletion",
        file,
        detail: `${key} の件数が ${n} → ${m} に減った（${Math.round(ratio * 100)}% 以上）`,
      });
    }
  }
}

function checkPackageScripts(pair, config, reasons) {
  const file = "package.json";
  if (pair.base == null || pair.head == null) {
    reasons.push({ rule: "workflow", file, detail: "package.json が追加または削除された" });
    return;
  }
  let base;
  let head;
  try {
    base = JSON.parse(pair.base).scripts || {};
    head = JSON.parse(pair.head).scripts || {};
  } catch (error) {
    reasons.push({ rule: "workflow", file, detail: `package.json を読めない（${error.message}）` });
    return;
  }
  const globs = config.rules.workflow.package_scripts;
  // 検証を足すだけ（`&&` でつないだ元のコマンドがすべて残っている）なら弱めていない。
  // 元のコマンドが1つでも消えた・書き換わった・スクリプトごと消えたときに止める。
  const weakened = Object.keys(base)
    .filter((name) => matchesAny(name, globs))
    .filter((name) => {
      if (typeof head[name] !== "string") return true;
      const after = new Set(splitCommands(head[name]));
      return splitCommands(base[name]).some((cmd) => !after.has(cmd));
    });
  if (weakened.length > 0) {
    reasons.push({
      rule: "workflow",
      file,
      detail: `検証スクリプトのコマンドが消えた・書き換わった: ${weakened.join(", ")}`,
    });
  }
}

export function splitCommands(script) {
  return String(script)
    .split("&&")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * 判定する。
 * @param {object} input
 * @param {object} input.config            tools/guardrail/config.json
 * @param {Array|null} input.files         GitHub の pulls/{n}/files の形。各要素に addedLines（文字列配列、取れないなら null）を足したもの
 * @param {string|null} [input.filesError] 変更一覧が取れなかった理由
 * @param {object} [input.packageJson]     package.json が変わったときの { base, head }（文字列。無ければ null）
 * @param {object} [input.jsonPairs]       件数を見る JSON の { [path]: { base, head } }
 * @param {Array}  [input.contentErrors]   中身を読めなかったファイル [{ file, detail }]
 * @returns {{ ok: boolean, reasons: Array<{rule:string,label:string,file:string,detail:string}> }}
 */
export function judge(input) {
  const { config } = input;
  const reasons = [];
  if (input.filesError || !Array.isArray(input.files)) {
    reasons.push({
      rule: "unknown",
      file: "-",
      detail: `変更ファイルの一覧を取れない（${input.filesError || "不明"}）`,
    });
    return finish(reasons);
  }
  const files = input.files;
  if (files.length >= config.max_files) {
    reasons.push({ rule: "unknown", file: "-", detail: `変更ファイルが多すぎて全部を読めない（${files.length} 件）` });
  }
  for (const e of input.contentErrors || []) {
    reasons.push({ rule: "unknown", file: e.file, detail: e.detail });
  }

  const w = config.rules.workflow;
  const s = config.rules.secrets;
  const d = config.rules.deletion;

  for (const f of files) {
    const paths = touchedPaths(f);
    if (paths.some((p) => matchesAny(p, w.any_change))) {
      reasons.push({ rule: "workflow", file: f.filename, detail: "ワークフロー・安全柵のファイルが変わった" });
    }
    if (
      paths.some((p) => matchesAny(path.posix.basename(p), s.any_change_basename, { caseInsensitive: true })) ||
      paths.some((p) => matchesAny(p, s.any_change))
    ) {
      reasons.push({ rule: "secrets", file: f.filename, detail: "認証情報・設定のファイルが変わった" });
    }
    if (f.status !== "removed" && !isBinary(f.filename, config)) {
      if (Array.isArray(f.addedLines)) scanContent(f, f.addedLines, config, reasons);
      else if (!(input.contentErrors || []).some((e) => e.file === f.filename)) {
        reasons.push({ rule: "unknown", file: f.filename, detail: "足された行を読めない" });
      }
    }
  }

  const removed = removedPaths(files);
  for (const p of removed) {
    if (matchesAny(p, w.delete_only)) {
      reasons.push({ rule: "workflow", file: p, detail: "検証スクリプトが消えた（名前変更を含む）" });
    }
    if (matchesAny(p, d.delete_or_rename)) {
      reasons.push({ rule: "deletion", file: p, detail: "ファイルが消えた（名前変更は削除として扱う）" });
    }
  }
  if (removed.length >= config.max_deleted_files) {
    reasons.push({
      rule: "deletion",
      file: "-",
      detail: `削除・名前変更が ${removed.length} 件（${config.max_deleted_files} 件以上）`,
    });
  }

  checkCodeReview(files, config, reasons);
  if (input.packageJson) checkPackageScripts(input.packageJson, config, reasons);
  for (const [file, pair] of Object.entries(input.jsonPairs || {})) {
    checkJsonShrink(file, pair, config, reasons);
  }
  const code = files.filter((f) => !isDataFile(f, config));
  return {
    ...finish(reasons),
    scope: {
      dataOnly: code.length === 0,
      codeFiles: code.length,
      codeLines: code.reduce((sum, f) => sum + (f.additions || 0) + (f.deletions || 0), 0),
    },
  };
}

function finish(reasons) {
  const seen = new Set();
  const unique = [];
  for (const r of reasons) {
    const key = `${r.rule}|${r.file}|${r.detail}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ ...r, label: RULE_LABELS[r.rule] || r.rule });
  }
  return { ok: unique.length === 0, reasons: unique };
}

/** パッチから消された行を取り出す。 */
export function removedLinesFromPatch(patch) {
  if (typeof patch !== "string") return null;
  return patch
    .split("\n")
    .filter((line) => line.startsWith("-") && !line.startsWith("---"))
    .map((line) => line.slice(1));
}

/**
 * 版数（?v=xxxxxxxx）だけが変わったファイルか。取り込みで JSON が変わると、それを読む JS と HTML の
 * 版数も連鎖して変わる（docs/deploy-policy.md の「キャッシュ対策」）。版数を伏せたときに、消えた行と
 * 足された行がまったく同じならコードは変わっていない。パッチが無ければ「版数だけ」とはみなさない。
 */
export function isVersionOnlyChange(f, config) {
  if (f.status !== "modified") return false;
  const added = addedLinesFromPatch(f.patch);
  const removed = removedLinesFromPatch(f.patch);
  if (!added || !removed || added.length === 0 || added.length !== removed.length) return false;
  const re = new RegExp(config.data_only.version_query, "g");
  const norm = (lines) => lines.map((l) => l.replace(re, "?v=")).sort();
  const a = norm(added);
  const r = norm(removed);
  return a.every((line, i) => line === r[i]);
}

/** データだけの変更か（データの置き場所、または版数だけの変更）。 */
export function isDataFile(f, config) {
  const paths = touchedPaths(f);
  if (paths.every((p) => matchesAny(p, config.data_only.paths))) return true;
  return isVersionOnlyChange(f, config);
}

/**
 * データ以外（コード・文書）の変更の規模を見る。中身がデータだけの PR は自動マージの対象。
 * コード変更は、mode が small なら上限以内のときだけ通し、always なら常に止める。
 * AI の評価は使わない（決まった手段だけで判定する）。
 */
function checkCodeReview(files, config, reasons) {
  const { mode, max_files: maxFiles, max_lines: maxLines } = config.code_review;
  const code = files.filter((f) => !isDataFile(f, config));
  if (code.length === 0) return;
  const lines = code.reduce((sum, f) => sum + (f.additions || 0) + (f.deletions || 0), 0);
  if (mode === "always") {
    reasons.push({ rule: "review", file: "-", detail: `データ以外の変更が ${code.length} ファイル・${lines} 行ある（コード変更は常に Kou のレビュー）` });
    return;
  }
  if (code.length > maxFiles || lines > maxLines) {
    reasons.push({
      rule: "review",
      file: "-",
      detail: `データ以外の変更が ${code.length} ファイル・${lines} 行（上限 ${maxFiles} ファイル・${maxLines} 行を超えたので Kou のレビュー）`,
    });
  }
}

/** 変更ファイルのうち、件数を見る JSON（変更・名前変更で中身があるもの）。 */
export function jsonShrinkTargets(files, config) {
  return files
    .filter((f) => f.status !== "removed" && f.status !== "added")
    .filter((f) => matchesAny(f.filename, config.json_shrink.paths));
}

/** PR へのコメント（Markdown）。 */
export function renderReasons(result) {
  const scope = result.scope
    ? result.scope.dataOnly
      ? "中身はデータだけです。"
      : `データ以外の変更: ${result.scope.codeFiles} ファイル・${result.scope.codeLines} 行。`
    : "";
  if (result.ok) return `安全柵に当たる変更はありません。${scope}`;
  const lines = ["| 規則 | ファイル | 内容 |", "| --- | --- | --- |"];
  for (const r of result.reasons) {
    const file = r.file === "-" ? "-" : `\`${r.file.replace(/`/g, "")}\``;
    lines.push(`| ${r.label} | ${file} | ${r.detail.replace(/\|/g, "／")} |`);
  }
  if (scope) lines.push("", scope);
  return lines.join("\n");
}
