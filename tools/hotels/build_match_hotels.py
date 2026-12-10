"""アウェイ戦ごとのホテル候補 JSON を作る（楽天トラベル VacantHotelSearch）。

使い方:
  python tools/hotels/build_match_hotels.py --match-id sec14
  python tools/hotels/build_match_hotels.py --all-away          # これから行われる国内アウェイ戦すべて（非表示の試合は除く）
  python tools/hotels/build_match_hotels.py --all-home          # これから行われるサンガスタジアムのホーム戦すべて（非表示の試合は除く）
  python tools/hotels/build_match_hotels.py --match-id sec14 --response-file FIXTURE.json  # APIを呼ばず検証

チェックイン日が今日（Asia/Tokyo の暦日）以前の泊は、APIを呼ばずに前回の公開JSON
（public/data/hotels/{match_id}.json）のリストを残す。取り直すのは今日より先の泊だけ。
VacantHotelSearch は取得時点の空室しか返さないので、当日以降に取り直すと候補が減るため。

認証は環境変数 RAKUTEN_APP_ID / RAKUTEN_AFFILIATE_ID / RAKUTEN_ACCESS_KEY（GitHub Secrets 経由）。
値をログに出さず、リポジトリにも書かない。出力のリンクは楽天がアフィリエイトIDつきで返したURLのみ。
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

from models import HotelCandidate, PriceTier  # noqa: E402
from public_schema import build_hotel_index_entry, to_public_hotel_dict  # noqa: E402

ROOT_DIR = CURRENT_DIR.parent.parent
PUBLIC_DATA_DIR = ROOT_DIR / "public" / "data"
HOTELS_DIR = PUBLIC_DATA_DIR / "hotels"
HOTEL_INDEX_PATH = PUBLIC_DATA_DIR / "hotel-index.json"
MATCHES_PATH = PUBLIC_DATA_DIR / "matches.json"
STADIUMS_PATH = PUBLIC_DATA_DIR / "stadiums.json"
HOME_GUIDE_PATH = PUBLIC_DATA_DIR / "home-guide.json"

SEARCH_RADIUS_KM = 3          # スタジアムを中心に
STATION_RADIUS_KM = 1         # 最寄り駅を中心に
PER_AREA = 6                  # 1泊あたり、スタジアム周辺・駅周辺それぞれの上限
ADULT_NUM = 2
MAX_HOTELS = PER_AREA * 2
JST = timezone(timedelta(hours=9))


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def load_matches() -> list[dict]:
    return read_json(MATCHES_PATH).get("matches", []) if MATCHES_PATH.exists() else []


def load_stadiums() -> dict[str, dict]:
    """matches.json の venue（略称）から引く。"""
    data = read_json(STADIUMS_PATH)
    return {item["venue"]: item for item in data.get("stadiums", [])}


def find_match(match_id: str) -> dict:
    for match in load_matches():
        if match.get("id") == match_id:
            return match
    raise KeyError(f"Unknown match_id: {match_id}")


def match_day(match: dict) -> str:
    """試合日。未定なら最初の候補日（宿泊は前日から取るので、候補日の早いほう）。"""
    return match.get("match_date") or (match.get("date_candidates") or [""])[0]


def is_hidden(match: dict) -> bool:
    """matches.json で非表示（is_visible: false）にした試合か。キーが無い試合は表示扱い。

    敗退で消えた勝ち上がり枠などは、行を消さずに非表示にする（購読フィードの墓標の期限に使うため）。
    週1回の取得がその試合まで楽天APIを叩き、公開JSONと索引に載せないよう、--all-away / --all-home の対象から外す。
    アウェイ遠征ガイドの生成（tools/generate-away-guide.js）とホーム観戦ガイドも同じ判定で除いている。
    """
    return match.get("is_visible") is False


def upcoming_domestic_away(today: date) -> list[dict]:
    """これから行われる国内アウェイ戦。ACL と非表示の試合は除く。"""
    result = []
    for match in load_matches():
        if match.get("home_away") != "A" or match.get("competition") == "ACL" or is_hidden(match):
            continue
        day = match_day(match)
        if day and date.fromisoformat(day) > today:
            result.append(match)
    return result


def load_home_guide() -> dict:
    return read_json(HOME_GUIDE_PATH)


def upcoming_home(today: date, venues: list[str]) -> list[dict]:
    """これから行われるサンガスタジアムのホーム戦。ACL もホームは国内なので含める。非表示の試合は除く。"""
    result = []
    for match in load_matches():
        if match.get("home_away") != "H" or match.get("venue") not in venues or is_hidden(match):
            continue
        day = match_day(match)
        if day and date.fromisoformat(day) > today:
            result.append(match)
    return result


def base_station(stadium: dict) -> tuple[str, float, float] | None:
    """駅の周りで宿を探す中心。宿泊の拠点駅（hub_*）があればそれ、無ければ最寄り駅（station_*）。"""
    if stadium.get("hub_latitude") is not None:
        return stadium["hub_name"], stadium["hub_latitude"], stadium["hub_longitude"]
    if stadium.get("station_latitude") is not None:
        return stadium["station_name"], stadium["station_latitude"], stadium["station_longitude"]
    return None


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def price_tier(charge: int | None) -> str:
    if charge is None:
        return PriceTier.STANDARD
    if charge < 8000:
        return PriceTier.BUDGET
    return PriceTier.PREMIUM if charge >= 16000 else PriceTier.STANDARD


RAKUTEN_IMAGE_HOST = "img.travel.rakuten.co.jp"


def rakuten_image(url: str | None) -> str | None:
    """楽天トラベルの画像URLだけを https にそろえて通す。ほかのホストは捨てる。"""
    url = (url or "").strip()
    for scheme in ("https://", "http://"):
        if url.startswith(scheme + RAKUTEN_IMAGE_HOST + "/"):
            return "https://" + url[len(scheme):]
    return None


def review(info: dict) -> tuple[float | None, int | None]:
    try:
        count = int(info.get("reviewCount") or 0)
        average = float(info.get("reviewAverage") or 0)
    except (TypeError, ValueError):
        return None, None
    if count <= 0 or not 0 < average <= 5:
        return None, None
    return round(average, 2), count


def meal_label(room: dict) -> str | None:
    breakfast, dinner = room.get("withBreakfastFlag"), room.get("withDinnerFlag")
    if breakfast is None and dinner is None:
        return None
    if breakfast == 1 and dinner == 1:
        return "朝夕食付き"
    if breakfast == 1:
        return "朝食付き"
    if dinner == 1:
        return "夕食付き"
    return "食事なし"


def cheapest_plan(parts: list) -> dict | None:
    """その日・その人数で空いているプランのうち、1泊の合計料金がいちばん安いもの。

    VacantHotelSearch（formatVersion 1）は hotel の配列に {"roomInfo": [{"roomBasicInfo"}, {"dailyCharge"}]}
    をプランの数だけ並べる。roomBasicInfo の直後の dailyCharge をそのプランの料金とみなす。
    """
    best = None
    for part in parts:
        items = part.get("roomInfo") if isinstance(part, dict) else None
        if not isinstance(items, list):
            continue
        room = None
        for item in items:
            if not isinstance(item, dict):
                continue
            if "roomBasicInfo" in item:
                room = item["roomBasicInfo"] or {}
            elif "dailyCharge" in item and room is not None:
                try:
                    total = int((item["dailyCharge"] or {}).get("total") or 0)
                except (TypeError, ValueError):
                    total = 0
                if total > 0 and (best is None or total < best["total"]):
                    daily = item["dailyCharge"] or {}
                    best = {"total": total, "rakuten": daily.get("rakutenCharge"), "flag": daily.get("chargeFlag"), "plan": (room.get("planName") or room.get("roomName") or "").strip() or None, "meal": meal_label(room)}
                room = None
    return best


def parse_hotels(payload: dict, stadium: dict, stadium_id: str, area: str = "stadium") -> list[HotelCandidate]:
    """VacantHotelSearch の応答を内部モデルへ。hotelBasicInfo だけを使う。"""
    out: list[HotelCandidate] = []
    plans: list[dict | None] = []
    for entry in payload.get("hotels", []):
        info = next((part["hotelBasicInfo"] for part in entry.get("hotel", []) if "hotelBasicInfo" in part), None)
        if not info or not info.get("hotelInformationUrl"):
            continue
        lat, lon = info.get("latitude"), info.get("longitude")
        distance = station_distance = None
        if lat and lon:
            distance = round(haversine_km(float(lat), float(lon), stadium["latitude"], stadium["longitude"]), 1)
            base = base_station(stadium)
            if base:
                station_distance = round(haversine_km(float(lat), float(lon), base[1], base[2]), 1)
        charge = info.get("hotelMinCharge")  # 1部屋1泊の最安値の目安（楽天の説明）。日付・人数に関係しない
        parking = (info.get("parkingInformation") or "").strip()
        review_average, review_count = review(info)
        plan = cheapest_plan(entry.get("hotel", []))
        plans.append(plan)
        out.append(HotelCandidate(
            hotel_no=int(info["hotelNo"]),
            hotel_name=info.get("hotelName", ""),
            stadium_id=stadium_id,
            latitude=float(lat) if lat else None,
            longitude=float(lon) if lon else None,
            distance_km_from_stadium=distance,
            min_charge=int(charge) if charge else None,
            price_tier=price_tier(int(charge) if charge else None),
            parking_raw_text=parking or None,
            hotel_class_code_raw=info.get("hotelClassCode"),
            affiliate_url=info["hotelInformationUrl"],
            stadium_proximity=(distance is not None and distance <= 1.5),
            hotel_image_url=rakuten_image(info.get("hotelImageUrl")),
            hotel_thumbnail_url=rakuten_image(info.get("hotelThumbnailUrl")),
            review_average=review_average,
            review_count=review_count,
            nearest_station=(info.get("nearestStation") or "").strip() or None,
            stay_charge_total=plan["total"] if plan else None,
            stay_plan_name=plan["plan"] if plan else None,
            stay_meal=plan["meal"] if plan else None,
            area=area,
            distance_km_from_station=station_distance,
        ))
    # その日の料金が取れた宿を先に、安い順。取れなかった宿は目安の最安料金で後ろへ
    # total が人数分の合計かを確かめるための記録（Actions のログに出る。認証情報は含まない）
    sample = next((p for p in plans if p), None)
    if sample:
        print(f"  料金の確認: total={sample['total']} rakutenCharge={sample['rakuten']} chargeFlag={sample['flag']} 大人{ADULT_NUM}名")
    return out


def price_key(h: HotelCandidate) -> tuple:
    """その日の料金が取れた宿を先に安い順。取れなかった宿は目安の最安料金で後ろへ。"""
    return (h.stay_charge_total is None, h.stay_charge_total or 0, h.min_charge is None, h.min_charge or 0)


def merge_areas(stadium_hotels: list[HotelCandidate], station_hotels: list[HotelCandidate]) -> list[HotelCandidate]:
    """スタジアム周辺と駅周辺から、それぞれ安い順に PER_AREA 件まで選んで1列にする。
    両方の検索に出た宿は1件にまとめ、area を "both" にする。"""
    station_nos = {h.hotel_no for h in station_hotels}
    stadium_nos = {h.hotel_no for h in stadium_hotels}
    chosen: dict[int, HotelCandidate] = {}
    for group in (sorted(stadium_hotels, key=price_key), sorted(station_hotels, key=price_key)):
        taken = 0
        for h in group:
            if taken >= PER_AREA:
                break
            if h.hotel_no in chosen:
                continue
            if h.hotel_no in station_nos and h.hotel_no in stadium_nos:
                h.area = "both"
            chosen[h.hotel_no] = h
            taken += 1
    return sorted(chosen.values(), key=price_key)[:MAX_HOTELS]


def search(lat: float, lon: float, radius: float, checkin: date, response_file: str | None) -> dict:
    if response_file:
        return read_json(Path(response_file))
    from rakuten_client import search_vacant_hotels  # 認証情報が要るのでここで読む
    import requests

    try:
        return search_vacant_hotels(
            lat, lon, checkin.isoformat(), (checkin + timedelta(days=1)).isoformat(),
            adult_num=ADULT_NUM, search_radius=radius, hits=30,
        )
    except requests.HTTPError as error:
        # 404 は「条件に合う空室なし」。0件として扱う。URLにキーが入るので本文は出さない。
        if error.response is not None and error.response.status_code == 404:
            return {"hotels": []}
        code = error.response.status_code if error.response is not None else "?"
        raise RuntimeError(f"Rakuten API error HTTP {code}") from None
    finally:
        time.sleep(1.1)  # 楽天APIは1秒1リクエストまで


def fetch_night(stadium: dict, stadium_id: str, checkin: date, response_file: str | None) -> list[HotelCandidate]:
    """1泊ぶん。スタジアム周辺（半径3km）と、駅（宿泊の拠点駅か最寄り駅）の周辺（半径1km）を検索してまとめる。"""
    around_stadium = parse_hotels(search(stadium["latitude"], stadium["longitude"], SEARCH_RADIUS_KM, checkin, response_file), stadium, stadium_id, "stadium")
    around_station: list[HotelCandidate] = []
    base = base_station(stadium)
    if base:
        around_station = parse_hotels(search(base[1], base[2], STATION_RADIUS_KM, checkin, response_file), stadium, stadium_id, "station")
    return merge_areas(around_stadium, around_station)


def fetch_home_night(guide: dict, checkin: date, response_file: str | None) -> list[HotelCandidate]:
    """ホーム戦の1泊ぶん。スタジアム周辺の2軒（featured_hotels）を先頭に、スタジアム周辺のほかの宿、
    湯の花温泉など亀岡市内の宿（search_areas の2つめ以降）の順に並べる。区域ごとに安い順で PER_AREA 件まで。"""
    stadium = guide["stadium"]
    stadium_id = stadium["id"]
    featured_order = {h["hotel_no"]: i for i, h in enumerate(guide.get("featured_hotels", []))}
    featured: dict[int, HotelCandidate] = {}
    groups: list[list[HotelCandidate]] = []
    seen: set[int] = set()
    for area in guide.get("search_areas", []):
        found = parse_hotels(search(area["latitude"], area["longitude"], area["radius_km"], checkin, response_file), stadium, stadium_id, area["id"])
        rest = []
        for h in sorted(found, key=price_key):
            if h.hotel_no in seen:
                continue
            seen.add(h.hotel_no)
            if h.hotel_no in featured_order:
                h.area = "stadium"
                featured[h.hotel_no] = h
            else:
                rest.append(h)
        groups.append(rest[:PER_AREA])
    ordered = sorted(featured.values(), key=lambda h: featured_order[h.hotel_no])
    for group in groups:
        ordered += group
    return ordered


def home_hotel_dicts(hotels: list[HotelCandidate], guide: dict) -> list[dict]:
    featured = {h["hotel_no"] for h in guide.get("featured_hotels", [])}
    out = []
    for h in hotels:
        d = to_public_hotel_dict(h)
        if h.hotel_no in featured:
            d["featured"] = True
        out.append(d)
    return out


def build_home(match: dict, guide: dict, index: dict, response_file: str | None, today: date) -> bool:
    """ホーム戦1試合。取り直した泊があれば True。"""
    stadium = guide["stadium"]
    day = date.fromisoformat(match_day(match))
    before = day - timedelta(days=1)
    previous = load_previous(match["id"])
    if unchanged_previous(previous, before, day, today):
        return report_both_kept(match["id"], previous, "（ホーム）")
    pre, pre_fetched = night_hotels("pre", before, today, previous, lambda: home_hotel_dicts(fetch_home_night(guide, before, response_file), guide))
    same_day, same_fetched = night_hotels("same_day", day, today, previous, lambda: home_hotel_dicts(fetch_home_night(guide, day, response_file), guide))
    refetched = pre_fetched or same_fetched
    document = {
        "match_id": match["id"],
        "hotel_count": len(pre),
        "hotels": pre,
        "same_day_hotel_count": len(same_day),
        "same_day_hotels": same_day,
        "meta": {
            "match_id": match["id"],
            "stadium_id": stadium["id"],
            "match_date": match.get("match_date", ""),
            "checkin_date": before.isoformat(),
            "checkout_date": day.isoformat(),
            "same_day_checkin_date": day.isoformat(),
            "same_day_checkout_date": (day + timedelta(days=1)).isoformat(),
            "station_name": stadium["station_name"],
            "updated_at": updated_at_for(refetched, previous),
            "source": "Rakuten Travel API",
            "search_conditions": {"adult_num": ADULT_NUM, "up_class_num": 0, "low_class_num": 0, "search_radius": SEARCH_RADIUS_KM, "station_search_radius": SEARCH_RADIUS_KM},
        },
    }
    save_json(document, HOTELS_DIR / f"{match['id']}.json")
    entry = build_hotel_index_entry(match["id"], len(pre))
    entry.update(stadium_id=stadium["id"], checkin_date=before.isoformat(), checkout_date=day.isoformat(), data_path=f"data/hotels/{match['id']}.json")
    index["matches"] = [m for m in index.get("matches", []) if m.get("match_id") != match["id"]] + [entry]
    print(f"{match['id']}（ホーム）: 前泊{len(pre)}件 ({before}) / 当日泊{len(same_day)}件 ({day})")
    return refetched


# ---------- 今日以前の泊は取り直さない ----------
#
# VacantHotelSearch は取得時点で空いている部屋しか返さない。チェックイン日が当日になってから
# 取り直すと、候補が急に減る（2026-11-23 の acl-md5 浦項戦: 前泊が8件から4件）。
# チェックイン日が今日（Asia/Tokyo の暦日）以前の泊は API を呼ばず、前回の公開JSONを残す。
# 前泊と当日泊は別々に判定する。

NIGHTS = {
    # 泊: (配列, 件数, 前回のチェックイン日を持つ meta の項目)
    "pre": ("hotels", "hotel_count", "checkin_date"),
    "same_day": ("same_day_hotels", "same_day_hotel_count", "same_day_checkin_date"),
}


def keeps_previous(checkin: date, today: date) -> bool:
    """チェックイン日が今日以前なら取り直さない（前回のリストを残す）。時刻は見ない。"""
    return checkin <= today


def load_previous(match_id: str) -> dict | None:
    """前回の公開JSON。上書きする前に読む。無いか読めなければ None。"""
    path = HOTELS_DIR / f"{match_id}.json"
    if not path.exists():
        return None
    try:
        return read_json(path)
    except (OSError, json.JSONDecodeError):
        return None


def previous_night(previous: dict | None, night: str, checkin: date) -> list[dict] | None:
    """前回のその泊のリストを、順番も中身もそのまま返す。

    前回が無い・その泊の配列が無い・前回のチェックイン日が今回と違う（試合日が動いた）ときは None。
    宿を補ったり作ったりはしない。0件の前回は「データあり」なので空のリストを返す。
    """
    if not previous:
        return None
    key, _, meta_key = NIGHTS[night]
    hotels = previous.get(key)
    if not isinstance(hotels, list):
        return None
    if (previous.get("meta") or {}).get(meta_key) != checkin.isoformat():
        return None
    return hotels


def night_hotels(night: str, checkin: date, today: date, previous: dict | None, fetch) -> tuple[list[dict], bool]:
    """1泊ぶんのリストと、取り直したかどうか。

    今日より先の泊は fetch() で取り直す。今日以前の泊は API を呼ばず、前回のリストを残す。
    前回が使えなければ空にする（捏造しない）。
    """
    if not keeps_previous(checkin, today):
        return fetch(), True
    kept = previous_night(previous, night, checkin)
    if kept is None:
        print(f"  {'前泊' if night == 'pre' else '当日泊'} ({checkin}): チェックイン日が今日以前で、使える前回のリストが無いため0件（取り直していない）")
        return [], False
    print(f"  {'前泊' if night == 'pre' else '当日泊'} ({checkin}): 取り直していない（前回のリスト{len(kept)}件を残した）")
    return kept, False


def unchanged_previous(previous: dict | None, before: date, day: date, today: date) -> bool:
    """2泊とも今日以前で、前回のリストを両方そのまま使えるなら、ファイルを書き直さない。"""
    return (keeps_previous(before, today) and keeps_previous(day, today)
            and previous_night(previous, "pre", before) is not None
            and previous_night(previous, "same_day", day) is not None)


def updated_at_for(refetched: bool, previous: dict | None) -> str:
    """取り直した泊があれば今回の時刻。無ければ前回の時刻を残す（前回も無ければ今回の時刻）。"""
    if not refetched and previous and (previous.get("meta") or {}).get("updated_at"):
        return previous["meta"]["updated_at"]
    return now_jst()


def report_both_kept(match_id: str, previous: dict, label: str) -> bool:
    """2泊とも残すとき。ファイルも索引の行も書き換えない。"""
    print(f"{match_id}{label}: 2泊ともチェックイン日が今日以前のため、取り直していない"
          f"（前泊{len(previous['hotels'])}件 / 当日泊{len(previous['same_day_hotels'])}件をそのまま残した）")
    return False


def save_json(data: dict, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def now_jst() -> str:
    return datetime.now(JST).strftime("%Y-%m-%d %H:%M")


def build_one(match: dict, stadiums: dict[str, dict], index: dict, response_file: str | None, today: date) -> bool:
    """国内アウェイ戦1試合。取り直した泊があれば True。"""
    stadium = stadiums.get(match.get("venue", ""))
    if not stadium:
        raise KeyError(f"stadiums.json に venue がありません: {match.get('venue')}")
    stadium_id = stadium["id"]
    day = date.fromisoformat(match_day(match))
    before = day - timedelta(days=1)  # 前泊（試合前日に泊まって当日にスタジアムへ）
    previous = load_previous(match["id"])
    if unchanged_previous(previous, before, day, today):
        return report_both_kept(match["id"], previous, "")
    pre, pre_fetched = night_hotels("pre", before, today, previous, lambda: [to_public_hotel_dict(h) for h in fetch_night(stadium, stadium_id, before, response_file)])
    # 当日泊（試合のあとに泊まる）
    same_day, same_fetched = night_hotels("same_day", day, today, previous, lambda: [to_public_hotel_dict(h) for h in fetch_night(stadium, stadium_id, day, response_file)])
    refetched = pre_fetched or same_fetched
    document = {"match_id": match["id"], "hotel_count": len(pre), "hotels": pre}
    document["same_day_hotel_count"] = len(same_day)
    document["same_day_hotels"] = same_day
    document["meta"] = {
        "match_id": match["id"],
        "stadium_id": stadium_id,
        "match_date": match.get("match_date", ""),
        "checkin_date": before.isoformat(),
        "checkout_date": day.isoformat(),
        "same_day_checkin_date": day.isoformat(),
        "same_day_checkout_date": (day + timedelta(days=1)).isoformat(),
        "station_name": (base_station(stadium) or (None,))[0],
        "updated_at": updated_at_for(refetched, previous),
        "source": "Rakuten Travel API",
        "search_conditions": {"adult_num": ADULT_NUM, "up_class_num": 0, "low_class_num": 0, "search_radius": SEARCH_RADIUS_KM, "station_search_radius": STATION_RADIUS_KM},
    }
    save_json(document, HOTELS_DIR / f"{match['id']}.json")
    entry = build_hotel_index_entry(match["id"], len(pre))
    entry.update(stadium_id=stadium_id, checkin_date=before.isoformat(), checkout_date=day.isoformat(), data_path=f"data/hotels/{match['id']}.json")
    index["matches"] = [m for m in index.get("matches", []) if m.get("match_id") != match["id"]] + [entry]
    print(f"{match['id']}: 前泊{len(pre)}件 ({before}) / 当日泊{len(same_day)}件 ({day})")
    return refetched


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--match-id", action="append", default=[])
    parser.add_argument("--all-away", action="store_true")
    parser.add_argument("--all-home", action="store_true", help="サンガスタジアムのホーム戦（home-guide.json の venues）")
    parser.add_argument("--response-file", help="API応答の保存ファイル（検証用。APIは呼ばない）")
    parser.add_argument("--today", help="YYYY-MM-DD（検証用）。対象試合の選定と、泊ごとの取り直し判定（チェックイン日が今日以前なら取り直さない）に使う")
    args = parser.parse_args(argv)

    today = date.fromisoformat(args.today) if args.today else datetime.now(JST).date()
    matches = [find_match(i) for i in args.match_id]
    # 明示した試合は今までどおり取る。非表示なら気付けるよう注意だけ出す（止めない）。
    for match in matches:
        if is_hidden(match):
            print(f"注意: {match['id']} は is_visible: false（非表示）です", file=sys.stderr)
    if args.all_away:
        matches += upcoming_domestic_away(today)
    guide = load_home_guide()
    if args.all_home:
        matches += upcoming_home(today, guide.get("venues", []))
    if not matches:
        parser.error("--match-id / --all-away / --all-home のどれかを指定してください")

    stadiums = load_stadiums()
    index = read_json(HOTEL_INDEX_PATH) if HOTEL_INDEX_PATH.exists() else {"meta": {}, "matches": []}
    before_index = json.dumps(index, ensure_ascii=False, sort_keys=True)
    failures = 0
    refetched_any = False
    for match in matches:
        try:
            if match.get("home_away") == "H" and match.get("venue") in guide.get("venues", []):
                refetched_any |= build_home(match, guide, index, args.response_file, today)
            else:
                refetched_any |= build_one(match, stadiums, index, args.response_file, today)
        except Exception as error:  # 1試合の失敗で全体を止めない。キーは例外文に入れていない
            failures += 1
            print(f"{match['id']}: 失敗 {error}", file=sys.stderr)
    # 索引の時刻は、どれか1試合でも取り直したときだけ進める。
    if refetched_any:
        index["meta"].update(updated_at=now_jst(), source="Rakuten Travel API", season="2026-27")
    index["matches"].sort(key=lambda m: m["match_id"])
    if refetched_any or json.dumps(index, ensure_ascii=False, sort_keys=True) != before_index:
        save_json(index, HOTEL_INDEX_PATH)
    return 1 if failures == len(matches) else 0


if __name__ == "__main__":
    raise SystemExit(main())
