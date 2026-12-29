(() => {
  "use strict";

  const DATA_URL = "./data/latest.json";
  const REPORTS_INDEX_URL = "./reports/index.json";
  const THEME_STORAGE_KEY = "daily-economy-theme";

  const state = {
    data: null,
    activeId: "kospi",
    activeTab: "live",
    reports: [],
    selectedReportFile: "",
    reportsLoaded: false,
  };

  // DOM 요소 캐시
  const els = {
    reportTitle: document.getElementById("reportTitle"),
    sampleBadge: document.getElementById("sampleBadge"),
    updatedAt: document.getElementById("updatedAt"),
    sourceInfo: document.getElementById("sourceInfo"),
    errorBanner: document.getElementById("errorBanner"),
    kpiGrid: document.getElementById("kpiGrid"),
    gaugeSection: document.getElementById("gaugeSection"),
    gaugeGrid: document.getElementById("gaugeGrid"),
    chartTabs: document.getElementById("chartTabs"),
    chartSubtitle: document.getElementById("chartSubtitle"),
    chartStats: document.getElementById("chartStats"),
    chartStage: document.getElementById("chartStage"),
    trendSvg: document.getElementById("trendSvg"),
    chartTooltip: document.getElementById("chartTooltip"),
    newsList: document.getElementById("newsList"),
    scheduleList: document.getElementById("scheduleList"),
    scheduleCount: document.getElementById("scheduleCount"),
    refreshBtn: document.getElementById("refreshBtn"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeToggleLabel: document.getElementById("themeToggleLabel"),
    themeIconSun: document.getElementById("themeIconSun"),
    themeIconMoon: document.getElementById("themeIconMoon"),
    themeColorMeta: document.getElementById("themeColorMeta"),
    termModalBackdrop: document.getElementById("termModalBackdrop"),
    termPopover: document.getElementById("termPopover"),
    termPopoverTitle: document.getElementById("termPopoverTitle"),
    termPopoverBody: document.getElementById("termPopoverBody"),
    termPopoverClose: document.getElementById("termPopoverClose"),
    tabLive: document.getElementById("tabLive"),
    tabBriefing: document.getElementById("tabBriefing"),
    panelLive: document.getElementById("panelLive"),
    panelBriefing: document.getElementById("panelBriefing"),
    reportSelect: document.getElementById("reportSelect"),
    reportCountBadge: document.getElementById("reportCountBadge"),
    reportOpenNew: document.getElementById("reportOpenNew"),
    briefingTitle: document.getElementById("briefingTitle"),
    briefingStatus: document.getElementById("briefingStatus"),
    briefingEmpty: document.getElementById("briefingEmpty"),
    briefingError: document.getElementById("briefingError"),
    briefingErrorMsg: document.getElementById("briefingErrorMsg"),
    briefingErrorLink: document.getElementById("briefingErrorLink"),
    briefingFrameWrap: document.getElementById("briefingFrameWrap"),
    reportFrame: document.getElementById("reportFrame"),
  };

  /* -------------------- 숫자·형식 유틸 -------------------- */
  function formatNumber(val, decimals = 2) {
    if (typeof val !== "number" || Number.isNaN(val)) return "-";
    return val.toLocaleString("ko-KR", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function directionClass(num) {
    if (num > 0) return "is-up";
    if (num < 0) return "is-down";
    return "is-flat";
  }

  function directionArrow(num) {
    if (num > 0) return "▲";
    if (num < 0) return "▼";
    return "―";
  }

  function signedNumber(num, decimals = 2, suffix = "") {
    if (typeof num !== "number" || Number.isNaN(num)) return "-";
    const sign = num > 0 ? "+" : "";
    return `${sign}${formatNumber(num, decimals)}${suffix}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* -------------------- 테마(라이트/다크모드) -------------------- */
  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    const isDark = resolved === "dark";
    els.themeToggleBtn.setAttribute("aria-pressed", String(isDark));
    els.themeToggleLabel.textContent = isDark ? "라이트모드" : "다크모드";
    els.themeIconSun.hidden = !isDark;
    els.themeIconMoon.hidden = isDark;
    if (els.themeColorMeta) {
      els.themeColorMeta.setAttribute("content", isDark ? "#161b22" : "#ffffff");
    }
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_STORAGE_KEY);
    } catch (_) {
      // 사생활 보호 모드 등에서 localStorage 접근 불가 시 무시
    }
    applyTheme(saved || "light");

    els.themeToggleBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      const next = current === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch (_) {}
      if (state.data) renderChart();
    });
  }

  /* -------------------- 경제 용어 설명 팝오버 -------------------- */
  function openTermPopover(title, description) {
    els.termPopoverTitle.textContent = `${title} 쉽게 이해하기`;
    els.termPopoverBody.textContent = description;
    els.termModalBackdrop.hidden = false;
    els.termPopover.hidden = false;
    els.termPopoverClose.focus();
  }

  function closeTermPopover() {
    els.termModalBackdrop.hidden = true;
    els.termPopover.hidden = true;
  }

  function initTermPopover() {
    els.termPopoverClose.addEventListener("click", closeTermPopover);
    els.termModalBackdrop.addEventListener("click", closeTermPopover);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !els.termPopover.hidden) {
        closeTermPopover();
      }
    });
  }

  /* -------------------- KPI 카드 렌더링 -------------------- */
  function renderKpis() {
    const indicators = state.data?.indicators || [];
    els.kpiGrid.innerHTML = "";

    indicators.forEach((item) => {
      const dir = directionClass(item.change);
      const arrow = directionArrow(item.change);
      const isActive = item.id === state.activeId;

      const card = document.createElement("article");
      card.className = `kpi-card ${dir}${isActive ? " is-active" : ""}`;
      card.setAttribute("role", "listitem");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-label", `${item.name} ${formatNumber(item.value, item.decimals)}${item.unit || ""}, 전일 대비 ${signedNumber(item.change_pct, 2, "%")}`);

      card.innerHTML = `
        <div class="kpi-top">
          <div class="kpi-name-wrap">
            <h3 class="kpi-name">${escapeHtml(item.name)}</h3>
            <p class="kpi-sub">${escapeHtml(item.subtitle || "")}</p>
          </div>
          <button type="button" class="help-btn" aria-label="${escapeHtml(item.name)} 용어 설명 보기" title="쉬운 설명 보기">?</button>
        </div>
        <div class="kpi-value">
          ${formatNumber(item.value, item.decimals)}<span class="kpi-unit">${escapeHtml(item.unit || "")}</span>
        </div>
        <div class="kpi-change-row">
          <span class="delta-pill">${arrow} ${signedNumber(item.change_pct, 2, "%")}</span>
          <span class="delta-abs">${signedNumber(item.change, item.decimals, item.delta_suffix || "")}</span>
        </div>
      `;

      // 카드 클릭 -> 차트 전환
      card.addEventListener("click", (e) => {
        if (e.target.closest(".help-btn")) return;
        selectIndicator(item.id);
      });

      card.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".help-btn")) {
          e.preventDefault();
          selectIndicator(item.id);
        }
      });

      // ? 버튼 클릭 -> 용어 설명 팝오버
      const helpBtn = card.querySelector(".help-btn");
      helpBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openTermPopover(item.name, item.tooltip || "주요 경제 지표입니다.");
      });

      els.kpiGrid.appendChild(card);
    });
  }

  /* -------------------- 52주 최저–최고 게이지 렌더링 -------------------- */
  function formatGaugeValue(val, decimals, unit) {
    const numStr = formatNumber(val, decimals);
    if (unit === "$") return `$${numStr}`;
    return `${numStr}${unit ? `<span class="gauge-unit">${escapeHtml(unit)}</span>` : ""}`;
  }

  function formatGaugeBound(val, decimals, unit) {
    const numStr = formatNumber(val, decimals);
    if (unit === "$") return `$${numStr}`;
    return `${numStr}${unit || ""}`;
  }

  function renderGauges52w() {
    const items = Array.isArray(state.data?.gauges_52w) ? state.data.gauges_52w : [];
    if (!els.gaugeSection || !els.gaugeGrid) return;

    if (!items.length) {
      els.gaugeSection.hidden = true;
      return;
    }

    els.gaugeSection.hidden = false;
    els.gaugeGrid.innerHTML = "";

    items.forEach((item) => {
      const decimals = typeof item.decimals === "number" ? item.decimals : 2;
      const unit = item.unit || "";
      const rawPct = typeof item.position_pct === "number" ? item.position_pct : 50;
      const pct = Math.max(0, Math.min(100, rawPct));
      const markerLeft = Math.max(4, Math.min(96, pct));
      const zoneClass = pct >= 70 ? "zone-high" : pct <= 30 ? "zone-low" : "zone-mid";

      const card = document.createElement("article");
      card.className = "gauge-card";
      card.setAttribute("role", "listitem");
      card.setAttribute(
        "aria-label",
        `${item.name} 현재 ${formatGaugeBound(item.current, decimals, unit)}, 52주 범위 중 ${pct.toFixed(0)}% 위치`
      );

      card.innerHTML = `
        <div class="gauge-head">
          <h3 class="gauge-name">${escapeHtml(item.name)}</h3>
          <span class="gauge-pct ${zoneClass}">${pct.toFixed(0)}%</span>
        </div>
        <div class="gauge-current">${formatGaugeValue(item.current, decimals, unit)}</div>
        <div class="gauge-track" aria-hidden="true">
          <div class="gauge-fill" style="width: ${pct.toFixed(1)}%"></div>
          <span class="gauge-marker ${zoneClass}" style="left: ${markerLeft.toFixed(1)}%"></span>
        </div>
        <div class="gauge-range">
          <span title="52주 최저">저 ${escapeHtml(formatGaugeBound(item.low_52w, decimals, unit))}</span>
          <span title="52주 최고">고 ${escapeHtml(formatGaugeBound(item.high_52w, decimals, unit))}</span>
        </div>
      `;

      els.gaugeGrid.appendChild(card);
    });
  }

  /* -------------------- 차트 탭 & SVG 추세 차트 -------------------- */
  function renderChartTabs() {
    const indicators = state.data?.indicators || [];
    els.chartTabs.innerHTML = "";

    indicators.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chart-tab";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(item.id === state.activeId));
      btn.textContent = item.name;
      btn.addEventListener("click", () => selectIndicator(item.id));
      els.chartTabs.appendChild(btn);
    });
  }

  function renderChart() {
    const indicators = state.data?.indicators || [];
    const active = indicators.find((i) => i.id === state.activeId) || indicators[0];
    if (!active) return;

    const history = Array.isArray(active.history) ? active.history : [];
    const decimals = active.decimals ?? 2;
    const unit = active.unit || "";

    els.chartSubtitle.textContent = `${active.name} (${active.subtitle || active.symbol || ""}) · 최근 ${history.length}거래일 추세`;

    if (history.length < 2) {
      els.chartStats.innerHTML = "";
      els.trendSvg.innerHTML = `<text x="360" y="130" text-anchor="middle" fill="var(--text-muted)" font-size="14">표시할 추세 데이터가 충분하지 않습니다.</text>`;
      return;
    }

    const values = history.map((d) => d.value);
    const firstVal = values[0];
    const lastVal = values[values.length - 1];
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const periodDiff = lastVal - firstVal;
    const periodPct = firstVal !== 0 ? (periodDiff / firstVal) * 100 : 0;
    const dir = directionClass(periodDiff);

    // 기간 요약 칩
    els.chartStats.innerHTML = `
      <span class="stat-chip">최근값 <strong>${formatNumber(lastVal, decimals)}${escapeHtml(unit)}</strong></span>
      <span class="stat-chip">기간 최고 <strong>${formatNumber(maxVal, decimals)}${escapeHtml(unit)}</strong></span>
      <span class="stat-chip">기간 최저 <strong>${formatNumber(minVal, decimals)}${escapeHtml(unit)}</strong></span>
      <span class="stat-chip ${dir}">기간 변동 <strong>${directionArrow(periodDiff)} ${signedNumber(periodPct, 2, "%")}</strong></span>
    `;

    // SVG 좌표 계산
    const W = 720;
    const H = 260;
    const pad = { top: 20, right: 20, bottom: 32, left: 64 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const range = maxVal - minVal || 1;
    const yMin = minVal - range * 0.12;
    const yMax = maxVal + range * 0.12;

    const xAt = (idx) => pad.left + (idx / (history.length - 1)) * plotW;
    const yAt = (val) => pad.top + ((yMax - val) / (yMax - yMin)) * plotH;

    const points = history.map((pt, i) => ({
      x: xAt(i),
      y: yAt(pt.value),
      date: pt.date,
      value: pt.value,
    }));

    const linePath = points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(" ");

    const areaPath =
      `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${(pad.top + plotH).toFixed(2)} ` +
      `L ${points[0].x.toFixed(2)} ${(pad.top + plotH).toFixed(2)} Z`;

    const strokeColor =
      periodDiff > 0 ? "var(--up)" : periodDiff < 0 ? "var(--down)" : "var(--flat)";

    // Y축 눈금 (4개)
    const yTicks = [0, 0.33, 0.67, 1].map((t) => {
      const val = yMax - t * (yMax - yMin);
      const y = pad.top + t * plotH;
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="var(--chart-grid)" stroke-dasharray="4 4" stroke-width="1" />
        <text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--chart-axis)" font-size="11.5" font-weight="500">${formatNumber(val, decimals)}</text>
      `;
    }).join("");

    // X축 날짜 라벨 (최대 5개)
    const step = Math.max(1, Math.floor((history.length - 1) / 4));
    const xLabelIndices = new Set([0, history.length - 1]);
    for (let i = step; i < history.length - 1; i += step) {
      xLabelIndices.add(i);
    }
    const xLabels = Array.from(xLabelIndices)
      .sort((a, b) => a - b)
      .map((idx) => {
        const p = points[idx];
        return `<text x="${p.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--chart-axis)" font-size="11.5" font-weight="500">${escapeHtml(p.date)}</text>`;
      })
      .join("");

    const lastPt = points[points.length - 1];

    els.trendSvg.setAttribute(
      "aria-label",
      `${active.name} 최근 ${history.length}거래일 추세 차트, 최근값 ${formatNumber(lastVal, decimals)}${unit}`
    );

    els.trendSvg.innerHTML = `
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.22" />
          <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      ${yTicks}
      ${xLabels}
      <path d="${areaPath}" fill="url(#areaGrad)" />
      <path d="${linePath}" fill="none" stroke="${strokeColor}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
      <line id="hoverGuide" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="${strokeColor}" stroke-width="1.2" stroke-dasharray="3 3" opacity="0" />
      <circle id="hoverDot" cx="${lastPt.x.toFixed(2)}" cy="${lastPt.y.toFixed(2)}" r="5" fill="${strokeColor}" stroke="var(--bg-card)" stroke-width="2.5" />
    `;

    // 인터랙티브 호버/터치 툴팁
    const hoverGuide = els.trendSvg.querySelector("#hoverGuide");
    const hoverDot = els.trendSvg.querySelector("#hoverDot");

    const showPointAtClientX = (clientX) => {
      const rect = els.chartStage.getBoundingClientRect();
      const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const svgX = (relX / rect.width) * W;

      let closest = points[0];
      let minDist = Infinity;
      for (const p of points) {
        const d = Math.abs(p.x - svgX);
        if (d < minDist) {
          minDist = d;
          closest = p;
        }
      }

      hoverGuide.setAttribute("x1", closest.x.toFixed(2));
      hoverGuide.setAttribute("x2", closest.x.toFixed(2));
      hoverGuide.setAttribute("opacity", "0.85");
      hoverDot.setAttribute("cx", closest.x.toFixed(2));
      hoverDot.setAttribute("cy", closest.y.toFixed(2));

      const leftPct = (closest.x / W) * 100;
      const clampedPct = Math.max(14, Math.min(86, leftPct));
      els.chartTooltip.style.left = `${clampedPct}%`;
      els.chartTooltip.innerHTML = `${escapeHtml(closest.date)} · <strong>${formatNumber(closest.value, decimals)}${escapeHtml(unit)}</strong>`;
      els.chartTooltip.hidden = false;
    };

    const hideHover = () => {
      hoverGuide.setAttribute("opacity", "0");
      hoverDot.setAttribute("cx", lastPt.x.toFixed(2));
      hoverDot.setAttribute("cy", lastPt.y.toFixed(2));
      els.chartTooltip.hidden = true;
    };

    els.chartStage.onmousemove = (e) => showPointAtClientX(e.clientX);
    els.chartStage.onmouseleave = hideHover;
    els.chartStage.ontouchstart = (e) => {
      if (e.touches[0]) showPointAtClientX(e.touches[0].clientX);
    };
    els.chartStage.ontouchmove = (e) => {
      if (e.touches[0]) showPointAtClientX(e.touches[0].clientX);
    };
    els.chartStage.ontouchend = hideHover;
  }

  function selectIndicator(id) {
    state.activeId = id;
    renderKpis();
    renderChartTabs();
    renderChart();
  }

  /* -------------------- 핵심 뉴스 3줄 요약 -------------------- */
  function renderNews() {
    const items = (state.data?.news || []).slice(0, 3);
    els.newsList.innerHTML = "";

    if (!items.length) {
      els.newsList.innerHTML = `<li class="news-item"><div class="news-body"><p class="news-summary">표시할 뉴스가 없습니다.</p></div></li>`;
      return;
    }

    items.forEach((item, idx) => {
      const li = document.createElement("li");
      li.className = "news-item";
      const safeUrl = typeof item.url === "string" && /^https?:\/\//i.test(item.url) ? item.url : "";
      const titleHtml = safeUrl
        ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>`
        : escapeHtml(item.title);

      li.innerHTML = `
        <span class="news-num" aria-hidden="true">${idx + 1}</span>
        <div class="news-body">
          <div class="news-meta">
            <span class="news-cat">${escapeHtml(item.category || "주요뉴스")}</span>
            <span class="news-source">${escapeHtml(item.source || "")}</span>
          </div>
          <h3 class="news-title">${titleHtml}</h3>
          <p class="news-summary">${escapeHtml(item.summary || "")}</p>
        </div>
      `;
      els.newsList.appendChild(li);
    });
  }

  /* -------------------- 오늘의 주요 경제 일정 -------------------- */
  function renderSchedule() {
    const items = state.data?.schedule || [];
    els.scheduleCount.textContent = `${items.length}건`;
    els.scheduleList.innerHTML = "";

    if (!items.length) {
      els.scheduleList.innerHTML = `<li class="schedule-item"><span class="schedule-time">--:--</span><div><p class="schedule-title">예정된 주요 일정이 없습니다.</p></div></li>`;
      return;
    }

    items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "schedule-item";
      const flag = item.country === "US" ? "🇺🇸" : item.country === "KR" ? "🇰🇷" : "🌐";
      const impClass = item.importance === "중요" ? "imp-high" : "imp-mid";

      li.innerHTML = `
        <div class="schedule-time">${escapeHtml(item.time || "종일")}</div>
        <div>
          <div class="schedule-top">
            <span class="country-pill">${flag} ${escapeHtml(item.country_label || item.country || "글로벌")}</span>
            <span class="imp-pill ${impClass}">${escapeHtml(item.importance || "보통")}</span>
          </div>
          <p class="schedule-title">${escapeHtml(item.title)}</p>
          ${item.note ? `<p class="schedule-note">${escapeHtml(item.note)}</p>` : ""}
        </div>
      `;
      els.scheduleList.appendChild(li);
    });
  }

  /* -------------------- 전체 렌더링 & 데이터 로드 -------------------- */
  function renderAll() {
    const meta = state.data?.meta || {};
    els.reportTitle.textContent = meta.title || "일간 경제리포트";
    els.updatedAt.textContent = meta.updated_label || meta.updated_at || "업데이트 정보 없음";
    els.sampleBadge.hidden = !meta.is_sample;
    els.sourceInfo.textContent = `데이터 출처: ${meta.source || "공개 시장 데이터"}`;

    const indicators = state.data?.indicators || [];
    if (indicators.length && !indicators.some((i) => i.id === state.activeId)) {
      state.activeId = indicators[0].id;
    }

    renderKpis();
    renderGauges52w();
    renderChartTabs();
    renderChart();
    renderNews();
    renderSchedule();
  }

  async function loadData(isManual = false) {
    els.errorBanner.hidden = true;
    if (isManual) els.refreshBtn.classList.add("is-spinning");

    try {
      const res = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      state.data = json;
      renderAll();
    } catch (err) {
      els.errorBanner.textContent =
        "데이터(data/latest.json)를 불러오지 못했습니다. 파일을 직접 열지 말고 로컬 서버나 GitHub Pages 주소로 접속해 주세요.";
      els.errorBanner.hidden = false;
      console.error("Failed to load dashboard data:", err);
    } finally {
      if (isManual) {
        setTimeout(() => els.refreshBtn.classList.remove("is-spinning"), 400);
      }
    }
  }

  /* -------------------- 상단 메인 탭 & 심층 브리핑 뷰어 -------------------- */
  function encodeRelativePath(filePath) {
    return `./${String(filePath || "")
      .replace(/^\.?\//, "")
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/")}`;
  }

  function switchMainTab(tabName) {
    const next = tabName === "briefing" ? "briefing" : "live";
    state.activeTab = next;

    const isLive = next === "live";
    els.tabLive.classList.toggle("is-active", isLive);
    els.tabLive.setAttribute("aria-selected", String(isLive));
    els.tabBriefing.classList.toggle("is-active", !isLive);
    els.tabBriefing.setAttribute("aria-selected", String(!isLive));

    els.panelLive.hidden = !isLive;
    els.panelBriefing.hidden = isLive;

    if (!isLive && !state.reportsLoaded) {
      loadReportsIndex(false);
    }
  }

  function showBriefingError(message, href) {
    els.briefingErrorMsg.textContent = message;
    if (href) {
      els.briefingErrorLink.href = href;
      els.briefingErrorLink.hidden = false;
    } else {
      els.briefingErrorLink.hidden = true;
    }
    els.briefingError.hidden = false;
  }

  function hideBriefingError() {
    els.briefingError.hidden = true;
  }

  function resizeReportFrame() {
    try {
      const doc = els.reportFrame.contentDocument || els.reportFrame.contentWindow?.document;
      if (!doc || !doc.body) return;
      const bodyText = (doc.body.innerText || "").trim();
      if (!bodyText && !doc.body.children.length) {
        showBriefingError(
          "리포트 화면이 비어 있습니다. 아래 버튼으로 새 창에서 열어 확인해 주세요.",
          els.reportOpenNew.href
        );
        return;
      }
      hideBriefingError();
      const h = Math.max(
        doc.documentElement?.scrollHeight || 0,
        doc.body.scrollHeight || 0
      );
      const minPx = Math.round(window.innerHeight * 0.85);
      if (h > 300) {
        els.reportFrame.style.height = `${Math.max(h + 24, minPx)}px`;
      }
    } catch (_) {
      // 동일 출처 접근 불가 시 기본 min-height(85vh) 유지
    }
  }

  async function selectReport(file) {
    const report = state.reports.find((r) => r.file === file) || state.reports[0];
    if (!report) {
      hideBriefingError();
      els.briefingEmpty.hidden = false;
      els.briefingFrameWrap.hidden = true;
      els.reportOpenNew.hidden = true;
      els.briefingTitle.textContent = "심층 브리핑";
      els.briefingStatus.textContent = "등록된 리포트가 없습니다.";
      return;
    }

    state.selectedReportFile = report.file;
    els.reportSelect.value = report.file;

    const safeHref = encodeRelativePath(report.file);
    hideBriefingError();
    els.briefingEmpty.hidden = true;
    els.briefingFrameWrap.hidden = false;
    els.reportOpenNew.hidden = false;
    els.reportOpenNew.href = safeHref;
    els.briefingErrorLink.href = safeHref;

    els.briefingTitle.textContent = report.title || `${report.label || report.date} 심층 브리핑`;
    els.briefingStatus.textContent = `${report.label || report.date} 리포트를 불러오는 중...`;

    els.reportFrame.style.height = "";
    const bustUrl = `${safeHref}?t=${Date.now()}`;

    try {
      const check = await fetch(bustUrl, { cache: "no-store" });
      if (!check.ok) throw new Error(`HTTP ${check.status}`);
      els.reportFrame.src = bustUrl;
      els.briefingStatus.textContent = `${report.label || report.date} 리포트`;
    } catch (err) {
      els.briefingFrameWrap.hidden = true;
      els.briefingStatus.textContent = "리포트 로딩 실패";
      showBriefingError(
        `리포트 파일(${report.file})을 불러오지 못했습니다. 아래 버튼으로 새 창에서 열어 보거나 잠시 후 다시 시도해 주세요.`,
        safeHref
      );
      console.error("Failed to load report file:", err);
    }
  }

  async function loadReportsIndex(isManual = false) {
    try {
      const res = await fetch(`${REPORTS_INDEX_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const list = Array.isArray(json.reports) ? json.reports : [];
      state.reports = list;
      state.reportsLoaded = true;

      els.reportCountBadge.textContent = `총 ${list.length}건`;
      els.reportSelect.innerHTML = "";

      if (!list.length) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "등록된 리포트 없음";
        els.reportSelect.appendChild(opt);
        selectReport("");
        return;
      }

      list.forEach((item) => {
        const opt = document.createElement("option");
        opt.value = item.file;
        opt.textContent = item.label || item.date || item.file;
        els.reportSelect.appendChild(opt);
      });

      const targetFile =
        isManual && state.selectedReportFile && list.some((r) => r.file === state.selectedReportFile)
          ? state.selectedReportFile
          : list[0].file;
      selectReport(targetFile);
    } catch (err) {
      els.reportCountBadge.textContent = "0건";
      els.briefingEmpty.hidden = true;
      els.briefingFrameWrap.hidden = true;
      els.reportOpenNew.hidden = true;
      els.briefingStatus.textContent = "리포트 목록(reports/index.json)을 불러오지 못했습니다.";
      showBriefingError(
        "리포트 목록(reports/index.json)을 불러오지 못했습니다. 새로고침하거나 아래 버튼으로 첫 리포트를 직접 열어 보세요.",
        "./reports/2026-12-29.html"
      );
      console.error("Failed to load reports index:", err);
    }
  }

  function initMainTabs() {
    els.tabLive.addEventListener("click", () => {
      switchMainTab("live");
      history.replaceState(null, "", "#live");
    });
    els.tabBriefing.addEventListener("click", () => {
      switchMainTab("briefing");
      history.replaceState(null, "", "#briefing");
    });
    els.reportSelect.addEventListener("change", (e) => {
      selectReport(e.target.value);
    });
    els.reportFrame.addEventListener("load", resizeReportFrame);
    els.reportFrame.addEventListener("error", () => {
      showBriefingError(
        "리포트 화면을 표시하는 중 오류가 발생했습니다. 아래 버튼으로 새 창에서 바로 확인해 주세요.",
        els.reportOpenNew.href
      );
    });

    if (window.location.hash === "#briefing") {
      switchMainTab("briefing");
    }
  }

  /* -------------------- 초기화 -------------------- */
  function init() {
    initTheme();
    initTermPopover();
    initMainTabs();
    els.refreshBtn.addEventListener("click", () => {
      loadData(true);
      if (state.reportsLoaded || state.activeTab === "briefing") {
        loadReportsIndex(true);
      }
    });
    loadData(false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
