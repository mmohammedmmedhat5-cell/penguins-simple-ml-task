/* Bespoke Offline Scientific SVG Charting Engine — Penguin ML Studio */

export const SPECIES_COLORS = {
  Adelie: "#1d4ed8",
  Gentoo: "#0d9488",
  Chinstrap: "#d97706",
  Missing: "#94a3b8",
};

export const STATE_COLORS = {
  raw: "#d97706",
  cleaned: "#0e7490",
};

export const FEATURE_META = {
  bill_length_mm: { label: "Bill Length", unit: "mm" },
  bill_depth_mm: { label: "Bill Depth", unit: "mm" },
  flipper_length_mm: { label: "Flipper Length", unit: "mm" },
  body_mass_g: { label: "Body Mass", unit: "g" },
};

const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) {
      node.setAttribute(k, String(v));
    }
  }
  if (text !== null) {
    node.textContent = String(text);
  }
  return node;
}

function niceTicks(minVal, maxVal, targetCount = 5) {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
  if (minVal === maxVal) {
    const pad = minVal === 0 ? 1 : Math.abs(minVal) * 0.1;
    minVal -= pad;
    maxVal += pad;
  }
  const span = maxVal - minVal;
  const roughStep = span / Math.max(1, targetCount - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  let step;
  if (norm <= 1.2) step = 1 * mag;
  else if (norm <= 2.2) step = 2 * mag;
  else if (norm <= 5.2) step = 5 * mag;
  else step = 10 * mag;

  const start = Math.floor(minVal / step) * step;
  const end = Math.ceil(maxVal / step) * step;
  const ticks = [];
  for (let v = start; v <= end + step * 0.001; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return ticks;
}

function fmtNum(v, decimals = 0) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return Number(v).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/* Shared Floating Tooltip */
let tooltipEl = null;

function ensureTooltip() {
  if (!tooltipEl) {
    tooltipEl = document.createElement("div");
    tooltipEl.className = "chart-tooltip";
    tooltipEl.setAttribute("role", "status");
    tooltipEl.setAttribute("aria-live", "polite");
    document.body.appendChild(tooltipEl);
  }
  return tooltipEl;
}

function showTooltip(evt, lines) {
  const tip = ensureTooltip();
  tip.replaceChildren();
  lines.forEach((line, idx) => {
    const div = document.createElement("div");
    if (idx === 0) {
      div.style.fontWeight = "700";
      div.style.marginBottom = "2px";
      div.style.color = "#a5f3fc";
    }
    div.textContent = line;
    tip.appendChild(div);
  });
  tip.classList.add("is-visible");
  positionTooltip(evt);
}

function positionTooltip(evt) {
  if (!tooltipEl) return;
  const pad = 14;
  const rect = tooltipEl.getBoundingClientRect();
  let left = evt.clientX + pad;
  let top = evt.clientY + pad;
  if (left + rect.width > window.innerWidth - 10) {
    left = evt.clientX - rect.width - pad;
  }
  if (top + rect.height > window.innerHeight - 10) {
    top = evt.clientY - rect.height - pad;
  }
  tooltipEl.style.left = `${Math.max(8, left)}px`;
  tooltipEl.style.top = `${Math.max(8, top)}px`;
}

function hideTooltip() {
  if (tooltipEl) {
    tooltipEl.classList.remove("is-visible");
  }
}

function attachHover(node, getLines) {
  node.style.cursor = "crosshair";
  node.addEventListener("mouseenter", (evt) => showTooltip(evt, getLines()));
  node.addEventListener("mousemove", (evt) => positionTooltip(evt));
  node.addEventListener("mouseleave", hideTooltip);
}

function renderEmptyChart(container, message) {
  container.replaceChildren();
  const box = document.createElement("div");
  box.className = "empty-state";
  box.textContent = message;
  container.appendChild(box);
}

function drawSpeciesMarker(parent, species, cx, cy, size = 4.3, fillOpacity = 0.85, stroke = "#ffffff") {
  const color = SPECIES_COLORS[species] || SPECIES_COLORS.Missing;
  if (species === "Gentoo") {
    const r = size * 1.15;
    const pts = `${cx},${cy - r} ${cx - r},${cy + r * 0.85} ${cx + r},${cy + r * 0.85}`;
    const node = el("polygon", {
      points: pts,
      fill: color,
      "fill-opacity": fillOpacity,
      stroke,
      "stroke-width": 1.1,
    });
    parent.appendChild(node);
    return node;
  }
  if (species === "Chinstrap") {
    const r = size * 1.15;
    const pts = `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`;
    const node = el("polygon", {
      points: pts,
      fill: color,
      "fill-opacity": fillOpacity,
      stroke,
      "stroke-width": 1.1,
    });
    parent.appendChild(node);
    return node;
  }
  const node = el("circle", {
    cx,
    cy,
    r: size,
    fill: color,
    "fill-opacity": fillOpacity,
    stroke,
    "stroke-width": 1.1,
  });
  parent.appendChild(node);
  return node;
}

export function buildSpeciesLegend(speciesList = ["Adelie", "Gentoo", "Chinstrap"]) {
  const wrap = document.createElement("div");
  wrap.className = "chart-legend";
  for (const sp of speciesList) {
    const item = document.createElement("span");
    item.className = "legend-item";
    const svg = el("svg", { width: 14, height: 14, viewBox: "0 0 14 14", "aria-hidden": "true" });
    drawSpeciesMarker(svg, sp, 7, 7, 4.5, 0.95, "#ffffff");
    const txt = document.createElement("span");
    txt.textContent = sp;
    item.append(svg, txt);
    wrap.appendChild(item);
  }
  return wrap;
}

/* 1. Hero Morphometric Specimen + Preview */
export function renderHeroSpecimen(container, overviewData) {
  container.replaceChildren();
  const w = 520;
  const h = 300;
  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "specimen-svg",
    role: "img",
    "aria-label": "Palmer penguin morphometric anatomical diagram showing bill length, bill depth, flipper length, and body mass target.",
  });

  // Subtle polar coordinate grid backdrop
  const grid = el("g", { opacity: "0.22" });
  for (let x = 20; x < w; x += 40) {
    grid.appendChild(el("line", { x1: x, y1: 12, x2: x, y2: h - 12, stroke: "#60a5fa", "stroke-width": 0.6, "stroke-dasharray": "2 4" }));
  }
  for (let y = 20; y < h; y += 40) {
    grid.appendChild(el("line", { x1: 12, y1: y, x2: w - 12, y2: y, stroke: "#60a5fa", "stroke-width": 0.6, "stroke-dasharray": "2 4" }));
  }
  svg.appendChild(grid);

  // Stylized scientific penguin silhouette (refined vector anatomy)
  const penguin = el("g", { transform: "translate(32, 18)" });
  // Body outer silhouette
  penguin.appendChild(el("path", {
    d: "M128,44 C146,24 174,26 184,48 C192,66 184,82 184,96 C198,128 202,174 190,214 C182,238 164,250 140,250 C116,250 98,236 94,210 C88,176 92,134 106,96 C108,76 112,58 128,44 Z",
    fill: "#0b192c",
    stroke: "#7dd3fc",
    "stroke-width": 1.6,
  }));
  // White chest contour
  penguin.appendChild(el("path", {
    d: "M142,88 C162,92 174,124 174,174 C174,216 158,240 138,240 C120,240 112,216 114,174 C116,132 124,90 142,88 Z",
    fill: "#e2edf8",
    opacity: "0.92",
  }));
  // Flipper
  penguin.appendChild(el("path", {
    d: "M110,114 C84,136 74,176 80,206 C84,218 96,216 106,196 C116,174 120,140 116,118 Z",
    fill: "#153254",
    stroke: "#38bdf8",
    "stroke-width": 1.4,
  }));
  // Beak
  penguin.appendChild(el("path", {
    d: "M180,50 L232,62 L182,70 Z",
    fill: "#f59e0b",
    stroke: "#fde68a",
    "stroke-width": 1.1,
  }));
  // Eye
  penguin.appendChild(el("circle", { cx: 168, cy: 52, r: 3.3, fill: "#ffffff" }));
  penguin.appendChild(el("circle", { cx: 168.5, cy: 52, r: 1.6, fill: "#0b192c" }));
  // Feet
  penguin.appendChild(el("path", {
    d: "M120,248 L112,262 L134,262 M154,248 L158,262 L178,262",
    fill: "none",
    stroke: "#fbbf24",
    "stroke-width": 2.4,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  }));
  svg.appendChild(penguin);

  // Scientific Dimension Callouts
  const callouts = [
    { x1: 214, y1: 68, x2: 286, y2: 46, label: "bill_length_mm", desc: "Culmen length (32.1–59.6 mm)" },
    { x1: 216, y1: 86, x2: 286, y2: 102, label: "bill_depth_mm", desc: "Culmen depth (13.1–21.5 mm)" },
    { x1: 120, y1: 178, x2: 286, y2: 170, label: "flipper_length_mm", desc: "Flipper span (172–231 mm)" },
    { x1: 176, y1: 222, x2: 286, y2: 236, label: "body_mass_g [TARGET]", desc: "Observed 2,700–6,300 g", accent: true },
  ];

  for (const c of callouts) {
    svg.appendChild(el("line", {
      x1: c.x1,
      y1: c.y1,
      x2: c.x2 - 6,
      y2: c.y2,
      stroke: c.accent ? "#22d3ee" : "#93c5fd",
      "stroke-width": 1.2,
      "stroke-dasharray": "3 3",
    }));
    svg.appendChild(el("circle", { cx: c.x1, cy: c.y1, r: 3.5, fill: c.accent ? "#22d3ee" : "#bae6fd" }));
    svg.appendChild(el("rect", {
      x: c.x2,
      y: c.y2 - 18,
      width: 214,
      height: 36,
      rx: 6,
      fill: c.accent ? "rgba(14, 116, 144, 0.35)" : "rgba(15, 35, 62, 0.78)",
      stroke: c.accent ? "#22d3ee" : "rgba(147, 197, 253, 0.35)",
      "stroke-width": 1,
    }));
    svg.appendChild(el("text", {
      x: c.x2 + 10,
      y: c.y2 - 2,
      fill: c.accent ? "#67e8f9" : "#ffffff",
      "font-family": "var(--font-mono)",
      "font-size": 11,
      "font-weight": 700,
    }, c.label));
    svg.appendChild(el("text", {
      x: c.x2 + 10,
      y: c.y2 + 12,
      fill: "#cbdcf0",
      "font-family": "var(--font-sans)",
      "font-size": 10.5,
    }, c.desc));
  }

  container.appendChild(svg);

  // Add compact species bar summary below SVG inside hero visual
  const summary = overviewData?.species_summary || [];
  if (summary.length) {
    const strip = document.createElement("div");
    strip.className = "hero-species-strip";
    for (const s of summary) {
      const cell = document.createElement("div");
      cell.style.background = "rgba(255,255,255,0.06)";
      cell.style.border = "1px solid rgba(186,212,238,0.16)";
      cell.style.borderRadius = "8px";
      cell.style.padding = "8px 10px";
      const top = document.createElement("div");
      top.style.display = "flex";
      top.style.alignItems = "center";
      top.style.justifyContent = "space-between";
      top.style.gap = "6px";
      top.style.fontSize = "0.78rem";
      top.style.fontWeight = "700";
      top.style.color = "#ffffff";
      const nameSpan = document.createElement("span");
      nameSpan.textContent = s.species;
      const dot = document.createElement("span");
      dot.style.width = "8px";
      dot.style.height = "8px";
      dot.style.flexShrink = "0";
      dot.style.borderRadius = "50%";
      dot.style.background = SPECIES_COLORS[s.species] || "#94a3b8";
      top.append(nameSpan, dot);

      const val = document.createElement("div");
      val.className = "mono";
      val.style.fontSize = "0.78rem";
      val.style.color = "#bae6fd";
      val.style.marginTop = "3px";
      val.textContent = `n=${s.count} · med ${fmtNum(s.mass_median)} g`;
      cell.append(top, val);
      strip.appendChild(cell);
    }
    container.appendChild(strip);
  }
}

