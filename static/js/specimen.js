/* The Living Specimen — Interactive Scientific Landing Experience */

const SVG_NS = "http://www.w3.org/2000/svg";

const MEASUREMENTS = {
  bill_length_mm: {
    id: "bill_length_mm",
    order: "01",
    label: "Bill Length",
    symbol: "bill_length_mm",
    unit: "mm",
    rangeDefault: "32.1 – 59.6 mm",
    summary: "The distance along the bill from its base to its tip, measured in millimeters.",
    explanation:
      "Bill length captures craniofacial proportion and foraging morphology. Because bill elongation varies systematically across Adelie, Chinstrap, and Gentoo penguins, it helps the Linear Regression model separate species scale and estimate overall body mass.",
  },
  bill_depth_mm: {
    id: "bill_depth_mm",
    order: "02",
    label: "Bill Depth",
    symbol: "bill_depth_mm",
    unit: "mm",
    rangeDefault: "13.1 – 21.5 mm",
    summary: "The vertical depth of the bill at the defined measurement location, measured in millimeters.",
    explanation:
      "Bill depth provides a complementary morphological feature measuring bill thickness rather than reach. Combined with bill length and sex, it captures structural robustness that refines body mass predictions across species with distinct beak shapes.",
  },
  flipper_length_mm: {
    id: "flipper_length_mm",
    order: "03",
    label: "Flipper Length",
    symbol: "flipper_length_mm",
    unit: "mm",
    rangeDefault: "172 – 231 mm",
    summary: "The length of the penguin's flipper, measured in millimeters.",
    explanation:
      "Flipper span scales closely with skeletal frame size and swimming musculature. Across the Palmer Archipelago observations, flipper length exhibits the strongest positive linear relationship with body mass.",
  },
};

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = String(text);
  return node;
}

