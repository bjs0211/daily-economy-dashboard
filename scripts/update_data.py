#!/usr/bin/env python3
"""
일간 경제리포트 대시보드 자동 데이터 갱신 스크립트.

- API 키, 토큰, 개인정보가 전혀 필요 없는 무료 공개 데이터만 사용합니다.
- 외부 패키지 설치 없이 Python 3 기본 내장 라이브러리만 사용합니다.
- 일부 항목 수집에 실패하더라도 기존 data/latest.json 값을 안전하게 유지합니다.

사용 예:
  python scripts/update_data.py
  python scripts/update_data.py --dry-run
"""

from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT_DIR / "data" / "latest.json"
REPORTS_DIR = ROOT_DIR / "reports"
REPORTS_INDEX_PATH = REPORTS_DIR / "index.json"

KST = dt.timezone(dt.timedelta(hours=9))
WEEKDAY_KO = ["월", "화", "수", "목", "금", "토", "일"]

USER_AGENT = (
    "Mozilla/5.0 (compatible; DailyEconomyDashboard/1.0; "
    "+https://github.com/)"
)

INDICATOR_SPECS = [
    {
        "id": "kospi",
        "name": "코스피",
        "subtitle": "KOSPI · 한국 대표 지수",
        "symbol": "^KS11",
        "unit": "",
        "decimals": 2,
        "delta_suffix": "",
        "tooltip": "한국 유가증권시장(코스피)에 상장된 대표 기업들의 주가 흐름을 종합한 지수예요. 국내 증시 전반의 분위기를 한눈에 볼 수 있어요.",
    },
    {
        "id": "nasdaq",
        "name": "나스닥",
        "subtitle": "NASDAQ · 미국 기술주",
        "symbol": "^IXIC",
        "unit": "",
        "decimals": 2,
        "delta_suffix": "",
        "tooltip": "애플·엔비디아·마이크로소프트 등 미국 주요 기술·성장 기업들이 모여 있는 주가지수예요. 국내 반도체·IT 주가에도 큰 영향을 줘요.",
    },
    {
        "id": "usdkrw",
        "name": "원/달러",
        "subtitle": "USD/KRW · 환율",
        "symbol": "KRW=X",
        "unit": "원",
        "decimals": 2,
        "delta_suffix": "원",
        "tooltip": "미국 1달러를 바꾸는 데 필요한 원화 금액이에요. 숫자가 오르면 원화 가치가 낮아진 것(환율 상승)으로, 해외여행·수입 물가에는 부담이 커져요.",
    },
    {
        "id": "us10y",
        "name": "미국 10년 금리",
        "subtitle": "US 10Y · 미 국채 수익률",
        "symbol": "^TNX",
        "unit": "%",
        "decimals": 2,
        "delta_suffix": "%p",
        "tooltip": "전 세계 대출 금리와 자산 가격의 기준이 되는 대표적인 시장 금리예요. 이 금리가 빠르게 오르면 주식·부동산 시장에는 부담이 커지는 경향이 있어요.",
    },
]

NEWS_RSS_URL = (
    "https://news.google.com/rss/headlines/section/topic/BUSINESS"
    "?hl=ko&gl=KR&ceid=KR:ko"
)

GAUGE_52W_SPECS = [
    {"id": "kospi", "name": "코스피", "symbol": "^KS11", "unit": "", "decimals": 2},
    {"id": "kosdaq", "name": "코스닥", "symbol": "^KQ11", "unit": "", "decimals": 2},
    {"id": "nasdaq", "name": "나스닥", "symbol": "^IXIC", "unit": "", "decimals": 2},
    {"id": "sp500", "name": "S&P 500", "symbol": "^GSPC", "unit": "", "decimals": 2},
    {"id": "usdkrw", "name": "원/달러", "symbol": "KRW=X", "unit": "원", "decimals": 2},
    {"id": "usdjpy", "name": "엔/달러", "symbol": "JPY=X", "unit": "엔", "decimals": 2},
    {"id": "us10y", "name": "미국 10년 금리", "symbol": "^TNX", "unit": "%", "decimals": 2},
    {"id": "wti", "name": "WTI 유가", "symbol": "CL=F", "unit": "$", "decimals": 2},
    {"id": "gold", "name": "금 선물", "symbol": "GC=F", "unit": "$", "decimals": 2},
    {"id": "btc", "name": "비트코인", "symbol": "BTC-USD", "unit": "$", "decimals": 0},
]


