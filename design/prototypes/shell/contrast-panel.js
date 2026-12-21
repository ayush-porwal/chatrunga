/*
 * The labs' Contrast section: checks the app preview (contrast-check.js), lists what fails, outlines it on
 * the preview, and can walk every screen and its prototype presets. Markup uses the labs' own classes.
 */
import { checkDocument, clearFlags, flagAll, group, showOne } from "./contrast-check.js";

const STYLE = `
.cc-btns{display:flex!important;flex-wrap:wrap;gap:8px}
.cc-btns .lab-btn{flex:1 1 auto;white-space:nowrap}
.cc-list{list-style:none;margin:0;padding:0;display:grid;gap:4px;max-height:min(46vh,420px);overflow-y:auto;overflow-x:hidden}
.cc-list:empty{display:none}
.cc-row{all:unset;box-sizing:border-box;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 8px;align-items:center;width:100%;padding:6px 8px;border-radius:6px;border:1px solid var(--lab-line);cursor:pointer}
.cc-row:hover{background:var(--lab-raised)}
.cc-row:focus-visible{outline:2px solid var(--lab-focus);outline-offset:1px}
.cc-ratio{font:600 12px/16px ui-monospace,Menlo,monospace;color:var(--lab-fg)}
.cc-ratio small{display:block;font-weight:400;color:var(--lab-muted)}
.cc-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--lab-fg-2)}
.cc-sw{display:inline-flex;align-items:center;justify-content:center;min-width:30px;height:20px;padding:0 4px;border-radius:4px;font:600 12px/1 ui-sans-serif,system-ui,sans-serif;box-shadow:0 0 0 1px var(--lab-line-strong)}
.cc-sw:empty{display:none}
.cc-meta{grid-column:1/-1;font-size:11px;line-height:15px;color:var(--lab-muted);overflow-wrap:anywhere}
.cc-sum{display:grid;gap:2px;margin:0;padding:0;list-style:none;font-size:11.5px;color:var(--lab-muted)}
.cc-sum b{color:var(--lab-fg-2);font-weight:500}
`;

/* the prototype bar's presets: screens name them data-preset, data-data or (Repertoire's views) data-pview */
const PRESET = ".proto button[data-preset],.proto button[data-data],.proto button[data-pview]";
const presetSel = (b) => {
  const k = ["preset", "data", "pview"].find((x) => x in b.dataset);
  return `.proto button[data-${k}="${CSS.escape(b.dataset[k])}"]`;
};
const KIND = { text: "Text", icon: "Icon button", control: "Control edge", focus: "Focus ring" };
const fmt = (r) => `${r.toFixed(2)}:1`;

