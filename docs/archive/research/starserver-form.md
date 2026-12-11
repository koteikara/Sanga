> [!NOTE]
> この文書は、スターサーバー側でお問い合わせフォームを作れるかの調査（2026-12-01）です。採らなかった案の記録です。料金・上限・プランの情報は 2026-12-01 時点の公式ページによります。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/deploy-policy.md`、`docs/site-index.md`「お問い合わせとプライバシーポリシー」
> 移動元: `/workspace/sanga/research/starserver-form.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11

# スターサーバー側でお問い合わせフォームを作れるか（調査メモ）

- 作成: 2026-12-01（JST）／作成: Cubo（調査のみ。リポジトリ・アカウントは変更していない）
- 対象: https://sangasanga.stars.ne.jp/ （スターレンタルサーバー）
- 出典: すべて 2026-12-01 に開いた公式ページ（star.ne.jp）。確認できなかった点は **未確認** と書いた。
- Worker 案（/workspace/sanga/instructions/）は **保留中**。Kou の判断が出るまで止めている。

## 0. 結論（先に）

1. **最初に Kou が契約プランを確認する**（場所は §1）。答えはプランで変わる。
2. **有料プラン（ライト/スタンダード/ビジネス）の場合 → サーバー標準の「メールフォーム(CGIツール)」がいちばん楽**。
   - パネルから入れるだけで PR は 0〜1 本（フォームへのリンクとプライバシー文言だけ）。
   - 置き場所は `/script/mailform/…`。FTP 同期は自分が上げたファイルしか消さないので、**同期で消えない**。
   - 自動返信は **OFF** にする（公式が、悪用されやすいと注意している）。
3. **フリープラン／ドメイン特典サーバー（無料）の場合 → Worker 案のままがよい**。
   - メールアドレスが作れない。送信数の目安も小さい（100通/日 または 300通/日）。
   - CGI メールフォームが使えるかは **未確認**。
   - 自作 PHP は、外への HTTPS 接続（Turnstile の確認に必要）ができるか **未確認**。
4. 自作 PHP（mail()）は勧めない。理由:
   - 脆弱性対策と保守（ヘッダインジェクション、CSRF、PHP の更新、秘密の置き場所）がすべて自前になる。
   - Gmail へ届くかも DKIM が無いので不安。
   - サーバー標準 CGI か Worker のどちらかの方が負担が小さい。

## 1. プランの確かめ方 / stars.ne.jp / PHP

- **プランの確認場所**: Star8アカウントにログイン → 「スターレンタルサーバー契約管理」 → **サーバー → 契約情報**。プラン名と期限が出る。
  - https://www.star.ne.jp/support/manual/man_tool_starrentalserver.php
  - ログイン: https://secure.netowl.jp/starapanel/login/starserver/
- **サーバーパネル**の「サーバー情報」でも確認できる。CGIツール / PHP Ver.切替 / php.ini設定 / DKIM・SPF・DMARC設定 もここにある。
  - https://www.star.ne.jp/support/manual/man_tool_server.php
- **`サーバーID.stars.ne.jp` は全プラン共通の「初期ドメイン」**。無料プランだから付くものではない。今回のサーバーIDは `sangasanga`。
  - 「サーバーIDは、初期ドメインとしても利用されます。（例）xsample.stars.ne.jp」: https://www.star.ne.jp/support/manual/man_order_about_id.php
  - 「初期ドメイン（サーバーID.stars.ne.jp）」: https://www.star.ne.jp/support/manual/man_server_folder.php
  - → **URL だけではプランは分からない**。
- **無料系のプランは 2 種類ある**:
  - **フリープラン**（新規受付終了）: 0円、3GB、**メールアドレス数なし**、**メール送信数の目安 100通/日**、**3ヶ月ごとに更新手続き**が必要。
    - https://www.star.ne.jp/support/manual/man_server_freeplan.php
  - **ドメイン特典サーバー**: スタードメインの「各種特典のお申し込み」から申し込む。マニュアルでは「無料プラン（ドメイン特典サーバー）」と書かれている。
    - https://www.star.ne.jp/support/manual/man_order_server.php
    - https://www.star.ne.jp/support/manual/man_order_change_plan.php
  - 有料プランに変えると無料には戻せない（同上）。
