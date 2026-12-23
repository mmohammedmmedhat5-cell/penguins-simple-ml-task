/* Atmospheric Multi-Layer Snowfall Engine — Penguin ML Studio */

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function createFlake(width, height, layer, scatterY = true) {
  const depthCfg = [
    { rMin: 0.9, rMax: 1.5, vyMin: 14, vyMax: 23, opMin: 0.28, opMax: 0.48, swayAmp: 6, swayFreq: 0.45 },
    { rMin: 1.7, rMax: 2.6, vyMin: 26, vyMax: 42, opMin: 0.48, opMax: 0.74, swayAmp: 11, swayFreq: 0.7 },
    { rMin: 2.8, rMax: 4.1, vyMin: 44, vyMax: 64, opMin: 0.65, opMax: 0.9, swayAmp: 16, swayFreq: 0.95 },
  ][layer];

  return {
    layer,
    x: rand(0, Math.max(1, width)),
    y: scatterY ? rand(0, Math.max(1, height)) : rand(-18, -4),
    r: rand(depthCfg.rMin, depthCfg.rMax),
    vy: rand(depthCfg.vyMin, depthCfg.vyMax),
    vxBase: rand(-5.5, 9.5),
    opacity: rand(depthCfg.opMin, depthCfg.opMax),
    swayAmp: rand(depthCfg.swayAmp * 0.6, depthCfg.swayAmp * 1.25),
    swayFreq: rand(depthCfg.swayFreq * 0.75, depthCfg.swayFreq * 1.25),
    phase: rand(0, Math.PI * 2),
  };
}

