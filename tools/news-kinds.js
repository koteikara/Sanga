'use strict';

/**
 * ニュース記事を、**こちらの言葉に分類する**ための語彙。
 *
 * 設計は docs/supporter-timeline-design.md の「イベント・配布・物販の取り込み」を正とする。
 *
 * 公式の記事タイトルと本文は保存も転載もしない（「利用規約から決めたこと」）。
 * 持てるのは事実と、**自分の言葉で書いたラベル**だけ。そこで、題や本文を写すのではなく
 * **手掛かりとして読み、決まった語彙のどれかに振り分ける。**
 *
 * ## この辞書が、やめた辞書と違うところ
 *
 * 本文の意味ラベルを allow-list で読む案は2026-09-11にやめた。外したときに
 * **間違った時刻が出る**ためで、しかも静かに漏れた。
 *
 * こちらは逆で、**外したら何も言わない。** 記事の分類が付かなければ公式のカテゴリを
 * そのまま出し、タイムスケジュールの行の意味が分からなければその行を捨てる。
 * 粗くなるだけで、嘘は出ない。**下限が「分類を入れる前」と同じ**なので、
 * 入れて悪くなることがない。
 */

/**
 * 記事の種類。**上から順に当てて、最初に当たったものを採る。**
 * 「当日券」を先に置くのは、本文に「販売」も出てくるため。並び順に意味がある。
 */
const ARTICLE_KINDS = [
  [/当日券/, '当日券'],
  [/タイムスケジュール|当日のスケジュール/, '当日の流れ'],
  [/増便|交通|シャトル|列車|電車|バス|乗車|運行|駐車|TRAIN|トレイン/, '交通・駐車'],
  // 来場特典の受け取りは応募ではないので、「プレゼント」より先に当てる（2026-12-27、記事22139・22119）。
  [/シーズンプレゼント/, '来場特典'],
  [/募集|応募|抽選|プレゼント|申込|申し込み|招待|受付開始/, '応募・抽選'],
  [/お詫び|変更|中止|延期|訂正|不具合/, '変更・お詫び'],
  [/出演|放送|配信|番組|中継/, '放送・配信'],
  [/ホームタウン|デー開催|デー】/, '冠デー'],
  [/グルメ|フード|飲食/, 'スタジアムグルメ'],
  [/先行|一般発売|チケット/, 'チケットの販売'],
  [/発売|販売|受注|商品|取り扱い|取扱/, 'グッズの発売'],
  [/イベント|ブース|広場|体験|ステージ|開催/, '場内の催し'],
  // ここから下は**画面のラベルにだけ使う種類**（2026-12-18に足した）。
  // 上のどれにも当たらなかった記事にしか届かないので、上の振り分けは1件も変わらない。
  // EXTRACTABLE_KINDS に入れないので、本文から日時を読みに行く記事も増えない。
  // 「パーク・アンド・ライド」を交通・駐車に入れないのはそのため。交通・駐車は締切を読む種類で、
  // 臨時駐車場の利用時間を申込の締切と読み違えうる。
  [/パーク[・･\s]*(?:アンド|&|＆)[・･\s]*ライド/, 'パーク＆ライド'],
  [/募金|寄付|チャリティ/, '募金・寄付'],
  [/プロジェクト|活動|サステナ|環境/, '地域の取り組み'],
];

/**
 * 出しうる種類の全部。検証で閉じていることを確かめる。
 *
 * 画面のラベル（下の `labelOfArticle()`）の土台になる。
 * 当たらなかった記事は、公式のカテゴリ（「試合情報」など）のまま出す。
 */
const KINDS = new Set(ARTICLE_KINDS.map(([, kind]) => kind));

/**
 * グッズの「ライン」。公式の題の `【F.C.ライン】` `【LAB.ライン】` から読む（2026-12-18）。
 *
 * クラブの公式グッズ（F.C.ライン）と SANGA LIFE LAB. のグッズ（LAB.ライン）は売り場も客層も
 * 違うので、画面ではどちらかを添える。呼び名は中川さんの言葉に合わせた
 * （「クラブ公式」「LAB.」。「ライン」の語は無くても通じるので付けない。
 * LAB.ラインは中川さんが SANGA CORE ラインとも呼ぶ）。
 * 題に印が無いグッズ記事は、どちらとも決めずに `グッズの発売` のまま出す。
 */
