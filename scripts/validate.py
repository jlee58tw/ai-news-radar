#!/usr/bin/env python3
"""Validate AI SDLC digest data files. Standard library only."""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

DATE_RE = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
HTTPS_RE = re.compile(r"^https://")
ISO_DATE = "%Y-%m-%d"
TAIPEI = timezone(timedelta(hours=8))

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
SCHEMA_PATH = ROOT / "schema" / "digest.schema.json"
TOPICS_PATH = ROOT / "config" / "topics.json"
PROMPT_PATH = ROOT / "config" / "prompt.md"
TOPICS_SCHEMA_PATH = ROOT / "schema" / "topics.schema.json"


class Report:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def error(self, msg: str) -> None:
        self.errors.append(msg)
        print(f"ERROR: {msg}", file=sys.stderr)

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)
        print(f"WARN: {msg}", file=sys.stderr)

    @property
    def ok(self) -> bool:
        return not self.errors


def parse_date(value: str, label: str, report: Report) -> date | None:
    if not DATE_RE.match(value):
        report.error(f"{label} 不是 YYYY-MM-DD：{value!r}")
        return None
    try:
        return datetime.strptime(value, ISO_DATE).date()
    except ValueError:
        report.error(f"{label} 不是有效日期：{value!r}")
        return None


def expect_str(obj: dict[str, Any], key: str, where: str, report: Report, min_len: int = 1) -> str | None:
    if key not in obj:
        report.error(f"{where} 缺少欄位 {key}")
        return None
    value = obj[key]
    if not isinstance(value, str):
        report.error(f"{where}.{key} 必須是字串")
        return None
    if min_len and len(value.strip()) < min_len:
        report.error(f"{where}.{key} 不可為空")
        return None
    return value


def validate_item(item: Any, where: str, report: Report) -> str | None:
    if not isinstance(item, dict):
        report.error(f"{where} 必須是物件")
        return None
    extra = set(item) - {"title", "url", "source", "published", "summary", "takeaway", "tags", "image"}
    if extra:
        report.error(f"{where} 含有不允許的欄位：{', '.join(sorted(extra))}")
    for key in ("title", "url", "source", "published", "summary", "takeaway"):
        expect_str(item, key, where, report)
    url = item.get("url")
    if isinstance(url, str) and not HTTPS_RE.match(url):
        report.error(f"{where}.url 必須是 https:// 開頭：{url!r}")
    if isinstance(item.get("published"), str):
        parse_date(item["published"], f"{where}.published", report)
    tags = item.get("tags")
    if "tags" not in item:
        report.error(f"{where} 缺少欄位 tags")
    elif not isinstance(tags, list):
        report.error(f"{where}.tags 必須是陣列")
    else:
        for i, tag in enumerate(tags):
            if not isinstance(tag, str) or not tag.strip():
                report.error(f"{where}.tags[{i}] 必須是非空字串")
    if "image" in item:
        image = item["image"]
        if not isinstance(image, str) or not HTTPS_RE.match(image) or not image.strip():
            report.error(f"{where}.image 必須是 https:// 開頭的字串：{image!r}")
    return url if isinstance(url, str) else None


def validate_digest(path: Path, report: Report) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        report.error(f"{path.relative_to(ROOT)} 無法解析 JSON：{exc}")
        return None
    if not isinstance(data, dict):
        report.error(f"{path.relative_to(ROOT)} 根節點必須是物件")
        return None

    rel = path.relative_to(ROOT)
    extra = set(data) - {"date", "generated_at", "title", "note", "items", "highlight"}
    if extra:
        report.error(f"{rel} 含有不允許的欄位：{', '.join(sorted(extra))}")
    for key in ("date", "generated_at", "title", "highlight"):
        expect_str(data, key, str(rel), report)
    if "note" in data:
        expect_str(data, "note", str(rel), report)

    file_date = path.stem
    digest_date = data.get("date")
    parsed = parse_date(file_date, f"{rel} 檔名", report) if DATE_RE.match(file_date) else None
    if isinstance(digest_date, str):
        parse_date(digest_date, f"{rel}.date", report)
        if digest_date != file_date:
            report.error(f"{rel}.date（{digest_date}）必須與檔名日期（{file_date}）相同")

    items = data.get("items")
    if not isinstance(items, list):
        report.error(f"{rel}.items 必須是陣列")
        return data
    if not 1 <= len(items) <= 10:
        report.error(f"{rel}.items 必須有 1 到 10 則，目前是 {len(items)}")
    if len(items) != 10:
        report.warn(f"{rel} 目前有 {len(items)} 則，目標是 10 則")
    for i, item in enumerate(items):
        validate_item(item, f"{rel}.items[{i}]", report)
    return data


