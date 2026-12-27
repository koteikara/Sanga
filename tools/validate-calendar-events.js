#!/usr/bin/env node

/**
 * calendar-events の検証。
 *
 * 仕様は docs/supporter-timeline-design.md の「情報モデル」「日時の確からしさ」
 * 「販売段階は8つある」を正とする。検証なしで公開データを増やさない方針のための道具。
 *
 * 使い方: node tools/validate-calendar-events.js <calendar-events.json> [--matches <path>]
 */

const fs = require('fs');
const path = require('path');
const { isKnownLabel } = require('./news-kinds.js');

const repoRoot = path.resolve(__dirname, '..');
const DEFAULT_MATCHES = path.join(repoRoot, 'public', 'data', 'matches.json');

const PRECISIONS = new Set(['datetime', 'date', 'candidates', 'unknown']);
const TYPES = new Set(['ticket', 'entry', 'event', 'goods', 'match', 'personal']);
const ACTION_TYPES = new Set(['action', 'information', 'personal']);
const SOURCES = new Set(['official', 'personal']);
const STATUSES = new Set(['confirmed', 'tentative']);
const TICKET_KINDS = new Set(['sale', 'benefit_exchange', 'unscheduled', 'away_sale', 'same_day']);
const GRADES = new Set(['platinum', 'gold', 'regular', 'kids']);
// `before_sale` は「行に『発売前』と書いてある」ときだけ持つ。
// 行そのものが無いことは、いまも「発売前」を意味しない
// （docs/supporter-timeline-design.md「アウェイ戦のチケット」）。
const AWAY_STATES = new Set(['on_sale', 'before_sale', 'sold_out', 'unknown']);

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const UTC_STAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/;

const errors = [];

