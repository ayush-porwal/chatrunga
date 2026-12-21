/*
 * Contrast checker for the labs' app preview (WCAG 2.2 AA). It measures what is painted:
 *  - text: 4.5:1, or 3:1 when large (24 px, or 18.66 px bold);
 *  - icon-only controls and form-control edges (input, select, switch, checkbox): 3:1 (1.4.11);
 *  - the focus ring (the accent) on the shell's backgrounds: 3:1.
 * The backdrop is found under the element's own point (elementsFromPoint): translucent layers are
 * blended down to the first opaque one. Text over a picture or a gradient is listed as "look by hand"
 * instead of guessed. Dot canvases from lab-effects.js say their strongest dot colour (data-ink), so
 * text over them is measured against that too. Disabled controls are exempt, as WCAG allows.
 */
import { contrastRatio, parseColor, rgbToHex } from "../background-lab/color.js";

const SKIP = "script,style,noscript,template,.proto,.sr,.sr-only";
const blend = (top, a, under) => top.map((v, i) => v * a + under[i] * (1 - a));
const hex = (rgb) => rgbToHex(rgb.map((v) => Math.min(1, Math.max(0, v))));

function opacityOf(el, cache) {
  if (!el || el.nodeType !== 1) return 1;
  if (cache.has(el)) return cache.get(el);
  const v =
    parseFloat(el.ownerDocument.defaultView.getComputedStyle(el).opacity) *
    opacityOf(el.parentElement, cache);
  cache.set(el, v);
  return v;
}

/**
 * What is painted under (x, y) beneath `el` (el's own background included).
 * Returns { rgb, inks: [rgb…] } or { manual: reason }.
 */
function backdrop(doc, el, x, y, cache, { skipSelf = false } = {}) {
  const win = doc.defaultView;
  let stack = doc.elementsFromPoint(x, y);
  let start = stack.indexOf(el);
  if (start < 0) {
    // not hit-testable (pointer-events: none): use the nearest ancestor that is
    let a = el.parentElement;
    while (a && stack.indexOf(a) < 0) a = a.parentElement;
    if (!a) return { manual: "not on screen" };
    const chain = [];
    for (let e = el; e && e !== a; e = e.parentElement) chain.push(e);
    stack = [...chain, ...stack.slice(stack.indexOf(a))];
    start = 0;
  }
  const layers = [];
  for (const layer of stack.slice(start + (skipSelf ? 1 : 0))) {
    const cs = win.getComputedStyle(layer);
    const op = opacityOf(layer, cache);
    const tag = layer.tagName;
    if (tag === "CANVAS" && layer.dataset.ink) {
      const ink = parseColor(layer.dataset.ink);
      layers.push({ ink: ink.rgb, a: ink.alpha * op });
      continue;
    }
    if (
      layer !== el &&
      (tag === "IMG" || tag === "CANVAS" || tag === "VIDEO" || tag === "IFRAME")
    ) {
      if (op > 0.05)
        return { manual: tag === "CANVAS" ? "text over a drawing" : "text over a picture" };
      continue;
    }
    if (cs.backgroundImage && cs.backgroundImage !== "none" && op > 0.05)
      return { manual: "text over a gradient or picture" };
    const bg = parseColor(cs.backgroundColor);
    const a = bg.alpha * op;
    if (a <= 0.004) continue;
    layers.push({ rgb: bg.rgb, a });
    if (a >= 0.996) break;
  }
  let rgb = [1, 1, 1];
  let inkRgb = null;
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i];
    if (l.ink) inkRgb = blend(l.ink, l.a, rgb);
    else {
      rgb = blend(l.rgb, l.a, rgb);
      if (inkRgb) inkRgb = blend(l.rgb, l.a, inkRgb);
    }
  }
  return { rgb, inks: inkRgb ? [inkRgb] : [] };
}

const visible = (el) =>
  el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
const inView = (r, win) =>
  r.width > 1 &&
  r.height > 1 &&
  r.bottom > 0 &&
  r.right > 0 &&
  r.top < win.innerHeight &&
  r.left < win.innerWidth;
const centre = (r, win) => [
  Math.min(win.innerWidth - 1, Math.max(0, r.left + r.width / 2)),
  Math.min(win.innerHeight - 1, Math.max(0, r.top + r.height / 2))
];
const hits = (doc, el, x, y) => {
  const hit = doc.elementFromPoint(x, y);
  return (
    !!hit &&
    (hit === el ||
      el.contains(hit) ||
      (hit.contains(el) && doc.defaultView.getComputedStyle(el).pointerEvents === "none"))
  );
};
const label = (el) =>
  (
    el.getAttribute("aria-label") ||
    el.textContent ||
    el.getAttribute("title") ||
    el.tagName.toLowerCase()
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 70);
const disabled = (el) => !!el.closest(":disabled,[aria-disabled=true],[inert]");