- **PHP**:
  - FAQ「PHPは使用できますか？ はい」: https://www.star.ne.jp/support/faq/service_php_use.php
  - 使えるバージョンは 8.5〜7.2（推奨 8.3 以上）。パネルの「PHP Ver.切替」で変える。
    - https://www.star.ne.jp/support/manual/man_program_php_ver.php
  - 動作は CGI 方式、php.ini は編集できる: https://www.star.ne.jp/support/manual/man_program_cgi.php
  - 仕様一覧にはドメイン特典サーバー（4コア/6GB）も並んでいる: https://www.star.ne.jp/support/manual/man_server_spec.php
  - フリープランで PHP が使えるかを明記したページは見つからなかった → **未確認**。仕様表に CPU/DB/Cron があるので、使える可能性は高い。
- 広告表示: 公式のフリープラン仕様に広告の記載は無い → **未確認**。

## 2. サーバー標準のフォーム機能

- **「メールフォーム(CGIツール)」**: https://www.star.ne.jp/support/manual/man_install_cgi_mailform.php
  - 手順: サーバーパネル → メールフォーム(CGIツール) → 新規インストール（フォルダ名・管理ID・パスワード・受信アドレスを入れる）。
  - 設置先: `https://ドメイン/script/mailform/フォルダ名/`。管理画面は `…/admin/`。
  - 管理画面で項目、自動返信、「連続送信を制限する時間」、スキンを設定できる。アップグレードもパネルから行う。
  - **使えるプラン**: 明記なし → **未確認**。無料系で使えるかは Kou のパネルにメニューがあるかで分かる。
  - **CAPTCHA / reCAPTCHA / Turnstile 対応**: 記載なし → **未確認**。
  - **送信内容の保存場所**: メールで届く。サーバー内にログが残るかは記載なし → **未確認**（管理画面で確認する）。
  - 受信アドレスに外部の Gmail を使えるか → **未確認**。
- **FTP 同期で消えないか**: 消えない（リポジトリから確認）。
  - FTP-Deploy-Action は `.ftp-deploy-sync-state.json` に記録した自分のアップロード分しか削除しない。docs/deploy-policy.md「同期が削除できるのは記録済みのファイルだけ」を参照。
  - さらに設置先 `script/` は `public_html` の外にある。`対象ドメイン名/script … cgiツールなどの各種スクリプトが保存されます`（man_server_folder.php）。
  - ただし URL は `/script/mailform/…` で公開される（公式マニュアルどおり）。
- **公式の注意**: メールフォームの自動返信が迷惑メールの踏み台にされる。reCAPTCHA の導入や自動返信の停止を勧めている。
  - https://www.star.ne.jp/support/manual/man_malicious_mailform.php

## 3. PHP の mail()（サーバーから送る場合）

- 公式: 「メール機能は『ライト』『スタンダード』『ビジネス』プランでのみ利用可能です」: https://www.star.ne.jp/support/manual/man_mail_spec.php
- **送信数の目安**（同ページ）: ライト 1,000 / スタンダード 10,000 / ビジネス 10,000 / **ドメイン特典サーバー 300 通/日**。
  - 「CGI/PHP等のサーバープログラムによるメール送信も制限の対象」と明記されている。
  - フリープランは **100 通/日**（man_server_freeplan.php）。
  - 別の FAQ には「各プラン共通 1,500通/時間・15,000通/日」とあり、公式内で食い違っている → 実際の上限は **未確認**。
    - https://www.star.ne.jp/support/faq/service_mail_transmission_limit.php
  - お問い合わせの量なら、どの値でも十分足りる。
