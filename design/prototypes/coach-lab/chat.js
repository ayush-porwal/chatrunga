// Coach chat. One component: the Home banner and the panel docked beside a board both mount it.
// Board images and PGN are read on this device; the coach only ever gets the position as text.
const ICON = {
  image: '<path d="M16 5h6"/><path d="M19 2v6"/><path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/><circle cx="9" cy="9" r="2"/>',
  send: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  pen: '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  pgn: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>'
};
const ic = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Pose frames are built once per pet and shared by the card, the banner face and the docked face.
const FRAMES = {};
const petFrames = (p) => (FRAMES[p.key] ||= new Promise((res) => {
  const im = new Image();
  im.crossOrigin = "anonymous";
  im.onload = () => res(poseFrames(im, p));
  im.src = (window.POSES_URL && window.POSES_URL[p.key]) || p.poses;
}));
// Draws a figure into its canvas: the cat's box fitted into the canvas, standing on its bottom edge.
function fitFigure(g, src, box, W, H) {
  const [bx, by, bw, bh] = box, sc = Math.min(W / bw, H / bh), w = bw * sc, h = bh * sc;
  g.drawImage(src, bx, by, bw, bh, (W - w) / 2, H - h, w, h);
}
// Plays pose frames. Frames with the same head outline crossfade (eased, 140 ms); a head turn cuts.
// The fade is timed by the clock, and a timer always lands the clean last frame, so a throttled or
// hidden page can never leave two frames half drawn over each other. The figure also breathes: a
// slow 1% rise of the chest, anchored at the feet.
const SAME_HEAD = 0.04;
function posePlayer(cv, frames) {
  const g = cv.getContext("2d");
  let from = null, to = null, t0 = 0, raf = 0, done = 0;
  const FADE = 140, BREATH = 4200;
  const paint = (now) => {
    const t = to === null ? 1 : Math.min(1, (now - t0) / FADE), e = t * t * (3 - 2 * t);
    const s = still ? 1 : 1 + 0.01 * (0.5 - 0.5 * Math.cos((now / BREATH) * 2 * Math.PI));
    g.setTransform(1, 0, 0, s, 0, cv.height * (1 - s));
    g.clearRect(0, -cv.height, cv.width, cv.height * 2);
    if (from !== null && t < 1) { g.globalAlpha = 1 - e; fitFigure(g, frames[from], frames.box, cv.width, cv.height); }
    g.globalAlpha = from !== null && t < 1 ? e : 1;
    fitFigure(g, frames[to], frames.box, cv.width, cv.height);
    g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
    if (t >= 1) from = null;
  };
  const loop = (now) => { if (!cv.isConnected) return; paint(now); raf = requestAnimationFrame(loop); };
  const draw = (f) => {
    const fade = !still && !document.hidden && to !== null && frames.diff[to][f] < SAME_HEAD;
    from = fade ? to : null; to = f; t0 = performance.now();
    clearTimeout(done);
    paint(t0);
    if (fade) done = setTimeout(() => { from = null; paint(performance.now()); }, FADE + 30);
    if (!still && !raf) raf = requestAnimationFrame(loop);
  };
  draw.turns = (a, b) => frames.diff[a][b] >= SAME_HEAD;
  return draw;
}
// Paints every figure canvas as it appears: a still rest frame, or the live animation for .live.
const figureKey = (cv) => (cv.dataset.fig === "coach" ? coachKey : cv.dataset.fig);
function paintFigure(cv) {
  if (cv.dataset.painted) return;
  cv.dataset.painted = "1";
  const px = +cv.dataset.px, dpr = Math.min(2, devicePixelRatio || 1), k = figureKey(cv);
  cv.width = cv.height = Math.round(px * dpr);
  petFrames(PETS.find((p) => p.key === k)).then((frames) => {
    if (cv.classList.contains("live")) animate(cv, posePlayer(cv, frames), SEQ);
    else fitFigure(cv.getContext("2d"), frames[0], frames.box, cv.width, cv.height);
  });
}
const paintAll = () => document.querySelectorAll("canvas.fig:not([data-painted])").forEach(paintFigure);
new MutationObserver(paintAll).observe(document.body, { childList: true, subtree: true });
// Settings: who the coach is. Every coach figure and name is redrawn with the new one.
const coachName = () => PETS.find((p) => p.key === coachKey).name;
function setCoach(k) {
  coachKey = k;
  document.querySelectorAll('canvas.fig[data-fig="coach"]').forEach((cv) => {
    const fresh = cv.cloneNode();
    delete fresh.dataset.painted;
    cv.replaceWith(fresh);
  });
  document.querySelectorAll("[data-coach-name]").forEach((el) => (el.textContent = coachName()));
  document.querySelectorAll("[data-coach-ph]").forEach((el) => { el.placeholder = `Message ${coachName()}`; el.setAttribute("aria-label", el.placeholder); });
  document.querySelectorAll("[data-coach-pick]").forEach((b) => { b.setAttribute("aria-checked", b.dataset.coachPick === k); b.tabIndex = b.dataset.coachPick === k ? 0 : -1; });
}