const GOODS_LINES = [
  [/F\.?\s*C\.?\s*ライン/i, 'クラブ公式'],
  [/LAB\.?\s*ライン|SANGA\s*LIFE\s*LAB/i, 'LAB.'],
];

/**
 * ファンクラブ会員向けの記事の手掛かり。公式のカテゴリが「ファンクラブ」の記事にも付ける。
 * **広めに取っている**（中川さんの希望、2026-12-18）。チケット記事の「会員先行」にも当たる。
 */
const MEMBER_HINT = /ファンクラブ|SANGA\s*CREW|クルー|会員/i;
const MEMBER_QUALIFIER = 'ファンクラブ会員向け';
const GOODS_HEAD = 'グッズ';

/** 画面のラベルの頭に来うる語。種類の全部と、ラインを添えるときの `グッズ`、会員向けだけの記事。 */
const LABEL_HEADS = new Set([...KINDS, GOODS_HEAD, MEMBER_QUALIFIER]);
/** 括弧に添えうる語。 */
const LABEL_QUALIFIERS = new Set([...GOODS_LINES.map(([, line]) => line), MEMBER_QUALIFIER]);

/**
 * 公式の案内の一覧に出す、こちらの言葉のラベル。決められなければ空文字。
 *
 * 形は `頭` か `頭（添え、添え）`。頭は記事の種類、添えはグッズのラインと会員向け。
 *
 *     グッズの発売 ＋ 【F.C.ライン】       → グッズ（クラブ公式）
 *     グッズの発売 ＋ 【LAB.ライン】       → グッズ（LAB.）
 *     場内の催し ＋ 【F.C.ライン】         → 場内の催し（催しにはラインを添えない）
 *     応募・抽選 ＋ カテゴリ「ファンクラブ」 → 応募・抽選（ファンクラブ会員向け）
 *     種類なし ＋ 「SANGA CREW」            → ファンクラブ会員向け
 *
 * **種類（kind）とは別に持つ。** kind は本文から日時を読むかどうかを決めているので
 * （`EXTRACTABLE_KINDS`）、画面の都合で変えると読む記事が変わってしまう。
 */
function labelOfArticle(title, category, kind) {
  const full = String(title || '');
  // 題の頭の `【M/D(曜)◯◯戦】` には相手クラブ名が入るので、会員の手掛かりからは外す。
  // ラインの印は頭の【】に入ることがあるので、ラインは題全体から読む。
  const body = full.replace(/^【[^】]*戦】/, '');
  let head = kind || '';
  const qualifiers = [];
  // ラインはグッズの発売にだけ添え、頭を `グッズ` に縮める。公式のグッズ欄にある催し
  // （記事22221のガチャの催しなど）には添えない。中身は催しで、ラインの名前は要らない（中川さん、2026-12-18）。
  if (kind === 'グッズの発売') {
    const found = GOODS_LINES.find(([pattern]) => pattern.test(full));
    if (found) { head = GOODS_HEAD; qualifiers.push(found[1]); }
  }
  if (category === 'ファンクラブ' || MEMBER_HINT.test(body)) {
    if (head) qualifiers.push(MEMBER_QUALIFIER);
    else head = MEMBER_QUALIFIER;
  }
  if (!head) return '';
  return qualifiers.length ? `${head}（${qualifiers.join('、')}）` : head;
}

/**
 * ラベルの括弧の中（添え）を配列で返す。添えが無ければ空。
 *
 * 記事から読んだ予定の題に添えるために使う（`generate-calendar-events.js`）。
 * 同じ時刻に「グッズ販売開始」が2件並んでも、`（クラブ公式）` `（LAB.）` で見分けられる。
 */
function qualifiersOfLabel(label) {
  const m = String(label || '').match(/^[^（）]+（([^（）]+)）$/);
  if (!m) return [];
  return m[1].split('、').filter((part) => LABEL_QUALIFIERS.has(part));
}