def load_index(report: Report) -> list[str]:
    path = DATA_DIR / "index.json"
    if not path.exists():
        report.error("缺少 data/index.json")
        return []
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        report.error(f"data/index.json 無法解析 JSON：{exc}")
        return []
    if not isinstance(raw, dict) or not isinstance(raw.get("dates"), list):
        report.error("data/index.json 必須是 {\"dates\": [\"YYYY-MM-DD\", ...]}")
        return []
    extra = set(raw) - {"dates"}
    if extra:
        report.error(f"data/index.json 含有不允許的欄位：{', '.join(sorted(extra))}")
    dates: list[str] = []
    for i, value in enumerate(raw["dates"]):
        if not isinstance(value, str) or parse_date(value, f"data/index.json.dates[{i}]", report) is None:
            continue
        dates.append(value)
    if len(dates) != len(set(dates)):
        report.error("data/index.json 有重複日期")
    expected = sorted(dates, reverse=True)
    if dates != expected:
        report.error("data/index.json 的 dates 必須由新到舊排序")
    return dates


def digest_files() -> list[Path]:
    return sorted(
        p for p in DATA_DIR.glob("*.json") if p.name != "index.json"
    )


def check_index_consistency(index_dates: list[str], report: Report) -> None:
    files = digest_files()
    file_dates = []
    for path in files:
        if not DATE_RE.match(path.stem):
            report.error(f"未預期的資料檔名：{path.relative_to(ROOT)}（應為 data/YYYY-MM-DD.json）")
            continue
        file_dates.append(path.stem)
    index_set, file_set = set(index_dates), set(file_dates)
    for missing in sorted(file_set - index_set):
        report.error(f"data/{missing}.json 存在，但沒有列在 data/index.json")
    for missing in sorted(index_set - file_set):
        report.error(f"data/index.json 列出 {missing}，但找不到 data/{missing}.json")


def check_duplicate_urls(digests: dict[str, dict[str, Any]], report: Report, window_days: int = 14) -> None:
    if not digests:
        return
    latest = max(digests)
    latest_date = datetime.strptime(latest, ISO_DATE).date()
    start = latest_date - timedelta(days=window_days - 1)
    seen: dict[str, str] = {}
    for day in sorted(digests):
        day_date = datetime.strptime(day, ISO_DATE).date()
        if day_date < start or day_date > latest_date:
            continue
        items = digests[day].get("items") or []
        for i, item in enumerate(items):
            if not isinstance(item, dict):
                continue
            url = item.get("url")
            if not isinstance(url, str):
                continue
            key = url.strip()
            if key in seen:
                report.error(
                    f"最近 {window_days} 天出現重複網址：{key}（{seen[key]} 與 {day}.items[{i}]）"
                )
            else:
                seen[key] = f"{day}.items[{i}]"