// FEN -> mini board, pieces from one sprite (wK wQ wR wB wN wP bK bQ bR bB bN bP).
const SPRITE = window.SPRITE_URL || FIG_BASE + "pieces-sprite.svg", ORDER = "KQRBNPkqrbnp";
function mini(fen, px) {
  const rows = fen.split(" ")[0].split("/");
  let html = "";
  rows.forEach((r, y) => {
    let x = 0;
    for (const ch of r) {
      if (/\d/.test(ch)) { for (let k = 0; k < +ch; k++, x++) html += `<i class="${(x + y) % 2 ? "d" : ""}"></i>`; continue; }
      const i = ORDER.indexOf(ch);
      html += `<i class="${(x + y) % 2 ? "d" : ""}" style="background-image:url(${SPRITE});background-position:${(i / 11) * 100}% 0"></i>`;
      x++;
    }
  });
  return `<div class="mini" style="width:${px}px" role="img" aria-label="Board position">${html}</div>`;
}

// What a dropped board image reads as. The real app runs a small on-device board reader here.
const SAMPLE_FEN = "r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 9";
const REPLIES = {
  position: { text: "White to move in a Queen's Gambit Declined, both sides castled. The usual plans are <span class=\"mv\">cxd5</span> to fix Black's pawns, or <span class=\"mv\">b3</span> with <span class=\"mv\">Bb2</span>. Your repertoire has this after 8…Nc6.", acts: ["Open on the board", "Show my repertoire line"] },
  game: { text: "This game turned on move 17. <span class=\"mv\">17…dxe5</span> opened the d-file while your queen was still on d8, and White's rook took it with tempo. <span class=\"mv\">17…Nxe5</span> kept it closed.", acts: ["Step through it", "Make it a drill"] },
  any: { text: "Happy to. Open a game or drop a board image and I'll talk you through it." },
  can: { text: "I go through your games with you, explain positions from a board image or a PGN, and turn your mistakes into drills. Ask about a move, or drop a board here." },
  // questions the prototype can't really answer get one honest line and no chips, so nothing loops
  ask: { text: "In the app I'd answer that from the position and the engine's lines. This prototype only knows your last game and the sample position: ask about move 17, or drop a board image." }
};
// What a chip under a coach message does: go to the screen that does it, say it isn't built yet, or
// get a reply that offers something new (never the same chips again).
const CHIP_GO = [
  [/^(Review|Drill) \d+ positions?$/, "../repertoire/?view=practice&mode=review"],
  [/^Step through it$/, "../review/?state=done"],
  [/^Open on the board$/, "../analysis/"],
  [/^Show my repertoire line$/, "../repertoire/"],
];
const CHIP_SOON = { "Connect Lichess": "Connecting Lichess", "Solve today's puzzle": "Puzzles", "Make it a drill": "Drills from your games" };
const chipReply = (t) => /^What can you do\?$/.test(t) ? REPLIES.can : /17|review my last game|step/i.test(t) ? REPLIES.game : REPLIES.ask;
const OPENER = { text: "Four repertoire positions are due, and your last game turned on move 17. Where do you want to start?", acts: ["Drill 4 positions", "Review move 17"] };
const PAST = [["Caro-Kann: what to do against 3.e5", "Yesterday"], ["Why did I lose on time?", "Tuesday"], ["Endgame drills", "Last week"]];

