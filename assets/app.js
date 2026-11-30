(() => {
  const DATA = "data";
  const THEME_KEY = "ai-sdlc-theme";

  const $ = (id) => document.getElementById(id);
  const statusEl = $("status");
  const digestEl = $("digest");
  const picker = $("date-picker");
  const searchEl = $("search");
  const chipsEl = $("chips");
  const itemsEl = $("items");
  const emptyFilterEl = $("empty-filter");
  const prevBtn = $("prev-date");
  const nextBtn = $("next-date");
  const themeBtn = $("theme-toggle");

  const state = {
    dates: [],
    current: null,
    digest: null,
    query: "",
    tags: new Set(),
  };

  function showStatus(message, isError = false) {
    statusEl.hidden = !message;
    statusEl.textContent = message || "";
    statusEl.style.color = isError ? "var(--accent)" : "var(--muted)";
    digestEl.hidden = Boolean(message);
  }

  function preferredTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const next = theme === "dark" ? "淺色" : "深色";
    themeBtn.setAttribute("aria-label", `切換成${next}模式`);
    themeBtn.querySelector(".theme-label").textContent = theme === "dark" ? "深色" : "淺色";
  }

  function formatTaipei(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat("zh-Hant-TW", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date) + "（Asia/Taipei）";
  }

  function formatDay(ymd) {
    const [y, m, d] = ymd.split("-").map(Number);
    const weekday = new Intl.DateTimeFormat("zh-Hant-TW", {
      timeZone: "Asia/Taipei",
      weekday: "short",
    }).format(new Date(Date.UTC(y, m - 1, d, 0, 0, 0)));
    return `${Number(y)} 年 ${Number(m)} 月 ${Number(d)} 日（${weekday}）`;
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function uniqueTags(items) {
    const seen = new Set();
    const list = [];
    for (const item of items) {
      for (const tag of item.tags || []) {
        if (!seen.has(tag)) {
          seen.add(tag);
          list.push(tag);
        }
      }
    }
    return list;
  }

  function matches(item) {
    if (state.tags.size) {
      const tags = new Set(item.tags || []);
      for (const tag of state.tags) {
        if (!tags.has(tag)) return false;
      }
    }
    const q = state.query.trim().toLowerCase();
    if (!q) return true;
    const hay = [item.title, item.source, item.summary, item.takeaway, ...(item.tags || [])]
      .join("\n")
      .toLowerCase();
    return hay.includes(q);
  }

  function renderChips() {
    const tags = uniqueTags(state.digest.items);
    chipsEl.innerHTML = "";
    $("tag-filters").hidden = tags.length === 0;
    for (const tag of tags) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = tag;
      btn.setAttribute("aria-pressed", state.tags.has(tag) ? "true" : "false");
      btn.addEventListener("click", () => {
        if (state.tags.has(tag)) state.tags.delete(tag);
        else state.tags.add(tag);
        renderItems();
        renderChips();
      });
      chipsEl.appendChild(btn);
    }
  }

  function renderItems() {
    const visible = state.digest.items.filter(matches);
    itemsEl.innerHTML = visible.map((item) => {
      const tags = (item.tags || [])
        .map((tag) => `<li>${escapeHtml(tag)}</li>`)
        .join("");
      return `<li class="item">
        <h3><a href="${escapeHtml(item.url)}" rel="noopener noreferrer">${escapeHtml(item.title)}</a></h3>
        <p class="item-meta"><span>${escapeHtml(item.source)}</span><span>${escapeHtml(item.published)}</span></p>
        <p class="summary">${escapeHtml(item.summary)}</p>
        <p class="takeaway"><strong>可借鏡</strong>${escapeHtml(item.takeaway)}</p>
        ${tags ? `<ul class="item-tags">${tags}</ul>` : ""}
      </li>`;
    }).join("");
    emptyFilterEl.hidden = visible.length !== 0;
  }

  function renderDigest() {
    const d = state.digest;
    $("digest-kicker").textContent = formatDay(d.date);
    $("digest-title").textContent = d.title;
    $("digest-meta").textContent = `共 ${d.items.length} 則 · 產生於 ${formatTaipei(d.generated_at)}`;
    const note = $("digest-note");
    if (d.note) {
      note.hidden = false;
      note.textContent = d.note;
    } else {
      note.hidden = true;
      note.textContent = "";
    }
    $("highlight-body").textContent = d.highlight;
    renderChips();
    renderItems();
    digestEl.hidden = false;
    document.title = d.title;
  }

  function updateNav() {
    const dates = state.dates;
    const i = dates.indexOf(state.current);
    // dates are newest-first
    nextBtn.disabled = i <= 0;
    prevBtn.disabled = i < 0 || i >= dates.length - 1;
    picker.min = dates[dates.length - 1] || "";
    picker.max = dates[0] || "";
    picker.value = state.current || "";
    const allowed = new Set(dates);
    picker.oninput = () => {
      if (allowed.has(picker.value)) {
        loadDate(picker.value, true);
      } else {
        picker.value = state.current;
      }
    };
  }

  async function loadDate(date, pushHash) {
    showStatus("載入中…");
    try {
      const res = await fetch(`${DATA}/${date}.json`);
      if (!res.ok) throw new Error(`找不到 ${date} 的日報`);
      state.current = date;
      state.digest = await res.json();
      state.tags = new Set();
      showStatus("");
      renderDigest();
      updateNav();
      if (pushHash) {
        const url = `${location.pathname}${location.search}#${date}`;
        history.pushState({ date }, "", url);
      }
    } catch (err) {
      showStatus(err.message || "載入失敗。", true);
    }
  }

  async function init() {
    applyTheme(preferredTheme());
    themeBtn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
    });

    searchEl.addEventListener("input", () => {
      state.query = searchEl.value;
      if (state.digest) renderItems();
    });
    prevBtn.addEventListener("click", () => {
      const i = state.dates.indexOf(state.current);
      if (i < state.dates.length - 1) loadDate(state.dates[i + 1], true);
    });
    nextBtn.addEventListener("click", () => {
      const i = state.dates.indexOf(state.current);
      if (i > 0) loadDate(state.dates[i - 1], true);
    });
    window.addEventListener("popstate", () => {
      const date = dateFromHash() || state.dates[0];
      if (date && date !== state.current) loadDate(date, false);
    });

    try {
      const res = await fetch(`${DATA}/index.json`);
      if (!res.ok) throw new Error("找不到日報索引。");
      const index = await res.json();
      state.dates = Array.isArray(index.dates) ? index.dates : [];
      if (!state.dates.length) throw new Error("還沒有日報資料。");
      const requested = dateFromHash();
      const initial = state.dates.includes(requested) ? requested : state.dates[0];
      await loadDate(initial, false);
    } catch (err) {
      showStatus(err.message || "載入失敗。", true);
    }
  }

  function dateFromHash() {
    const raw = location.hash.replace(/^#/, "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "";
  }

  init();
})();
