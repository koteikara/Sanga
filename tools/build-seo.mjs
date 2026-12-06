// 検索とSNS向けの土台をまとめて作る。
//
// 1. public/sitemap.xml と public/robots.txt（各ページの lastmod は tools/seo-lastmod.json から）
// 2. public/index.html のツールカード（<!-- tools:begin --> と <!-- tools:end --> の間）
//    JavaScriptが動かない検索エンジンにもリンクが見えるよう、tools.json から先に書いておく。
// 3. 各ページの og:image / og:image:alt / og:url / canonical（PAGES の表どおりにそろえる）
// 4. sitemap の lastmod。ページの中身（?v= を除く）が変わった日。記録は tools/seo-lastmod.json
// 5. お問い合わせ（Google フォーム）へのリンク。data-site-link="contact-form" の <a> の href を
//    tools/site-links.json の contactFormUrl にそろえる。URL を書くのはリポジトリの中でこの JSON だけ
//
// 使い方:
//   node tools/build-seo.mjs          生成して書き込む
//   node tools/build-seo.mjs --check  ずれがあれば失敗する（check:static から呼ぶ）
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ORIGIN = "https://sangasanga.stars.ne.jp";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pub = path.join(root, "public");
const check = process.argv.includes("--check");
// sitemap の lastmod の記録。ページごとに、本文の指紋（?v= の版数を除いたHTMLの sha256 の先頭12桁）と、
// それが変わった日（JST）を持つ。版数だけが変わる自動の取り込み（ホテル・チケット）では lastmod を動かさない。
const lastmodPath = path.join(root, "tools/seo-lastmod.json");
const lastmods = fs.existsSync(lastmodPath) ? JSON.parse(fs.readFileSync(lastmodPath, "utf8")) : {};
const todayJst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const fingerprint = (html) => crypto.createHash("sha256").update(html.replace(/\?v=[0-9a-f]+/g, "")).digest("hex").slice(0, 12);

// file: public/ からの位置 / ogp: assets/ からの画像 / alt: 画像の代替テキスト / url: canonical
// ページ別の画像は tools/ogp/make-ogp.mjs が作る。alt は画像に描いた文字と合わせる。
const COMMON_ALT = "SANGA TOOLBOX — 観戦をちょっと楽しくする道具を、サンガを応援する人みんなに。";
const PAGES = [
  { file: "index.html", url: "/", ogp: "ogp.jpg", alt: COMMON_ALT, priority: "1.0" },
  { file: "timeline.html", ogp: "ogp/timeline.jpg", alt: "SANGA TOOLBOX サポータータイムライン — チケット販売とキックオフを、ひとつの時系列に。", priority: "0.9" },
  { file: "timeline-calendar.html", ogp: "ogp/timeline-calendar.jpg", alt: "SANGA TOOLBOX カレンダーで受け取る — 販売開始と試合日程を、自分のカレンダーへ。", priority: "0.6" },
  { file: "sanga202627season.html", ogp: "ogp/season.jpg", alt: "SANGA TOOLBOX 2026/27 年間スケジュール — 全試合の日程を見て、参戦予定を保存。", priority: "0.9" },
  { file: "away.html", ogp: "ogp/away.jpg", alt: "SANGA TOOLBOX アウェイ遠征ガイド — 会場・最寄り駅・前泊ホテル候補を、試合ごとに。", priority: "0.8" },
  { file: "home.html", ogp: "ogp/home.jpg", alt: "SANGA TOOLBOX ホーム観戦ガイド — サンガスタジアムへの行き方、散策、亀岡の宿。", priority: "0.8" },
  // 英語版・韓国語版は日本語版と同じ画像（文字は日本語）。alt はそれぞれの言語で画像の内容を書く
  { file: "home-en.html", ogp: "ogp/home.jpg", alt: "SANGA TOOLBOX Home match guide — getting to Sanga Stadium, walks, and places to stay in Kameoka.", priority: "0.6" },
  { file: "home-ko.html", ogp: "ogp/home.jpg", alt: "SANGA TOOLBOX 홈 직관 가이드 — 산가 스타디움 가는 법, 산책, 가메오카의 숙소.", priority: "0.6" },
  { file: "squad.html", ogp: "ogp/squad.jpg", alt: "SANGA TOOLBOX 予想スカッド作成 — スタメンを並べて、画像で共有。", priority: "0.8" },
  { file: "calendar.html", ogp: "ogp/calendar.jpg", alt: "SANGA TOOLBOX 過密日程カレンダー — 2026/27シーズンの試合間隔を色で見る。", priority: "0.8" },
  { file: "career-quiz.html", ogp: "ogp/career-quiz.jpg", alt: "SANGA TOOLBOX Career Path SANGA — 経歴をたどって当てる、サンガ選手の四択クイズ。", priority: "0.8" },
  { file: "TradePost/index-v1.html", ogp: "ogp/trade.jpg", alt: "SANGA TOOLBOX 求・譲 投稿フォーマット — チケットやグッズの交換を、Xに投稿しやすく。", priority: "0.7" },
  { file: "sanga2025season.html", ogp: "ogp.jpg", alt: COMMON_ALT, priority: "0.3" },
  { file: "sanga_slides.html", ogp: "ogp.jpg", alt: COMMON_ALT, priority: "0.3" },
  // ツールではない案内のページ。入口のカードには出さず、ABOUT とフッターからリンクする
  { file: "privacy.html", ogp: "ogp.jpg", alt: COMMON_ALT, priority: "0.3" },
];

