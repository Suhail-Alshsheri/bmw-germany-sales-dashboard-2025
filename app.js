(() => {
  const DATA = window.BMW_DASHBOARD_DATA;
  if (!DATA || !Array.isArray(DATA.records)) {
    console.error("Dashboard data not found.");
    return;
  }

  const monthOrder = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const monthIndexMap = Object.fromEntries(monthOrder.map((m, i) => [m, i + 1]));
  const regionNameMapToGerman = {
    "Bavaria": "Bayern",
    "Berlin": "Berlin",
    "North Rhine-Westphalia": "Nordrhein-Westfalen"
  };
  const regionNameMapFromGerman = Object.fromEntries(Object.entries(regionNameMapToGerman).map(([k,v]) => [v,k]));

  const records = DATA.records.map(r => ({
    ...r,
    month_num: r.month_num ?? monthIndexMap[r.month],
    achievement_pct: r.target_units ? (r.units_sold / r.target_units) * 100 : 0
  }));

  const state = {
    month: "All",
    region: "All",
    branch: "All",
    category: "All",
    salesperson: "All",
    model: "All",
    tableSearch: "",
    mapMetric: "revenue",
    tableSort: { key: "date", dir: "desc" },
    tablePage: 1,
    pageSize: 14,
  };

  const els = {
    monthFilter: document.getElementById("monthFilter"),
    regionFilter: document.getElementById("regionFilter"),
    branchFilter: document.getElementById("branchFilter"),
    categoryFilter: document.getElementById("categoryFilter"),
    salespersonFilter: document.getElementById("salespersonFilter"),
    tableSearchInput: document.getElementById("tableSearchInput"),
    activeFilters: document.getElementById("activeFilters"),
    filteredRowsCount: document.getElementById("filteredRowsCount"),
    filteredModelsCount: document.getElementById("filteredModelsCount"),
    filteredBranchesCount: document.getElementById("filteredBranchesCount"),
    modelGallery: document.getElementById("modelGallery"),
    kpiGrid: document.getElementById("kpiGrid"),
    heroHighlights: document.getElementById("heroHighlights"),
    featuredModelTitle: document.getElementById("featuredModelTitle"),
    featuredModelCategory: document.getElementById("featuredModelCategory"),
    featuredModelImage: document.getElementById("featuredModelImage"),
    featuredStats: document.getElementById("featuredStats"),
    regionLeaderboard: document.getElementById("regionLeaderboard"),
    branchLeaderboard: document.getElementById("branchLeaderboard"),
    insightsList: document.getElementById("insightsList"),
    mapMetricToggle: document.getElementById("mapMetricToggle"),
    germanyMapChart: document.getElementById("germanyMapChart"),
    mapFallbackNote: document.getElementById("mapFallbackNote"),
    tableHead: document.querySelector("#detailsTable thead"),
    tableBody: document.querySelector("#detailsTable tbody"),
    tableMetaText: document.getElementById("tableMetaText"),
    pageIndicator: document.getElementById("pageIndicator"),
    prevPageBtn: document.getElementById("prevPageBtn"),
    nextPageBtn: document.getElementById("nextPageBtn"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    resetAllBtn: document.getElementById("resetAllBtn"),
    resetAllBtnHero: document.getElementById("resetAllBtnHero"),
    clearRegionSelectionBtn: document.getElementById("clearRegionSelectionBtn"),
    scrollToModelsBtn: document.getElementById("scrollToModelsBtn"),
  };

  const charts = {};
  const tableColumns = [
    { key: "date", label: "Date" },
    { key: "month", label: "Month" },
    { key: "region", label: "Region" },
    { key: "branch", label: "Branch" },
    { key: "model", label: "Model" },
    { key: "category", label: "Category" },
    { key: "salesperson", label: "Salesperson" },
    { key: "units_sold", label: "Units Sold", numeric: true },
    { key: "target_units", label: "Target Units", numeric: true },
    { key: "achievement_pct", label: "Achievement %", numeric: true, percent: true },
    { key: "unit_price_eur", label: "Unit Price (EUR)", numeric: true, currency: true },
    { key: "total_revenue_eur", label: "Revenue (EUR)", numeric: true, currency: true }
  ];

  const fmt = {
    currency: (v) => new Intl.NumberFormat("en-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(Number(v || 0)),
    currencyCompact: (v) => new Intl.NumberFormat("en", { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 1 }).format(Number(v || 0)),
    number: (v) => new Intl.NumberFormat("en-US").format(Math.round(Number(v || 0))),
    decimal: (v) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(Number(v || 0)),
    percent: (v) => `${(Number(v || 0)).toFixed(1)}%`,
    compactNumber: (v) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(Number(v || 0))
  };

  function uniqueValues(key) {
    const arr = [...new Set(records.map(r => r[key]))];
    if (key === "month") return monthOrder.filter(m => arr.includes(m));
    return arr.sort((a,b) => String(a).localeCompare(String(b), "en"));
  }

  function populateSelect(selectEl, values, currentValue) {
    selectEl.innerHTML = "";
    const allOpt = document.createElement("option");
    allOpt.value = "All";
    allOpt.textContent = "All";
    selectEl.appendChild(allOpt);
    values.forEach(v => {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      selectEl.appendChild(opt);
    });
    if (values.includes(currentValue) || currentValue === "All") {
      selectEl.value = currentValue;
    } else {
      selectEl.value = "All";
    }
  }

  function getFilteredRows() {
    return records.filter(r => {
      if (state.month !== "All" && r.month !== state.month) return false;
      if (state.region !== "All" && r.region !== state.region) return false;
      if (state.branch !== "All" && r.branch !== state.branch) return false;
      if (state.category !== "All" && r.category !== state.category) return false;
      if (state.salesperson !== "All" && r.salesperson !== state.salesperson) return false;
      if (state.model !== "All" && r.model !== state.model) return false;
      return true;
    });
  }

  function getTableRows(filteredRows) {
    const q = state.tableSearch.trim().toLowerCase();
    if (!q) return filteredRows;
    return filteredRows.filter(r =>
      [r.model, r.category, r.region, r.branch, r.salesperson, r.month, r.date]
        .join(" | ")
        .toLowerCase()
        .includes(q)
    );
  }

  function aggregate(rows, key) {
    const map = new Map();
    rows.forEach(r => {
      const k = r[key];
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          units: 0,
          target: 0,
          revenue: 0,
          priceWeighted: 0,
          count: 0
        });
      }
      const cur = map.get(k);
      cur.units += r.units_sold;
      cur.target += r.target_units;
      cur.revenue += r.total_revenue_eur;
      cur.priceWeighted += r.unit_price_eur * r.units_sold;
      cur.count += 1;
    });
    const arr = [...map.values()].map(d => ({
      name: d.key,
      units: d.units,
      target: d.target,
      revenue: d.revenue,
      avgPrice: d.units ? d.priceWeighted / d.units : 0,
      achievement: d.target ? (d.units / d.target) * 100 : 0,
      gap: d.units - d.target
    }));
    return arr;
  }

  function sumRows(rows) {
    const totalUnits = rows.reduce((a,b) => a + b.units_sold, 0);
    const totalTarget = rows.reduce((a,b) => a + b.target_units, 0);
    const totalRevenue = rows.reduce((a,b) => a + b.total_revenue_eur, 0);
    const avgPrice = totalUnits ? totalRevenue / totalUnits : 0;
    return {
      totalUnits, totalTarget, totalRevenue, avgPrice,
      achievement: totalTarget ? (totalUnits / totalTarget) * 100 : 0,
      gap: totalUnits - totalTarget
    };
  }

  function pickFeaturedModel(rows) {
    if (!rows.length) return null;
    if (state.model !== "All") {
      const modelRows = rows.filter(r => r.model === state.model);
      if (modelRows.length) return modelRows[0].model;
    }
    const ranked = aggregate(rows, "model").sort((a,b) => b.revenue - a.revenue);
    return ranked[0]?.name ?? "iX";
  }

  function getFeaturedModelStats(rows, modelName) {
    const modelRows = rows.filter(r => r.model === modelName);
    if (!modelRows.length) return null;
    const totals = sumRows(modelRows);
    const monthly = aggregate(modelRows, "month")
      .map(d => ({ ...d, monthNum: monthIndexMap[d.name] || 99 }))
      .sort((a,b) => a.monthNum - b.monthNum);
    const bestMonth = [...monthly].sort((a,b) => b.revenue - a.revenue)[0];
    const topRegion = aggregate(modelRows, "region").sort((a,b) => b.revenue - a.revenue)[0];
    return {
      category: modelRows[0].category,
      units: totals.totalUnits,
      revenue: totals.totalRevenue,
      avgPrice: totals.avgPrice,
      achievement: totals.achievement,
      bestMonth: bestMonth?.name ?? "—",
      topRegion: topRegion?.name ?? "—"
    };
  }

  function buildSelects() {
    populateSelect(els.monthFilter, uniqueValues("month"), state.month);
    populateSelect(els.regionFilter, uniqueValues("region"), state.region);
    populateSelect(els.branchFilter, uniqueValues("branch"), state.branch);
    populateSelect(els.categoryFilter, uniqueValues("category"), state.category);
    populateSelect(els.salespersonFilter, uniqueValues("salesperson"), state.salesperson);
  }

  function attachEvents() {
    els.monthFilter.addEventListener("change", () => { state.month = els.monthFilter.value; state.tablePage = 1; renderAll(); });
    els.regionFilter.addEventListener("change", () => {
      state.region = els.regionFilter.value;
      // keep branch if still valid, else clear
      if (state.region !== "All") {
        const validBranches = new Set(records.filter(r => r.region === state.region).map(r => r.branch));
        if (state.branch !== "All" && !validBranches.has(state.branch)) state.branch = "All";
      }
      els.branchFilter.value = state.branch;
      state.tablePage = 1;
      renderAll();
    });
    els.branchFilter.addEventListener("change", () => { state.branch = els.branchFilter.value; state.tablePage = 1; renderAll(); });
    els.categoryFilter.addEventListener("change", () => { state.category = els.categoryFilter.value; state.tablePage = 1; renderAll(); });
    els.salespersonFilter.addEventListener("change", () => { state.salesperson = els.salespersonFilter.value; state.tablePage = 1; renderAll(); });
    els.tableSearchInput.addEventListener("input", () => { state.tableSearch = els.tableSearchInput.value; state.tablePage = 1; renderTable(); });

    const resetHandler = () => resetAll();
    els.resetAllBtn.addEventListener("click", resetHandler);
    els.resetAllBtnHero.addEventListener("click", resetHandler);

    els.scrollToModelsBtn.addEventListener("click", () => {
      document.getElementById("models").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    els.mapMetricToggle.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-metric]");
      if (!btn) return;
      state.mapMetric = btn.dataset.metric;
      [...els.mapMetricToggle.querySelectorAll("button")].forEach(b => b.classList.toggle("active", b === btn));
      renderMapAndGeoPanels();
    });

    els.clearRegionSelectionBtn.addEventListener("click", () => {
      state.region = "All";
      els.regionFilter.value = "All";
      renderAll();
    });

    els.prevPageBtn.addEventListener("click", () => {
      if (state.tablePage > 1) {
        state.tablePage -= 1;
        renderTable();
      }
    });
    els.nextPageBtn.addEventListener("click", () => {
      const total = getTableRows(getFilteredRows()).length;
      const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
      if (state.tablePage < totalPages) {
        state.tablePage += 1;
        renderTable();
      }
    });

    els.exportCsvBtn.addEventListener("click", exportCsv);

    window.addEventListener("resize", debounce(() => Object.values(charts).forEach(ch => ch?.resize?.()), 120));
  }

  function resetAll() {
    state.month = "All";
    state.region = "All";
    state.branch = "All";
    state.category = "All";
    state.salesperson = "All";
    state.model = "All";
    state.tableSearch = "";
    state.mapMetric = "revenue";
    state.tableSort = { key: "date", dir: "desc" };
    state.tablePage = 1;

    els.tableSearchInput.value = "";
    [...els.mapMetricToggle.querySelectorAll("button")].forEach(btn => btn.classList.toggle("active", btn.dataset.metric === "revenue"));

    buildSelects();
    renderAll();
  }

  function renderActiveFilters(filteredRows) {
    const chips = [];
    [["Month", state.month], ["Region", state.region], ["Branch", state.branch], ["Category", state.category], ["Salesperson", state.salesperson], ["Model", state.model]].forEach(([k,v]) => {
      if (v !== "All") chips.push(`${k}: ${v}`);
    });
    if (!chips.length) chips.push("All data • No active filters");
    els.activeFilters.innerHTML = chips.map(c => `<span class="filter-chip">${escapeHtml(c)}</span>`).join("");

    els.filteredRowsCount.textContent = fmt.number(filteredRows.length);
    els.filteredModelsCount.textContent = fmt.number(new Set(filteredRows.map(r => r.model)).size);
    els.filteredBranchesCount.textContent = fmt.number(new Set(filteredRows.map(r => r.branch)).size);
  }

  function renderHero(rows) {
    const featuredModel = pickFeaturedModel(rows) || "iX";
    const stats = getFeaturedModelStats(rows, featuredModel);
    const overall = sumRows(rows);

    els.featuredModelTitle.textContent = `BMW ${featuredModel}`;
    els.featuredModelImage.src = DATA.model_images?.[featuredModel] || "";
    els.featuredModelImage.alt = `BMW ${featuredModel}`;
    els.featuredModelCategory.textContent = stats?.category || "Model";

    els.heroHighlights.innerHTML = [
      ["Filtered Revenue", fmt.currencyCompact(overall.totalRevenue)],
      ["Units Sold", fmt.number(overall.totalUnits)],
      ["Target Achievement", fmt.percent(overall.achievement)],
      ["Average Deal Value", fmt.currencyCompact(overall.avgPrice)]
    ].map(([label, value]) => `
      <div class="highlight">
        <div class="label">${label}</div>
        <div class="value">${value}</div>
      </div>
    `).join("");

    if (!stats) {
      els.featuredStats.innerHTML = "";
      return;
    }

    els.featuredStats.innerHTML = [
      ["Revenue", fmt.currencyCompact(stats.revenue)],
      ["Units", fmt.number(stats.units)],
      ["Avg Price", fmt.currencyCompact(stats.avgPrice)],
      ["Achievement", fmt.percent(stats.achievement)],
      ["Best Month", stats.bestMonth],
      ["Top Region", stats.topRegion],
      ["Category", stats.category],
      ["Mode", state.model !== "All" ? "Model Filtered" : "Auto Featured"]
    ].map(([k,v]) => `
      <div class="featured-stat">
        <div class="k">${escapeHtml(k)}</div>
        <div class="v">${escapeHtml(String(v))}</div>
      </div>
    `).join("");
  }

  function renderModelGallery(rows) {
    const modelAgg = aggregate(rows, "model").sort((a,b) => b.revenue - a.revenue);
    const modelCategory = {};
    rows.forEach(r => { if (!modelCategory[r.model]) modelCategory[r.model] = r.category; });

    // Ensure all 9 models appear even under restrictive filters (show zeros if excluded by row filters other than model)
    const allModels = ["3 Series","5 Series","7 Series","X3","X5","X7","i4","iX","M3"];
    const aggMap = new Map(modelAgg.map(m => [m.name, m]));
    els.modelGallery.innerHTML = allModels.map(model => {
      const d = aggMap.get(model) || { name:model, revenue:0, units:0, achievement:0, target:0 };
      const cat = modelCategory[model] || (records.find(r => r.model === model)?.category ?? "Model");
      const active = state.model === model;
      return `
        <article class="model-card ${active ? "active" : ""}" data-model="${escapeHtml(model)}" title="Filter dashboard by ${escapeHtml(model)}">
          <div class="model-top">
            <div>
              <div class="eyebrow">${escapeHtml(cat)}</div>
              <div class="model-name">BMW ${escapeHtml(model)}</div>
            </div>
            <div class="model-category">${escapeHtml(cat)}</div>
          </div>
          <div class="model-image-wrap">
            <img class="model-image" src="${escapeHtml(DATA.model_images?.[model] || "")}" alt="BMW ${escapeHtml(model)}" loading="lazy"/>
          </div>
          <div class="model-metrics">
            <div class="model-metric"><div class="k">Revenue</div><div class="v">${fmt.currencyCompact(d.revenue)}</div></div>
            <div class="model-metric"><div class="k">Units</div><div class="v">${fmt.number(d.units)}</div></div>
            <div class="model-metric"><div class="k">Achv%</div><div class="v">${fmt.percent(d.achievement || 0)}</div></div>
          </div>
          <div class="click-hint">${active ? "Click to clear" : "Click to filter"}</div>
        </article>
      `;
    }).join("");

    els.modelGallery.querySelectorAll(".model-card").forEach(card => {
      card.addEventListener("click", () => {
        const model = card.dataset.model;
        state.model = state.model === model ? "All" : model;
        state.tablePage = 1;
        renderAll();
      });
    });
  }

  function renderKpis(rows) {
    const totals = sumRows(rows);
    const modelTop = aggregate(rows, "model").sort((a,b)=>b.revenue-a.revenue)[0];
    const regionTop = aggregate(rows, "region").sort((a,b)=>b.revenue-a.revenue)[0];
    const branchTop = aggregate(rows, "branch").sort((a,b)=>b.revenue-a.revenue)[0];
    const salesTop = aggregate(rows, "salesperson").sort((a,b)=>b.revenue-a.revenue)[0];

    const kpis = [
      { label: "Total Revenue", value: fmt.currencyCompact(totals.totalRevenue), sub: fmt.currency(totals.totalRevenue) },
      { label: "Units Sold", value: fmt.number(totals.totalUnits), sub: `Target ${fmt.number(totals.totalTarget)}` },
      { label: "Average Deal Value", value: fmt.currencyCompact(totals.avgPrice), sub: "Revenue ÷ Units" },
      { label: "Target Achievement", value: fmt.percent(totals.achievement), sub: `${totals.gap >= 0 ? "+" : ""}${fmt.number(totals.gap)} units vs target`, progress: Math.max(0, Math.min(100, totals.achievement)) },
      { label: "Top Model", value: modelTop ? `BMW ${modelTop.name}` : "—", sub: modelTop ? fmt.currencyCompact(modelTop.revenue) : "No data" },
      { label: "Top Region", value: regionTop?.name ?? "—", sub: regionTop ? `${fmt.currencyCompact(regionTop.revenue)} • ${fmt.number(regionTop.units)} units` : "No data" },
      { label: "Best Branch", value: branchTop?.name ?? "—", sub: branchTop ? fmt.currencyCompact(branchTop.revenue) : "No data" },
      { label: "Top Salesperson", value: salesTop?.name ?? "—", sub: salesTop ? `${fmt.currencyCompact(salesTop.revenue)} • ${fmt.percent(salesTop.achievement)}` : "No data" }
    ];

    // keep 6 visible on larger screens by selecting most important six if space is tight? We render all 8, CSS wraps.
    els.kpiGrid.innerHTML = kpis.map(k => `
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(k.label)}</div>
        <div class="kpi-value">${escapeHtml(String(k.value))}</div>
        <div class="kpi-sub">${escapeHtml(String(k.sub))}</div>
        ${typeof k.progress === "number" ? `<div class="kpi-bar"><span style="width:${k.progress.toFixed(1)}%"></span></div>` : ""}
      </div>
    `).join("");
  }

  function renderGeoPanels(rows) {
    const regionAgg = aggregate(rows, "region").sort((a,b)=>b.revenue-a.revenue);
    const branchAgg = aggregate(rows, "branch").sort((a,b)=>b.revenue-a.revenue);

    els.regionLeaderboard.innerHTML = regionAgg.map((d, i) => `
      <div class="leader-item">
        <div class="rank-badge">${i+1}</div>
        <div class="item-main">
          <div class="name">${escapeHtml(d.name)}</div>
          <div class="meta">${fmt.number(d.units)} units • ${fmt.percent(d.achievement)} achievement</div>
        </div>
        <div class="item-value">${fmt.currencyCompact(d.revenue)}</div>
      </div>
    `).join("") || `<div class="card-subtitle">No data for current filters.</div>`;

    els.branchLeaderboard.innerHTML = branchAgg.slice(0, 6).map((d, i) => `
      <div class="leader-item">
        <div class="rank-badge">${i+1}</div>
        <div class="item-main">
          <div class="name">${escapeHtml(d.name)}</div>
          <div class="meta">${fmt.number(d.units)} units • Target gap ${d.gap >= 0 ? "+" : ""}${fmt.number(d.gap)}</div>
        </div>
        <div class="item-value">${fmt.currencyCompact(d.revenue)}</div>
      </div>
    `).join("") || `<div class="card-subtitle">No data for current filters.</div>`;

    const monthlyAgg = aggregate(rows, "month")
      .map(d => ({ ...d, monthNum: monthIndexMap[d.name] || 99 }))
      .sort((a,b) => a.monthNum - b.monthNum);
    const weakestMonth = monthlyAgg.length ? [...monthlyAgg].sort((a,b)=>a.revenue-b.revenue)[0] : null;
    const bestMonth = monthlyAgg.length ? [...monthlyAgg].sort((a,b)=>b.revenue-a.revenue)[0] : null;
    const bestModel = aggregate(rows, "model").sort((a,b)=>b.revenue-a.revenue)[0];
    const bestSales = aggregate(rows, "salesperson").sort((a,b)=>b.achievement-a.achievement)[0];

    const insightLines = [];
    if (bestModel) insightLines.push(`<strong>Top model by revenue:</strong> BMW ${escapeHtml(bestModel.name)} at ${fmt.currencyCompact(bestModel.revenue)} with ${fmt.number(bestModel.units)} units.`);
    if (bestMonth && weakestMonth) insightLines.push(`<strong>Revenue swing:</strong> ${escapeHtml(bestMonth.name)} leads while ${escapeHtml(weakestMonth.name)} is the softest month in the current filtered view.`);
    if (regionAgg[0]) insightLines.push(`<strong>Leading geography:</strong> ${escapeHtml(regionAgg[0].name)} contributes ${fmt.percent((regionAgg[0].revenue / Math.max(1, sumRows(rows).totalRevenue)) * 100)} of filtered revenue.`);
    if (bestSales) insightLines.push(`<strong>Salesperson highlight:</strong> ${escapeHtml(bestSales.name)} shows the strongest target achievement at ${fmt.percent(bestSales.achievement)}.`);
    if (state.model !== "All") insightLines.push(`<strong>Model focus mode:</strong> The entire dashboard is currently filtered to BMW ${escapeHtml(state.model)} for a clean drill-down view.`);
    if (!rows.length) insightLines.push(`No matching rows. Try clearing one or more filters.`);
    els.insightsList.innerHTML = insightLines.map(l => `<li>${l}</li>`).join("");
  }

  function ensureCharts() {
    if (!window.echarts) return;
    const ids = [
      ["germanyMap", "germanyMapChart"],
      ["monthlyRevenue", "monthlyRevenueChart"],
      ["monthlyTarget", "monthlyTargetChart"],
      ["modelRevenue", "modelRevenueChart"],
      ["categoryMix", "categoryMixChart"],
      ["salesperson", "salespersonChart"],
      ["priceVolume", "priceVolumeChart"],
    ];
    ids.forEach(([key, elId]) => {
      if (!charts[key]) charts[key] = echarts.init(document.getElementById(elId), null, { renderer: "canvas" });
    });
  }

  function chartThemeText() {
    return {
      textStyle: { color: "#dce8fa", fontFamily: "Manrope, sans-serif" },
      grid: { left: 50, right: 20, top: 30, bottom: 45, containLabel: false },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(10,14,22,.95)",
        borderColor: "rgba(255,255,255,.12)",
        textStyle: { color: "#eff5ff" },
        extraCssText: "box-shadow:0 12px 36px rgba(0,0,0,.35); border-radius:12px; backdrop-filter: blur(6px);",
      }
    };
  }

  function renderMap(rows) {
    if (!window.echarts) return;
    ensureCharts();
    if (!charts.germanyMap) return;

    const regionAgg = aggregate(rows, "region");
    const branchAgg = aggregate(rows, "branch");

    const valueKey = state.mapMetric === "revenue" ? "revenue" : state.mapMetric === "units" ? "units" : "achievement";
    const mapSeriesData = regionAgg.map(r => ({
      name: regionNameMapToGerman[r.name] || r.name,
      value: r[valueKey]
    }));

    const scatterData = branchAgg.map(b => {
      const coord = DATA.branch_coords[b.name];
      if (!coord) return null;
      const v = state.mapMetric === "revenue" ? b.revenue : state.mapMetric === "units" ? b.units : b.achievement;
      return {
        name: b.name,
        value: [coord.lng, coord.lat, v],
        raw: b
      };
    }).filter(Boolean);

    const mapName = ["Germany", "germany", "DEU", "deu", "DE", "de"].find(name => !!echarts.getMap(name)) || null;
    const mapLoaded = !!mapName;
    els.mapFallbackNote.classList.toggle("hidden", mapLoaded);

    if (!mapLoaded) {
      els.mapFallbackNote.classList.remove("hidden");
      els.mapFallbackNote.textContent = "Germany map layer did not load in this browser session. This usually happens when CDN scripts are blocked (Brave Shields/ad blocker) or when opening the file locally. The dashboard still works; run it via a local server and allow jsDelivr to render the choropleth map.";
      // fallback chart
      const fallback = branchAgg.slice(0, 8).reverse();
      charts.germanyMap.setOption({
        animationDuration: 500,
        ...chartThemeText(),
        tooltip: { ...chartThemeText().tooltip, trigger: "axis", axisPointer: { type: "shadow" } },
        xAxis: { type: "value", axisLabel: { color: "#98a4b8", formatter: v => state.mapMetric === "revenue" ? fmt.compactNumber(v) : (state.mapMetric === "achievement" ? `${v.toFixed(0)}%` : fmt.number(v)) }, splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } } },
        yAxis: { type: "category", data: fallback.map(d => d.name), axisLabel: { color: "#dce8fa" }, axisLine: { show: false }, axisTick: { show: false } },
        series: [{ type: "bar", data: fallback.map(d => d[valueKey]), barWidth: 16, itemStyle: { borderRadius: [6,6,6,6], color: "#0c7ef2" } }]
      }, true);
      return;
    }

    charts.germanyMap.off("click");
    charts.germanyMap.setOption({
      backgroundColor: "transparent",
      animationDuration: 700,
      tooltip: {
        trigger: "item",
        backgroundColor: "rgba(10,14,22,.95)",
        borderColor: "rgba(255,255,255,.12)",
        textStyle: { color: "#eff5ff" },
        formatter: (params) => {
          if (params.seriesType === "scatter") {
            const d = params.data?.raw;
            if (!d) return params.name;
            return `
              <div style="font-weight:800;margin-bottom:4px">${escapeHtml(d.name)}</div>
              <div>Revenue: ${fmt.currency(d.revenue)}</div>
              <div>Units: ${fmt.number(d.units)}</div>
              <div>Achievement: ${fmt.percent(d.achievement)}</div>
            `;
          }
          const name = regionNameMapFromGerman[params.name] || params.name;
          const r = regionAgg.find(x => x.name === name);
          if (!r) return `${escapeHtml(name)}<br/>No data in current selection`;
          return `
            <div style="font-weight:800;margin-bottom:4px">${escapeHtml(name)}</div>
            <div>Revenue: ${fmt.currency(r.revenue)}</div>
            <div>Units: ${fmt.number(r.units)}</div>
            <div>Achievement: ${fmt.percent(r.achievement)}</div>
          `;
        }
      },
      geo: {
        map: mapName,
        roam: false,
        zoom: 1.03,
        itemStyle: {
          areaColor: "#101826",
          borderColor: "rgba(255,255,255,.15)",
          borderWidth: 1.1
        },
        emphasis: {
          itemStyle: { areaColor: "rgba(12,126,242,.35)", borderColor: "rgba(167,217,255,.9)" },
          label: { show: false }
        },
        select: {
          itemStyle: { areaColor: "rgba(12,126,242,.5)" }
        }
      },
      visualMap: {
        min: 0,
        max: Math.max(1, ...mapSeriesData.map(d => Number(d.value || 0))),
        calculable: false,
        orient: "horizontal",
        left: 18,
        bottom: 18,
        text: state.mapMetric === "revenue" ? ["High Revenue","Low"] : state.mapMetric === "units" ? ["High Units","Low"] : ["High Achv","Low"],
        textStyle: { color: "#b8c4d8", fontSize: 11 },
        inRange: { color: ["#0f1622", "#163d68", "#0c7ef2", "#5bbcff"] },
        itemWidth: 110,
        itemHeight: 9,
        borderColor: "rgba(255,255,255,.08)",
        backgroundColor: "rgba(7,11,18,.55)"
      },
      series: [
        {
          type: "map",
          map: mapName,
          geoIndex: 0,
          data: mapSeriesData,
          selectedMode: "single",
          label: { show: false },
          emphasis: { label: { show: false } }
        },
        {
          type: "scatter",
          coordinateSystem: "geo",
          data: scatterData,
          symbolSize: (val) => {
            const rawVal = Number(val[2] || 0);
            if (state.mapMetric === "achievement") return Math.max(10, Math.min(28, rawVal / 4));
            if (state.mapMetric === "units") return Math.max(10, Math.min(30, rawVal / 20));
            return Math.max(10, Math.min(32, rawVal / 1500000));
          },
          itemStyle: {
            color: "rgba(91,188,255,.95)",
            borderColor: "rgba(255,255,255,.8)",
            borderWidth: 1
          },
          emphasis: { scale: 1.15 }
        }
      ]
    }, true);

    charts.germanyMap.on("click", (params) => {
      if (params.seriesType !== "map") return;
      const clickedRegion = regionNameMapFromGerman[params.name] || params.name;
      const exists = records.some(r => r.region === clickedRegion);
      if (!exists) return;
      state.region = state.region === clickedRegion ? "All" : clickedRegion;
      els.regionFilter.value = state.region;
      if (state.region !== "All") {
        const validBranches = new Set(records.filter(r => r.region === state.region).map(r => r.branch));
        if (state.branch !== "All" && !validBranches.has(state.branch)) {
          state.branch = "All";
          els.branchFilter.value = "All";
        }
      }
      state.tablePage = 1;
      renderAll();
    });
  }

  function renderAnalyticsCharts(rows) {
    if (!window.echarts) return;
    ensureCharts();

    const base = chartThemeText();
    const monthAgg = aggregate(rows, "month")
      .map(d => ({ ...d, monthNum: monthIndexMap[d.name] || 99 }))
      .sort((a,b) => a.monthNum - b.monthNum);

    const monthLabels = monthOrder;
    const monthMap = Object.fromEntries(monthAgg.map(m => [m.name, m]));
    const revenueSeries = monthLabels.map(m => monthMap[m]?.revenue || 0);
    const unitsSeries = monthLabels.map(m => monthMap[m]?.units || 0);
    const targetSeries = monthLabels.map(m => monthMap[m]?.target || 0);

    charts.monthlyRevenue.setOption({
      ...base,
      xAxis: {
        type: "category",
        data: monthLabels,
        axisLabel: { color: "#9fb0c6", interval: 0, rotate: 35 },
        axisLine: { lineStyle: { color: "rgba(255,255,255,.08)" } }
      },
      yAxis: {
        type: "value",
        axisLabel: { color: "#9fb0c6", formatter: v => fmt.compactNumber(v) },
        splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } },
      },
      series: [{
        name: "Revenue",
        type: "line",
        data: revenueSeries,
        smooth: 0.28,
        symbol: "circle",
        symbolSize: 7,
        lineStyle: { width: 3, color: "#2fa0ff" },
        itemStyle: { color: "#5bbcff", borderColor: "#cfeaff", borderWidth: 1 },
        areaStyle: { color: "rgba(12,126,242,.18)" }
      }],
      tooltip: {
        ...base.tooltip,
        formatter: (params) => {
          const p = params[0];
          return `<strong>${escapeHtml(p.axisValue)}</strong><br/>Revenue: ${fmt.currency(p.data)}`;
        }
      }
    }, true);

    charts.monthlyTarget.setOption({
      ...base,
      legend: {
        top: 0, right: 10,
        textStyle: { color: "#dce8fa" },
        itemWidth: 12, itemHeight: 8
      },
      grid: { left: 50, right: 20, top: 42, bottom: 45 },
      xAxis: {
        type: "category",
        data: monthLabels,
        axisLabel: { color: "#9fb0c6", interval: 0, rotate: 35 },
        axisLine: { lineStyle: { color: "rgba(255,255,255,.08)" } }
      },
      yAxis: {
        type: "value",
        axisLabel: { color: "#9fb0c6", formatter: v => fmt.compactNumber(v) },
        splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } },
      },
      series: [
        {
          name: "Target Units",
          type: "line",
          data: targetSeries,
          smooth: true,
          lineStyle: { width: 2, type: "dashed", color: "#f7b955" },
          symbolSize: 5,
          itemStyle: { color: "#f7b955" }
        },
        {
          name: "Actual Units",
          type: "bar",
          data: unitsSeries,
          barWidth: 16,
          itemStyle: { color: "#0c7ef2", borderRadius: [6,6,0,0] }
        }
      ],
      tooltip: {
        ...base.tooltip,
        trigger: "axis",
        axisPointer: { type: "shadow" }
      }
    }, true);

    const modelAgg = aggregate(rows, "model").sort((a,b) => b.revenue - a.revenue);
    charts.modelRevenue.setOption({
      ...base,
      grid: { left: 110, right: 20, top: 25, bottom: 25 },
      tooltip: {
        ...base.tooltip,
        trigger: "axis",
        axisPointer: { type: "shadow" }
      },
      xAxis: {
        type: "value",
        axisLabel: { color: "#9fb0c6", formatter: v => fmt.compactNumber(v) },
        splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } },
      },
      yAxis: {
        type: "category",
        data: modelAgg.map(d => `BMW ${d.name}`).reverse(),
        axisLabel: { color: "#dce8fa" },
        axisLine: { show: false }, axisTick: { show: false }
      },
      series: [{
        type: "bar",
        data: modelAgg.map(d => d.revenue).reverse(),
        barWidth: 16,
        itemStyle: { color: "#2fa0ff", borderRadius: [0,8,8,0] }
      }]
    }, true);

    const categoryAgg = aggregate(rows, "category").sort((a,b) => b.revenue - a.revenue);
    charts.categoryMix.setOption({
      backgroundColor: "transparent",
      tooltip: {
        trigger: "item",
        backgroundColor: "rgba(10,14,22,.95)",
        borderColor: "rgba(255,255,255,.12)",
        textStyle: { color: "#eff5ff" },
        formatter: (p) => `${escapeHtml(String(p.name))}<br/>Revenue: ${fmt.currency(p.value)}<br/>Share: ${p.percent}%`
      },
      legend: {
        orient: "vertical", right: 5, top: "middle",
        textStyle: { color: "#dce8fa" }
      },
      series: [{
        type: "pie",
        radius: ["48%", "72%"],
        center: ["38%", "50%"],
        padAngle: 2,
        avoidLabelOverlap: true,
        itemStyle: { borderColor: "#0a1018", borderWidth: 3 },
        label: { show: false },
        emphasis: { scale: true, scaleSize: 6 },
        data: categoryAgg.map(d => ({
          name: d.name,
          value: d.revenue,
          itemStyle: { color: categoryColor(d.name) }
        }))
      }],
      graphic: [
        { type: "text", left: "31%", top: "43%", style: { text: "Revenue", fill: "#9fb0c6", font: "600 12px Manrope" } },
        { type: "text", left: "24%", top: "49%", style: { text: fmt.currencyCompact(sumRows(rows).totalRevenue), fill: "#eef3fb", font: "800 20px Manrope" } }
      ]
    }, true);

    const salesAgg = aggregate(rows, "salesperson").sort((a,b) => b.revenue - a.revenue);
    charts.salesperson.setOption({
      ...base,
      legend: { top: 0, right: 10, textStyle: { color: "#dce8fa" } },
      grid: { left: 55, right: 52, top: 40, bottom: 42 },
      xAxis: {
        type: "category",
        data: salesAgg.map(d => d.name),
        axisLabel: { color: "#dce8fa" },
        axisLine: { lineStyle: { color: "rgba(255,255,255,.08)" } }
      },
      yAxis: [
        {
          type: "value",
          name: "Revenue",
          nameTextStyle: { color: "#9fb0c6" },
          axisLabel: { color: "#9fb0c6", formatter: v => fmt.compactNumber(v) },
          splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } },
        },
        {
          type: "value",
          name: "Achv %",
          nameTextStyle: { color: "#9fb0c6" },
          min: 0, max: Math.max(120, ...salesAgg.map(d => Math.ceil(d.achievement / 10) * 10 + 10)),
          axisLabel: { color: "#9fb0c6", formatter: v => `${v}%` },
          splitLine: { show: false }
        }
      ],
      series: [
        {
          name: "Revenue",
          type: "bar",
          data: salesAgg.map(d => d.revenue),
          barWidth: 18,
          itemStyle: { color: "#0c7ef2", borderRadius: [6,6,0,0] }
        },
        {
          name: "Achievement %",
          type: "line",
          yAxisIndex: 1,
          data: salesAgg.map(d => Number(d.achievement.toFixed(1))),
          smooth: 0.3,
          symbolSize: 8,
          lineStyle: { color: "#38d39f", width: 2.6 },
          itemStyle: { color: "#38d39f" }
        }
      ]
    }, true);

    const modelScatter = aggregate(rows, "model").sort((a,b) => b.revenue - a.revenue);
    charts.priceVolume.setOption({
      ...base,
      tooltip: {
        trigger: "item",
        backgroundColor: "rgba(10,14,22,.95)",
        borderColor: "rgba(255,255,255,.12)",
        textStyle: { color: "#eff5ff" },
        formatter: (p) => {
          const d = p.data.raw;
          return `
            <strong>BMW ${escapeHtml(d.name)}</strong><br/>
            Avg Price: ${fmt.currency(d.avgPrice)}<br/>
            Units: ${fmt.number(d.units)}<br/>
            Revenue: ${fmt.currency(d.revenue)}<br/>
            Achievement: ${fmt.percent(d.achievement)}
          `;
        }
      },
      xAxis: {
        type: "value",
        name: "Avg Unit Price (EUR)",
        nameTextStyle: { color: "#9fb0c6" },
        axisLabel: { color: "#9fb0c6", formatter: v => fmt.compactNumber(v) },
        splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } }
      },
      yAxis: {
        type: "value",
        name: "Units Sold",
        nameTextStyle: { color: "#9fb0c6" },
        axisLabel: { color: "#9fb0c6" },
        splitLine: { lineStyle: { color: "rgba(255,255,255,.06)" } }
      },
      series: [{
        type: "scatter",
        data: modelScatter.map(d => ({
          value: [Number(d.avgPrice.toFixed(2)), d.units, d.revenue],
          name: d.name,
          raw: d,
          itemStyle: { color: categoryColor(records.find(r => r.model === d.name)?.category) }
        })),
        symbolSize: (val) => Math.max(14, Math.min(42, Number(val[2]) / 3500000)),
        emphasis: { scale: 1.15, focus: "series" },
        label: {
          show: true,
          formatter: p => p.data?.name || "",
          color: "#dce8fa",
          fontWeight: 700,
          position: "top",
          fontSize: 11
        }
      }]
    }, true);
  }

  function renderTable() {
    const filtered = getFilteredRows();
    const tableRows = getTableRows(filtered);

    const sortedRows = [...tableRows].sort((a,b) => compareValues(a, b, state.tableSort.key, state.tableSort.dir));
    const totalPages = Math.max(1, Math.ceil(sortedRows.length / state.pageSize));
    if (state.tablePage > totalPages) state.tablePage = totalPages;
    const startIdx = (state.tablePage - 1) * state.pageSize;
    const pageRows = sortedRows.slice(startIdx, startIdx + state.pageSize);

    els.tableHead.innerHTML = `<tr>${
      tableColumns.map(col => {
        const active = state.tableSort.key === col.key;
        const dirIcon = active ? (state.tableSort.dir === "asc" ? " ▲" : " ▼") : "";
        return `<th data-key="${col.key}">${escapeHtml(col.label)}${dirIcon}</th>`;
      }).join("")
    }</tr>`;

    els.tableHead.querySelectorAll("th").forEach(th => {
      th.addEventListener("click", () => {
        const key = th.dataset.key;
        if (state.tableSort.key === key) {
          state.tableSort.dir = state.tableSort.dir === "asc" ? "desc" : "asc";
        } else {
          state.tableSort.key = key;
          state.tableSort.dir = "asc";
        }
        renderTable();
      });
    });

    els.tableBody.innerHTML = pageRows.map(r => `
      <tr>
        <td>${escapeHtml(r.date)}</td>
        <td>${escapeHtml(r.month)}</td>
        <td>${escapeHtml(r.region)}</td>
        <td>${escapeHtml(r.branch)}</td>
        <td><strong>BMW ${escapeHtml(r.model)}</strong></td>
        <td>${categoryBadge(r.category)}</td>
        <td>${escapeHtml(r.salesperson)}</td>
        <td>${fmt.number(r.units_sold)}</td>
        <td>${fmt.number(r.target_units)}</td>
        <td>${fmt.percent(r.achievement_pct)}</td>
        <td>${fmt.currency(r.unit_price_eur)}</td>
        <td>${fmt.currency(r.total_revenue_eur)}</td>
      </tr>
    `).join("");

    els.tableMetaText.textContent = `Showing ${sortedRows.length ? startIdx + 1 : 0}-${Math.min(startIdx + state.pageSize, sortedRows.length)} of ${fmt.number(sortedRows.length)} filtered rows`;
    els.pageIndicator.textContent = `${state.tablePage} / ${totalPages}`;
    els.prevPageBtn.disabled = state.tablePage <= 1;
    els.nextPageBtn.disabled = state.tablePage >= totalPages;
  }

  function compareValues(a, b, key, dir) {
    const av = a[key];
    const bv = b[key];
    let cmp = 0;
    if (typeof av === "number" || typeof bv === "number") {
      cmp = Number(av || 0) - Number(bv || 0);
    } else {
      cmp = String(av ?? "").localeCompare(String(bv ?? ""), "en");
    }
    return dir === "asc" ? cmp : -cmp;
  }

  function categoryBadge(cat) {
    const cls = String(cat || "").toLowerCase();
    return `<span class="badge ${escapeHtml(cls)}">${escapeHtml(cat)}</span>`;
  }

  function categoryColor(cat) {
    switch (cat) {
      case "SUV": return "#0c7ef2";
      case "Sedan": return "#8f7aff";
      case "Electric": return "#38d39f";
      case "Performance": return "#ff6f7e";
      default: return "#5bbcff";
    }
  }

  function renderMapAndGeoPanels() {
    const rows = getFilteredRows();
    renderGeoPanels(rows);
    renderMap(rows);
  }

  function renderAll() {
    // keep branch options context-aware
    const branchValues = state.region === "All"
      ? uniqueValues("branch")
      : [...new Set(records.filter(r => r.region === state.region).map(r => r.branch))].sort((a,b) => a.localeCompare(b,"en"));
    populateSelect(els.branchFilter, branchValues, state.branch);
    // sync other selects values (in case state reset)
    els.monthFilter.value = state.month;
    els.regionFilter.value = state.region;
    els.categoryFilter.value = state.category;
    els.salespersonFilter.value = state.salesperson;
    if (els.tableSearchInput.value !== state.tableSearch) els.tableSearchInput.value = state.tableSearch;

    const filteredRows = getFilteredRows();
    renderActiveFilters(filteredRows);
    renderHero(filteredRows);
    renderModelGallery(filteredRows);
    renderKpis(filteredRows);
    renderMapAndGeoPanels();
    renderAnalyticsCharts(filteredRows);
    renderTable();
  }

  function exportCsv() {
    const rows = getTableRows(getFilteredRows());
    const headers = tableColumns.map(c => c.label);
    const keys = tableColumns.map(c => c.key);
    const csv = [
      headers.join(","),
      ...rows.map(r => keys.map(k => csvCell(
        k === "achievement_pct" ? Number(r[k]).toFixed(2)
        : r[k]
      )).join(","))
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeModel = state.model === "All" ? "all-models" : state.model.replace(/\s+/g, "-").toLowerCase();
    a.href = url;
    a.download = `bmw-dashboard-filtered-${safeModel}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function csvCell(value) {
    const s = String(value ?? "");
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function debounce(fn, wait=100) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  }

  function init() {
    buildSelects();
    attachEvents();
    ensureCharts();
    renderAll();
  }

  init();
})();
