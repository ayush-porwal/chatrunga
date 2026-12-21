// Quick game on the Home banner: "You play ● White against Maia 1600", then Start game with the
// clock on its right half. The opponent word lists every opponent (Maia's ratings inside); the clock
// lists only what that opponent can play. Mounts every [data-quick-game]; data-greeting is the title.
(() => {
  const I = {
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    user: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
    bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
    board: '<path d="M5 3a2 2 0 0 0-2 2"/><path d="M19 3a2 2 0 0 1 2 2"/><path d="M21 19a2 2 0 0 1-2 2"/><path d="M5 21a2 2 0 0 1-2-2"/><path d="M9 3h1"/><path d="M9 21h1"/><path d="M14 3h1"/><path d="M14 21h1"/><path d="M3 9v1"/><path d="M21 9v1"/><path d="M3 14v1"/><path d="M21 14v1"/>',
    swords: '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>',
    chev: '<path d="m15 18-6-6 6-6"/>', chevr: '<path d="m9 18 6-6-6-6"/>', check: '<path d="M20 6 9 17l-5-5"/>', cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    fish: '<path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z"/><path d="M18 12v.5"/><path d="M16 17.93a9.77 9.77 0 0 1 0-11.86"/><path d="M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33"/>'
  };
  const ic = (n, s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
  const BASE = new URL(".", document.currentScript.src).href;
  const img = (f) => `<img src="${BASE}${f}" alt="">`;
  const LICHESS = img("lichess.svg");
  const BOARD = `<i class="qg-board" aria-hidden="true"></i>`;
  const mono = (t, hue) => `<i class="qg-mono" style="--h:${hue}" aria-hidden="true">${t}</i>`;
  const RATINGS = [1100, 1300, 1500, 1600, 1700, 1900, 2100];
  const SPEEDS = ["Bullet", "Blitz", "Rapid", "Classical"];
  // A label sized to the widest of its possible texts, so the button never changes width: every text
  // sits in one grid cell and only the current one is visible.
  const fixed = (all, cur, tag = "span") => `<${tag} class="qg-fix">${[cur, ...all.filter((t) => t !== cur)].map((t, i) => `<span${i ? ' class="qg-ghost" aria-hidden="true"' : ""}>${t}</span>`).join("")}</${tag}>`;

  // Lichess's speed bands, the app's speedForClock rule.
  const speedOf = (m, i) => { const t = m * 60 + 40 * i; return t < 180 ? "Bullet" : t < 480 ? "Blitz" : t < 1500 ? "Rapid" : "Classical"; };
  const parse = (id) => { const [m, i] = id.split("+").map(Number); return { m, i }; };
  const speedOfId = (id) => { const { m, i } = parse(id); return speedOf(m, i); };
  // What each opponent can play: engines and the free board take any clock; Lichess only its pools.
  const ANY = ["1+0", "2+1", "3+0", "3+2", "5+0", "5+3", "10+0", "10+5", "15+10", "30+0", "30+20"];
  const LICHESS_CHALLENGE = ["3+2", "5+0", "5+3", "10+0", "15+10"];
  // Engines are whatever the user has installed (Settings > Engines); an engine without a logo gets
  // the app's monogram tile. Strength sits in the row itself, so the list never changes shape.
  const OPP = {
    maia: { group: "Engines", row: "Maia 3", sub: "Plays like a human", word: (s) => `Maia ${s.rating}`, icon: img("maia.webp"), clocks: ANY, free: true, start: "Start game", dial: "rating" },
    stockfish: { group: "Engines", row: "Stockfish 17.1", word: () => "Stockfish", icon: img("stockfish.webp"), clocks: ANY, free: true, start: "Start game" },
    lc0: { group: "Engines", row: "Lc0 0.31", word: () => "Lc0", icon: img("lc0.webp"), clocks: ANY, free: true, start: "Start game" },
    dragon: { group: "Engines", row: "Komodo Dragon 3.3", word: () => "Komodo Dragon", icon: mono("KD", 28), clocks: ANY, free: true, start: "Start game" },
    pool: { group: "Lichess", row: "Quick pairing", sub: "Rated · you are 1712", word: () => "someone on Lichess", icon: LICHESS, clocks: ["10+0", "10+5", "15+10", "30+0", "30+20"], start: "Find a game", sidesBy: "Lichess" },
    friend: { group: "Lichess", row: "Challenge a friend", sub: "Send them a link", word: () => "a friend", icon: ic("swords", 18), clocks: LICHESS_CHALLENGE, untimed: true, start: "Create challenge" },
    ai: { group: "Lichess", row: "Lichess AI", sub: "Lichess's Stockfish, levels 1–8", word: (s) => `Lichess AI level ${s.level}`, icon: LICHESS, clocks: LICHESS_CHALLENGE, start: "Start game", dial: "level" },
    board: { group: "Other", row: "Free board", sub: "Both sides on one board", word: () => "a free board", icon: BOARD, clocks: ANY, free: true, start: "Open board", sidesBy: "both" }
  };
  // minutes step like the Play page: single minutes up to 10, then fives, 1–180; increment 0–60
  const stepMin = (v, d) => Math.min(180, Math.max(1, d > 0 ? (v < 10 ? v + 1 : (Math.floor(v / 5) + 1) * 5) : (v <= 10 ? v - 1 : Math.ceil(v / 5) * 5 - 5)));
  const stepInc = (v, d) => Math.min(60, Math.max(0, v + d));

  /* one popover at a time, anchored to its button */
  let open = null;
  // open = { el, btn, root, kind, stop }: a repaint of the sentence replaces the trigger, so draw() hands
  // the popover the new one (and keeps its aria-expanded true); closing also ends a held stepper.
  const close = (refocus) => { if (!open) return; const { el, btn, stop } = open; open = null; stop?.(); el.remove(); btn.setAttribute("aria-expanded", "false"); if (refocus && btn.isConnected) btn.focus(); };
  const place = (el, btn) => {
    document.body.append(el);
    el.addEventListener("focusout", (e) => { if (open && open.el === el && e.relatedTarget && !el.contains(e.relatedTarget) && e.relatedTarget !== btn) close(); });
    const r = btn.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
    el.style.top = `${r.bottom + h + 14 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`;
  };
  // the path is fixed at dispatch, so a press on a control that a repaint replaced still counts as inside
  document.addEventListener("pointerdown", (e) => { if (open && !e.composedPath().some((n) => n === open.el || n === open.btn)) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { e.preventDefault(); close(true); } });
  addEventListener("resize", () => close());
  addEventListener("scroll", () => close(), { passive: true });
  // arrow keys move along a radiogroup's radios
  const arrows = (root) => root.addEventListener("keydown", (e) => {
    const r = e.target.closest("[role=radio]");
    if (!r || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const list = [...r.closest("[role=radiogroup]").querySelectorAll("[role=radio]")].filter((b) => b.closest("[role=radiogroup]") === r.closest("[role=radiogroup]"));
    const d = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
    const to = list[(list.indexOf(r) + d + list.length) % list.length];
    list.forEach((b) => (b.tabIndex = b === to ? 0 : -1)); // roving: Tab comes back to the one you left on
    to.focus();
  });

  function mountQuickGame(root) {
    const s = { white: true, rating: 1600, level: 3, opp: "maia", clock: "15+10", cm: 10, ci: 5, busy: false };
    const greeting = root.dataset.greeting || "Good evening.";
    root.classList.add("qg");

    const clockShort = () => (s.clock === "none" ? "No clock" : s.clock === "custom" ? `${s.cm}+${s.ci}` : s.clock);
    const clockWords = () => (s.clock === "none" ? "No clock" : (({ m, i }) => `${speedOf(m, i)} · ${m} min + ${i} s a move`)(s.clock === "custom" ? { m: s.cm, i: s.ci } : parse(s.clock)));
    // keep the clock playable when the opponent changes: same speed if it has one, else its first
    const fit = () => {
      const o = OPP[s.opp];
      if (s.clock === "none" && !(o.free || o.untimed)) s.clock = o.clocks[0];
      else if (s.clock === "custom" && !o.free) s.clock = o.clocks.find((c) => speedOfId(c) === speedOf(s.cm, s.ci)) || o.clocks[0];
      else if (!["none", "custom"].includes(s.clock) && !o.clocks.includes(s.clock)) s.clock = o.clocks.find((c) => speedOfId(c) === speedOfId(s.clock)) || o.clocks[0];
    };

    const clockName = () => {
      if (s.clock === "none") return "No clock. Change clock";
      const { m, i } = s.clock === "custom" ? { m: s.cm, i: s.ci } : parse(s.clock);
      return `${speedOf(m, i)} ${m}+${i}: ${m} minutes plus ${i} seconds a move. Change clock`;
    };
    // a status line outside the redrawn markup, so screen readers hear the start and the search
    const status = Object.assign(document.createElement("p"), { className: "qg-sr" });
    status.setAttribute("role", "status");
    root.after(status);
    const draw = (focus) => {
      const o = OPP[s.opp];
      const side = o.sidesBy ? "" : `<button class="qg-word" type="button" data-act="side" aria-label="Playing ${s.white ? "White" : "Black"}. Swap sides"><i class="qg-dot ${s.white ? "w" : "b"}"></i><u>${s.white ? "White" : "Black"}</u></button> `;
      const opp = `<button class="qg-word" type="button" data-act="opp" aria-haspopup="dialog" aria-expanded="false"><span class="qg-ico">${o.icon}</span><u>${o.word(s)}</u>${ic("down", 14)}</button>`;
      const line = o.sidesBy === "both" ? `You play both sides on ${opp}` : `You play ${side}against ${opp}`;
      // the greeting is a salutation, not a heading: the screen's <h1> is its name in the top bar
      root.innerHTML = `<p class="qg-greet">${greeting}</p>
        <p class="qg-line">${line}</p>
        <span class="qg-split${s.busy ? " busy" : ""}"><button class="qg-start" type="button" data-act="start" aria-label="${s.busy ? `Play, ${s.opp === "pool" ? "searching for a game" : "starting"}` : o.sidesBy === "both" ? "Play on a free board" : `Play against ${o.word(s)}`}" aria-busy="${!!s.busy}"><i class="qg-go" aria-hidden="true">${s.busy ? `<i class="qg-spin"></i>` : ic("play", 10)}</i><span>Play</span></button><button class="qg-clock" type="button" data-act="clock" aria-haspopup="dialog" aria-expanded="false" aria-label="${clockName()}" title="${clockWords()}"><span class="qg-cl">${s.clock === "none" ? fixed(["No clock", "180+60"], "No clock", "b") : `<small>${fixed(SPEEDS, speedOfId(s.clock === "custom" ? `${s.cm}+${s.ci}` : s.clock))}</small>${fixed(["No clock", "180+60"], clockShort(), "b")}`}</span>${ic("down", 14)}</button></span>
        <div class="qg-note">${o.sidesBy === "Lichess" ? "Lichess picks the sides." : ""}</div>`;
      if (open && open.root === root) {
        const nb = root.querySelector(`[data-act=${open.kind}]`);
        if (nb) { nb.setAttribute("aria-expanded", "true"); open.btn = nb; }
      }
      if (focus) root.querySelector(focus)?.focus();
    };

    /* clock menu: a row per speed, then no clock and custom */
    function clockMenu(btn) {
      if (open && open.btn === btn) return close();
      close();
      const el = document.createElement("div");
      el.className = "qg-pop qg-clocks"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Clock");
      const paint = () => {
        const o = OPP[s.opp];
        const rows = SPEEDS.map((sp) => [sp, o.clocks.filter((c) => speedOfId(c) === sp)]).filter(([, l]) => l.length);
        const chip = (c, label = c) => `<button type="button" class="qg-chip" role="radio" aria-checked="${c === s.clock}" data-c="${c}">${label}</button>`;
        const off = s.clock !== "custom";
        el.innerHTML = `<div role="radiogroup" aria-label="Clock">${rows.map(([sp, l]) => `<div class="qg-speed"><span>${sp}</span><div>${l.map((c) => chip(c)).join("")}</div></div>`).join("")}
          ${o.free || o.untimed ? `<div class="qg-rule"></div><div class="qg-speed"><span>Untimed</span><div>${chip("none", "No clock")}</div></div>` : ""}</div>
          ${o.free ? `<div class="qg-speed qg-custom"><span>Custom</span><div class="qg-cust" role="group" aria-label="Custom clock${off ? "" : ", selected"}" data-on="${!off}">
            <span class="qg-step"><button type="button" data-step="m-1" aria-label="Fewer minutes" ${s.cm <= 1 ? "disabled" : ""}>−</button><span role="spinbutton" tabindex="0" data-spin="m" aria-label="Custom clock minutes" aria-valuenow="${s.cm}" aria-valuetext="${s.cm} minutes" aria-valuemin="1" aria-valuemax="180">${s.cm}<small>min</small></span><button type="button" data-step="m1" aria-label="More minutes" ${s.cm >= 180 ? "disabled" : ""}>+</button></span>
            <span class="qg-step"><button type="button" data-step="i-1" aria-label="Less increment" ${s.ci <= 0 ? "disabled" : ""}>−</button><span role="spinbutton" tabindex="0" data-spin="i" aria-label="Custom clock seconds added each move" aria-valuenow="${s.ci}" aria-valuetext="${s.ci} seconds a move" aria-valuemin="0" aria-valuemax="60">${s.ci}<small>s</small></span><button type="button" data-step="i1" aria-label="More increment" ${s.ci >= 60 ? "disabled" : ""}>+</button></span>
          </div></div>` : ""}`;
        el.querySelectorAll("[role=radio]").forEach((b) => (b.tabIndex = b.getAttribute("aria-checked") === "true" ? 0 : -1));
        if (!el.querySelector("[role=radio][tabindex='0']")) el.querySelector("[role=radio]").tabIndex = 0;
      };
      const step = (code) => {
        const d = code.endsWith("-1") ? -1 : 1;
        if (code[0] === "m") s.cm = stepMin(s.cm, d); else s.ci = stepInc(s.ci, d);
        s.clock = "custom"; paint(); draw();
        (el.querySelector(`[data-step="${code}"]:not(:disabled)`) || el.querySelector(`[data-spin="${code[0]}"]`)).focus();
      };
      // press a stepper to step, hold it to keep counting
      let hold;
      const stop = () => clearTimeout(hold);
      paint();
      place(el, btn);
      btn.setAttribute("aria-expanded", "true");
      open = { el, btn, root, kind: "clock", stop };
      el.querySelector("[role=radio][tabindex='0']").focus();
      el.addEventListener("click", (e) => {
        const n = e.target.closest("[data-spin]");
        if (n && s.clock !== "custom") { s.clock = "custom"; paint(); draw(); el.querySelector(`[data-spin="${n.dataset.spin}"]`).focus(); return; }
        const b = e.target.closest("button");
        if (!b || b.disabled) return;
        if (b.dataset.c) { s.clock = b.dataset.c; draw(); close(); root.querySelector("[data-act=clock]").focus(); }
        else if (b.dataset.step && e.detail === 0) step(b.dataset.step); // keyboard; the pointer steps on press
      });
      el.addEventListener("pointerdown", (e) => {
        const b = e.target.closest("[data-step]");
        if (!b || b.disabled) return;
        e.preventDefault();
        const code = b.dataset.step;
        step(code);
        hold = setTimeout(function tick() { step(code); hold = setTimeout(tick, 80); }, 420);
        // a release anywhere ends the hold
        addEventListener("pointerup", stop, { once: true });
        addEventListener("pointercancel", stop, { once: true });
      });
      ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => el.addEventListener(ev, stop));
      el.addEventListener("keydown", (e) => {
        const spin = e.target.closest("[role=spinbutton]");
        if (spin && ["ArrowUp", "ArrowDown", "PageUp", "PageDown"].includes(e.key)) {
          e.preventDefault();
          const d = e.key.endsWith("Up") ? 1 : -1;
          for (let j = 0; j < (e.key.startsWith("Page") ? 5 : 1); j++) { if (spin.dataset.spin === "m") s.cm = stepMin(s.cm, d); else s.ci = stepInc(s.ci, d); }
          s.clock = "custom"; paint(); draw(); el.querySelector(`[data-spin="${spin.dataset.spin}"]`).focus();
        } else if (e.key === "Enter" && spin) close(true);
      });
      // one radiogroup across all speeds, so arrows walk every clock
      arrows(el);
    }

    /* opponent picker: one fixed row per opponent, strength inline; nothing opens or moves */
    // strength steps in the row, the same − value + control as the custom clock; it picks that opponent too
    const STEPS = { rating: RATINGS, level: [1, 2, 3, 4, 5, 6, 7, 8] };
    const valueOf = (o) => (o.dial === "rating" ? s.rating : s.level);
    const dial = (k) => {
      const o = OPP[k];
      if (!o.dial) return "";
      const steps = STEPS[o.dial], at = steps.indexOf(valueOf(o)), what = o.dial === "rating" ? "rating" : "level";
      return `<span class="qg-step qg-dial" role="group" aria-label="${o.dial === "rating" ? "Maia's rating" : "Lichess AI level"}"><button type="button" data-dial="${k}" data-d="-1" aria-label="Lower ${what}" ${at <= 0 ? "disabled" : ""}>−</button><span aria-live="polite">${o.dial === "rating" ? s.rating : `<small>Level</small>${s.level}`}</span><button type="button" data-dial="${k}" data-d="1" aria-label="Higher ${what}" ${at >= steps.length - 1 ? "disabled" : ""}>+</button></span>`;
    };
    function oppMenu(btn) {
      if (open && open.btn === btn) return close();
      close();
      const el = document.createElement("div");
      el.className = "qg-pop qg-opps"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Opponent");
      const paint = (focus) => {
        el.innerHTML = `<div role="group" aria-label="Opponent">${["Engines", "Lichess", "Other"].map((g) => `<div class="qg-gh">${g === "Lichess" ? `<span class="qg-gico">${LICHESS}</span>Lichess · ayush` : g}</div>
          ${Object.entries(OPP).filter(([, o]) => o.group === g).map(([k, o]) => `<div class="qg-orow" data-on="${k === s.opp}"><button type="button" class="qg-row" role="radio" aria-checked="${k === s.opp}" tabindex="${k === s.opp ? 0 : -1}" data-k="${k}"><span class="qg-ico">${o.icon}</span><span class="qg-name"><b>${o.row}</b>${o.sub ? `<small>${o.sub}</small>` : ""}</span></button>${dial(k)}</div>`).join("")}`).join("")}</div>`;
        if (focus) el.querySelector(focus)?.focus();
      };
      paint();
      place(el, btn);
      btn.setAttribute("aria-expanded", "true");
      open = { el, btn, root, kind: "opp" };
      el.querySelector(`[data-k="${s.opp}"]`).focus();
      el.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || b.disabled) return;
        if (b.dataset.dial) {
          const k = b.dataset.dial, d = +b.dataset.d, o = OPP[k], steps = STEPS[o.dial];
          const v = steps[Math.min(steps.length - 1, Math.max(0, steps.indexOf(valueOf(o)) + d))];
          if (o.dial === "rating") s.rating = v; else s.level = v;
          s.opp = k; fit(); draw();
          paint(`[data-dial="${k}"][data-d="${d}"]:not(:disabled)`);
          if (!el.contains(document.activeElement)) el.querySelector(`[data-k="${k}"]`).focus();
        } else if (b.dataset.k) { s.opp = b.dataset.k; fit(); draw(); close(); root.querySelector("[data-act=opp]").focus(); }
      });
      el.addEventListener("keydown", (e) => {
        const r = e.target.closest("[data-k]");
        if (!r) return;
        if (["ArrowUp", "ArrowDown"].includes(e.key)) {
          e.preventDefault();
          const all = [...el.querySelectorAll("[data-k]")];
          all[(all.indexOf(r) + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length].focus();
        } else if (["ArrowLeft", "ArrowRight"].includes(e.key) && OPP[r.dataset.k].dial) {
          // left/right turn the focused row's dial
          e.preventDefault();
          el.querySelector(`[data-dial="${r.dataset.k}"][data-d="${e.key === "ArrowRight" ? 1 : -1}"]:not(:disabled)`)?.click();
          el.querySelector(`[data-k="${r.dataset.k}"]`).focus();
        }
      });
    }

    // Play opens the Play screen's setup with what the sentence says (Play reads opp, tc and color;
    // an opponent or clock it doesn't offer falls back to its own default there)
    const playUrl = () => {
      const q = new URLSearchParams({ opp: s.opp });
      if (s.clock !== "custom") q.set("tc", s.clock);
      if (!OPP[s.opp].sidesBy) q.set("color", s.white ? "white" : "black");
      return new URL(`../play/?${q}`, BASE).href;
    };
    draw();
    // back from Play (the page restored from the back/forward cache): Play is ready again
    addEventListener("pageshow", (e) => { if (e.persisted && s.busy) { s.busy = false; status.textContent = ""; draw(); } });
    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const act = b.dataset.act;
      if (act === "side") { s.white = !s.white; draw("[data-act=side]"); }
      else if (act === "opp") oppMenu(b);
      else if (act === "clock") clockMenu(b);
      else if (act === "start" && !s.busy) { s.busy = true; status.textContent = "Opening Play…"; draw("[data-act=start]"); location.href = playUrl(); }
    });
  }

  const mountAll = () => document.querySelectorAll("[data-quick-game]:not(.qg)").forEach(mountQuickGame);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAll);
  else mountAll();
  window.mountQuickGame = mountQuickGame;
})();