const problems = [];
const writes = [];

function put(rel, text) {
  const abs = path.join(pub, rel);
  const old = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : null;
  if (old === text) return;
  if (check) problems.push(`${rel} が古い。node tools/build-seo.mjs を実行してください`);
  else { fs.writeFileSync(abs, text); writes.push(rel); }
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// --- 1. robots（sitemap は各ページを書き終えてから。lastmod にページの中身を使うため） ---
const urlOf = (p) => ORIGIN + (p.url ?? "/" + p.file);
put("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);

// --- 2. ツールカード ---
// 区分は3つ（docs/site-index.md「情報構造」）。現役 → サポーター仲間のツール → ARCHIVE の順に出す。
// サポーター仲間のツール（section: "community"）は別の人が運営する外部サイト。現役のグリッドに混ぜず、
// 「外部サイト」のバッジと運営者のXを付ける。<a> を入れ子にしないよう、運営者のリンクはカードのリンクの外に置く。
// public/assets/index-page.js の組み立て（事前出力が無いときの処理）も同じ形にそろえる。
const tools = JSON.parse(fs.readFileSync(path.join(pub, "data/tools.json"), "utf8")).tools;
// 新しいタブで開く外部リンクは、作成者のXリンク（index.html の .topbar-mark）と同じ属性にする
const EXTERNAL = 'target="_blank" rel="noopener noreferrer"';
const NEW_TAB = '<span class="visually-hidden">（新しいタブで開きます）</span>';
// 色面の右下に置く、こちらで描いた矢印。相手サイトのロゴやファビコンは使わない
const EXTERNAL_MARK = '<svg class="work-external-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 5h10v10M19 5 6 18"/></svg>';
const card = (t, i, pad) => {
  const external = t.section === "community";
  // 現役・ARCHIVE の画像は装飾（alt=""。隣のツール名が説明になる）。community は別の人のサイトの画面なので、
  // 何の画面かを tools.json の thumbAlt で伝える（「座席案内メーカーの画面」など）
  const alt = external ? t.thumbAlt ?? "" : "";
  const thumbImg = t.thumb ? `<img src="${esc(t.thumb)}" loading="lazy" decoding="async" width="344" height="704" alt="${esc(alt)}">` : "";
  const lines = [
    `${pad}<li class="work${external ? " work-external" : ""}" style="--delay: ${(i % 2) * 90}ms"><a class="work-link" href="${esc(t.href)}"${external ? ` ${EXTERNAL}` : ""}>`,
    `${pad}  <span class="work-thumb"${t.accent ? ` style="--accent: ${esc(t.accent)}"` : ""}>${external ? `<span class="work-badge">外部サイト</span>${EXTERNAL_MARK}` : ""}${thumbImg}</span>`,
    `${pad}  <span class="work-name">${esc(t.name)}</span>`,
    `${pad}  <span class="work-desc">${esc(t.description)}</span>`,
  ];
  if (external) lines.push(`${pad}  ${NEW_TAB}`);
  lines.push(`${pad}</a>${external ? "" : "</li>"}`);
  if (external) {
    lines.push(
      `${pad}  <p class="work-operator">運営: <a href="${esc(t.operator.profileUrl)}" ${EXTERNAL}>@${esc(t.operator.handle)}<span class="visually-hidden">（Xのプロフィール。新しいタブで開きます）</span></a></p>`,
      `${pad}</li>`,
    );
  }
  return lines.join("\n");
};
const grid = (list, pad) => [`${pad}<ul class="work-grid">`, ...list.map((t, i) => card(t, i, pad + "  ")), `${pad}</ul>`].join("\n");
const live = tools.filter((t) => t.section === "live");
const community = tools.filter((t) => t.section === "community");
const archive = tools.filter((t) => t.section === "archive");
let cards = grid(live, "  ");
if (community.length) {
  cards += [
    "",
    '  <section class="community" id="community" aria-labelledby="community-title">',
    '    <h2 class="community-title" id="community-title"><span class="community-kicker" lang="en">COMMUNITY</span>サポーター仲間のツール</h2>',
    '    <p class="community-note">同じ京都サンガのサポーターが運営している、別のサイトです。SANGA TOOLBOX の運営ではありません。</p>',
    grid(community, "    "),
    "  </section>",
  ].join("\n");
}
if (archive.length) {
  cards += [
    "",
    '  <section class="archive" id="archive">',
    '    <h2 class="archive-title">ARCHIVE</h2>',
    '    <p class="archive-note">更新は終了していますが、そのまま残しています。</p>',
    grid(archive, "    "),
    "  </section>",
  ].join("\n");
}
const indexPath = "index.html";
let index = fs.readFileSync(path.join(pub, indexPath), "utf8");
const re = /<!-- tools:begin[^>]*-->[\s\S]*?<!-- tools:end -->/;
if (!re.test(index)) problems.push("index.html に <!-- tools:begin --> / <!-- tools:end --> がありません");
else index = index.replace(re, `<!-- tools:begin（tools/build-seo.mjs が data/tools.json から書く。手で直さない） -->\n${cards}\n  <!-- tools:end -->`);

const pageText = new Map([[indexPath, index]]);

// --- 3. お問い合わせ（Google フォーム）へのリンク ---
// フォームの URL は、リポジトリの中で tools/site-links.json の1か所にだけ書く（docs/site-index.md「お問い合わせ」）。
// public/ の HTML で data-site-link="contact-form" を持つ <a> の href を、ここで書き換える。HTML に手で URL を書かない
// （初期値は "#"）。受け付けるのは公開用のリンクの2つの形だけ。編集用（/edit）や、?usp= などのクエリ付きは入れない。
const SITE_LINKS_FILE = "tools/site-links.json";
const CONTACT_FORM_URL = [
  /^https:\/\/forms\.gle\/[A-Za-z0-9]+$/,
  /^https:\/\/docs\.google\.com\/forms\/d\/e\/[A-Za-z0-9_-]+\/viewform$/,
];
let siteLinks = null;
try {
  siteLinks = JSON.parse(fs.readFileSync(path.join(root, SITE_LINKS_FILE), "utf8"));
} catch (error) {
  problems.push(`${SITE_LINKS_FILE} を読めません（${error.code ?? error.message}）`);
}
const contactFormUrl = typeof siteLinks?.contactFormUrl === "string" ? siteLinks.contactFormUrl : "";
const contactFormOk = CONTACT_FORM_URL.some((re) => re.test(contactFormUrl));
if (!contactFormOk) {
  // 値そのものは出さない。編集用の URL を入れてしまったとき、ログに残さないため。
  // 未設定のまま本番に出さないよう、--check は落とす。生成は href="#" のままにして警告だけ出す
  const message =
    `${SITE_LINKS_FILE} の contactFormUrl が未設定か、形が違います` +
    "（受け付けるのは https://forms.gle/… か https://docs.google.com/forms/d/e/…/viewform。?usp= などのクエリは外す。/edit の編集用 URL は入れない）";
  if (check) problems.push(message);
  else console.warn(`警告: ${message}。リンクは href="#" のままにします`);
}
const SITE_LINKS = { "contact-form": contactFormOk ? contactFormUrl : "#" };
const listHtml = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) return listHtml(abs);
    return entry.name.endsWith(".html") ? [path.relative(pub, abs).split(path.sep).join("/")] : [];
  });