/** ラベルが上の形と語彙に収まっているか。検証で使う。 */
function isKnownLabel(label) {
  const m = String(label).match(/^([^（）]+)(?:（([^（）]+)）)?$/);
  if (!m || !LABEL_HEADS.has(m[1])) return false;
  if (m[2] === undefined) return true;
  const parts = m[2].split('、');
  return parts.every((part) => LABEL_QUALIFIERS.has(part)) && new Set(parts).size === parts.length;
}

/**
 * 日時を読みに行く種類。**形が揺れないものだけに絞っている。**
 *
 * ここに無い種類の記事からは、日時を1つも取らない。取れなくて困るより、
 * 間違った時刻が出るほうが困る。広げるときは実データで確かめてから。
 */
const EXTRACTABLE_KINDS = new Set(['当日券', 'グッズの発売', '応募・抽選', '交通・駐車', '場内の催し', '来場特典']);

/**
 * 申し込みの締切が出うる種類。
 *
 * **交通・駐車を入れているのは、応援バスの申込期間が同じ形で書かれるため**
 * （2026-09-11 の実測で `申込期間` の下に `9月9日(水)12:00～9月17日(木)15:00まで`）。
 * ファンクラブの入会期間（「ご入会」「入会(決済完了)」）は、種類が応募・抽選でも
 * 締切イベントにはしない。読み飛ばすのは `parse-news-times.js`。
 * バスの集合・出発の時刻は採らない。申し込んだ人にしか関係がなく、
 * 特典チケットの引換をフィードに出さないのと同じ理由で、全員の時系列には置かない。
 */
const DEADLINE_KINDS = new Set(['応募・抽選', '交通・駐車']);

/** 来場特典の種類。受け取りの開始は `tools/news-gifts.js` が読む。応募の締切は読まない。 */
const GIFT_KIND = '来場特典';

/** 試合が遠くても、公開から間もなければ本文を取りに行く種類（`fetch-news-articles.js`）。 */
const PUBLISHED_WINDOW_KINDS = new Set([...DEADLINE_KINDS, GIFT_KIND]);

/**
 * 種類をイベントIDに使う短い綴り。
 *
 * **IDに種類が要ります。** 「記事＋試合＋時刻」だけだと、同じ時刻の別イベントが
 * ぶつかって片方が消えます。実際、ACLアウェイの記事は開門と当日券がどちらも17:00で、
 * 当日券が黙って落ちていました（2026-09-14に発覚）。
 *
 * ICSのUIDに入るのでASCIIにします。**一度配ったIDは変えません。**
 */
const KIND_SLUGS = {
  '当日の流れ': 'flow',
  '物販ブース': 'booth',
  '当日券': 'sameday',
  '応募の締切': 'entry',
  '場内の催し': 'happening',
  // 手で足した記事22139の行（`-happening-`）と同じIDになるよう、場内の催しと同じ綴りにする。
  '来場特典': 'happening',
  'アウェイ席の前売': 'advance',
};

/** 催しの開催時刻が出うる種類。実測できたのは「場内の催し」だけ。 */
const HAPPENING_KINDS = new Set(['場内の催し']);

/**
 * ACLアウェイのチケット情報が出うる種類。
 *
 * **ふつう「チケットの販売」からは日時を読みません。** 国内のホーム戦は公式の常設ページ
 * （販売スケジュール表）から取っており、記事は同じことを書いているだけだからです。
 *
 * **ACLアウェイだけは違います。** 常設ページにも Jリーグチケットにも載らず、
 * **京都公式の記事が唯一の情報源**です（2026-09-08 の大田戦で確認）。
 *
 *     チケット販売について(アウェイサポーターエリア)
 *       当日発売：キックオフ2時間前（17:00～）
 *       前売販売：試合5日前（9/10）13:00～
 *
 * 相対表記（キックオフ2時間前）と絶対時刻が併記されるので、絶対のほうを採ります。
 */
const ACL_AWAY_TICKET_KINDS = new Set(['チケットの販売', '当日券']);

