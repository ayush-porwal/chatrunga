# Trace the white knight out of the app icon into a one-colour SVG mark.
# Light pixels (the knight's white and its grey shading) are filled; the darker
# eye and nostril fall below the threshold and become holes, like the icon.
import sys
from PIL import Image, ImageFilter
import potrace
src, out, thr = sys.argv[1], sys.argv[2], int(sys.argv[3])
im = Image.open(src).convert("RGBA")
w, h = im.size
px = im.load()
mask = Image.new("L", (w, h))
mp = mask.load()
for y in range(h):
    for x in range(w):
        mp[x, y] = 255 if (px[x, y][3] > 200 and sum(px[x, y][:3]) / 3 > thr) else 0
# An opening removes the thin light halo around the icon's dark outline.
mask = mask.filter(ImageFilter.MinFilter(7)).filter(ImageFilter.MaxFilter(7))
mp = mask.load()
bits = [[mp[x, y] > 127 for x in range(w)] for y in range(h)]
# Keep only the knight's area (drop the icon's light rim lines).
for y in range(h):
    for x in range(w):
        if not (230 <= x <= 800 and 170 <= y <= 820):
            bits[y][x] = False
bm = potrace.Bitmap([[not b for b in row] for row in bits])
plist = bm.trace(turdsize=40, alphamax=1.0, opticurve=True, opttolerance=0.2)
parts = []
for curve in plist:
    s = curve.start_point
    d = [f"M{s.x:.1f} {s.y:.1f}"]
    for seg in curve.segments:
        if seg.is_corner:
            d.append(f"L{seg.c.x:.1f} {seg.c.y:.1f}L{seg.end_point.x:.1f} {seg.end_point.y:.1f}")
        else:
            d.append(f"C{seg.c1.x:.1f} {seg.c1.y:.1f} {seg.c2.x:.1f} {seg.c2.y:.1f} {seg.end_point.x:.1f} {seg.end_point.y:.1f}")
    parts.append("".join(d) + "Z")
xs, ys = [], []
for curve in plist:
    for seg in curve.segments:
        xs.append(seg.end_point.x); ys.append(seg.end_point.y)
x0, y0, x1, y1 = min(xs) - 2, min(ys) - 2, max(xs) + 2, max(ys) + 2
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.0f} {y0:.0f} {x1 - x0:.0f} {y1 - y0:.0f}">'
       f'<path fill="currentColor" fill-rule="evenodd" d="{"".join(parts)}"/></svg>')
open(out, "w").write(svg)
print(out, len(svg), "bytes,", len(plist), "curves, viewBox", f"{x0:.0f} {y0:.0f} {x1 - x0:.0f} {y1 - y0:.0f}")