/** A CSS path from body, to find the same element after the screen is loaded again. */
function pathOf(el) {
  const parts = [];
  for (let e = el; e && e.tagName !== "BODY"; e = e.parentElement) {
    const tag = e.tagName.toLowerCase();
    const same = e.parentElement
      ? [...e.parentElement.children].filter((c) => c.tagName === e.tagName)
      : [];
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(e) + 1})` : tag);
  }
  return `body > ${parts.join(" > ")}`;
}

/**
 * section: the element to fill. preview: from app-preview.js. screens(): [{id,label}].
 * isActive(): whether the app preview is the one showing.
 */
export function mountContrastPanel(section, { preview, screens, isActive, labelOf = (id) => id }) {
  if (!document.getElementById("cc-style")) {
    const s = Object.assign(document.createElement("style"), {
      id: "cc-style",
      textContent: STYLE
    });
    document.head.append(s);
  }
  section.innerHTML = `
    <h2 id="secContrast">Contrast</h2>
    <p class="lab-hint">Checks the previewed screen against WCAG 2.2 AA: 4.5:1 for text, 3:1 for large text, icon buttons, control edges and the focus ring.</p>
    <div class="lab-row cc-btns"><button type="button" class="lab-btn primary" data-cc="check">Check contrast</button><button type="button" class="lab-btn" data-cc="all">Check all screens</button></div>
    <label class="lab-check"><input type="checkbox" data-cc="outline" /> Outline failures on the preview</label>
    <label class="lab-check"><input type="checkbox" data-cc="auto" checked /> Check again after each change</label>
    <p class="lab-note" role="status" data-cc="summary">Not checked yet.</p>
    <ul class="cc-sum" data-cc="screens"></ul>
    <ol class="cc-list" data-cc="list" aria-label="Contrast findings"></ol>`;
  const q = (k) => section.querySelector(`[data-cc="${k}"]`);
  let findings = []; // grouped, each with where: { screen, preset }
  let running = false;
  let allScreens = false; // the list is from "Check all screens": automatic re-checks leave it alone
  let timer = 0;
  const doc = () => preview.frame.contentDocument;

  function render(perScreen) {
    const fails = findings.filter((f) => !f.manual);
    const manual = findings.filter((f) => f.manual);
    const n = fails.reduce((t, f) => t + f.count, 0);
    q("summary").textContent = !findings.length
      ? "No failures on what is showing."
      : `${n} failure${n === 1 ? "" : "s"} in ${fails.length} group${fails.length === 1 ? "" : "s"}${manual.length ? `, ${manual.length} to look at by hand` : ""}.`;
    q("screens").replaceChildren(
      ...(perScreen ?? []).map((s) => {
        const li = document.createElement("li");
        const b = Object.assign(document.createElement("b"), { textContent: s.name });
        li.append(
          b,
          `: ${s.fails} failure${s.fails === 1 ? "" : "s"}${s.manual ? `, ${s.manual} by hand` : ""}`
        );
        return li;
      })
    );
    q("list").replaceChildren(
      ...findings.map((f, i) => {
        const li = document.createElement("li");
        const where = f.where
          ? `${labelOf(f.where.screen)}${f.where.preset ? ` (${f.where.preset})` : ""}`
          : "";
        const more = f.count > 1 ? ` · ${f.count} like it` : "";
        li.innerHTML = `<button type="button" class="cc-row" data-i="${i}"><span class="cc-ratio"></span><span class="cc-text"></span><span class="cc-sw"></span><span class="cc-meta"></span></button>`;
        const b = li.firstChild;
        b.querySelector(".cc-ratio").innerHTML = f.manual
          ? "Look<small>by hand</small>"
          : `${fmt(f.ratio)}<small>needs ${f.need}:1</small>`;
        b.querySelector(".cc-text").textContent = f.text || "(no text)";
        // a sample of the pair as painted; "by hand" rows have no single backdrop to show
        if (!f.manual)
          Object.assign(b.querySelector(".cc-sw"), {
            textContent: "Aa",
            style: `color:${f.fg};background:${f.bg}`
          });
        b.querySelector(".cc-meta").textContent =
          `${KIND[f.kind]}${f.manual ? `: ${f.manual}` : ` · ${f.fg} on ${f.bg}`}${where ? ` · ${where}` : ""}${more}`;
        b.setAttribute(
          "aria-label",
          `${f.manual ? "Look by hand" : `${fmt(f.ratio)}, needs ${f.need} to 1`}: ${f.text}. ${b.querySelector(".cc-meta").textContent}`
        );
        return li;
      })
    );
    applyOutline();
  }

  function applyOutline() {
    const d = doc();
    if (!d) return;
    if (q("outline").checked)
      flagAll(
        d,
        findings.filter(
          (f) => f.where?.screen === preview.current && f.where?.preset === presetNow()
        )
      );
    else clearFlags(d, true);
  }

  const presetNow = () =>
    [...(doc()?.querySelectorAll(PRESET) ?? [])]
      .filter((b) => b.getAttribute("aria-pressed") === "true" || b.classList.contains("on"))
      .map((b) => b.textContent.trim())
      .join(" · ") || null;

  function collect(where) {
    const raw = checkDocument(doc());
    for (const f of raw) f.path = f.el ? pathOf(f.el) : null;
    return group(raw).map((g) => ({ ...g, where }));
  }

  function checkNow() {
    if (!isActive() || !doc()?.body || running) return;
    findings = collect({ screen: preview.current, preset: presetNow() });
    render();
  }

  async function checkAll() {
    if (running) return;
    running = true;
    allScreens = true;
    const back = preview.current;
    const btns = section.querySelectorAll(".cc-btns button");
    btns.forEach((b) => (b.disabled = true));
    findings = [];
    const per = [];
    try {
      for (const s of screens()) {
        q("summary").textContent = `Checking ${s.label}…`;
        await preview.load(s.id);
        const presets = [...doc().querySelectorAll(PRESET)].map((b) => ({
          key: presetSel(b),
          name: b.textContent.trim()
        }));
        const runs = presets.length ? presets : [{ key: null, name: null }];
        for (const p of runs) {
          if (p.key) {
            doc().querySelector(p.key)?.click();
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          }
          const found = collect({ screen: s.id, preset: presetNow() ?? p.name });
          findings.push(...found);
          per.push({
            name: `${s.label}${p.name ? ` · ${p.name}` : ""}`,
            fails: found.filter((f) => !f.manual).reduce((t, f) => t + f.count, 0),
            manual: found.filter((f) => f.manual).length
          });
        }
      }
      if (back) await preview.load(back);
    } finally {
      running = false;
      btns.forEach((b) => (b.disabled = false));
    }
    findings.sort((a, b) => !!a.manual - !!b.manual || (a.ratio ?? 99) - (b.ratio ?? 99));
    render(per);
  }

  async function reveal(f) {
    if (!f.path) return;
    if (f.where && f.where.screen !== preview.current) await preview.load(f.where.screen);
    if (f.where?.preset && presetNow() !== f.where.preset) {
      for (const name of f.where.preset.split(" · "))
        [...doc().querySelectorAll(PRESET)].find((b) => b.textContent.trim() === name)?.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    const el = doc().querySelector(f.path);
    if (
      !showOne(
        doc(),
        el,
        q("outline").checked,
        findings.filter((g) => g.where?.screen === preview.current)
      )
    )
      q("summary").textContent = "That part isn't on the screen any more. Check again.";
  }

  q("check").addEventListener("click", () => {
    allScreens = false;
    checkNow();
  });
  q("all").addEventListener("click", checkAll);
  q("outline").addEventListener("change", applyOutline);
  q("list").addEventListener("click", (e) => {
    const b = e.target.closest(".cc-row");
    if (b) reveal(findings[+b.dataset.i]);
  });
  // after the preview navigates, and after clicks inside it (presets, menus), re-check when asked to
  preview.frame.addEventListener("load", () => {
    changed();
    preview.frame.contentDocument?.addEventListener("click", () => changed(250));
  });

  /** Something in the preview changed: check again shortly if that is switched on. */
  function changed(delay = 450) {
    if (!q("auto").checked || running || allScreens) return;
    clearTimeout(timer);
    timer = setTimeout(checkNow, delay);
  }
  /** The lab changed a colour: an all-screens list is out of date, so the showing screen is checked again. */
  function labChanged() {
    if (running) return;
    allScreens = false;
    changed();
  }
  return { changed: labChanged, checkNow };
}