function addError(location, message) {
  errors.push(`${location}: ${message}`);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function checkAudience(location, audience) {
  if (audience === undefined) return;
  if (audience === null || typeof audience !== 'object' || Array.isArray(audience)) {
    addError(location, 'audience はオブジェクトである必要があります');
    return;
  }
  Object.keys(audience).forEach((key) => {
    if (key !== 'fc_grade' && key !== 'season_ticket') {
      addError(location, `audience に知らないキーがあります: ${key}`);
    }
  });
  if (hasOwn(audience, 'season_ticket') && typeof audience.season_ticket !== 'boolean') {
    addError(location, 'audience.season_ticket は真偽値である必要があります');
  }
  if (hasOwn(audience, 'fc_grade')) {
    if (!Array.isArray(audience.fc_grade) || audience.fc_grade.length === 0) {
      addError(location, 'audience.fc_grade は1件以上の配列である必要があります');
      return;
    }
    audience.fc_grade.forEach((grade) => {
      if (!GRADES.has(grade)) addError(location, `audience.fc_grade に知らない会員種別があります: ${grade}`);
    });
  }
}

/** 日時の確からしさと、starts_at / date_candidates の組み合わせを突き合わせる。 */
function checkDates(location, event) {
  const precision = event.date_precision;
  const candidates = Array.isArray(event.date_candidates) ? event.date_candidates : [];

  if (!Array.isArray(event.date_candidates)) {
    addError(location, 'date_candidates は配列である必要があります');
  }
  candidates.forEach((value) => {
    if (!DATE_PATTERN.test(value)) addError(location, `date_candidates の日付が不正です: ${value}`);
  });

  if (precision === 'datetime' || precision === 'date') {
    if (!DATETIME_PATTERN.test(event.starts_at || '')) {
      addError(location, `starts_at は ISO 8601（+09:00付き）である必要があります: ${event.starts_at}`);
    }
    if (candidates.length > 0) {
      addError(location, `date_precision が ${precision} のとき date_candidates は空である必要があります`);
    }
  } else if (precision === 'candidates') {
    if (isNonEmptyString(event.starts_at)) {
      addError(location, 'date_precision が candidates のとき starts_at は空である必要があります');
    }
    // 候補が1件のこともある（日付は挙がっているが確定していない）。matches.json の第32節がその例。
    if (candidates.length < 1) {
      addError(location, 'date_precision が candidates のとき date_candidates が必要です');
    }
  } else if (precision === 'unknown') {
    if (isNonEmptyString(event.starts_at)) {
      addError(location, 'date_precision が unknown のとき starts_at は空である必要があります');
    }
    if (candidates.length > 0) {
      addError(location, 'date_precision が unknown のとき date_candidates は空である必要があります');
    }
  }

  if (isNonEmptyString(event.ends_at)) {
    if (!DATETIME_PATTERN.test(event.ends_at)) {
      addError(location, `ends_at は ISO 8601（+09:00付き）である必要があります: ${event.ends_at}`);
    } else if (isNonEmptyString(event.starts_at) && event.ends_at < event.starts_at) {
      addError(location, 'ends_at が starts_at より前です');
    }
  }
}

function checkEvent(event, index, matchIds) {
  const location = `events[${index}]${event && event.id ? ` (${event.id})` : ''}`;

  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    addError(location, 'イベントはオブジェクトである必要があります');
    return;
  }

  ['id', 'starts_at', 'ends_at', 'date_precision', 'date_candidates', 'type', 'title',
    'source', 'action_type', 'match_ids', 'status', 'is_visible'].forEach((key) => {
    if (!hasOwn(event, key)) addError(location, `${key} がありません`);
  });

  if (!isNonEmptyString(event.id)) addError(location, 'id が空です');
  if (!isNonEmptyString(event.title)) addError(location, 'title が空です');
  if (!PRECISIONS.has(event.date_precision)) addError(location, `date_precision が不正です: ${event.date_precision}`);
  if (!TYPES.has(event.type)) addError(location, `type が不正です: ${event.type}`);
  if (!ACTION_TYPES.has(event.action_type)) addError(location, `action_type が不正です: ${event.action_type}`);
  if (!SOURCES.has(event.source)) addError(location, `source が不正です: ${event.source}`);
  if (!STATUSES.has(event.status)) addError(location, `status が不正です: ${event.status}`);
  if (typeof event.is_visible !== 'boolean') addError(location, 'is_visible は真偽値である必要があります');

  if (hasOwn(event, 'ticket_kind') && !TICKET_KINDS.has(event.ticket_kind)) {
    addError(location, `ticket_kind が不正です: ${event.ticket_kind}`);
  }
  if (event.type === 'ticket' && !hasOwn(event, 'ticket_kind')) {
    addError(location, 'type が ticket のとき ticket_kind が必要です');
  }

  if (event.source === 'personal' || event.action_type === 'personal' || event.type === 'personal') {
    addError(location, '公開データに個人の予定を含めません');
  }

  checkDates(location, event);
  checkAudience(location, event.audience);

  if (!Array.isArray(event.match_ids)) {
    addError(location, 'match_ids は配列である必要があります');
  } else {
    event.match_ids.forEach((id) => {
      if (!matchIds.has(id)) addError(location, `match_ids に matches.json にない試合IDがあります: ${id}`);
    });
  }

  // 誤情報対策として、実データには出典を必須にする。作り物のサンプルは対象外。
  if (!event.is_sample && !isNonEmptyString(event.source_url)) {
    addError(location, 'source_url がありません（実データには出典が必要です）');
  }
  if (!event.is_sample && !isNonEmptyString(event.source_checked_at)) {
    addError(location, 'source_checked_at がありません');
  }
  if (isNonEmptyString(event.source_checked_at) && !DATE_PATTERN.test(event.source_checked_at)) {
    addError(location, `source_checked_at の日付が不正です: ${event.source_checked_at}`);
  }

  // 版はカレンダー側が更新を判断する材料。壊れた値を配ると更新が届かなくなる。
  if (hasOwn(event, 'calendar_sequence')) {
    if (!Number.isInteger(event.calendar_sequence) || event.calendar_sequence < 0) {
      addError(location, `calendar_sequence は0以上の整数である必要があります: ${event.calendar_sequence}`);
    }
  }
  if (hasOwn(event, 'calendar_last_modified') && !UTC_STAMP_PATTERN.test(event.calendar_last_modified)) {
    addError(location, `calendar_last_modified はUTCの日時である必要があります: ${event.calendar_last_modified}`);
  }
  if (hasOwn(event, 'calendar_sequence') !== hasOwn(event, 'calendar_last_modified')) {
    addError(location, 'calendar_sequence と calendar_last_modified は両方そろえてください');
  }
}

