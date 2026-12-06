// Career Path SANGA（サンガ選手の経歴クイズ）の結果の画像を描く。
//
// 公開するのは window.CareerQuizShareImage = { render } だけ。
// render({ summary, settingLabel, name, subtitle, hashtag, url }) は、1200×630 の PNG の Blob を返す Promise。
//   summary       CareerQuizCore.summary() の戻り値（点、正解数、問数、称号、各問の行）
//   settingLabel  CareerQuizCore.settingLabel() の文
//   name / subtitle / hashtag / url  CareerQuizCore の NAME / SUBTITLE / HASHTAG / PAGE_URL
//
// ブラウザの中の <canvas>（ページには付けない）で描くだけで、外部のライブラリ・画像・ネットワークは使わない。
// どこへも送らない（privacy.html「1-2」）。ページの要素は読み書きしない（フォントの読み込みの document.fonts だけ使う）。
// 見た目の決まりは docs/design/career-sanga-DESIGN.md §5.9。2026-12-06 に、サイトの OGP 画像
// （public/assets/ogp.jpg、型は tools/ogp/ogp-page.html）と同じ 1200×630 の紫の地・2 体のキャラに作り直した。
// 白いカードは使わない。地・ブロブ・キャラの値は ogp-page.html から写した（変えるときは両方を見る）。
// 同じ日の UX 改善リスト 21 で、上の段を「小さいキャラと SANGA TOOLBOX → 題 → 副題 → ハッシュタグと URL」、
// 右にリング、その下に「設定」と「何問正解」の 1 行、という順に組み直した（ハッシュタグと URL は下から上へ）。
// 同じ日の Kou「画像シェアにも大きく表示したいね」で、リングの左に称号を大きく足した（小さい「称号」と太字の称号）。
(function () {
  "use strict";

  const WIDTH = 1200;
  const HEIGHT = 630;

  // 色。地とブロブとキャラは tools/ogp/ogp-page.html、アクセントは入口の差し色（#6fd6e8、ブロブ 3 と同じ）
  const COLOR = Object.freeze({
    glow: "#4a1150",
    deep: "#2a0a2b",
    accent: "#6fd6e8",
    white: "#ffffff",
    dim: "rgba(255, 255, 255, 0.72)",
    sub: "rgba(255, 255, 255, 0.88)",
    faint: "rgba(255, 255, 255, 0.6)",
    track: "rgba(255, 255, 255, 0.16)",
    rowFill: "rgba(20, 0, 18, 0.38)",
    rowLine: "rgba(255, 255, 255, 0.14)",
    correct: "#A66BE0",
    wrong: "#FF6B6B",
    eye: "#241a2e",
  });

  // 書体。DM Serif Display はタイトル（CareerQuizCore.NAME、ASCII だけ）の 1 か所だけ。
  // ほかは全部ページと同じ本文のゴシック（数字も）。tools/check-career-quiz-fonts.mjs が確かめる
  const FAMILY_TITLE = '"DM Serif Display", Georgia, "Times New Roman", serif';
  const FAMILY_GOTHIC = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Kaku Gothic ProN", "Yu Gothic", Meiryo, sans-serif';
  const TITLE_SIZE = 64;
  const titleFont = (size) => `400 ${size}px ${FAMILY_TITLE}`;
  const gothic = (weight, size) => `${weight} ${size}px ${FAMILY_GOTHIC}`;

  // 画像の下に書く、非公式の断り
  const DISCLAIMER = "京都サンガF.C. の非公式ファン向けクイズ";

  // 左右の余白。文字の列は左の余白から始める
  const MARGIN = 64;
  // 左上の小さいキャラ（元の大きさ 100×80 ほどの箱を 0.5 倍）と、その右の SANGA TOOLBOX
  const MATES = { x: MARGIN, y: 34, scale: 0.5 };
  const BRAND_LEFT = MARGIN + 60;
  // 右上のリング（外径 144px、線 14px）
  const RING = { x: WIDTH - MARGIN - 72, y: 132, r: 65, line: 14 };
  // リングの左の称号。右端をリングの外側から 28px 空けてそろえる。上に小さい「称号」、下に太字の称号（44px から、
  // 入らなければ 32px まで小さくする）。左端は題（Career Path SANGA）の右から 40px 以上空ける
  const RANK = { right: RING.x - RING.r - RING.line / 2 - 28, label: 128, title: 186, left: 640, size: 44, min: 32 };
  // 上の段の行の位置（文字のベースライン）
  const HEAD = { brand: 68, title: 150, subtitle: 192, tag: 234, setting: 272 };
  // 各問のリスト（2 列 × 5 行。5 行目の下は 300 + 5×44 + 4×8 = 552）
  const LIST = { top: 300, rowHeight: 44, rowGap: 8, columns: [MARGIN, 608], columnWidth: 528 };
  const NAME_MAX = 24;
  const NAME_MIN = 18;

  // キャラ。五角形の形は ogp-page.html の SVG の path（viewBox 100）と同じ
  const PENTAGON_PATH =
    "M50 6c4 0 7 2 10 4l28 20c5 4 7 9 5 15l-11 33c-2 6-6 9-12 9H30c-6 0-10-3-12-9L7 45c-2-6 0-11 5-15l28-20c3-2 6-4 10-4z";

  function roundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  // 書体の違う文字を 1 行に並べる。runs は [{ text, font, color }]。align は "left" か "right" か "center"
  function drawRuns(ctx, runs, x, y, align) {
    const widths = runs.map((run) => {
      ctx.font = run.font;
      return ctx.measureText(run.text).width;
    });
    const total = widths.reduce((sum, width) => sum + width, 0);
    let cursor = align === "right" ? x - total : align === "center" ? x - total / 2 : x;
    ctx.textAlign = "left";
    runs.forEach((run, index) => {
      ctx.font = run.font;
      ctx.fillStyle = run.color;
      ctx.fillText(run.text, cursor, y);
      cursor += widths[index];
    });
    return total;
  }

  // 字の間をあけて描く（ctx.letterSpacing は古い Safari に無いので 1 字ずつ置く）
  function drawSpaced(ctx, text, x, y, spacing) {
    ctx.textAlign = "left";
    let cursor = x;
    for (const char of Array.from(text)) {
      ctx.fillText(char, cursor, y);
      cursor += ctx.measureText(char).width + spacing;
    }
    return cursor - spacing - x;
  }

  // 幅に収まる大きさで名前を描く。26px から 1px ずつ下げて 18px まで。それでも超えるときだけ末尾を「…」で切る
  function drawName(ctx, name, x, y, maxWidth) {
    let size = NAME_MAX;
    ctx.font = gothic(700, size);
    while (size > NAME_MIN && ctx.measureText(name).width > maxWidth) {
      size -= 1;
      ctx.font = gothic(700, size);
    }
    let text = name;
    if (ctx.measureText(text).width > maxWidth) {
      const chars = Array.from(name);
      while (chars.length > 1 && ctx.measureText(chars.join("") + "…").width > maxWidth) chars.pop();
      text = chars.join("") + "…";
    }
    ctx.fillStyle = COLOR.white;
    ctx.textAlign = "left";
    ctx.fillText(text, x, y);
  }

  // 正誤の印は形で描く。正解は塗りの丸、不正解とスキップは ×。色だけにしない（形が違う）
  function drawMark(ctx, result, cx, cy) {
    ctx.save();
    if (result === "correct") {
      ctx.fillStyle = COLOR.correct;
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = COLOR.wrong;
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 8);
      ctx.lineTo(cx + 8, cy + 8);
      ctx.moveTo(cx + 8, cy - 8);
      ctx.lineTo(cx - 8, cy + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ぼかしの丸。中心から色が抜けていき、stop の位置で透明になる（ogp-page.html の .b1〜.b3）
  function drawBlob(ctx, cx, cy, radius, rgb, alpha, stop) {
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    gradient.addColorStop(stop, `rgba(${rgb}, 0)`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  // 地: radial-gradient(120% 110% at 50% 0%, #4a1150 0%, #2a0a2b 62%) と 3 つのぼかし
  function drawBackdrop(ctx) {
    const rx = WIDTH * 1.2;
    const ry = HEIGHT * 1.1;
    ctx.fillStyle = COLOR.deep;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    ctx.translate(WIDTH / 2, 0);
    ctx.scale(1, ry / rx);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    gradient.addColorStop(0, COLOR.glow);
    gradient.addColorStop(0.62, COLOR.deep);
    gradient.addColorStop(1, COLOR.deep);
    ctx.fillStyle = gradient;
    ctx.fillRect(-WIDTH / 2, 0, WIDTH, HEIGHT * (rx / ry));
    ctx.restore();
    drawBlob(ctx, 210, 130, 636, "168, 36, 140", 0.55, 0.68);
    drawBlob(ctx, 1000, 550, 537, "255, 143, 208", 0.3, 0.68);
    drawBlob(ctx, 940, 532, 396, "111, 214, 232", 0.18, 0.7);
  }

  // 左上の 2 体。五角形（56px、-6°）と角の丸い四角（44px、+5°）を少し重ねる。影は ogp-page.html を縮めた値。
  // 全体を MATES.scale 倍で描く（影のぼかしと位置は変換が掛からないので、同じ倍率を手で掛ける）
  function drawMates(ctx) {
    const shadow = () => {
      ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
      ctx.shadowBlur = 7 * MATES.scale;
      ctx.shadowOffsetY = 4 * MATES.scale;
    };
    ctx.save();
    ctx.translate(MATES.x, MATES.y);
    ctx.scale(MATES.scale, MATES.scale);

    // 五角形: 箱 56×56 を中心で回す
    const pent = { x: 0, y: 15, size: 56 };
    ctx.save();
    ctx.translate(pent.x + pent.size / 2, pent.y + pent.size / 2);
    ctx.rotate((-6 * Math.PI) / 180);
    ctx.translate(-pent.size / 2, -pent.size / 2);
    ctx.scale(pent.size / 100, pent.size / 100);
    // 塗りのグラデーションは SVG の x1 0 y1 0 x2 .6 y2 1（形の外接矩形 6.5〜93.5 × 6〜87 に対して）
    const body = ctx.createLinearGradient(6.5, 6, 6.5 + 0.6 * 87, 87);
    body.addColorStop(0, "#f2e4ff");
    body.addColorStop(1, "#c99ae0");
    ctx.save();
    shadow();
    ctx.fillStyle = body;
    ctx.fill(new Path2D(PENTAGON_PATH));
    ctx.restore();
    ctx.fillStyle = COLOR.eye;
    roundRect(ctx, 35, 46, 8, 17, 4);
    ctx.fill();
    roundRect(ctx, 57, 46, 8, 17, 4);
    ctx.fill();
    ctx.restore();

    // 角の丸い四角: 44px、角 32%、155deg のグラデーション、目は幅 11%・高さ 26%・間 18%
    const size = 44;
    const square = { x: 44, y: 36 };
    ctx.save();
    ctx.translate(square.x + size / 2, square.y + size / 2);
    ctx.rotate((5 * Math.PI) / 180);
    const angle = (155 * Math.PI) / 180;
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const half = (size * (Math.abs(dx) + Math.abs(dy))) / 2;
    const face = ctx.createLinearGradient(-dx * half, -dy * half, dx * half, dy * half);
    face.addColorStop(0, "#8fe3f5");
    face.addColorStop(1, "#3fa8d8");
    ctx.save();
    shadow();
    ctx.fillStyle = face;
    roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.32);
    ctx.fill();
    ctx.restore();
    const eyeWidth = size * 0.11;
    const eyeHeight = size * 0.26;
    const gap = size * 0.18;
    ctx.fillStyle = COLOR.eye;
    for (const left of [-(gap / 2) - eyeWidth, gap / 2]) {
      roundRect(ctx, left, -eyeHeight / 2, eyeWidth, eyeHeight, eyeWidth / 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  // 上の段。小さいキャラと SANGA TOOLBOX → 題 → 副題 → ハッシュタグと URL
  function drawHeader(ctx, options) {
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = COLOR.dim;
    ctx.font = gothic(700, 20);
    drawSpaced(ctx, "SANGA TOOLBOX", BRAND_LEFT, HEAD.brand, 20 * 0.22);

    ctx.textAlign = "left";
    ctx.font = titleFont(TITLE_SIZE);
    ctx.fillStyle = COLOR.white;
    ctx.fillText(options.name, MARGIN, HEAD.title);

    ctx.fillStyle = COLOR.sub;
    ctx.font = gothic(700, 26);
    ctx.fillText(options.subtitle, MARGIN, HEAD.subtitle);

    drawRuns(
      ctx,
      [
        { text: options.hashtag, font: gothic(700, 24), color: COLOR.accent },
        { text: "　" + String(options.url).replace(/^https?:\/\//, ""), font: gothic(400, 20), color: COLOR.dim },
      ],
      MARGIN,
      HEAD.tag,
      "left"
    );
  }

  function drawScore(ctx, summary) {
    // 満点は問数 × 10（1 問の満点は CareerQuizCore.MAX_POINTS）
    const core = window.CareerQuizCore;
    const max = summary.total * (core && core.MAX_POINTS ? core.MAX_POINTS : 10);
    const ratio = max > 0 ? Math.min(1, summary.score / max) : 0;
    ctx.save();
    ctx.lineWidth = RING.line;
    ctx.lineCap = "round";
    ctx.strokeStyle = COLOR.track;
    ctx.beginPath();
    ctx.arc(RING.x, RING.y, RING.r, 0, Math.PI * 2);
    ctx.stroke();
    if (ratio > 0) {
      ctx.strokeStyle = COLOR.accent;
      ctx.beginPath();
      ctx.arc(RING.x, RING.y, RING.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
    }
    ctx.restore();

    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "center";
    ctx.fillStyle = COLOR.white;
    ctx.font = gothic(700, 60);
    ctx.fillText(String(summary.score), RING.x, RING.y + 14);
    drawRuns(
      ctx,
      [{ text: `/ ${max}点`, font: gothic(400, 20), color: COLOR.dim }],
      RING.x,
      RING.y + 40,
      "center"
    );
  }

  // リングの左の称号（2026-12-06 Kou。CareerQuizCore.summary() の rank。無ければ描かない）
  function drawRank(ctx, summary) {
    const title = summary && typeof summary.rank === "string" ? summary.rank : "";
    if (!title) return;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "right";
    ctx.fillStyle = COLOR.accent;
    ctx.font = gothic(700, 22);
    ctx.fillText("称号", RANK.right, RANK.label);
    const maxWidth = RANK.right - RANK.left;
    let size = RANK.size;
    ctx.font = gothic(700, size);
    while (size > RANK.min && ctx.measureText(title).width > maxWidth) {
      size -= 2;
      ctx.font = gothic(700, size);
    }
    ctx.fillStyle = COLOR.white;
    ctx.fillText(title, RANK.right, RANK.title);
  }

  // リストの上の 1 行。左に「10問チャレンジ　設定」、右に「8問正解 / 10問」
  function drawSettingLine(ctx, options, summary) {
    ctx.textBaseline = "alphabetic";
    const correctWidth = drawRuns(
      ctx,
      [{ text: `${summary.correct}問正解 / ${summary.total}問`, font: gothic(700, 22), color: COLOR.white }],
      WIDTH - MARGIN,
      HEAD.setting,
      "right"
    );
    ctx.textAlign = "left";
    ctx.fillStyle = COLOR.dim;
    ctx.font = gothic(400, 22);
    let text = `${summary.total}問チャレンジ　${options.settingLabel}`;
    const maxWidth = WIDTH - MARGIN * 2 - correctWidth - 24;
    if (ctx.measureText(text).width > maxWidth) {
      const chars = Array.from(text);
      while (chars.length > 1 && ctx.measureText(chars.join("") + "…").width > maxWidth) chars.pop();
      text = chars.join("") + "…";
    }
    ctx.fillText(text, MARGIN, HEAD.setting);
  }

  function drawRows(ctx, rows) {
    // 左に多い方（10 問なら 1〜5 問と 6〜10 問）
    const leftCount = Math.ceil(rows.length / 2);
    rows.forEach((row, index) => {
      const column = index < leftCount ? 0 : 1;
      const line = column === 0 ? index : index - leftCount;
      const x = LIST.columns[column];
      const y = LIST.top + line * (LIST.rowHeight + LIST.rowGap);
      const middle = y + LIST.rowHeight / 2;
      const right = x + LIST.columnWidth - 18;

      roundRect(ctx, x + 0.5, y + 0.5, LIST.columnWidth - 1, LIST.rowHeight - 1, 12);
      ctx.fillStyle = COLOR.rowFill;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = COLOR.rowLine;
      ctx.stroke();

      drawMark(ctx, row.result, x + 28, middle);
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillStyle = COLOR.dim;
      ctx.font = gothic(400, 22);
      ctx.fillText(`Q${row.number}`, x + 52, middle + 1);

      const pointsWidth = drawRuns(
        ctx,
        [
          { text: String(row.points), font: gothic(700, 22), color: COLOR.white },
          { text: "点", font: gothic(700, 22), color: COLOR.white },
        ],
        right,
        middle + 1,
        "right"
      );
      const nameLeft = x + 104;
      drawName(ctx, row.name, nameLeft, middle + 1, right - pointsWidth - 16 - nameLeft);
    });
    ctx.textBaseline = "alphabetic";
  }

  // いちばん下の、非公式の断り
  function drawFooter(ctx) {
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "center";
    ctx.fillStyle = COLOR.faint;
    ctx.font = gothic(400, 18);
    ctx.fillText(DISCLAIMER, WIDTH / 2, 600);
  }

  // 描く前に、題の書体と字を指定して読み込みを頼み、全部が終わるのを待つ。読めなくても止めない
  function loadFonts(options) {
    const fonts = typeof document !== "undefined" ? document.fonts : null;
    if (!fonts || typeof fonts.load !== "function") return Promise.resolve();
    const jobs = [fonts.load(titleFont(TITLE_SIZE), options.name)].map((job) => Promise.resolve(job).catch(() => null));
    return Promise.all(jobs)
      .then(() => fonts.ready)
      .catch(() => null);
  }

  function makeCanvas() {
    if (typeof document !== "undefined" && typeof document.createElement === "function") {
      const canvas = document.createElement("canvas");
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      return canvas;
    }
    return new OffscreenCanvas(WIDTH, HEIGHT);
  }

  function toBlob(canvas) {
    if (typeof canvas.toBlob === "function") {
      return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG を作れませんでした"))), "image/png");
      });
    }
    return canvas.convertToBlob({ type: "image/png" });
  }

  function render(options) {
    const summary = options && options.summary;
    if (!summary || !Array.isArray(summary.rows)) return Promise.reject(new Error("結果がありません"));
    return loadFonts(options).then(() => {
      const canvas = makeCanvas();
      const ctx = canvas.getContext("2d");
      drawBackdrop(ctx);
      drawMates(ctx);
      drawHeader(ctx, options);
      drawScore(ctx, summary);
      drawRank(ctx, summary);
      drawSettingLine(ctx, options, summary);
      drawRows(ctx, summary.rows);
      drawFooter(ctx);
      return toBlob(canvas);
    });
  }

  window.CareerQuizShareImage = Object.freeze({ render });
})();