/* 2. Overview Species Body-Mass Range & Count Chart */
export function renderSpeciesOverviewChart(container, speciesSummary) {
  if (!speciesSummary || !speciesSummary.length) {
    renderEmptyChart(container, "No species distribution data available.");
    return;
  }
  container.replaceChildren();
  const w = 640;
  const h = 250;
  const m = { top: 20, right: 28, bottom: 44, left: 96 };
  const pw = w - m.left - m.right;
  const ph = h - m.top - m.bottom;

  const minMass = Math.min(...speciesSummary.map((s) => s.mass_min ?? 2500));
  const maxMass = Math.max(...speciesSummary.map((s) => s.mass_max ?? 6500));
  const ticks = niceTicks(minMass - 200, maxMass + 200, 6);
  const xMin = ticks[0];
  const xMax = ticks[ticks.length - 1];
  const xScale = (v) => m.left + ((v - xMin) / (xMax - xMin)) * pw;

  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "chart-svg",
    role: "img",
    "aria-label": "Body mass distribution (min, IQR, median, max) by penguin species in grams.",
  });

  // Gridlines & X ticks
  for (const t of ticks) {
    const x = xScale(t);
    svg.appendChild(el("line", { x1: x, y1: m.top, x2: x, y2: h - m.bottom, stroke: "#c9daeb", "stroke-dasharray": "3 3" }));
    svg.appendChild(el("text", { x, y: h - m.bottom + 18, "text-anchor": "middle", fill: "#3b4f66", "font-size": 11, "font-family": "var(--font-mono)" }, fmtNum(t)));
  }
  svg.appendChild(el("text", { x: m.left + pw / 2, y: h - 6, "text-anchor": "middle", fill: "#334155", "font-size": 11.5, "font-weight": 600 }, "Observed Body Mass (g)"));

  const rowH = ph / speciesSummary.length;
  speciesSummary.forEach((s, i) => {
    const cy = m.top + rowH * (i + 0.5);
    const color = SPECIES_COLORS[s.species] || "#64748b";

    svg.appendChild(el("text", { x: m.left - 12, y: cy + 4, "text-anchor": "end", fill: "#0f172a", "font-size": 12.5, "font-weight": 700 }, s.species));
    svg.appendChild(el("text", { x: m.left - 12, y: cy + 17, "text-anchor": "end", fill: "#64748b", "font-size": 10.5, "font-family": "var(--font-mono)" }, `n=${s.count} (${s.pct}%)`));

    const xMinP = xScale(s.mass_min);
    const xQ1 = xScale(s.mass_q25);
    const xMed = xScale(s.mass_median);
    const xQ3 = xScale(s.mass_q75);
    const xMaxP = xScale(s.mass_max);

    const g = el("g");
    // Whisker line
    g.appendChild(el("line", { x1: xMinP, y1: cy, x2: xMaxP, y2: cy, stroke: color, "stroke-width": 2 }));
    g.appendChild(el("line", { x1: xMinP, y1: cy - 7, x2: xMinP, y2: cy + 7, stroke: color, "stroke-width": 2 }));
    g.appendChild(el("line", { x1: xMaxP, y1: cy - 7, x2: xMaxP, y2: cy + 7, stroke: color, "stroke-width": 2 }));
    // IQR Box
    g.appendChild(el("rect", {
      x: xQ1,
      y: cy - 13,
      width: Math.max(4, xQ3 - xQ1),
      height: 26,
      rx: 4,
      fill: color,
      "fill-opacity": 0.22,
      stroke: color,
      "stroke-width": 2,
    }));
    // Median line
    g.appendChild(el("line", { x1: xMed, y1: cy - 14, x2: xMed, y2: cy + 14, stroke: "#0b192c", "stroke-width": 2.6 }));

    // Invisible wide hit area for crisp hover
    const hit = el("rect", { x: xMinP - 6, y: cy - 20, width: Math.max(20, xMaxP - xMinP + 12), height: 40, fill: "transparent" });
    attachHover(hit, () => [
      `${s.species} (n = ${s.count})`,
      `Median: ${fmtNum(s.mass_median)} g · Mean: ${fmtNum(s.mass_mean, 1)} g`,
      `IQR: ${fmtNum(s.mass_q25)} – ${fmtNum(s.mass_q75)} g`,
      `Range: ${fmtNum(s.mass_min)} – ${fmtNum(s.mass_max)} g`,
    ]);
    g.appendChild(hit);
    svg.appendChild(g);
  });

  container.appendChild(svg);
}