/** クラブの販売スケジュールで売る大会。先行5段階＋特典引換3件の8件規則の対象。 */
const EIGHT_STAGE_COMPETITIONS = new Set(['J1', 'ACL']);

/**
 * 非表示の試合（matches.json の `is_visible: false`）だけに結び付く予定は出さない。
 * 敗退で無くなった勝ち上がり枠は、行を残して非表示にする（tools/generate-calendar-events.js）。
 * 出してしまうと、年間スケジュールから消えた試合がタイムラインと購読フィードに残る。
 */
function checkHiddenMatches(events, hiddenMatchIds) {
  events.forEach((event, index) => {
    const ids = event && Array.isArray(event.match_ids) ? event.match_ids : [];
    if (ids.length && ids.every((id) => hiddenMatchIds.has(id))) {
      const location = `events[${index}]${event.id ? ` (${event.id})` : ''}`;
      addError(location, `非表示の試合（is_visible: false）の予定です: ${ids.join(', ')}`);
    }
  });
}

function checkTicketStages(events, matchesById) {
  // 1試合の販売は先行5段階と特典チケット引換3件。段階が欠けたり重複したら知らせる。
  // この8件はJ1とACLのホーム戦（クラブが売る）に限る。天皇杯はJFAが売り、段階の構成が違う。
  const byMatch = new Map();
  events.forEach((event) => {
    // 8件の規則はホーム戦の販売段階のもの。アウェイ席は段階が無く、0件か1件。
    // 当日券は公式の販売スケジュール表に載らない別口で、記事から読む。段階には数えない。
    if (!event || event.type !== 'ticket') return;
    if (event.ticket_kind === 'unscheduled' || event.ticket_kind === 'away_sale') return;
    if (event.ticket_kind === 'same_day') return;
    const matchId = (event.match_ids || [])[0];
    if (!matchId) return;
    if (!byMatch.has(matchId)) byMatch.set(matchId, []);
    byMatch.get(matchId).push(event);
  });

  byMatch.forEach((list, matchId) => {
    const suffixes = list.map((event) => event.id.replace(`ticket-${matchId}-`, ''));
    const unique = new Set(suffixes);
    if (unique.size !== suffixes.length) {
      addError(`match ${matchId}`, 'チケットイベントのIDが重複しています');
    }
    const match = matchesById && matchesById.get(matchId);
    if (match && !EIGHT_STAGE_COMPETITIONS.has(match.competition)) return;
    if (list.length !== 8) {
      addError(`match ${matchId}`, `チケットイベントが8件ではありません: ${list.length}件`);
    }
  });
}

/**
 * アウェイ戦の販売状態。予定ではなく状態なので、events とは別に持つ。
 * 状態には「いつ時点か」が必ず要る。
 *
 * `before_sale`（まだ発売していない）は持たない。Jリーグチケットに載っていない理由が、
 * 未発売なのか別のプレイガイドで売っているのか区別できないため。
 */
