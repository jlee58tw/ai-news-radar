# AI SDLC 日報

把 Grok Bot 平日整理的 [AI SDLC 每日動態](https://jlee58tw.github.io/ai-news-radar/) 發佈成靜態網頁，方便回看、搜尋與依公司或主題篩選。

日報內容只來自 Grok Bot 的每日排程，不從 RSS 自動抓稿。網站本身沒有編譯步驟：`index.html` 用相對路徑讀取 `data/` 裡的 JSON。

線上版本：<https://jlee58tw.github.io/ai-news-radar/>

## 目錄結構

```
index.html                 # 網站入口（預設顯示最新一期）
assets/                    # 本機 CSS／JS，不使用外部 CDN
data/index.json            # 已發布日期清單（由新到舊）
data/YYYY-MM-DD.json       # 當日日報
schema/digest.schema.json  # 日報 JSON 契約
scripts/validate.py        # 驗證資料與索引
scripts/publish.sh         # 每日發佈：開 PR 並啟用自動合併
.github/workflows/         # 驗證、Pages 發佈、自動合併、缺稿檢查
```

每份日報包含標題、可選備註、1 到 10 則條目（目標 10 則），以及「今日重點」。每則有原文連結、來源、發布日期、摘要、可借鏡，與 tags（公司或主題，例如 `testing`、`sandbox`、`review`、`eval`）。

## 每日怎麼進到網站上

1. Grok Bot 產出符合 schema 的 `YYYY-MM-DD.json`。
2. 執行 `scripts/publish.sh path/to/YYYY-MM-DD.json`。
3. 腳本把檔案複製到 `data/`、更新 `data/index.json`、跑驗證，再建立（或更新）分支 `digest/YYYY-MM-DD` 並開啟 PR。
4. `Validate` 工作流程在 PR 與 `main` 上檢查 schema、索引是否一致，以及最近 14 天有沒有重複網址。
5. 通過後，`digest/*` 的 PR 會自動 squash 合併進 `main`。
6. `Deploy GitHub Pages` 工作流程把 `index.html`、`assets/`、`data/` 發佈到 GitHub Pages。

同一天重跑是安全的：會覆蓋當天的 JSON、更新同一條分支與 PR。

## 本機指令

驗證資料：

```bash
python3 scripts/validate.py
```

另外檢查連結是否還在（403 只警告，404 會失敗）：

```bash
python3 scripts/validate.py --check-links
```

發佈某一天的日報（需已安裝並登入 [GitHub CLI](https://cli.github.com/)）：

```bash
scripts/publish.sh /path/to/2026-12-01.json
```

本機預覽網站時，請用靜態伺服器開啟專案根目錄，例如：

```bash
python3 -m http.server 8080
```

然後打開 <http://127.0.0.1:8080/>。直接用檔案路徑開啟時，瀏覽器可能會擋掉 JSON 讀取。

## 工作流程

| 工作流程 | 時機 | 作用 |
| --- | --- | --- |
| `Validate` | PR、推送到 `main` | 跑 `scripts/validate.py` |
| `Deploy GitHub Pages` | 推送到 `main` | 發佈靜態網站 |
| `Automerge digest PRs` | `digest/*` 的 PR | `gh pr merge --auto --squash` |
| `Missing digest check` | 平日 10:30（台北時間） | 若 `main` 沒有當天的 JSON，開啟或留言「缺稿：YYYY-MM-DD」議題 |

`main` 設有規則集，PR 必須通過 `validate` 檢查才能合併；管理者仍可直接推送到 `main`。

## 網站操作

- 預設顯示最新一期；網址雜湊 `#YYYY-MM-DD` 可直接連到某一天。
- 可用日期選擇器或前後鍵在已發布的日期間移動。
- 搜尋框會比對標題、摘要、可借鏡、來源與標籤。
- 可依公司或主題標籤篩選。
- 外觀可在淺色／深色間切換，並會記住你的選擇。