/* 3. Missing Values Before vs After Cleaning Chart */
export function renderMissingComparisonChart(container, missingByColumn) {
  if (!missingByColumn || !missingByColumn.length) {
    renderEmptyChart(container, "No columns to display.");
    return;
  }
  container.replaceChildren();
  const w = 580;
  const h = 285;
  const m = { top: 18, right: 34, bottom: 42, left: 148 };
  const pw = w - m.left - m.right;
  const ph = h - m.top - m.bottom;

  const maxMiss = Math.max(1, ...missingByColumn.map((d) => Math.max(d.raw_missing, d.cleaned_missing)));
  const ticks = niceTicks(0, Math.max(maxMiss, 4), 5);
  const xMax = ticks[ticks.length - 1];
  const xScale = (v) => m.left + (v / xMax) * pw;

  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "chart-svg",
    role: "img",
    "aria-label": "Missing value count per column before cleaning versus after cleaning.",
  });

  for (const t of ticks) {
    const x = xScale(t);
    svg.appendChild(el("line", { x1: x, y1: m.top, x2: x, y2: h - m.bottom, stroke: "#c9daeb", "stroke-dasharray": "3 3" }));
    svg.appendChild(el("text", { x, y: h - m.bottom + 17, "text-anchor": "middle", fill: "#475569", "font-size": 11, "font-family": "var(--font-mono)" }, fmtNum(t)));
  }
  svg.appendChild(el("text", { x: m.left + pw / 2, y: h - 5, "text-anchor": "middle", fill: "#334155", "font-size": 11.5, "font-weight": 600 }, "Missing Cells (count)"));

  const rowH = ph / missingByColumn.length;
  missingByColumn.forEach((d, i) => {
    const yTop = m.top + i * rowH;
    const cy = yTop + rowH / 2;

    svg.appendChild(el("text", {
      x: m.left - 10,
      y: cy + 4,
      "text-anchor": "end",
      fill: "#0f172a",
      "font-size": 11.5,
      "font-family": "var(--font-mono)",
      "font-weight": d.raw_missing > 0 ? 700 : 500,
    }, d.column));

    // Raw bar
    const rawW = Math.max(d.raw_missing > 0 ? 4 : 0, xScale(d.raw_missing) - m.left);
    svg.appendChild(el("rect", {
      x: m.left,
      y: cy - 10,
      width: rawW,
      height: 10,
      rx: 3,
      fill: STATE_COLORS.raw,
    }));

    // Cleaned bar
    const cleanW = Math.max(d.cleaned_missing > 0 ? 4 : 0, xScale(d.cleaned_missing) - m.left);
    svg.appendChild(el("rect", {
      x: m.left,
      y: cy + 2,
      width: cleanW,
      height: 10,
      rx: 3,
      fill: STATE_COLORS.cleaned,
    }));

    // Value label
    const labelX = Math.max(xScale(d.raw_missing), xScale(d.cleaned_missing)) + 8;
    const labelTxt = d.raw_missing > 0 ? `${d.raw_missing} → ${d.cleaned_missing}` : "0";
    svg.appendChild(el("text", {
      x: labelX,
      y: cy + 4,
      fill: d.raw_missing > 0 ? "#9a3412" : "#64748b",
      "font-size": 11,
      "font-family": "var(--font-mono)",
      "font-weight": d.raw_missing > 0 ? 700 : 500,
    }, labelTxt));

    const hit = el("rect", { x: m.left, y: yTop, width: pw + 24, height: rowH, fill: "transparent" });
    attachHover(hit, () => [
      `${d.column} (${d.dtype})`,
      `Before Cleaning: ${d.raw_missing} missing (${d.raw_missing_pct}%)`,
      `After Cleaning: ${d.cleaned_missing} missing (${d.cleaned_missing_pct}%)`,
      `Imputation: ${d.strategy} = ${d.fill_value}`,
    ]);
    svg.appendChild(hit);
  });

  container.appendChild(svg);
}