function checkAwayTickets(list, awayMatchIds, allMatchIds) {
  if (list === undefined) return;
  if (!Array.isArray(list)) {
    addError('away_tickets', '配列である必要があります');
    return;
  }

  const seen = new Set();
  list.forEach((item, index) => {
    const location = `away_tickets[${index}]`;
    if (!item || typeof item !== 'object') {
      addError(location, 'オブジェクトである必要があります');
      return;
    }
    if (!isNonEmptyString(item.match_id)) {
      addError(location, 'match_id がありません');
    } else if (!allMatchIds.has(item.match_id)) {
      addError(location, `matches.json にない試合IDです: ${item.match_id}`);
    } else if (!awayMatchIds.has(item.match_id)) {
      addError(location, `アウェイ戦ではありません: ${item.match_id}`);
    } else if (seen.has(item.match_id)) {
      addError(location, `match_id が重複しています: ${item.match_id}`);
    }
    seen.add(item.match_id);

    if (!AWAY_STATES.has(item.state)) {
      addError(location, `state が不正です: ${item.state}`);
    }
    if (!isNonEmptyString(item.checked_at) || !DATE_PATTERN.test(item.checked_at)) {
      addError(location, `checked_at の日付が不正です: ${item.checked_at}`);
    }
    if (!isNonEmptyString(item.source_url)) {
      addError(location, 'source_url がありません（状態にも出典が要る）');
    }
  });
}

/**
 * 記事から読み取ったイベント。
 *
 * **出典と種類を欠かさない。** 公式の販売スケジュール表から取るチケットと違い、
 * これは記事の本文を機械が読んだものなので、読み違えが起きうる。
 * 画面で見分けが付くよう `derived_from` を必ず持たせ、`news_kind` は決めた語彙に限る。
 */
const NEWS_KINDS = new Set(['当日の流れ', '物販ブース', '当日券', '応募の締切', '場内の催し', '来場特典', 'アウェイ席の前売']);
const DERIVED = new Set(['news_article', 'news_article_edited']);

function checkNewsTimes(events) {
  events.forEach((event, index) => {
    if (!event.derived_from) return;
    const location = `events[${index}]`;
    if (!DERIVED.has(event.derived_from)) {
      addError(location, `derived_from が不正です: ${event.derived_from}`);
    }
    if (!NEWS_KINDS.has(event.news_kind)) {
      addError(location, `news_kind が不正です: ${event.news_kind}`);
    }
    if (!isNonEmptyString(event.source_url)) {
      addError(location, '出典がありません。記事から読んだ日時は出典なしに出しません');
    }
    if (event.date_precision !== 'datetime') {
      addError(location, `記事から読んだ日時は datetime だけです: ${event.date_precision}`);
    }
    if ((event.match_ids || []).length !== 1) {
      addError(location, '試合が1つに決まっていません');
    }
  });
}

/**
 * 試合ごとの公式の案内。
 *
 * **日時も題も持たないことを、ここで担保する。** 記事の中の時刻は揺れるので層1では扱わず
 * （docs/supporter-timeline-design.md の「イベント・配布・物販の取り込み」）、
 * 公式の記事タイトルは保存も転載もしない（「利用規約から決めたこと」）。
 * うっかり足したときに、検証で止める。
 */
/** 案内1件が持ってよい項目。題（title）や日時（starts_at）はここに無い。 */
const NEWS_ARTICLE_KEYS = new Set(['published_on', 'category', 'label', 'source_url']);

