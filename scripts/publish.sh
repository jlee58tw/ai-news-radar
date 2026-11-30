#!/usr/bin/env bash
# 將一份日報 JSON 發佈成 PR：複製到 data/、更新索引、驗證、推送 digest/YYYY-MM-DD 並開啟自動合併。
# 同一天重跑是安全的：會覆蓋同檔、更新同一分支與 PR。
set -euo pipefail

usage() {
  echo "用法：scripts/publish.sh <json-file>" >&2
  echo "  json-file 必須符合 schema/digest.schema.json，且 date 為 YYYY-MM-DD。" >&2
  exit 2
}

[[ $# -eq 1 ]] || usage
SRC=$1
[[ -f "$SRC" ]] || { echo "找不到檔案：$SRC" >&2; exit 1; }

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$ROOT"

if ! command -v gh >/dev/null 2>&1; then
  echo "需要安裝 GitHub CLI（gh）" >&2
  exit 1
fi
if ! command -v python3 >/dev/null 2>&1; then
  echo "需要 python3" >&2
  exit 1
fi

# 先把來源讀成絕對路徑，避免之後切換目錄或分支。
SRC=$(cd "$(dirname "$SRC")" && pwd)/$(basename "$SRC")

DATE=$(python3 - "$SRC" << 'PY'
import json, re, sys
from pathlib import Path
path = Path(sys.argv[1])
data = json.loads(path.read_text(encoding="utf-8"))
date = data.get("date")
if not isinstance(date, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", date):
    sys.stderr.write("JSON 的 date 必須是 YYYY-MM-DD\n")
    sys.exit(1)
print(date)
PY
)

DEST="data/${DATE}.json"
BRANCH="digest/${DATE}"

git checkout main
git pull --ff-only origin main

python3 - "$SRC" "$DEST" << 'PY'
import json, sys
from pathlib import Path
src, dest = Path(sys.argv[1]), Path(sys.argv[2])
data = json.loads(src.read_text(encoding="utf-8"))
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
PY

python3 - "$DATE" << 'PY'
import json, sys
from pathlib import Path
date = sys.argv[1]
index_path = Path("data/index.json")
if index_path.exists():
    raw = json.loads(index_path.read_text(encoding="utf-8"))
    dates = list(raw.get("dates") or [])
else:
    dates = []
dates = [d for d in dates if d != date]
dates.append(date)
dates = sorted(set(dates), reverse=True)
index_path.write_text(json.dumps({"dates": dates}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
PY

python3 scripts/validate.py

# 以 main 為基底重建當日分支，內容以這次資料為準。
if git show-ref --verify --quiet "refs/heads/${BRANCH}"; then
  git branch -D "${BRANCH}"
fi
git checkout -b "${BRANCH}"

git add -- "data/${DATE}.json" data/index.json
if git diff --cached --quiet; then
  echo "沒有新的變更（data/${DATE}.json 已與目前分支相同）。"
else
  git commit -m "digest: ${DATE}"
fi

# 若遠端已有同名分支，用 --force-with-lease 對齊此次內容（同一天重跑）。
git push --force-with-lease -u origin "${BRANCH}"

PR_URL=$(gh pr list --head "${BRANCH}" --base main --state open --json url --jq '.[0].url // empty')
if [[ -z "${PR_URL}" ]]; then
  PR_URL=$(gh pr create --base main --head "${BRANCH}" \
    --title "digest: ${DATE}" \
    --body "每日 AI SDLC 日報（${DATE}）。

驗證通過後將自動 squash 合併，並由 GitHub Pages 工作流程發佈。")
  echo "已開啟 PR：${PR_URL}"
else
  echo "已有開放中的 PR：${PR_URL}"
fi

if gh pr merge --auto --squash "${PR_URL}"; then
  echo "已啟用自動合併（squash）。"
else
  echo "警告：無法啟用自動合併。請確認 repo 已開啟 Allow auto-merge，且 Validate 檢查會被設為必要條件。" >&2
fi

echo "完成：${DATE} → ${PR_URL}"