/* 4. Categorical Distribution Chart (Raw vs Cleaned) */
export function renderCategoricalCompareChart(container, categories, activeState, catName) {
  if (!categories || !categories.length) {
    renderEmptyChart(container, `No ${catName} records match the current filters.`);
    return;
  }
  container.replaceChildren();
  const w = 520;
  const h = 230;
  const m = { top: 18, right: 20, bottom: 48, left: 48 };
  const pw = w - m.left - m.right;
  const ph = h - m.top - m.bottom;

  const isCompare = activeState === "compare";
  const maxCount = Math.max(
    1,
    ...categories.map((c) => (isCompare ? Math.max(c.raw_count, c.cleaned_count) : activeState === "raw" ? c.raw_count : c.cleaned_count))
  );
  const ticks = niceTicks(0, maxCount, 5);
  const yMax = ticks[ticks.length - 1];
  const yScale = (v) => m.top + ph - (v / yMax) * ph;

  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "chart-svg",
    role: "img",
    "aria-label": `Categorical counts for ${catName}.`,
  });

  for (const t of ticks) {
    const y = yScale(t);
    svg.appendChild(el("line", { x1: m.left, y1: y, x2: w - m.right, y2: y, stroke: "#c9daeb", "stroke-dasharray": "3 3" }));
    svg.appendChild(el("text", { x: m.left - 8, y: y + 4, "text-anchor": "end", fill: "#475569", "font-size": 11, "font-family": "var(--font-mono)" }, fmtNum(t)));
  }

  const groupW = pw / categories.length;
  categories.forEach((c, i) => {
    const cx = m.left + groupW * (i + 0.5);
    const barColor = catName === "species"
      ? (SPECIES_COLORS[c.category] || SPECIES_COLORS.Missing)
      : c.category === "Missing"
      ? STATE_COLORS.raw
      : isCompare
      ? null
      : activeState === "raw"
      ? "#3b82f6"
      : "#0e7490";

    if (isCompare) {
      const bw = Math.min(34, groupW * 0.34);
      const yR = yScale(c.raw_count);
      const yC = yScale(c.cleaned_count);
      const rRect = el("rect", {
        x: cx - bw - 2,
        y: yR,
        width: bw,
        height: Math.max(0, m.top + ph - yR),
        rx: 3,
        fill: STATE_COLORS.raw,
      });
      const cRect = el("rect", {
        x: cx + 2,
        y: yC,
        width: bw,
        height: Math.max(0, m.top + ph - yC),
        rx: 3,
        fill: STATE_COLORS.cleaned,
      });
      svg.append(rRect, cRect);
      svg.appendChild(el("text", { x: cx - bw / 2 - 2, y: yR - 5, "text-anchor": "middle", fill: "#9a3412", "font-size": 10.5, "font-family": "var(--font-mono)" }, c.raw_count));
      svg.appendChild(el("text", { x: cx + bw / 2 + 2, y: yC - 5, "text-anchor": "middle", fill: "#115e59", "font-size": 10.5, "font-family": "var(--font-mono)" }, c.cleaned_count));
    } else {
      const val = activeState === "raw" ? c.raw_count : c.cleaned_count;
      const bw = Math.min(54, groupW * 0.56);
      const yVal = yScale(val);
      svg.appendChild(el("rect", {
        x: cx - bw / 2,
        y: yVal,
        width: bw,
        height: Math.max(0, m.top + ph - yVal),
        rx: 4,
        fill: barColor,
      }));
      svg.appendChild(el("text", { x: cx, y: yVal - 6, "text-anchor": "middle", fill: "#0f172a", "font-size": 11, "font-family": "var(--font-mono)", "font-weight": 700 }, val));
    }

    svg.appendChild(el("text", { x: cx, y: h - m.bottom + 18, "text-anchor": "middle", fill: "#1e293b", "font-size": 11.5, "font-weight": 600 }, c.category));

    const hit = el("rect", { x: m.left + i * groupW, y: m.top, width: groupW, height: ph, fill: "transparent" });
    attachHover(hit, () => [
      `${catName}: ${c.category}`,
      `Before Cleaning (Raw): ${c.raw_count}`,
      `After Cleaning: ${c.cleaned_count}`,
      `Change: ${c.delta >= 0 ? `+${c.delta}` : c.delta}`,
    ]);
    svg.appendChild(hit);
  });

  container.appendChild(svg);
}

