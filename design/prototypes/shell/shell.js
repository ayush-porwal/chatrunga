// App shell for every screen prototype. A page is just <body data-place="Home" data-nav="Home">
// <main>…</main> [prototype controls]; this wraps it in the sidebar, the per-column top bar, the
// content panel and the coach column, and runs the shell's behaviour: sidebar fold (⌘\\), coach
// column (⌘J), resize handles, and notifications (bell, list, toasts). Load it before chat.js.
(() => {
// the labs' saved theme and background. With a saved theme the page stays hidden until the bridge has run,
// so a light theme doesn't flash dark first (a 400 ms cap keeps a slow load from hiding the screen).
{
  let saved = false;
  try { saved = !!localStorage.getItem("ashwamat:theme"); } catch { /* storage off: built-in theme */ }
  const show = () => document.documentElement.style.removeProperty("visibility");
  if (saved) { document.documentElement.style.visibility = "hidden"; setTimeout(show, 400); }
  document.head.append(Object.assign(document.createElement("script"), { src: new URL("theme-bridge.js", document.currentScript.src).href, onload: show, onerror: show }));
  // Patterns and loaders (patterns.js): loaded before the screen's own script runs, so SHELL.patterns is there
  // for it; data-loader / data-pattern hosts draw by themselves either way.
  const base = document.currentScript.src;
  if (!document.querySelector('link[href$="shell/patterns.css"]')) document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: new URL("patterns.css", base).href }));
  if (!window.ASH_PATTERNS && !document.querySelector('script[src$="shell/patterns.js"]')) {
    const src = new URL("patterns.js", base).href;
    // oxlint-disable-next-line no-document-write -- same-origin and parser-time only: the next script needs the API
    if (document.readyState === "loading") document.write(`<script src="${src}"><\/script>`);
    else document.head.append(Object.assign(document.createElement("script"), { src }));
  }
}
const ICONS = Object.assign({"circle-help": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3\"/><path d=\"M12 17h.01\"/>", "house": "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"/><path d=\"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>", "swords": "<polyline points=\"14.5 17.5 3 6 3 3 6 3 17.5 14.5\"/><line x1=\"13\" x2=\"19\" y1=\"19\" y2=\"13\"/><line x1=\"16\" x2=\"20\" y1=\"16\" y2=\"20\"/><line x1=\"19\" x2=\"21\" y1=\"21\" y2=\"19\"/><polyline points=\"14.5 6.5 18 3 21 3 21 6 17.5 9.5\"/><line x1=\"5\" x2=\"9\" y1=\"14\" y2=\"18\"/><line x1=\"7\" x2=\"4\" y1=\"17\" y2=\"20\"/><line x1=\"3\" x2=\"5\" y1=\"19\" y2=\"21\"/>", "microscope": "<path d=\"M6 18h8\"/><path d=\"M3 22h18\"/><path d=\"M14 22a7 7 0 1 0 0-14h-1\"/><path d=\"M9 14h2\"/><path d=\"M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z\"/><path d=\"M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3\"/>", "chart-spline": "<path d=\"M3 3v16a2 2 0 0 0 2 2h16\"/><path d=\"M7 16c.5-2 1.5-7 4-7 2 0 2 3 4 3 2.5 0 4.5-5 5-7\"/>", "book-marked": "<path d=\"M10 2v8l3-3 3 3V2\"/><path d=\"M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20\"/>", "puzzle": "<path d=\"M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z\"/>", "database": "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5V19A9 3 0 0 0 21 19V5\"/><path d=\"M3 12A9 3 0 0 0 21 12\"/>", "radio": "<path d=\"M16.247 7.761a6 6 0 0 1 0 8.478\"/><path d=\"M19.075 4.933a10 10 0 0 1 0 14.134\"/><path d=\"M4.925 19.067a10 10 0 0 1 0-14.134\"/><path d=\"M7.753 16.239a6 6 0 0 1 0-8.478\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/>", "settings": "<path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>", "search": "<path d=\"m21 21-4.34-4.34\"/><circle cx=\"11\" cy=\"11\" r=\"8\"/>", "chevron-left": "<path d=\"m15 18-6-6 6-6\"/>", "chevron-right": "<path d=\"m9 18 6-6-6-6\"/>", "panel-left": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 3v18\"/>", "graduation-cap": "<path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\"/><path d=\"M22 10v6\"/><path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\"/>", "ellipsis": "<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/><circle cx=\"5\" cy=\"12\" r=\"1\"/>", "arrow-left-right": "<path d=\"M8 3 4 7l4 4\"/><path d=\"M4 7h16\"/><path d=\"m16 21 4-4-4-4\"/><path d=\"M20 17H4\"/>", "chevron-down": "<path d=\"m6 9 6 6 6-6\"/>", "plus": "<path d=\"M5 12h14\"/><path d=\"M12 5v14\"/>", "x": "<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>", "refresh-cw": "<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/><path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\"/><path d=\"M8 16H3v5\"/>", "upload": "<path d=\"M12 3v12\"/><path d=\"m17 8-5-5-5 5\"/><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/>", "command": "<path d=\"M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3\"/>", "user": "<path d=\"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2\"/><circle cx=\"12\" cy=\"7\" r=\"4\"/>", "circle-play": "<path d=\"M9 9.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997A1 1 0 0 1 9 14.996z\"/><circle cx=\"12\" cy=\"12\" r=\"10\"/>", "compass": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z\"/>", "clock": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6l4 2\"/>", "check": "<path d=\"M20 6 9 17l-5-5\"/>", "trending-down": "<path d=\"M16 17h6v-6\"/><path d=\"m22 17-8.5-8.5-5 5L2 7\"/>", "target": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"12\" cy=\"12\" r=\"6\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/>", "download": "<path d=\"M12 15V3\"/><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><path d=\"m7 10 5 5 5-5\"/>", "link": "<path d=\"M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71\"/><path d=\"M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71\"/>", "circle-dot": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/>", "bell": "<path d=\"M10.268 21a2 2 0 0 0 3.464 0\"/><path d=\"M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326\"/>", "zap": "<path d=\"M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z\"/>"}, {
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  "cloud-off": '<path d="m2 2 20 20"/><path d="M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193"/><path d="M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07"/>',
  "chevron-up": '<path d="m18 15-6-6-6 6"/>',
  "circle-check": '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
});
const ic = (n, s = 16) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${s <= 12 ? 2.25 : s <= 14 ? 2 : 1.75}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ""}</svg>`;
const HEAD = "<header class=\"tb\"><span class=\"wc\"><span class=\"lights\"><i></i><i></i><i></i></span><button class=\"ib tog\" data-act=\"sidebar\" aria-label=\"Toggle sidebar\" aria-keyshortcuts=\"Meta+Backslash\" title=\"Toggle sidebar \u2318\\\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 3v18\"/></svg></button></span><span class=\"nav\"><button type=\"button\" class=\"ib\" aria-label=\"Back\" data-nav=\"back\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6\"/></svg></button><button type=\"button\" class=\"ib\" aria-label=\"Forward\" data-nav=\"fwd\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"/></svg></button><h1 class=\"place\"></h1><span class=\"grow\"></span><button type=\"button\" class=\"job\" data-act=\"job\" aria-label=\"Reviewing 2 of 5 games, open Games\"><span class=\"jobld\" data-loader=\"bar\" data-size=\"sm\" data-value=\"2\" data-max=\"5\" data-key=\"shell-job\" aria-hidden=\"true\"></span><span class=\"jobt\">Reviewing 2 of 5 games</span></button><button class=\"ib bell\" data-act=\"bell\" aria-haspopup=\"dialog\" aria-expanded=\"false\" aria-controls=\"npop\" aria-label=\"Notifications\" title=\"Notifications\">BELL<i class=\"ndot\" hidden></i></button><button class=\"ib\" data-act=\"coach\" aria-label=\"Coach\" aria-keyshortcuts=\"Meta+J\" aria-expanded=\"false\" aria-controls=\"coachcol\" title=\"Coach \u2318J\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\"/><path d=\"M22 10v6\"/><path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\"/></svg></button></span></header><div class=\"rz sb-rz\" role=\"separator\" aria-orientation=\"vertical\" aria-label=\"Sidebar width\" tabindex=\"0\" data-rz=\"sb\"></div><nav class=\"sb\" aria-label=\"Main\"><div class=\"brand\"><span class=\"mark\"></span><span class=\"bn\">Ashwamat</span><button type=\"button\" class=\"ib\" data-act=\"search\" aria-label=\"Search\" aria-keyshortcuts=\"Meta+K\" title=\"Search \u2318K\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m21 21-4.34-4.34\"/><circle cx=\"11\" cy=\"11\" r=\"8\"/></svg></button></div><div class=\"ng\"><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"/><path d=\"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/></svg><span>Home</span></button><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><polyline points=\"14.5 17.5 3 6 3 3 6 3 17.5 14.5\"/><line x1=\"13\" x2=\"19\" y1=\"19\" y2=\"13\"/><line x1=\"16\" x2=\"20\" y1=\"16\" y2=\"20\"/><line x1=\"19\" x2=\"21\" y1=\"21\" y2=\"19\"/><polyline points=\"14.5 6.5 18 3 21 3 21 6 17.5 9.5\"/><line x1=\"5\" x2=\"9\" y1=\"14\" y2=\"18\"/><line x1=\"7\" x2=\"4\" y1=\"17\" y2=\"20\"/><line x1=\"3\" x2=\"5\" y1=\"19\" y2=\"21\"/></svg><span>Play</span><b class=\"n\">2</b></button><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 18h8\"/><path d=\"M3 22h18\"/><path d=\"M14 22a7 7 0 1 0 0-14h-1\"/><path d=\"M9 14h2\"/><path d=\"M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z\"/><path d=\"M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3\"/></svg><span>Analysis</span></button><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 3v16a2 2 0 0 0 2 2h16\"/><path d=\"M7 16c.5-2 1.5-7 4-7 2 0 2 3 4 3 2.5 0 4.5-5 5-7\"/></svg><span>Games</span></button><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5\"/><path d=\"M9 18h6\"/><path d=\"M10 22h4\"/></svg><span>Insights</span></button></div><div class=\"ng\"><span class=\"gl\" id=\"ng-train\">Train</span><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M10 2v8l3-3 3 3V2\"/><path d=\"M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20\"/></svg><span>Repertoire</span><b class=\"n\">4</b></button><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><line x1=\"22\" x2=\"18\" y1=\"12\" y2=\"12\"/><line x1=\"6\" x2=\"2\" y1=\"12\" y2=\"12\"/><line x1=\"12\" x2=\"12\" y1=\"6\" y2=\"2\"/><line x1=\"12\" x2=\"12\" y1=\"22\" y2=\"18\"/></svg><span>Prep</span></button><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z\"/></svg><span>Puzzles</span></button><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M14.4 14.4 9.6 9.6\"/><path d=\"M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z\"/><path d=\"m21.5 21.5-1.4-1.4\"/><path d=\"M3.9 3.9 2.5 2.5\"/><path d=\"M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z\"/></svg><span>Training</span></button></div><div class=\"ng\"><span class=\"gl\" id=\"ng-explore\">Explore</span><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z\"/></svg><span>Openings</span></button><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5V19A9 3 0 0 0 21 19V5\"/><path d=\"M3 12A9 3 0 0 0 21 12\"/></svg><span>Databases</span></button><button class=\"ni\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M16.247 7.761a6 6 0 0 1 0 8.478\"/><path d=\"M19.075 4.933a10 10 0 0 1 0 14.134\"/><path d=\"M4.925 19.067a10 10 0 0 1 0-14.134\"/><path d=\"M7.753 16.239a6 6 0 0 1 0-8.478\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/></svg><span>Broadcasts</span></button></div><span class=\"grow\"></span><div class=\"acct\"><span class=\"av2\" data-avatar=\"me\">A</span><span class=\"an\"><b>ayush</b><span>Synced just now</span></span><button type=\"button\" class=\"ib\" data-act=\"settings\" aria-label=\"Settings\" title=\"Settings\"><svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg></button></div></nav>".replace("BELL", ic("bell"));
const TAIL = "<div class=\"rz co\" role=\"separator\" aria-orientation=\"vertical\" aria-label=\"Coach width\" tabindex=\"0\" data-rz=\"coach\"></div><aside class=\"coachcol\" id=\"coachcol\" aria-label=\"Coach\"><div><div class=\"dock\"><div data-chat=\"dock\" data-seed=\"none\"></div></div></div></aside>";
const D = document.body.dataset, main = document.querySelector("body > main");
const app = document.createElement("div");
app.className = "app";
app.innerHTML = HEAD;
const mw = document.createElement("div");
mw.className = "mw";
mw.append(main);
app.append(mw);
app.insertAdjacentHTML("beforeend", TAIL);
document.body.prepend(app);
/* The screen's one <h1> is the top-bar place name. A screen that has an <h1> of its own (Openings'
   opening name, a Training session) keeps that one: the place name then stops being a heading. */
const placeEl = app.querySelector(".place");
placeEl.textContent = D.place || "";
const oneH1 = () => { const own = !!main.querySelector("h1"); if (own !== (placeEl.getAttribute("role") === "none")) own ? placeEl.setAttribute("role", "none") : placeEl.removeAttribute("role"); };
oneH1();
new MutationObserver(oneH1).observe(main, { childList: true, subtree: true });
const here = D.nav || D.place;
/* screens that exist as prototypes are real links; the rest stay buttons and say they aren't built */
const ROUTES = { Home: "../home/", Play: "../play/", Games: "../review/", Analysis: "../analysis/", Insights: "../insights/", Repertoire: "../repertoire/", Prep: "../prep/", Training: "../training/", Openings: "../openings/" };
// The sidebar's counts: one number per screen on every page. A page that knows better calls
// SHELL.badge(name, n) and the number is kept for the session, so every screen shows the same one.
const BADGE_UNIT = { Play: "waiting", Repertoire: "due" };
const BADGE_KEY = "ashwamat:badges";
const savedBadges = (() => { try { return JSON.parse(sessionStorage.getItem(BADGE_KEY)) || {}; } catch { return {}; } })();
app.querySelectorAll(".ng").forEach((g) => { const l = g.querySelector(".gl"); if (l) { g.setAttribute("role", "group"); g.setAttribute("aria-labelledby", l.id); } });
const navName = (el) => el.querySelector("span").textContent.trim();
// the link's name carries the count's unit ("Play, 2 waiting"), kept in step with whatever sets the number
const nameLink = (el) => { const n = el.querySelector(".n"), name = navName(el); if (!n) return; const c = n.hidden ? "" : n.textContent.trim(); const v = c && c !== "0" ? `${name}, ${c} ${BADGE_UNIT[name] || "new"}` : name; if (el.getAttribute("aria-label") !== v) el.setAttribute("aria-label", v); };
app.querySelectorAll(".ni").forEach((n) => {
  const name = n.textContent.trim().replace(/\d+$/, "").trim(), on = name === here;
  let el = n;
  if (ROUTES[name]) {
    el = document.createElement("a");
    el.className = n.className;
    el.innerHTML = n.innerHTML;
    el.href = ROUTES[name];
    n.replaceWith(el);
  } else {
    el.type = "button";
    el.dataset.act = "soon";
    el.dataset.what = name;
  }
  el.classList.toggle("on", on);
  if (on) el.setAttribute("aria-current", "page");
  const b = el.querySelector(".n");
  if (b) {
    if (savedBadges[name] !== undefined) { b.textContent = savedBadges[name]; b.hidden = !savedBadges[name]; }
    nameLink(el);
    new MutationObserver(() => nameLink(el)).observe(b, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  }
});
function badge(name, count) {
  const el = [...app.querySelectorAll(".ni")].find((x) => navName(x) === name), b = el?.querySelector(".n");
  if (!b) return;
  b.textContent = count; b.hidden = !count;
  savedBadges[name] = count;
  try { sessionStorage.setItem(BADGE_KEY, JSON.stringify(savedBadges)); } catch { /* storage off: this page only */ }
}
/* back / forward behave like a browser's, and are disabled when there's nowhere to go */
const backBtn = app.querySelector('[data-nav="back"]'), fwdBtn = app.querySelector('[data-nav="fwd"]');
backBtn.addEventListener("click", () => history.back());
fwdBtn.addEventListener("click", () => history.forward());
const navState = () => {
  const N = window.navigation;
  backBtn.disabled = N && "canGoBack" in N ? !N.canGoBack : history.length < 2;
  fwdBtn.disabled = N && "canGoForward" in N ? !N.canGoForward : true;
};
navState();
window.navigation?.addEventListener?.("currententrychange", navState);
addEventListener("pageshow", navState);
if (D.coach === "none") app.querySelectorAll('[data-act="coach"], .coachcol, .rz.co').forEach((x) => x.remove());

/* ---------- coach column ---------- */
// A column beside the content while the content keeps its minimum width (data-min-content, default
// 560); below that it floats over the content's right edge instead of squeezing it.
let coachOpen = false;
const minContent = +D.minContent || 560;
function coachMode() {
  if (!app.querySelector(".coachcol")) return;
  const sb = app.classList.contains("col") ? 0 : parseFloat(getComputedStyle(app).getPropertyValue("--sbw-open")) || 220;
  app.classList.toggle("coach-over", app.clientWidth - sb - 16 - rzGet("coach") < minContent);
}
// Closed, the column is inert (out of the Tab order and the accessibility tree). Closing it while focus
// is inside sends focus back to the bar's coach button, however it was closed (×, Escape, ⌘J, a screen).
let coachFocusT = 0;
function coach(open) {
  const col = app.querySelector(".coachcol");
  const hadFocus = !!col?.contains(document.activeElement);
  coachOpen = open;
  coachMode();
  app.classList.toggle("coach-open", open);
  coachBtn()?.setAttribute("aria-expanded", open);
  if (col) col.inert = !open;
  clearTimeout(coachFocusT);
  if (open) coachFocusT = setTimeout(() => coachOpen && app.querySelector(".coachcol textarea")?.focus(), 220);
  else if (hadFocus) coachBtn()?.focus();
  dispatchEvent(new CustomEvent("shell:coach", { detail: open }));
}
const coachBtn = () => app.querySelector('[data-act="coach"]');
if (app.querySelector(".coachcol")) app.querySelector(".coachcol").inert = true;

/* ---------- sidebar ---------- */
let userSet = false;
const fold = (on) => { userSet = true; app.classList.toggle("col", on); coachMode(); };
const fit = () => { if (!userSet) app.classList.toggle("col", innerWidth < 1100); coachMode(); };
addEventListener("resize", fit);

/* ---------- resize handles ---------- */
// The sidebar goes 200–320 and folds away when dragged under 140; the coach column goes
// 320–560 and never leaves less than 560 for the content.
const RZ = {
  sb: { v: "--sbw-open", min: 200, max: 320, def: 220, dir: 1 },
  coach: { v: "--coachw", min: 320, max: 560, def: 380, dir: -1 },
};
const rzMax = (k) => k === "coach" ? (app.classList.contains("coach-over") ? RZ.coach.max : Math.max(RZ.coach.min, Math.min(RZ.coach.max, app.clientWidth - app.querySelector(".sb").offsetWidth - 16 - minContent))) : RZ.sb.max;
const rzGet = (k) => parseFloat(getComputedStyle(app).getPropertyValue(RZ[k].v)) || RZ[k].def;
function rzSet(k, w) {
  const r = RZ[k], v = Math.round(Math.max(r.min, Math.min(rzMax(k), w)));
  app.style.setProperty(r.v, v + "px");
  if (k === "coach") coachMode();
  const h = app.querySelector(`[data-rz=${k}]`);
  if (!h) return;
  h.setAttribute("aria-valuemin", r.min); h.setAttribute("aria-valuemax", rzMax(k)); h.setAttribute("aria-valuenow", v);
}
app.querySelectorAll("[data-rz]").forEach((h) => {
  const k = h.dataset.rz, r = RZ[k];
  rzSet(k, r.def);
  h.addEventListener("pointerdown", (e) => {
    e.preventDefault(); h.setPointerCapture(e.pointerId);
    const x0 = e.clientX, w0 = rzGet(k);
    h.classList.add("on"); document.body.classList.add("resizing");
    const move = (ev) => {
      const w = w0 + (ev.clientX - x0) * r.dir;
      if (k === "sb" && w < 140) { fold(true); return end(); }
      rzSet(k, w);
    };
    const end = () => { h.classList.remove("on"); document.body.classList.remove("resizing"); h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", end); h.removeEventListener("pointercancel", end); };
    h.addEventListener("pointermove", move); h.addEventListener("pointerup", end); h.addEventListener("pointercancel", end);
  });
  h.addEventListener("dblclick", () => rzSet(k, r.def));
  h.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 48 : 16, w = rzGet(k);
    const to = { ArrowLeft: w - step * r.dir, ArrowRight: w + step * r.dir, Home: r.min, End: rzMax(k), Enter: r.def }[e.key];
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation(); rzSet(k, to);
  });
});
addEventListener("resize", () => app.querySelector("[data-rz=coach]") && rzSet("coach", rzGet("coach")));

/* ---------- notifications ---------- */
// What the server and the app tell you. New ones arrive while the app runs (pushed from our
// server over the open connection); the bell lists them, urgent ones (a challenge, your move) also
// show as a toast in the content's corner until you act or close them, and as a system notification
// when the app is in the background. Each action goes where the screen exists (go), or says it isn't built.
const NOTE_SAMPLES = [
  { id: "ch", icon: "zap", title: "mehta_s challenges you", sub: "1712 · 5+3 casual · you play Black", time: "now", urgent: true, acts: ["Decline", "Accept"], go: { Accept: "../play/?state=game&opp=friend&color=black" } },
  { id: "mv", icon: "swords", title: "Your move against rao_k", sub: "Lichess · 10+0 rated · move 23", time: "4 min", urgent: true, acts: ["Rejoin"], go: { Rejoin: "../play/?state=game&opp=pool" } },
  { id: "rv", icon: "circle-check", title: "Review ready: you vs knightowl_22", sub: "91% accuracy, one mistake on move 19", time: "1 h", acts: ["Open review"], go: { "Open review": "../review/?state=done" } },
  { id: "lv", icon: "radio", title: "London Chess Classic, round 6 is live", sub: "You follow this broadcast", time: "2 h", read: true, acts: ["Watch"] },
  { id: "rp", icon: "book-marked", title: "4 repertoire positions are due", sub: "Sicilian as White", time: "Today", read: true, acts: ["Review"], go: { Review: "../repertoire/?view=practice&mode=review" } },
];
const PUSH = [
  { icon: "zap", title: "tal_fan challenges you", sub: "1655 · 3+2 rated · you play White", urgent: true, acts: ["Decline", "Accept"], go: { Accept: "../play/?state=game&opp=friend&color=white" } },
  { icon: "circle-check", title: "Review ready: you vs pawnstorm", sub: "64% accuracy, five mistakes", acts: ["Open review"], go: { "Open review": "../review/?state=done" } },
  { icon: "cloud-off", title: "Sync paused", sub: "You're offline. Changes stay on this device until you're back.", acts: [] },
  { icon: "radio", title: "Carlsen – Nakamura is live", sub: "World Rapid Championship, round 11", acts: ["Watch"] },
];
let notes = NOTE_SAMPLES.map((n) => ({ ...n })), pushed = 0;
const bell = app.querySelector('[data-act="bell"]');
const pop = document.createElement("div");
pop.className = "npop"; pop.id = "npop"; pop.hidden = true;
pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Notifications");
document.body.append(pop);
const toasts = document.createElement("div");
toasts.className = "toasts"; toasts.setAttribute("role", "region"); toasts.setAttribute("aria-live", "polite"); toasts.setAttribute("aria-label", "Notifications and messages");
mw.append(toasts);
// one quiet line for screen readers, outside everything that repaints
const said = Object.assign(document.createElement("p"), { className: "sr" });
said.setAttribute("role", "status");
document.body.append(said);
const say = (t) => { said.textContent = ""; setTimeout(() => (said.textContent = t), 60); };
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// each action names its notification, so "Accept" twice is two different buttons to a screen reader
const acts = (n) => (n.acts || []).length ? `<span class="nacts">${n.acts.map((a, i) => `<button type="button" class="btn${i === n.acts.length - 1 && n.acts.length > 1 ? " pri" : ""}" data-nact="${n.id}" data-label="${esc(a)}" aria-label="${esc(a)}: ${esc(n.title)}">${esc(a)}</button>`).join("")}</span>` : "";
// "4 min" → a machine-readable time, and "ago" for screen readers
const when = (t) => {
  const m = /^(\d+) (min|h)$/.exec(t || ""), d = new Date(Date.now() - (m ? +m[1] * (m[2] === "h" ? 36e5 : 6e4) : 0));
  return `<time datetime="${t === "Today" ? d.toISOString().slice(0, 10) : d.toISOString()}">${esc(t)}${m ? '<span class="sr"> ago</span>' : ""}</time>`;
};
// an unread item is a button that marks it read; a read one is just its text and its actions
const item = (n) => `<li class="nitem${n.read ? "" : " unread"}" data-note-row="${n.id}"><span class="nic">${ic(n.icon)}</span><span class="ntx">${n.read
  ? `<b>${esc(n.title)}</b><span>${esc(n.sub)}</span>`
  : `<button type="button" class="nopen" data-note="${n.id}"><b>${esc(n.title)}</b><span>${esc(n.sub)}</span><span class="sr">. Unread, mark as read</span></button>`}${acts(n)}</span>${when(n.time)}${n.read ? "" : '<i class="nu" aria-hidden="true"></i>'}</li>`;
function paintNotes() {
  const unread = notes.filter((n) => !n.read).length;
  bell.querySelector(".ndot").hidden = !unread;
  bell.setAttribute("aria-label", unread ? `Notifications, ${unread} unread` : "Notifications");
  const fresh = notes.filter((n) => !n.read), old = notes.filter((n) => n.read);
  pop.innerHTML = `<div class="nhead"><h2>Notifications</h2><span class="grow"></span>${unread ? '<button type="button" class="lnk" data-nall>Mark all read</button>' : ""}<button type="button" class="ib" data-act="nsettings" aria-label="Notification settings" title="Notification settings">${ic("settings")}</button></div>`
    + (!notes.length ? `<div class="nempty">${ic("bell", 20)}<b>Nothing new</b><span>Challenges, finished reviews and broadcasts you follow show up here.</span></div>`
      : `<div class="nlist">${fresh.length ? `<h3>New</h3><ul>${fresh.map(item).join("")}</ul>` : ""}${old.length ? `<h3>Earlier</h3><ul>${old.map(item).join("")}</ul>` : ""}</div>`);
}
function place() {
  const r = bell.getBoundingClientRect();
  pop.style.top = r.bottom + 6 + "px";
  pop.style.right = Math.max(8, innerWidth - r.right - 4) + "px";
}
// opens onto the list (the first unread item), not onto "Mark all read"
const firstStop = () => pop.querySelector(".nopen") || pop.querySelector(".nlist button") || pop.querySelector("button");
function openPop(open) {
  pop.hidden = !open; bell.setAttribute("aria-expanded", open);
  if (open) { paintNotes(); place(); firstStop()?.focus(); }
}
// Not modal: Tab out of it closes it and moves on; keys typed inside don't reach the screen's shortcuts.
pop.addEventListener("focusout", (e) => { if (!pop.hidden && e.relatedTarget && !pop.contains(e.relatedTarget) && e.relatedTarget !== bell) openPop(false); });
pop.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.stopPropagation(); openPop(false); bell.focus(); return; }
  if (!e.metaKey && !e.ctrlKey) e.stopPropagation();
});
// Info toasts (no actions) leave after 6 s, but never while the pointer or focus is on them.
function toast(n) {
  n = { icon: "circle-help", acts: [], ...n };
  toasts.querySelector(`[data-toast="${n.id}"]`)?.remove();
  if (toasts.children.length >= 3) toasts.firstElementChild.remove();
  toasts.insertAdjacentHTML("beforeend", `<div class="toast" data-toast="${esc(n.id)}"><span class="nic">${ic(n.icon)}</span><span class="ntx"><b>${esc(n.title)}</b>${n.sub ? `<span>${esc(n.sub)}</span>` : ""}${acts(n)}</span><button type="button" class="ib" data-tclose aria-label="Close: ${esc(n.title)}">${ic("x")}</button></div>`);
  if (n.acts.length || n.urgent) return;
  const el = toasts.lastElementChild;
  const out = () => { if (!el.isConnected) return; if (el.matches(":hover, :focus-within")) return setTimeout(out, 2000); el.remove(); };
  setTimeout(out, 6000);
}
// a control whose screen or feature isn't built yet says so
const soon = (what, sub = "") => toast({ id: "soon-" + what, icon: "circle-help", title: `${what} isn't in the prototype yet`, sub });
function push() {
  const t = PUSH[pushed++ % PUSH.length], n = { ...t, id: "p" + pushed, time: "now" };
  notes.unshift(n);
  paintNotes();
  if (n.urgent) toast(n);
  else say(`New notification: ${n.title}`);
}
// mark one read; inside the open list, focus stays on that row (or moves to the list's first stop)
const done = (id) => {
  const n = notes.find((x) => x.id === id), inPop = pop.contains(document.activeElement);
  if (n) n.read = true;
  toasts.querySelector(`[data-toast="${id}"]`)?.remove();
  paintNotes();
  if (inPop && !pop.hidden) (pop.querySelector(`[data-note-row="${id}"] button`) || firstStop())?.focus();
};
function act(id, label) {
  const n = notes.find((x) => x.id === id), to = n?.go?.[label];
  if (to) { done(id); location.href = to; return; }
  if (label === "Decline") { done(id); say(`Declined: ${n?.title || "challenge"}`); return; }
  if (label === "Watch") return soon("Broadcasts");
  soon(label);
}
paintNotes();

