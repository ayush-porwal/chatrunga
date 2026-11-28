/**
 * The broadcast stream player: a live YouTube or Twitch stream the user picked, played in a view of
 * its own laid over the app window where the panel keeps its place, or moved (still playing) into a
 * small window kept above the others. Closing that window (or "Back to panel") moves the same view
 * back into the panel, still playing; with no panel showing to place it, the stream stops.
 *
 * Why a view and not an iframe in the app's page: YouTube refuses embeds without a Referer
 * (Error 153), which a `file://` page never sends, and Twitch only plays under a `parent` page whose
 * host it is told; both play when their player page is loaded top-level with the app named as its
 * referrer and parent (see streams.ts). The view is sandboxed, isolated, without Node or a preload,
 * in its own in-memory session that grants no permission and downloads nothing; it never navigates
 * (YouTube and Twitch links go to the browser) and opens no window.
 */
import {
  BaseWindow,
  shell,
  session,
  WebContentsView,
  type BrowserWindow,
  type Rectangle,
  type Session,
  type WebContents
} from "electron";
import type {
  BroadcastStreamPlayer,
  BroadcastStreamPlacement,
  BroadcastStream
} from "@chaturanga/shared/types/broadcast";
import { isRecord } from "@chaturanga/shared/types/guards";
import { errorMessage, logger } from "../logger";
import { isPlayerUrl, isWatchPageUrl, PLAYER_REFERRER, playerUrl } from "./streams";

/** In memory: nothing the players store outlives the app. */
const PARTITION = "broadcast-stream";
/** The pop-out window's first size (16:9), and its smallest. */
const POP_OUT_SIZE = { width: 480, height: 270 };
const POP_OUT_MIN = { width: 256, height: 144 };
/**
 * How long a stream back from its window waits for the panel to place it: with no panel showing (no
 * followed game, another page) nothing does, and it stops.
 */
export const DOCK_GRACE_MS = 1500;

let configured: Session | null = null;

/** The players' session, set up on first use: no permission, no download. */
function playerSession(): Session {
  if (configured) return configured;
  const player = session.fromPartition(PARTITION);
  player.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  player.setPermissionCheckHandler(() => false);
  player.on("will-download", (event) => event.preventDefault());
  configured = player;
  return player;
}

/** The webContents is a stream player's (hardened by `hardenStreamContents`, not as the app's). */
export function isStreamContents(contents: WebContents): boolean {
  return configured !== null && contents.session === configured;
}

/** Sends YouTube and Twitch pages to the browser; anything else is dropped. */
function openWatchPage(url: string): void {
  if (isWatchPageUrl(url)) void shell.openExternal(url);
}

/**
 * A player stays on its player page: links and new windows go to the browser (YouTube and Twitch
 * pages only), redirects only to the player hosts, and no webview is ever attached.
 */
export function hardenStreamContents(contents: WebContents): void {
  contents.setWindowOpenHandler(({ url }) => {
    openWatchPage(url);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, url) => {
    event.preventDefault();
    openWatchPage(url);
  });
  contents.on("will-redirect", (event) => {
    if (event.isMainFrame && !isPlayerUrl(event.url)) event.preventDefault();
  });
  contents.on("will-attach-webview", (event) => event.preventDefault());
}

export class StreamPlayer {
  private view: WebContentsView | null = null;
  private owner: BrowserWindow | null = null;
  private popOutWindow: BaseWindow | null = null;
  private player: BroadcastStreamPlayer = null;
  /** Where the pop-out window was last (while the app runs). */
  private popOutBounds: Rectangle | null = null;
  /** The panel's last word on where its player goes. */
  private placement: BroadcastStreamPlacement = null;
  /** Running while a stream back from its window waits for the panel to place it. */
  private dockTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly onOwnerClosed = () => this.close();
  /** The app's page reloading forgets the panel's player: it goes (a popped-out one plays on). */
  private readonly onOwnerReload = (
    event: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>
  ) => {
    if (event.isMainFrame && !event.isSameDocument && this.player?.where === "panel") this.close();
  };

  constructor(private readonly emit: (player: BroadcastStreamPlayer) => void) {}

  /** Plays `stream` in `owner`'s panel (hidden until placed), replacing whatever was playing. */
  play(owner: BrowserWindow, stream: BroadcastStream): void {
    this.teardown();
    const view = new WebContentsView({
      webPreferences: {
        session: playerSession(),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        // Someone picked this stream: it may start with sound.
        autoplayPolicy: "no-user-gesture-required"
      }
    });
    view.setBackgroundColor("#000000");
    view.setVisible(false);
    owner.contentView.addChildView(view);
    owner.once("closed", this.onOwnerClosed);
    owner.webContents.on("did-start-navigation", this.onOwnerReload);
    this.view = view;
    this.owner = owner;
    const contents = view.webContents;
    contents.on("render-process-gone", (_event, details) => {
      if (details.reason === "clean-exit") return;
      this.fail(view, "The stream player stopped.");
    });
    contents
      .loadURL(playerUrl(stream), { httpReferrer: PLAYER_REFERRER })
      .catch((error: unknown) => {
        // Replaced by another load (another stream picked): not a failure.
        if (isRecord(error) && error.code === "ERR_ABORTED") return;
        logger.warn("broadcasts", "stream player failed to load:", errorMessage(error));
        this.fail(view, "The stream couldn't be loaded.");
      });
    this.update({ stream, where: "panel", error: null });
    this.place(this.placement);
  }