/* 5. Histogram Chart (Consistent Bins Across Raw vs Cleaned) */
export function renderHistogramChart(container, histogramData, featureKey, activeState) {
  const bins = activeState === "raw" ? histogramData?.raw_bins : histogramData?.cleaned_bins;
  if (!bins || !bins.length || bins.every((b) => b.total === 0)) {
    renderEmptyChart(container, "No observations match the active filter selection.");
    return;
  }
  container.replaceChildren();
  const meta = FEATURE_META[featureKey] || { label: featureKey, unit: "" };
  const w = 580;
  const h = 275;
  const m = { top: 18, right: 20, bottom: 46, left: 48 };
  const pw = w - m.left - m.right;
  const ph = h - m.top - m.bottom;

  const allBins = activeState === "compare" ? [...histogramData.raw_bins, ...histogramData.cleaned_bins] : bins;
  const maxY = Math.max(1, ...allBins.map((b) => b.total));
  const yTicks = niceTicks(0, maxY, 5);
  const yMax = yTicks[yTicks.length - 1];
  const yScale = (v) => m.top + ph - (v / yMax) * ph;

  const xMin = histogramData.min;
  const xMax = histogramData.max;
  const xScale = (v) => m.left + ((v - xMin) / (xMax - xMin)) * pw;
  const xTicks = niceTicks(xMin, xMax, 6);

  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "chart-svg",
    role: "img",
    "aria-label": `Distribution histogram of ${meta.label} (${meta.unit}).`,
  });

  for (const t of yTicks) {
    const y = yScale(t);
    svg.appendChild(el("line", { x1: m.left, y1: y, x2: w - m.right, y2: y, stroke: "#c9daeb", "stroke-dasharray": "3 3" }));
    svg.appendChild(el("text", { x: m.left - 8, y: y + 4, "text-anchor": "end", fill: "#475569", "font-size": 11, "font-family": "var(--font-mono)" }, fmtNum(t)));
  }

  for (const xt of xTicks) {
    if (xt < xMin - 0.001 || xt > xMax + 0.001) continue;
    const x = xScale(xt);
    svg.appendChild(el("text", { x, y: h - m.bottom + 17, "text-anchor": "middle", fill: "#475569", "font-size": 10.5, "font-family": "var(--font-mono)" }, fmtNum(xt, featureKey === "body_mass_g" ? 0 : 1)));
  }

  svg.appendChild(el("text", { x: m.left + pw / 2, y: h - 6, "text-anchor": "middle", fill: "#334155", "font-size": 11.5, "font-weight": 600 }, `${meta.label} (${meta.unit})`));
  svg.appendChild(el("text", {
    transform: `translate(14, ${m.top + ph / 2}) rotate(-90)`,
    "text-anchor": "middle",
    fill: "#334155",
    "font-size": 11,
    "font-weight": 600,
  }, "Count"));

  const binW = pw / bins.length;
  const spOrder = histogramData.species_order || ["Adelie", "Gentoo", "Chinstrap"];

  if (activeState === "compare") {
    histogramData.raw_bins.forEach((rb, i) => {
      const cb = histogramData.cleaned_bins[i];
      const bx = m.left + i * binW;
      const bw = Math.max(2, (binW - 4) / 2);
      const yR = yScale(rb.total);
      const yC = yScale(cb.total);
      svg.appendChild(el("rect", {
        x: bx + 1.5,
        y: yR,
        width: bw,
        height: Math.max(0, m.top + ph - yR),
        fill: STATE_COLORS.raw,
        "fill-opacity": 0.85,
      }));
      svg.appendChild(el("rect", {
        x: bx + 2.5 + bw,
        y: yC,
        width: bw,
        height: Math.max(0, m.top + ph - yC),
        fill: STATE_COLORS.cleaned,
        "fill-opacity": 0.85,
      }));
      const hit = el("rect", { x: bx, y: m.top, width: binW, height: ph, fill: "transparent" });
      attachHover(hit, () => [
        `Bin ${rb.x0} – ${rb.x1} ${meta.unit}`,
        `Before Cleaning: ${rb.total} penguins`,
        `After Cleaning: ${cb.total} penguins`,
        `Delta: ${cb.total - rb.total >= 0 ? `+${cb.total - rb.total}` : cb.total - rb.total}`,
      ]);
      svg.appendChild(hit);
    });
  } else {
    bins.forEach((b, i) => {
      const bx = m.left + i * binW + 1.5;
      const bw = Math.max(3, binW - 3);
      let acc = 0;
      for (const sp of spOrder) {
        const cnt = b.by_species[sp] || 0;
        if (cnt <= 0) continue;
        const yBottom = yScale(acc);
        acc += cnt;
        const yTop = yScale(acc);
        svg.appendChild(el("rect", {
          x: bx,
          y: yTop,
          width: bw,
          height: Math.max(0, yBottom - yTop),
          fill: SPECIES_COLORS[sp] || "#64748b",
          "fill-opacity": 0.86,
          stroke: "#ffffff",
          "stroke-width": 0.6,
        }));
      }
      const hit = el("rect", { x: m.left + i * binW, y: m.top, width: binW, height: ph, fill: "transparent" });
      attachHover(hit, () => [
        `Bin ${b.x0} – ${b.x1} ${meta.unit}`,
        `Total: ${b.total} penguins`,
        ...spOrder.filter((sp) => (b.by_species[sp] || 0) > 0).map((sp) => `${sp}: ${b.by_species[sp]}`),
      ]);
      svg.appendChild(hit);
    });
  }

  container.appendChild(svg);
}

/* 6. Species Box Plot */
export function renderBoxPlotBySpecies(container, boxStats, featureKey) {
  if (!boxStats || !boxStats.length) {
    renderEmptyChart(container, "No species measurements available for box plot.");
    return;
  }
  container.replaceChildren();
  const meta = FEATURE_META[featureKey] || { label: featureKey, unit: "" };
  const w = 520;
  const h = 260;
  const m = { top: 20, right: 20, bottom: 42, left: 66 };
  const pw = w - m.left - m.right;
  const ph = h - m.top - m.bottom;

  const yMinRaw = Math.min(...boxStats.map((d) => d.min));
  const yMaxRaw = Math.max(...boxStats.map((d) => d.max));
  const yTicks = niceTicks(yMinRaw, yMaxRaw, 5);
  const yMin = yTicks[0];
  const yMax = yTicks[yTicks.length - 1];
  const yScale = (v) => m.top + ph - ((v - yMin) / (yMax - yMin)) * ph;

  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "chart-svg",
    role: "img",
    "aria-label": `Species comparison box plot for ${meta.label} in ${meta.unit}.`,
  });

  for (const t of yTicks) {
    const y = yScale(t);
    svg.appendChild(el("line", { x1: m.left, y1: y, x2: w - m.right, y2: y, stroke: "#c9daeb", "stroke-dasharray": "3 3" }));
    svg.appendChild(el("text", { x: m.left - 8, y: y + 4, "text-anchor": "end", fill: "#475569", "font-size": 11, "font-family": "var(--font-mono)" }, fmtNum(t, featureKey === "body_mass_g" ? 0 : 1)));
  }

  svg.appendChild(el("text", {
    transform: `translate(15, ${m.top + ph / 2}) rotate(-90)`,
    "text-anchor": "middle",
    fill: "#334155",
    "font-size": 11.5,
    "font-weight": 600,
  }, `${meta.label} (${meta.unit})`));

  const colW = pw / boxStats.length;
  boxStats.forEach((d, i) => {
    const cx = m.left + colW * (i + 0.5);
    const color = SPECIES_COLORS[d.species] || "#64748b";
    const yMinP = yScale(d.min);
    const yQ1 = yScale(d.q1);
    const yMed = yScale(d.median);
    const yQ3 = yScale(d.q3);
    const yMaxP = yScale(d.max);
    const yMean = yScale(d.mean);
    const bw = Math.min(48, colW * 0.44);

    // Whiskers
    svg.appendChild(el("line", { x1: cx, y1: yMaxP, x2: cx, y2: yMinP, stroke: color, "stroke-width": 1.8 }));
    svg.appendChild(el("line", { x1: cx - 10, y1: yMaxP, x2: cx + 10, y2: yMaxP, stroke: color, "stroke-width": 1.8 }));
    svg.appendChild(el("line", { x1: cx - 10, y1: yMinP, x2: cx + 10, y2: yMinP, stroke: color, "stroke-width": 1.8 }));

    // IQR box
    svg.appendChild(el("rect", {
      x: cx - bw / 2,
      y: yQ3,
      width: bw,
      height: Math.max(3, yQ1 - yQ3),
      rx: 4,
      fill: color,
      "fill-opacity": 0.22,
      stroke: color,
      "stroke-width": 2,
    }));

    // Median line
    svg.appendChild(el("line", { x1: cx - bw / 2, y1: yMed, x2: cx + bw / 2, y2: yMed, stroke: "#0b192c", "stroke-width": 2.4 }));

    // Mean diamond
    const dm = 4.5;
    svg.appendChild(el("polygon", {
      points: `${cx},${yMean - dm} ${cx + dm},${yMean} ${cx},${yMean + dm} ${cx - dm},${yMean}`,
      fill: "#ffffff",
      stroke: "#0b192c",
      "stroke-width": 1.4,
    }));

    svg.appendChild(el("text", { x: cx, y: h - m.bottom + 18, "text-anchor": "middle", fill: "#0f172a", "font-size": 12, "font-weight": 700 }, d.species));
    svg.appendChild(el("text", { x: cx, y: h - m.bottom + 32, "text-anchor": "middle", fill: "#64748b", "font-size": 10.5, "font-family": "var(--font-mono)" }, `n=${d.count}`));

    const hit = el("rect", { x: m.left + i * colW, y: m.top, width: colW, height: ph, fill: "transparent" });
    attachHover(hit, () => [
      `${d.species} (${meta.label})`,
      `Median: ${d.median} ${meta.unit} · Mean (◇): ${d.mean} ${meta.unit}`,
      `Q1–Q3: ${d.q1} – ${d.q3} ${meta.unit}`,
      `Min–Max: ${d.min} – ${d.max} ${meta.unit}`,
    ]);
    svg.appendChild(hit);
  });

  container.appendChild(svg);
}