/* ---------- events ---------- */
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-act],[data-nact],[data-nall],[data-note],[data-tclose],[data-push]");
  if (!pop.hidden && !pop.contains(e.target) && !bell.contains(e.target)) {
    const lost = document.activeElement === document.body || pop.contains(document.activeElement);
    openPop(false);
    if (lost && !a) bell.focus();
  }
  if (!a) return;
  if (a.dataset.push !== undefined) return push();
  if (a.dataset.nact) return act(a.dataset.nact, a.dataset.label);
  if (a.dataset.nall !== undefined) { notes.forEach((n) => (n.read = true)); paintNotes(); firstStop()?.focus(); say("All notifications marked read"); return; }
  if (a.dataset.tclose !== undefined) { const t = a.closest(".toast"), had = t.contains(document.activeElement), next = t.nextElementSibling || t.previousElementSibling; t.remove(); if (had) (next?.querySelector("[data-tclose]") || bell).focus(); return; }
  if (a.dataset.note) { done(a.dataset.note); say("Marked read"); return; }
  const act2 = a.dataset.act;
  if (act2 === "bell") return openPop(pop.hidden);
  if (act2 === "coach") return coach(!coachOpen);
  if (act2 === "close-coach") { coach(false); coachBtn()?.focus(); return; }
  if (act2 === "sidebar") return fold(!app.classList.contains("col"));
  if (act2 === "soon") return soon(a.dataset.what);
  if (act2 === "search") return soon("Search");
  if (act2 === "settings") return soon("Settings");
  if (act2 === "nsettings") return soon("Notification settings");
  if (act2 === "job") { location.href = "../review/"; return; }
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "j" || e.key === "J") && e.metaKey && coachBtn()) { e.preventDefault(); coach(!coachOpen); }
  if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); soon("Search"); }
  if (e.key === "\\" && e.metaKey) fold(!app.classList.contains("col"));
  if (e.key === "Escape" && !pop.hidden) { openPop(false); bell.focus(); return; }
  if (e.key === "Escape" && coachOpen && app.querySelector(".coachcol").contains(document.activeElement) && !app.querySelector(".coachcol .pop")) { coach(false); coachBtn()?.focus(); }
});
addEventListener("resize", () => !pop.hidden && place());
fit();
// after chat.js has mounted the coach chat: its close button joins the column's header
addEventListener("DOMContentLoaded", () => {
  app.querySelector(".coachcol .chat-top")?.insertAdjacentHTML("beforeend", `<button class="icon-btn" data-act="close-coach" aria-label="Close coach" aria-keyshortcuts="Meta+J" title="Close ⌘J">${ic("x", 18)}</button>`);
  requestAnimationFrame(() => requestAnimationFrame(() => app.classList.add("ready")));
});
// prototype bar: a button folds it to a pill so it doesn't cover the screen
const pb = document.querySelector(".proto");
document.querySelectorAll(".proto[aria-label]:not([role])").forEach((p) => p.setAttribute("role", "group"));
// It starts folded (a small "Prototype" pill) so it doesn't sit over the screen's last row; opening it is
// remembered for the session.
if (pb) {
  pb.insertAdjacentHTML("beforeend", `<span class="sep"></span><button type="button" class="pmin" aria-label="Prototype controls" title="Prototype controls"></button>`);
  const pm = pb.querySelector(".pmin");
  const setMin = (min) => {
    pb.classList.toggle("min", min);
    pm.setAttribute("aria-expanded", !min);
    pm.innerHTML = min ? `Prototype ${ic("chevron-up", 14)}` : ic("chevron-down", 14);
  };
  let openSaved = false;
  try { openSaved = sessionStorage.getItem("ashwamat:proto-open") === "1"; } catch { /* storage off */ }
  setMin(!openSaved);
  pm.addEventListener("click", () => {
    const min = !pb.classList.contains("min");
    setMin(min);
    try { sessionStorage.setItem("ashwamat:proto-open", min ? "0" : "1"); } catch { /* storage off */ }
  });
}
/* A draggable divider between two docked columns, shared by every screen.
   split({ host, before, prop, side, key, min, max, label }):
   - host: the positioned element both columns sit in; the handle is placed in it
   - before: the column left of the divider (its right edge is where the handle sits)
   - prop: the CSS custom property that holds the width (set on host), e.g. "--rw"
   - side: "right" when prop is the right column's width, "left" when it is the left one's
   - key: where the width is remembered; min/max: px, max may be a function of the host width
   Drag, or focus it and use ←/→ (Shift for bigger steps), Home/End; Enter or double-click resets.
   It calls onChange(width|null) after every change; null means "back to the page's default". */
