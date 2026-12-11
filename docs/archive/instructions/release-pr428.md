> [!NOTE]
> この文書は #428 をマージして本番へ1回デプロイした手順書です。2026-12-03 に実施済みです。承認の範囲（マージと本番デプロイ1回だけ）は当時のものです。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/deploy-policy.md`
> 移動元: `/workspace/sanga/instructions/release-pr428.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11

# 指示書: PR #428「サポーター仲間のツール」を本番リリースする

## 目的
koteikara/Sanga の PR #428（トップに「サポーター仲間のツール」欄と2ツールを追加）を main にマージし、本番（https://sangasanga.stars.ne.jp/ ）へデプロイする。
ツール運営者（@sangasupporter）から掲載の最終OKが出ており、Kou がこのリリースを承認済み（2026-12-03 17:55 JST）。承認の範囲は **PR #428 のマージと本番デプロイ1回だけ**。

## 前提（2026-12-03 17:55 JST に Cubo が確認済み）
- PR: https://github.com/koteikara/Sanga/pull/428
- ブランチ: `claude/friendly-gates-hrfelk` → `main`
- head: `d0262c5fb2daa8c6db3f9deb0dc283198a0dafa4`（Draft、MERGEABLE）
- CI: Static Checks run 47043689121 の3ジョブすべて SUCCESS
- main の先頭: `3f98a5cdd25726b18a25b325a505846d577fb918`（#427 のマージ）

## 手順
1. **事前確認**: PR #428 の head が `d0262c5…` のままで、CI が緑であることを確かめる。head が変わっていたり、CI が赤・実行中なら **ここで止めて報告**（マージしない）。
2. **Ready にする**: Draft を解除する。
3. **マージ**: 通常の merge commit でマージする（squash / rebase はしない。これまでの PR と同じ方式）。ブランチ削除はしなくてよい。
4. **デプロイ**: Actions の `deploy-production.yml` を `main` で手動実行し、入力 `confirm` に `DEPLOY` を入れる。run が success で終わるまで待つ。
5. **本番の確認**（必須）:
   - 次のファイルを本番から `?t=<現在時刻>` 付きで取得し、マージ後の main の同じファイルと sha256 が一致することを確かめる。
     - `public/index.html` → `/index.html`（または `/`）
     - `public/assets/index.css` → `/assets/index.css`
     - `public/assets/index-page.js` → `/assets/index-page.js`
     - `public/data/tools.json` → `/data/tools.json`
     - `public/assets/thumbs/stadium-seat-guide.webp` → `/assets/thumbs/stadium-seat-guide.webp`
     - `public/assets/thumbs/sanga-chant.webp` → `/assets/thumbs/sanga-chant.webp`
     - `public/sitemap.xml` → `/sitemap.xml`
   - 本番トップで `#community` 欄が、7つの稼働中ツールの後・ARCHIVE の前にあり、座席案内メーカー → チャント練習 の順でサムネイル付きで出ていること。注記「同じ京都サンガのサポーターが運営している、別のサイトです。SANGA TOOLBOX の運営ではありません。」、「外部サイト」バッジ、「運営: @sangasupporter」が出ていること。
   - 2つのリンク先（https://stadium-seat-guide.pages.dev/ 、https://sanga-chant.pages.dev/ ）が `rel="noopener noreferrer"` 付きで、開くと 200 で表示されること。

## 守ること
- 承認されているのは #428 だけ。他の PR（自動の ticket-sales-sync の Draft など）はマージしない・触らない。
- 本番デプロイは1回だけ。失敗したら再実行せず、ログの要点を添えて報告して止まる。
- force push、履歴の書き換え、main への直接 push はしない。
- トークンやシークレットを出力・ログ・PR 本文に書かない。

## 終わったかの確かめ方（報告に含めるもの）
- マージコミットの SHA と、マージ時刻（JST）
- デプロイ run の URL、開始・終了時刻（JST）、結果
- 上の7ファイルそれぞれの sha256 一致／不一致
- 本番トップの `#community` 欄のスクリーンショット（幅1366と幅390の2枚）
- 途中で止めた場合は、どの手順で何が起きたか
