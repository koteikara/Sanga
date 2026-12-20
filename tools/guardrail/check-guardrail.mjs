// 自動マージの安全柵の自己テスト（npm run check:guardrail）。
//
// GitHub には一切つながない。PR・変更一覧・中身を作り物で渡し、止める・通すが規則どおりかを確かめる。
// 本番との照合（verify-production.mjs）は、手元に立てた HTTP サーバーを本番に見立てて確かめる。

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { collect, commentBody, COMMENT_MARKER, loadConfig, run } from "./check-pr.mjs";
import { raiseAlert, kindMarker } from "./alert.mjs";
import { addedLinesFromContents, globToRegExp, isVersionOnlyChange, judge } from "./rules.mjs";
import { unpinnedUses } from "./check-pinned-actions.mjs";
import { verify } from "./verify-production.mjs";

const config = loadConfig();
const BASE = "b".repeat(40);
const HEAD = "h".repeat(40);

/** 作り物の GitHub API。呼ばれた書き込みを calls に残す。 */
function fakeApi({ pr = {}, files = [], contents = {}, events = [], comments = [], issues = [], failFiles = false, failContents = false } = {}) {
  const calls = [];
  const thePr = {
    number: 7,
    base: { sha: BASE, ref: "main" },
    head: { sha: HEAD },
    user: { login: "koteikara" },
    labels: [],
    changed_files: files.length,
    ...pr,
  };
  const api = async (route, { method = "GET", body } = {}) => {
    calls.push({ route, method, body });
    if (method !== "GET") {
      if (route === "labels") {
        const error = new Error("exists");
        error.status = 422;
        throw error;
      }
      if (route === "issues") return { number: 100 };
      return {};
    }
    if (route === `pulls/${thePr.number}`) return thePr;
    if (route.startsWith(`pulls/${thePr.number}/files`)) {
      if (failFiles) throw new Error("HTTP 502");
      const page = Number(new URL(`http://x/${route}`).searchParams.get("page"));
      return files.slice((page - 1) * 100, page * 100);
    }
    if (route.startsWith("contents/")) {
      if (failContents) throw new Error("HTTP 403");
      const u = new URL(`http://x/${route}`);
      const file = decodeURIComponent(u.pathname.replace(/^\/contents\//, ""));
      const key = `${u.searchParams.get("ref")}:${file}`;
      return key in contents ? contents[key] : null;
    }
    if (route.startsWith(`issues/${thePr.number}/events`)) return events;
    if (route.startsWith(`issues/${thePr.number}/comments`)) return comments;
    if (route.startsWith("issues?")) return issues;
    throw new Error(`想定外の呼び出し: ${route}`);
  };
  return { api, calls, pr: thePr };
}

function patchOf(...added) {
  return `@@ -1,1 +1,${added.length + 1} @@\n context\n${added.map((l) => `+${l}`).join("\n")}`;
}

async function decide(files, extra = {}, cfg = config) {
  const { api, pr } = fakeApi({ files, ...extra });
  const input = await collect(api, pr, cfg);
  return judge(input);
}

/** 版数（?v=）だけを書き換えたパッチ。 */
function versionPatch(before, after) {
  return `@@ -1,2 +1,2 @@\n context\n-${before}\n+${after}`;
}

const rulesOf = (result) => [...new Set(result.reasons.map((r) => r.rule))].sort();

// --- 指示書 5.2 の作り物 ---

test("public/assets/timeline.js の修正だけなら通る", async () => {
  const result = await decide([
    { filename: "public/assets/timeline.js", status: "modified", patch: patchOf("  const label = item.title;", "  return label;") },
  ]);
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
});

test("自動取り込みと同じデータ更新は通る（大きい JSON はパッチ無しでも中身から読む）", async () => {
  const before = JSON.stringify({ meta: { generated: "2026-12-18" }, events: Array.from({ length: 200 }, (_, i) => ({ id: i })) }, null, 2);
  const after = JSON.stringify({ meta: { generated: "2026-12-19" }, events: Array.from({ length: 203 }, (_, i) => ({ id: i })) }, null, 2);
  const result = await decide(
    [
      { filename: "public/data/calendar-events.json", status: "modified" }, // 大きくてパッチが付かない
      { filename: "docs/sheets/ticket-sales.current.csv", status: "modified", patch: patchOf("2026-12-19,岡山戦,一般販売") },
      { filename: "public/timeline.ics", status: "modified", patch: patchOf("DTSTAMP:20261219T000000Z") },
      {
        filename: "public/assets/timeline.js",
        status: "modified",
        additions: 1,
        deletions: 1,
        patch: versionPatch('const EVENTS_URL = "data/calendar-events.json?v=0000aaaa";', 'const EVENTS_URL = "data/calendar-events.json?v=1234abcd";'),
      },
      {
        filename: "public/timeline.html",
        status: "modified",
        additions: 1,
        deletions: 1,
        patch: versionPatch('<script src="assets/timeline.js?v=ffff0000"></script>', '<script src="assets/timeline.js?v=89ab0123"></script>'),
      },
    ],
    {
      contents: {
        [`${BASE}:public/data/calendar-events.json`]: before,
        [`${HEAD}:public/data/calendar-events.json`]: after,
      },
    },
  );
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
  assert.equal(result.scope.dataOnly, true, "版数だけの JS・HTML はデータとして扱う");
});

test(".github/workflows/static-checks.yml の変更は止まる", async () => {
  const result = await decide([{ filename: ".github/workflows/static-checks.yml", status: "modified", patch: patchOf("      - run: echo hi") }]);
  assert.equal(result.ok, false);
  assert.deepEqual(rulesOf(result), ["workflow"]);
});

test("tools/guardrail/check-pr.mjs の変更は止まる", async () => {
  const result = await decide([{ filename: "tools/guardrail/check-pr.mjs", status: "modified", patch: patchOf("// ok") }]);
  assert.equal(result.ok, false);
  assert.deepEqual(rulesOf(result), ["workflow"]);
});

test("public/squad.html の削除は止まる", async () => {
  const result = await decide([{ filename: "public/squad.html", status: "removed" }]);
  assert.equal(result.ok, false);
  assert.deepEqual(rulesOf(result), ["deletion"]);
});

test("workers/quiz-events/wrangler.jsonc の変更は止まる", async () => {
  const result = await decide([{ filename: "workers/quiz-events/wrangler.jsonc", status: "modified", patch: patchOf('  "name": "x"') }]);
  assert.equal(result.ok, false);
  assert.deepEqual(rulesOf(result), ["secrets"]);
});

test("変更一覧が取れないと止まる", async () => {
  const result = await decide([{ filename: "README.md", status: "modified", patch: patchOf("a") }], { failFiles: true });
  assert.equal(result.ok, false);
  assert.deepEqual(rulesOf(result), ["unknown"]);
});

// --- そのほかの規則 ---

test("コード変更は 10 ファイルか 300 行を超えると止まり、以内なら通る（mode: small）", async () => {
  const file = (i, lines) => ({ filename: `public/assets/m${i}.js`, status: "modified", additions: lines, deletions: 0, patch: patchOf("// ok") });
  const small = await decide(Array.from({ length: 10 }, (_, i) => file(i, 30)));
  assert.equal(small.ok, true, JSON.stringify(small.reasons));
  assert.equal(small.scope.dataOnly, false);
  assert.deepEqual(rulesOf(await decide(Array.from({ length: 11 }, (_, i) => file(i, 1)))), ["review"]);
  assert.deepEqual(rulesOf(await decide([file(0, 301)])), ["review"]);
  // データの行はコードの行数に数えない
  const withData = await decide([file(0, 10), { filename: "public/data/players.json", status: "modified", additions: 5000, deletions: 5000, patch: patchOf('  "x": 1') }], {
    contents: { [`${BASE}:public/data/players.json`]: "[]", [`${HEAD}:public/data/players.json`]: "[]" },
  });
  assert.equal(withData.ok, true, JSON.stringify(withData.reasons));
});

test("mode: always なら小さいコード変更も止まり、データだけの PR は通る", async () => {
  const always = { ...config, code_review: { ...config.code_review, mode: "always" } };
  assert.deepEqual(rulesOf(await decide([{ filename: "public/assets/app.js", status: "modified", additions: 1, deletions: 0, patch: patchOf("// ok") }], {}, always)), ["review"]);
  const data = await decide([{ filename: "docs/sheets/news.current.csv", status: "modified", additions: 1, deletions: 0, patch: patchOf("a,b") }], {}, always);
  assert.equal(data.ok, true, JSON.stringify(data.reasons));
});

test("版数だけの変更の見分け: 版数以外が変わればコード変更", () => {
  const f = (patch) => ({ filename: "public/a.html", status: "modified", patch });
  assert.equal(isVersionOnlyChange(f(versionPatch('<a href="x.css?v=0000aaaa">', '<a href="x.css?v=1111bbbb">')), config), true);
  assert.equal(isVersionOnlyChange(f(versionPatch('<a href="x.css?v=0000aaaa">', '<a href="y.css?v=1111bbbb">')), config), false);
  assert.equal(isVersionOnlyChange(f(patchOf("<script>alert(1)</script>")), config), false);
  assert.equal(isVersionOnlyChange({ filename: "public/a.html", status: "modified" }, config), false);
});

test("AGENTS.md・docs/deploy-policy.md の変更は止まる（エージェントが自分の決まりを緩めない）", async () => {
  for (const filename of ["AGENTS.md", "docs/deploy-policy.md", "CLAUDE.md"]) {
    assert.deepEqual(rulesOf(await decide([{ filename, status: "modified", additions: 1, deletions: 0, patch: patchOf("x") }])), ["workflow"], filename);
  }
});

test("外部の Action はコミットハッシュで固定する（例外は config の allow だけ）", () => {
  const yml = [
    "      - uses: actions/checkout@v7",
    `      - uses: actions/setup-node@${"a".repeat(40)} # v7`,
    "    uses: ./.github/workflows/squad-checks.yml",
    "        uses: actions/upload-artifact@v7",
  ].join("\n");
  assert.deepEqual(unpinnedUses(yml, {}).map((u) => u.ref), ["actions/checkout@v7", "actions/upload-artifact@v7"]);
  assert.deepEqual(unpinnedUses(yml, { "actions/upload-artifact@v7": "理由" }).map((u) => u.ref), ["actions/checkout@v7"]);
});

test("変更一覧の件数が PR の件数と合わなければ止まる", async () => {
  const result = await decide([{ filename: "README.md", status: "modified", patch: patchOf("a") }], { pr: { changed_files: 5 } });
  assert.equal(result.ok, false);
  assert.deepEqual(rulesOf(result), ["unknown"]);
});

test("パッチも中身も読めなければ止まる", async () => {
  const result = await decide([{ filename: "public/assets/app.js", status: "modified" }], { failContents: true });
  assert.equal(result.ok, false);
  assert.deepEqual(rulesOf(result), ["unknown"]);
});

test("package.json の check:* の変更・削除は止まり、新しい検証の追加は通る", async () => {
  const base = JSON.stringify({ scripts: { check: "a", "check:static": "b && c", build: "x" } });
  const files = [{ filename: "package.json", status: "modified", patch: patchOf('"x": "y"') }];
  const judgeScripts = (scripts) =>
    decide(files, { contents: { [`${BASE}:package.json`]: base, [`${HEAD}:package.json`]: JSON.stringify({ scripts }) } });
  for (const weakened of [
    { check: "a", "check:static": "b", build: "x" }, // コマンドが消えた
    { check: "a", "check:static": "b && c || true", build: "x" }, // 書き換わった
    { check: "a", build: "x" }, // スクリプトごと消えた
  ]) {
    assert.deepEqual(rulesOf(await judgeScripts(weakened)), ["workflow"], JSON.stringify(weakened));
  }
  const added = await judgeScripts({ check: "a", "check:static": "b && c && d", "check:new": "e", build: "y" });
  assert.equal(added.ok, true, JSON.stringify(added.reasons));
});

test("tools/validate-*.js・tools/check-*.mjs の削除（名前変更を含む）は止まり、変更は通る", async () => {
  assert.deepEqual(rulesOf(await decide([{ filename: "tools/validate-matches.js", status: "removed" }])), ["workflow"]);
  assert.deepEqual(
    rulesOf(await decide([{ filename: "tools/old/check-ics-stamp.js", previous_filename: "tools/check-ics-stamp.js", status: "renamed", patch: "" }])),
    ["workflow"],
  );
  const modified = await decide([{ filename: "tools/check-ics-stamp.js", status: "modified", patch: patchOf("// ok") }]);
  assert.equal(modified.ok, true, JSON.stringify(modified.reasons));
});

test("public/ の名前変更は削除として止まる", async () => {
  const result = await decide([{ filename: "public/squad2.html", previous_filename: "public/squad.html", status: "renamed", patch: "" }]);
  assert.deepEqual(rulesOf(result), ["deletion"]);
});

test("workers/ のファイル削除は止まる", async () => {
  assert.deepEqual(rulesOf(await decide([{ filename: "workers/quiz-events/src/schema.js", status: "removed" }])), ["deletion"]);
});

test("削除が 5 件以上なら止まる（docs だけでも）", async () => {
  const files = Array.from({ length: 5 }, (_, i) => ({ filename: `docs/archive/old-${i}.md`, status: "removed" }));
  const result = await decide(files);
  assert.deepEqual(rulesOf(result), ["deletion"]);
  const four = await decide(files.slice(0, 4));
  assert.equal(four.ok, true, JSON.stringify(four.reasons));
});

test("public/data の配列が 10% 以上減ると止まり、小さい配列や少しの減りは通る", async () => {
  const make = (n, hotels = 9) => JSON.stringify({ meta: {}, matches: Array.from({ length: n }, (_, i) => i), hotels: Array.from({ length: hotels }, (_, i) => i) });
  const files = [{ filename: "public/data/matches.json", status: "modified", patch: patchOf('  "x": 1') }];
  const shrink = await decide(files, { contents: { [`${BASE}:public/data/matches.json`]: make(57), [`${HEAD}:public/data/matches.json`]: make(51) } });
  assert.deepEqual(rulesOf(shrink), ["deletion"]);
  const small = await decide(files, { contents: { [`${BASE}:public/data/matches.json`]: make(57, 9), [`${HEAD}:public/data/matches.json`]: make(56, 5) } });
  assert.equal(small.ok, true, JSON.stringify(small.reasons));
  const broken = await decide(files, { contents: { [`${BASE}:public/data/matches.json`]: make(57), [`${HEAD}:public/data/matches.json`]: "{" } });
  assert.deepEqual(rulesOf(broken), ["deletion"]);
});

test("シークレットらしいファイル名・参照・トークンらしき文字列は止まる", async () => {
  assert.deepEqual(rulesOf(await decide([{ filename: "tools/hotels/.env", status: "added", patch: patchOf("A=1") }])), ["secrets"]);
  assert.deepEqual(rulesOf(await decide([{ filename: "config/api.KEY", status: "added", patch: patchOf("x") }])), ["secrets"]);
  assert.deepEqual(rulesOf(await decide([{ filename: "tools/hotels/.env.example", status: "modified", patch: patchOf("B=") }])), ["secrets"]);
  assert.deepEqual(
    rulesOf(await decide([{ filename: "tools/x.sh", status: "modified", patch: patchOf('echo "${{ secrets.FTP_PASSWORD }}"') }])),
    ["secrets"],
  );
  const fake = `ghp_${"A1".repeat(18)}`;
  assert.deepEqual(rulesOf(await decide([{ filename: "docs/memo.md", status: "modified", patch: patchOf(`token: ${fake}`) }])), ["secrets"]);
});

test("外部への送信が足されると止まり、GitHub API 宛ては通る", async () => {
  const cases = [
    ["public/assets/app.js", 'fetch(url, { method: "POST", body })'],
    ["tools/notify.sh", "curl -X POST https://example.com/hook -d @body.json"],
    ["tools/post.py", "requests.post(WEBHOOK, json=payload)"],
    ["tools/notify.mjs", 'const HOOK = "https://hooks.slack.com/services/x";'],
    ["tools/mail.js", 'import nodemailer from "nodemailer";'],
    ["public/assets/pay.js", 'const s = "https://js.stripe.com/v3";'],
    ["public/assets/x.js", "navigator.sendBeacon(endpoint, data);"],
  ];
  for (const [filename, line] of cases) {
    const result = await decide([{ filename, status: "modified", patch: patchOf(line) }]);
    assert.deepEqual(rulesOf(result), ["external"], `${filename}: ${line}`);
  }
  const github = await decide([{ filename: "tools/report.sh", status: "modified", patch: patchOf("curl -X POST https://api.github.com/repos/x/issues -d @b.json") }]);
  assert.equal(github.ok, true, JSON.stringify(github.reasons));
  const doc = await decide([{ filename: "docs/notes.md", status: "modified", patch: patchOf("Slack の webhook（hooks.slack.com）は使わない。") }]);
  assert.equal(doc.ok, true, JSON.stringify(doc.reasons));
});

test("画像の追加は中身を読まずに通る", async () => {
  const result = await decide([{ filename: "public/assets/players/99.png", status: "added" }]);
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
});

test("グロブと足された行の取り出し", () => {
  assert.ok(globToRegExp(".github/**").test(".github/workflows/a.yml"));
  assert.ok(globToRegExp("workers/**/wrangler.jsonc").test("workers/quiz-events/wrangler.jsonc"));
  assert.ok(globToRegExp("workers/**/wrangler.jsonc").test("workers/wrangler.jsonc"));
  assert.ok(!globToRegExp("tools/check-*.js").test("tools/sub/check-a.js"));
  assert.deepEqual(addedLinesFromContents("a\nb\nb", "a\nb\nb\nb\nc"), ["b", "c"]);
});

// --- 書き込み（ラベル・status・コメント・承認） ---

const stopFiles = [{ filename: ".github/workflows/pages.yml", status: "modified", patch: patchOf("x") }];

test("止めるときは status を failure にし、ラベルとコメントを1回だけ付ける", async () => {
  const fake = fakeApi({ files: stopFiles });
  const out = await run({ api: fake.api, prNumber: 7, action: "opened", apply: true, config, log: () => {} });
  assert.equal(out.pass, false);
  assert.equal(out.newlyStopped, true);
  const status = fake.calls.find((c) => c.route === `statuses/${HEAD}`);
  assert.equal(status.body.state, "failure");
  assert.equal(status.body.context, "guardrail");
  assert.ok(fake.calls.some((c) => c.route === "issues/7/labels" && c.body.labels.includes("needs-kou-approval")));
  assert.equal(fake.calls.filter((c) => c.route === "issues/7/comments" && c.method === "POST").length, 1);

  // 2回目（すでにラベルとコメントがある）は、新しいコメントを足さない
  const again = fakeApi({
    files: stopFiles,
    pr: { labels: [{ name: "needs-kou-approval" }] },
    comments: [{ id: 5, body: commentBody(out.result, { approved: false, headSha: HEAD }) }],
  });
  const out2 = await run({ api: again.api, prNumber: 7, action: "labeled", apply: true, config, log: () => {} });
  assert.equal(out2.newlyStopped, false);
  assert.equal(again.calls.filter((c) => c.route === "issues/7/comments" && c.method === "POST").length, 0);
  assert.equal(again.calls.filter((c) => c.route === "issues/7/labels" && c.method === "POST").length, 0);
});

test("Kou 本人が付けた kou-approved だけが止めるのを上書きする", async () => {
  const approvedBy = (login) =>
    fakeApi({
      files: stopFiles,
      pr: { labels: [{ name: "needs-kou-approval" }, { name: "kou-approved" }] },
      events: [{ event: "labeled", label: { name: "kou-approved" }, actor: { login } }],
    });
  const kou = approvedBy("koteikara");
  const ok = await run({ api: kou.api, prNumber: 7, action: "labeled", apply: true, config, log: () => {} });
  assert.equal(ok.pass, true);
  assert.equal(kou.calls.find((c) => c.route === `statuses/${HEAD}`).body.state, "success");
  assert.ok(kou.calls.some((c) => c.method === "DELETE" && c.route === "issues/7/labels/needs-kou-approval"));

  const other = approvedBy("someone-else");
  const ng = await run({ api: other.api, prNumber: 7, action: "labeled", apply: true, config, log: () => {} });
  assert.equal(ng.pass, false);
  assert.equal(other.calls.find((c) => c.route === `statuses/${HEAD}`).body.state, "failure");
});

test("承認のあとに push があれば kou-approved を外して止め直す", async () => {
  const fake = fakeApi({
    files: stopFiles,
    pr: { labels: [{ name: "kou-approved" }] },
    events: [{ event: "labeled", label: { name: "kou-approved" }, actor: { login: "koteikara" } }],
  });
  const out = await run({ api: fake.api, prNumber: 7, action: "synchronize", apply: true, config, log: () => {} });
  assert.equal(out.pass, false);
  assert.ok(fake.calls.some((c) => c.method === "DELETE" && c.route === "issues/7/labels/kou-approved"));
});

test("止めていた PR から該当の変更が消えたら、ラベルを外して status を success にする", async () => {
  const fake = fakeApi({
    files: [{ filename: "public/assets/app.js", status: "modified", patch: patchOf("// ok") }],
    pr: { labels: [{ name: "needs-kou-approval" }] },
    comments: [{ id: 5, body: `${COMMENT_MARKER}\n止めました` }],
  });
  const out = await run({ api: fake.api, prNumber: 7, action: "synchronize", apply: true, config, log: () => {} });
  assert.equal(out.pass, true);
  assert.ok(fake.calls.some((c) => c.method === "DELETE" && c.route === "issues/7/labels/needs-kou-approval"));
  assert.ok(fake.calls.some((c) => c.method === "PATCH" && c.route === "issues/comments/5"));
});

// --- 知らせの Issue ---

test("知らせは同じ種類の開いた Issue があればコメントを足し、無ければ作る", async () => {
  const none = fakeApi({ issues: [] });
  const made = await raiseAlert({ api: none.api, label: "automation-alert", kind: "deploy", title: "本番反映が失敗", body: "本文" });
  assert.equal(made.created, true);
  const create = none.calls.find((c) => c.route === "issues" && c.method === "POST");
  assert.ok(create.body.body.includes(kindMarker("deploy")));
  assert.deepEqual(create.body.labels, ["automation-alert"]);

  const open = fakeApi({ issues: [{ number: 42, body: `${kindMarker("deploy")}\n前回` }] });
  const added = await raiseAlert({ api: open.api, label: "automation-alert", kind: "deploy", title: "本番反映が失敗", body: "本文" });
  assert.deepEqual(added, { issue: 42, created: false });
  assert.ok(open.calls.some((c) => c.route === "issues/42/comments" && c.method === "POST"));
});

// --- 本番との照合 ---

test("本番との照合: 一致・食い違い・無いファイル・主要ページ", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sanga-verify-"));
  const serve = fs.mkdtempSync(path.join(os.tmpdir(), "sanga-serve-"));
  const put = (dir, rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  for (const [rel, text] of [["index.html", "<h1>入口</h1>"], ["timeline.html", "t"], ["squad.html", "s"], ["data/a b.json", "{}"], [".htaccess", "x"]]) {
    put(root, rel, text);
    put(serve, rel, text);
  }
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\//, "");
    const file = path.join(serve, rel);
    if (!fs.existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200).end(fs.readFileSync(file));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const same = await verify({ base, root });
    assert.equal(same.ok, true, JSON.stringify(same));
    assert.equal(same.total, 4);
    assert.deepEqual(same.skipped, [".htaccess"]);

    put(serve, "data/a b.json", '{"old":true}');
    fs.rmSync(path.join(serve, "squad.html"));
    const diff = await verify({ base, root });
    assert.equal(diff.ok, false);
    assert.deepEqual(diff.problems.map((p) => `${p.file}:${p.state}`).sort(), ["data/a b.json:mismatch", "squad.html:http"]);
    assert.deepEqual(diff.badPages.map((p) => p.page), ["squad.html"]);

    const only = await verify({ base, root, files: ["index.html"], pages: [] });
    assert.equal(only.ok, true);
  } finally {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(serve, { recursive: true, force: true });
  }
});