/**
 * 開門時刻のラベル。**直前の行に単独で置かれる。**
 *
 * ホーム戦の記事は「タイムスケジュール」の表に入場開始を書きますが、ACLアウェイの記事は
 * `開門時間` というラベルで単独に書きます（実測）。表が無くても読めるようにしておきます。
 */
const GATE_LABELS = /^(開門時間|開門|開門時刻|入場開始時間)$/;

/**
 * 催しの開始時刻に付くラベル。**完全一致だけを認める。**
 *
 * 置かれ方は2つある（どちらも `parse-news-times.js` の `readHappening()` が読む）。
 *
 * - 直前の行に単独で置かれる（`<dt>`/`<dd>`、見出し＋本文）。`配布時間` → `10:00～(キックオフ3時間前)`
 * - 同じ行に時刻が続く。表の `<th>`/`<td>` は本文にすると1行になる。`配布時間10:00～`
 *
 * ラベルが無ければ何も出さない。時刻だけ拾うと、店舗の営業時間や
 * 受け取りの案内まで催しの開始として並んでしまう。
 *
 * `配布時間` `抽選券配布時間` `設置時間` は 2026-12-02 に足した。記事22142（配布とブースが
 * どちらも 10:00～）、22136（配布 11:30～）、22058（抽選券配布 11:00～）で実測した。
 *
 * **入れないもの。** `受渡時間`・`当選発表`（ハーフタイムの話で、開始の予定ではない）、
 * `受付時間`（お詫び記事の電話窓口の営業時間が偽の予定になる。2026-09-11 の実測）、
 * `販売時間`（当日券は `readSameDayTicket()` が読む）、`終了時間`・`締切`・`日時`（広すぎる）。
 * **`/時間$/` のように緩めない。** 上の入れないものが全部当たる。
 */
const HAPPENING_LABEL_NAMES = [
  '開催時間', '実施時間', '開催時刻', '実施時刻', '時間',
  '配布時間', '抽選券配布時間', '設置時間',
];
const HAPPENING_LABELS = new RegExp(`^(?:${HAPPENING_LABEL_NAMES.join('|')})$`);
/**
 * 日付と時刻を一緒に書くラベル。**試合当日の日付が書かれているときだけ**催しの開始として読む。
 *
 * 記事22221（サンガチャフェスタ、2026-12-19 岡山戦）は見出し `日時` の下に
 * `12月19日(土) 10:00 ～ 16:00 (予定)` と書いていた。`日時` は上の HAPPENING_LABEL_NAMES に
 * 入れていない（広すぎる）ため、時刻が1つも出ていなかった（2026-12-18 発覚）。
 *
 * 広すぎるのは、申込期間・受付期間・別の日の催しにも `日時` が付くから。そこで
 * **行に書かれた月日がすべて試合日と同じ**ときだけ読む（`parse-news-times.js` の `datedHappeningFrom()`）。
 * 月日の無い行、別の日が混じる行は読まない。
 */
const DATED_HAPPENING_LABEL_NAMES = ['日時', '開催日時', '実施日時'];
const DATED_HAPPENING_LABELS = new RegExp(`^(?:${DATED_HAPPENING_LABEL_NAMES.join('|')})$`);
const DATED_HAPPENING_LABEL_INLINE = new RegExp(`^(?:${DATED_HAPPENING_LABEL_NAMES.join('|')})\\s*(?=\\d{1,2}[月/／])`);

/** 同じ行の形。ラベルの直後に空白（0文字以上）と `HH:MM` が来るときだけ当たる。 */
const HAPPENING_LABEL_INLINE = new RegExp(`^(?:${HAPPENING_LABEL_NAMES.join('|')})\\s*(?=\\d{1,2}[:：]\\d{2})`);

/**
 * 当日のタイムスケジュールに並ぶ説明を、こちらの言葉に直す。
 *
 * **`null` はその行を捨てるという意味。** キックオフと試合終了は matches.json に
 * 持っているので二重に出さない。意味の分からない行も出さない。
 * 時刻だけ出しても「何の時刻か」が分からなければ役に立たない。
 */