def check_links(digests: dict[str, dict[str, Any]], report: Report, timeout: int = 20) -> None:
    urls: list[tuple[str, str]] = []
    for day, data in sorted(digests.items()):
        for i, item in enumerate(data.get("items") or []):
            if isinstance(item, dict) and isinstance(item.get("url"), str):
                urls.append((f"{day}.items[{i}]", item["url"]))

    opener = urllib.request.build_opener()
    ua = "ai-news-radar-link-check/1.0"

    for where, url in urls:
        status = request_status(opener, url, "HEAD", timeout, ua)
        if status in {405, 403, 400, 501, None}:
            # Some hosts reject HEAD; fall back to GET.
            status = request_status(opener, url, "GET", timeout, ua)
        if status is None:
            report.warn(f"{where} 連線失敗或逾時：{url}")
        elif status == 404 or status == 410:
            report.error(f"{where} 連結回傳 {status}：{url}")
        elif status == 403:
            report.warn(f"{where} 連結回傳 403（可能擋機器人，不視為失敗）：{url}")
        elif status >= 400:
            report.warn(f"{where} 連結回傳 {status}：{url}")
        else:
            print(f"OK {status} {where} {url}")


def request_status(opener: urllib.request.OpenerDirector, url: str, method: str, timeout: int, ua: str) -> int | None:
    req = urllib.request.Request(url, method=method, headers={"User-Agent": ua, "Accept": "*/*"})
    try:
        with opener.open(req, timeout=timeout) as resp:
            return resp.getcode() or 0
    except urllib.error.HTTPError as exc:
        return exc.code
    except Exception:
        return None



def expect_list_of_str(obj: dict[str, Any], key: str, where: str, report: Report, min_items: int = 1) -> list[str] | None:
    if key not in obj:
        report.error(f"{where} 缺少欄位 {key}")
        return None
    value = obj[key]
    if not isinstance(value, list) or len(value) < min_items:
        report.error(f"{where}.{key} 必須是至少 {min_items} 筆的陣列")
        return None
    for i, item in enumerate(value):
        if not isinstance(item, str) or not item.strip():
            report.error(f"{where}.{key}[{i}] 必須是非空字串")
    return value if isinstance(value, list) else None