- **From の制約**: メールアドレスを作れない無料系で、From に何を使えるか → **未確認**。
- **Gmail に届くか**（2026-12-01、DNS over HTTPS で確認）:
  - SPF: `sangasanga.stars.ne.jp` の TXT に `v=spf1 +a:sv11003.star.ne.jp +a:sangasanga.stars.ne.jp +mx include:spf.sender.xserver.jp ~all` がある。
  - DKIM（`default._domainkey`）と DMARC: どちらも **無し**。
  - FAQ では DKIM 設定はできるとされている。ただし無料系や初期ドメインで設定できるかは **未確認**。
    - https://www.star.ne.jp/support/faq/service_mail_dkim.php
  - → SPF が通れば届く見込みはあるが、迷惑メール扱いされないかは **未確認**（実際に送って試すしかない）。
- **外部 SMTP（例: Gmail の SMTP）**:
  - 新サービスで外への接続が許されているかの記載は見つからなかった → **未確認**。
  - 旧サービスのマニュアルでは `fsockopen / pfsockopen / stream_socket_client` が使用制限になっていた。これらは SMTP ライブラリが使う関数。
    - https://www.star.ne.jp/old/manual/homepage_server_spec_4.php
  - 新サービスでも同じなら、外部 SMTP は難しい → **未確認**。
- **3ヶ月更新**: フリープランは 3ヶ月ごとに更新手続きが必要（man_server_freeplan.php）。忘れたときの扱いは **未確認**。

## 4. スパム対策

- **Turnstile の確認（PHP から Cloudflare へ HTTPS で問い合わせる）**:
  - php.ini で `allow_url_fopen` を設定できることは公式に記載がある: https://www.star.ne.jp/support/manual/man_server_phpini_setting_item.php
  - **外への HTTPS 接続ができるか、curl 拡張があるかは公式に記載が無い** → **未確認**。
  - 旧サービスでは socket 系関数が使用制限だった（上記）。
  - 確かめるには、小さな PHP を一度置いて試すしかない。リポジトリ変更になるので、Kou の OK が要る。
- **honeypot**: PHP でもサーバー標準 CGI でも作れる。CGI で項目を自由に足せるかは **未確認**。
- **ファイルで送信間隔を制限する**: PHP でファイルを書けば可能。
  - 書き込み先を public_html の外に置けるか（FTP のルートがどこか）は **未確認**。
  - サーバー標準 CGI には「連続送信を制限する時間」がある。

## 5. 脆弱性と保守（自作 PHP の場合）

- 自分で守る必要があるもの:
  - ヘッダインジェクション（件名・From に改行を入れられる攻撃）。
  - CSRF / オリジンの確認。
  - 入力サイズの上限。
  - エラー表示: 初期値で `display_errors ON` なので本番では OFF にする（man_server_phpini_setting_item.php）。
  - PHP の更新: 7.x〜8.2 は「今後バージョンアップの予定はない」（man_program_php_ver.php）。
- **秘密情報（Turnstile の secret、宛先アドレス）**: 公開リポジトリには置けない。置き場所の候補は次のとおり。
  - (a) `public_html` の外（例: `sangasanga.stars.ne.jp/` 直下）に手で置く。
    - FTP 同期の `server-dir` は public_html 側なので、同期では消えない。
    - ただし PHP からそのパスを読めるか、FTP でそこまで入れるかは **未確認**。
  - (b) public_html の中に手で置き、`.htaccess` で直接アクセスを禁止する。
    - 同期は記録外のファイルを消さないが、同じ名前のファイルがリポジトリに入れば上書きされる。
  - どちらも「サーバーにしか無いファイル」になり、docs/production-inventory-audit.md が指摘する「サーバーと同期の食い違い」が増える。
- サーバー標準 CGI なら、更新と脆弱性対応はスター側（パネルのアップグレード）に任せられる。秘密もパネル側で持つ。

## 6. public/ に PHP を置いた場合（リポジトリの確認結果）

- サーバー仕様: apache 2.4 + nginx、`index.php` もデフォルトドキュメント、`.htaccess` と mod_rewrite が使える（man_server_spec.php）。
  - 本番で `/nonexistent.php` は 404（nginx）、`/.htaccess` は 403 だった。
  - → .php は PHP として動く見込み。