/* 7. General Scientific Scatter Plot (Explorer + Performance Actual/Pred + Residuals) */
export function renderScatterChart(container, points, config) {
  if (!points || !points.length) {
    renderEmptyChart(container, "No complete coordinate pairs match the selected filters.");
    return;
  }
  container.replaceChildren();
  const {
    xLabel = "X",
    yLabel = "Y",
    referenceLine = null, // "identity" (y=x) | "zero" (y=0) | null
    ariaLabel = "Scatter plot",
    tooltipFormatter = null,
    height = 310,
  } = config;

  const w = 620;
  const h = height;
  const m = { top: 20, right: 24, bottom: 48, left: 66 };
  const pw = w - m.left - m.right;
  const ph = h - m.top - m.bottom;

  let xs = points.map((p) => p.x);
  let ys = points.map((p) => p.y);
  let xMinRaw = Math.min(...xs);
  let xMaxRaw = Math.max(...xs);
  let yMinRaw = Math.min(...ys);
  let yMaxRaw = Math.max(...ys);

  if (referenceLine === "identity") {
    const lo = Math.min(xMinRaw, yMinRaw);
    const hi = Math.max(xMaxRaw, yMaxRaw);
    xMinRaw = yMinRaw = lo;
    xMaxRaw = yMaxRaw = hi;
  } else if (referenceLine === "zero") {
    const absMax = Math.max(Math.abs(yMinRaw), Math.abs(yMaxRaw), 100);
    yMinRaw = -absMax;
    yMaxRaw = absMax;
  }

  const xTicks = niceTicks(xMinRaw, xMaxRaw, 6);
  const yTicks = niceTicks(yMinRaw, yMaxRaw, 5);
  const xMin = xTicks[0];
  const xMax = xTicks[xTicks.length - 1];
  const yMin = yTicks[0];
  const yMax = yTicks[yTicks.length - 1];

  const xScale = (v) => m.left + ((v - xMin) / (xMax - xMin)) * pw;
  const yScale = (v) => m.top + ph - ((v - yMin) / (yMax - yMin)) * ph;

  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "chart-svg",
    role: "img",
    "aria-label": ariaLabel,
  });

  // Grid
  for (const xt of xTicks) {
    const x = xScale(xt);
    svg.appendChild(el("line", { x1: x, y1: m.top, x2: x, y2: h - m.bottom, stroke: "#d5e2ef" }));
    svg.appendChild(el("text", { x, y: h - m.bottom + 18, "text-anchor": "middle", fill: "#3b4f66", "font-size": 10.5, "font-family": "var(--font-mono)" }, fmtNum(xt, Math.abs(xMax - xMin) < 40 ? 1 : 0)));
  }
  for (const yt of yTicks) {
    const y = yScale(yt);
    svg.appendChild(el("line", { x1: m.left, y1: y, x2: w - m.right, y2: y, stroke: "#d5e2ef" }));
    svg.appendChild(el("text", { x: m.left - 8, y: y + 4, "text-anchor": "end", fill: "#3b4f66", "font-size": 10.5, "font-family": "var(--font-mono)" }, fmtNum(yt, Math.abs(yMax - yMin) < 40 ? 1 : 0)));
  }

  // Axis frame
  svg.appendChild(el("line", { x1: m.left, y1: h - m.bottom, x2: w - m.right, y2: h - m.bottom, stroke: "#9ab5d1" }));
  svg.appendChild(el("line", { x1: m.left, y1: m.top, x2: m.left, y2: h - m.bottom, stroke: "#9ab5d1" }));

  // Reference lines
  if (referenceLine === "identity") {
    const lo = Math.max(xMin, yMin);
    const hi = Math.min(xMax, yMax);
    svg.appendChild(el("line", {
      x1: xScale(lo),
      y1: yScale(lo),
      x2: xScale(hi),
      y2: yScale(hi),
      stroke: "#0b192c",
      "stroke-width": 1.8,
      "stroke-dasharray": "6 4",
    }));
    svg.appendChild(el("rect", {
      x: m.left + 8,
      y: m.top + 4,
      width: 124,
      height: 20,
      rx: 4,
      fill: "rgba(255,255,255,0.9)",
      stroke: "#cbd5e1",
      "stroke-width": 0.8,
    }));
    svg.appendChild(el("text", {
      x: m.left + 14,
      y: m.top + 17,
      fill: "#0b192c",
      "font-size": 10.5,
      "font-family": "var(--font-mono)",
      "font-weight": 700,
    }, "Diagonal: y = x"));
  } else if (referenceLine === "zero") {
    const y0 = yScale(0);
    svg.appendChild(el("line", {
      x1: m.left,
      y1: y0,
      x2: w - m.right,
      y2: y0,
      stroke: "#0b192c",
      "stroke-width": 1.7,
      "stroke-dasharray": "6 4",
    }));
    svg.appendChild(el("rect", {
      x: m.left + 8,
      y: m.top + 4,
      width: 132,
      height: 20,
      rx: 4,
      fill: "rgba(255,255,255,0.9)",
      stroke: "#cbd5e1",
      "stroke-width": 0.8,
    }));
    svg.appendChild(el("text", {
      x: m.left + 14,
      y: m.top + 17,
      fill: "#0b192c",
      "font-size": 10.5,
      "font-family": "var(--font-mono)",
      "font-weight": 700,
    }, "Zero error (0 g)"));
  }

  // Labels
  svg.appendChild(el("text", { x: m.left + pw / 2, y: h - 7, "text-anchor": "middle", fill: "#334155", "font-size": 11.5, "font-weight": 600 }, xLabel));
  svg.appendChild(el("text", {
    transform: `translate(15, ${m.top + ph / 2}) rotate(-90)`,
    "text-anchor": "middle",
    fill: "#334155",
    "font-size": 11.5,
    "font-weight": 600,
  }, yLabel));

  // Points
  const ptsGroup = el("g");
  for (const p of points) {
    const cx = xScale(p.x);
    const cy = yScale(p.y);
    const marker = drawSpeciesMarker(
      ptsGroup,
      p.species,
      cx,
      cy,
      p.has_imputed ? 5.5 : 4.2,
      p.has_imputed ? 1.0 : 0.82,
      p.has_imputed ? "#0b192c" : "#ffffff"
    );
    if (p.has_imputed) {
      marker.setAttribute("stroke-width", "2");
    }
    attachHover(marker, () =>
      tooltipFormatter
        ? tooltipFormatter(p)
        : [
            `${p.species} · ${p.island}${p.sex ? ` · ${p.sex}` : ""}`,
            `${xLabel}: ${p.x}`,
            `${yLabel}: ${p.y}`,
            ...(p.has_imputed ? [`Imputed fields: ${p.imputed_fields.join(", ")}`] : []),
          ]
    );
  }
  svg.appendChild(ptsGroup);
  container.appendChild(svg);
}