def http_get_text(url: str, timeout: int = 12) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def format_kst_label(now_kst: dt.datetime) -> str:
    weekday = WEEKDAY_KO[now_kst.weekday()]
    ampm = "오전" if now_kst.hour < 12 else "오후"
    hour_12 = now_kst.hour % 12 or 12
    return (
        f"{now_kst.year}년 {now_kst.month}월 {now_kst.day}일 ({weekday}) "
        f"{ampm} {hour_12}:{now_kst.minute:02d} 기준"
    )


def fetch_yahoo_indicator(spec: dict[str, Any]) -> dict[str, Any] | None:
    encoded = urllib.parse.quote(spec["symbol"], safe="")
    url = (
        f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}"
        "?range=1mo&interval=1d"
    )
    raw = http_get_text(url)
    payload = json.loads(raw)

    result_list = payload.get("chart", {}).get("result") or []
    if not result_list:
        return None

    result = result_list[0]
    timestamps = result.get("timestamp") or []
    quotes = (result.get("indicators", {}).get("quote") or [{}])[0]
    closes = quotes.get("close") or []

    history: list[dict[str, Any]] = []
    for ts, close_val in zip(timestamps, closes):
        if close_val is None:
            continue
        date_str = dt.datetime.fromtimestamp(ts, tz=KST).strftime("%m-%d")
        val = round(float(close_val), spec["decimals"])
        # 같은 날짜가 중복되면 최신 값으로 덮어쓰기
        if history and history[-1]["date"] == date_str:
            history[-1]["value"] = val
        else:
            history.append({"date": date_str, "value": val})

    # 최근 15거래일만 보관
    history = history[-15:]
    if len(history) < 2:
        return None

    latest_val = history[-1]["value"]
    prev_val = history[-2]["value"]
    change = round(latest_val - prev_val, spec["decimals"])
    change_pct = round((change / prev_val) * 100, 2) if prev_val else 0.0

    return {
        **spec,
        "value": latest_val,
        "change": change,
        "change_pct": change_pct,
        "history": history,
    }


def fetch_yahoo_52w_gauge(spec: dict[str, Any]) -> dict[str, Any] | None:
    encoded = urllib.parse.quote(spec["symbol"], safe="")
    url = (
        f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}"
        "?range=1y&interval=1d"
    )
    raw = http_get_text(url)
    payload = json.loads(raw)

    result_list = payload.get("chart", {}).get("result") or []
    if not result_list:
        return None

    result = result_list[0]
    meta = result.get("meta") or {}
    quotes = (result.get("indicators", {}).get("quote") or [{}])[0]
    closes = [float(v) for v in (quotes.get("close") or []) if v is not None]
    lows = [float(v) for v in (quotes.get("low") or []) if v is not None]
    highs = [float(v) for v in (quotes.get("high") or []) if v is not None]

    if not closes:
        return None

    decimals = spec["decimals"]
    current_raw = meta.get("regularMarketPrice")
    current_val = float(current_raw) if current_raw is not None else closes[-1]

    low_52w_raw = meta.get("fiftyTwoWeekLow")
    high_52w_raw = meta.get("fiftyTwoWeekHigh")
    low_val = float(low_52w_raw) if low_52w_raw is not None else min(lows or closes)
    high_val = float(high_52w_raw) if high_52w_raw is not None else max(highs or closes)

    if high_val < low_val:
        low_val, high_val = high_val, low_val

    span = high_val - low_val
    if span > 0:
        pos_pct = ((current_val - low_val) / span) * 100.0
        pos_pct = max(0.0, min(100.0, pos_pct))
    else:
        pos_pct = 50.0

    def fmt_val(v: float) -> float | int:
        return int(round(v)) if decimals == 0 else round(v, decimals)

    return {
        "id": spec["id"],
        "name": spec["name"],
        "symbol": spec["symbol"],
        "current": fmt_val(current_val),
        "low_52w": fmt_val(low_val),
        "high_52w": fmt_val(high_val),
        "position_pct": round(pos_pct, 1),
        "unit": spec["unit"],
        "decimals": decimals,
    }