def validate_topics(report: Report) -> None:
    rel = TOPICS_PATH.relative_to(ROOT)
    if not TOPICS_PATH.is_file():
        report.error(f"找不到 {rel}")
        return
    if not PROMPT_PATH.is_file() or not PROMPT_PATH.read_text(encoding="utf-8").strip():
        report.error(f"找不到或空白：{PROMPT_PATH.relative_to(ROOT)}")
    try:
        data = json.loads(TOPICS_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        report.error(f"{rel} 無法解析 JSON：{exc}")
        return
    if not isinstance(data, dict):
        report.error(f"{rel} 根節點必須是物件")
        return

    allowed = {
        "title",
        "description",
        "language",
        "audience",
        "item_count",
        "item_count_rule",
        "scope",
        "time_window",
        "topics",
        "priority_companies",
        "source_types",
        "exclusions",
        "item_format",
    }
    extra = set(data) - allowed
    if extra:
        report.error(f"{rel} 含有不允許的欄位：{', '.join(sorted(extra))}")
    for key in ("title", "item_count_rule"):
        expect_str(data, key, str(rel), report)
    for key in ("description", "language", "audience"):
        if key in data:
            expect_str(data, key, str(rel), report)

    count = data.get("item_count")
    if "item_count" not in data:
        report.error(f"{rel} 缺少欄位 item_count")
    elif not isinstance(count, int) or isinstance(count, bool) or count < 1 or count > 10:
        report.error(f"{rel}.item_count 必須是 1 到 10 的整數")

    scope = data.get("scope")
    if not isinstance(scope, dict):
        report.error(f"{rel}.scope 必須是物件")
    else:
        extra_scope = set(scope) - {"name", "description"}
        if extra_scope:
            report.error(f"{rel}.scope 含有不允許的欄位：{', '.join(sorted(extra_scope))}")
        expect_str(scope, "name", f"{rel}.scope", report)
        expect_str(scope, "description", f"{rel}.scope", report)

    window = data.get("time_window")
    if not isinstance(window, dict):
        report.error(f"{rel}.time_window 必須是物件")
    else:
        extra_win = set(window) - {"default", "monday", "fallback"}
        if extra_win:
            report.error(f"{rel}.time_window 含有不允許的欄位：{', '.join(sorted(extra_win))}")
        for key in ("default", "monday", "fallback"):
            expect_str(window, key, f"{rel}.time_window", report)

    topics = data.get("topics")
    if not isinstance(topics, list) or not topics:
        report.error(f"{rel}.topics 必須是非空陣列")
    else:
        seen_ids: set[str] = set()
        for i, topic in enumerate(topics):
            where = f"{rel}.topics[{i}]"
            if not isinstance(topic, dict):
                report.error(f"{where} 必須是物件")
                continue
            extra_topic = set(topic) - {"id", "name", "name_zh", "description", "keywords"}
            if extra_topic:
                report.error(f"{where} 含有不允許的欄位：{', '.join(sorted(extra_topic))}")
            for key in ("id", "name", "description"):
                expect_str(topic, key, where, report)
            if "name_zh" in topic:
                expect_str(topic, "name_zh", where, report)
            tid = topic.get("id")
            if isinstance(tid, str) and tid:
                if tid in seen_ids:
                    report.error(f"{where}.id 重複：{tid}")
                seen_ids.add(tid)
            expect_list_of_str(topic, "keywords", where, report)

    companies = data.get("priority_companies")
    if not isinstance(companies, list) or not companies:
        report.error(f"{rel}.priority_companies 必須是非空陣列")
    else:
        for i, company in enumerate(companies):
            where = f"{rel}.priority_companies[{i}]"
            if not isinstance(company, dict):
                report.error(f"{where} 必須是物件")
                continue
            extra_co = set(company) - {"name", "priority", "notes"}
            if extra_co:
                report.error(f"{where} 含有不允許的欄位：{', '.join(sorted(extra_co))}")
            expect_str(company, "name", where, report)
            priority = company.get("priority")
            if priority not in {"especially", "also"}:
                report.error(f"{where}.priority 必須是 especially 或 also")
            if "notes" in company and not isinstance(company["notes"], str):
                report.error(f"{where}.notes 必須是字串")

    expect_list_of_str(data, "source_types", str(rel), report)
    expect_list_of_str(data, "exclusions", str(rel), report)

    fmt = data.get("item_format")
    if not isinstance(fmt, dict):
        report.error(f"{rel}.item_format 必須是物件")
    else:
        extra_fmt = set(fmt) - {"link", "summary", "takeaway", "highlight"}
        if extra_fmt:
            report.error(f"{rel}.item_format 含有不允許的欄位：{', '.join(sorted(extra_fmt))}")
        for key in ("link", "summary", "takeaway", "highlight"):
            expect_str(fmt, key, f"{rel}.item_format", report)


def main() -> int:
    parser = argparse.ArgumentParser(description="驗證 data/ 日報 JSON 與 config/ 搜尋設定")
    parser.add_argument(
        "--check-links",
        action="store_true",
        help="對每則連結發送 HEAD/GET；403 只警告，404 視為失敗",
    )
    args = parser.parse_args()
    report = Report()

    if not DATA_DIR.is_dir():
        report.error("找不到 data/ 目錄")
        return 1
    if not SCHEMA_PATH.is_file():
        report.warn(f"找不到 {SCHEMA_PATH.relative_to(ROOT)}（仍依內建規則驗證）")

    index_dates = load_index(report)
    check_index_consistency(index_dates, report)

    digests: dict[str, dict[str, Any]] = {}
    for path in digest_files():
        data = validate_digest(path, report)
        if data and isinstance(data.get("date"), str):
            digests[data["date"]] = data

    check_duplicate_urls(digests, report)
    validate_topics(report)

    if args.check_links and digests:
        check_links(digests, report)

    if report.ok:
        print(
            f"通過：{len(digests)} 份日報、{len(index_dates)} 筆索引、config/topics.json"
            + ("（含連結檢查）" if args.check_links else "")
        )
        return 0
    print(f"失敗：{len(report.errors)} 個錯誤、{len(report.warnings)} 則警告", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