function buildSpecimenSVG(activeId, hoveredId, onSelect, onHover) {
  // Scientifically plausible Palmer Adelie specimen (Pygoscelis adeliae)
  // Coordinates calibrated cleanly inside a 640x480 laboratory reticle
  const svg = svgEl("svg", {
    viewBox: "0 0 640 480",
    class: "living-specimen-svg",
    role: "img",
    "aria-label": "Interactive anatomical diagram of a Palmer Adelie penguin with selectable Bill Length, Bill Depth, and Flipper Length measurement guides.",
  });

  const defs = svgEl("defs");

  // Volumetric icy glow behind specimen
  const auraGrad = svgEl("radialGradient", { id: "spec-aura", cx: "48%", cy: "48%", r: "48%" });
  auraGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#38bdf8", "stop-opacity": "0.22" }));
  auraGrad.appendChild(svgEl("stop", { offset: "55%", "stop-color": "#0e7490", "stop-opacity": "0.09" }));
  auraGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#06111f", "stop-opacity": "0" }));
  defs.appendChild(auraGrad);

  // Dorsal plumage gradient (slate-black polar blue)
  const backGrad = svgEl("linearGradient", { id: "spec-dorsal", x1: "0", y1: "0", x2: "1", y2: "1" });
  backGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#1a2d47" }));
  backGrad.appendChild(svgEl("stop", { offset: "45%", "stop-color": "#0d1a2c" }));
  backGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#07101c" }));
  defs.appendChild(backGrad);

  // Ventral chest plumage gradient (cool glacier white)
  const chestGrad = svgEl("linearGradient", { id: "spec-ventral", x1: "0", y1: "0", x2: "0.8", y2: "1" });
  chestGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#f4f9ff" }));
  chestGrad.appendChild(svgEl("stop", { offset: "65%", "stop-color": "#dce8f5" }));
  chestGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#b4c8de" }));
  defs.appendChild(chestGrad);

  // Flipper shading
  const flipperGrad = svgEl("linearGradient", { id: "spec-flipper", x1: "0.1", y1: "0", x2: "0.9", y2: "1" });
  flipperGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#1c3454" }));
  flipperGrad.appendChild(svgEl("stop", { offset: "65%", "stop-color": "#0c192b" }));
  flipperGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#26466b" }));
  defs.appendChild(flipperGrad);

  // Ice pedestal gradient
  const icePedGrad = svgEl("linearGradient", { id: "spec-ice", x1: "0", y1: "0", x2: "0", y2: "1" });
  icePedGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#bfe0f7", "stop-opacity": "0.34" }));
  icePedGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#173c61", "stop-opacity": "0.06" }));
  defs.appendChild(icePedGrad);

  // Scan line gradient
  const scanGrad = svgEl("linearGradient", { id: "spec-scan", x1: "0", y1: "0", x2: "0", y2: "1" });
  scanGrad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#38bdf8", "stop-opacity": "0" }));
  scanGrad.appendChild(svgEl("stop", { offset: "50%", "stop-color": "#67e8f9", "stop-opacity": "0.24" }));
  scanGrad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#38bdf8", "stop-opacity": "0" }));
  defs.appendChild(scanGrad);

  svg.appendChild(defs);

  // 1. Scientific calibration reticle & circular coordinate rings
  const reticle = svgEl("g", { class: "spec-reticle" });
  reticle.appendChild(svgEl("circle", { cx: 300, cy: 238, r: 210, fill: "url(#spec-aura)" }));
  reticle.appendChild(svgEl("circle", { cx: 300, cy: 238, r: 178, fill: "none", stroke: "rgba(125,211,252,0.14)", "stroke-width": 1, "stroke-dasharray": "4 6" }));
  reticle.appendChild(svgEl("circle", { cx: 300, cy: 238, r: 136, fill: "none", stroke: "rgba(125,211,252,0.08)", "stroke-width": 1 }));
  // Crosshair ticks
  reticle.appendChild(svgEl("line", { x1: 112, y1: 238, x2: 126, y2: 238, stroke: "rgba(125,211,252,0.28)", "stroke-width": 1 }));
  reticle.appendChild(svgEl("line", { x1: 474, y1: 238, x2: 488, y2: 238, stroke: "rgba(125,211,252,0.28)", "stroke-width": 1 }));
  reticle.appendChild(svgEl("line", { x1: 300, y1: 50, x2: 300, y2: 64, stroke: "rgba(125,211,252,0.28)", "stroke-width": 1 }));
  reticle.appendChild(svgEl("line", { x1: 300, y1: 412, x2: 300, y2: 426, stroke: "rgba(125,211,252,0.28)", "stroke-width": 1 }));
  svg.appendChild(reticle);

  // Ice shelf datum pedestal
  svg.appendChild(svgEl("ellipse", { cx: 296, cy: 420, rx: 128, ry: 16, fill: "url(#spec-ice)", stroke: "rgba(165, 224, 255, 0.25)", "stroke-width": 1 }));
  svg.appendChild(svgEl("line", { x1: 170, y1: 420, x2: 422, y2: 420, stroke: "rgba(125, 211, 252, 0.22)", "stroke-width": 1, "stroke-dasharray": "3 5" }));

  // 2. Palmer Adelie Penguin Specimen Illustration (centered at ~296, 238)
  const penguin = svgEl("g", { class: "spec-penguin-body" });

  // Webbed feet (tucked naturally on ice datum)
  penguin.appendChild(svgEl("path", {
    d: "M260,398 L244,414 C241,417 244,420 250,420 L276,420 C281,420 282,415 278,411 L274,398 Z",
    fill: "#d49b83",
    stroke: "#7c5342",
    "stroke-width": 1.1,
  }));
  penguin.appendChild(svgEl("path", {
    d: "M304,399 L302,413 C301,417 305,420 311,420 L338,420 C343,420 344,416 339,412 L322,398 Z",
    fill: "#c58b73",
    stroke: "#7c5342",
    "stroke-width": 1.1,
  }));

  // Tail feathers (Adelie stiff brush tail)
  penguin.appendChild(svgEl("path", {
    d: "M234,352 L198,386 L216,389 L246,368 Z",
    fill: "#0b1627",
    stroke: "rgba(147, 197, 253, 0.26)",
    "stroke-width": 1,
  }));

  // Main dorsal torso & head contour (Adelie rounded crown, smooth nape, upright stance)
  penguin.appendChild(svgEl("path", {
    d: "M274,88 C295,72 329,76 341,100 C346,110 347,124 344,136 C348,150 364,178 368,224 C373,276 364,334 344,376 C332,400 304,405 278,402 C250,399 232,380 226,348 C218,306 220,248 236,190 C244,160 252,138 256,120 C259,105 264,96 274,88 Z",
    fill: "url(#spec-dorsal)",
    stroke: "rgba(147, 197, 253, 0.42)",
    "stroke-width": 1.5,
  }));

  // White ventral plumage (clean Adelie border rising below dark throat/chin)
  penguin.appendChild(svgEl("path", {
    d: "M314,158 C336,162 352,192 355,238 C358,286 348,342 328,376 C316,395 292,398 272,394 C252,389 243,365 244,328 C245,274 264,204 288,169 C297,157 305,156 314,158 Z",
    fill: "url(#spec-ventral)",
  }));

  // Subtle dorsal contour highlight along back/crown
  penguin.appendChild(svgEl("path", {
    d: "M274,93 C259,112 246,158 234,212 C226,250 223,296 228,334",
    fill: "none",
    stroke: "rgba(186, 230, 253, 0.24)",
    "stroke-width": 1.6,
    "stroke-linecap": "round",
  }));

  // Adelie bill (short, stout, feathered base extending to x=394, y=114)
  // Upper mandible
  penguin.appendChild(svgEl("path", {
    d: "M336,102 C352,102 374,106 394,112 C384,116 364,116 339,115 Z",
    fill: "#263242",
    stroke: "rgba(186, 212, 238, 0.35)",
    "stroke-width": 1,
  }));
  // Lower mandible + subtle orange-rust gape characteristic of Adelie
  penguin.appendChild(svgEl("path", {
    d: "M339,115 C362,115 381,115 391,113 C380,120 359,123 340,121 Z",
    fill: "#593b32",
    stroke: "rgba(186, 212, 238, 0.28)",
    "stroke-width": 0.9,
  }));
  // Feathered culmen base edge
  penguin.appendChild(svgEl("path", {
    d: "M335,101 C339,107 340,115 338,122",
    fill: "none",
    stroke: "#0f1e33",
    "stroke-width": 2.2,
    "stroke-linecap": "round",
  }));

  // Characteristic Adelie white eye-ring!
  penguin.appendChild(svgEl("circle", { cx: 321, cy: 105, r: 6.4, fill: "#f0f7ff" }));
  penguin.appendChild(svgEl("circle", { cx: 321.5, cy: 105, r: 3.6, fill: "#0a1626" }));
  penguin.appendChild(svgEl("circle", { cx: 322.8, cy: 103.6, r: 1.2, fill: "#ffffff" }));

  // Far flipper edge peeking slightly on right chest silhouette
  penguin.appendChild(svgEl("path", {
    d: "M351,196 C369,218 377,248 375,274 C373,284 366,282 361,266 C356,248 352,218 351,196 Z",
    fill: "#0d1b2e",
    stroke: "rgba(147, 197, 253, 0.25)",
    "stroke-width": 1,
  }));

  // Near flipper (prominent, angled downward-forward for accurate flipper_length_mm bracket)
  // Shoulder pivot around (272, 186) to tip (212, 316)
  penguin.appendChild(svgEl("path", {
    d: "M272,186 C284,196 284,220 272,248 C258,280 236,306 216,320 C210,324 207,319 211,306 C219,276 234,234 252,202 C259,190 266,184 272,186 Z",
    fill: "url(#spec-flipper)",
    stroke: "rgba(165, 224, 255, 0.48)",
    "stroke-width": 1.4,
  }));
  // Pale trailing flipper edge
  penguin.appendChild(svgEl("path", {
    d: "M275,238 C261,274 240,303 218,318",
    fill: "none",
    stroke: "rgba(224, 242, 254, 0.55)",
    "stroke-width": 1.6,
    "stroke-linecap": "round",
  }));

  svg.appendChild(penguin);

  // Subtle ambient scan sweep (restrained, translucent, respects reduced-motion via CSS)
  svg.appendChild(svgEl("rect", {
    x: 150,
    y: 80,
    width: 300,
    height: 22,
    fill: "url(#spec-scan)",
    class: "spec-scan-beam",
    "pointer-events": "none",
  }));

  // 3. Body-Region Highlight Overlays (subtle glow when hovered or active)
  const regionHighlights = svgEl("g", { class: "spec-region-highlights", "pointer-events": "none" });

  // Bill length highlight region
  regionHighlights.appendChild(svgEl("path", {
    d: "M336,100 L397,112 L391,116 L337,114 Z",
    class: "region-glow",
    "data-region": "bill_length_mm",
  }));
  // Bill depth highlight region
  regionHighlights.appendChild(svgEl("rect", {
    x: 342,
    y: 102,
    width: 12,
    height: 21,
    rx: 4,
    class: "region-glow",
    "data-region": "bill_depth_mm",
  }));
  // Flipper highlight region
  regionHighlights.appendChild(svgEl("path", {
    d: "M272,186 C284,196 284,220 272,248 C258,280 236,306 216,320 C210,324 207,319 211,306 C219,276 234,234 252,202 C259,190 266,184 272,186 Z",
    class: "region-glow",
    "data-region": "flipper_length_mm",
  }));
  svg.appendChild(regionHighlights);

  // 4. Precision Measurement Guides + Caliper Brackets + Anchor Rings
  function buildMeasurementGuide(cfg) {
    const isActive = activeId === cfg.id;
    const isHovered = hoveredId === cfg.id;
    const g = svgEl("g", {
      class: `spec-guide ${isActive ? "is-active" : ""} ${isHovered ? "is-hovered" : ""}`,
      "data-measure": cfg.id,
      tabindex: "0",
      role: "button",
      "aria-pressed": isActive ? "true" : "false",
      "aria-label": `${cfg.label} (${cfg.symbol}) measurement guide`,
    });

    // Caliper bracket / span lines
    for (const seg of cfg.bracketPaths) {
      g.appendChild(svgEl("path", { d: seg, class: "guide-bracket" }));
    }

    // Leader line from anatomical anchor to callout pill
    g.appendChild(svgEl("path", { d: cfg.leaderPath, class: "guide-leader" }));

    // Anchor target ring & center dot
    g.appendChild(svgEl("circle", { cx: cfg.anchor.x, cy: cfg.anchor.y, r: 9, class: "guide-anchor-halo" }));
    g.appendChild(svgEl("circle", { cx: cfg.anchor.x, cy: cfg.anchor.y, r: 3.6, class: "guide-anchor-dot" }));

    // SVG Callout Tag (desktop crisp coordinate anchor; mirrored cleanly with interactive pill)
    const tag = svgEl("g", { class: "guide-tag", transform: `translate(${cfg.tag.x}, ${cfg.tag.y})` });
    tag.appendChild(svgEl("rect", {
      x: 0,
      y: 0,
      width: cfg.tag.w,
      height: 48,
      rx: 8,
      class: "guide-tag-box",
    }));
    tag.appendChild(svgEl("text", { x: 12, y: 19, class: "guide-tag-order" }, `${cfg.order} · ${cfg.label.toUpperCase()}`));
    tag.appendChild(svgEl("text", { x: 12, y: 36, class: "guide-tag-code" }, cfg.symbol));
    if (isActive) {
      tag.appendChild(svgEl("circle", { cx: cfg.tag.w - 14, cy: 24, r: 4, class: "guide-active-pip" }));
    }
    g.appendChild(tag);

    g.addEventListener("click", () => onSelect(cfg.id));
    g.addEventListener("mouseenter", () => onHover(cfg.id));
    g.addEventListener("mouseleave", () => onHover(null));
    g.addEventListener("focus", () => onHover(cfg.id));
    g.addEventListener("blur", () => onHover(null));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(cfg.id);
      }
    });

    return g;
  }

  // Guide 1: Bill Length (Culmen base 336,101 -> tip 395,112)
  svg.appendChild(
    buildMeasurementGuide({
      id: "bill_length_mm",
      order: "01",
      label: "Bill Length",
      symbol: "bill_length_mm",
      anchor: { x: 366, y: 92 },
      bracketPaths: [
        "M336,99 L336,86 L395,97 L395,110",
      ],
      leaderPath: "M366,92 L416,58 L442,58",
      tag: { x: 442, y: 34, w: 184 },
    })
  );

  // Guide 2: Bill Depth (Vertical caliper at bill base 348,103 -> 348,122)
  svg.appendChild(
    buildMeasurementGuide({
      id: "bill_depth_mm",
      order: "02",
      label: "Bill Depth",
      symbol: "bill_depth_mm",
      anchor: { x: 350, y: 129 },
      bracketPaths: [
        "M341,103 L341,123 M337,103 L345,103 M337,123 L345,123",
      ],
      leaderPath: "M350,129 L410,162 L442,162",
      tag: { x: 442, y: 138, w: 184 },
    })
  );

  // Guide 3: Flipper Length (Shoulder 272,186 -> tip 212,320)
  svg.appendChild(
    buildMeasurementGuide({
      id: "flipper_length_mm",
      order: "03",
      label: "Flipper Length",
      symbol: "flipper_length_mm",
      anchor: { x: 222, y: 244 },
      bracketPaths: [
        "M262,180 L199,318 M256,177 L268,183 M193,315 L205,321",
      ],
      leaderPath: "M222,244 L176,244 L152,262",
      tag: { x: 14, y: 240, w: 164 },
    })
  );

  return svg;
}