def classify_news_category(text: str) -> str:
    if any(k in text for k in ("코스피", "코스닥", "삼성전자", "SK하이닉스", "국내 증시")):
        return "국내증시"
    if any(k in text for k in ("나스닥", "뉴욕증시", "S&P", "엔비디아", "애플", "미국 증시", "월가")):
        return "미국증시"
    if any(k in text for k in ("환율", "달러", "금리", "국채", "연준", "Fed", "한국은행", "기준금리")):
        return "환율·금리"
    return "경제일반"


def clean_html_text(raw: str) -> str:
    no_tags = re.sub(r"<[^>]+>", " ", raw or "")
    unescaped = html.unescape(no_tags)
    return re.sub(r"\s+", " ", unescaped).strip()


def fetch_top_news(limit: int = 3) -> list[dict[str, str]]:
    xml_text = http_get_text(NEWS_RSS_URL)
    root = ET.fromstring(xml_text)

    items: list[dict[str, str]] = []
    for elem in root.findall("./channel/item"):
        raw_title = (elem.findtext("title") or "").strip()
        link = (elem.findtext("link") or "").strip()
        source = (elem.findtext("source") or "경제 뉴스").strip()
        description = clean_html_text(elem.findtext("description") or "")

        if not raw_title:
            continue

        # Google News 제목 끝의 " - 언론사명" 제거
        title = re.sub(r"\s*-\s*[^-]+$", "", raw_title).strip() or raw_title

        # 요약 문장이 제목과 거의 같으면 깔끔한 기본 안내 문구로 정리
        summary = description
        if not summary or summary.startswith(title[:18]):
            summary = f"{source} 보도 주요 경제 이슈입니다. 제목을 눌러 원문 기사를 확인해 보세요."
        elif len(summary) > 110:
            summary = summary[:107].rstrip() + "..."

        items.append(
            {
                "category": classify_news_category(title),
                "title": title,
                "summary": summary,
                "source": source,
                "url": link if link.startswith(("http://", "https://")) else "",
            }
        )
        if len(items) >= limit:
            break

    return items


def build_daily_schedule(now_kst: dt.datetime) -> list[dict[str, str]]:
    weekday = now_kst.weekday()  # 0=월 ... 6=일
    if weekday >= 5:
        return [
            {
                "time": "주말",
                "country": "KR",
                "country_label": "한국",
                "title": "국내 주식·외환 시장 휴장",
                "importance": "보통",
                "note": "다음 주 월요일 오전 9시 정규장 개장 예정",
            },
            {
                "time": "주말",
                "country": "US",
                "country_label": "미국",
                "title": "미국 증시·채권 시장 휴장",
                "importance": "보통",
                "note": "주간 핵심 경제 뉴스와 다음 주 발표 일정 점검",
            },
        ]

    schedule = [
        {
            "time": "09:00",
            "country": "KR",
            "country_label": "한국",
            "title": "국내 증시(코스피·코스닥) 정규장 개장",
            "importance": "중요",
            "note": "간밤 미국 증시·환율 흐름 반영 여부 주목",
        },
        {
            "time": "15:30",
            "country": "KR",
            "country_label": "한국",
            "title": "국내 증시 마감 및 외국인 수급 집계",
            "importance": "보통",
            "note": "외국인·기관 순매수 방향 확인",
        },
        {
            "time": "22:30",
            "country": "US",
            "country_label": "미국",
            "title": "미국 주요 경제지표 발표 시간대",
            "importance": "중요",
            "note": "물가·고용 지표 발표 시 미 국채 금리 및 달러 변동",
        },
        {
            "time": "23:30",
            "country": "US",
            "country_label": "미국",
            "title": "미국 증시(나스닥·S&P500) 정규장 개장",
            "importance": "중요",
            "note": "서머타임 적용 기간에는 오후 10:30 개장",
        },
    ]
    return schedule