const pageFiles = new Set(PAGES.map((p) => p.file));
for (const rel of listHtml(pub).sort()) {
  const original = pageText.get(rel) ?? fs.readFileSync(path.join(pub, rel), "utf8");
  if (!original.includes("data-site-link")) continue;
  const html = original.replace(/<a\b[^>]*>/g, (tag) => {
    const name = /\sdata-site-link="([^"]*)"/.exec(tag)?.[1];
    if (name === undefined) return tag;
    if (!Object.hasOwn(SITE_LINKS, name)) {
      problems.push(`${rel}: data-site-link="${name}" は tools/build-seo.mjs が知らない名前です`);
      return tag;
    }
    if (!/\shref="[^"]*"/.test(tag)) {
      problems.push(`${rel}: data-site-link="${name}" の <a> に href がありません`);
      return tag;
    }
    // サイトの外（Google）へ移るリンクなので、ABOUT の X と同じく新しいタブで開く
    if (!/\starget="_blank"/.test(tag) || !/\srel="noopener noreferrer"/.test(tag)) {
      problems.push(`${rel}: data-site-link="${name}" の <a> には target="_blank" rel="noopener noreferrer" を付ける`);
    }
    return tag.replace(/(\shref=")[^"]*(")/, (_, open, close) => `${open}${esc(SITE_LINKS[name])}${close}`);
  });
  // <a> 以外に付けた data-site-link は書き換えられない。付け間違いを見逃さない
  const everywhere = (original.match(/\sdata-site-link=/g) ?? []).length;
  const onLinks = (original.match(/<a\b[^>]*\sdata-site-link=[^>]*>/g) ?? []).length;
  if (everywhere !== onLinks) problems.push(`${rel}: data-site-link は <a> にだけ付ける`);
  if (pageFiles.has(rel)) pageText.set(rel, html);
  else put(rel, html);
}