function checkNews(news, allMatchIds) {
  if (news === undefined || news === null) return;
  if (typeof news !== 'object' || Array.isArray(news)) {
    addError('news', 'オブジェクトである必要があります');
    return;
  }
  if (!isNonEmptyString(news.checked_at) || !DATE_PATTERN.test(news.checked_at)) {
    addError('news', `checked_at の日付が不正です: ${news.checked_at}`);
  }
  if (!Array.isArray(news.by_match)) {
    addError('news.by_match', '配列である必要があります');
    return;
  }

  const seen = new Set();
  news.by_match.forEach((item, index) => {
    const location = `news.by_match[${index}]`;
    if (!item || typeof item !== 'object') {
      addError(location, 'オブジェクトである必要があります');
      return;
    }
    if (!isNonEmptyString(item.match_id)) {
      addError(location, 'match_id がありません');
    } else if (!allMatchIds.has(item.match_id)) {
      addError(location, `matches.json にない試合IDです: ${item.match_id}`);
    } else if (seen.has(item.match_id)) {
      addError(location, `match_id が重複しています: ${item.match_id}`);
    }
    seen.add(item.match_id);

    const articles = Array.isArray(item.articles) ? item.articles : null;
    if (!articles) {
      addError(location, 'articles が配列ではありません');
      return;
    }
    if (item.count !== articles.length) {
      addError(location, `count が articles の件数と合いません: ${item.count} / ${articles.length}`);
    }
    articles.forEach((article, articleIndex) => {
      const where = `${location}.articles[${articleIndex}]`;
      if (!article || typeof article !== 'object') {
        addError(where, 'オブジェクトである必要があります');
        return;
      }
      if (!isNonEmptyString(article.published_on) || !DATE_PATTERN.test(article.published_on)) {
        addError(where, `published_on の日付が不正です: ${article.published_on}`);
      }
      if (!isNonEmptyString(article.category)) addError(where, 'category がありません');
      if (!isNonEmptyString(article.source_url)) addError(where, 'source_url がありません');
      // ラベルはそのまま画面に出る。**決めた語彙と形だけ**を認める。題やその一部が
      // ここに紛れ込むと、そのまま画面に出てしまう。
      if (article.label !== undefined && !isKnownLabel(article.label)) {
        addError(where, `label は tools/news-kinds.js の語彙と形だけです: ${article.label}`);
      }
      const extraKeys = Object.keys(article).filter((key) => !NEWS_ARTICLE_KEYS.has(key));
      if (extraKeys.length) {
        addError(where, `知らない項目があります: ${extraKeys.join(', ')}（持つのは公開日・カテゴリ・ラベル・リンクだけ）`);
      }
      if (article.title !== undefined) {
        addError(where, '題（title）は持ちません。公式の記事タイトルは保存も転載もしません');
      }
      if (article.starts_at !== undefined) {
        addError(where, '日時（starts_at）は持ちません。記事の中の時刻は層1では扱いません');
      }
    });
  });
}

/**
 * アウェイ席の発売イベント。ホーム戦の8段階とは別の規則で見る。
 * 特典チケットはホーム戦のチケットに引き換えるものなので、アウェイ戦には出ない。
 */
function checkAwaySales(events, awayMatchIds) {
  const perMatch = new Map();
  events.forEach((event, index) => {
    if (!event || event.type !== 'ticket') return;
    const matchId = (event.match_ids || [])[0];
    if (!matchId) return;

    if (event.ticket_kind === 'away_sale') {
      if (!awayMatchIds.has(matchId)) {
        addError(`events[${index}]`, `away_sale はアウェイ戦だけです: ${matchId}`);
      }
      const audience = event.audience || {};
      if (Object.keys(audience).length > 0) {
        addError(`events[${index}]`, 'away_sale に audience は付きません（相手クラブの販売で、SANGA CREW の等級は効かない）');
      }
      perMatch.set(matchId, (perMatch.get(matchId) || 0) + 1);
      return;
    }

    if (awayMatchIds.has(matchId) && event.ticket_kind === 'benefit_exchange') {
      addError(`events[${index}]`, `アウェイ戦に特典チケット引換は出ません: ${matchId}`);
    }
  });

  perMatch.forEach((count, matchId) => {
    if (count > 1) addError(`match ${matchId}`, `away_sale が1件を超えています: ${count}件`);
  });
}

