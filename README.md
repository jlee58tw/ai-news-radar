# AI SDLC 日報

把 Grok Bot 平日整理的 [AI SDLC 每日動態](https://jlee58tw.github.io/ai-news-radar/) 發佈成靜態網頁，方便回看、搜尋，並依公司或主題瀏覽。版面採三欄閱讀式設計：左側可搜尋全部日報、依月份展開日期，並列出主題、公司與本機收藏；中欄是當期內容或跨日清單；寬螢幕右側提供本期目錄與前後期連結。

日報內容只來自 Grok Bot 的每日排程，不從 RSS 自動抓稿。網站本身沒有編譯步驟：`index.html` 用相對路徑讀取 `data/` 裡的 JSON，以及 `config/` 裡的搜尋設定。每日排程每次執行都會讀取 `config/prompt.md`（完整提示詞）與 `config/topics.json`（主題、優先公司、來源與規則）；若要新增主題，請改這兩個檔並開 PR，通過 `validate` 後才會進到 `main`。

線上版本：<https://jlee58tw.github.io/ai-news-radar/>

## 目錄結構

```
index.html                 # 網站入口（預設顯示最新一期）
assets/                    # 本機 CSS／JS，不使用外部 CDN
data/index.json            # 已發布日期清單（由新到舊）
data/YYYY-MM-DD.json       # 當日日報
config/prompt.md           # 每日排程使用的完整搜尋提示詞
config/topics.json         # 主題、優先公司、來源類型與規則
schema/digest.schema.json  # 日報 JSON 契約
schema/topics.schema.json  # 搜尋設定 JSON 契約
scripts/validate.py        # 驗證資料、索引與 config/
scripts/publish.sh         # 每日發佈：以 deploy key 推送 digest 分支
.github/workflows/         # 驗證、開 PR、自動合併、Pages 發佈、缺稿檢查
```

每份日報包含標題、可選備註、1 到 10 則條目（目標 10 則），以及「今日重點」。每則有原文連結、來源、發布日期、摘要、可借鏡，與 tags（公司或主題，例如 `testing`、`sandbox`、`review`、`eval`）。條目可選填 `image`（https 預覽圖，通常取自原文 og:image）；網站在沒有預覽圖時會依標籤產生一致的 SVG 封面。深層連結支援 `#YYYY-MM-DD`、`#tag/名稱`、`#company/Uber`、`#week/YYYY-Www`、`#saved` 與 `#prompt`（搜尋設定與完整提示詞）。

## 每日怎麼進到網站上

1. Grok Bot 讀取 `config/prompt.md` 與 `config/topics.json`，產出符合 schema 的 `YYYY-MM-DD.json`。
2. 在已設定好 repo deploy key 的環境執行 `scripts/publish.sh path/to/YYYY-MM-DD.json`。
3. 腳本只做本機工作：把檔案複製到 `data/`、更新 `data/index.json`、跑驗證，再以 SSH（`git@github-ai-news-radar:jlee58tw/ai-news-radar.git`）推送分支 `digest/YYYY-MM-DD`。此步驟不使用 `gh` 或 GitHub API token。
4. 推送分支會觸發兩個 Actions：`Validate` 在該 commit 上跑驗證（結果會掛在 head SHA 上，滿足 `main` 規則集要求的 `validate` 檢查）；`Automerge digest and site PRs` 若尚無 PR 就開啟，等 `validate` 通過後再 `gh pr merge --squash`。
5. `validate` 通過後，PR 會自動 squash 合併進 `main`。
6. `Deploy GitHub Pages` 把 `index.html`、`assets/`、`data/`、`config/` 發佈到 GitHub Pages。若合併是由 `GITHUB_TOKEN` 完成、因而沒有自動觸發 Pages，開 PR 的工作流程會改以 `workflow_dispatch` 補發佈。

同一天重跑是安全的：會覆蓋當天的 JSON，並以 `--force-with-lease` 更新同一條分支；已開啟的 PR 會跟著更新。

本機發佈只需對這個 repo 有寫入權限的 deploy key（SSH 設定見下方），不需要登入 `gh`。

## 本機指令

驗證日報資料與 `config/topics.json`：

```bash
python3 scripts/validate.py
```

另外檢查連結是否還在（403 只警告，404 會失敗）：

```bash
python3 scripts/validate.py --check-links
```

發佈某一天的日報（需已設定 SSH host `github-ai-news-radar` 與這個 repo 的 deploy key）：

```bash
scripts/publish.sh /path/to/2026-12-01.json
```

SSH 設定示例（`IdentityFile` 指向僅限此 repo、具寫入權限的 deploy key）：

```
Host github-ai-news-radar
  HostName github.com
  User git
  IdentityFile ~/.ssh/ai-news-radar-deploy
  IdentitiesOnly yes
```

本機預覽網站時，請用靜態伺服器開啟專案根目錄，例如：

```bash
python3 -m http.server 8080
```

然後打開 <http://127.0.0.1:8080/>。直接用檔案路徑開啟時，瀏覽器可能會擋掉 JSON 讀取。

## 工作流程

| 工作流程 | 時機 | 作用 |
| --- | --- | --- |
| `Validate` | PR、推送到 `main`、`digest/**` 或 `site/**` | 跑 `scripts/validate.py`，檢查結果掛在該 SHA 上 |
| `Automerge digest and site PRs` | 推送到 `digest/**` 或 `site/**` | 開啟 PR（若尚無），等 `validate` 通過後 `gh pr merge --squash` |
| `Deploy GitHub Pages` | 推送到 `main`，或必要時 `workflow_dispatch` | 發佈靜態網站 |
| `Missing digest check` | 平日 10:30（台北時間） | 若 `main` 沒有當天的 JSON，開啟或留言「缺稿：YYYY-MM-DD」議題 |

`main` 設有規則集，PR 必須通過 `validate` 檢查才能合併；管理者仍可直接推送到 `main`。因為 Actions 用 `GITHUB_TOKEN` 開出的 PR 不會再觸發 `pull_request` 工作流程，驗證改在推送 `digest/**` 時對同一個 head SHA 執行。

## 網站操作

- 預設顯示最新一期；網址雜湊 `#YYYY-MM-DD` 可直接連到某一天。
- 左側可依月份展開日報，並以主題、公司或全站搜尋瀏覽。
- 收藏存在瀏覽器本機；`#week/YYYY-Www` 可看該週條目。
- `#prompt`（側欄「⚙️ 搜尋設定 / Prompt」）顯示每日排程使用的主題與完整提示詞，並連到 GitHub 編輯頁。
- 外觀可在淺色／深色間切換，並會記住你的選擇。
