import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BrowserWindow } from "electron";
import type { BroadcastStreamPlayer } from "@chaturanga/shared/types/broadcast";

/** Stand-ins for the Electron objects the player drives: just enough to see where its view is. */
const fakes = vi.hoisted(() => {
  class FakeContentView {
    readonly children = new Set<object>();
    addChildView(view: object) {
      this.children.add(view);
    }
    removeChildView(view: object) {
      this.children.delete(view);
    }
  }
  class FakeWebContents {
    muted = false;
    destroyed = false;
    loaded: string[] = [];
    on() {
      return this;
    }
    loadURL(url: string) {
      this.loaded.push(url);
      return Promise.resolve();
    }
    setAudioMuted(muted: boolean) {
      this.muted = muted;
    }
    isDestroyed() {
      return this.destroyed;
    }
    close() {
      this.destroyed = true;
    }
  }
  class FakeView {
    static made: FakeView[] = [];
    readonly webContents = new FakeWebContents();
    visible = true;
    bounds = { x: 0, y: 0, width: 0, height: 0 };
    constructor() {
      FakeView.made.push(this);
    }
    setBackgroundColor() {}
    setVisible(visible: boolean) {
      this.visible = visible;
    }
    setBounds(bounds: { x: number; y: number; width: number; height: number }) {
      this.bounds = bounds;
    }
  }
  return { FakeContentView, FakeWebContents, FakeView };
});

vi.mock("electron", async () => {
  const { EventEmitter: Emitter } = await import("node:events");
  class FakeBaseWindow extends Emitter {
    static made: FakeBaseWindow[] = [];
    readonly contentView = new fakes.FakeContentView();
    destroyed = false;
    constructor() {
      super();
      FakeBaseWindow.made.push(this);
    }
    setBounds() {}
    setAspectRatio() {}
    setAlwaysOnTop() {}
    getBounds() {
      return { x: 10, y: 20, width: 480, height: 298 };
    }
    getContentSize() {
      return [480, 270];
    }
    isDestroyed() {
      return this.destroyed;
    }
    /** The window's own close button: gone, with its "closed" event. */
    close() {
      this.emit("close");
      this.destroyed = true;
      this.emit("closed");
    }
    destroy() {
      this.destroyed = true;
      this.emit("closed");
    }
  }
  const playerSession = {
    setPermissionRequestHandler() {},
    setPermissionCheckHandler() {},
    on() {}
  };
  return {
    app: { getPath: () => "" },
    BaseWindow: FakeBaseWindow,
    WebContentsView: fakes.FakeView,
    session: { fromPartition: () => playerSession },
    shell: { openExternal: () => Promise.resolve() }
  };
});

const { BaseWindow } = await import("electron");
const { DOCK_GRACE_MS, StreamPlayer } = await import("./stream-player");

const STREAM = { service: "twitch", channel: "chess" } as const;
const AREA = { x: 900, y: 40, width: 380, height: 214 };

/** The app window the stream plays over. */
function appWindow() {
  const owner = new EventEmitter() as EventEmitter & {
    contentView: InstanceType<typeof fakes.FakeContentView>;
    webContents: EventEmitter & { getZoomFactor: () => number };
    isDestroyed: () => boolean;
  };
  owner.contentView = new fakes.FakeContentView();
  owner.webContents = Object.assign(new EventEmitter(), { getZoomFactor: () => 1 });
  owner.isDestroyed = () => false;
  return owner;
}

function setup() {
  const events: BroadcastStreamPlayer[] = [];
  const player = new StreamPlayer((event) => events.push(event));
  const owner = appWindow();
  player.play(owner as unknown as BrowserWindow, STREAM);
  player.place(AREA);
  const view = fakes.FakeView.made.at(-1);
  if (!view) throw new Error("no view");
  return { player, owner, view, events };
}

/** The pop-out window the player opened last. */
function popOutWindow() {
  const made = (BaseWindow as unknown as { made: { close: () => void; destroyed: boolean }[] })
    .made;
  const window = made.at(-1);
  if (!window) throw new Error("no pop-out window");
  return window;
}

describe("StreamPlayer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("goes back into the panel, still playing, when its window is closed", () => {
    const { player, owner, view, events } = setup();
    player.popOut();
    expect(owner.contentView.children.has(view)).toBe(false);
    popOutWindow().close();
    // The same view, not reloaded: hidden and silent until the panel places it.
    expect(owner.contentView.children.has(view)).toBe(true);
    expect(view.webContents.loaded).toHaveLength(1);
    expect(view.webContents.destroyed).toBe(false);
    expect(view.visible).toBe(false);
    expect(events.at(-1)).toStrictEqual({ stream: STREAM, where: "panel", error: null });
    player.place(AREA);
    expect(view.visible).toBe(true);
    expect(view.webContents.muted).toBe(false);
    // Placed: it stays.
    vi.advanceTimersByTime(DOCK_GRACE_MS);
    expect(view.webContents.destroyed).toBe(false);
  });

  it("stops when no panel places it once it is back", () => {
    const { player, events, view } = setup();
    player.popOut();
    player.place(null);
    popOutWindow().close();
    vi.advanceTimersByTime(DOCK_GRACE_MS - 1);
    expect(view.webContents.destroyed).toBe(false);
    vi.advanceTimersByTime(1);
    expect(view.webContents.destroyed).toBe(true);
    expect(events.at(-1)).toBeNull();
  });

  it("comes back to the panel on request, closing its window", () => {
    const { player, owner, view, events } = setup();
    player.popOut();
    const window = popOutWindow();
    player.dock();
    expect(window.destroyed).toBe(true);
    expect(owner.contentView.children.has(view)).toBe(true);
    expect(events.filter((event) => event?.where === "panel")).toHaveLength(2);
    // Close stops it outright, window or not.
    player.close();
    expect(view.webContents.destroyed).toBe(true);
    expect(events.at(-1)).toBeNull();
  });
});