- いまの `public/.htaccess` は `.mjs` の MIME 指定だけなので、PHP の邪魔はしない。
- FTP-Deploy-Action が除外しているのは `.git*` と `node_modules` だけなので、`public/*.php` は本番に上がる。
- CI のチェック:
  - `check-static-assets.mjs` は決まったファイルを検査するだけで、.php を拒否する処理は見当たらなかった。
  - `tools/fetch-production-files.mjs` は本番から取り込むとき、.php / .htaccess を「要判断」（REVIEW_EXTENSIONS）として扱う。上げる向きには影響しない。
- **GitHub Pages（pages.yml のプレビュー）では PHP は動かない**。プレビューではフォーム送信を試せない。

## 7. Worker 案との比較

| 観点 | サーバー標準 CGI フォーム | 自作 PHP（mail()） | Worker 案（保留中） |
|---|---|---|---|
| 使える条件 | 有料プランなら使える見込み（マニュアルにプラン別の記載なし）。無料系は **未確認** | 有料プランなら確実。無料系は送信数が小さく From も **未確認** | プランに関係なく使える |
| PR の本数 | 0〜1（リンクとプライバシー文言） | 1〜2（PHP、テスト、CI） | 1（PR1 contact。PR2 は計測） |
| Kou の手作業 | パネルで設置・設定するだけ（5〜15分ほど） | 秘密ファイルを手で置く、PHP バージョン、テスト送信 | Cloudflare（Turnstile、Email Service、Secrets）の設定。新しい外部サービスになる |
| 保守 | スター側がアップグレードを提供 | すべて自前（PHP 更新、脆弱性） | Cloudflare 側。コードは小さい |
| スパム対策 | 連続送信の制限あり。CAPTCHA は **未確認** | 外への HTTPS が **未確認** なので Turnstile は不確実 | Turnstile と送信回数の制限を設計済み |
| 届きやすさ | サーバーから送信（SPF あり、DKIM なし）→ **未確認** | 同じ | Cloudflare から送信（届け先は認証済みアドレスのみ） |
| データの行き先 | スターのサーバー内だけ（委託先が増えない） | 同じ | Cloudflare（米国の会社）を経由する。外部送信規律の表に載せる |
| 費用 | 契約中のプランの範囲で 0円 | 0円 | 無料枠の範囲で 0円 |
| デザイン | CGI のスキン（サイトの見た目と揃えにくい） | 自由 | 自由（contact.js） |

- **データの行き先と委託先が増えない点**では、サーバー標準 CGI が Kou のプライバシー重視の方針にいちばん合う。
- 一方で、**見た目の統一と Turnstile** では Worker 案が上。

## 8. Kou にパネルで見てもらうこと（判断用）

1. Star8 → スターレンタルサーバー契約管理 → **サーバー → 契約情報**: プラン名（ライト/スタンダード/ビジネス/フリー/ドメイン特典）と期限。
2. サーバーパネルの左メニューに **「メールフォーム(CGIツール)」** があるか。開けるか。
3. サーバーパネルに **「メールアカウント設定」** があるか（無料系かどうかの目安）。
4. **「PHP Ver.切替」** の現在のバージョン（PHP を使う場合）。
5. **「DKIM設定」** が使えるか（届きやすさの目安）。
6. 決めること: (a) 標準 CGI フォームで十分か（見た目はスキン、CAPTCHA は無いかもしれない）／(b) Worker 案に戻すか。
   - 受信アドレスはチャットやリポジトリに書かず、パネルにだけ入れる。

## 9. 未確認のまとめ

- サーバー標準 CGI メールフォームが使えるプラン、CAPTCHA 対応、送信ログの保存場所、受信先に外部アドレスを使えるか。
- フリープランで PHP が使えるか（使える可能性は高い）、広告の有無、3ヶ月更新を忘れたときの扱い。
- 無料系での PHP mail() の From の制約、実際の送信上限（公式内で値が食い違っている）。
- 外への HTTPS（curl / allow_url_fopen の初期値）、外部 SMTP、socket 系関数の制限が新サービスでも続いているか。
- DKIM を初期ドメインで設定できるか、Gmail で迷惑メール扱いされないか。
- public_html の外を PHP から読めるか、FTP でそこまで入れるか。
