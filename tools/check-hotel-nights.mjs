// ホテル候補の宿泊日の判定（public/assets/hotel-nights.js）と、アウェイ遠征ガイドの生成物を確かめる。
// 試合日が動いた・未定になった試合で、古い日付の宿が「前泊」「当日泊」として出ないこと（2026-12-11）。
// 使い方: node --test-reporter=spec tools/check-hotel-nights.mjs（npm run check:away から呼ぶ）

import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const nights = require(path.join(repoRoot, "public", "assets", "hotel-nights.js"));
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(repoRoot, rel), "utf8"));

test("試合日は確定日、無ければ候補日の早いほう、どちらも無ければ空", () => {
  assert.equal(nights.matchDay({ match_date: "2027-02-24", date_candidates: [] }), "2027-02-24");
  assert.equal(nights.matchDay({ match_date: "", date_candidates: ["2027-03-13", "2027-03-14"] }), "2027-03-13");
  assert.equal(nights.matchDay({ match_date: "", date_candidates: [] }), "");
  assert.equal(nights.matchDay({}), "");
  assert.equal(nights.expectedNights({ match_date: "", date_candidates: [] }), null);
});

test("前泊は前日、当日泊は試合日（月またぎ・年またぎ・うるう年）", () => {
  assert.deepEqual(nights.expectedNights({ match_date: "2027-03-01" }), { before: "2027-02-28", same: "2027-03-01" });
  assert.deepEqual(nights.expectedNights({ match_date: "2028-03-01" }), { before: "2028-02-29", same: "2028-03-01" });
  assert.deepEqual(nights.expectedNights({ match_date: "2027-01-01" }), { before: "2026-12-31", same: "2027-01-01" });
});

test("宿泊日が日程と合うときだけ載せる", () => {
  const moved = { match_date: "2027-02-24", date_candidates: [] };
  assert.equal(nights.isCurrent(moved, { checkin_date: "2027-02-23", same_day_checkin_date: "2027-02-24" }), true);
  // 日付が動いた試合の古い取得
  assert.equal(nights.isCurrent(moved, { checkin_date: "2027-03-09", same_day_checkin_date: "2027-03-10" }), false);
  // 前泊だけ合っていても、当日泊がずれていれば出さない
  assert.equal(nights.isCurrent(moved, { checkin_date: "2027-02-23", same_day_checkin_date: "2027-02-25" }), false);
  // 索引の項目は当日泊を持たない。前泊だけで見る
  assert.equal(nights.isCurrent(moved, { checkin_date: "2027-02-23" }), true);
  // 試合日も候補日も無い試合（未定）は、どの宿も出さない
  const undecided = { match_date: "", date_candidates: [] };
  assert.equal(nights.isCurrent(undecided, { checkin_date: "2027-04-28", same_day_checkin_date: "2027-04-29" }), false);
  // 候補日の試合は、候補日の早いほうで取った宿を出す
  const candidates = { match_date: "", date_candidates: ["2027-03-13", "2027-03-14"] };
  assert.equal(nights.isCurrent(candidates, { checkin_date: "2027-03-12", same_day_checkin_date: "2027-03-13" }), true);
  assert.equal(nights.isCurrent(moved, null), false);
});

test("away-guide.json は、宿泊日が日程と合う試合にだけホテルのパスを載せる", () => {
  const matches = Object.fromEntries(readJson("public/data/matches.json").matches.map((m) => [m.id, m]));
  const index = Object.fromEntries(readJson("public/data/hotel-index.json").matches.map((e) => [e.match_id, e]));
  for (const entry of readJson("public/data/away-guide.json").matches) {
    const match = matches[entry.match_id];
    const indexed = index[entry.match_id];
    const file = indexed ? path.join(repoRoot, "public", indexed.data_path) : "";
    const meta = file && fs.existsSync(file) ? readJson(path.relative(repoRoot, file)).meta : null;
    const current = !!indexed && nights.isCurrent(match, indexed) && nights.isCurrent(match, meta);
    assert.equal(entry.hotels_path, current ? indexed.data_path : "", `${entry.match_id} の hotels_path`);
  }
});

test("ホーム観戦ガイドは判定を読み込んでから home-guide.js を動かす", () => {
  const js = fs.readFileSync(path.join(repoRoot, "public/assets/home-guide.js"), "utf8");
  assert.match(js, /SangaHotelNights/);
  for (const page of ["home.html", "home-en.html", "home-ko.html"]) {
    const html = fs.readFileSync(path.join(repoRoot, "public", page), "utf8");
    const a = html.indexOf("assets/hotel-nights.js");
    const b = html.indexOf("assets/home-guide.js");
    assert.ok(a >= 0 && b > a, `${page}: hotel-nights.js を home-guide.js より前に読む`);
  }
});
