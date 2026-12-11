// ホテル候補の宿泊日が、いまの日程（matches.json）と合っているかを判定する。
// ブラウザ（ホーム観戦ガイド）では window.SangaHotelNights、Node（tools/generate-away-guide.js）では require で使う。
//
// ホテルの公開JSON（data/hotels/{id}.json と hotel-index.json）は週1回の取得で書き換わる。
// そのあいだに試合日が動いたり未定になったりすると、古い日付の宿が「前泊」「当日泊」として出てしまう。
// そこで、前泊＝試合日の前日・当日泊＝試合日になっていない宿はガイドに出さない（2026-12-11）。
// 試合日は確定日、無ければ候補日の早いほう（tools/hotels/build_match_hotels.py の match_day と同じ）。
// 試合日も候補日も無い試合は、どの宿も出さない。日付が決まれば週次の取得で正しい日付の宿が入り、また出る。
(function (root) {
  "use strict";

  var ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

  function matchDay(match) {
    if (!match) return "";
    var day = match.match_date || (match.date_candidates && match.date_candidates.length ? match.date_candidates[0] : "");
    return ISO_DAY.test(day || "") ? day : "";
  }

  // 暦日の前日。時差の影響を受けないよう UTC で数える。
  function dayBefore(day) {
    var d = new Date(day + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  // いまの日程での前泊・当日泊のチェックイン日。試合日が無ければ null。
  function expectedNights(match) {
    var day = matchDay(match);
    if (!day) return null;
    return { before: dayBefore(day), same: day };
  }

  // meta はホテルの公開JSONの meta か、hotel-index.json の項目（checkin_date だけを持つ）。
  // 前泊（checkin_date）は必ず合っていること。当日泊（same_day_checkin_date）は書いてあれば合っていること。
  function isCurrent(match, meta) {
    var nights = expectedNights(match);
    if (!nights || !meta) return false;
    if (meta.checkin_date !== nights.before) return false;
    if (meta.same_day_checkin_date != null && meta.same_day_checkin_date !== nights.same) return false;
    return true;
  }

  var api = { matchDay: matchDay, expectedNights: expectedNights, isCurrent: isCurrent };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.SangaHotelNights = api;
})(typeof window !== "undefined" ? window : globalThis);
