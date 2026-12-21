/**
 * The halftone dissolve off the board's left edge, done the print way: the light squares left of the
 * board are a dot screen (eight dots a square) whose dots are big enough at the board's edge to merge
 * into a solid square as bright as the board's, and shrink steadily to nothing over five squares.
 * Dark squares stay empty, so the checker pattern carries through. Dots are clipped to their square.
 *
 * The canvas spans five squares left of the board and the board's height plus the faded row above
 * and below it (9.75 squares, from one square above the board); everything is in squares.
 */
const FIELD = 5;

function ramp(from: number, to: number, v: number): number {
  return Math.min(1, Math.max(0, (v - from) / (to - from)));
}

export function drawHalftone(canvas: HTMLCanvasElement): void {
  const box = canvas.getBoundingClientRect();
  const size = box.width / FIELD;
  if (!(size > 0)) return;
  const width = box.width;
  const height = box.height;
  const pitch = size / 8;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const g = canvas.getContext("2d");
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, width, height);
  g.fillStyle = getComputedStyle(canvas).color;

  const rows = Math.ceil(height / pitch);
  const cols = FIELD * 8;
  for (let j = 0; j < rows; j++) {
    const y = (j + 0.5) * pitch;
    // Fade in over the row above the board and out over the row below it, as the grid does.
    const fade = ramp(0.375 * size, size, y) * ramp(9.75 * size, 9 * size, y);
    if (fade <= 0) continue;
    const row = Math.floor((y - size) / size);
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * pitch;
      const col = Math.floor((x - width) / size);
      // a8 is light: a square is light when its column and row (from a8) add up to an even number.
      if ((((col + row) % 2) + 2) % 2 !== 0) continue;
      const t = (x / width) * fade;
      // Radius from dot area, so the printed coverage falls off evenly; 0.72 of the pitch fills a cell.
      const r = pitch * 0.72 * Math.sqrt(t);
      if (r < 0.5) continue;
      g.save();
      g.beginPath();
      g.rect(width + col * size, size + row * size, size, size);
      g.clip();
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
}
