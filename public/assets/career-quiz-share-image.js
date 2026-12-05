// Career Path SANGA（サンガ選手の経歴クイズ）の結果の画像を描く。
//
// 公開するのは window.CareerQuizShareImage = { render } だけ。
// render({ summary, settingLabel, name, subtitle, hashtag, url }) は、1200×675 の PNG の Blob を返す Promise。
//   summary       CareerQuizCore.summary() の戻り値（点、正解数、問数、各問の行）
//   settingLabel  CareerQuizCore.settingLabel() の文
//   name / subtitle / hashtag / url  CareerQuizCore の NAME / SUBTITLE / HASHTAG / PAGE_URL
//
// ブラウザの中の <canvas>（ページには付けない）で描くだけで、外部のライブラリ・画像・ネットワークは使わない。
// どこへも送らない（privacy.html「1-2」）。ページの要素は読み書きしない（フォントの読み込みの document.fonts だけ使う）。
// 見た目の決まりは docs/design/career-sanga-DESIGN.md §5.9。色は §2.2 のトークンと同じ値を、ここで定数に持つ。
(function () {
  "use strict";

  const WIDTH = 1200;
  const HEIGHT = 675;

  // DESIGN.md §2.2 のトークン（career-quiz.css の :root と同じ値。変えるときは両方を揃える）
  const COLOR = Object.freeze({
    card: "#FFFFFF",
    tile: "#EEF0F8",
    track: "#DDE1EE",
    ink: "#1B1F3B",
    muted: "#565B75",
    accent: "#0E7490",
    correct: "#0B6B4F",
    wrong: "#A3261C",
  });

  // 書体。Shippori はタイトルと副題だけ（サブセットの字の中で書く。tools/check-career-quiz-fonts.mjs が確かめる）。
  // 選手名・設定・「点」「問」などは必ずシステムのゴシック。数字は JetBrains Mono
  const FAMILY_HEADING = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif';
  const FAMILY_NUM = '"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
  const FAMILY_GOTHIC = 'system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';
  const heading = (size) => `600 ${size}px ${FAMILY_HEADING}`;
  const mono = (weight, size) => `${weight} ${size}px ${FAMILY_NUM}`;
  const gothic = (weight, size) => `${weight} ${size}px ${FAMILY_GOTHIC}`;

  // 画像の下に書く、非公式の断り
  const DISCLAIMER = "京都サンガF.C. の非公式ファン向けクイズ";
  // 数字の書体で描く字（読み込みを頼むときに渡す）
  const NUM_CHARS = "0123456789Q/ ";

  // 外側の余白 28px、カードの角 32px、上の帯 8px
  const FRAME = 28;
  const CARD_RADIUS = 32;
  const BAND = 8;
  // 左上の文字の始まり、右上のリング
  const LEFT = 68;
  const RING = { x: 1052, y: 132, r: 68, line: 14 };
  // 各問のリスト（2 列）
  const LIST = { top: 262, rowHeight: 52, rowGap: 8, columns: [68, 612], columnWidth: 520 };
  const NAME_MAX = 28;
  const NAME_MIN = 18;

  function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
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

  // 幅に収まる大きさで名前を描く。28px から 1px ずつ下げて 18px まで。それでも超えるときだけ末尾を「…」で切る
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
    ctx.fillStyle = COLOR.ink;
    ctx.textAlign = "left";
    ctx.fillText(text, x, y);
  }

  // 正誤の印は字ではなく形で描く（正解 ○、不正解 ×、スキップ –）。色だけにしない
  function drawMark(ctx, result, cx, cy) {
    ctx.save();
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (result === "correct") {
      ctx.strokeStyle = COLOR.correct;
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    } else if (result === "incorrect") {
      ctx.strokeStyle = COLOR.wrong;
      ctx.moveTo(cx - 8, cy - 8);
      ctx.lineTo(cx + 8, cy + 8);
      ctx.moveTo(cx + 8, cy - 8);
      ctx.lineTo(cx - 8, cy + 8);
    } else {
      ctx.strokeStyle = COLOR.muted;
      ctx.moveTo(cx - 9, cy);
      ctx.lineTo(cx + 9, cy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawFrame(ctx) {
    ctx.fillStyle = COLOR.tile;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    roundRect(ctx, FRAME, FRAME, WIDTH - FRAME * 2, HEIGHT - FRAME * 2, CARD_RADIUS);
    ctx.clip();
    ctx.fillStyle = COLOR.card;
    ctx.fillRect(FRAME, FRAME, WIDTH - FRAME * 2, HEIGHT - FRAME * 2);
    ctx.fillStyle = COLOR.accent;
    ctx.fillRect(FRAME, FRAME, WIDTH - FRAME * 2, BAND);
    ctx.restore();
  }

  function drawHeader(ctx, options, total) {
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = COLOR.ink;
    ctx.font = heading(44);
    ctx.fillText(options.name, LEFT, 106);
    ctx.fillStyle = COLOR.muted;
    ctx.font = heading(22);
    ctx.fillText(options.subtitle, LEFT, 144);
    drawRuns(
      ctx,
      [
        { text: String(total), font: mono(500, 24), color: COLOR.muted },
        { text: `問チャレンジ　${options.settingLabel}`, font: gothic(400, 24), color: COLOR.muted },
      ],
      LEFT,
      190,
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
    ctx.fillStyle = COLOR.ink;
    ctx.font = mono(700, 56);
    ctx.fillText(String(summary.score), RING.x, RING.y + 14);
    drawRuns(
      ctx,
      [
        { text: `/ ${max}`, font: mono(500, 20), color: COLOR.muted },
        { text: " 点", font: gothic(400, 20), color: COLOR.muted },
      ],
      RING.x,
      RING.y + 42,
      "center"
    );
    drawRuns(
      ctx,
      [
        { text: String(summary.correct), font: mono(700, 22), color: COLOR.ink },
        { text: " 問正解 / ", font: gothic(700, 22), color: COLOR.ink },
        { text: String(summary.total), font: mono(700, 22), color: COLOR.ink },
        { text: " 問", font: gothic(700, 22), color: COLOR.ink },
      ],
      RING.x,
      RING.y + RING.r + 44,
      "center"
    );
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
      const right = x + LIST.columnWidth - 16;

      ctx.fillStyle = COLOR.tile;
      roundRect(ctx, x, y, LIST.columnWidth, LIST.rowHeight, 16);
      ctx.fill();

      drawMark(ctx, row.result, x + 26, middle);
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillStyle = COLOR.muted;
      ctx.font = mono(500, 22);
      ctx.fillText(`Q${row.number}`, x + 48, middle + 1);

      const pointsWidth = drawRuns(
        ctx,
        [
          { text: String(row.points), font: mono(700, 22), color: COLOR.ink },
          { text: "点", font: gothic(700, 22), color: COLOR.ink },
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

  function drawFooter(ctx, options) {
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = COLOR.accent;
    ctx.font = gothic(700, 22);
    ctx.fillText(options.hashtag, LEFT, 588);
    ctx.textAlign = "right";
    ctx.fillStyle = COLOR.muted;
    ctx.font = gothic(400, 22);
    ctx.fillText(String(options.url).replace(/^https?:\/\//, ""), WIDTH - LEFT, 588);
    ctx.textAlign = "left";
    ctx.font = gothic(400, 18);
    ctx.fillText(DISCLAIMER, LEFT, 620);
  }

  // 描く前に、使う書体と字を指定して読み込みを頼み、全部が終わるのを待つ。読めなくても止めない
  function loadFonts(options) {
    const fonts = typeof document !== "undefined" ? document.fonts : null;
    if (!fonts || typeof fonts.load !== "function") return Promise.resolve();
    const headingText = `${options.name}${options.subtitle}`;
    const jobs = [
      fonts.load(heading(44), headingText),
      fonts.load(mono(500, 22), NUM_CHARS),
      fonts.load(mono(700, 56), NUM_CHARS),
    ].map((job) => Promise.resolve(job).catch(() => null));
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
      drawFrame(ctx);
      drawHeader(ctx, options, summary.total);
      drawScore(ctx, summary);
      drawRows(ctx, summary.rows);
      drawFooter(ctx, options);
      return toBlob(canvas);
    });
  }

  window.CareerQuizShareImage = Object.freeze({ render });
})();
