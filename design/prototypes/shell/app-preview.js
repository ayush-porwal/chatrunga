/*
 * Real app screens inside a lab: an <iframe> of a screen prototype (same origin), so the lab's saved
 * choices reach it through theme-bridge.js and its storage events. The frame keeps at least
 * MIN_WIDTH of layout and scales down to fit the lab's stage, so nothing scrolls sideways.
 */

/** Screens that may exist, in sidebar order; probeScreens() keeps the ones that are there. */
const CANDIDATES = [
  ["home", "Home"],
  ["play", "Play"],
  ["analysis", "Analysis"],
  ["review", "Review"],
  ["openings", "Openings"],
  ["repertoire", "Repertoire"],
  ["prep", "Prep"],
  ["insights", "Insights"],
  ["training", "Training"]
];
const MIN_WIDTH = 1024;

/** Absolute URL of a screen, from this file's folder (labs sit beside shell/). */
export const screenUrl = (id) => new URL(`../${id}/`, import.meta.url).href;

export async function probeScreens() {
  const found = await Promise.all(
    CANDIDATES.map(async ([id, label]) => {
      try {
        const res = await fetch(screenUrl(id), { method: "HEAD", cache: "no-store" });
        return res.ok ? { id, label } : null;
      } catch {
        return null;
      }
    })
  );
  const list = found.filter(Boolean);
  return list.length ? list : [{ id: "home", label: "Home" }];
}

/** Fill a <select> with the screens and keep an "Open in app" link pointing at the picked one. */
export function fillScreenPicker(select, link, screens, current) {
  select.replaceChildren(...screens.map((s) => new Option(s.label, s.id)));
  select.value = screens.some((s) => s.id === current) ? current : screens[0].id;
  link.href = screenUrl(select.value);
  return select.value;
}

/** Which screen a URL shows ("home" for …/home/?x=1), or null outside the screens. */
export function screenOf(url) {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    const id = parts.at(-1) === "index.html" ? parts.at(-2) : parts.at(-1);
    return CANDIDATES.some(([c]) => c === id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * An iframe in `host` (positioned) that shows one screen at a time. The screen is the whole app: its
 * sidebar and links navigate inside the frame, and onNavigate(id) reports where it went.
 */
export function createPreview(host, title = "App preview", onNavigate = () => {}) {
  const frame = document.createElement("iframe");
  frame.className = "app-preview";
  frame.title = title;
  frame.hidden = true;
  Object.assign(frame.style, {
    position: "absolute",
    left: "0",
    top: "0",
    border: "0",
    transformOrigin: "0 0",
    background: "transparent"
  });
  host.append(frame);
  let id = null;
  let waiting = [];
  frame.addEventListener("load", () => {
    let here = null;
    try {
      here = screenOf(frame.contentWindow.location.href);
    } catch {
      /* not our origin: leave the picker as it is */
    }
    if (here) {
      id = here;
      onNavigate(here);
    }
    const done = waiting;
    waiting = [];
    done.forEach((fn) => fn());
  });

  function fit() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    const logical = Math.max(w, MIN_WIDTH);
    const scale = w / logical;
    frame.style.width = `${logical}px`;
    frame.style.height = `${h / scale}px`;
    frame.style.transform = scale < 1 ? `scale(${scale})` : "";
  }
  new ResizeObserver(fit).observe(host);

  return {
    frame,
    show(next) {
      frame.hidden = false;
      if (next !== id) {
        id = next;
        frame.src = screenUrl(next);
      }
      fit();
    },
    hide() {
      frame.hidden = true;
    },
    /** Load a screen (optionally with a query) and resolve once it has painted and its fonts are in. */
    load(next, query = "") {
      frame.hidden = false;
      fit();
      id = next;
      return new Promise((resolve) => {
        waiting.push(async () => {
          try {
            await frame.contentDocument.fonts.ready;
          } catch {
            /* fonts unavailable: measure what is there */
          }
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        });
        frame.src = screenUrl(next) + query;
      });
    },
    get current() {
      return id;
    }
  };
}
