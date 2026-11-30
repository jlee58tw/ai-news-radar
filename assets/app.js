(() => {
  "use strict";

  const INDEX_URL = "data/index.json";
  const THEME_KEY = "ai-sdlc-theme";
  const BOOKMARK_KEY = "ai-sdlc-bookmarks";
  const TOPIC_TAGS = new Set([
    "testing",
    "shadow-testing",
    "migration",
    "SDLC",
    "eval",
    "sandbox",
    "security",
    "MCP",
    "tooling",
    "review",
    "billing",
    "PR",
    "orchestration",
    "infrastructure",
    "skills",
    "knowledge-base",
    "agents",
    "cost",
    "CI",
    "incident",
    "IAM",
  ]);
  const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

  const els = {
    status: document.getElementById("status"),
    view: document.getElementById("view"),
    issueList: document.getElementById("issue-list"),
    topicList: document.getElementById("topic-list"),
    companyList: document.getElementById("company-list"),
    savedList: document.getElementById("saved-list"),
    savedCount: document.getElementById("saved-count"),
    savedLink: document.getElementById("saved-link"),
    search: document.getElementById("search"),
    searchForm: document.getElementById("search-form"),
    right: document.getElementById("right-panel"),
    railLeft: document.getElementById("rail-left"),
    menuBtn: document.getElementById("menu-btn"),
    backdrop: document.getElementById("backdrop"),
    themeToggle: document.getElementById("theme-toggle"),
    promptLink: document.getElementById("prompt-link"),
  };

  const state = {
    dates: [],
    digests: {},
    items: [],
    bookmarks: loadBookmarks(),
    monthOpen: {},
    query: "",
    topics: null,
    promptText: null,
  };

  function loadBookmarks() {
    try {
      const raw = JSON.parse(localStorage.getItem(BOOKMARK_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.filter((b) => b && typeof b.date === "string" && typeof b.url === "string");
    } catch {
      return [];
    }
  }

  function saveBookmarks() {
    localStorage.setItem(BOOKMARK_KEY, JSON.stringify(state.bookmarks));
  }

  function bookmarkKey(date, url) {
    return `${date}::${url}`;
  }

  function isBookmarked(date, url) {
    const key = bookmarkKey(date, url);
    return state.bookmarks.some((b) => bookmarkKey(b.date, b.url) === key);
  }

  function toggleBookmark(date, url) {
    if (isBookmarked(date, url)) {
      state.bookmarks = state.bookmarks.filter((b) => bookmarkKey(b.date, b.url) !== bookmarkKey(date, url));
    } else {
      state.bookmarks = [{ date, url }, ...state.bookmarks];
    }
    saveBookmarks();
    const route = parseHash();
    if (route.type === "saved") {
      render();
      return;
    }
    renderSidebar();
    const on = isBookmarked(date, url);
    document.querySelectorAll(".star").forEach((btn) => {
      if (btn.dataset.date !== date || btn.dataset.url !== url) return;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("aria-label", on ? "取消收藏" : "加入收藏");
      btn.textContent = on ? "★" : "☆";
    });
  }

  function applyTheme(theme) {
    const next = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_KEY, next);
    els.themeToggle.textContent = next === "dark" ? "淺色" : "深色";
    els.themeToggle.setAttribute("aria-label", next === "dark" ? "切換為淺色外觀" : "切換為深色外觀");
  }

  function initTheme() {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "dark" || stored === "light") {
      applyTheme(stored);
      return;
    }
    applyTheme(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDateLong(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    const dow = WEEKDAYS[date.getUTCDay()];
    return `${y}年${m}月${d}日（${dow}）`;
  }

  function formatDateShort(iso) {
    const [, m, d] = iso.split("-").map(Number);
    return `${m}月${d}日`;
  }

  function setRight(html) {
    els.right.innerHTML = html || "";
    document.querySelector(".shell").classList.toggle("has-right", Boolean(html && html.trim()));
  }

  function weekdayOf(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  }

  function monthKey(iso) {
    return iso.slice(0, 7);
  }

  function formatMonth(key) {
    const [y, m] = key.split("-").map(Number);
    return `${y}年${m}月`;
  }

  function isoWeekParts(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const weekYear = date.getUTCFullYear();
    const yearStart = new Date(Date.UTC(weekYear, 0, 1));
    const week = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
    return { weekYear, week };
  }

  function isoWeekId(iso) {
    const { weekYear, week } = isoWeekParts(iso);
    return `${weekYear}-W${String(week).padStart(2, "0")}`;
  }

  function mondayOfIsoWeek(weekYear, week) {
    const jan4 = new Date(Date.UTC(weekYear, 0, 4));
    const day = jan4.getUTCDay() || 7;
    const monday = new Date(jan4);
    monday.setUTCDate(jan4.getUTCDate() - (day - 1) + (week - 1) * 7);
    return monday;
  }

  function formatIso(date) {
    return date.toISOString().slice(0, 10);
  }

  function weekRangeLabel(weekId) {
    const match = /^(\d{4})-W(\d{2})$/.exec(weekId);
    if (!match) return weekId;
    const year = Number(match[1]);
    const week = Number(match[2]);
    const start = mondayOfIsoWeek(year, week);
    const end = new Date(start);
    end.setUTCDate(start.getUTCDate() + 6);
    return `${year} 年第 ${week} 週 · ${formatDateShort(formatIso(start))}–${formatDateShort(formatIso(end))}`;
  }

  function isTopicTag(tag) {
    return TOPIC_TAGS.has(tag);
  }

  function hashHue(text) {
    let h = 2166136261;
    for (const ch of text) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h) % 360;
  }

  function initials(source) {
    const skip = new Set(["the", "at", "of", "and", "a", "an", "/"]);
    const words = String(source)
      .split(/[\s/]+/)
      .filter((w) => w && !skip.has(w.toLowerCase()));
    if (!words.length) return String(source).slice(0, 2).toUpperCase();
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  function fallbackSvg(item) {
    const key = (item.tags && item.tags[0]) || item.source || "AI";
    const hue = hashHue(key);
    const bg = `hsl(${hue} 32% 32%)`;
    const fg = "hsl(36 40% 95%)";
    const monogram = escapeHtml(initials(item.source || key));
    const label = escapeHtml(String(key).slice(0, 14));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">
      <rect width="160" height="160" fill="${bg}"/>
      <circle cx="126" cy="-8" r="58" fill="rgba(255,255,255,0.08)"/>
      <circle cx="12" cy="150" r="46" fill="rgba(0,0,0,0.12)"/>
      <text x="80" y="86" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="44" font-weight="600" fill="${fg}">${monogram}</text>
      <text x="80" y="132" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" fill="${fg}" fill-opacity="0.82">${label}</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function itemId(item) {
    return `item-${item.issueDate}-${simpleHash(item.url)}`;
  }

  function simpleHash(text) {
    let h = 0;
    for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h.toString(36);
  }

  function parseHash() {
    const raw = (location.hash || "").replace(/^#\/?/, "");
    if (!raw) return { type: "issue", value: null };
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      decoded = raw;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(decoded)) return { type: "issue", value: decoded };
    const tag = /^tag\/(.+)$/.exec(decoded);
    if (tag) return { type: "tag", value: tag[1] };
    const company = /^company\/(.+)$/.exec(decoded);
    if (company) return { type: "company", value: company[1] };
    const week = /^week\/(\d{4}-W\d{2})$/.exec(decoded);
    if (week) return { type: "week", value: week[1] };
    if (decoded === "saved") return { type: "saved", value: "saved" };
    if (decoded === "prompt") return { type: "prompt", value: "prompt" };
    const query = /^q\/(.+)$/.exec(decoded);
    if (query) return { type: "search", value: query[1] };
    return { type: "issue", value: null };
  }

  function setHash(path) {
    const next = `#${path}`;
    if (location.hash === next || (path === "" && (location.hash === "" || location.hash === "#"))) return;
    location.hash = next;
  }

  function closeDrawer() {
    document.body.classList.remove("drawer-open");
    els.backdrop.hidden = true;
    els.menuBtn.setAttribute("aria-expanded", "false");
    els.menuBtn.setAttribute("aria-label", "開啟選單");
  }

  function openDrawer() {
    document.body.classList.add("drawer-open");
    els.backdrop.hidden = false;
    els.menuBtn.setAttribute("aria-expanded", "true");
    els.menuBtn.setAttribute("aria-label", "關閉選單");
    els.search.focus();
  }

  function matchesQuery(item, query) {
    if (!query) return true;
    const hay = [item.title, item.summary, item.takeaway, item.source, item.issueDate, ...(item.tags || [])]
      .join(" ")
      .toLowerCase();
    return query
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .every((token) => hay.includes(token));
  }

  function counts() {
    const topics = new Map();
    const companies = new Map();
    for (const item of state.items) {
      for (const tag of item.tags || []) {
        const map = isTopicTag(tag) ? topics : companies;
        map.set(tag, (map.get(tag) || 0) + 1);
      }
    }
    const sortCount = (map) =>
      [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hant"));
    return { topics: sortCount(topics), companies: sortCount(companies) };
  }

  function renderRailLinks(entries, type, activeValue) {
    if (!entries.length) return `<p class="rail-count">尚無資料</p>`;
    return entries
      .map(([name, count]) => {
        const href = `#${type}/${encodeURIComponent(name)}`;
        const active = activeValue === name ? " is-active" : "";
        const current = activeValue === name ? ' aria-current="page"' : "";
        return `<li><a class="rail-link${active}" href="${href}"${current}><span>${escapeHtml(name)}</span><span class="count">${count}</span></a></li>`;
      })
      .join("");
  }

  function renderSidebar() {
    const route = parseHash();
    const { topics, companies } = counts();
    const months = new Map();
    for (const date of state.dates) {
      const key = monthKey(date);
      if (!months.has(key)) months.set(key, []);
      months.get(key).push(date);
    }

    const currentDate = route.type === "issue" ? route.value || state.dates[0] : null;
    if (currentDate && state.monthOpen[monthKey(currentDate)] === undefined) {
      state.monthOpen[monthKey(currentDate)] = true;
    }
    if (!Object.keys(state.monthOpen).length && state.dates[0]) {
      state.monthOpen[monthKey(state.dates[0])] = true;
    }

    els.issueList.innerHTML = [...months.entries()]
      .map(([key, dates]) => {
        const open = state.monthOpen[key] !== false;
        const items = dates
          .map((date) => {
            const active = currentDate === date ? " is-active" : "";
            const current = currentDate === date ? ' aria-current="page"' : "";
            return `<li><a class="issue-link${active}" href="#${date}"${current}><span>${formatDateShort(date)}</span><span class="dow">週${weekdayOf(date)}</span></a></li>`;
          })
          .join("");
        return `<div class="month-group">
          <button type="button" class="month-toggle" data-month="${key}" aria-expanded="${open ? "true" : "false"}">
            <span>${formatMonth(key)}</span>
            <span class="chevron" aria-hidden="true">▾</span>
          </button>
          <ul class="issue-dates">${items}</ul>
        </div>`;
      })
      .join("");

    const activeTag = route.type === "tag" ? route.value : null;
    const activeCompany = route.type === "company" ? route.value : null;
    els.topicList.innerHTML = renderRailLinks(topics, "tag", activeTag);
    els.companyList.innerHTML = renderRailLinks(companies, "company", activeCompany);

    els.savedLink.classList.toggle("is-active", route.type === "saved");
    els.savedLink.toggleAttribute("aria-current", route.type === "saved");
    if (route.type === "saved") els.savedLink.setAttribute("aria-current", "page");
    else els.savedLink.removeAttribute("aria-current");
    if (els.promptLink) {
      els.promptLink.classList.toggle("is-active", route.type === "prompt");
      if (route.type === "prompt") els.promptLink.setAttribute("aria-current", "page");
      else els.promptLink.removeAttribute("aria-current");
    }

    els.savedCount.textContent = state.bookmarks.length ? `${state.bookmarks.length} 則` : "尚未收藏";

    const savedItems = state.bookmarks
      .map((b) => state.items.find((it) => it.issueDate === b.date && it.url === b.url))
      .filter(Boolean)
      .slice(0, 8);
    els.savedList.innerHTML = savedItems
      .map((item) => {
        return `<li><a class="rail-link" href="#${item.issueDate}"><span>${escapeHtml(item.title)}</span></a></li>`;
      })
      .join("");
  }

  function thumbHtml(item) {
    const fallback = fallbackSvg(item);
    const src = item.image ? escapeHtml(item.image) : fallback;
    return `<div class="card-thumb">
      <img src="${src}" alt="" loading="lazy" decoding="async" data-fallback="${escapeHtml(fallback)}">
    </div>`;
  }

  function tagsHtml(item) {
    return (item.tags || [])
      .map((tag) => {
        const type = isTopicTag(tag) ? "tag" : "company";
        return `<a href="#${type}/${encodeURIComponent(tag)}">${escapeHtml(tag)}</a>`;
      })
      .join(" · ");
  }

  function starHtml(item) {
    const on = isBookmarked(item.issueDate, item.url);
    return `<button type="button" class="star" data-date="${escapeHtml(item.issueDate)}" data-url="${escapeHtml(item.url)}" aria-pressed="${on ? "true" : "false"}" aria-label="${on ? "取消收藏" : "加入收藏"}">${on ? "★" : "☆"}</button>`;
  }

  function renderCard(item, opts = {}) {
    const showIssue = opts.showIssue;
    const issueLink = showIssue
      ? `<a class="issue-chip" href="#${item.issueDate}">${formatDateLong(item.issueDate)}</a>`
      : "";
    return `<article class="card" id="${itemId(item)}">
      ${thumbHtml(item)}
      <div class="card-body">
        <div class="card-top">
          <h3 class="card-title"><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener">${escapeHtml(item.title)}</a></h3>
          ${starHtml(item)}
        </div>
        <p class="card-meta">${escapeHtml(item.source)} · ${formatDateShort(item.published)}${item.tags && item.tags.length ? " · " + tagsHtml(item) : ""}</p>
        ${issueLink}
        <p class="card-summary">${escapeHtml(item.summary)}</p>
        <div class="takeaway">
          <p class="takeaway-label">可借鏡</p>
          <p>${escapeHtml(item.takeaway)}</p>
        </div>
      </div>
    </article>`;
  }

  function renderIssue(date) {
    const digest = state.digests[date];
    if (!digest) {
      els.view.innerHTML = `<div class="reading"><p class="empty-note">找不到 ${escapeHtml(date)} 的日報。</p></div>`;
      setRight("");
      return;
    }
    const idx = state.dates.indexOf(date);
    const newer = idx > 0 ? state.dates[idx - 1] : null;
    const older = idx >= 0 && idx < state.dates.length - 1 ? state.dates[idx + 1] : null;
    const weekId = isoWeekId(date);
    const items = (digest.items || []).map((item, i) => ({
      ...item,
      issueDate: digest.date,
      issueTitle: digest.title,
      _index: i + 1,
    }));

    els.view.innerHTML = `<article class="reading">
      <p class="page-kicker">每日動態</p>
      <h1 class="page-title">${escapeHtml(digest.title)}</h1>
      <p class="page-meta">${formatDateLong(digest.date)} · ${items.length} 則</p>
      ${digest.note ? `<p class="page-note">${escapeHtml(digest.note)}</p>` : ""}
      <a class="week-link" href="#week/${weekId}">查看本週綜覽（${weekId}）</a>
      <section class="highlight" aria-labelledby="highlight-heading">
        <h2 id="highlight-heading">今日重點</h2>
        <p>${escapeHtml(digest.highlight)}</p>
      </section>
      <div class="item-list">
        ${items.map((item) => renderCard(item)).join("")}
      </div>
    </article>`;

    const tagCounts = new Map();
    for (const item of items) {
      for (const tag of item.tags || []) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
    const hot = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
    const toc = items
      .map((item) => {
        return `<li><a href="#${date}" data-scroll="${itemId(item)}"><span class="toc-index">${String(item._index).padStart(2, "0")}</span>${escapeHtml(item.title)}</a></li>`;
      })
      .join("");
    const nav = `${newer ? `<a href="#${newer}"><span class="dir">較新一期</span>${formatDateLong(newer)}</a>` : ""}
      ${older ? `<a href="#${older}"><span class="dir">較舊一期</span>${formatDateLong(older)}</a>` : ""}`;
    setRight(`
      <section class="rail-block">
        <h2 class="rail-heading">本期目錄</h2>
        <ol class="toc-list">${toc}</ol>
      </section>
      <section class="rail-block">
        <h2 class="rail-heading">本期熱門</h2>
        <ul class="hot-list">${hot
          .map(([tag, n]) => {
            const type = isTopicTag(tag) ? "tag" : "company";
            return `<li><a href="#${type}/${encodeURIComponent(tag)}">${escapeHtml(tag)}（${n}）</a></li>`;
          })
          .join("")}</ul>
      </section>
      <section class="rail-block">
        <h2 class="rail-heading">前後期</h2>
        <div class="nextprev">${nav}</div>
      </section>`);
  }

  function renderCollection(title, kicker, items, emptyText) {
    setRight("");
    if (!items.length) {
      els.view.innerHTML = `<div class="reading">
        <p class="page-kicker">${escapeHtml(kicker)}</p>
        <h1 class="page-title">${escapeHtml(title)}</h1>
        <p class="empty-note">${escapeHtml(emptyText)}</p>
      </div>`;
      return;
    }
    const dates = new Set(items.map((it) => it.issueDate));
    els.view.innerHTML = `<div class="reading">
      <p class="page-kicker">${escapeHtml(kicker)}</p>
      <h1 class="page-title">${escapeHtml(title)}</h1>
      <p class="page-meta">共 ${items.length} 則，跨 ${dates.size} 期</p>
      <div class="item-list">
        ${items.map((item) => renderCard(item, { showIssue: true })).join("")}
      </div>
    </div>`;
  }

  function renderWeek(weekId) {
    const items = state.items.filter((it) => isoWeekId(it.issueDate) === weekId);
    setRight("");
    if (!items.length) {
      els.view.innerHTML = `<div class="reading">
        <p class="page-kicker">每週綜覽</p>
        <h1 class="page-title">${escapeHtml(weekRangeLabel(weekId))}</h1>
        <p class="empty-note">這個星期還沒有日報。</p>
      </div>`;
      return;
    }
    const byTag = new Map();
    for (const item of items) {
      const tags = item.tags && item.tags.length ? item.tags : ["未分類"];
      for (const tag of tags) {
        if (!byTag.has(tag)) byTag.set(tag, []);
        byTag.get(tag).push(item);
      }
    }
    const groups = [...byTag.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "zh-Hant"));
    const match = /^(\d{4})-W(\d{2})$/.exec(weekId);
    const weekTitle = match ? `${match[1]} 年第 ${Number(match[2])} 週` : weekId;
    const range = weekRangeLabel(weekId);
    const rangeDates = range.includes(" · ") ? range.split(" · ").slice(1).join(" · ") : range;
    els.view.innerHTML = `<div class="reading">
      <p class="page-kicker">每週綜覽</p>
      <h1 class="page-title">${escapeHtml(weekTitle)}</h1>
      <p class="page-meta">${escapeHtml(rangeDates)} · 共 ${items.length} 則</p>
      ${groups
        .map(([tag, group]) => {
          const type = tag !== "未分類" && isTopicTag(tag) ? "tag" : "company";
          const href = tag === "未分類" ? "#" : `#${type}/${encodeURIComponent(tag)}`;
          return `<section class="group-block">
            <h2 class="group-title"><a href="${href}">${escapeHtml(tag)}</a> · ${group.length}</h2>
            <div class="item-list">${group.map((item) => renderCard(item, { showIssue: true })).join("")}</div>
          </section>`;
        })
        .join("")}
    </div>`;
  }


  const GITHUB_EDIT = "https://github.com/jlee58tw/ai-news-radar/edit/main";

  function inlineMarkdown(text) {
    const escaped = escapeHtml(text);
    return escaped
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  function renderMarkdown(src) {
    const lines = String(src).replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        i += 1;
        continue;
      }
      const heading = /^(#{1,3})\s+(.+)$/.exec(line);
      if (heading) {
        const level = heading[1].length;
        out.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
        i += 1;
        continue;
      }
      if (/^[-*]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
          items.push(`<li>${inlineMarkdown(lines[i].replace(/^[-*]\s+/, ""))}</li>`);
          i += 1;
        }
        out.push(`<ul>${items.join("")}</ul>`);
        continue;
      }
      const para = [line];
      i += 1;
      while (i < lines.length && lines[i].trim() && !/^#{1,3}\s+/.test(lines[i]) && !/^[-*]\s+/.test(lines[i])) {
        para.push(lines[i]);
        i += 1;
      }
      out.push(`<p>${inlineMarkdown(para.join(" "))}</p>`);
    }
    return out.join("");
  }

  async function ensureConfig() {
    if (state.topics && state.promptText != null) return;
    const [topicsRes, promptRes] = await Promise.all([
      fetch("config/topics.json"),
      fetch("config/prompt.md"),
    ]);
    if (!topicsRes.ok) throw new Error(`無法讀取搜尋設定（${topicsRes.status}）`);
    if (!promptRes.ok) throw new Error(`無法讀取提示詞（${promptRes.status}）`);
    state.topics = await topicsRes.json();
    state.promptText = await promptRes.text();
  }

  async function renderPrompt() {
    setRight("");
    els.view.innerHTML = `<div class="prompt-page reading"><p class="empty-note">正在載入搜尋設定…</p></div>`;
    try {
      await ensureConfig();
    } catch (err) {
      if (parseHash().type !== "prompt") return;
      els.view.innerHTML = `<div class="prompt-page reading"><p class="status error">${escapeHtml(err.message || "載入失敗。")}</p></div>`;
      return;
    }
    if (parseHash().type !== "prompt") return;

    const cfg = state.topics || {};
    const topics = Array.isArray(cfg.topics) ? cfg.topics : [];
    const companies = Array.isArray(cfg.priority_companies) ? cfg.priority_companies : [];
    const sources = Array.isArray(cfg.source_types) ? cfg.source_types : [];
    const exclusions = Array.isArray(cfg.exclusions) ? cfg.exclusions : [];
    const window = cfg.time_window || {};
    const fmt = cfg.item_format || {};
    const scope = cfg.scope || {};

    const topicCards = topics
      .map((topic) => {
        const title = topic.name_zh || topic.name || "";
        const en = topic.name_zh && topic.name && topic.name_zh !== topic.name
          ? `<p class="topic-en">${escapeHtml(topic.name)}</p>`
          : "";
        const chips = (topic.keywords || [])
          .map((kw) => `<li><span class="chip">${escapeHtml(kw)}</span></li>`)
          .join("");
        return `<article class="topic-card">
          <h3>${escapeHtml(title)}</h3>
          ${en}
          <p>${escapeHtml(topic.description || "")}</p>
          ${chips ? `<ul class="chip-row">${chips}</ul>` : ""}
        </article>`;
      })
      .join("");

    const companyCards = companies
      .map((company) => {
        const featured = company.priority === "especially" ? " is-featured" : "";
        const note = company.notes
          ? `<span class="co-note">${escapeHtml(company.notes)}</span>`
          : company.priority === "especially"
            ? `<span class="co-note">優先</span>`
            : "";
        return `<span class="company-chip${featured}"><span class="co-name">${escapeHtml(company.name || "")}</span>${note}</span>`;
      })
      .join("");

    const sourceList = sources.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
    const exclusionList = exclusions.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
    const formatList = ["link", "summary", "takeaway", "highlight"]
      .filter((key) => fmt[key])
      .map((key) => `<li>${escapeHtml(fmt[key])}</li>`)
      .join("");

    els.view.innerHTML = `<article class="prompt-page reading">
      <p class="page-kicker">搜尋設定</p>
      <h1 class="page-title">${escapeHtml(cfg.title || "搜尋設定 / Prompt")}</h1>
      <p class="page-meta">目標 ${escapeHtml(String(cfg.item_count || 10))} 則／天 · ${escapeHtml(scope.name || "AI SDLC")} · ${escapeHtml(cfg.language || "zh-Hant-TW")}</p>
      ${cfg.description ? `<p class="page-note">${escapeHtml(cfg.description)}</p>` : ""}
      <p class="prompt-note">這是每日排程實際使用的搜尋提示與主題清單，以 repo 裡的 <code>config/</code> 為準。若要新增主題或修改規則，請在 GitHub 編輯對應檔案；變更會經過 PR 與 <code>validate</code> 檢查，合併並發佈後，網站這一頁與下一趟日報才會跟著更新。</p>
      <ul class="edit-links">
        <li><a href="${GITHUB_EDIT}/config/topics.json" target="_blank" rel="noopener">在 GitHub 編輯 topics.json</a></li>
        <li><a href="${GITHUB_EDIT}/config/prompt.md" target="_blank" rel="noopener">在 GitHub 編輯 prompt.md</a></li>
      </ul>

      <section class="prompt-section" id="prompt-topics">
        <h2>主題</h2>
        <div class="topic-grid">${topicCards}</div>
      </section>

      <section class="prompt-section" id="prompt-companies">
        <h2>優先公司</h2>
        <div class="company-grid">${companyCards}</div>
      </section>

      <section class="prompt-section" id="prompt-sources">
        <h2>來源類型</h2>
        <ul class="rule-list">${sourceList}</ul>
      </section>

      <section class="prompt-section" id="prompt-rules">
        <h2>時間範圍與規則</h2>
        <ul class="rule-list">
          ${window.default ? `<li>${escapeHtml(window.default)}</li>` : ""}
          ${window.monday ? `<li>${escapeHtml(window.monday)}</li>` : ""}
          ${window.fallback ? `<li>${escapeHtml(window.fallback)}</li>` : ""}
          ${cfg.item_count_rule ? `<li>${escapeHtml(cfg.item_count_rule)}</li>` : ""}
        </ul>
        ${scope.description ? `<p class="page-note">${escapeHtml(scope.description)}</p>` : ""}
      </section>

      <section class="prompt-section" id="prompt-format">
        <h2>條目格式</h2>
        <ul class="rule-list">${formatList}</ul>
      </section>

      <section class="prompt-section" id="prompt-exclusions">
        <h2>排除與限制</h2>
        <ul class="rule-list">${exclusionList}</ul>
      </section>

      <section class="prompt-section" id="prompt-full">
        <h2>完整提示詞</h2>
        <div class="prompt-source md-body">${renderMarkdown(state.promptText || "")}</div>
      </section>
    </article>`;

    setRight(`
      <section class="rail-block">
        <h2 class="rail-heading">本頁目錄</h2>
        <ol class="toc-list">
          <li><a href="#prompt" data-scroll="prompt-topics">主題</a></li>
          <li><a href="#prompt" data-scroll="prompt-companies">優先公司</a></li>
          <li><a href="#prompt" data-scroll="prompt-sources">來源類型</a></li>
          <li><a href="#prompt" data-scroll="prompt-rules">時間範圍與規則</a></li>
          <li><a href="#prompt" data-scroll="prompt-format">條目格式</a></li>
          <li><a href="#prompt" data-scroll="prompt-exclusions">排除與限制</a></li>
          <li><a href="#prompt" data-scroll="prompt-full">完整提示詞</a></li>
        </ol>
      </section>
      <section class="rail-block">
        <h2 class="rail-heading">編輯</h2>
        <ul class="hot-list">
          <li><a href="${GITHUB_EDIT}/config/topics.json" target="_blank" rel="noopener">編輯 topics.json</a></li>
          <li><a href="${GITHUB_EDIT}/config/prompt.md" target="_blank" rel="noopener">編輯 prompt.md</a></li>
        </ul>
      </section>`);
  }

  function render() {
    const route = parseHash();
    els.status.hidden = true;
    els.view.hidden = false;

    if (route.type === "search") {
      const query = route.value || "";
      if (els.search.value !== query) els.search.value = query;
      state.query = query;
      const items = state.items.filter((it) => matchesQuery(it, query));
      renderCollection(`搜尋「${query}」`, "全站搜尋", items, `沒有符合「${query}」的條目。`);
    } else if (route.type === "tag") {
      if (els.search.value) els.search.value = "";
      const items = state.items.filter((it) => (it.tags || []).includes(route.value));
      renderCollection(route.value, "主題", items, `還沒有標為「${route.value}」的條目。`);
    } else if (route.type === "company") {
      if (els.search.value) els.search.value = "";
      const items = state.items.filter((it) => (it.tags || []).includes(route.value));
      renderCollection(route.value, "公司", items, `還沒有與「${route.value}」相關的條目。`);
    } else if (route.type === "week") {
      if (els.search.value) els.search.value = "";
      renderWeek(route.value);
    } else if (route.type === "saved") {
      if (els.search.value) els.search.value = "";
      const items = state.bookmarks
        .map((b) => state.items.find((it) => it.issueDate === b.date && it.url === b.url))
        .filter(Boolean);
      renderCollection("收藏", "我的清單", items, "尚未收藏任何條目。點條目旁的星號即可加入。");
    } else if (route.type === "prompt") {
      if (els.search.value) els.search.value = "";
      renderPrompt();
    } else {
      if (els.search.value && route.type === "issue") els.search.value = "";
      const date = route.value && state.digests[route.value] ? route.value : state.dates[0];
      if (route.value && !state.digests[route.value] && state.dates[0]) {
        els.view.innerHTML = `<div class="reading"><p class="empty-note">找不到 ${escapeHtml(route.value)} 的日報。</p></div>`;
        setRight("");
      } else {
        renderIssue(date);
      }
    }
    renderSidebar();
    bindThumbs();
    document.title = document.querySelector(".page-title")
      ? `${document.querySelector(".page-title").textContent} · AI SDLC 日報`
      : "AI SDLC 日報";
  }

  function bindThumbs() {
    els.view.querySelectorAll("img[data-fallback]").forEach((img) => {
      img.addEventListener("error", () => {
        if (img.dataset.failed) return;
        img.dataset.failed = "1";
        img.src = img.dataset.fallback;
      });
    });
  }

  async function load() {
    initTheme();
    try {
      const indexRes = await fetch(INDEX_URL);
      if (!indexRes.ok) throw new Error(`無法讀取索引（${indexRes.status}）`);
      const index = await indexRes.json();
      const dates = Array.isArray(index.dates) ? index.dates : [];
      if (!dates.length) throw new Error("索引中沒有日報");
      const digests = {};
      const results = await Promise.all(
        dates.map(async (date) => {
          const res = await fetch(`data/${date}.json`);
          if (!res.ok) throw new Error(`無法讀取 ${date}（${res.status}）`);
          return [date, await res.json()];
        })
      );
      const items = [];
      for (const [date, digest] of results) {
        digests[date] = digest;
        (digest.items || []).forEach((item, i) => {
          items.push({ ...item, issueDate: digest.date || date, issueTitle: digest.title, _index: i + 1 });
        });
      }
      state.dates = dates;
      state.digests = digests;
      state.items = items;
      render();
    } catch (err) {
      els.status.hidden = false;
      els.status.classList.add("error");
      els.status.textContent = err && err.message ? err.message : "載入失敗。";
      els.view.hidden = true;
    }
  }

  els.themeToggle.addEventListener("click", () => {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });

  els.menuBtn.addEventListener("click", () => {
    if (document.body.classList.contains("drawer-open")) closeDrawer();
    else openDrawer();
  });

  els.backdrop.addEventListener("click", closeDrawer);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDrawer();
  });

  els.railLeft.addEventListener("click", (event) => {
    const toggle = event.target.closest(".month-toggle");
    if (toggle) {
      const key = toggle.dataset.month;
      const open = toggle.getAttribute("aria-expanded") !== "true";
      state.monthOpen[key] = open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      return;
    }
    const link = event.target.closest("a[href^='#']");
    if (link && window.matchMedia("(max-width: 799px)").matches) closeDrawer();
  });

  els.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = els.search.value.trim();
    if (query) setHash(`q/${encodeURIComponent(query)}`);
    else setHash(state.dates[0] || "");
  });

  let searchTimer = 0;
  els.search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const query = els.search.value.trim();
      if (query) setHash(`q/${encodeURIComponent(query)}`);
      else if (parseHash().type === "search") setHash(state.dates[0] || "");
    }, 220);
  });

  document.addEventListener("click", (event) => {
    const star = event.target.closest(".star");
    if (star) {
      event.preventDefault();
      toggleBookmark(star.dataset.date, star.dataset.url);
      return;
    }
    const scrollLink = event.target.closest("[data-scroll]");
    if (scrollLink) {
      event.preventDefault();
      const target = document.getElementById(scrollLink.dataset.scroll);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  window.addEventListener("hashchange", () => {
    render();
    window.scrollTo(0, 0);
  });

  load();
})();