/* 8. Residual Distribution Histogram */
export function renderResidualHistogram(container, bins) {
  if (!bins || !bins.length) {
    renderEmptyChart(container, "No residual data available.");
    return;
  }
  container.replaceChildren();
  const w = 560;
  const h = 260;
  const m = { top: 20, right: 20, bottom: 46, left: 48 };
  const pw = w - m.left - m.right;
  const ph = h - m.top - m.bottom;

  const maxY = Math.max(1, ...bins.map((b) => b.count));
  const yTicks = niceTicks(0, maxY, 5);
  const yMax = yTicks[yTicks.length - 1];
  const yScale = (v) => m.top + ph - (v / yMax) * ph;

  const xMin = bins[0].x0;
  const xMax = bins[bins.length - 1].x1;
  const xScale = (v) => m.left + ((v - xMin) / (xMax - xMin)) * pw;
  const xTicks = niceTicks(xMin, xMax, 6);

  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "chart-svg",
    role: "img",
    "aria-label": "Histogram of test set residuals (actual minus predicted body mass in grams).",
  });

  for (const t of yTicks) {
    const y = yScale(t);
    svg.appendChild(el("line", { x1: m.left, y1: y, x2: w - m.right, y2: y, stroke: "#c9daeb", "stroke-dasharray": "3 3" }));
    svg.appendChild(el("text", { x: m.left - 8, y: y + 4, "text-anchor": "end", fill: "#475569", "font-size": 11, "font-family": "var(--font-mono)" }, t));
  }
  for (const xt of xTicks) {
    if (xt < xMin - 1 || xt > xMax + 1) continue;
    svg.appendChild(el("text", { x: xScale(xt), y: h - m.bottom + 17, "text-anchor": "middle", fill: "#475569", "font-size": 10.5, "font-family": "var(--font-mono)" }, fmtNum(xt)));
  }

  const binW = pw / bins.length;
  bins.forEach((b, i) => {
    const yTop = yScale(b.count);
    const mid = (b.x0 + b.x1) / 2;
    const rect = el("rect", {
      x: m.left + i * binW + 1.5,
      y: yTop,
      width: Math.max(4, binW - 3),
      height: Math.max(0, m.top + ph - yTop),
      rx: 2,
      fill: Math.abs(mid) < 250 ? "#0e7490" : "#3b82f6",
      "fill-opacity": 0.85,
    });
    attachHover(rect, () => [
      `Residual range: ${b.x0} to ${b.x1} g`,
      `Test observations: ${b.count}`,
    ]);
    svg.appendChild(rect);
  });

  // Zero reference line
  if (xMin < 0 && xMax > 0) {
    const x0 = xScale(0);
    svg.appendChild(el("line", { x1: x0, y1: m.top, x2: x0, y2: h - m.bottom, stroke: "#0b192c", "stroke-width": 1.8, "stroke-dasharray": "5 4" }));
    svg.appendChild(el("text", { x: x0 + 5, y: m.top + 12, fill: "#0b192c", "font-size": 10.5, "font-family": "var(--font-mono)", "font-weight": 700 }, "0 g"));
  }

  svg.appendChild(el("text", { x: m.left + pw / 2, y: h - 6, "text-anchor": "middle", fill: "#334155", "font-size": 11.5, "font-weight": 600 }, "Residual = Actual − Predicted (g)"));
  svg.appendChild(el("text", {
    transform: `translate(14, ${m.top + ph / 2}) rotate(-90)`,
    "text-anchor": "middle",
    fill: "#334155",
    "font-size": 11,
    "font-weight": 600,
  }, "Test Penguins"));

  container.appendChild(svg);
}