function measure(fgRgb, fgA, back) {
  const fg = blend(fgRgb, fgA, back.rgb);
  let ratio = contrastRatio(fg, back.rgb);
  let bg = back.rgb;
  for (const ink of back.inks) {
    const r = contrastRatio(blend(fgRgb, fgA, ink), ink);
    if (r < ratio) {
      ratio = r;
      bg = ink;
    }
  }
  return { ratio, fg, bg };
}

/** Check one document. Returns a list of findings (failures and "look by hand"). */
export function checkDocument(doc) {
  const win = doc.defaultView;
  const cache = new Map();
  const out = [];
  const seen = new Set();

  /* text */
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || seen.has(el) || !node.nodeValue.trim() || el.closest(SKIP)) continue;
    seen.add(el);
    if (disabled(el) || !visible(el)) continue;
    const range = doc.createRange();
    range.selectNodeContents(node);
    const r = [...range.getClientRects()].find((x) => inView(x, win));
    if (!r) continue;
    const [x, y] = centre(r, win);
    if (!hits(doc, el, x, y)) continue;
    const cs = win.getComputedStyle(el);
    const fg = parseColor(cs.color);
    const fgA = fg.alpha * opacityOf(el, cache);
    if (fgA < 0.05) continue;
    const size = parseFloat(cs.fontSize);
    const large = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
    const need = large ? 3 : 4.5;
    const back = backdrop(doc, el, x, y, cache);
    if (back.manual) {
      out.push({ kind: "text", el, text: label(el), manual: back.manual, need, fg: hex(fg.rgb) });
      continue;
    }
    const m = measure(fg.rgb, fgA, back);
    if (m.ratio < need - 0.005)
      out.push({
        kind: "text",
        el,
        text: label(el),
        ratio: m.ratio,
        need,
        fg: hex(m.fg),
        bg: hex(m.bg)
      });
  }

  /* icon-only controls: the icon is what identifies them */
  for (const el of doc.querySelectorAll(
    "button,a[href],[role=button],[role=tab],[role=menuitem],[role=radio],[role=checkbox]"
  )) {
    if (el.closest(SKIP) || disabled(el) || el.textContent.trim() || !visible(el)) continue;
    const svg = el.querySelector("svg");
    if (!svg) continue;
    const r = svg.getBoundingClientRect();
    if (!inView(r, win)) continue;
    const [x, y] = centre(r, win);
    if (!hits(doc, el, x, y)) continue;
    const cs = win.getComputedStyle(svg);
    const stroke = cs.stroke && cs.stroke !== "none" ? cs.stroke : cs.color;
    const fg = parseColor(stroke);
    const back = backdrop(doc, el, x, y, cache);
    if (back.manual) continue;
    const m = measure(fg.rgb, fg.alpha * opacityOf(svg, cache), back);
    if (m.ratio < 2.995)
      out.push({
        kind: "icon",
        el,
        text: label(el),
        ratio: m.ratio,
        need: 3,
        fg: hex(m.fg),
        bg: hex(m.bg)
      });
  }

  /* Form-control edges: where nothing but the edge shows the control (a text field's box, a switch or a
     checkbox without words), the border or the fill must stand out from what is around. Buttons, selects,
     segmented options and pills are identified by their words, so 1.4.11 asks nothing of their edge. */
  const FIELDS =
    "input:not([type=hidden],[type=checkbox],[type=radio],[type=range],[type=button],[type=submit],[type=reset],[type=color],[type=file]),textarea,[role=switch],[role=checkbox],[role=radio]";
  for (const el of doc.querySelectorAll(FIELDS)) {
    if (el.closest(SKIP) || disabled(el) || !visible(el)) continue;
    if (el.matches("[role]") && (el.textContent.trim() || el.querySelector("svg"))) continue; // words or an icon (checked above)
    // a text field that shows words (placeholder, value) or an icon is identified by them
    const box =
      el.closest("label") &&
      el.closest("label").contains(el) &&
      el.closest("label").getBoundingClientRect().height < el.getBoundingClientRect().height + 16
        ? el.closest("label")
        : el;
    if (!el.matches("[role]") && (el.placeholder || el.value || box.querySelector("svg"))) continue;
    const r = box.getBoundingClientRect();
    if (!inView(r, win)) continue;
    const [x, y] = centre(r, win);
    const outer = backdrop(doc, box, x, y, cache, { skipSelf: true });
    if (outer.manual) continue;
    const cs = win.getComputedStyle(box);
    const fill = parseColor(cs.backgroundColor);
    const own = blend(fill.rgb, fill.alpha, outer.rgb);
    let best = contrastRatio(own, outer.rgb);
    let fgShown = own;
    const bw = parseFloat(cs.borderTopWidth);
    if (bw >= 1 && cs.borderTopStyle !== "none") {
      const b = parseColor(cs.borderTopColor);
      const edge = blend(b.rgb, b.alpha, outer.rgb);
      const er = contrastRatio(edge, outer.rgb);
      if (er > best) {
        best = er;
        fgShown = edge;
      }
    }
    // a switch's or checkbox's thumb or tick (a pseudo-element) shows it as well
    for (const pseudo of ["::before", "::after"]) {
      const ps = win.getComputedStyle(box, pseudo);
      if (ps.content === "none" || ps.display === "none") continue;
      const pf = parseColor(ps.backgroundColor);
      if (pf.alpha < 0.05) continue;
      const shown = blend(pf.rgb, pf.alpha, own);
      const pr = Math.max(contrastRatio(shown, outer.rgb), contrastRatio(shown, own));
      if (pr > best) {
        best = pr;
        fgShown = shown;
      }
    }
    if (best < 2.995)
      out.push({
        kind: "control",
        el,
        text: label(el),
        ratio: best,
        need: 3,
        fg: hex(fgShown),
        bg: hex(outer.rgb)
      });
  }

  /* the focus ring: the shell outlines focus in the accent */
  const root = win.getComputedStyle(doc.documentElement);
  const ring = parseColor(root.getPropertyValue("--color-accent").trim() || "#000").rgb;
  for (const [name, title] of [
    ["canvas", "the page"],
    ["surface", "cards"],
    ["chrome", "the window frame"],
    ["surface-raised", "menus"]
  ]) {
    const v = root.getPropertyValue(`--color-${name}`).trim();
    if (!v) continue;
    const bg = parseColor(v).rgb;
    const ratio = contrastRatio(ring, bg);
    if (ratio < 2.995)
      out.push({
        kind: "focus",
        el: null,
        text: `Focus ring on ${title}`,
        ratio,
        need: 3,
        fg: hex(ring),
        bg: hex(bg)
      });
  }
  return out;
}