// --- 4. og:image / canonical ---
for (const p of PAGES) {
  let html = pageText.get(p.file) ?? fs.readFileSync(path.join(pub, p.file), "utf8");
  if (!fs.existsSync(path.join(pub, "assets", p.ogp))) problems.push(`assets/${p.ogp} がありません（${p.file}）`);
  const img = `${ORIGIN}/assets/${p.ogp}`;
  if (!/property="og:image" content="/.test(html)) problems.push(`${p.file} に og:image がありません`);
  html = html.replace(/(property="og:image" content=")[^"]*(")/, `$1${img}$2`);
  html = html.replace(/(property="og:image:alt" content=")[^"]*(")/, `$1${esc(p.alt)}$2`);
  html = html.replace(/(property="og:url" content=")[^"]*(")/, `$1${urlOf(p)}$2`);
  const canon = `<link rel="canonical" href="${urlOf(p)}">`;
  if (/<link rel="canonical"[^>]*>/.test(html)) html = html.replace(/<link rel="canonical"[^>]*>/, canon);
  else html = html.replace(/(\n([ \t]*)<meta property="og:url"[^\n]*)/, `\n$2${canon}$1`);
  put(p.file, html);
  // 中身が前回の記録と違えば、lastmod を今日（JST）にする
  const fp = fingerprint(html);
  const rec = lastmods[p.file];
  if (!rec || rec.fingerprint !== fp) {
    if (check) problems.push(`${p.file} の lastmod が古い。node tools/build-seo.mjs を実行してください`);
    lastmods[p.file] = { fingerprint: fp, lastmod: todayJst };
  }
}

// --- 5. sitemap ---
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...PAGES.map((p) => `  <url><loc>${esc(urlOf(p))}</loc><lastmod>${lastmods[p.file].lastmod}</lastmod><priority>${p.priority}</priority></url>`),
  "</urlset>",
  "",
].join("\n");
put("sitemap.xml", sitemap);
const kept = Object.fromEntries(PAGES.map((p) => [p.file, lastmods[p.file]]));
const lastmodText = JSON.stringify(kept, null, 2) + "\n";
const oldLastmod = fs.existsSync(lastmodPath) ? fs.readFileSync(lastmodPath, "utf8") : null;
if (oldLastmod !== lastmodText) {
  if (check) problems.push("tools/seo-lastmod.json が古い。node tools/build-seo.mjs を実行してください");
  else { fs.writeFileSync(lastmodPath, lastmodText); writes.push("../tools/seo-lastmod.json"); }
}

if (problems.length) {
  console.error(problems.map((p) => "NG " + p).join("\n"));
  process.exit(1);
}
console.log(check ? "SEOの生成物は最新です。" : writes.length ? `更新: ${writes.join(", ")}` : "変更なし");