/* 9. Correlation Matrix Heatmap */
export function renderCorrelationHeatmap(container, corrObj) {
  if (!corrObj || !corrObj.columns || !corrObj.columns.length) {
    renderEmptyChart(container, "No correlation matrix available.");
    return;
  }
  container.replaceChildren();
  const cols = corrObj.columns;
  const n = cols.length;
  const cell = n <= 5 ? 60 : 44;
  const padLeft = n <= 5 ? 140 : 148;
  const padTop = n <= 5 ? 88 : 96;
  const w = padLeft + n * cell + 36;
  const h = padTop + n * cell + 24;

  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "chart-svg",
    role: "img",
    "aria-label": "Pearson correlation matrix heatmap.",
  });

  function corrFill(r) {
    const clamped = Math.max(-1, Math.min(1, r));
    if (clamped >= 0) {
      // White to Polar Teal/Cobalt
      const t = clamped;
      const R = Math.round(248 - t * (248 - 14));
      const G = Math.round(250 - t * (250 - 116));
      const B = Math.round(252 - t * (252 - 144));
      return `rgb(${R},${G},${B})`;
    } else {
      // White to Arctic Amber/Rust
      const t = -clamped;
      const R = Math.round(248 - t * (248 - 217));
      const G = Math.round(250 - t * (250 - 119));
      const B = Math.round(252 - t * (252 - 6));
      return `rgb(${R},${G},${B})`;
    }
  }

  // Column headers (angled cleanly so longer column identifiers never overlap)
  cols.forEach((c, j) => {
    const cx = padLeft + j * cell + cell / 2;
    svg.appendChild(el("text", {
      transform: `translate(${cx + 3}, ${padTop - 10}) rotate(-34)`,
      "text-anchor": "start",
      fill: "#16263b",
      "font-size": 10.5,
      "font-family": "var(--font-mono)",
      "font-weight": 600,
    }, c));
  });

  for (let i = 0; i < n; i++) {
    const ry = padTop + i * cell;
    svg.appendChild(el("text", {
      x: padLeft - 8,
      y: ry + cell / 2 + 4,
      "text-anchor": "end",
      fill: "#0f172a",
      "font-size": 10.5,
      "font-family": "var(--font-mono)",
      "font-weight": cols[i] === "body_mass_g" ? 700 : 500,
    }, cols[i]));

    for (let j = 0; j < n; j++) {
      const val = corrObj.matrix[i][j];
      const rx = padLeft + j * cell;
      const rect = el("rect", {
        x: rx + 1,
        y: ry + 1,
        width: cell - 2,
        height: cell - 2,
        rx: 4,
        fill: corrFill(val),
        stroke: "#ffffff",
        "stroke-width": 1,
      });
      const darkText = Math.abs(val) < 0.55;
      const txt = el("text", {
        x: rx + cell / 2,
        y: ry + cell / 2 + 4,
        "text-anchor": "middle",
        fill: darkText ? "#0f172a" : "#ffffff",
        "font-size": n <= 5 ? 11.5 : 10,
        "font-family": "var(--font-mono)",
        "font-weight": 600,
        "pointer-events": "none",
      }, val.toFixed(2));

      attachHover(rect, () => [
        `${cols[i]} vs ${cols[j]}`,
        `Pearson r = ${val.toFixed(3)}`,
        "Measures linear co-variation (correlation does not establish causation).",
      ]);
      svg.append(rect, txt);
    }
  }

  container.appendChild(svg);
}

/* 10. Prediction Position vs Observed Species Distribution */
export function renderPredictionComparisonStrip(container, predictedG, dist) {
  if (!dist) {
    renderEmptyChart(container, "Observed distribution unavailable.");
    return;
  }
  container.replaceChildren();
  const w = 520;
  const h = 135;
  const m = { top: 28, right: 26, bottom: 36, left: 26 };
  const pw = w - m.left - m.right;

  const lo = Math.min(dist.min, predictedG) - 180;
  const hi = Math.max(dist.max, predictedG) + 180;
  const ticks = niceTicks(lo, hi, 6);
  const xMin = ticks[0];
  const xMax = ticks[ticks.length - 1];
  const xScale = (v) => m.left + ((v - xMin) / (xMax - xMin)) * pw;
  const color = SPECIES_COLORS[dist.species] || "#0e7490";

  const svg = el("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "chart-svg",
    role: "img",
    "aria-label": `Predicted mass ${predictedG} g compared with observed ${dist.species} body mass distribution.`,
  });

  const cy = 66;
  // Scale axis
  for (const t of ticks) {
    const x = xScale(t);
    svg.appendChild(el("line", { x1: x, y1: 38, x2: x, y2: 92, stroke: "#c9daeb", "stroke-dasharray": "2 3" }));
    svg.appendChild(el("text", { x, y: h - 10, "text-anchor": "middle", fill: "#475569", "font-size": 10.5, "font-family": "var(--font-mono)" }, `${fmtNum(t)}g`));
  }

  // Observed min..max whisker
  const xMinO = xScale(dist.min);
  const xQ1 = xScale(dist.q25);
  const xMed = xScale(dist.median);
  const xQ3 = xScale(dist.q75);
  const xMaxO = xScale(dist.max);
  const xPred = xScale(predictedG);

  svg.appendChild(el("line", { x1: xMinO, y1: cy, x2: xMaxO, y2: cy, stroke: color, "stroke-width": 2.2 }));
  svg.appendChild(el("line", { x1: xMinO, y1: cy - 8, x2: xMinO, y2: cy + 8, stroke: color, "stroke-width": 2 }));
  svg.appendChild(el("line", { x1: xMaxO, y1: cy - 8, x2: xMaxO, y2: cy + 8, stroke: color, "stroke-width": 2 }));

  // Observed IQR
  svg.appendChild(el("rect", {
    x: xQ1,
    y: cy - 13,
    width: Math.max(4, xQ3 - xQ1),
    height: 26,
    rx: 4,
    fill: color,
    "fill-opacity": 0.22,
    stroke: color,
    "stroke-width": 2,
  }));
  svg.appendChild(el("line", { x1: xMed, y1: cy - 13, x2: xMed, y2: cy + 13, stroke: "#334155", "stroke-width": 2 }));
  svg.appendChild(el("text", { x: xMed, y: cy + 26, "text-anchor": "middle", fill: "#475569", "font-size": 10, "font-family": "var(--font-mono)" }, `Obs. median ${fmtNum(dist.median)} g`));

  // Model Prediction Pin (distinct from observed!)
  svg.appendChild(el("line", { x1: xPred, y1: 24, x2: xPred, y2: cy + 18, stroke: "#0b192c", "stroke-width": 2.6 }));
  svg.appendChild(el("polygon", {
    points: `${xPred},${cy - 18} ${xPred - 6},${cy - 28} ${xPred + 6},${cy - 28}`,
    fill: "#0b192c",
  }));
  svg.appendChild(el("text", {
    x: Math.max(66, Math.min(w - 66, xPred)),
    y: 16,
    "text-anchor": "middle",
    fill: "#0b192c",
    "font-size": 11,
    "font-family": "var(--font-mono)",
    "font-weight": 700,
  }, `Model Estimate: ${fmtNum(predictedG)} g`));

  container.appendChild(svg);
}