/** Same colours, same need and same kind of element: one row with a count. */
export function group(findings) {
  const map = new Map();
  for (const f of findings) {
    const k = [
      f.kind,
      f.manual ?? "",
      f.fg,
      f.bg ?? "",
      f.need,
      f.el?.className?.baseVal ?? f.el?.className ?? "",
      f.manual ? f.text : ""
    ].join("|");
    const g = map.get(k);
    if (g) g.count++;
    else map.set(k, { ...f, count: 1, els: [f.el] });
    if (g && f.el) g.els.push(f.el);
  }
  return [...map.values()].sort(
    (a, b) => !!a.manual - !!b.manual || (a.ratio ?? 99) - (b.ratio ?? 99)
  );
}

const FLAG_STYLE =
  "[data-cc-flag]{outline:2px dashed #ff2d6f!important;outline-offset:1px!important}[data-cc-flag=on]{outline:3px solid #ff2d6f!important;outline-offset:2px!important}";
function flagStyle(doc) {
  if (!doc.getElementById("cc-flag-style")) {
    const s = doc.createElement("style");
    s.id = "cc-flag-style";
    s.textContent = FLAG_STYLE;
    doc.head.append(s);
  }
}
/** Remove the outlines; `keepPicked` keeps the one a list row picked (a re-check must not drop it). */
export function clearFlags(doc, keepPicked = false) {
  doc
    ?.querySelectorAll(keepPicked ? '[data-cc-flag=""]' : "[data-cc-flag]")
    .forEach((e) => e.removeAttribute("data-cc-flag"));
}
export function flagAll(doc, groups) {
  flagStyle(doc);
  clearFlags(doc, true);
  for (const g of groups)
    for (const el of g.els)
      if (el?.isConnected && !g.manual && el.getAttribute("data-cc-flag") !== "on")
        el.setAttribute("data-cc-flag", "");
}
export function showOne(doc, el, keepAll, groups) {
  if (!el?.isConnected) return false;
  flagStyle(doc);
  if (keepAll) flagAll(doc, groups);
  else clearFlags(doc);
  const smooth = !doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", inline: "nearest", behavior: smooth ? "smooth" : "auto" });
  el.setAttribute("data-cc-flag", "on");
  return true;
}
