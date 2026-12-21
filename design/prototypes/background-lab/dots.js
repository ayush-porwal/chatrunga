/*
 * Animated dot effects, each on one canvas:
 *  - EvalField: a dot grid behind the Analyze panels whose dot size and density drift toward the
 *    side that is better (White at the bottom, as the eval bar), with a one-off ripple per move.
 *  - DotLoader: a small dot-matrix loader for "engine starting" and "analysing n%".
 * Both stop their frame loop when idle, when the tab is hidden or the window loses focus (motion.paused),
 * and drop motion when motion.reduced is set.
 */

export const motion = { paused: false, reduced: false };

const animators = new Set();
export function wakeAll() {
  for (const a of animators) a.wake();
}

/** Fit a canvas to its CSS box at device pixel ratio; returns the CSS size. */
export function fitCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width: rect.width, height: rect.height };
}

/** Cheap, stable per-dot noise in 0..1. */
function hash(i, j) {
  let h = Math.imul(i * 374761393 + j * 668265263, 1274126177);
  h ^= h >>> 13;
  h = Math.imul(h, 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const RIPPLE_MS = 1150;
/** Eval as a −1..1 lean; ±5 pawns is almost the whole way. */
const lean = (pawns) => Math.tanh(pawns / 2.6);

export class EvalField {
  constructor(canvas) {
    this.canvas = canvas;
    this.enabled = true;
    this.rippleEnabled = true;
    this.strength = 0.6;
    this.spacing = 14;
    this.target = 0;
    this.shown = 0;
    this.velocity = 0;
    this.ripples = [];
    this.exclude = null;
    this.colors = null;
    this.raf = 0;
    this.last = 0;
    animators.add(this);
  }

  /** colors: { faint, mid, strong, ripple } as CSS colours from the theme. */
  setColors(colors) {
    this.colors = colors;
    this.draw();
  }

  setEval(pawns) {
    this.target = Math.max(-5, Math.min(5, pawns));
    if (motion.reduced) {
      this.shown = this.target;
      this.velocity = 0;
    }
    this.wake();
    this.draw();
  }

  /** Ripple out from (x, y) in canvas CSS pixels. */
  ripple(x, y) {
    if (!this.rippleEnabled || motion.reduced) return false;
    this.ripples.push({ x, y, age: 0 });
    this.wake();
    return true;
  }

  resize() {
    const { ctx, width, height } = fitCanvas(this.canvas);
    this.ctx = ctx;
    this.width = width;
    this.height = height;
    this.grid = null;
    this.draw();
  }

  buildGrid() {
    const s = this.spacing;
    const pts = [];
    const cols = Math.ceil(this.width / s) + 1;
    const rows = Math.ceil(this.height / s) + 1;
    const off = (this.width - (cols - 1) * s) / 2;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        /* Every other row shifts half a step: a hexagonal screen reads calmer than a square one. */
        const x = off + i * s + (j % 2 ? s / 2 : 0);
        const y = j * s + s / 2;
        pts.push(x, y, hash(i, j));
      }
    }
    this.grid = new Float32Array(pts);
  }

  isAnimating() {
    return this.ripples.length > 0 || Math.abs(this.target - this.shown) > 0.002 || Math.abs(this.velocity) > 0.002;
  }

  wake() {
    if (this.raf || motion.paused || !this.isAnimating()) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  frame(now) {
    this.raf = 0;
    if (motion.paused) return;
    const dt = Math.min(64, now - this.last) / 1000;
    this.last = now;
    if (motion.reduced) {
      this.shown = this.target;
      this.velocity = 0;
      this.ripples.length = 0;
    } else {
      /* Critically damped spring: about 0.6 s to settle, no overshoot. */
      const k = 60;
      const c = 2 * Math.sqrt(k);
      this.velocity += (k * (this.target - this.shown) - c * this.velocity) * dt;
      this.shown += this.velocity * dt;
      for (const r of this.ripples) r.age += dt * 1000;
      this.ripples = this.ripples.filter((r) => r.age < RIPPLE_MS);
    }
    this.draw();
    if (this.isAnimating()) this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  draw() {
    if (!this.width || !this.colors) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    const showField = this.enabled && this.strength > 0;
    if (!showField && this.ripples.length === 0) return;
    if (!this.grid) this.buildGrid();
    const s = this.spacing;
    const e = lean(this.shown);
    const ex = this.exclude;
    const H = this.height;
    const diag = Math.hypot(this.width, this.height);
    const base = s * 0.2 * (0.5 + 0.5 * this.strength);
    const buckets = [new Path2D(), new Path2D(), new Path2D()];
    const ripplePath = new Path2D();
    const g = this.grid;
    for (let k = 0; k < g.length; k += 3) {
      const x = g[k];
      const y = g[k + 1];
      if (ex && x > ex.x && x < ex.x + ex.w && y > ex.y && y < ex.y + ex.h) continue;
      /* +1 at the bottom (White's side), −1 at the top; positive bias = this side is better. */
      const side = (y / H) * 2 - 1;
      const bias = e * side;
      let r = 0;
      let bucket = 1;
      if (showField) {
        const density = 0.58 + 0.42 * bias;
        if (g[k + 2] < density) {
          r = base * (0.55 + 0.45 * bias);
          bucket = bias > 0.25 ? 2 : bias < -0.25 ? 0 : 1;
        }
      }
      let boost = 0;
      for (const rp of this.ripples) {
        const t = rp.age / RIPPLE_MS;
        const front = (1 - (1 - t) ** 3) * diag * 0.75;
        const d = Math.hypot(x - rp.x, y - rp.y);
        const band = (d - front) / 46;
        boost = Math.max(boost, (1 - t) ** 1.6 * Math.exp(-band * band));
      }
      if (boost > 0.04) {
        const rr = Math.max(r, s * 0.08) + s * 0.24 * boost;
        ripplePath.moveTo(x + rr, y);
        ripplePath.arc(x, y, rr, 0, Math.PI * 2);
        continue;
      }
      if (r < 0.3) continue;
      const p = buckets[bucket];
      p.moveTo(x + r, y);
      p.arc(x, y, r, 0, Math.PI * 2);
    }
    const alpha = Math.min(1, 0.35 + 0.65 * this.strength);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.colors.faint;
    ctx.fill(buckets[0]);
    ctx.fillStyle = this.colors.mid;
    ctx.fill(buckets[1]);
    ctx.fillStyle = this.colors.strong;
    ctx.fill(buckets[2]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.colors.ripple;
    ctx.fill(ripplePath);
  }
}

/* ------------------------------------------------------------------ dot-matrix loader */

const COLS = 18;
const ROWS = 3;

export class DotLoader {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = "starting";
    this.progress = 0.34;
    this.colors = null;
    this.raf = 0;
    this.t = 0;
    this.last = 0;
    this.visible = true;
    animators.add(this);
  }

  setColors(colors) {
    this.colors = colors;
    this.draw();
  }

  set(state, progress = this.progress) {
    this.state = state;
    this.progress = Math.max(0, Math.min(1, progress));
    this.draw();
    this.wake();
  }

  setVisible(on) {
    this.visible = on;
    if (on) this.wake();
    else this.stop();
  }

  isAnimating() {
    return this.visible && !motion.reduced && this.state !== "done";
  }

  wake() {
    if (this.raf || motion.paused || !this.isAnimating()) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  frame(now) {
    this.raf = 0;
    if (motion.paused || !this.isAnimating()) {
      this.draw();
      return;
    }
    this.t += Math.min(64, now - this.last) / 1000;
    this.last = now;
    this.draw();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  resize() {
    this.fit = fitCanvas(this.canvas);
    this.draw();
  }

  draw() {
    if (!this.colors || !this.fit) return;
    const { ctx, width, height } = this.fit;
    ctx.clearRect(0, 0, width, height);
    const gap = width / COLS;
    const r = Math.min(gap, height / ROWS) * 0.3;
    const still = motion.reduced;
    const filled = Math.round(this.progress * COLS);
    for (let c = 0; c < COLS; c++) {
      for (let row = 0; row < ROWS; row++) {
        const x = gap * (c + 0.5);
        const y = (height / ROWS) * (row + 0.5);
        let level;
        if (this.state === "starting") {
          /* A soft band sweeping left to right; still: every third column lit. */
          if (still) level = c % 3 === 0 ? 0.7 : 0.15;
          else {
            const phase = (this.t * 1.4) % 1.6;
            const d = c / COLS - phase + 0.3 + row * 0.04;
            level = 0.15 + 0.85 * Math.exp(-(d * d) / 0.012);
          }
        } else if (this.state === "done") {
          level = 1;
        } else if (c < filled) {
          level = 1;
        } else if (c === filled && !still) {
          level = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(this.t * 7 + row * 0.9));
        } else {
          level = 0.15;
        }
        ctx.globalAlpha = level;
        ctx.fillStyle = level > 0.6 ? this.colors.on : this.colors.off;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
