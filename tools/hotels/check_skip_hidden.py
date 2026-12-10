"""非表示の試合（matches.json の is_visible: false）のホテルを取らないことを確かめる。

実APIは呼ばない。load_matches() を作り物の試合リストに差し替え、
main() では build_one / build_home を記録用の関数に、search() を呼ばれたら失敗にする関数に差し替える。
書き出し先は一時ディレクトリ。公開中の public/data/hotels/ と hotel-index.json は読みも書きもしない。

敗退した勝ち上がり枠などは、行を消さずに is_visible: false にする（購読フィードの墓標の期限に使うため）。
その枠に home_away: "A" が付いていると、週1回の取得が楽天APIを叩いて公開JSONと索引に載せてしまう。

  python3 tools/hotels/check_skip_hidden.py
"""

from __future__ import annotations

import io
import sys
import tempfile
from contextlib import redirect_stderr
from datetime import date
from pathlib import Path

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_match_hotels as bmh  # noqa: E402

REAL_LOAD_MATCHES = bmh.load_matches
REAL_HOTELS_DIR = bmh.HOTELS_DIR
REAL_INDEX_PATH = bmh.HOTEL_INDEX_PATH
REAL_BUILD_ONE = bmh.build_one
REAL_BUILD_HOME = bmh.build_home
REAL_SEARCH = bmh.search

failures: list[str] = []


def expect(condition: bool, message: str) -> None:
    if not condition:
        failures.append(message)


def ids(matches: list[dict]) -> list[str]:
    return sorted(match["id"] for match in matches)


# 試合は作り物（2030年）。ホームの会場だけ home-guide.json の venues から取る（ホームの判定に使うため）。
guide = bmh.load_home_guide()
HOME_VENUE = guide["venues"][0]
AWAY_VENUE = "作り物スタジアム"
TODAY = date(2030, 5, 1)
FAKE_MATCHES = [
    {"id": "away-visible", "home_away": "A", "competition": "J1", "venue": AWAY_VENUE, "match_date": "2030-05-11", "is_visible": True},
    {"id": "away-hidden", "home_away": "A", "competition": "EMP", "venue": AWAY_VENUE, "match_date": "2030-05-14", "is_visible": False},
    {"id": "away-acl", "home_away": "A", "competition": "ACL", "venue": AWAY_VENUE, "match_date": "2030-05-20", "is_visible": True},
    {"id": "away-past", "home_away": "A", "competition": "J1", "venue": AWAY_VENUE, "match_date": "2030-04-20", "is_visible": True},
    {"id": "away-nokey", "home_away": "A", "competition": "LEV", "venue": AWAY_VENUE, "match_date": "2030-05-18"},
    {"id": "home-visible", "home_away": "H", "competition": "J1", "venue": HOME_VENUE, "match_date": "2030-05-17", "is_visible": True},
    {"id": "home-hidden", "home_away": "H", "competition": "EMP", "venue": HOME_VENUE, "match_date": "2030-05-24", "is_visible": False},
]
HIDDEN_IDS = {"away-hidden", "home-hidden"}

bmh.load_matches = lambda: [dict(match) for match in FAKE_MATCHES]

# --- 1. upcoming_domestic_away: 表示のアウェイとキーが無いアウェイだけ ------------------
away = ids(bmh.upcoming_domestic_away(TODAY))
expect(away == ["away-nokey", "away-visible"],
       f"upcoming_domestic_away: 表示のアウェイとキーが無いアウェイだけのはず（{away}）")
expect("away-hidden" not in away, "upcoming_domestic_away: 非表示のアウェイを返している")

# --- 2. upcoming_home: 非表示のホームを返さない ------------------------------------------
home = ids(bmh.upcoming_home(TODAY, guide.get("venues", [])))
expect(home == ["home-visible"], f"upcoming_home: 表示のホームだけのはず（{home}）")

# --- 3. main(): 非表示の試合の id が取得にも書き出しにも渡らない -------------------------
built: list[tuple[str, str]] = []
searched: list[str] = []


def record_one(match, stadiums, index, response_file, today):
    built.append(("away", match["id"]))
    return False


def record_home(match, guide, index, response_file, today):
    built.append(("home", match["id"]))
    return False