const TIMETABLE_ITEMS = [
  [/キックオフ|試合終了|ハーフタイム|終了後/, null],
  [/開門|入場/, '入場開始'],
  [/物販|グッズ|ショップ/, 'グッズ販売開始'],
  [/ブース|場外|広場|出店/, '場外ブース開始'],
  [/ウォームアップ|アップ開始|練習|選手入場/, 'ウォームアップ開始'],
];

/**
 * 当日券をどこで買うか。**同じ記事に2つ並ぶ。**
 *
 * 実測（2026-09-11の柏戦）では、オンラインが試合当日5:00から、スタジアムの窓口が
 * 16:00からだった。**11時間違う。** どちらの話かが分からないと、朝5時に
 * スタジアムへ行きかねない。
 *
 * 売り場の名前は公式の表記をそのまま使わず、ここで2語に畳む。
 */
const TICKET_PLACES = [
  [/売場|売り場|窓口|ボックス|BOX/, '窓口'],
  [/チケットサイト|Ｊリーグチケット|Jリーグチケット|オンライン|ウェブ|WEB/, 'オンライン'],
];

/** 売り場を2語のどちらかに畳む。分からなければ null（添えない）。 */
function placeOfTicket(text) {
  const body = String(text || '');
  for (const [pattern, place] of TICKET_PLACES) {
    if (pattern.test(body)) return place;
  }
  return null;
}

/**
 * 公式のカテゴリが「グッズ」の記事には当てない種類（2026-12-24）。
 *
 * 「先行」「一般発売」はグッズの売り方にも使う。記事22198（カレンダーのスタジアム先行販売）が
 * `チケットの販売` になっていた。カテゴリは公式が付けたもので題の言葉より確かなので、
 * グッズ欄の記事はチケットの行を飛ばして、下の行（`グッズの発売` など）に進める。
 * ほかのカテゴリの振り分けは変わらない。
 */
const GOODS_CATEGORY = 'グッズ';
const NOT_FOR_GOODS = new Set(['チケットの販売']);

/** タイムスケジュールから出しうるラベルの全部。 */
const TIMETABLE_LABELS = new Set(
  TIMETABLE_ITEMS.map(([, label]) => label).filter(Boolean),
);

/**
 * 題から記事の種類を決める。決められなければ null。
 * 公式のカテゴリは、グッズ欄の記事をチケットの種類にしないためだけに使う（`NOT_FOR_GOODS`）。
 *
 * 題の頭の `【M/D(曜)◯◯戦】` は対戦相手を示すだけなので、分類からは外す。
 * 相手クラブ名に「バス」などが含まれると誤って交通と判断してしまう。
 */
function kindOfTitle(title, category) {
  const body = String(title || '').replace(/^【[^】]*】/, '');
  for (const [pattern, kind] of ARTICLE_KINDS) {
    if (category === GOODS_CATEGORY && NOT_FOR_GOODS.has(kind)) continue;
    if (pattern.test(body)) return kind;
  }
  return null;
}

/** タイムスケジュールの説明をラベルに直す。捨てるときは null。 */
function labelOfTimetableItem(text) {
  const body = String(text || '');
  for (const [pattern, label] of TIMETABLE_ITEMS) {
    if (pattern.test(body)) return label;
  }
  return null;
}

module.exports = {
  ARTICLE_KINDS,
  KIND_SLUGS,
  ACL_AWAY_TICKET_KINDS,
  GATE_LABELS,
  DEADLINE_KINDS,
  GIFT_KIND,
  PUBLISHED_WINDOW_KINDS,
  HAPPENING_KINDS,
  HAPPENING_LABELS,
  HAPPENING_LABEL_INLINE,
  DATED_HAPPENING_LABELS,
  DATED_HAPPENING_LABEL_INLINE,
  TICKET_PLACES,
  placeOfTicket,
  KINDS,
  EXTRACTABLE_KINDS,
  TIMETABLE_ITEMS,
  TIMETABLE_LABELS,
  kindOfTitle,
  labelOfArticle,
  isKnownLabel,
  qualifiersOfLabel,
  labelOfTimetableItem,
};
