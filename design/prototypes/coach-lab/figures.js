// Coach figures, shared by the coach lab and Home: pose sheets, head compositing, playback.
// Asset paths resolve against this script, so any page can load it from coach-lab/.
const FIG_BASE = new URL(".", document.currentScript.src).href;
const PETS = [
  { key: "tusky", name: "Tusky", face: [205, 112, 170], poses: FIG_BASE + "pets/tusky-poses.webp", rig: { head: [205, 100, 128, 112], offset: [[0, 0], [-4, 0], [4, 0], [5, 0], [-5, 0], [-5, 0]] }, say: "Your 17…dxe5 gave up the centre. Want to see why?" },
  { key: "lissa", name: "Lissa", face: [176, 118, 150], poses: FIG_BASE + "pets/lissa-poses.webp", rig: { head: [176, 98, 114, 114], offset: [[0, 0], [-4, 0], [2, 0], [6, 0], [-3, 0], [1, 0]] }, say: "Four positions are due today. Two of them you missed last week." }
];
// Figures: the whole cat, background cut away, fitted into a px-by-px box and standing on its
// bottom edge. No circle, no crop. data-fig="coach" follows the coach chosen in settings.
let coachKey = "tusky";
const figure = (k, px, live) => `<canvas class="fig${live ? " live" : ""}" data-fig="${k}" data-px="${px}" style="width:${px}px;height:${px}px" aria-hidden="true"></canvas>`;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Plays a state's frame sequence. Holds are timed (not polled), a state change starts the new
// sequence at once, idle and talking holds vary a little so two figures never move in step, and a
// head turn (upright <-> looking up) happens behind a blink, the way animators hide a cut.
function animate(el, draw, seq) {
  const c = el.closest("[data-state]");
  let state = null, f = 0, timer = 0, shown = null;
  const jitter = (s, ms) => (s === "thinking" ? ms : ms * (0.75 + Math.random() * 0.5));
  const show = (frame) => { if (frame !== shown) { draw(frame); shown = frame; } };
  const tick = () => {
    if (!el.isConnected) return mo.disconnect();
    const list = seq[state], [frame, ms] = list[f % list.length];
    show(frame);
    f++;
    if (!still) timer = setTimeout(tick, jitter(state, ms));
  };
  const enter = () => {
    const s = c.dataset.state;
    if (s === state) return;
    state = s; f = 0; clearTimeout(timer);
    const next = seq[s][0][0];
    // turning the head: close the eyes first, swap the head while they're shut
    if (!still && shown !== null && draw.turns(shown, next)) { show(1); timer = setTimeout(tick, 110); }
    else tick();
  };
  const mo = new MutationObserver(enter);
  mo.observe(c, { attributes: true, attributeFilter: ["data-state"] });
  enter();
}
// Pose sheets: 3x2 frames painted together. 0 rest, 1 blink, 2 look up, 3 eyes half shut,
// 4 mouth open, 5 mouth wide. The painter redraws the whole cat in every cell, so fur and body
// drift a little between cells. To keep one consistent cat, the body always comes from frame 0
// and only the head is blended in from the pose (never a limb: the body already has both paws), lined up on
// frame 0's head and feathered into the fur. Frames crossfade over 90 ms.
const SEQ = {
  idle: [[0, 3400], [1, 150], [0, 2600], [1, 130], [0, 170], [1, 130]],
  thinking: [[2, 1800], [3, 1400], [2, 1000], [3, 160], [2, 1600]],
  talking: [[4, 170], [0, 120], [5, 260], [4, 150], [0, 140], [4, 190], [0, 300], [5, 230], [0, 130]]
};
// The painter's sheets are opaque. Cut each cell's background away by flooding in from the cell's
// edge (so the dark eyes and nose inside the cat stay), then fade the fur pixels that touch it.
function keyCell(g, w, h) {
  const px = g.getImageData(0, 0, w, h), d = px.data, bg = new Uint8Array(w * h), q = [];
  const isBg = (i) => { const l = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; return d[i * 4 + 3] < 10 || l < 70 || (l < 110 && d[i * 4 + 2] > d[i * 4] + 6); };
  for (let x = 0; x < w; x++) q.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) q.push(y * w, y * w + w - 1);
  while (q.length) {
    const i = q.pop();
    if (bg[i] || !isBg(i)) continue;
    bg[i] = 1;
    const x = i % w;
    if (x > 0) q.push(i - 1); if (x < w - 1) q.push(i + 1); if (i >= w) q.push(i - w); if (i < w * (h - 1)) q.push(i + w);
  }
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) { d[i * 4 + 3] = 0; continue; }
    const x = i % w;
    if ((x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || bg[i - w] || bg[i + w]) {
      const l = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
      d[i * 4 + 3] = Math.max(0, Math.min(255, (l - 70) * 4));
    }
  }
  g.putImageData(px, 0, 0);
}
function poseFrames(im, p) {
  const W = im.naturalWidth / 3, H = im.naturalHeight / 2, cw = Math.round(W), ch = Math.round(H), R = p.rig;
  const cells = [0, 1, 2, 3, 4, 5].map((f) => {
    const c = document.createElement("canvas"); c.width = cw; c.height = ch;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(im, (f % 3) * W + 6, Math.floor(f / 3) * H + 6, cw - 12, ch - 12, 6, 6, cw - 12, ch - 12);
    try { keyCell(g, cw, ch); } catch { /* a sheet without CORS can't be read; it keeps its background */ }
    return c;
  });
  // The body always comes from frame 0; only the head is taken from the pose, lined up on frame 0's
  // head. The mix weight is the larger of two masks: a soft ellipse round the face (cheeks, chin and
  // neck blend into frame 0's fur) and everything above eye level across the head's width, colour
  // and transparency both, so where the pose has no ear frame 0's ear is gone too.
  // Line each pose's head up on the head it swaps with, by matching outlines: blink and mouth poses
  // on the rest head, half-shut eyes on the looking-up head. The looking-up head itself is tilted,
  // so it keeps the rig's hand-set offset (lined up at the neck). Coarse 2 px search, then 1 px.
  const OFF = R.offset.map((o) => o.slice());
  try {
    const al = cells.map((c) => c.getContext("2d").getImageData(0, 0, cw, ch).data);
    const [hx, hy, rx, ry] = R.head;
    const miss = (A, B, dx, dy) => {
      let n = 0, d = 0;
      for (let y = Math.max(0, hy - ry); y < Math.min(ch, hy + ry * 0.9); y += 3) for (let x = Math.max(0, Math.round(hx - rx * 1.3)); x < Math.min(cw, hx + rx * 1.3); x += 3) {
        const sx = x - dx, sy = y - dy;
        if (sx < 0 || sy < 0 || sx >= cw || sy >= ch) continue;
        const p = A[(y * cw + x) * 4 + 3], q = B[(sy * cw + sx) * 4 + 3];
        if (p > 128 || q > 128) { n++; if (Math.abs(p - q) > 128) d++; }
      }
      return n ? d / n : 1;
    };
    const fit = (f, ref) => {
      let best = [miss(al[ref], al[f], 0, 0), 0, 0];
      for (let dx = -12; dx <= 12; dx += 2) for (let dy = -12; dy <= 12; dy += 2) { const s = miss(al[ref], al[f], dx, dy); if (s < best[0]) best = [s, dx, dy]; }
      const [, bx, by] = best;
      for (let dx = bx - 1; dx <= bx + 1; dx++) for (let dy = by - 1; dy <= by + 1; dy++) { const s = miss(al[ref], al[f], dx, dy); if (s < best[0]) best = [s, dx, dy]; }
      return [best[1] + OFF[ref][0], best[2] + OFF[ref][1]];
    };
    [1, 4, 5].forEach((f) => (OFF[f] = fit(f, 0)));
    OFF[3] = fit(3, 2);
  } catch { /* unreadable sheet: keep the rig's offsets */ }
  const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const frames = cells.map((cell, f) => {
    const c = document.createElement("canvas"); c.width = cw; c.height = ch;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(cells[0], 0, 0);
    if (!f) return c;
    const [hx, hy, rx, ry] = R.head, [dx, dy] = OFF[f];
    const x0 = Math.max(0, Math.floor(hx - rx * 1.45)), y0 = 0;
    const w = Math.min(cw, Math.ceil(hx + rx * 1.45)) - x0, h = Math.min(ch, Math.ceil(hy + ry)) - y0;
    try {
      const A = g.getImageData(x0, y0, w, h), B = cell.getContext("2d").getImageData(x0 - dx, y0 - dy, w, h), a = A.data, b = B.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const px = x0 + x, py = y0 + y, r = Math.hypot((px - hx) / rx, (py - hy) / ry);
        const face = r <= 0.72 ? 1 : sm(1, 0.72, r);
        const top = sm(hy + ry * 0.45, hy + ry * 0.12, py) * sm(rx * 1.45, rx * 1.2, Math.abs(px - hx));
        const m = Math.max(face, top);
        if (!m) continue;
        const i = (y * w + x) * 4, a1 = a[i + 3] / 255, a2 = b[i + 3] / 255, out = a1 + (a2 - a1) * m;
        for (let k = 0; k < 3; k++) a[i + k] = out ? (a[i + k] * a1 * (1 - m) + b[i + k] * a2 * m) / out : 0;
        a[i + 3] = out * 255;
      }
      g.putImageData(A, x0, y0);
    } catch { g.drawImage(cell, dx, dy); }
    return c;
  });
  // Which pairs share a head outline: those crossfade; the rest (a head turn) would show two heads
  // mid-fade, so they cut. Measured on the head's silhouette, not guessed per pose.
  const alpha = frames.map((c) => { try { return c.getContext("2d").getImageData(0, 0, cw, Math.min(ch, Math.ceil(R.head[1] + R.head[3]))).data; } catch { return null; } });
  frames.diff = frames.map((_, i) => frames.map((_, j) => {
    if (!alpha[i] || !alpha[j]) return 1;
    let n = 0, d = 0;
    for (let k = 3; k < alpha[i].length; k += 8) { if (alpha[i][k] > 128 || alpha[j][k] > 128) { n++; if (Math.abs(alpha[i][k] - alpha[j][k]) > 128) d++; } }
    return n ? d / n : 0;
  }));
  // the cat's box across every frame, so a figure is framed the same whatever the pose
  let bx0 = cw, by0 = ch, bx1 = 0, by1 = 0;
  frames.forEach((c) => {
    try {
      const d = c.getContext("2d").getImageData(0, 0, cw, ch).data;
      for (let y = 0; y < ch; y += 2) for (let x = 0; x < cw; x += 2) if (d[(y * cw + x) * 4 + 3] > 40) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
    } catch { bx0 = 0; by0 = 0; bx1 = cw; by1 = ch; }
  });
  frames.box = [bx0, by0, bx1 - bx0 + 2, by1 - by0 + 2];
  return frames;
}
