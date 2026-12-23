/* Application Controller & Views — Penguin ML Studio */

import { api } from "./api.js";
import { snowController } from "./snow.js";
import { LivingSpecimenController } from "./specimen.js";
import {
  FEATURE_META,
  SPECIES_COLORS,
  STATE_COLORS,
  buildSpeciesLegend,
  renderBoxPlotBySpecies,
  renderCategoricalCompareChart,
  renderCorrelationHeatmap,
  renderHeroSpecimen,
  renderHistogramChart,
  renderMissingComparisonChart,
  renderPredictionComparisonStrip,
  renderResidualHistogram,
  renderScatterChart,
  renderSpeciesOverviewChart,
} from "./charts.js";

const ROUTES = {
  overview: { kicker: "01 · OVERVIEW", subtitle: "Palmer Archipelago Body Mass Estimation · Linear Regression" },
  explorer: { kicker: "02 · DATASET EXPLORER", subtitle: "Interactive Before/After Cleaning Comparison & Morphometric EDA" },
  preprocessing: { kicker: "03 · PREPROCESSING", subtitle: "Imputation, Train/Test Split, One-Hot Encoding & Leakage Audit" },
  prediction: { kicker: "04 · PREDICTION STUDIO", subtitle: "Calibrated Morphometric Body Mass Estimator" },
  performance: { kicker: "05 · MODEL PERFORMANCE", subtitle: "Held-Out Test Diagnostics, Residuals & Feature Correlations" },
};

const appState = {
  route: "overview",
  cache: {},
  explorerFilters: {
    state: "raw",
    species: "ALL",
    island: "ALL",
    sex: "ALL",
    feature: "body_mass_g",
    x_axis: "flipper_length_mm",
    y_axis: "body_mass_g",
  },
  explorerPreviewLimit: 30,
  explorerCatCol: "sex",
  selectedPipelineStage: "raw",
  corrMode: "physical",
  lastPrediction: null,
  lastPredictionInputs: null,
};

/* ---------- DOM Helpers ---------- */
function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "disabled" && v === true) node.disabled = true;
    else node.setAttribute(k, String(v));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === "string" || typeof child === "number" ? document.createTextNode(String(child)) : child);
  }
  return node;
}

