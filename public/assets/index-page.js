// 入口ページ。
//
// カードは tools/build-seo.mjs が public/data/tools.json から index.html に
// 先に書いている（検索エンジンとJavaScriptなしの人にも一覧が見えるように）。
// ここではその出現演出だけを付ける。
//
// 事前出力が無いHTML（古い版など）のときだけ、従来どおり tools.json を読んで
// カードを組み立てる。

// 本番サーバーとGitHub Pagesでルートが異なるため、絶対パスと相対パスの
// 順で試す。squad-builder.js と同じ方式。
// ?v= は tools/asset-versions.mjs が tools.json の内容ハッシュへ書き換える。
const DATA_CANDIDATES = [
  "/data/tools.json?v=82924e7c",
  "data/tools.json?v=82924e7c",
];

async function loadTools() {
  for (const url of DATA_CANDIDATES) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) continue;
      const data = await response.json();
      if (Array.isArray(data.tools) && data.tools.length > 0) {
        console.info("[site-index] tools.json を読み込みました:", url);
        return data.tools;
      }
    } catch (error) {
      // 次の候補へ
    }
  }
  throw new Error("tools.json を読み込めません");
}

// 新しいタブで開く外部リンクの属性。作成者のXリンク（index.html の .topbar-mark）と同じにする
function openInNewTab(link) {
  link.target = "_blank";
  link.rel = "noopener noreferrer";
}

function visuallyHidden(text) {
  const span = document.createElement("span");
  span.className = "visually-hidden";
  span.textContent = text;
  return span;
}

// サポーター仲間のツール（section: "community"）の色面に置く、こちらで描いた矢印。相手サイトのロゴは使わない
function externalMark() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "work-external-mark");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M9 5h10v10M19 5 6 18");
  svg.append(path);
  return svg;
}

// tools/build-seo.mjs の card() と同じ構造にする
function buildWork(tool, index) {
  const external = tool.section === "community";
  const item = document.createElement("li");
  item.className = external ? "work work-external" : "work";
  // 出現をずらす。まとめて現れると機械的に見える
  item.style.setProperty("--delay", `${(index % 2) * 90}ms`);

  const link = document.createElement("a");
  link.className = "work-link";
  link.href = tool.href;
  if (external) openInNewTab(link);

  const thumb = document.createElement("span");
  thumb.className = "work-thumb";
  if (tool.accent) thumb.style.setProperty("--accent", tool.accent);

  if (external) {
    const badge = document.createElement("span");
    badge.className = "work-badge";
    badge.textContent = "外部サイト";
    thumb.append(badge, externalMark());
  }

  if (tool.thumb) {
    const img = document.createElement("img");
    img.src = tool.thumb;
    img.loading = "lazy";
    img.decoding = "async";
    img.width = 344;
    img.height = 704;
    // 現役・ARCHIVE は隣のツール名がそのまま説明になるので、画像側は装飾として扱う。
    // community は別の人のサイトの画面なので、tools.json の thumbAlt で何の画面かを伝える
    img.alt = external ? tool.thumbAlt ?? "" : "";
    thumb.append(img);
  }
  link.append(thumb);

  const name = document.createElement("span");
  name.className = "work-name";
  name.textContent = tool.name;
  link.append(name);

  const desc = document.createElement("span");
  desc.className = "work-desc";
  desc.textContent = tool.description;
  link.append(desc);

  if (external) link.append(visuallyHidden("（新しいタブで開きます）"));
  item.append(link);

  // 運営者のX。<a> を入れ子にしないよう、カードのリンクの外に置く
  if (external && tool.operator) {
    const operator = document.createElement("p");
    operator.className = "work-operator";
    const profile = document.createElement("a");
    profile.href = tool.operator.profileUrl;
    openInNewTab(profile);
    profile.textContent = `@${tool.operator.handle}`;
    profile.append(visuallyHidden("（Xのプロフィール。新しいタブで開きます）"));
    operator.append("運営: ", profile);
    item.append(operator);
  }
  return item;
}

function buildGrid(tools) {
  const list = document.createElement("ul");
  list.className = "work-grid";
  tools.forEach((tool, index) => list.append(buildWork(tool, index)));
  return list;
}

// スクロールに合わせて浮かび上がらせる。transform と opacity だけを動かす。
// IntersectionObserver が無ければ演出そのものを使わない。reveal-ready を
// 付けないので、カードは最初から見えたままになる。
function observeWorks(root) {
  if (!("IntersectionObserver" in window)) return;
  root.classList.add("reveal-ready");

  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-in");
      io.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  for (const el of root.querySelectorAll(".work")) io.observe(el);
}

// 区分ごとの見出し付きの節。サポーター仲間のツールと ARCHIVE で使う
function buildSection({ className, id, title, note, tools }) {
  const section = document.createElement("section");
  section.className = className;
  section.id = id;

  const heading = document.createElement("h2");
  heading.className = `${className}-title`;
  if (typeof title === "string") heading.textContent = title;
  else heading.append(...title);
  section.append(heading);

  const lead = document.createElement("p");
  lead.className = `${className}-note`;
  lead.textContent = note;
  section.append(lead);

  section.append(buildGrid(tools));
  return section;
}

// 区分は3つ（docs/site-index.md「情報構造」）。現役 → サポーター仲間のツール → ARCHIVE。
// 外部サイトが現役のグリッドに混ざらないよう、現役は section が "live" のものだけにする。
function render(tools) {
  const live = tools.filter((tool) => tool.section === "live");
  const community = tools.filter((tool) => tool.section === "community");
  const archive = tools.filter((tool) => tool.section === "archive");

  const main = document.querySelector("#works");
  const fragment = document.createDocumentFragment();
  fragment.append(buildGrid(live));

  if (community.length > 0) {
    const kicker = document.createElement("span");
    kicker.className = "community-kicker";
    kicker.lang = "en";
    kicker.textContent = "COMMUNITY";
    const section = buildSection({
      className: "community",
      id: "community",
      title: [kicker, "サポーター仲間のツール"],
      note: "同じ京都サンガのサポーターが運営している、別のサイトです。SANGA TOOLBOX の運営ではありません。",
      tools: community,
    });
    section.querySelector("h2").id = "community-title";
    section.setAttribute("aria-labelledby", "community-title");
    fragment.append(section);
  }

  if (archive.length > 0) {
    fragment.append(buildSection({
      className: "archive",
      id: "archive",
      title: "ARCHIVE",
      note: "更新は終了していますが、そのまま残しています。",
      tools: archive,
    }));
  }

  main.textContent = "";
  main.append(fragment);
  observeWorks(main);
}

// tools/build-seo.mjs が index.html にカードを先に書いている。あればそれを使い、
// 作り直さない（検索エンジンとJavaScriptなしの人にも同じ一覧が見える）。
// 無いとき（古いHTMLやカード生成前）だけ tools.json から組み立てる。
const prerendered = document.querySelector("#works .work-grid");
if (prerendered) {
  observeWorks(document.querySelector("#works"));
} else loadTools()
  .then(render)
  .catch((error) => {
    console.error("[site-index] ツール一覧を読み込めませんでした:", error);
    // 古いHTMLに noscript があれば、その素のリンク一覧を出して導線を残す
    const main = document.querySelector("#works");
    const noscript = main.querySelector("noscript");
    if (noscript) main.innerHTML = noscript.textContent;
  });