function mountChat(root, { greeting, dock, seed = [], opener = OPENER }) {
  root.classList.add("chat");
  root.dataset.state = "idle";
  root.innerHTML = `<div class="chat-top">${dock
    ? `<div class="title">${figure("coach", +root.dataset.head || 40, true)}<div><b data-coach-name>${coachName()}</b><small class="status">Your coach</small></div></div>`
    : `<h1>${greeting}</h1>`}
    <button class="icon-btn" data-act="past" aria-label="Past chats" aria-haspopup="menu" aria-expanded="false" title="Past chats">${ic("history")}</button>
    <button class="icon-btn" data-act="new" aria-label="New chat" title="New chat">${ic("pen")}</button></div>
  <div class="thread"></div><p class="chat-sr" role="status"></p><p class="chat-note" role="status" hidden></p>
  <form class="composer"><div class="atts" hidden></div>
    <textarea rows="1" data-coach-ph placeholder="Ask ${coachName()}, or drop a board image" aria-label="Message ${coachName()}"></textarea>
    <div class="bar"><button type="button" class="icon-btn" data-act="attach" aria-label="Add a board image or PGN" title="Add a board image or PGN">${ic("image")}</button>
      <input type="file" accept="image/*,.pgn" hidden><span class="grow"></span>
      <button class="send" type="submit" aria-label="Send" disabled>${ic("send", 16)}</button></div></form>
  ${dock ? "" : `<p class="hint">Drop a board image or PGN anywhere here. It's read on this device and doesn't use the coach.</p>`}
  <div class="drop-over">Drop to read the board</div>`;
  const thread = root.querySelector(".thread"), form = root.querySelector("form"), ta = form.querySelector("textarea"),
    atts = form.querySelector(".atts"), send = form.querySelector(".send"), file = form.querySelector("input"), status = root.querySelector(".status"),
    live = root.querySelector(".chat-sr"), noteEl = root.querySelector(".chat-note");
  const announce = (t) => { live.textContent = ""; setTimeout(() => (live.textContent = t), 60); };
  // what isn't built yet: the shell's toast on a screen, a short line in the chat on the lab page
  let noteT = 0;
  const soon = (what) => {
    const t = `${what} isn't in the prototype yet`;
    if (window.SHELL) return SHELL.soon(what);
    noteEl.textContent = t; noteEl.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => (noteEl.hidden = true), 4000);
  };
  let att = null, busy = false;
  // stay pinned to the newest message when the window or panel resizes
  new ResizeObserver(() => (thread.scrollTop = thread.scrollHeight)).observe(thread);
  const setState = (s, label) => { root.dataset.state = s; if (status) status.textContent = label; };
  const sync = () => { send.disabled = busy || (!ta.value.trim() && !(att && att.ready)); };
  const scroll = () => thread.scrollTo({ top: thread.scrollHeight, behavior: still ? "auto" : "smooth" });

  const coachMsg = (m) => {
    const el = document.createElement("div");
    el.className = "msg";
    el.innerHTML = `${figure("coach", dock ? 32 : 40)}<div><div class="name" data-coach-name>${coachName()}</div><div class="text"></div></div>`;
    thread.append(el);
    if (m) fill(el, m);
    return el;
  };
  const fill = (el, m) => {
    el.querySelector(".text").innerHTML = m.text;
    if (m.acts) el.querySelector(".text").insertAdjacentHTML("afterend", `<div class="acts">${m.acts.map((a) => `<button type="button">${a}</button>`).join("")}</div>`);
  };
  const mine = (text, a) => {
    const el = document.createElement("div");
    el.className = "mine";
    el.innerHTML = (a ? (a.fen ? mini(a.fen, 120) : `<div class="att">${ic("pgn", 20)}<div class="meta"><b>${esc(a.title)}</b><span>${esc(a.sub)}</span></div></div>`) : "") + (text ? `<div class="text">${esc(text)}</div>` : "");
    thread.append(el);
  };
  const reply = (m) => {
    busy = true; sync();
    const el = coachMsg();
    // the coach dots (patterns.js) until the first words arrive, saying what the coach is looking at
    const look = m.look || (/move (\d+)/i.exec(m.text) ? `Looking at move ${/move (\d+)/i.exec(m.text)[1]}` : m.fen || /position/i.test(m.text) ? "Looking at the position" : "Thinking it over");
    el.querySelector(".text").innerHTML = `<span class="coach-wait"><span data-loader="coach" data-key="coach-reply" aria-hidden="true"></span><span>${look}</span></span>`;
    setState("thinking", look); announce(`${coachName()}: ${look}`); scroll();
    setTimeout(() => {
      setState("talking", "Replying…");
      const words = m.text.split(/(\s+)/), t = el.querySelector(".text");
      let i = 0;
      const tick = () => {
        i = still ? words.length : Math.min(words.length, i + 2);
        t.innerHTML = words.slice(0, i).join("");
        scroll();
        if (i < words.length) return setTimeout(tick, 45);
        fill(el, m); setState("idle", "Your coach"); busy = false; sync(); scroll();
        // the reply streams into a plain element; a screen reader hears it once, whole
        announce(`${coachName()}: ${t.textContent}${m.acts ? ` Suggestions: ${m.acts.join(", ")}.` : ""}`);
      };
      tick();
    }, still ? 0 : 1100);
  };
  let talked = false;
  const reset = () => { talked = false; thread.innerHTML = ""; coachMsg(opener); seed.forEach(([who, x]) => (who === "me" ? mine(x.text, x.att) : coachMsg(x))); scroll(); };

  root.setOpener = (m) => { opener = m; if (!talked && !busy) reset(); };

  // attachments: read on this device, never sent as an image
  // The composer's attachment card. A board image becomes a position: you confirm who is to
  // move (an image can't show it) and can fix a misread square in the editor. All of it stays on
  // this device; the coach only ever gets the position.
  const showAtt = () => {
    atts.hidden = !att;
    if (!att) { atts.innerHTML = ""; return sync(); }
    const x = `<button type="button" class="icon-btn" data-act="drop-att" aria-label="Remove ${att.fen ? "position" : "attachment"}" title="Remove">${ic("x", 16)}</button>`;
    if (!att.ready) {
      atts.innerHTML = `<div class="att">${att.img ? `<img class="thumb" src="${att.img}" alt="">` : `<span class="thumb ph"></span>`}<div class="meta"><b class="reading">Reading the board</b><span>On this device</span></div><div class="tools">${x}</div></div>`;
    } else if (att.fen) {
      const side = (w, t) => `<button type="button" role="radio" data-act="stm" data-white="${w}" aria-checked="${att.white === w}" tabindex="${att.white === w ? 0 : -1}"><i class="sd ${w ? "w" : "b"}" aria-hidden="true"></i>${t}</button>`;
      atts.innerHTML = `<div class="att pos">${mini(att.fen, 56)}<div class="meta"><b>From your image</b><span>Read on this device</span></div>
        <div class="tools"><button type="button" class="icon-btn" data-act="setup" aria-label="Edit position" title="Edit position">${ic("pencil", 15)}</button>${x}</div>
        <div class="stm"><span class="seg" role="radiogroup" aria-label="Side to move">${side(true, "White")}${side(false, "Black")}</span>to move</div></div>`;
    } else {
      atts.innerHTML = `<div class="att"><span class="thumb ph">${ic("pgn", 22)}</span><div class="meta"><b>${esc(att.title)}</b><span>${esc(att.sub)}</span></div><div class="tools">${x}</div></div>`;
    }
    sync();
  };
  const take = (f) => {
    if (!f) return;
    if (f.type.startsWith("image/")) {
      att = { img: URL.createObjectURL(f), ready: false }; showAtt();
      setTimeout(() => { att = { fen: SAMPLE_FEN, white: true, ready: true }; showAtt(); ta.focus(); }, still ? 0 : 700);
    } else if (/\.pgn$/i.test(f.name) || f.type === "application/x-chess-pgn") {
      f.text().then((s) => {
        const tag = (k) => (s.match(new RegExp(`\\[${k} "([^"]*)"`)) || [, "?"])[1];
        att = { ready: true, title: `${tag("White")} vs ${tag("Black")}`, sub: `PGN, ${(s.match(/\d+\.(?!\.)/g) || []).length} moves` };
        showAtt(); ta.focus();
      });
    }
  };
  root.takeSample = () => { att = { img: null, ready: false }; showAtt(); setTimeout(() => { att = { fen: SAMPLE_FEN, white: true, ready: true }; showAtt(); }, 700); };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (send.disabled) return;
    const text = ta.value.trim(), a = att;
    mine(text, a); ta.value = ""; ta.style.height = ""; att = null; showAtt(); talked = true;
    const pos = a && a.fen && !a.white ? { ...REPLIES.position, text: REPLIES.position.text.replace("White to move", "Black to move") } : REPLIES.position;
    reply(a && a.fen ? pos : /17|game|lost|move/i.test(text) ? REPLIES.game : a ? REPLIES.game : { ...REPLIES.any, acts: opener.acts });
  });
  atts.addEventListener("keydown", (e) => {
    if (!e.target.closest("[data-act=stm]") || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault(); att.white = !att.white; showAtt(); atts.querySelector(`[data-white="${att.white}"]`).focus();
  });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; sync(); });
  ta.addEventListener("paste", (e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); take(f); } });
  file.addEventListener("change", () => { take(file.files[0]); file.value = ""; });
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const act = b.dataset.act, pop = root.querySelector(".pop");
    if (pop && !pop.contains(b) && act !== "past") closePast(false);
    if (act === "attach") file.click();
    else if (act === "drop-att") { att = null; showAtt(); ta.focus(); }
    else if (act === "stm") { att.white = b.dataset.white === "true"; showAtt(); atts.querySelector(`[data-white="${att.white}"]`).focus(); }
    else if (act === "new") { if (!busy) { reset(); announce("New chat"); } }
    else if (act === "past") pop ? closePast(true) : openPast(b);
    else if (act === "past-item") { closePast(true); soon("Opening past chats"); }
    else if (!act && b.closest(".msg .acts") && !busy) {
      const t = b.textContent.trim(), go = CHIP_GO.find(([re]) => re.test(t));
      if (go) { location.href = go[1]; return; }
      if (CHIP_SOON[t]) return soon(CHIP_SOON[t]);
      talked = true; mine(t); reply(chipReply(t));
    }
  });
  // Past chats: a menu. It opens on its first item; ↑/↓ move, Home/End jump, Escape or Tab closes it.
  const pastBtn = root.querySelector("[data-act=past]");
  const openPast = (btn) => {
    root.querySelector(".chat-top").insertAdjacentHTML("beforeend", `<div class="pop" role="menu" aria-label="Past chats">${PAST.map(([t, d]) => `<button type="button" role="menuitem" tabindex="-1" data-act="past-item">${t}<span>${d}</span></button>`).join("")}</div>`);
    btn.setAttribute("aria-expanded", "true");
    root.querySelector(".pop [role=menuitem]").focus();
  };
  function closePast(refocus) {
    const pop = root.querySelector(".pop");
    if (!pop) return;
    pop.remove(); pastBtn.setAttribute("aria-expanded", "false");
    if (refocus) pastBtn.focus();
  }
  root.addEventListener("keydown", (e) => {
    const pop = root.querySelector(".pop");
    if (!pop || !pop.contains(e.target)) return;
    const items = [...pop.querySelectorAll("[role=menuitem]")], i = items.indexOf(e.target);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); items[(to + items.length) % items.length].focus(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePast(true); }
    else if (e.key === "Tab") closePast(false);
  });
  document.addEventListener("pointerdown", (e) => { const pop = root.querySelector(".pop"); if (pop && !pop.contains(e.target) && !pastBtn.contains(e.target)) closePast(false); });
  // drop anywhere on the surface that hosts the chat (the whole banner on Home)
  const zone = root.closest(".banner, .dock") || root;
  zone.addEventListener("dragover", (e) => { e.preventDefault(); root.classList.add("over"); });
  zone.addEventListener("dragleave", (e) => { if (!zone.contains(e.relatedTarget)) root.classList.remove("over"); });
  zone.addEventListener("drop", (e) => { e.preventDefault(); root.classList.remove("over"); take(e.dataTransfer.files[0]); });
  reset();
}

document.querySelectorAll("[data-chat]").forEach((el) => mountChat(el, el.dataset.chat === "dock"
  ? { dock: true, seed: el.dataset.seed === "none" ? [] : [["me", { text: "What should I play here?", att: { fen: SAMPLE_FEN } }], ["coach", REPLIES.position]] }
  : { greeting: el.dataset.greeting }));