export class LivingSpecimenController {
  constructor({ onEnterStudio, onJumpToPredict }) {
    this.onEnterStudio = onEnterStudio;
    this.onJumpToPredict = onJumpToPredict;
    this.activeId = "bill_length_mm";
    this.hoveredId = null;
    this.inspectedSet = new Set(["bill_length_mm"]);
    this.datasetStats = { total_rows: 344, species_count: 3, model_label: "LINEAR REGRESSION" };
    this.bounds = null;
  }

  mount(containerEl) {
    this.root = containerEl;
    if (!this.root) return;
    this.render();
  }

  updateDatasetContext(overviewData, schemaData) {
    if (overviewData?.dataset_stats) {
      this.datasetStats = {
        total_rows: overviewData.dataset_stats.total_rows,
        species_count: overviewData.dataset_stats.species_count,
        model_label: "LINEAR REGRESSION",
      };
    }
    if (schemaData?.numeric_bounds) {
      this.bounds = schemaData.numeric_bounds;
    }
    this.syncDynamicText();
  }

  syncDynamicText() {
    if (!this.root) return;
    const statsEl = this.root.querySelector("#chamber-dataset-meta");
    if (statsEl) {
      const ds = this.datasetStats;
      statsEl.textContent = `${Number(ds.total_rows).toLocaleString()} OBSERVATIONS · ${ds.species_count} SPECIES · ${ds.model_label}`;
    }
    this.updateDetailPanel();
  }