function main(argv) {
  const positional = [];
  let matchesPath = DEFAULT_MATCHES;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--matches') { matchesPath = argv[i += 1]; continue; }
    if (argv[i] === '-h' || argv[i] === '--help') {
      console.error('使い方: node tools/validate-calendar-events.js <calendar-events.json> [--matches <path>]');
      return 0;
    }
    positional.push(argv[i]);
  }

  if (positional.length === 0) {
    console.error('使い方: node tools/validate-calendar-events.js <calendar-events.json> [--matches <path>]');
    return 1;
  }

  const targetPath = positional[0];
  let data;
  let matches;
  let matchIds;
  let awayMatchIds;
  try {
    data = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
    const rawMatches = JSON.parse(fs.readFileSync(matchesPath, 'utf8'));
    matches = Array.isArray(rawMatches) ? rawMatches : rawMatches.matches;
    matchIds = new Set(matches.map((match) => match.id));
    awayMatchIds = new Set(matches.filter((match) => match.home_away === 'A').map((match) => match.id));
  } catch (error) {
    console.error(`読み込みに失敗しました: ${error.message}`);
    return 1;
  }

  if (!Array.isArray(data.events)) {
    console.error('events が配列ではありません');
    return 1;
  }

  const seen = new Set();
  data.events.forEach((event, index) => {
    checkEvent(event, index, matchIds);
    if (event && isNonEmptyString(event.id)) {
      if (seen.has(event.id)) addError(`events[${index}]`, `id が重複しています: ${event.id}`);
      seen.add(event.id);
    }
  });

  checkHiddenMatches(data.events, new Set(matches.filter((match) => match.is_visible === false).map((match) => match.id)));
  checkTicketStages(data.events, new Map(matches.map((match) => [match.id, match])));
  checkAwaySales(data.events, awayMatchIds);
  checkAwayTickets(data.away_tickets, awayMatchIds, matchIds);
  checkNews(data.news, matchIds);
  checkNewsTimes(data.events || []);

  if (Array.isArray(data.skipped)) {
    data.skipped.forEach((item, index) => {
      if (!item || !isNonEmptyString(item.url)) addError(`skipped[${index}]`, 'url がありません');
      if (!item || !isNonEmptyString(item.reason)) addError(`skipped[${index}]`, 'reason がありません');
    });
  }

  if (errors.length > 0) {
    console.error(`calendar-events の検証に失敗しました（${errors.length}件）:`);
    errors.forEach((message) => console.error(`  ${message}`));
    return 1;
  }

  const ticketCount = data.events.filter((event) => event.type === 'ticket').length;
  const sampleCount = data.events.filter((event) => event.is_sample).length;
  console.log(`calendar-events の検証に成功しました: ${path.relative(repoRoot, path.resolve(targetPath))}`);
  console.log(`  イベント${data.events.length}件（チケット${ticketCount}件・作り物${sampleCount}件）、取り込まなかった記事${(data.skipped || []).length}件`);
  if (Array.isArray(data.away_tickets)) {
    const byState = data.away_tickets.reduce((counts, item) => {
      counts[item.state] = (counts[item.state] || 0) + 1;
      return counts;
    }, {});
    const breakdown = Object.entries(byState).map(([key, count]) => `${key}${count}件`).join('・');
    const detail = breakdown ? `（${breakdown}）` : '';
    console.log(`  アウェイ戦の掲載${data.away_tickets.length}件${detail}。載っていない試合は「発売前」ではなく、状態が分からない`);
  }
  if (data.news && Array.isArray(data.news.by_match)) {
    console.log(`  公式の案内${data.news.linked_count}件を${data.news.by_match.length}試合に結び付けた（一覧${data.news.article_count}件中）`);
  }
  const derived = (data.events || []).filter((event) => event.derived_from);
  if (derived.length) {
    const byKind = derived.reduce((counts, event) => {
      counts[event.news_kind] = (counts[event.news_kind] || 0) + 1;
      return counts;
    }, {});
    const detail = Object.entries(byKind).map(([kind, count]) => `${kind}${count}件`).join('・');
    console.log(`  記事から読んだ日時${derived.length}件（${detail}）。出典と種類はすべて揃っている`);
  }
  return 0;
}

process.exit(main(process.argv.slice(2)));