  /**
   * Lays the panel's player over its place (CSS pixels of the owner's page), or hides it. Kept for
   * the next stream picked while the place stays put.
   */
  place(placement: BroadcastStreamPlacement): void {
    this.placement = placement;
    const { view, owner } = this;
    if (!view || !owner || owner.isDestroyed() || this.player?.where !== "panel") return;
    // The panel has a place for it (on screen, or under something opened over it).
    if (placement !== null) this.clearDockTimer();
    if (placement === null || placement === "covered") {
      view.setVisible(false);
      // Off screen it is silent; covered for a moment (a dialog over it), it is still heard.
      if (placement === null) view.webContents.setAudioMuted(true);
      return;
    }
    const zoom = owner.webContents.getZoomFactor();
    view.setBounds({
      x: Math.round(placement.x * zoom),
      y: Math.round(placement.y * zoom),
      width: Math.round(placement.width * zoom),
      height: Math.round(placement.height * zoom)
    });
    view.webContents.setAudioMuted(false);
    view.setVisible(true);
  }

  /** Moves the playing stream into a small window kept above the others (it goes on playing). */
  popOut(): void {
    const { view, owner, player } = this;
    if (!view || !player || player.where !== "panel" || player.error) return;
    if (owner && !owner.isDestroyed()) owner.contentView.removeChildView(view);
    const window = new BaseWindow({
      ...POP_OUT_SIZE,
      useContentSize: true,
      minWidth: POP_OUT_MIN.width,
      minHeight: POP_OUT_MIN.height,
      title: "Live stream",
      alwaysOnTop: true,
      fullscreenable: false,
      backgroundColor: "#000000"
    });
    // The constructor's alwaysOnTop doesn't hold on macOS: set it once the window exists.
    window.setAlwaysOnTop(true, "floating");
    if (this.popOutBounds) window.setBounds(this.popOutBounds);
    window.setAspectRatio(16 / 9);
    window.contentView.addChildView(view);
    const fit = () => {
      const [width = 0, height = 0] = window.getContentSize();
      view.setBounds({ x: 0, y: 0, width, height });
    };
    fit();
    window.on("resize", fit);
    window.on("close", () => {
      this.popOutBounds = window.getBounds();
    });
    // Closed from its own close button: back into the panel (the view outlives its window).
    window.on("closed", () => {
      if (this.popOutWindow === window) this.dock();
    });
    this.popOutWindow = window;
    view.webContents.setAudioMuted(false);
    view.setVisible(true);
    this.update({ ...player, where: "window" });
  }

  /**
   * Moves the popped-out stream back into the panel, still playing: hidden and silent until the
   * panel places it, and stopped if it doesn't within DOCK_GRACE_MS (no panel showing).
   */
  dock(): void {
    const { view, owner, popOutWindow, player } = this;
    if (!view || !player || player.where !== "window") return;
    this.popOutWindow = null;
    if (popOutWindow && !popOutWindow.isDestroyed()) {
      this.popOutBounds = popOutWindow.getBounds();
      popOutWindow.contentView.removeChildView(view);
      popOutWindow.destroy();
    }
    if (!owner || owner.isDestroyed() || view.webContents.isDestroyed()) {
      this.close();
      return;
    }
    view.setVisible(false);
    view.webContents.setAudioMuted(true);
    owner.contentView.addChildView(view);
    this.update({ ...player, where: "panel" });
    this.clearDockTimer();
    this.dockTimer = setTimeout(() => {
      this.dockTimer = null;
      if (this.view === view) this.close();
    }, DOCK_GRACE_MS);
  }

  /** Stops the stream (its view and window go). */
  close(): void {
    this.teardown();
    this.update(null);
  }

  /** The stream stopped: the panel says why (with the way to the browser). */
  private fail(view: WebContentsView, error: string): void {
    const { player } = this;
    if (this.view !== view || !player) return;
    this.teardown();
    this.update({ stream: player.stream, where: "panel", error });
  }

  private clearDockTimer(): void {
    if (this.dockTimer) clearTimeout(this.dockTimer);
    this.dockTimer = null;
  }

  private teardown(): void {
    this.clearDockTimer();
    const { view, owner, popOutWindow } = this;
    this.view = null;
    this.owner = null;
    this.popOutWindow = null;
    if (owner && !owner.isDestroyed()) {
      owner.off("closed", this.onOwnerClosed);
      owner.webContents.off("did-start-navigation", this.onOwnerReload);
      if (view) owner.contentView.removeChildView(view);
    }
    if (popOutWindow && !popOutWindow.isDestroyed()) {
      this.popOutBounds = popOutWindow.getBounds();
      popOutWindow.destroy();
    }
    if (view && !view.webContents.isDestroyed()) view.webContents.close();
  }

  private update(player: BroadcastStreamPlayer): void {
    this.player = player;
    this.emit(player);
  }
}