  selectMeasurement(id) {
    if (!MEASUREMENTS[id]) return;
    this.activeId = id;
    this.inspectedSet.add(id);
    this.syncInteractiveStates();
    this.updateDetailPanel();
  }

  hoverMeasurement(id) {
    this.hoveredId = id;
    this.syncInteractiveStates();
  }

  syncInteractiveStates() {
    if (!this.root) return;
    const highlightTarget = this.hoveredId || this.activeId;

    this.root.querySelectorAll(".spec-guide").forEach((g) => {
      const id = g.getAttribute("data-measure");
      const active = id === this.activeId;
      g.classList.toggle("is-active", active);
      g.classList.toggle("is-hovered", id === this.hoveredId);
      g.setAttribute("aria-pressed", active ? "true" : "false");
    });

    this.root.querySelectorAll(".region-glow").forEach((r) => {
      r.classList.toggle("is-lit", r.getAttribute("data-region") === highlightTarget);
    });

    this.root.querySelectorAll(".measure-pill-btn").forEach((btn) => {
      const id = btn.dataset.measure;
      const active = id === this.activeId;
      const seen = this.inspectedSet.has(id);
      btn.classList.toggle("is-active", active);
      btn.classList.toggle("is-inspected", seen);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    this.root.querySelectorAll(".synth-input-chip").forEach((chip) => {
      const id = chip.dataset.measure;
      chip.classList.toggle("is-lit", this.inspectedSet.has(id));
      chip.classList.toggle("is-current", id === this.activeId);
    });

    const progressEl = this.root.querySelector("#chamber-progress-count");
    if (progressEl) {
      progressEl.textContent = `${this.inspectedSet.size} / 3 MEASUREMENTS INSPECTED`;
    }

    const synthBox = this.root.querySelector("#chamber-synthesis");
    if (synthBox) {
      synthBox.classList.toggle("is-complete", this.inspectedSet.size === 3);
    }
  }

  updateDetailPanel() {
    if (!this.root) return;
    const panel = this.root.querySelector("#specimen-detail-panel");
    if (!panel) return;
    const m = MEASUREMENTS[this.activeId];
    const b = this.bounds?.[m.id];
    const rangeText = b ? `${b.observed_min} – ${b.observed_max} ${m.unit}` : m.rangeDefault;

    panel.querySelector(".detail-order").textContent = `MEASUREMENT ${m.order} · SELECTED`;
    panel.querySelector(".detail-title").textContent = m.label;
    panel.querySelector(".detail-symbol").textContent = m.symbol;
    panel.querySelector(".detail-range").textContent = `Observed: ${rangeText}`;
    panel.querySelector(".detail-summary").textContent = m.summary;
    panel.querySelector(".detail-body").textContent = m.explanation;

    panel.classList.remove("is-updating");
    void panel.offsetWidth;
    panel.classList.add("is-updating");
  }

  render() {
    this.root.replaceChildren();

    // Top minimal telemetry header
    const topbar = document.createElement("header");
    topbar.className = "chamber-topbar";
    topbar.innerHTML = `
      <div class="chamber-brand">
        <span class="chamber-brand-dot" aria-hidden="true"></span>
        <span class="chamber-brand-name">Penguin ML Studio</span>
        <span class="chamber-mode-pill">SPECIMEN MODE · INTERACTIVE ANATOMY</span>
      </div>
      <div class="chamber-topbar-right">
        <span id="chamber-progress-count" class="chamber-progress-pill mono">1 / 3 MEASUREMENTS INSPECTED</span>
        <button id="chamber-skip-btn" type="button" class="chamber-skip-link">Enter Studio →</button>
      </div>
    `;

    // Main Grid: Editorial Left + Living Specimen Center + Info/Synthesis Right/Bottom
    const stage = document.createElement("div");
    stage.className = "chamber-stage";

    const copyCol = document.createElement("div");
    copyCol.className = "chamber-copy";
    copyCol.innerHTML = `
      <div class="chamber-eyebrow">PALMER RESEARCH LAB · MORPHOMETRIC ANALYSIS</div>
      <h1 class="chamber-headline">Every Measurement Tells a Story.</h1>
      <p class="chamber-lead">
        Explore the physical characteristics of Antarctic penguins and discover how machine learning turns simple measurements into an estimate of body mass.
      </p>
      <div class="chamber-cta-row">
        <button id="chamber-enter-btn" type="button" class="btn btn-primary chamber-cta">
          Explore the Specimen →
        </button>
      </div>
      <div id="chamber-dataset-meta" class="chamber-dataset-meta mono">
        ${Number(this.datasetStats.total_rows).toLocaleString()} OBSERVATIONS · ${this.datasetStats.species_count} SPECIES · ${this.datasetStats.model_label}
      </div>

      <div id="specimen-detail-panel" class="specimen-detail-card" aria-live="polite">
        <div class="detail-meta-row">
          <span class="detail-order mono">MEASUREMENT 01 · SELECTED</span>
          <span class="detail-range mono">Observed: 32.1 – 59.6 mm</span>
        </div>
        <div class="detail-title-row">
          <h2 class="detail-title">Bill Length</h2>
          <code class="detail-symbol">bill_length_mm</code>
        </div>
        <p class="detail-summary"></p>
        <p class="detail-body"></p>
      </div>

      <div id="chamber-synthesis" class="chamber-synthesis">
        <div class="synth-header">
          <span class="synth-kicker mono">CONCEPTUAL PIPELINE FLOW</span>
          <span class="synth-sub">Inspect all 3 features to trace inputs → target</span>
        </div>
        <div class="synth-flow">
          <div class="synth-inputs">
            <span class="synth-input-chip is-lit is-current" data-measure="bill_length_mm">bill_length_mm</span>
            <span class="synth-input-chip" data-measure="bill_depth_mm">bill_depth_mm</span>
            <span class="synth-input-chip" data-measure="flipper_length_mm">flipper_length_mm</span>
          </div>
          <span class="synth-arrow" aria-hidden="true">→</span>
          <button id="chamber-predict-jump" type="button" class="synth-target-node">
            <span class="synth-target-label mono">BODY MASS → PREDICTED IN GRAMS</span>
            <span class="synth-target-hint">Open Live Prediction Studio →</span>
          </button>
        </div>
      </div>
    `;

    // Centerpiece Specimen Column
    const visualCol = document.createElement("div");
    visualCol.className = "chamber-specimen-col";

    const specimenFrame = document.createElement("div");
    specimenFrame.className = "specimen-viewport";
    specimenFrame.innerHTML = `
      <div class="specimen-frame-meta mono">
        <span>SPECIMEN: PYGOSCELIS ADELIAE (PALMER ARCHIPELAGO)</span>
        <span>CLICK OR FOCUS A CALLOUT</span>
      </div>
    `;

    const svgNode = buildSpecimenSVG(
      this.activeId,
      this.hoveredId,
      (id) => this.selectMeasurement(id),
      (id) => this.hoverMeasurement(id)
    );
    specimenFrame.appendChild(svgNode);

    // Touch-friendly & keyboard selector bar below specimen (always accessible on mobile & desktop)
    const pillBar = document.createElement("div");
    pillBar.className = "measure-pill-bar";
    pillBar.setAttribute("role", "group");
    pillBar.setAttribute("aria-label", "Select specimen physical measurement");
    Object.values(MEASUREMENTS).forEach((m) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "measure-pill-btn";
      btn.dataset.measure = m.id;
      btn.innerHTML = `
        <span class="pill-order mono">${m.order}</span>
        <span class="pill-name">${m.label}</span>
        <span class="pill-check" aria-hidden="true">✓</span>
      `;
      btn.addEventListener("click", () => this.selectMeasurement(m.id));
      btn.addEventListener("mouseenter", () => this.hoverMeasurement(m.id));
      btn.addEventListener("mouseleave", () => this.hoverMeasurement(null));
      pillBar.appendChild(btn);
    });

    visualCol.append(specimenFrame, pillBar);
    stage.append(copyCol, visualCol);
    this.root.append(topbar, stage);

    // Bind navigation controls
    this.root.querySelector("#chamber-enter-btn")?.addEventListener("click", () => this.triggerExit(this.onEnterStudio));
    this.root.querySelector("#chamber-skip-btn")?.addEventListener("click", () => this.triggerExit(this.onEnterStudio));
    this.root.querySelector("#chamber-predict-jump")?.addEventListener("click", () => this.triggerExit(this.onJumpToPredict));

    this.syncInteractiveStates();
    this.updateDetailPanel();
  }

  triggerExit(callback) {
    if (!this.root) {
      callback?.();
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      callback?.();
      return;
    }
    this.root.classList.add("is-exiting");
    window.setTimeout(() => {
      this.root.classList.remove("is-exiting");
      callback?.();
    }, 320);
  }
}
