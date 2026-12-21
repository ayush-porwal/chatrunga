import { useEffect, useRef, useState, type CSSProperties } from "react";
import { SiteNav } from "../nav/SiteNav";
import { playGame, START, START_VIEW, squareXY } from "./game";
import { drawHalftone } from "./halftone";
import { SQUARE, squareFromQuery } from "./square";
import "./Hero.css";
import "./pieces.css";

function at(x: number, y: number): CSSProperties {
  return { "--x": x, "--y": y };
}

/**
 * The home page hero: the copy beside a board playing a game, with its clocks and White's winning
 * chance along the bottom. Every size derives from `--square` (SQUARE, or `?square=64…120`).
 */
export function Hero() {
  const [square, setSquare] = useState(SQUARE);
  const board = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const black = useRef<HTMLDivElement>(null);
  const whiteClock = useRef<HTMLSpanElement>(null);
  const blackClock = useRef<HTMLSpanElement>(null);
  const win = useRef<HTMLElement>(null);
  const dots = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setSquare(squareFromQuery(window.location.search));
  }, []);

  useEffect(() => {
    if (
      !board.current ||
      !white.current ||
      !black.current ||
      !whiteClock.current ||
      !blackClock.current ||
      !win.current
    )
      return;
    return playGame({
      board: board.current,
      white: white.current,
      black: black.current,
      whiteClock: whiteClock.current,
      blackClock: blackClock.current,
      win: win.current
    });
  }, []);

  // Drawn at once for each square size (a page that is not being rendered yet, such as a background
  // tab, gets no ResizeObserver callback until it is), then again whenever the window resizes it.
  useEffect(() => {
    const canvas = dots.current;
    if (!canvas) return;
    drawHalftone(canvas);
    const observer = new ResizeObserver(() => drawHalftone(canvas));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [square]);

  return (
    <div className="hero" style={{ "--square": `${square}px` }}>
      <SiteNav active="home" />
      <div className="hero__stage">
        <div className="hero__play" aria-hidden="true">
          <div className="hero__glow" />
          <div className="hero__grid" />
          <canvas className="hero__dots" ref={dots} />
          <div className="hero__player hero__player--black" ref={black}>
            <span className="hero__clock" ref={blackClock}>
              {START_VIEW.black}
            </span>
          </div>
          <div className="hero__board" ref={board}>
            {START.map(([sq, piece]) => (
              <div key={sq} className="hero__pc" data-sq={sq} style={at(...squareXY(sq))}>
                <div className="hero__piece" data-piece={piece} />
              </div>
            ))}
          </div>
          <div className="hero__player hero__player--white is-on" ref={white}>
            <span className="hero__clock" ref={whiteClock}>
              {START_VIEW.white}
            </span>
          </div>
        </div>
        <main className="hero__copy">
          <h1 className="hero__title">Make every game count.</h1>
          <p className="hero__lede">
            Play, review your games, train your openings and follow top events live, with a coach
            beside you the whole way.
          </p>
          <div className="hero__actions">
            <a className="btn btn--primary" href="/downloads">
              Download
            </a>
          </div>
        </main>
        <div className="hero__eval" aria-hidden="true">
          <i ref={win} style={{ width: `${START_VIEW.win}%` }} />
        </div>
      </div>
    </div>
  );
}