function fmt(val, dec = 0) {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return Number(val).toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function speciesBadge(species) {
  if (!species) return h("span", { class: "badge badge-raw" }, "Missing");
  const color = SPECIES_COLORS[species] || "#64748b";
  return h(
    "span",
    { class: `species-chip species-chip--${species}` },
    h("span", { class: "species-dot", style: { background: color }, "aria-hidden": "true" }),
    species
  );
}

function renderLoading(root, label = "Loading scientific data...") {
  root.replaceChildren(
    h(
      "div",
      { class: "panel panel-pad stack-md", "aria-busy": "true" },
      h("div", { style: { fontSize: "0.9rem", fontWeight: 600, color: "var(--ink-600)" } }, label),
      h("div", { class: "skeleton-line", style: { width: "68%" } }),
      h("div", { class: "skeleton-line", style: { width: "92%" } }),
      h("div", { class: "skeleton-line", style: { width: "54%" } })
    )
  );
}

function renderErrorBox(root, message, onRetry) {
  root.replaceChildren(
    h(
      "div",
      { class: "callout callout--error stack-md", role: "alert" },
      h("strong", {}, "Unable to load studio data"),
      h("p", {}, message),
      onRetry
        ? h("div", {}, h("button", { type: "button", class: "btn btn-secondary btn-sm", onClick: onRetry }, "Retry Request"))
        : null
    )
  );
}

function buildLegendBar(items) {
  const bar = h("div", { class: "chart-legend" });
  for (const item of items) {
    bar.appendChild(
      h(
        "span",
        { class: "legend-item" },
        h("span", {
          style: {
            display: "inline-block",
            width: "11px",
            height: "11px",
            borderRadius: item.round ? "50%" : "2px",
            background: item.color,
          },
          "aria-hidden": "true",
        }),
        item.label
      )
    );
  }
  return bar;
}

/* ---------- Navigation & Shell ---------- */
function closeMobileMenu() {
  const rail = document.getElementById("nav-rail");
  const backdrop = document.getElementById("rail-backdrop");
  const btn = document.getElementById("mobile-menu-btn");
  rail?.classList.remove("is-open");
  backdrop?.classList.remove("is-open");
  btn?.setAttribute("aria-expanded", "false");
}

function navigateTo(route) {
  if (!ROUTES[route]) route = "overview";
  appState.route = route;
  if (window.location.hash !== `#${route}`) {
    history.replaceState(null, "", `#${route}`);
  }
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const active = btn.dataset.route === route;
    btn.classList.toggle("is-active", active);
    if (active) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  const meta = ROUTES[route];
  document.getElementById("header-kicker").textContent = meta.kicker;
  document.getElementById("header-subtitle").textContent = meta.subtitle;
  closeMobileMenu();
  renderCurrentRoute();
}

async function renderCurrentRoute() {
  const root = document.getElementById("view-root");
  if (!root) return;
  // Re-trigger subtle transition
  root.classList.remove("view-panel");
  void root.offsetWidth;
  root.classList.add("view-panel");

  if (appState.route === "overview") await renderOverviewView(root);
  else if (appState.route === "explorer") await renderExplorerView(root);
  else if (appState.route === "preprocessing") await renderPreprocessingView(root);
  else if (appState.route === "prediction") await renderPredictionView(root);
  else if (appState.route === "performance") await renderPerformanceView(root);
}

function updateRailDatasetInfo(name, totalRows, cols) {
  const nameEl = document.getElementById("rail-dataset-name");
  const metaEl = document.getElementById("rail-dataset-meta");
  if (nameEl && name) nameEl.textContent = name;
  if (metaEl && totalRows !== undefined) metaEl.textContent = `${fmt(totalRows)} observations · ${cols ?? 7} columns`;
}

/* ---------- 1. OVERVIEW VIEW ---------- */
async function renderOverviewView(root) {
  renderLoading(root, "Loading overview telemetry...");
  try {
    const data = appState.cache.overview || (await api.getOverview());
    appState.cache.overview = data;
    const ds = data.dataset_stats;
    const m = data.metrics;
    const leg = data.legacy_baseline;
    updateRailDatasetInfo(data.dataset_name, ds.total_rows, ds.total_columns);

    const heroVisualBox = h("div", { class: "hero-visual" });
    heroVisualBox.appendChild(
      h(
        "div",
        { class: "hero-visual-header" },
        h("span", {}, "MORPHOMETRIC SPECIMEN SCHEMA"),
        h("span", {}, `${ds.total_rows} RECORDS · 3 SPECIES`)
      )
    );
    const specimenHolder = h("div");
    heroVisualBox.appendChild(specimenHolder);

    const hero = h(
      "section",
      { class: "hero-split", "aria-labelledby": "hero-heading" },
      h(
        "div",
        { class: "hero-copy" },
        h("div", { class: "hero-eyebrow" }, "ANTARCTIC MORPHOMETRIC ML INSTRUMENT"),
        h("h1", { id: "hero-heading", class: "hero-title" }, "Predicting Penguin Body Mass from Field Measurements"),
        h(
          "p",
          { class: "hero-desc" },
          `An interactive scikit-learn Linear Regression studio trained on ${fmt(ds.supervised_rows)} observed Palmer Archipelago penguins. Inspect raw vs. cleaned records, audit preprocessing without data leakage, and estimate body mass from bill and flipper dimensions.`
        ),
        h(
          "div",
          { class: "hero-actions" },
          h("button", { type: "button", class: "btn btn-primary", onClick: () => navigateTo("prediction") }, "Open Prediction Studio →"),
          h("button", { type: "button", class: "btn btn-secondary", onClick: () => navigateTo("explorer") }, "Explore Raw vs. Cleaned Data")
        ),
        h(
          "div",
          { class: "hero-provenance" },
          h("span", {}, `Split: 80/20 (random_state=42)`),
          h("span", {}, `Train: ${m.n_train} · Test: ${m.n_test}`),
          h("span", {}, `Encoded features: ${m.n_encoded_features}`)
        )
      ),
      heroVisualBox
    );

    const telemetry = h(
      "section",
      { class: "telemetry-strip", "aria-label": "Key Dataset and Model Metrics" },
      h(
        "div",
        { class: "telemetry-cell" },
        h("span", { class: "telemetry-label" }, "Dataset Size"),
        h("span", { class: "telemetry-val" }, fmt(ds.total_rows)),
        h("span", { class: "telemetry-sub" }, `${ds.supervised_rows} supervised · ${ds.raw_missing_cells} raw NaNs`)
      ),
      h(
        "div",
        { class: "telemetry-cell" },
        h("span", { class: "telemetry-label" }, "Species"),
        h("span", { class: "telemetry-val" }, fmt(ds.species_count)),
        h("span", { class: "telemetry-sub" }, "Adelie · Gentoo · Chinstrap")
      ),
      h(
        "div",
        { class: "telemetry-cell" },
        h("span", { class: "telemetry-label" }, "Target Variable"),
        h("span", { class: "telemetry-val mono", style: { fontSize: "1.15rem", marginTop: "4px" } }, "body_mass_g"),
        h("span", { class: "telemetry-sub" }, "Mass in grams (g)")
      ),
      h(
        "div",
        { class: "telemetry-cell telemetry-cell--highlight" },
        h("span", { class: "telemetry-label" }, "Test R² Score"),
        h("span", { class: "telemetry-val" }, m.r2.toFixed(3)),
        h("span", { class: "telemetry-sub" }, `Baseline pre-split: ${leg.r2.toFixed(3)}`)
      ),
      h(
        "div",
        { class: "telemetry-cell telemetry-cell--highlight" },
        h("span", { class: "telemetry-label" }, "Test MAE"),
        h("span", { class: "telemetry-val" }, `${fmt(m.mae, 1)} g`),
        h("span", { class: "telemetry-sub" }, `Baseline pre-split: ${fmt(leg.mae, 1)} g`)
      ),
      h(
        "div",
        { class: "telemetry-cell telemetry-cell--highlight" },
        h("span", { class: "telemetry-label" }, "Test RMSE"),
        h("span", { class: "telemetry-val" }, `${fmt(m.rmse, 2)} g`),
        h("span", { class: "telemetry-sub" }, `Baseline pre-split: ${fmt(leg.rmse, 2)} g`)
      )
    );

    const speciesChartBox = h("div", { class: "chart-wrap" });
    const scatterPreviewBox = h("div", { class: "chart-wrap" });

    const chartsGrid = h(
      "section",
      { class: "grid-asym", style: { marginBottom: "var(--space-6)" } },
      h(
        "div",
        { class: "panel panel-pad" },
        h(
          "div",
          { class: "panel-head" },
          h(
            "div",
            {},
            h("h2", { class: "panel-title" }, "Body Mass Distribution by Species"),
            h("p", { class: "panel-subtitle" }, "Observed min, interquartile range (Q1–Q3), median, and max across all raw observations")
          ),
          h("button", { type: "button", class: "btn btn-ghost btn-sm", onClick: () => navigateTo("explorer") }, "Inspect Dataset →")
        ),
        speciesChartBox,
        buildSpeciesLegend()
      ),
      h(
        "div",
        { class: "panel panel-pad stack-md" },
        h(
          "div",
          { class: "panel-head", style: { marginBottom: 0 } },
          h(
            "div",
            {},
            h("h2", { class: "panel-title" }, "Held-Out Test Preview (n = " + m.n_test + ")"),
            h("p", { class: "panel-subtitle" }, "Actual vs. Linear Regression predicted mass")
          ),
          h("button", { type: "button", class: "btn btn-ghost btn-sm", onClick: () => navigateTo("performance") }, "Full Diagnostics →")
        ),
        scatterPreviewBox,
        h(
          "div",
          { class: "callout callout--info" },
          h("strong", {}, "Interpreting R² and MAE accurately: "),
          `R² = ${m.r2.toFixed(3)} means the model explains ${(m.r2 * 100).toFixed(1)}% of body-mass variance across the ${m.n_test} held-out test penguins—it does NOT mean every individual prediction is ${(m.r2 * 100).toFixed(1)}% accurate. On average, predictions differ from observed mass by MAE = ${fmt(m.mae, 1)} g.`
        )
      )
    );

    const workflow = h(
      "section",
      { class: "stack-md" },
      h("h2", { class: "panel-title" }, "End-to-End Scientific Workflow"),
      h(
        "div",
        { class: "workflow-rail" },
        ...[
          { num: "01 · EXPLORE", title: "Raw vs. Cleaned EDA", desc: "Inspect the 344 raw records with 19 missing cells alongside the imputed state.", route: "explorer" },
          { num: "02 · PREPROCESS", title: "Leakage-Free Pipeline", desc: "Split 80/20 first, then fit median/mode imputers and OneHotEncoder on X_train only.", route: "preprocessing" },
          { num: "03 · PREDICT", title: "Morphometric Estimator", desc: "Submit bill and flipper dimensions to the fitted Linear Regression model.", route: "prediction" },
          { num: "04 · EVALUATE", title: "Residuals & Correlations", desc: "Analyze test residuals, RMSE vs. MAE penalty, and feature coefficients.", route: "performance" },
        ].map((step) =>
          h(
            "button",
            {
              type: "button",
              class: "workflow-step",
              style: { cursor: "pointer", textAlign: "left" },
              onClick: () => navigateTo(step.route),
            },
            h("span", { class: "workflow-num" }, step.num),
            h("span", { class: "workflow-title" }, step.title),
            h("span", { class: "workflow-desc" }, step.desc)
          )
        )
      )
    );

    root.replaceChildren(hero, telemetry, chartsGrid, workflow);

    snowController.attachHeroCanvas(hero);
    renderHeroSpecimen(specimenHolder, data);
    renderSpeciesOverviewChart(speciesChartBox, data.species_summary);
    renderScatterChart(
      scatterPreviewBox,
      data.preview_scatter.map((p) => ({ x: p.actual, y: p.predicted, species: p.species })),
      {
        xLabel: "Actual Mass (g)",
        yLabel: "Predicted Mass (g)",
        referenceLine: "identity",
        height: 225,
        ariaLabel: "Preview scatter plot of actual vs predicted test set body mass.",
        tooltipFormatter: (p) => [
          `${p.species}`,
          `Actual: ${fmt(p.x)} g`,
          `Predicted: ${fmt(p.y)} g`,
          `Residual: ${fmt(p.x - p.y, 1)} g`,
        ],
      }
    );
  } catch (err) {
    renderErrorBox(root, err.message, () => renderOverviewView(root));
  }
}

/* ---------- 2. DATASET EXPLORER VIEW (RAW VS CLEANED) ---------- */
async function renderExplorerView(root) {
  renderLoading(root, "Loading raw and cleaned dataset states...");
  try {
    const f = appState.explorerFilters;
    const data = await api.getExplorer(f);
    const activeState = data.state;
    const cmp = data.comparison_meta;
    const activeMeta = data.state_meta;
    const featureMeta = FEATURE_META[f.feature] || { label: f.feature, unit: "" };
    const xMeta = FEATURE_META[f.x_axis] || { label: f.x_axis, unit: "" };
    const yMeta = FEATURE_META[f.y_axis] || { label: f.y_axis, unit: "" };

    const head = h(
      "div",
      { class: "page-head" },
      h(
        "div",
        {},
        h("h1", { class: "page-title" }, "Dataset Explorer"),
        h(
          "p",
          { class: "page-lead" },
          "Switch seamlessly between the original Raw Dataset (preserving all 19 missing values) and the Cleaned Dataset (after median/mode imputation in place), or inspect them side-by-side."
        )
      ),
      h(
        "div",
        { class: "segmented", role: "tablist", "aria-label": "Dataset cleaning state" },
        ...[
          { id: "raw", label: "Before Cleaning (Raw)" },
          { id: "cleaned", label: "After Cleaning (Imputed)" },
          { id: "compare", label: "Side-by-Side Compare" },
        ].map((opt) =>
          h(
            "button",
            {
              type: "button",
              role: "tab",
              "aria-selected": activeState === opt.id ? "true" : "false",
              "data-state": opt.id,
              class: `seg-btn ${activeState === opt.id ? "is-active" : ""}`,
              onClick: () => {
                appState.explorerFilters.state = opt.id;
                renderExplorerView(root);
              },
            },
            opt.label
          )
        )
      )
    );

    // State banner
    let bannerClass = "state-banner--raw";
    let bannerBadge = h("span", { class: "badge badge-raw" }, "STATE: BEFORE CLEANING (RAW)");
    let bannerText = `Showing original CSV observations with ${fmt(cmp.raw.missing_cells)} missing cells (${cmp.raw.missing_pct}%) across ${fmt(cmp.raw.rows_with_missing)} rows in this slice.`;
    if (activeState === "cleaned") {
      bannerClass = "state-banner--cleaned";
      bannerBadge = h("span", { class: "badge badge-clean" }, "STATE: AFTER CLEANING (IMPUTED)");
      bannerText = `Showing exploratory cleaned dataset: ${fmt(cmp.cells_imputed_in_slice)} missing cells filled in place (numeric median, categorical mode). All ${fmt(cmp.cleaned.rows)} rows preserved; ${cmp.cleaned.missing_cells} missing cells remain.`;
    } else if (activeState === "compare") {
      bannerClass = "state-banner--compare";
      bannerBadge = h("span", { class: "badge badge-info" }, "MODE: BEFORE vs. AFTER COMPARISON");
      bannerText = `Comparing Raw (${fmt(cmp.raw.missing_cells)} missing cells) against Cleaned (${fmt(cmp.cleaned.missing_cells)} missing cells). ${cmp.note}`;
    }

    const banner = h(
      "div",
      { class: `state-banner ${bannerClass}` },
      h("div", { style: { display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" } }, bannerBadge, h("span", {}, bannerText)),
      h(
        "a",
        { href: "/api/export/cleaned.csv", class: "btn btn-secondary btn-sm", download: "penguins_cleaned.csv" },
        "Download Cleaned CSV"
      )
    );

    // Filter Toolbar
    const makeSelect = (id, labelText, options, currentVal, onChange) => {
      const sel = h("select", { id, class: "select-input", onChange: (e) => onChange(e.target.value) });
      for (const opt of options) {
        const o = h("option", { value: opt.value }, opt.label);
        if (opt.value === currentVal) o.selected = true;
        sel.appendChild(o);
      }
      return h("div", { class: "field-inline" }, h("label", { for: id }, labelText), sel);
    };

    const toolbar = h(
      "div",
      { class: "explorer-toolbar" },
      h(
        "div",
        { class: "filter-group" },
        makeSelect(
          "exp-species",
          "Species",
          [{ value: "ALL", label: "All Species" }, ...data.filter_options.species.map((s) => ({ value: s, label: s }))],
          f.species,
          (v) => {
            appState.explorerFilters.species = v;
            renderExplorerView(root);
          }
        ),
        makeSelect(
          "exp-island",
          "Island",
          [{ value: "ALL", label: "All Islands" }, ...data.filter_options.islands.map((s) => ({ value: s, label: s }))],
          f.island,
          (v) => {
            appState.explorerFilters.island = v;
            renderExplorerView(root);
          }
        ),
        makeSelect(
          "exp-sex",
          "Sex",
          [
            { value: "ALL", label: "All" },
            ...data.filter_options.sexes.map((s) => ({ value: s, label: s })),
            { value: "MISSING", label: "Missing (NaN in Raw)" },
          ],
          f.sex,
          (v) => {
            appState.explorerFilters.sex = v;
            renderExplorerView(root);
          }
        ),
        makeSelect(
          "exp-feature",
          "Distribution Feature",
          Object.entries(FEATURE_META).map(([k, m]) => ({ value: k, label: `${m.label} (${m.unit})` })),
          f.feature,
          (v) => {
            appState.explorerFilters.feature = v;
            renderExplorerView(root);
          }
        ),
        makeSelect(
          "exp-xaxis",
          "Scatter X",
          Object.entries(FEATURE_META).map(([k, m]) => ({ value: k, label: m.label })),
          f.x_axis,
          (v) => {
            appState.explorerFilters.x_axis = v;
            renderExplorerView(root);
          }
        ),
        makeSelect(
          "exp-yaxis",
          "Scatter Y",
          Object.entries(FEATURE_META).map(([k, m]) => ({ value: k, label: m.label })),
          f.y_axis,
          (v) => {
            appState.explorerFilters.y_axis = v;
            renderExplorerView(root);
          }
        )
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn btn-secondary btn-sm",
          onClick: () => {
            appState.explorerFilters = {
              state: appState.explorerFilters.state,
              species: "ALL",
              island: "ALL",
              sex: "ALL",
              feature: "body_mass_g",
              x_axis: "flipper_length_mm",
              y_axis: "body_mass_g",
            };
            renderExplorerView(root);
          },
        },
        "Reset Filters"
      )
    );

    // State Telemetry Strip
    const strip = h(
      "section",
      { class: "telemetry-strip", style: { gridTemplateColumns: "repeat(5, minmax(0, 1fr))" } },
      h(
        "div",
        { class: "telemetry-cell" },
        h("span", { class: "telemetry-label" }, "Filtered Rows"),
        h("span", { class: "telemetry-val" }, activeState === "compare" ? `${fmt(cmp.raw.rows)} / ${fmt(cmp.cleaned.rows)}` : fmt(activeMeta.rows)),
        h("span", { class: "telemetry-sub" }, activeState === "compare" ? "Raw / Cleaned" : `${activeMeta.columns} columns`)
      ),
      h(
        "div",
        { class: "telemetry-cell" },
        h("span", { class: "telemetry-label" }, "Missing Cells"),
        h("span", { class: "telemetry-val" }, activeState === "compare" ? `${cmp.raw.missing_cells} → ${cmp.cleaned.missing_cells}` : fmt(activeMeta.missing_cells)),
        h("span", { class: "telemetry-sub" }, activeState === "compare" ? `${cmp.cells_imputed_in_slice} imputed` : `${activeMeta.missing_pct}% of cells`)
      ),
      h(
        "div",
        { class: "telemetry-cell" },
        h("span", { class: "telemetry-label" }, "Rows w/ Missing"),
        h("span", { class: "telemetry-val" }, activeState === "compare" ? `${cmp.raw.rows_with_missing} → ${cmp.cleaned.rows_with_missing}` : fmt(activeMeta.rows_with_missing)),
        h("span", { class: "telemetry-sub" }, "Affected records")
      ),
      h(
        "div",
        { class: "telemetry-cell" },
        h("span", { class: "telemetry-label" }, "Duplicate Rows"),
        h("span", { class: "telemetry-val" }, fmt(activeMeta.duplicate_rows)),
        h("span", { class: "telemetry-sub" }, "Exact duplicates")
      ),
      h(
        "div",
        { class: "telemetry-cell" },
        h("span", { class: "telemetry-label" }, "Encoding Stage"),
        h("span", { class: "telemetry-val", style: { fontSize: "1.15rem", marginTop: "4px" } }, "Separate"),
        h("span", { class: "telemetry-sub" }, "7 cols → 8 OHE features in training")
      )
    );

    // Chart Panels
    const missingChartBox = h("div", { class: "chart-wrap" });
    const histChartBox = h("div", { class: "chart-wrap" });
    const boxChartBox = h("div", { class: "chart-wrap" });
    const catChartBox = h("div", { class: "chart-wrap" });
    const scatterChartBox = h("div", { class: "chart-wrap" });

    // Missingness Impact Table
    const missingRows = data.missing_by_column.map((col) =>
      h(
        "tr",
        {},
        h("td", { class: "mono", style: { fontWeight: 600 } }, col.column),
        h("td", { class: `tabular ${col.raw_missing > 0 ? "cell-missing" : ""}` }, `${col.raw_missing} (${col.raw_missing_pct}%)`),
        h("td", { class: `tabular ${col.raw_missing > 0 && col.cleaned_missing === 0 ? "cell-imputed" : ""}` }, `${col.cleaned_missing}`),
        h("td", { class: "mono wrap-cell" }, `${col.strategy}: ${col.fill_value}`)
      )
    );

    const row1 = h(
      "section",
      { class: "grid-2" },
      h(
        "div",
        { class: "panel panel-pad" },
        h(
          "div",
          { class: "panel-head" },
          h("div", {}, h("h2", { class: "panel-title" }, "Missing Values: Before vs. After Cleaning"), h("p", { class: "panel-subtitle" }, "Actual missing-cell counts in the selected slice")),
          buildLegendBar([
            { label: "Before Cleaning (Raw)", color: STATE_COLORS.raw },
            { label: "After Cleaning", color: STATE_COLORS.cleaned },
          ])
        ),
        missingChartBox
      ),
      h(
        "div",
        { class: "panel panel-pad" },
        h("div", { class: "panel-head" }, h("div", {}, h("h2", { class: "panel-title" }, "Imputation Impact & Rules"), h("p", { class: "panel-subtitle" }, "How each column's missing values are resolved in place"))),
        h(
          "div",
          { class: "table-scroll" },
          h(
            "table",
            { class: "data-table data-table--compact" },
            h("thead", {}, h("tr", {}, h("th", {}, "Column"), h("th", {}, "Raw NaN"), h("th", {}, "Clean"), h("th", {}, "Exploratory Fill"))),
            h("tbody", {}, missingRows)
          )
        )
      )
    );

    const row2 = h(
      "section",
      { class: "grid-2" },
      h(
        "div",
        { class: "panel panel-pad" },
        h(
          "div",
          { class: "panel-head" },
          h("div", {}, h("h2", { class: "panel-title" }, `${featureMeta.label} Distribution (${activeState === "raw" ? "Before Cleaning" : activeState === "cleaned" ? "After Cleaning" : "Raw vs. Cleaned"})`), h("p", { class: "panel-subtitle" }, "Shared bin boundaries ensure an exact before/after scale comparison"))
        ),
        histChartBox,
        activeState === "compare"
          ? buildLegendBar([
              { label: "Before Cleaning (Raw)", color: STATE_COLORS.raw },
              { label: "After Cleaning", color: STATE_COLORS.cleaned },
            ])
          : buildSpeciesLegend()
      ),
      h(
        "div",
        { class: "panel panel-pad" },
        h(
          "div",
          { class: "panel-head" },
          h("div", {}, h("h2", { class: "panel-title" }, `${featureMeta.label} by Species (${activeState === "raw" ? "Raw" : "Cleaned"})`), h("p", { class: "panel-subtitle" }, "Box = IQR (Q1–Q3), bar = median, diamond = mean, whiskers = min–max"))
        ),
        boxChartBox
      )
    );

    const catSelect = h(
      "select",
      {
        id: "exp-cat-col",
        class: "select-input",
        style: { minHeight: "30px", padding: "0.25rem 0.6rem", fontSize: "0.8rem" },
        "aria-label": "Categorical feature to plot",
        onChange: (e) => {
          appState.explorerCatCol = e.target.value;
          renderCategoricalCompareChart(
            catChartBox,
            data.categorical_distributions[appState.explorerCatCol],
            activeState,
            appState.explorerCatCol
          );
        },
      },
      [
        { v: "sex", l: "Sex (11 raw NaNs)" },
        { v: "species", l: "Species" },
        { v: "island", l: "Island" },
      ].map((o) => {
        const opt = h("option", { value: o.v }, o.l);
        if (o.v === appState.explorerCatCol) opt.selected = true;
        return opt;
      })
    );

    const row3 = h(
      "section",
      { class: "grid-2" },
      h(
        "div",
        { class: "panel panel-pad" },
        h(
          "div",
          { class: "panel-head" },
          h("div", {}, h("h2", { class: "panel-title" }, "Categorical Distribution (Before vs. After)"), h("p", { class: "panel-subtitle" }, "Inspect how mode imputation assigns missing categorical values without dropping rows")),
          catSelect
        ),
        catChartBox,
        activeState === "compare"
          ? buildLegendBar([
              { label: "Before Cleaning (Raw)", color: STATE_COLORS.raw },
              { label: "After Cleaning", color: STATE_COLORS.cleaned },
            ])
          : null
      ),
      h(
        "div",
        { class: "panel panel-pad" },
        h(
          "div",
          { class: "panel-head" },
          h("div", {}, h("h2", { class: "panel-title" }, `${xMeta.label} vs. ${yMeta.label}`), h("p", { class: "panel-subtitle" }, activeState === "raw" ? "Observations missing either coordinate are omitted in Raw view" : "Dark-ringed points indicate observations with at least one imputed field"))
        ),
        scatterChartBox,
        buildSpeciesLegend()
      )
    );

    // Descriptive Statistics Table
    const statList = activeState === "raw" ? data.numeric_summary.raw : data.numeric_summary.cleaned;
    const rawMap = Object.fromEntries(data.numeric_summary.raw.map((s) => [s.column, s]));
    const statsPanel = h(
      "section",
      { class: "panel panel-pad" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", { class: "panel-title" }, `Descriptive Statistics (${activeState === "raw" ? "Before Cleaning" : "After Cleaning"})`), h("p", { class: "panel-subtitle" }, "Computed directly from the filtered dataset slice"))),
      h(
        "div",
        { class: "table-scroll" },
        h(
          "table",
          { class: "data-table" },
          h(
            "thead",
            {},
            h("tr", {}, h("th", {}, "Feature"), h("th", {}, "Valid n"), h("th", {}, "Missing"), h("th", {}, "Mean"), h("th", {}, "Std Dev"), h("th", {}, "Min"), h("th", {}, "Median"), h("th", {}, "Max"))
          ),
          h(
            "tbody",
            {},
            statList.map((s) => {
              const rawS = rawMap[s.column];
              const missCell =
                activeState === "compare" && rawS
                  ? `${rawS.missing} → ${s.missing}`
                  : `${s.missing} (${s.missing_pct}%)`;
              return h(
                "tr",
                {},
                h("td", { class: "mono", style: { fontWeight: 600 } }, s.column),
                h("td", { class: "tabular" }, fmt(s.count)),
                h("td", { class: "tabular" }, missCell),
                h("td", { class: "tabular" }, fmt(s.mean, 2)),
                h("td", { class: "tabular" }, fmt(s.std, 2)),
                h("td", { class: "tabular" }, fmt(s.min, 2)),
                h("td", { class: "tabular" }, fmt(s.median, 2)),
                h("td", { class: "tabular" }, fmt(s.max, 2))
              );
            })
          )
        )
      )
    );

    // Dataset Preview Table
    const records = data.records || [];
    const shown = records.slice(0, appState.explorerPreviewLimit);
    const previewBody = shown.length
      ? shown.map((r) => {
          const isImp = (col) => (activeState !== "raw" ? r.imputed_fields.includes(col) : false);
          const cellVal = (col, val, dec = 1) => {
            if (val === null || val === undefined) {
              return h("td", { class: "cell-missing" }, "NaN");
            }
            return h("td", { class: `${typeof val === "number" ? "tabular" : ""} ${isImp(col) ? "cell-imputed" : ""}` }, typeof val === "number" ? fmt(val, dec) : val);
          };
          return h(
            "tr",
            {},
            h("td", { class: "mono", style: { color: "var(--ink-500)" } }, `#${r.row_index}`),
            h("td", {}, speciesBadge(r.species)),
            cellVal("island", r.island),
            cellVal("bill_length_mm", r.bill_length_mm, 1),
            cellVal("bill_depth_mm", r.bill_depth_mm, 1),
            cellVal("flipper_length_mm", r.flipper_length_mm, 0),
            cellVal("body_mass_g", r.body_mass_g, 0),
            cellVal("sex", r.sex)
          );
        })
      : [
          h(
            "tr",
            {},
            h("td", { colspan: 8, style: { textAlign: "center", padding: "24px", color: "var(--ink-500)" } }, "No records match the current filters.")
          ),
        ];

    const previewPanel = h(
      "section",
      { class: "panel panel-pad stack-md" },
      h(
        "div",
        { class: "panel-head", style: { marginBottom: 0 } },
        h(
          "div",
          {},
          h("h2", { class: "panel-title" }, `Record Preview (${activeState === "raw" ? "Raw CSV State" : "Cleaned State"})`),
          h("p", { class: "panel-subtitle" }, `Showing ${shown.length} of ${records.length} matching records`)
        ),
        records.length > 30
          ? h(
              "button",
              {
                type: "button",
                class: "btn btn-secondary btn-sm",
                onClick: () => {
                  appState.explorerPreviewLimit = appState.explorerPreviewLimit >= records.length ? 30 : records.length;
                  renderExplorerView(root);
                },
              },
              appState.explorerPreviewLimit >= records.length ? "Show First 30 Rows" : `Show All ${records.length} Rows`
            )
          : null
      ),
      h(
        "div",
        { class: "table-scroll table-scroll--tall" },
        h(
          "table",
          { class: "data-table" },
          h(
            "thead",
            {},
            h("tr", {}, h("th", {}, "Row"), h("th", {}, "Species"), h("th", {}, "Island"), h("th", {}, "Bill Length (mm)"), h("th", {}, "Bill Depth (mm)"), h("th", {}, "Flipper (mm)"), h("th", {}, "Body Mass (g)"), h("th", {}, "Sex"))
          ),
          h("tbody", {}, previewBody)
        )
      )
    );

    root.replaceChildren(h("div", { class: "stack-lg" }, head, banner, toolbar, strip, row1, row2, row3, statsPanel, previewPanel));

    renderMissingComparisonChart(missingChartBox, data.missing_by_column);
    renderHistogramChart(histChartBox, data.histogram, f.feature, activeState);
    renderBoxPlotBySpecies(boxChartBox, activeState === "raw" ? data.box_stats.raw : data.box_stats.cleaned, f.feature);
    renderCategoricalCompareChart(catChartBox, data.categorical_distributions[appState.explorerCatCol], activeState, appState.explorerCatCol);
    renderScatterChart(scatterChartBox, data.scatter.active, {
      xLabel: `${xMeta.label} (${xMeta.unit})`,
      yLabel: `${yMeta.label} (${yMeta.unit})`,
      height: 270,
      ariaLabel: `Scatter plot of ${xMeta.label} versus ${yMeta.label}`,
      tooltipFormatter: (p) => [
        `Row #${p.row_index} · ${p.species} (${p.island})`,
        `Sex: ${p.sex || "Missing"}`,
        `${xMeta.label}: ${p.x} ${xMeta.unit}`,
        `${yMeta.label}: ${p.y} ${yMeta.unit}`,
        ...(p.has_imputed ? [`Imputed in cleaned view: ${p.imputed_fields.join(", ")}`] : []),
      ],
    });
  } catch (err) {
    renderErrorBox(root, err.message, () => renderExplorerView(root));
  }
}

/* ---------- 3. PREPROCESSING VIEW ---------- */
async function renderPreprocessingView(root) {
  renderLoading(root, "Inspecting preprocessing pipeline...");
  try {
    const data = appState.cache.preprocessing || (await api.getPreprocessing());
    appState.cache.preprocessing = data;
    const audit = data.leakage_audit;

    const head = h(
      "div",
      { class: "page-head" },
      h(
        "div",
        {},
        h("h1", { class: "page-title" }, "Preprocessing & Feature Engineering"),
        h(
          "p",
          { class: "page-lead" },
          "Missing-value imputation and One-Hot Encoding are distinct operations. Select any stage below to inspect exact dimensions, transformations, and how data leakage is prevented."
        )
      )
    );

    const detailBox = h("div", { class: "panel panel-pad stack-md" });

    function renderStageInspector(stageId) {
      appState.selectedPipelineStage = stageId;
      document.querySelectorAll(".stage-node").forEach((n) => n.classList.toggle("is-selected", n.dataset.stage === stageId));
      const stage = data.stages.find((s) => s.id === stageId) || data.stages[0];

      const children = [
        h(
          "div",
          { class: "panel-head", style: { marginBottom: 0 } },
          h("div", {}, h("h2", { class: "panel-title" }, `Stage 0${stage.order}: ${stage.title}`), h("p", { class: "panel-subtitle" }, stage.summary)),
          h("span", { class: "badge badge-info mono" }, stage.id === "split" ? `${stage.shape[0]} train / ${stage.shape[1]} test` : `${stage.shape[0]} × ${stage.shape[1]}`)
        ),
      ];

      if (stageId === "raw" || stageId === "cleaning") {
        const rows = Object.entries(data.exploratory_imputation).map(([col, info]) => {
          const trInfo = data.train_imputation_stats[col];
          return h(
            "tr",
            {},
            h("td", { class: "mono", style: { fontWeight: 600 } }, col),
            h("td", { class: "tabular" }, fmt(info.missing_count)),
            h("td", { class: "mono" }, `${info.strategy} (${info.fill_value})`),
            h("td", { class: "mono" }, trInfo ? `${trInfo.fill_value} (train-only)` : "Target excluded if NaN")
          );
        });
        children.push(
          h(
            "div",
            { class: "table-scroll" },
            h(
              "table",
              { class: "data-table" },
              h("thead", {}, h("tr", {}, h("th", {}, "Column"), h("th", {}, "Raw Missing"), h("th", {}, "Exploratory Clean (344 rows)"), h("th", {}, "Leakage-Free Model Pipeline (X_train)"))),
              h("tbody", {}, rows)
            )
          )
        );
      } else if (stageId === "split") {
        children.push(
          h(
            "div",
            { class: "callout callout--info" },
            `2 raw observations (rows #3 and #339) have no measured body_mass_g. Because imputing a target value in the test set distorts evaluation, those 2 rows are excluded from supervised modeling. The remaining ${audit.active_pipeline_metrics.n_supervised} penguins are split 80/20 (random_state=42) into ${audit.active_pipeline_metrics.n_train} training and ${audit.active_pipeline_metrics.n_test} test records BEFORE fitting any imputer or encoder.`
          )
        );
      } else if (stageId === "encoding" || stageId === "training") {
        const oheRows = Object.entries(data.ohe_categories).map(([col, info]) =>
          h(
            "tr",
            {},
            h("td", { class: "mono", style: { fontWeight: 600 } }, col),
            h("td", { class: "mono" }, info.all_categories.join(", ")),
            h("td", { class: "mono" }, info.reference_dropped),
            h("td", { class: "mono" }, info.encoded_columns.join(", "))
          )
        );
        children.push(
          h("p", { style: { fontSize: "0.88rem", color: "var(--ink-600)" } }, "Linear Regression requires strictly numeric inputs. OneHotEncoder(drop='first') converts each categorical column into binary indicator columns, dropping one reference category to prevent multicollinearity (dummy variable trap)."),
          h(
            "div",
            { class: "table-scroll" },
            h(
              "table",
              { class: "data-table" },
              h("thead", {}, h("tr", {}, h("th", {}, "Categorical Feature"), h("th", {}, "Observed Categories"), h("th", {}, "Dropped Reference"), h("th", {}, "Generated Binary Columns"))),
              h("tbody", {}, oheRows)
            )
          )
        );
      }

      detailBox.replaceChildren(...children);
    }

    const pipelineTrack = h(
      "div",
      { class: "pipeline-track", role: "tablist", "aria-label": "Preprocessing pipeline stages" },
      data.stages.map((s) =>
        h(
          "button",
          {
            type: "button",
            role: "tab",
            "data-stage": s.id,
            class: `stage-node ${appState.selectedPipelineStage === s.id ? "is-selected" : ""}`,
            onClick: () => renderStageInspector(s.id),
          },
          h("div", { class: "stage-order" }, `Stage 0${s.order}`),
          h("div", { class: "stage-name" }, s.title),
          h("div", { class: "stage-shape" }, s.id === "split" ? `${s.shape[0]} train / ${s.shape[1]} test` : `${s.shape[0]} × ${s.shape[1]} · ${s.missing_cells} NaN`)
        )
      )
    );

    // Leakage Audit Card
    const actM = audit.active_pipeline_metrics;
    const legM = audit.legacy_baseline_metrics;
    const leakagePanel = h(
      "section",
      { class: "panel panel-pad stack-md" },
      h(
        "div",
        { class: "panel-head", style: { marginBottom: 0 } },
        h("div", {}, h("h2", { class: "panel-title" }, "Scientific Correctness & Data Leakage Audit"), h("p", { class: "panel-subtitle" }, "Comparison between the original notebook/Streamlit code and the leakage-free ColumnTransformer pipeline")),
        h("span", { class: "badge badge-clean" }, "Leakage Fixed in Production Pipeline")
      ),
      h("div", { class: "callout callout--warn" }, h("strong", {}, "Issue Identified in Legacy Code: "), audit.issue_identified),
      h(
        "ul",
        { style: { margin: 0, paddingLeft: "1.2rem", color: "var(--ink-700)", fontSize: "0.88rem" } },
        audit.consequences.map((c) => h("li", { style: { marginBottom: "4px" } }, c))
      ),
      h("div", { class: "callout callout--success" }, h("strong", {}, "Fix Applied: "), audit.fix_applied),
      h(
        "div",
        { class: "table-scroll" },
        h(
          "table",
          { class: "data-table" },
          h("thead", {}, h("tr", {}, h("th", {}, "Evaluation Pipeline"), h("th", {}, "Rows Evaluated"), h("th", {}, "R² Score"), h("th", {}, "MAE (g)"), h("th", {}, "RMSE (g)"))),
          h(
            "tbody",
            {},
            h("tr", {}, h("td", { style: { fontWeight: 700, color: "var(--status-clean)" } }, "Active Leakage-Free Pipeline (ColumnTransformer on X_train)"), h("td", { class: "tabular" }, `${actM.n_supervised} (${actM.n_train} / ${actM.n_test})`), h("td", { class: "mono", style: { fontWeight: 700 } }, actM.r2.toFixed(3)), h("td", { class: "mono" }, `${fmt(actM.mae, 2)} g`), h("td", { class: "mono" }, `${fmt(actM.rmse, 2)} g`)),
            h("tr", {}, h("td", {}, "Legacy Pre-Split Baseline (app (1).py / Notebook)"), h("td", { class: "tabular" }, `${legM.n_total} (${legM.n_train} / ${legM.n_test})`), h("td", { class: "mono" }, legM.r2.toFixed(3)), h("td", { class: "mono" }, `${fmt(legM.mae, 2)} g`), h("td", { class: "mono" }, `${fmt(legM.rmse, 2)} g`))
          )
        )
      )
    );

    // Model-Ready Encoded Matrix Preview (Separate Technical View)
    const encCols = data.feature_names_out;
    const encPanel = h(
      "section",
      { class: "panel panel-pad stack-md" },
      h(
        "div",
        { class: "panel-head", style: { marginBottom: 0 } },
        h("div", {}, h("h2", { class: "panel-title" }, "Model-Ready Encoded Feature Matrix (X_train)"), h("p", { class: "panel-subtitle" }, `Shape: ${actM.n_train} × ${actM.n_encoded_features} numeric columns produced by the fitted ColumnTransformer (distinct from the 344 × 7 cleaned dataset)`))
      ),
      h(
        "div",
        { class: "table-scroll" },
        h(
          "table",
          { class: "data-table" },
          h(
            "thead",
            {},
            h(
              "tr",
              {},
              h("th", {}, "Train Row"),
              h("th", {}, "Source Category"),
              ...encCols.map((c) => h("th", { class: "mono" }, c)),
              h("th", {}, "Target (body_mass_g)")
            )
          ),
          h(
            "tbody",
            {},
            data.encoded_preview.map((row) =>
              h(
                "tr",
                {},
                h("td", { class: "mono" }, `#${row.row_index}`),
                h("td", {}, `${row.raw_input.species} · ${row.raw_input.island} · ${row.raw_input.sex || "NaN→mode"}`),
                ...encCols.map((c) => h("td", { class: "mono" }, row.encoded_features[c])),
                h("td", { class: "mono", style: { fontWeight: 700 } }, `${fmt(row.target_body_mass_g)} g`)
              )
            )
          )
        )
      )
    );

    root.replaceChildren(h("div", { class: "stack-lg" }, head, pipelineTrack, detailBox, leakagePanel, encPanel));
    renderStageInspector(appState.selectedPipelineStage);
  } catch (err) {
    renderErrorBox(root, err.message, () => renderPreprocessingView(root));
  }
}

/* ---------- 4. PREDICTION STUDIO VIEW ---------- */
async function renderPredictionView(root) {
  renderLoading(root, "Initializing Prediction Studio...");
  try {
    const schema = appState.cache.predictionSchema || (await api.getPredictionSchema());
    appState.cache.predictionSchema = schema;
    const opts = schema.categorical_options;
    const bounds = schema.numeric_bounds;

    if (!appState.lastPredictionInputs) {
      const defSp = opts.species[0];
      appState.lastPredictionInputs = { ...schema.species_profiles[defSp] };
    }
    const formState = { ...appState.lastPredictionInputs };

    const head = h(
      "div",
      { class: "page-head" },
      h(
        "div",
        {},
        h("h1", { class: "page-title" }, "Prediction Studio"),
        h("p", { class: "page-lead" }, "Enter morphometric measurements and categorical attributes. Requests run live against the fitted FastAPI scikit-learn Pipeline.")
      )
    );

    const outputContainer = h("div", { class: "stack-md" });

    function renderOutputPanel(state, payloadOrErr) {
      if (state === "idle") {
        outputContainer.replaceChildren(
          h(
            "div",
            { class: "panel panel-pad stack-md" },
            h("span", { class: "badge badge-info" }, "READY FOR INFERENCE"),
            h("h2", { class: "panel-title" }, "Awaiting Specimen Measurements"),
            h("p", { style: { fontSize: "0.9rem", color: "var(--ink-600)" } }, "Adjust the specimen controls on the left (or select a species median preset) and click Predict Body Mass to obtain a live Linear Regression estimate in grams and kilograms."),
            h("div", { class: "callout" }, `Active model test performance: R² = ${schema.model_metrics.r2.toFixed(3)}, MAE = ${fmt(schema.model_metrics.mae, 1)} g, RMSE = ${fmt(schema.model_metrics.rmse, 2)} g.`)
          )
        );
        return;
      }

      if (state === "loading") {
        outputContainer.replaceChildren(
          h(
            "div",
            { class: "panel panel-pad stack-md", "aria-busy": "true" },
            h("span", { class: "badge badge-info" }, "COMPUTING ESTIMATE..."),
            h("div", { class: "skeleton-line", style: { width: "60%" } }),
            h("div", { class: "skeleton-line", style: { width: "90%" } })
          )
        );
        return;
      }

      if (state === "error") {
        outputContainer.replaceChildren(
          h(
            "div",
            { class: "callout callout--error stack-md", role: "alert" },
            h("strong", {}, "Prediction Request Failed"),
            h("p", {}, payloadOrErr),
            h("div", {}, h("button", { type: "button", class: "btn btn-secondary btn-sm", onClick: () => submitPrediction() }, "Retry Prediction"))
          )
        );
        return;
      }

      // Success state
      const res = payloadOrErr;
      const dist = res.species_distribution;
      const stripBox = h("div", { class: "chart-wrap" });

      const encBadges = Object.entries(res.encoded_vector).map(([k, v]) =>
        h(
          "div",
          { style: { display: "flex", justifyContent: "space-between", padding: "5px 8px", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.78rem" } },
          h("span", { class: "mono", style: { color: "var(--ink-600)" } }, k),
          h("span", { class: "mono", style: { fontWeight: 700 } }, v)
        )
      );

      const resultChildren = [
        h(
          "div",
          { class: "result-instrument" },
          h("div", { class: "result-kicker" }, "LINEAR REGRESSION MODEL ESTIMATE (NOT AN OBSERVED MEASUREMENT)"),
          h("div", { class: "result-mass-primary" }, `${fmt(res.predicted_mass_g, 1)} g`),
          h("div", { class: "result-mass-secondary" }, `${res.predicted_mass_kg.toFixed(3)} kg · ${res.inputs.species} (${res.inputs.sex}, ${res.inputs.island})`),
          h(
            "p",
            { style: { fontSize: "0.82rem", color: "#cbdcf0", marginTop: "12px" } },
            `Sits at approximately the ${res.species_distribution.percentile_within_species}th percentile of observed ${res.inputs.species} penguins (observed median: ${fmt(dist.median)} g, n = ${dist.count}).`
          )
        ),
        h(
          "div",
          { class: "panel panel-pad stack-md" },
          h("div", { class: "panel-head", style: { marginBottom: 0 } }, h("div", {}, h("h3", { class: "panel-title" }, `Comparison Against Observed ${dist.species} Body Mass`), h("p", { class: "panel-subtitle" }, `Observed range ${fmt(dist.min)}–${fmt(dist.max)} g (IQR ${fmt(dist.q25)}–${fmt(dist.q75)} g)`))),
          stripBox
        ),
        res.extrapolation_notes?.length
          ? h(
              "div",
              { class: "callout callout--warn" },
              h("strong", {}, "Extrapolation / Domain Notice: "),
              res.extrapolation_notes.join(" ")
            )
          : null,
        h(
          "div",
          { class: "panel panel-pad stack-md" },
          h("h3", { class: "panel-title" }, "Model-Ready Encoded Feature Vector"),
          h("div", { style: { border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-sm)" } }, encBadges),
          h("p", { style: { fontSize: "0.8rem", color: "var(--ink-500)" } }, res.model_context.note)
        ),
      ].filter(Boolean);

      outputContainer.replaceChildren(...resultChildren);

      renderPredictionComparisonStrip(stripBox, res.predicted_mass_g, dist);
    }

    // Build Form Controls
    const speciesSel = h("select", { id: "pred-species", class: "select-input" }, opts.species.map((s) => h("option", { value: s, selected: s === formState.species }, s)));
    const islandSel = h("select", { id: "pred-island", class: "select-input" }, opts.island.map((s) => h("option", { value: s, selected: s === formState.island }, s)));
    const sexSel = h("select", { id: "pred-sex", class: "select-input" }, opts.sex.map((s) => h("option", { value: s, selected: s === formState.sex }, s)));

    const numericRefs = {};
    function makeNumericControl(key, label, unit) {
      const b = bounds[key];
      const rangeInput = h("input", {
        type: "range",
        class: "range-slider",
        min: b.min,
        max: b.max,
        step: b.step,
        value: formState[key],
        "aria-label": `${label} slider`,
      });
      const numInput = h("input", {
        id: `pred-${key}`,
        type: "number",
        class: "text-input mono",
        min: b.min,
        max: b.max,
        step: "any",
        value: formState[key],
        required: true,
      });
      const errEl = h("div", { class: "field-error", "aria-live": "polite" });

      function sync(val) {
        const parsed = parseFloat(val);
        if (Number.isNaN(parsed) || parsed < b.min || parsed > b.max) {
          errEl.textContent = `Enter a value between ${b.min} and ${b.max} ${unit}.`;
          return false;
        }
        errEl.textContent = "";
        formState[key] = parsed;
        rangeInput.value = parsed;
        numInput.value = parsed;
        return true;
      }

      rangeInput.addEventListener("input", (e) => sync(e.target.value));
      numInput.addEventListener("input", (e) => sync(e.target.value));
      numericRefs[key] = { rangeInput, numInput, sync, errEl };

      return h(
        "div",
        { class: "input-block" },
        h(
          "div",
          { class: "input-label-row" },
          h("label", { for: `pred-${key}`, class: "input-label" }, `${label} (${unit})`),
          h("span", { class: "input-range-hint" }, `Observed: ${b.observed_min}–${b.observed_max} ${unit}`)
        ),
        h("div", { class: "number-slider-row" }, rangeInput, numInput),
        errEl
      );
    }

    function applySpeciesPreset(sp) {
      const prof = schema.species_profiles[sp];
      if (!prof) return;
      speciesSel.value = prof.species;
      islandSel.value = prof.island;
      sexSel.value = prof.sex;
      ["bill_length_mm", "bill_depth_mm", "flipper_length_mm"].forEach((k) => numericRefs[k].sync(prof[k]));
    }

    const submitBtn = h("button", { type: "submit", class: "btn btn-primary", style: { width: "100%" } }, "Predict Body Mass");

    async function submitPrediction() {
      const valid = ["bill_length_mm", "bill_depth_mm", "flipper_length_mm"].every((k) => numericRefs[k].sync(numericRefs[k].numInput.value));
      if (!valid) return;

      const payload = {
        species: speciesSel.value,
        island: islandSel.value,
        sex: sexSel.value,
        bill_length_mm: parseFloat(numericRefs.bill_length_mm.numInput.value),
        bill_depth_mm: parseFloat(numericRefs.bill_depth_mm.numInput.value),
        flipper_length_mm: parseFloat(numericRefs.flipper_length_mm.numInput.value),
      };
      appState.lastPredictionInputs = payload;
      submitBtn.disabled = true;
      renderOutputPanel("loading");
      try {
        const res = await api.predict(payload);
        appState.lastPrediction = res;
        renderOutputPanel("success", res);
      } catch (err) {
        renderOutputPanel("error", err.message);
      } finally {
        submitBtn.disabled = false;
      }
    }

    const formPanel = h(
      "form",
      {
        class: "panel panel-pad",
        onSubmit: (e) => {
          e.preventDefault();
          submitPrediction();
        },
      },
      h(
        "div",
        { class: "form-section" },
        h("div", { class: "form-section-title" }, "Typical Species Presets (Real Medians)"),
        h(
          "div",
          { class: "preset-row" },
          opts.species.map((sp) =>
            h(
              "button",
              {
                type: "button",
                class: "btn btn-secondary btn-sm",
                onClick: () => applySpeciesPreset(sp),
              },
              sp
            )
          )
        )
      ),
      h(
        "div",
        { class: "form-section" },
        h("div", { class: "form-section-title" }, "1 · Categorical Characteristics"),
        h(
          "div",
          { class: "field-grid" },
          h("div", { class: "field-inline" }, h("label", { for: "pred-species" }, "Species"), speciesSel),
          h("div", { class: "field-inline" }, h("label", { for: "pred-island" }, "Island"), islandSel),
          h("div", { class: "field-inline" }, h("label", { for: "pred-sex" }, "Sex"), sexSel)
        )
      ),
      h(
        "div",
        { class: "form-section" },
        h("div", { class: "form-section-title" }, "2 · Morphometric Field Measurements"),
        h(
          "div",
          { class: "field-stack" },
          makeNumericControl("bill_length_mm", "Bill Length", "mm"),
          makeNumericControl("bill_depth_mm", "Bill Depth", "mm"),
          makeNumericControl("flipper_length_mm", "Flipper Length", "mm")
        )
      ),
      h("div", { class: "form-section" }, submitBtn)
    );

    const layout = h("div", { class: "prediction-layout" }, formPanel, outputContainer);
    root.replaceChildren(head, layout);

    if (appState.lastPrediction) {
      renderOutputPanel("success", appState.lastPrediction);
    } else {
      renderOutputPanel("idle");
    }
  } catch (err) {
    renderErrorBox(root, err.message, () => renderPredictionView(root));
  }
}

/* ---------- 5. MODEL PERFORMANCE VIEW ---------- */
async function renderPerformanceView(root) {
  renderLoading(root, "Computing test diagnostics and correlation matrices...");
  try {
    const data = appState.cache.performance || (await api.getPerformance());
    appState.cache.performance = data;
    const m = data.metrics;
    const leg = data.legacy_baseline;

    const head = h(
      "div",
      { class: "page-head" },
      h(
        "div",
        {},
        h("h1", { class: "page-title" }, "Model Performance & Diagnostics"),
        h("p", { class: "page-lead" }, `Evaluated on ${m.n_test} held-out test penguins (80/20 split, random_state=42) using the leakage-free Linear Regression pipeline.`)
      ),
      h("a", { href: "/api/export/predictions.csv", class: "btn btn-secondary", download: "penguin_test_predictions.csv" }, "Export Test Predictions CSV")
    );

    const strip = h(
      "section",
      { class: "telemetry-strip" },
      h("div", { class: "telemetry-cell telemetry-cell--highlight" }, h("span", { class: "telemetry-label" }, "Test R²"), h("span", { class: "telemetry-val" }, m.r2.toFixed(3)), h("span", { class: "telemetry-sub" }, "Variance explained")),
      h("div", { class: "telemetry-cell telemetry-cell--highlight" }, h("span", { class: "telemetry-label" }, "MAE"), h("span", { class: "telemetry-val" }, `${fmt(m.mae, 2)} g`), h("span", { class: "telemetry-sub" }, "Mean absolute error")),
      h("div", { class: "telemetry-cell telemetry-cell--highlight" }, h("span", { class: "telemetry-label" }, "RMSE"), h("span", { class: "telemetry-val" }, `${fmt(m.rmse, 2)} g`), h("span", { class: "telemetry-sub" }, "Penalizes large errors")),
      h("div", { class: "telemetry-cell" }, h("span", { class: "telemetry-label" }, "MSE"), h("span", { class: "telemetry-val", style: { fontSize: "1.2rem", marginTop: "4px" } }, fmt(m.mse, 0)), h("span", { class: "telemetry-sub" }, "g²")),
      h("div", { class: "telemetry-cell" }, h("span", { class: "telemetry-label" }, "Residual Std"), h("span", { class: "telemetry-val" }, `${fmt(data.residual_summary.std, 1)} g`), h("span", { class: "telemetry-sub" }, `Mean bias ${fmt(data.residual_summary.mean, 1)} g`)),
      h("div", { class: "telemetry-cell" }, h("span", { class: "telemetry-label" }, "Pre-Split Baseline"), h("span", { class: "telemetry-val", style: { fontSize: "1.15rem", marginTop: "4px" } }, `R² ${leg.r2.toFixed(3)}`), h("span", { class: "telemetry-sub" }, `MAE ${fmt(leg.mae, 1)}g · RMSE ${fmt(leg.rmse, 1)}g`))
    );

    const avpBox = h("div", { class: "chart-wrap" });
    const rvpBox = h("div", { class: "chart-wrap" });
    const resHistBox = h("div", { class: "chart-wrap" });
    const corrBox = h("div", { class: "chart-wrap" });
    const corrSubtitle = h("p", { class: "panel-subtitle" }, "");

    function updateCorrPanel(mode) {
      appState.corrMode = mode;
      document.querySelectorAll(".corr-seg-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.mode === mode));
      const obj = mode === "physical" ? data.correlation_physical : data.correlation_encoded_train;
      corrSubtitle.textContent = `${obj.note} Correlation measures linear co-variation and does not imply causation.`;
      renderCorrelationHeatmap(corrBox, obj);
    }

    const row1 = h(
      "section",
      { class: "grid-2" },
      h(
        "div",
        { class: "panel panel-pad" },
        h("div", { class: "panel-head" }, h("div", {}, h("h2", { class: "panel-title" }, "Actual vs. Predicted Body Mass"), h("p", { class: "panel-subtitle" }, "Points near the dashed y = x diagonal indicate accurate test predictions"))),
        avpBox,
        buildSpeciesLegend()
      ),
      h(
        "div",
        { class: "panel panel-pad" },
        h("div", { class: "panel-head" }, h("div", {}, h("h2", { class: "panel-title" }, "Residuals vs. Predicted Values"), h("p", { class: "panel-subtitle" }, "Residual = Actual − Predicted (g). Random scatter around 0 g supports linear assumptions"))),
        rvpBox,
        buildSpeciesLegend()
      )
    );

    const row2 = h(
      "section",
      { class: "grid-2" },
      h(
        "div",
        { class: "panel panel-pad stack-md" },
        h("div", { class: "panel-head", style: { marginBottom: 0 } }, h("div", {}, h("h2", { class: "panel-title" }, "Residual Error Distribution"), h("p", { class: "panel-subtitle" }, `Range ${data.residual_summary.min} g to +${data.residual_summary.max} g`))),
        resHistBox,
        h("div", { class: "callout" }, `RMSE (${fmt(m.rmse, 2)} g) exceeds MAE (${fmt(m.mae, 2)} g) because RMSE squares errors before averaging, weighting occasional larger biological deviations more heavily.`)
      ),
      h(
        "div",
        { class: "panel panel-pad stack-md" },
        h(
          "div",
          { class: "panel-head", style: { marginBottom: 0 } },
          h("div", {}, h("h2", { class: "panel-title" }, "Feature Correlation Matrix"), corrSubtitle),
          h(
            "div",
            { class: "segmented" },
            h("button", { type: "button", "data-mode": "physical", class: `seg-btn corr-seg-btn ${appState.corrMode === "physical" ? "is-active" : ""}`, onClick: () => updateCorrPanel("physical") }, "Physical"),
            h("button", { type: "button", "data-mode": "encoded", class: `seg-btn corr-seg-btn ${appState.corrMode === "encoded" ? "is-active" : ""}`, onClick: () => updateCorrPanel("encoded") }, "Encoded Train")
          )
        ),
        corrBox
      )
    );

    // Coefficients + Per-Species Errors
    const coefPanel = h(
      "section",
      { class: "grid-2" },
      h(
        "div",
        { class: "panel panel-pad" },
        h("div", { class: "panel-head" }, h("div", {}, h("h2", { class: "panel-title" }, "Linear Regression Coefficients"), h("p", { class: "panel-subtitle" }, `Intercept = ${fmt(data.intercept, 2)} g (reference: Adelie · Biscoe · FEMALE)`))),
        h(
          "div",
          { class: "table-scroll" },
          h(
            "table",
            { class: "data-table" },
            h("thead", {}, h("tr", {}, h("th", {}, "Feature"), h("th", {}, "Weight"), h("th", {}, "Interpretation"))),
            h(
              "tbody",
              {},
              data.coefficients.map((c) =>
                h("tr", {}, h("td", { class: "mono", style: { fontWeight: 600 } }, c.feature), h("td", { class: "mono", style: { fontWeight: 700, color: c.coefficient >= 0 ? "var(--status-clean)" : "var(--status-raw)" } }, `${c.coefficient >= 0 ? "+" : ""}${fmt(c.coefficient, 2)}`), h("td", {}, c.unit_note))
              )
            )
          )
        )
      ),
      h(
        "div",
        { class: "panel panel-pad stack-md" },
        h("div", { class: "panel-head", style: { marginBottom: 0 } }, h("div", {}, h("h2", { class: "panel-title" }, "Per-Species Test Error & Limitations"), h("p", { class: "panel-subtitle" }, "Error breakdown across the 69 held-out test penguins"))),
        h(
          "div",
          { class: "table-scroll" },
          h(
            "table",
            { class: "data-table" },
            h("thead", {}, h("tr", {}, h("th", {}, "Species"), h("th", {}, "Test n"), h("th", {}, "MAE (g)"), h("th", {}, "RMSE (g)"), h("th", {}, "Mean Bias (g)"))),
            h(
              "tbody",
              {},
              data.species_error.map((se) =>
                h("tr", {}, h("td", {}, speciesBadge(se.species)), h("td", { class: "tabular" }, se.count), h("td", { class: "mono" }, fmt(se.mae, 2)), h("td", { class: "mono" }, fmt(se.rmse, 2)), h("td", { class: "mono" }, `${se.mean_bias >= 0 ? "+" : ""}${fmt(se.mean_bias, 2)}`))
              )
            )
          )
        ),
        h("div", { class: "callout callout--info" }, h("strong", {}, "Model Limitations: "), "Ordinary Least Squares assumes additive linear effects without interaction terms (e.g., species × flipper slope), omits unobserved seasonal/foraging factors, and can extrapolate unrealistically outside observed physical bounds.")
      )
    );

    // Test Predictions Table
    const testTablePanel = h(
      "section",
      { class: "panel panel-pad" },
      h("div", { class: "panel-head" }, h("div", {}, h("h2", { class: "panel-title" }, `Held-Out Test Predictions (${data.test_predictions.length} Records)`), h("p", { class: "panel-subtitle" }, "Sorted by test split index"))),
      h(
        "div",
        { class: "table-scroll table-scroll--tall" },
        h(
          "table",
          { class: "data-table" },
          h("thead", {}, h("tr", {}, h("th", {}, "Row"), h("th", {}, "Species"), h("th", {}, "Island"), h("th", {}, "Sex"), h("th", {}, "Actual (g)"), h("th", {}, "Predicted (g)"), h("th", {}, "Residual (g)"))),
          h(
            "tbody",
            {},
            data.test_predictions.map((r) =>
              h(
                "tr",
                {},
                h("td", { class: "mono" }, `#${r.row_index}`),
                h("td", {}, speciesBadge(r.species)),
                h("td", {}, r.island),
                h("td", {}, r.sex || "Missing→mode"),
                h("td", { class: "mono" }, fmt(r.actual_g, 1)),
                h("td", { class: "mono" }, fmt(r.predicted_g, 1)),
                h("td", { class: "mono", style: { color: Math.abs(r.residual_g) > m.rmse ? "var(--status-raw)" : "var(--ink-800)", fontWeight: 600 } }, `${r.residual_g >= 0 ? "+" : ""}${fmt(r.residual_g, 1)}`)
              )
            )
          )
        )
      )
    );

    root.replaceChildren(h("div", { class: "stack-lg" }, head, strip, row1, row2, coefPanel, testTablePanel));

    renderScatterChart(
      avpBox,
      data.test_predictions.map((p) => ({ ...p, x: p.actual_g, y: p.predicted_g })),
      {
        xLabel: "Actual Body Mass (g)",
        yLabel: "Predicted Body Mass (g)",
        referenceLine: "identity",
        ariaLabel: "Actual versus predicted body mass scatter plot.",
        tooltipFormatter: (p) => [
          `Row #${p.row_index} · ${p.species} (${p.island})`,
          `Actual: ${fmt(p.actual_g)} g`,
          `Predicted: ${fmt(p.predicted_g)} g`,
          `Residual: ${p.residual_g >= 0 ? "+" : ""}${fmt(p.residual_g, 1)} g`,
        ],
      }
    );

    renderScatterChart(
      rvpBox,
      data.test_predictions.map((p) => ({ ...p, x: p.predicted_g, y: p.residual_g })),
      {
        xLabel: "Predicted Body Mass (g)",
        yLabel: "Residual = Actual − Predicted (g)",
        referenceLine: "zero",
        ariaLabel: "Residuals versus predicted body mass scatter plot.",
        tooltipFormatter: (p) => [
          `Row #${p.row_index} · ${p.species}`,
          `Predicted: ${fmt(p.predicted_g)} g`,
          `Actual: ${fmt(p.actual_g)} g`,
          `Residual: ${p.residual_g >= 0 ? "+" : ""}${fmt(p.residual_g, 1)} g`,
        ],
      }
    );

    renderResidualHistogram(resHistBox, data.residual_histogram);
    updateCorrPanel(appState.corrMode);
  } catch (err) {
    renderErrorBox(root, err.message, () => renderPerformanceView(root));
  }
}

/* ---------- Bootstrap & Global Events ---------- */
let specimenController = null;

function showSpecimenChamber() {
  const chamber = document.getElementById("specimen-chamber");
  const shell = document.querySelector(".app-shell");
  const mobileBar = document.querySelector(".mobile-topbar");
  closeMobileMenu();
  chamber?.classList.remove("is-hidden");
  shell?.classList.add("is-hidden");
  mobileBar?.classList.add("is-hidden");
  if (window.location.hash !== "#specimen" && window.location.hash !== "") {
    history.replaceState(null, "", "#specimen");
  }
  snowController.resizeAll();
}

function enterDashboard(targetRoute = "overview") {
  const chamber = document.getElementById("specimen-chamber");
  const shell = document.querySelector(".app-shell");
  const mobileBar = document.querySelector(".mobile-topbar");
  chamber?.classList.add("is-hidden");
  shell?.classList.remove("is-hidden");
  mobileBar?.classList.remove("is-hidden");
  navigateTo(targetRoute);
  snowController.resizeAll();
}

async function hydrateSpecimenContext() {
  try {
    const [overview, schema] = await Promise.all([
      appState.cache.overview || api.getOverview(),
      appState.cache.predictionSchema || api.getPredictionSchema(),
    ]);
    appState.cache.overview = overview;
    appState.cache.predictionSchema = schema;
    specimenController?.updateDatasetContext(overview, schema);
  } catch {
    // Non-blocking: specimen chamber retains accurate default dataset descriptors if offline/loading
  }
}

function invalidateCaches() {
  appState.cache = {};
  appState.lastPrediction = null;
  appState.lastPredictionInputs = null;
}

function initShell() {
  snowController.init();
  specimenController = new LivingSpecimenController({
    onEnterStudio: () => enterDashboard("overview"),
    onJumpToPredict: () => enterDashboard("prediction"),
  });
  specimenController.mount(document.getElementById("specimen-mount"));

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.route));
  });

  document.getElementById("revisit-specimen-btn")?.addEventListener("click", () => {
    hydrateSpecimenContext();
    showSpecimenChamber();
  });

  const mobileBtn = document.getElementById("mobile-menu-btn");
  const rail = document.getElementById("nav-rail");
  const backdrop = document.getElementById("rail-backdrop");

  mobileBtn?.addEventListener("click", () => {
    const isOpen = rail?.classList.toggle("is-open");
    backdrop?.classList.toggle("is-open", isOpen);
    mobileBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  });
  backdrop?.addEventListener("click", closeMobileMenu);

  // CSV upload & reset
  const uploadInput = document.getElementById("csv-upload-input");
  const uploadBtn = document.getElementById("upload-csv-btn");
  const resetBtn = document.getElementById("reset-csv-btn");
  const feedback = document.getElementById("upload-feedback");

  uploadBtn?.addEventListener("click", () => uploadInput?.click());
  uploadInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    uploadBtn.disabled = true;
    feedback.textContent = "Uploading & retraining...";
    try {
      const res = await api.uploadDataset(file);
      invalidateCaches();
      updateRailDatasetInfo(res.dataset_name, res.rows, 7);
      feedback.textContent = `Loaded ${res.dataset_name} (R² ${res.metrics.r2.toFixed(3)})`;
      await renderCurrentRoute();
      hydrateSpecimenContext();
    } catch (err) {
      feedback.textContent = `Upload failed: ${err.message}`;
    } finally {
      uploadBtn.disabled = false;
      uploadInput.value = "";
    }
  });

  resetBtn?.addEventListener("click", async () => {
    resetBtn.disabled = true;
    feedback.textContent = "Restoring default dataset...";
    try {
      const res = await api.resetDataset();
      invalidateCaches();
      updateRailDatasetInfo(res.dataset_name, res.rows, 7);
      feedback.textContent = `Active: ${res.dataset_name}`;
      await renderCurrentRoute();
      hydrateSpecimenContext();
    } catch (err) {
      feedback.textContent = `Reset failed: ${err.message}`;
    } finally {
      resetBtn.disabled = false;
    }
  });

  const hashRoute = window.location.hash.replace("#", "");
  if (ROUTES[hashRoute]) {
    enterDashboard(hashRoute);
  } else {
    showSpecimenChamber();
    hydrateSpecimenContext();
  }
}

document.addEventListener("DOMContentLoaded", initShell);