def no_search(*args, **kwargs):
    searched.append(repr(args))
    raise AssertionError("楽天APIを呼ぼうとしました")


bmh.build_one = record_one
bmh.build_home = record_home
bmh.search = no_search

with tempfile.TemporaryDirectory() as tmp:
    bmh.HOTELS_DIR = Path(tmp) / "hotels"
    bmh.HOTEL_INDEX_PATH = Path(tmp) / "hotel-index.json"

    stderr = io.StringIO()
    with redirect_stderr(stderr):
        code = bmh.main(["--all-away", "--all-home", "--today", TODAY.isoformat()])
    passed = {match_id for _, match_id in built}
    expect(code == 0, f"main --all-away --all-home: 終了コードが0ではない（{code}）")
    expect(not (passed & HIDDEN_IDS), f"main --all-away --all-home: 非表示の試合が渡った（{sorted(passed & HIDDEN_IDS)}）")
    expect(sorted(built) == [("away", "away-nokey"), ("away", "away-visible"), ("home", "home-visible")],
           f"main --all-away --all-home: 渡った試合が期待と違う（{sorted(built)}）")
    expect(searched == [], "main --all-away --all-home: 楽天APIを呼んだ")
    expect(not bmh.HOTELS_DIR.exists() and not bmh.HOTEL_INDEX_PATH.exists(),
           "main --all-away --all-home: 取り直していないのに書き出した")
    expect("is_visible: false" not in stderr.getvalue(), "main --all-away --all-home: 非表示の注意が出ている（非表示は選ばれないはず）")

    # --- --match-id で非表示を明示したとき: 取得はする（止めない）。標準エラーに注意を出す ---
    built.clear()
    stderr = io.StringIO()
    with redirect_stderr(stderr):
        code = bmh.main(["--match-id", "away-hidden", "--today", TODAY.isoformat()])
    expect(code == 0, f"main --match-id away-hidden: 終了コードが0ではない（{code}）")
    expect(built == [("away", "away-hidden")], f"main --match-id away-hidden: 明示した試合は今までどおり取るはず（{built}）")
    expect("注意: away-hidden は is_visible: false（非表示）です" in stderr.getvalue(),
           f"main --match-id away-hidden: 標準エラーに注意が出ていない（{stderr.getvalue().strip()}）")

    built.clear()
    stderr = io.StringIO()
    with redirect_stderr(stderr):
        bmh.main(["--match-id", "away-visible", "--today", TODAY.isoformat()])
    expect(built == [("away", "away-visible")], f"main --match-id away-visible: 渡った試合が違う（{built}）")
    expect("is_visible: false" not in stderr.getvalue(), "main --match-id away-visible: 表示の試合に注意が出ている")

bmh.HOTELS_DIR = REAL_HOTELS_DIR
bmh.HOTEL_INDEX_PATH = REAL_INDEX_PATH
bmh.build_one = REAL_BUILD_ONE
bmh.build_home = REAL_BUILD_HOME
bmh.search = REAL_SEARCH
bmh.load_matches = REAL_LOAD_MATCHES

# --- 4. 実データ: 本物の matches.json で、非表示の試合が1件も選ばれない ---------------------
real = bmh.load_matches()
real_hidden = {match["id"] for match in real if match.get("is_visible") is False}
expect(len(real) > 0, "前提: public/data/matches.json が読めない")
real_today = date(2026, 12, 10)
picked = ids(bmh.upcoming_domestic_away(real_today)) + ids(bmh.upcoming_home(real_today, guide.get("venues", [])))
expect(not (set(picked) & real_hidden), f"実データ: 非表示の試合が選ばれた（{sorted(set(picked) & real_hidden)}）")

if failures:
    print(f"非表示の試合のホテルを取らない確認に失敗しました（{len(failures)}件）", file=sys.stderr)
    for line in failures:
        print(f"  {line}", file=sys.stderr)
    raise SystemExit(1)
print(
    "非表示の試合のホテルを取らない確認OK: --all-away / --all-home は is_visible: false を選ばない"
    f"（実データの非表示{len(real_hidden)}試合も選ばれない。{real_today} 時点で選ばれるのは{len(picked)}試合）。"
    "--match-id で明示すれば注意を出して取る。"
)