def load_existing_data() -> dict[str, Any]:
    if DATA_PATH.exists():
        with DATA_PATH.open("r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def parse_date_from_text(text: str) -> dt.date | None:
    iso_match = re.search(r"(\d{4})[-_.](\d{1,2})[-_.](\d{1,2})", text)
    if iso_match:
        y, m, d = map(int, iso_match.groups())
        try:
            return dt.date(y, m, d)
        except ValueError:
            pass

    ko_match = re.search(r"(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일", text)
    if ko_match:
        y, m, d = map(int, ko_match.groups())
        try:
            return dt.date(y, m, d)
        except ValueError:
            pass

    return None


def extract_html_title(html_path: Path) -> str:
    try:
        head = html_path.read_text(encoding="utf-8", errors="replace")[:8192]
        m = re.search(r"<title[^>]*>(.*?)</title>", head, flags=re.IGNORECASE | re.DOTALL)
        if m:
            return clean_html_text(m.group(1))
    except OSError:
        pass
    return html_path.stem


def update_reports_index(now_kst: dt.datetime, dry_run: bool = False) -> list[dict[str, str]]:
    """reports/*.html 파일을 스캔해 최신순으로 reports/index.json을 갱신합니다."""
    if not REPORTS_DIR.exists():
        return []

    entries: list[dict[str, str]] = []
    for html_path in sorted(REPORTS_DIR.glob("*.html")):
        if html_path.name.lower() == "index.html":
            continue

        title = extract_html_title(html_path)
        parsed_date = parse_date_from_text(html_path.stem) or parse_date_from_text(title)

        if parsed_date:
            date_str = parsed_date.isoformat()
            weekday = WEEKDAY_KO[parsed_date.weekday()]
            label = f"{parsed_date.year}년 {parsed_date.month}월 {parsed_date.day}일 ({weekday})"
        else:
            date_str = html_path.stem
            label = html_path.stem

        entries.append(
            {
                "date": date_str,
                "label": label,
                "title": title or label,
                "file": f"reports/{html_path.name}",
            }
        )

    entries.sort(key=lambda item: (item["date"], item["file"]), reverse=True)

    index_payload = {
        "updated_at": now_kst.isoformat(timespec="seconds"),
        "reports": entries,
    }

    if dry_run:
        print(f"[DRY RUN] 심층 브리핑 리포트 {len(entries)}건 발견")
        return entries

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    with REPORTS_INDEX_PATH.open("w", encoding="utf-8") as f:
        json.dump(index_payload, f, ensure_ascii=False, indent=2)
        f.write("\n")

    print(f"[OK] {REPORTS_INDEX_PATH} 갱신 완료 ({len(entries)}건)")
    return entries


def main() -> int:
    parser = argparse.ArgumentParser(description="일간 경제리포트 JSON 데이터 자동 갱신")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="파일을 덮어쓰지 않고 수집 결과만 콘솔에 미리 확인합니다.",
    )
    args = parser.parse_args()

    now_kst = dt.datetime.now(KST)
    existing = load_existing_data()
    existing_by_id = {
        item["id"]: item
        for item in existing.get("indicators", [])
        if isinstance(item, dict) and "id" in item
    }
    existing_gauges_by_id = {
        item["id"]: item
        for item in existing.get("gauges_52w", [])
        if isinstance(item, dict) and "id" in item
    }

    indicators: list[dict[str, Any]] = []
    live_indicator_count = 0

    for spec in INDICATOR_SPECS:
        try:
            fetched = fetch_yahoo_indicator(spec)
            if fetched:
                indicators.append(fetched)
                live_indicator_count += 1
                print(f"[OK] {spec['name']} ({spec['symbol']}): {fetched['value']}")
                continue
        except (urllib.error.URLError, TimeoutError, ValueError, json.JSONDecodeError) as exc:
            print(f"[WARN] {spec['name']} 수집 실패 (기존 값 유지): {exc}", file=sys.stderr)

        if spec["id"] in existing_by_id:
            indicators.append(existing_by_id[spec["id"]])

    gauges_52w: list[dict[str, Any]] = []
    live_gauge_count = 0

    for spec in GAUGE_52W_SPECS:
        try:
            fetched_gauge = fetch_yahoo_52w_gauge(spec)
            if fetched_gauge:
                gauges_52w.append(fetched_gauge)
                live_gauge_count += 1
                print(
                    f"[OK] 52W {spec['name']}: {fetched_gauge['current']} "
                    f"({fetched_gauge['position_pct']}%)"
                )
                continue
        except (urllib.error.URLError, TimeoutError, ValueError, json.JSONDecodeError, KeyError) as exc:
            print(f"[WARN] 52W {spec['name']} 수집 실패 (건너뜀/기존 유지): {exc}", file=sys.stderr)

        if spec["id"] in existing_gauges_by_id:
            gauges_52w.append(existing_gauges_by_id[spec["id"]])

    news: list[dict[str, str]] = []
    try:
        news = fetch_top_news(limit=3)
        print(f"[OK] 경제 뉴스 {len(news)}건 수집 완료")
    except (urllib.error.URLError, TimeoutError, ET.ParseError) as exc:
        print(f"[WARN] 뉴스 RSS 수집 실패 (기존 뉴스 유지): {exc}", file=sys.stderr)
        news = existing.get("news", [])

    schedule = build_daily_schedule(now_kst)

    # 하나라도 실시간 수집에 성공했을 때만 메타 정보 갱신
    if live_indicator_count > 0:
        meta = {
            "title": "일간 경제리포트",
            "updated_at": now_kst.isoformat(timespec="seconds"),
            "updated_label": format_kst_label(now_kst),
            "source": "Yahoo Finance 공개 시세 · Google News 경제 RSS",
            "is_sample": False,
        }
    else:
        meta = existing.get(
            "meta",
            {
                "title": "일간 경제리포트",
                "updated_at": now_kst.isoformat(timespec="seconds"),
                "updated_label": format_kst_label(now_kst),
                "source": "샘플 데이터 (오프라인 유지)",
                "is_sample": True,
            },
        )

    payload = {
        "meta": meta,
        "indicators": indicators,
        "news": news,
        "schedule": schedule,
        "gauges_52w": gauges_52w,
    }

    if args.dry_run:
        update_reports_index(now_kst, dry_run=True)
        print("\n--- DRY RUN 미리보기 ---")
        print(json.dumps(payload["meta"], ensure_ascii=False, indent=2))
        print(
            f"지표 {len(indicators)}건 / 52주 게이지 {len(gauges_52w)}건(실시간 {live_gauge_count}건) "
            f"/ 뉴스 {len(news)}건 / 일정 {len(schedule)}건"
        )
        return 0

    # 심층 브리핑 목록(reports/index.json)은 네트워크 상태와 무관하게 항상 최신화
    update_reports_index(now_kst, dry_run=False)

    if live_indicator_count == 0 and existing:
        print("[INFO] 실시간 수집된 지표가 없어 기존 data/latest.json을 그대로 보존합니다.")
        return 0

    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    with DATA_PATH.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write("\n")

    print(f"[DONE] {DATA_PATH} 저장 완료")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