class SnowLayerCanvas {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.darkSurface = Boolean(options.darkSurface);
    this.densityDivider = options.densityDivider || 22000;
    this.minCount = options.minCount || 22;
    this.maxCount = options.maxCount || 95;
    this.getViewportOffset = options.getViewportOffset || (() => ({ left: 0, top: 0 }));
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.flakes = [];
    this.bursts = [];
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (w === this.width && h === this.height && dpr === this.dpr && this.flakes.length > 0) {
      return;
    }

    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const areaCount = Math.round((w * h) / this.densityDivider);
    const target = Math.max(this.minCount, Math.min(this.maxCount, areaCount));
    this.flakes = [];
    for (let i = 0; i < target; i++) {
      // Weighted depth distribution: 48% distant, 36% mid, 16% foreground
      const roll = Math.random();
      const layer = roll < 0.48 ? 0 : roll < 0.84 ? 1 : 2;
      this.flakes.push(createFlake(w, h, layer, true));
    }
  }

  spawnDisturbance(clientRect, count = 7) {
    if (this.bursts.length > 48) return;
    const off = this.getViewportOffset();
    const left = clientRect.left - off.left;
    const top = clientRect.top - off.top;
    if (left + clientRect.width < 0 || left > this.width || top > this.height || top + clientRect.height < 0) {
      return;
    }
    for (let i = 0; i < count; i++) {
      this.bursts.push({
        x: left + rand(6, Math.max(8, clientRect.width - 6)),
        y: top + rand(-3, 2),
        vx: rand(-26, 26),
        vy: rand(-18, 12),
        r: rand(1.1, 2.3),
        life: 0,
        maxLife: rand(0.55, 0.95),
      });
    }
  }

  updateAndDraw(dt, timeSec, buttonRects = []) {
    if (!this.ctx || this.width <= 0 || this.height <= 0) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const off = this.getViewportOffset();

    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      if (dt > 0) {
        const sway = Math.cos(timeSec * f.swayFreq + f.phase) * f.swayAmp;
        f.x += (f.vxBase + sway * 0.45) * dt;
        f.y += f.vy * dt;

        if (f.y > this.height + 10) {
          this.flakes[i] = createFlake(this.width, this.height, f.layer, false);
          continue;
        }
        if (f.x < -12) f.x = this.width + 10;
        else if (f.x > this.width + 12) f.x = -10;
      }

      // Subtle environmental interaction: flakes approaching top edge of primary buttons settle gently
      let alpha = f.opacity;
      if (!this.darkSurface && buttonRects.length > 0 && f.layer > 0) {
        const vx = f.x + off.left;
        const vy = f.y + off.top;
        for (let b = 0; b < buttonRects.length; b++) {
          const r = buttonRects[b];
          if (vx >= r.left && vx <= r.right && vy >= r.top - 7 && vy <= r.top + 3) {
            alpha *= 0.35;
            if (dt > 0 && vy >= r.top - 1) {
              this.flakes[i] = createFlake(this.width, this.height, f.layer, false);
            }
            break;
          }
        }
      }

      this.drawFlake(ctx, f.x, f.y, f.r, alpha, f.layer);
    }

    // Displaced snow-cap grains on hover
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const p = this.bursts[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.bursts.splice(i, 1);
        continue;
      }
      p.vy += 42 * dt; // gentle gravity
      p.vx *= Math.pow(0.28, dt); // air drag
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const fade = (1 - p.life / p.maxLife) * 0.85;
      this.drawFlake(ctx, p.x, p.y, p.r, fade, 1);
    }
  }

  drawFlake(ctx, x, y, r, alpha, layer) {
    if (this.darkSurface) {
      // Luminous glacier crystal on polar navy
      if (layer === 2) {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 1.45);
        grad.addColorStop(0, `rgba(248, 252, 255, ${alpha})`);
        grad.addColorStop(0.55, `rgba(214, 238, 255, ${alpha * 0.6})`);
        grad.addColorStop(1, "rgba(186, 230, 253, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r * 1.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(232, 245, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // On pale glacier blue / silver-gray: subtle cool-slate halo + bright frost core for clean contrast
    if (layer >= 1) {
      ctx.fillStyle = `rgba(19, 54, 92, ${alpha * 0.14})`;
      ctx.beginPath();
      ctx.arc(x + 0.4, y + 0.7, r * 1.18, 0, Math.PI * 2);
      ctx.fill();
    }

    if (layer === 2) {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 1.35);
      grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.96, alpha + 0.08)})`);
      grad.addColorStop(0.6, `rgba(242, 249, 255, ${alpha * 0.78})`);
      grad.addColorStop(1, "rgba(224, 240, 254, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.35, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, alpha + 0.1)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

class WinterSnowController {
  constructor() {
    this.layers = [];
    this.rafId = null;
    this.lastTime = 0;
    this.reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    this.cachedButtonRects = [];
    this.lastRectCheck = 0;
    this.boundLoop = this.loop.bind(this);
  }

  init() {
    const mainCanvas = document.getElementById("winter-snow-canvas");
    const railCanvas = document.getElementById("rail-snow-canvas");
    const specimenCanvas = document.getElementById("specimen-snow-canvas");

    if (mainCanvas) {
      this.mainLayer = new SnowLayerCanvas(mainCanvas, {
        darkSurface: false,
        densityDivider: 21000,
        minCount: 28,
        maxCount: 88,
        getViewportOffset: () => ({ left: 0, top: 0 }),
      });
      this.layers.push(this.mainLayer);
    }

    if (railCanvas) {
      this.railLayer = new SnowLayerCanvas(railCanvas, {
        darkSurface: true,
        densityDivider: 9500,
        minCount: 20,
        maxCount: 38,
        getViewportOffset: () => {
          const r = railCanvas.getBoundingClientRect();
          return { left: r.left, top: r.top };
        },
      });
      this.layers.push(this.railLayer);
    }

    if (specimenCanvas) {
      this.specimenLayer = new SnowLayerCanvas(specimenCanvas, {
        darkSurface: true,
        densityDivider: 17000,
        minCount: 34,
        maxCount: 78,
        getViewportOffset: () => {
          const r = specimenCanvas.getBoundingClientRect();
          return { left: r.left, top: r.top };
        },
      });
      this.layers.push(this.specimenLayer);
    }

    window.addEventListener("resize", () => this.resizeAll(), { passive: true });
    document.addEventListener("visibilitychange", () => this.onVisibilityChange());

    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    mq.addEventListener?.("change", (e) => {
      this.reducedMotion = e.matches;
      this.restart();
    });

    // Subtle hover disturbance on snow-capped buttons (delegated, non-intrusive)
    document.addEventListener(
      "pointerenter",
      (e) => {
        if (this.reducedMotion || document.hidden) return;
        const target = e.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest(".btn-primary, .btn-secondary, .rail-action-btn");
        if (!btn) return;
        const rect = btn.getBoundingClientRect();
        if (btn.classList.contains("rail-action-btn")) {
          this.railLayer?.spawnDisturbance(rect, 5);
        } else if (btn.classList.contains("chamber-cta")) {
          this.specimenLayer?.spawnDisturbance(rect, 8);
        } else {
          this.mainLayer?.spawnDisturbance(rect, 7);
        }
      },
      { capture: true, passive: true }
    );

    this.restart();
  }

  attachHeroCanvas(heroEl) {
    // Remove stale hero layers that are no longer in the DOM
    this.layers = this.layers.filter((l) => document.contains(l.canvas));
    if (!heroEl) return;

    let canvas = heroEl.querySelector(".hero-snow-canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "hero-snow-canvas";
      canvas.setAttribute("aria-hidden", "true");
      heroEl.prepend(canvas);
    }
    const heroLayer = new SnowLayerCanvas(canvas, {
      darkSurface: true,
      densityDivider: 14000,
      minCount: 16,
      maxCount: 34,
      getViewportOffset: () => {
        const r = canvas.getBoundingClientRect();
        return { left: r.left, top: r.top };
      },
    });
    this.layers.push(heroLayer);
    if (this.reducedMotion) {
      heroLayer.updateAndDraw(0, 0, []);
    }
  }

  resizeAll() {
    this.layers = this.layers.filter((l) => document.contains(l.canvas));
    for (const layer of this.layers) {
      layer.resize();
      if (this.reducedMotion) {
        layer.updateAndDraw(0, 0, []);
      }
    }
  }

  onVisibilityChange() {
    if (document.hidden) {
      this.stop();
    } else if (!this.reducedMotion) {
      this.start();
    }
  }

  restart() {
    this.stop();
    this.resizeAll();
    if (this.reducedMotion) {
      for (const layer of this.layers) {
        layer.updateAndDraw(0, 0, []);
      }
    } else if (!document.hidden) {
      this.start();
    }
  }

  start() {
    if (this.rafId !== null || this.reducedMotion) return;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.boundLoop);
  }

  stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  loop(now) {
    if (this.reducedMotion || document.hidden) {
      this.rafId = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const timeSec = now / 1000;

    // Refresh primary snow-capped button rects every ~350ms to avoid per-frame layout reads
    if (now - this.lastRectCheck > 350) {
      this.lastRectCheck = now;
      const btns = document.querySelectorAll(".btn-primary, .btn-secondary");
      this.cachedButtonRects = Array.from(btns, (b) => b.getBoundingClientRect());
    }

    this.layers = this.layers.filter((l) => document.contains(l.canvas));
    for (const layer of this.layers) {
      layer.updateAndDraw(dt, timeSec, this.cachedButtonRects);
    }

    this.rafId = requestAnimationFrame(this.boundLoop);
  }
}

export const snowController = new WinterSnowController();