function split({ host, before, prop, side = "right", key, min = 280, max = (W) => W - 320, label = "Panel width", onChange }) {
  const h = document.createElement("div");
  h.className = "rz rz-split";
  Object.assign(h, { tabIndex: 0, title: "Drag to resize · double-click to reset" });
  h.setAttribute("role", "separator"); h.setAttribute("aria-orientation", "vertical"); h.setAttribute("aria-label", label);
  if (getComputedStyle(host).position === "static") host.style.position = "relative";
  host.append(h);
  let watched = null;
  const ro = new ResizeObserver(() => { const v = parseFloat(host.style.getPropertyValue(prop)); if (v && v > hi()) set(hi(), false); place(); });
  const W = () => host.clientWidth, hi = () => Math.max(min, typeof max === "function" ? max(W()) : max);
  const place = () => {
    const b = typeof before === "function" ? before() : before;
    if (!b || !b.isConnected || !b.offsetWidth) { h.hidden = true; return; }
    if (b !== watched) { watched = b; ro.observe(b); } // the column can change size without the host changing (a board refit)
    h.hidden = false;
    const x = b.getBoundingClientRect().right - host.getBoundingClientRect().left;
    h.style.left = Math.round(x - 5) + "px";
    const cur = side === "right" ? W() - x : x;
    h.setAttribute("aria-valuemin", min); h.setAttribute("aria-valuemax", Math.round(hi())); h.setAttribute("aria-valuenow", Math.round(cur));
  };
  const read = () => { try { const v = +localStorage.getItem(key); return v > 0 ? v : null; } catch { return null; } };
  const write = (v) => { try { v == null ? localStorage.removeItem(key) : localStorage.setItem(key, String(v)); } catch { /* storage off: this page only */ } };
  const set = (v, keep = true) => {
    if (v == null) host.style.removeProperty(prop);
    else { v = Math.round(Math.max(min, Math.min(hi(), v))); host.style.setProperty(prop, v + "px"); }
    if (keep) write(v);
    onChange?.(v);
    place();
  };
  const now = () => { const b = typeof before === "function" ? before() : before, x = b ? b.getBoundingClientRect().right - host.getBoundingClientRect().left : 0; return side === "right" ? W() - x : x; };
  h.addEventListener("pointerdown", (e) => {
    e.preventDefault(); h.setPointerCapture(e.pointerId); h.classList.add("on"); document.body.classList.add("resizing");
    const r = host.getBoundingClientRect();
    const move = (ev) => set(side === "right" ? r.right - ev.clientX : ev.clientX - r.left);
    const end = () => { h.classList.remove("on"); document.body.classList.remove("resizing"); h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", end); h.removeEventListener("pointercancel", end); };
    h.addEventListener("pointermove", move); h.addEventListener("pointerup", end); h.addEventListener("pointercancel", end);
  });
  h.addEventListener("dblclick", () => set(null));
  h.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 48 : 16;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); set(now() + (e.key === "ArrowRight" ? 1 : -1) * (side === "right" ? -step : step)); }
    else if (e.key === "Home") { e.preventDefault(); set(min); }
    else if (e.key === "End") { e.preventDefault(); set(hi()); }
    else if (e.key === "Enter") { e.preventDefault(); set(null); }
  });
  const saved = read();
  if (saved) set(saved, false);
  // pages that repaint the host with innerHTML drop the handle: put it back
  new MutationObserver(() => { if (!h.isConnected) host.append(h); place(); }).observe(host, { childList: true });
  ro.observe(host);
  requestAnimationFrame(place);
  return { place, set, el: h };
}

window.SHELL = { patterns: window.ASH_PATTERNS, ic, ICONS, coach, toast, soon, say, badge, push, split, notes: { set: (list) => { notes = list.map((n) => ({ ...n })); toasts.innerHTML = ""; paintNotes(); }, samples: NOTE_SAMPLES } };
})();
