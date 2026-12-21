# Chaturanga colour system

Status: proposal from a read-only consult. Nothing in the repo was changed. Every number below was computed (OKLCH to sRGB, WCAG 2.x ratio, APCA Lc, colour-blind simulation); nothing was rendered, so the look still needs an eye test on the showcase page.

## 0. Summary

- **Brand becomes indigo** (hue 277), the complement of the ivory text. Ivory stays the text colour.
- **Neutrals go warm** (hue 80–87) on one 12-step ramp. Every text step passes 4.5:1 on every neutral background.
- **Green now means only "good"**. Selected, active and focus move to indigo. Info merges into indigo.
- **Move marks follow a rule**: an ordinal scale (success, warn, their midpoint, danger) plus a special lane (cyan, magenta) and a neutral lane.
- **Board highlights are derived per theme**; marks that must be seen (dots, check, arrows, badges, coach ring) are drawn in two tones, ink plus ivory, which holds 3:1 on all 22 square colours.
- **Token count goes from 53 to 62**; 23 names are deleted or merged, 8 glass variants leave the contract.

Three things need sign-off because they bend the brief:

1. **Status lightness is staggered, not equal.** At equal lightness, success and danger are the same colour under deuteranopia (distance 3.1; today's great vs blunder is 2.0). Staggered (warn 0.80, success 0.73, danger 0.61) it is 11.3. Chroma stays matched (0.135; danger 0.15) and below the accent (0.164).
2. **Info is an alias of the accent**, not its own hue. Blue 250 sits 27° from indigo, and info is used 13 times.
3. **Selection on the board turns lavender on warm boards** (brown default included). It measures far better than today's green, but it is a taste call.

Method: OKLCH values are gamut-mapped to sRGB by lowering chroma; hex is the rounded result. "ΔE" is OKLab distance ×100 (2 is just noticeable; this spec treats 8 as "visible at a glance"). Colour-blind simulation is Machado 2009 at full severity. APCA Lc is shown as an absolute value.

## 1. Decisions and rationale

**Hue budget** (OKLCH hue, degrees)

| Arc     | Owner          | Meaning                                                      | Assigned hue |
| ------- | -------------- | ------------------------------------------------------------ | ------------ |
| 10–40   | danger         | wrong, destructive, blunder                                  | 25           |
| 40–64   | derived        | mistake: midpoint of warn and danger, never assigned by hand | 52           |
| 64–95   | warn           | needs attention, inaccuracy                                  | 80           |
| 95–125  | board only     | last-move tint; never a UI meaning                           | 100–110      |
| 140–180 | success        | done, correct, good move                                     | 160          |
| 195–235 | special A      | exceptional move (brilliant, great)                          | 215          |
| 235–255 | guard band     | unassigned (old info blue)                                   | –            |
| 255–295 | brand / accent | yours, selected, interactive, info                           | 277          |
| 305–345 | special B      | reserved (novelty)                                           | 325          |
| 345–10  | guard band     | unassigned                                                   | –            |

- **Why indigo.** It is 108° or more from every status hue, 10° from ivory's complement (87° + 180°), and keeps 99–104% of its chroma under protanopia and deuteranopia. The most-used signal in the app (selected/active) gets the one hue axis colour-blind users keep.
- **Why success moved to 160.** A bluer green separates from amber and red under colour-blind simulation; hue 150 did not.
- **Hypothesis verdict: holds, with one refinement.** Good = success, dubious = warn, bad = danger works. Mistake needs a fourth level, so it is the hue midpoint (52°), and the negative side also steps down in lightness (0.80, 0.67, 0.61) so "darker = worse" survives colour blindness.
- **Solid fills.** Dark mode: light, vivid fill (L 0.61–0.80) with an ink label. Light mode: deep fill (L 0.40–0.535) with a paper label. One label token (`solid-fg`) works on every solid, which also keeps user themes safe.
- **Five ambers become one.** Warn keeps amber. Mistake moves to orange, book to neutral, the coach's square reference to accent, caution is deleted.

## 2. Ramps

Step jobs for hue ramps: 1 tinted page background, 2 subtle background, 3 fill, 4 fill hover, 5 fill active, 6 subtle border, 7 border, 8 strong border (3:1 on n1–n3), 9 solid, 10 solid hover, 11 text and icons, 12 text on own fills.

The neutral ramp trades one fill and the two solid steps for an extra background and two extra text steps: 1–3 backgrounds, 4–5 fills, 6–8 borders, 9–12 text.

Steps 1–8 and 12 share one lightness across all hues. Steps 9–11 are staggered per hue (section 0, point 1).

**neutral** (h 80–87)

| Step | Dark OKLCH     | Dark hex  | Light OKLCH    | Light hex |
| ---- | -------------- | --------- | -------------- | --------- |
| 1    | 0.185 0.005 80 | `#141210` | 0.985 0.005 87 | `#fbfaf6` |
| 2    | 0.215 0.006 80 | `#1b1916` | 0.968 0.007 87 | `#f6f4ef` |
| 3    | 0.245 0.006 80 | `#22201d` | 0.948 0.008 87 | `#f0eee8` |
| 4    | 0.275 0.007 80 | `#292724` | 0.925 0.009 87 | `#e9e6e0` |
| 5    | 0.305 0.007 80 | `#312f2b` | 0.895 0.010 87 | `#dfdcd5` |
| 6    | 0.34 0.008 80  | `#3a3833` | 0.875 0.010 87 | `#d9d5cf` |
| 7    | 0.40 0.008 80  | `#4a4743` | 0.82 0.011 85  | `#c7c4bc` |
| 8    | 0.54 0.009 80  | `#716e69` | 0.62 0.012 82  | `#8a867e` |
| 9    | 0.68 0.010 82  | `#9b9891` | 0.49 0.012 80  | `#646059` |
| 10   | 0.78 0.010 85  | `#bab7b0` | 0.42 0.012 80  | `#514c46` |
| 11   | 0.89 0.010 87  | `#dddad3` | 0.32 0.010 80  | `#36322d` |
| 12   | 0.959 0.010 87 | `#f4f1ea` | 0.21 0.008 80  | `#1a1814` |

**accent** (indigo, h 277)

| Step | Dark OKLCH      | Dark hex  | Light OKLCH     | Light hex |
| ---- | --------------- | --------- | --------------- | --------- |
| 1    | 0.205 0.018 277 | `#15161f` | 0.985 0.007 277 | `#f9faff` |
| 2    | 0.235 0.030 277 | `#1a1d2c` | 0.967 0.015 277 | `#f1f3ff` |
| 3    | 0.285 0.050 277 | `#242743` | 0.94 0.028 277  | `#e6eafe` |
| 4    | 0.325 0.062 277 | `#2c3153` | 0.91 0.042 277  | `#dadffe` |
| 5    | 0.365 0.074 277 | `#353a65` | 0.88 0.057 277  | `#cdd5fd` |
| 6    | 0.41 0.085 277  | `#3f4578` | 0.84 0.077 277  | `#bdc7fd` |
| 7    | 0.48 0.100 277  | `#505795` | 0.77 0.100 277  | `#a4aff4` |
| 8    | 0.57 0.120 277  | `#666fbd` | 0.60 0.120 277  | `#6f78c7` |
| 9    | 0.68 0.164 277  | `#808bfb` | 0.52 0.190 277  | `#5354d3` |
| 10   | 0.73 0.135 277  | `#939efc` | 0.475 0.190 277 | `#4846c3` |
| 11   | 0.79 0.103 277  | `#aab5fc` | 0.45 0.150 277  | `#4447a6` |
| 12   | 0.92 0.037 277  | `#dee3fe` | 0.27 0.070 277  | `#1e2248` |

**success** (h 160)

| Step | Dark OKLCH      | Dark hex  | Light OKLCH     | Light hex |
| ---- | --------------- | --------- | --------------- | --------- |
| 1    | 0.205 0.018 160 | `#101a14` | 0.985 0.008 160 | `#f6fcf8` |
| 2    | 0.235 0.030 160 | `#112219` | 0.967 0.018 160 | `#eaf8f0` |
| 3    | 0.285 0.050 160 | `#0f3221` | 0.94 0.035 160  | `#d8f3e3` |
| 4    | 0.325 0.062 160 | `#103e29` | 0.91 0.050 160  | `#c6ecd6` |
| 5    | 0.365 0.074 160 | `#0f4a31` | 0.88 0.065 160  | `#b3e5c9` |
| 6    | 0.41 0.085 160  | `#11583a` | 0.84 0.080 160  | `#9ddbb9` |
| 7    | 0.48 0.100 160  | `#176e4a` | 0.77 0.100 160  | `#78c89e` |
| 8    | 0.57 0.120 160  | `#1d8c5e` | 0.60 0.120 160  | `#2b9667` |
| 9    | 0.73 0.135 160  | `#4ac18a` | 0.52 0.113 160  | `#107c52` |
| 10   | 0.78 0.135 160  | `#5cd299` | 0.475 0.103 160 | `#0d6d48` |
| 11   | 0.81 0.105 160  | `#81d6aa` | 0.45 0.098 160  | `#0b6542` |
| 12   | 0.92 0.040 160  | `#cfeddc` | 0.27 0.059 160  | `#022f1c` |

**warn** (h 80)

| Step | Dark OKLCH     | Dark hex  | Light OKLCH    | Light hex |
| ---- | -------------- | --------- | -------------- | --------- |
| 1    | 0.205 0.018 80 | `#1c160e` | 0.985 0.008 80 | `#fdfaf4` |
| 2    | 0.235 0.030 80 | `#261c0d` | 0.967 0.018 80 | `#fbf3e7` |
| 3    | 0.285 0.050 80 | `#372709` | 0.94 0.035 80  | `#f8e9d2` |
| 4    | 0.325 0.062 80 | `#453006` | 0.91 0.050 80  | `#f3debd` |
| 5    | 0.365 0.073 80 | `#523905` | 0.88 0.065 80  | `#eed3a7` |
| 6    | 0.41 0.082 80  | `#614506` | 0.84 0.080 80  | `#e6c58f` |
| 7    | 0.48 0.095 80  | `#7a560a` | 0.77 0.100 80  | `#d6ad68` |
| 8    | 0.57 0.113 80  | `#9a6f10` | 0.60 0.119 80  | `#a57712` |
| 9    | 0.80 0.135 80  | `#ebb34b` | 0.535 0.106 80 | `#8d650e` |
| 10   | 0.85 0.135 80  | `#fcc35d` | 0.49 0.097 80  | `#7d590b` |
| 11   | 0.88 0.105 80  | `#fcd086` | 0.47 0.093 80  | `#76540a` |
| 12   | 0.92 0.040 80  | `#f3e2c7` | 0.27 0.054 80  | `#342302` |

**danger** (h 25)

| Step | Dark OKLCH     | Dark hex  | Light OKLCH    | Light hex |
| ---- | -------------- | --------- | -------------- | --------- |
| 1    | 0.205 0.018 25 | `#1f1413` | 0.985 0.007 25 | `#fff8f8` |
| 2    | 0.235 0.030 25 | `#2b1817` | 0.967 0.016 25 | `#fff0ef` |
| 3    | 0.285 0.050 25 | `#40201d` | 0.94 0.029 25  | `#fee4e1` |
| 4    | 0.325 0.062 25 | `#4f2624` | 0.91 0.044 25  | `#fed7d3` |
| 5    | 0.365 0.074 25 | `#602d2a` | 0.88 0.061 25  | `#fec9c3` |
| 6    | 0.41 0.085 25  | `#723632` | 0.84 0.080 25  | `#fbb7b0` |
| 7    | 0.48 0.100 25  | `#8d4540` | 0.77 0.100 25  | `#ed9b94` |
| 8    | 0.57 0.120 25  | `#b35852` | 0.60 0.120 25  | `#bd615b` |
| 9    | 0.61 0.150 25  | `#ce5954` | 0.40 0.150 25  | `#861118` |
| 10   | 0.66 0.150 25  | `#df6862` | 0.355 0.138 25 | `#730711` |
| 11   | 0.72 0.105 25  | `#df8a83` | 0.34 0.132 25  | `#6d060f` |
| 12   | 0.92 0.039 25  | `#fedbd8` | 0.27 0.070 25  | `#431614` |

**orange** (marks only: mistake, h 52)

| Step | Dark OKLCH     | Dark hex  | Light OKLCH    | Light hex |
| ---- | -------------- | --------- | -------------- | --------- |
| 1    | 0.205 0.018 52 | `#1e1510` | 0.985 0.008 52 | `#fff9f5` |
| 2    | 0.235 0.030 52 | `#291a11` | 0.967 0.018 52 | `#fff1e9` |
| 3    | 0.285 0.050 52 | `#3d2211` | 0.94 0.033 52  | `#fee6d7` |
| 4    | 0.325 0.062 52 | `#4d2a13` | 0.91 0.050 52  | `#fdd9c4` |
| 5    | 0.365 0.074 52 | `#5c3215` | 0.88 0.065 52  | `#fbccb1` |
| 6    | 0.41 0.085 52  | `#6e3b19` | 0.84 0.080 52  | `#f5bc9b` |
| 7    | 0.48 0.100 52  | `#894b21` | 0.77 0.100 52  | `#e7a278` |
| 8    | 0.57 0.120 52  | `#ae602c` | 0.60 0.120 52  | `#b76935` |
| 9    | 0.67 0.135 52  | `#d57b3e` | 0.465 0.115 52 | `#8a4309` |
| 10   | 0.72 0.135 52  | `#e68a4e` | 0.42 0.104 52  | `#783907` |
| 11   | 0.77 0.105 52  | `#eaa175` | 0.40 0.099 52  | `#703506` |
| 12   | 0.92 0.040 52  | `#fbdecd` | 0.27 0.067 52  | `#3f1b02` |

**cyan** (marks only: special A, h 215)

| Step | Dark OKLCH      | Dark hex  | Light OKLCH     | Light hex |
| ---- | --------------- | --------- | --------------- | --------- |
| 1    | 0.205 0.018 215 | `#0d191c` | 0.985 0.008 215 | `#f4fcfd` |
| 2    | 0.235 0.030 215 | `#0b2227` | 0.967 0.018 215 | `#e7f8fc` |
| 3    | 0.285 0.048 215 | `#033039` | 0.94 0.035 215  | `#d2f2fa` |
| 4    | 0.325 0.055 215 | `#043b46` | 0.91 0.050 215  | `#bceaf6` |
| 5    | 0.365 0.062 215 | `#064653` | 0.88 0.065 215  | `#a6e3f2` |
| 6    | 0.41 0.070 215  | `#085462` | 0.84 0.080 215  | `#8cd8eb` |
| 7    | 0.48 0.081 215  | `#0d697a` | 0.77 0.100 215  | `#5fc4dc` |
| 8    | 0.57 0.097 215  | `#14859b` | 0.60 0.102 215  | `#168fa6` |
| 9    | 0.77 0.120 215  | `#3fc7e4` | 0.535 0.091 215 | `#117a8e` |
| 10   | 0.82 0.120 215  | `#54d8f4` | 0.49 0.083 215  | `#0e6c7e` |
| 11   | 0.84 0.105 215  | `#70dcf5` | 0.46 0.078 215  | `#0c6373` |
| 12   | 0.92 0.040 215  | `#c8ecf5` | 0.27 0.046 215  | `#022c34` |

**magenta** (marks only: special B, h 325)

| Step | Dark OKLCH      | Dark hex  | Light OKLCH     | Light hex |
| ---- | --------------- | --------- | --------------- | --------- |
| 1    | 0.205 0.018 325 | `#1b141c` | 0.985 0.008 325 | `#fdf8fd` |
| 2    | 0.235 0.030 325 | `#251926` | 0.967 0.018 325 | `#fbf0fb` |
| 3    | 0.285 0.050 325 | `#372138` | 0.94 0.035 325  | `#f8e4f8` |
| 4    | 0.325 0.062 325 | `#442845` | 0.91 0.050 325  | `#f3d7f4` |
| 5    | 0.365 0.074 325 | `#523054` | 0.88 0.065 325  | `#eec9f0` |
| 6    | 0.41 0.085 325  | `#613964` | 0.84 0.080 325  | `#e6b9e8` |
| 7    | 0.48 0.100 325  | `#7a487c` | 0.77 0.100 325  | `#d59ed8` |
| 8    | 0.57 0.120 325  | `#9a5d9e` | 0.60 0.120 325  | `#a465a7` |
| 9    | 0.61 0.135 325  | `#ab64af` | 0.40 0.150 325  | `#6d2073` |
| 10   | 0.66 0.135 325  | `#bb73bf` | 0.355 0.150 325 | `#600f65` |
| 11   | 0.72 0.105 325  | `#c68dc9` | 0.34 0.150 325  | `#5b0861` |
| 12   | 0.92 0.040 325  | `#f3dcf4` | 0.27 0.070 325  | `#371939` |

Where the gamut is narrower than the target chroma (amber, green and cyan in light mode), chroma is capped at 96% of the sRGB maximum.

## 3. Semantic tokens (the theme contract)

"n" is the neutral ramp. In light mode the surface order flips (cards are lighter than the page), so dark and light steps differ on purpose.

| Token                                                   | Dark                                       | Light              | Role and example                                                                     |
| ------------------------------------------------------- | ------------------------------------------ | ------------------ | ------------------------------------------------------------------------------------ |
| `canvas`                                                | n1 `#141210`                               | n2                 | Page background, the inset content panel                                             |
| `surface-sunken`                                        | n1                                         | n3                 | Inputs, wells, code blocks                                                           |
| `surface`                                               | n2 `#1b1916`                               | n1                 | Cards, panels, list rows                                                             |
| `surface-raised`                                        | n3 `#22201d`                               | n1 + shadow        | Modals, popovers, menus                                                              |
| `chrome`                                                | n2                                         | n3                 | Titlebar and sidebar                                                                 |
| `control`                                               | n4 `#292724`                               | n4                 | Default button, neutral selected                                                     |
| `control-hover`                                         | n5 `#312f2b`                               | n5                 | Hover of neutral controls                                                            |
| `line-subtle`                                           | n6 `#3a3833`                               | n6                 | Dividers inside a card                                                               |
| `line`                                                  | n7 `#4a4743`                               | n7                 | Decorative border: cards, buttons                                                    |
| `line-strong`                                           | n8 `#716e69`                               | n8                 | The only edge of a control: inputs, checkboxes, switch off (3:1 on n1–n3)            |
| `fg`                                                    | n12 `#f4f1ea`                              | n12                | Primary text, headings                                                               |
| `fg-secondary`                                          | n11                                        | n11                | Body text in panels                                                                  |
| `fg-muted`                                              | n10                                        | n10                | Descriptions, metadata                                                               |
| `fg-subtle`                                             | n9 `#9b9891`                               | n9                 | Captions, placeholders, disabled                                                     |
| `solid-fg`                                              | n1 dark `#141210`                          | n1 light `#fbfaf6` | Label or glyph on any solid fill                                                     |
| `accent`                                                | accent 11 `#aab5fc`                        | 11                 | Accent text and icons, focus ring, selected border, links, coach's square references |
| `accent-solid`                                          | accent 9 `#808bfb`                         | 9                  | Primary button, selected move, switch on, progress                                   |
| `accent-solid-hover`                                    | accent 10                                  | 10                 | Hover of the above                                                                   |
| `accent-soft`                                           | accent 3 `#242743`                         | 3                  | Tinted fill: selected tile or row, quiet primary                                     |
| `accent-soft-hover`                                     | accent 4                                   | 4                  | Hover of tinted fill                                                                 |
| `accent-line`                                           | accent 7 `#505795`                         | 7                  | Border of tinted components                                                          |
| `accent-fg`                                             | accent 12 `#dee3fe`                        | 12                 | Text on `accent-soft`                                                                |
| `info`, `info-soft`, `info-line`                        | accent 11, 3, 7                            | same               | Aliases, so "info" stays a role a user theme can recolour                            |
| `success`                                               | success 11 `#81d6aa`                       | 11                 | Success text and icons: saved, installed, correct                                    |
| `success-soft`                                          | success 3                                  | 3                  | Success notice background                                                            |
| `success-line`                                          | success 7                                  | 7                  | Success notice border                                                                |
| `success-solid`                                         | success 9 `#4ac18a`                        | 9                  | Win bar, "stayed in book" segment                                                    |
| `warn`, `warn-soft`, `warn-line`, `warn-solid`          | warn 11 `#fcd086`, 3, 7, 9 `#ebb34b`       | same steps         | Needs attention: unsaved, unprepared, engine disagrees                               |
| `danger`, `danger-soft`, `danger-line`, `danger-solid`  | danger 11 `#df8a83`, 3, 7, 9 `#ce5954`     | same steps         | Errors, destructive actions, low clock                                               |
| `mark-good` / `-text`                                   | success 9 / 11                             | same               | Good, excellent                                                                      |
| `mark-dubious` / `-text`                                | warn 9 / 11                                | same               | Inaccuracy                                                                           |
| `mark-poor` / `-text`                                   | orange 9 `#d57b3e` / 11                    | same               | Mistake                                                                              |
| `mark-bad` / `-text`                                    | danger 9 / 11                              | same               | Blunder, miss                                                                        |
| `mark-special` / `-text`                                | cyan 9 `#3fc7e4` / 11                      | same               | Brilliant, great                                                                     |
| `mark-special-2` / `-text`                              | magenta 9 `#ab64af` / 11                   | same               | Reserved: novelty                                                                    |
| `mark-neutral` / `-text`                                | n7 / n10                                   | n7 / n10           | Book. Its glyph uses `fg`, not `solid-fg`                                            |
| `side-white`                                            | `#f4f1ea`                                  | same               | White: clock box, eval bar and chart share, side dot                                 |
| `side-white-fg`                                         | `#141210`                                  | same               | Text on White's box                                                                  |
| `side-black`                                            | `#312f2b`                                  | same               | Black: clock box, eval bar and chart share, side dot                                 |
| `side-black-fg`                                         | `#f4f1ea`                                  | same               | Text on Black's box                                                                  |
| `board-ink`, `board-ivory`                              | `#141210`, `#f4f1ea`                       | same               | The two tones of every functional board mark                                         |
| `board-check`                                           | oklch(0.60 0.22 27) `#e62c2c`              | same               | Check glow core                                                                      |
| `arrow-good`, `arrow-bad`, `arrow-accent`, `arrow-note` | `#06492e`, `#840915`, `#332e9b`, `#543b05` | same               | Arrow fills; always with an ivory casing                                             |

Rules that go with the contract:

- Components use semantic tokens only, never ramp steps.
- No opacity modifier on text, ring or border tokens. Use `-soft`, `-line` and `-solid` instead of `accent/15`, `border-danger/30`.
- `side-*`, `board-*` and `arrow-*` do not flip with light and dark, because the board does not.
- `side-black` on the dark canvas is only 1.4:1, and `side-white` on the light canvas 1.03:1: both boxes and the eval bar carry a 1px `line` ring.
- Glass chrome is a generated override block, not eight sibling tokens: inside `html.glass [data-chrome]`, `control`, `control-hover`, `line-subtle`, `line`, `line-strong` become ivory `rgb(244 241 234 / α)` at 0.09, 0.13, 0.07, 0.10, 0.16; `chrome` becomes `rgb(27 25 22 / 0.94)`; `danger-soft` becomes `danger-solid` at 14%.

## 4. Move classification rule

Every kind is (lane, level, glyph). Colour comes from lane and level only; the glyph names the kind. A new kind picks a lane and a glyph and needs no new colour.

- **Quality lane (ordinal).** Levels +1, −1, −2, −3. Hue anchors are success (160), warn (80), danger (25); −2 is the midpoint (52). Lightness falls on the negative side: 0.80, 0.67, 0.61. No more than three negative levels: a fourth would drop below ΔE 7 under colour-blind simulation.
- **Special lane (categorical).** Outside the scale. Special A (cyan) means "exceptional, verified by a deeper search". Special B (magenta) is reserved. A third special hue does not fit the budget: reuse A or B with a new glyph.
- **Neutral lane.** No judgement.

| Kind today       | Lane, level                                                 | Token                     | Glyph   | Change                     |
| ---------------- | ----------------------------------------------------------- | ------------------------- | ------- | -------------------------- |
| brilliant        | special A                                                   | `mark-special`            | !!      | was dark green             |
| great            | special A                                                   | `mark-special`            | !       | was identical to good      |
| excellent        | quality +1                                                  | `mark-good`               | its own | was a third green          |
| good             | quality +1                                                  | `mark-good`               | its own | –                          |
| book             | neutral                                                     | `mark-neutral`            | book    | was tan (an amber)         |
| inaccuracy       | quality −1                                                  | `mark-dubious`            | ?!      | was blue                   |
| mistake          | quality −2                                                  | `mark-poor`               | ?       | was amber                  |
| blunder          | quality −3                                                  | `mark-bad`                | ??      | –                          |
| miss             | quality, at its own severity; −3 if not available at render | `mark-poor` or `mark-bad` | target  | was a duplicate of blunder |
| novelty (future) | special B                                                   | `mark-special-2`          | N       | new                        |

Glyph on fill, dark mode: 4.6:1 at worst (`mark-bad`, `mark-special-2`), 9.9:1 at best. Today white on mistake is 2.25:1.

## 5. Board highlights

Two kinds of highlight, with different bars.

**Functional marks must reach 3:1 on any square.** No single colour can: walnut's squares are 3.6:1 apart, and nothing is 3:1 from both. So every functional mark has an ink part and an ivory part. For any square, the better of the two is at least 4.3:1 on all 22 colours, and the rule also covers custom square colours.

| Mark                         | Drawing                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------- |
| Legal-move dot               | Ink core at α 0.66 with an ivory rim at α 0.75; capture ring the same             |
| Check                        | `board-check` radial glow plus a 2px inset ring, ivory inside ink                 |
| Coach's square reference     | 2px ivory + 1px ink inset ring, with the theme's selected tint at α 0.35          |
| Arrows                       | Deep fill (luminance ≤ 0.053) with an ivory casing; pale arrows are advisory only |
| Move-mark badge on the board | Fill, 1.5px ink ring, ivory hairline outside                                      |

| Theme     | Best of ink, ivory vs light / dark square | Dot, best of core and rim | Today's dot |
| --------- | ----------------------------------------- | ------------------------- | ----------- |
| brown     | 13.6 / 5.9                                | 5.3 / 3.4                 | 1.7 / 1.5   |
| green     | 15.8 / 5.6                                | 5.6 / 3.3                 | 1.7 / 1.5   |
| blue      | 14.9 / 5.5                                | 5.5 / 3.3                 | 1.7 / 1.5   |
| purple    | 14.3 / 4.3                                | 5.4 / 3.2                 | 1.7 / 1.4   |
| gray      | 13.2 / 5.8                                | 5.2 / 3.4                 | 1.7 / 1.5   |
| rose      | 14.1 / 4.9                                | 5.4 / 3.1                 | 1.7 / 1.5   |
| newspaper | 16.4 / 6.1                                | 5.7 / 3.5                 | 1.7 / 1.5   |
| wood      | 10.7 / 4.4                                | 4.7 / 3.2                 | 1.7 / 1.4   |
| walnut    | 8.3 / 7.3                                 | 4.1 / 4.9                 | 1.6 / 1.3   |
| slate     | 12.1 / 5.4                                | 5.0 / 3.9                 | 1.7 / 1.3   |
| sapphire  | 5.1 / 5.4                                 | 3.2 / 3.8                 | 1.5 / 1.4   |

Arrows: the four fills with the ivory casing reach 3.04–3.08:1 on their worst square. Chessground's defaults alone reach 1.08–1.44:1.

**Tints are advisory and are measured by ΔE.** Last move uses the "sun" family (hue 100–110). Selected, premove and destination hover use the accent hue (277), so "selected" means the same on the board as in the UI. Lightness and alpha are picked per theme.

The rule, for presets and for custom squares at runtime:

- Candidates: last move, hue 100 or 110, L 0.70–0.90 in steps of 0.02, α 0.45–0.60; selected, hue 277, L 0.56–0.84, α 0.50–0.60. Chroma is min(0.19, 96% of gamut).
- Score: composite the tint over each square, take the smallest ΔE to the plain square across normal, protanopia and deuteranopia, and across both squares.
- Pick the highest score, treating anything over 12 as equal, then the lowest alpha.
- Premove = selected tint at α −0.15. Destination hover = selected tint at α 0.35. Puzzle flash = `mark-good` / `mark-bad` at α 0.6.

| Theme     | Last move tint           | Result light / dark   | ΔE l / d    | Selected tint             | Result light / dark   | ΔE l / d    |
| --------- | ------------------------ | --------------------- | ----------- | ------------------------- | --------------------- | ----------- |
| brown     | `rgb(214 191 32 / 0.6)`  | `#e0c95c` / `#c9a93b` | 9.4 / 10.5  | `rgb(93 97 224 / 0.5)`    | `#a79dcb` / `#8975a2` | 20.0 / 13.2 |
| green     | `rgb(204 205 34 / 0.6)`  | `#dada68` / `#aab737` | 11.6 / 12.1 | `rgb(93 97 224 / 0.5)`    | `#a6a8d9` / `#6a7c9b` | 21.8 / 13.7 |
| blue      | `rgb(179 159 25 / 0.45)` | `#c7c793` / `#859674` | 13.4 / 12.2 | `rgb(93 97 224 / 0.6)`    | `#8e97e9` / `#5e73d3` | 23.9 / 8.8  |
| purple    | `rgb(179 159 25 / 0.45)` | `#d0c192` / `#997f64` | 13.2 / 13.9 | `rgb(150 162 252 / 0.6)`  | `#b7baf9` / `#8e89d8` | 11.3 / 11.0 |
| gray      | `rgb(250 223 40 / 0.55)` | `#ebdc78` / `#cabb56` | 12.0 / 17.7 | `rgb(93 97 224 / 0.6)`    | `#8f91dd` / `#7173c0` | 22.3 / 12.7 |
| rose      | `rgb(200 178 30 / 0.6)`  | `#d6c465` / `#bf9842` | 12.7 / 12.2 | `rgb(93 97 224 / 0.6)`    | `#9593da` / `#7f68b6` | 23.7 / 12.1 |
| newspaper | `rgb(214 191 32 / 0.6)`  | `#e3d36c` / `#bead45` | 13.4 / 12.3 | `rgb(93 97 224 / 0.5)`    | `#aaa9e0` / `#7c7aaf` | 21.9 / 12.2 |
| wood      | `rgb(179 159 25 / 0.6)`  | `#c7ac43` / `#aa8724` | 8.3 / 9.4   | `rgb(93 97 224 / 0.5)`    | `#a190b2` / `#7d628b` | 18.3 / 13.2 |
| walnut    | `rgb(250 223 40 / 0.6)`  | `#e9c844` / `#c2a12a` | 11.1 / 30.0 | `rgb(93 97 224 / 0.5)`    | `#9783a8` / `#665386` | 15.9 / 13.2 |
| slate     | `rgb(179 159 25 / 0.5)`  | `#beb879` / `#868144` | 12.2 / 13.6 | `rgb(122 131 251 / 0.55)` | `#9ea6ec` / `#6b75bc` | 13.9 / 12.0 |
| sapphire  | `rgb(179 159 25 / 0.45)` | `#7d927a` / `#687e69` | 13.5 / 15.4 | `rgb(189 199 253 / 0.6)`  | `#92aee9` / `#829fdc` | 12.5 / 19.8 |

- Worst case: last move 8.3 (wood), selected 8.8 (blue). Last move vs selected on the same square is 15.4 or more on every theme.
- Today's single values fall to 1.6 for last move on wood's light square, 0.9 for selected on walnut's light square and 3.2 for selected on brown's dark square.
- Tint sources in OKLCH: sun `0.80 0.16 100`, `0.82 0.17 110`, `0.70 0.14 100`, `0.90 0.18 100`, `0.76 0.15 100`; accent `0.56 0.19 277`, `0.66 0.18 277`, `0.74 0.13 277`, `0.84 0.08 277`.
- Never colour alone: selection also shows the dots, check also shows "+" in the move list, and the played-move arrow ends on the last-move squares while the best-move arrow does not.

**Eval bar and charts.** White's share is `side-white` (the ivory of the text), Black's is `side-black`. Figures on the bar are 16.6:1 and 11.8:1. Pure `#fff` is gone.

## 6. Contrast matrix

Cells are WCAG ratio / APCA Lc. Hard bar: 4.5 for text, 3.0 for control edges and glyphs.

**Dark: text and edges on neutral backgrounds**

| Foreground                       | canvas n1 | surface n2 | raised n3 | control n4 | control-hover n5 |
| -------------------------------- | --------- | ---------- | --------- | ---------- | ---------------- |
| fg (n12)                         | 16.6 / 98 | 15.5 / 98  | 14.4 / 97 | 13.2 / 95  | 11.8 / 94        |
| fg-secondary (n11)               | 13.4 / 84 | 12.6 / 83  | 11.6 / 82 | 10.7 / 81  | 9.6 / 79         |
| fg-muted (n10)                   | 9.3 / 63  | 8.8 / 62   | 8.1 / 61  | 7.4 / 60   | 6.7 / 59         |
| fg-subtle (n9)                   | 6.5 / 46  | 6.1 / 46   | 5.6 / 45  | 5.2 / 43   | 4.6 / 42         |
| line-strong (n8), edge           | 3.7 / 26  | 3.5 / 25   | 3.2 / 24  | 2.9 / 23   | 2.6 / 22         |
| accent (11)                      | 9.5 / 64  | 9.0 / 64   | 8.3 / 63  | 7.6 / 61   | 6.8 / 60         |
| accent-solid (9) as ring or icon | 6.2 / 45  | 5.9 / 44   | 5.4 / 43  | 5.0 / 42   | 4.5 / 40         |
| success (11)                     | 10.8 / 71 | 10.1 / 70  | 9.4 / 69  | 8.6 / 68   | 7.7 / 67         |
| warn (11)                        | 12.9 / 81 | 12.1 / 81  | 11.2 / 80 | 10.3 / 79  | 9.2 / 77         |
| danger (11)                      | 7.2 / 51  | 6.8 / 50   | 6.3 / 49  | 5.7 / 48   | 5.2 / 47         |
| mark-poor-text                   | 8.8 / 60  | 8.2 / 59   | 7.6 / 58  | 7.0 / 57   | 6.3 / 56         |
| mark-special-text                | 11.8 / 76 | 11.1 / 75  | 10.2 / 75 | 9.4 / 73   | 8.4 / 72         |
| mark-special-2-text              | 7.2 / 51  | 6.7 / 50   | 6.2 / 49  | 5.7 / 48   | 5.1 / 46         |

**Dark: text on tinted fills**

| Family  | X (11) on X-soft (3) | X-fg (12) on soft (3) | on soft-hover (4) | on soft-active (5) |
| ------- | -------------------- | --------------------- | ----------------- | ------------------ |
| accent  | 7.4 / 61             | 11.4 / 87             | 9.9 / 84          | 8.5 / 81           |
| success | 8.1 / 67             | 11.2 / 87             | 9.6 / 85          | 8.2 / 81           |
| warn    | 10.0 / 78            | 11.3 / 87             | 9.8 / 84          | 8.5 / 81           |
| danger  | 5.6 / 48             | 11.3 / 86             | 10.0 / 84         | 8.6 / 81           |
| orange  | 6.9 / 57             | 11.4 / 86             | 9.9 / 84          | 8.5 / 81           |
| cyan    | 8.9 / 72             | 11.3 / 87             | 9.8 / 85          | 8.3 / 81           |
| magenta | 5.6 / 47             | 11.4 / 86             | 10.0 / 84         | 8.6 / 81           |

**Dark: label or glyph on solid fills** (`solid-fg` `#141210`)

| Fill                          | Hex       | On solid (9) | On hover (10) | Fill vs canvas |
| ----------------------------- | --------- | ------------ | ------------- | -------------- |
| accent-solid                  | `#808bfb` | 6.2 / 47     | 7.6 / 55      | 6.2            |
| success-solid, mark-good      | `#4ac18a` | 8.3 / 59     | 9.9 / 68      | 8.3            |
| warn-solid, mark-dubious      | `#ebb34b` | 9.9 / 67     | 11.7 / 76     | 9.9            |
| mark-poor                     | `#d57b3e` | 6.0 / 45     | 7.2 / 53      | 6.0            |
| danger-solid, mark-bad        | `#ce5954` | 4.6 / 36     | 5.6 / 43      | 4.6            |
| mark-special                  | `#3fc7e4` | 9.3 / 65     | 11.1 / 74     | 9.3            |
| mark-special-2                | `#ab64af` | 4.6 / 36     | 5.6 / 43      | 4.6            |
| mark-neutral (n7), glyph `fg` | `#4a4743` | 8.2 / 87     | –             | 2.0            |

**Light: text and edges on neutral backgrounds**

| Foreground                       | surface n1 | canvas n2 | sunken n3 | control n4 | control-hover n5 |
| -------------------------------- | ---------- | --------- | --------- | ---------- | ---------------- |
| fg (n12)                         | 17.0 / 101 | 16.1 / 98 | 15.3 / 94 | 14.2 / 90  | 12.9 / 84        |
| fg-secondary (n11)               | 12.2 / 96  | 11.6 / 92 | 11.0 / 89 | 10.2 / 84  | 9.3 / 78         |
| fg-muted (n10)                   | 8.1 / 86   | 7.7 / 83  | 7.3 / 79  | 6.8 / 75   | 6.2 / 69         |
| fg-subtle (n9)                   | 6.0 / 78   | 5.7 / 75  | 5.4 / 71  | 5.0 / 67   | 4.6 / 61         |
| line-strong (n8), edge           | 3.5 / 61   | 3.3 / 57  | 3.1 / 54  | 2.9 / 49   | 2.6 / 43         |
| accent (11)                      | 7.5 / 84   | 7.1 / 80  | 6.7 / 77  | 6.2 / 72   | 5.7 / 66         |
| accent-solid (9) as ring or icon | 5.6 / 76   | 5.3 / 72  | 5.1 / 69  | 4.7 / 64   | 4.3 / 58         |
| success (11)                     | 6.8 / 81   | 6.5 / 78  | 6.1 / 74  | 5.7 / 70   | 5.2 / 64         |
| warn (11)                        | 6.6 / 81   | 6.3 / 77  | 5.9 / 74  | 5.5 / 69   | 5.0 / 63         |
| danger (11)                      | 11.9 / 93  | 11.4 / 90 | 10.8 / 86 | 10.0 / 82  | 9.1 / 76         |
| mark-poor-text                   | 9.1 / 89   | 8.7 / 85  | 8.2 / 81  | 7.7 / 77   | 7.0 / 71         |
| mark-special-text                | 6.6 / 80   | 6.3 / 77  | 5.9 / 73  | 5.5 / 69   | 5.0 / 63         |
| mark-special-2-text              | 12.2 / 94  | 11.6 / 91 | 11.0 / 87 | 10.2 / 83  | 9.3 / 77         |

**Light: text on tinted fills**

| Family  | X (11) on X-soft (3) | X-fg (12) on soft (3) | on soft-hover (4) | on soft-active (5) |
| ------- | -------------------- | --------------------- | ----------------- | ------------------ |
| accent  | 6.5 / 75             | 12.8 / 90             | 11.6 / 84         | 10.5 / 78          |
| success | 6.0 / 73             | 12.5 / 90             | 11.5 / 85         | 10.5 / 79          |
| warn    | 5.8 / 72             | 12.7 / 90             | 11.5 / 84         | 10.5 / 78          |
| danger  | 10.3 / 84            | 12.8 / 89             | 11.6 / 84         | 10.5 / 78          |
| orange  | 8.0 / 79             | 12.8 / 90             | 11.6 / 84         | 10.5 / 78          |
| cyan    | 5.8 / 72             | 12.6 / 90             | 11.5 / 85         | 10.5 / 79          |
| magenta | 10.6 / 85            | 12.8 / 90             | 11.6 / 84         | 10.5 / 77          |

**Light: label or glyph on solid fills** (`solid-fg` `#fbfaf6`)

| Fill                          | Hex       | On solid (9) | On hover (10) | Fill vs canvas |
| ----------------------------- | --------- | ------------ | ------------- | -------------- |
| accent-solid                  | `#5354d3` | 5.6 / 81     | 6.8 / 86      | 5.3            |
| success-solid, mark-good      | `#107c52` | 5.0 / 77     | 6.1 / 83      | 4.7            |
| warn-solid, mark-dubious      | `#8d650e` | 5.0 / 78     | 6.1 / 83      | 4.8            |
| mark-poor                     | `#8a4309` | 7.0 / 86     | 8.4 / 91      | 6.6            |
| danger-solid, mark-bad        | `#861118` | 9.5 / 92     | 11.4 / 96     | 9.1            |
| mark-special                  | `#117a8e` | 4.8 / 76     | 5.8 / 82      | 4.6            |
| mark-special-2                | `#6d2073` | 9.6 / 93     | 11.5 / 97     | 9.1            |
| mark-neutral (n7), glyph `fg` | `#c7c4bc` | 10.2 / 71    | –             | 1.6            |

**Fixed chess pairs:** `side-white-fg` on `side-white` 16.6 / 97; `side-black-fg` on `side-black` 11.8 / 94.

Results against the bar:

- Every text pair passes 4.5:1, in both modes. Lowest: `fg-subtle` on `control-hover` at 4.6.
- `line-strong` passes 3:1 on n1–n3 only. Control edges sit on those; do not rely on it over `control` fills.
- Decorative borders (`line`, `line-subtle`, `X-line`) are 1.5–2.2:1 by design and are not control edges.
- APCA, advisory: `fg-subtle` is Lc 42–46 in dark mode, so captions only, not body copy. Labels on `danger-solid` and `mark-special-2` are Lc 36: keep them semibold.
- `mark-neutral` is a quiet chip (2.0:1 against the canvas); its glyph, not its edge, carries it.

## 7. Colour-blind notes

Dark solids as simulated:

| Token          | Normal    | Protanopia | Deuteranopia |
| -------------- | --------- | ---------- | ------------ |
| accent-solid   | `#808bfb` | `#5c9aff`  | `#5190f9`    |
| mark-good      | `#4ac18a` | `#bfb387`  | `#afa88d`    |
| mark-dubious   | `#ebb34b` | `#c9b43f`  | `#d7c24f`    |
| mark-poor      | `#d57b3e` | `#958637`  | `#aa9a3d`    |
| mark-bad       | `#ce5954` | `#766f53`  | `#938851`    |
| mark-special   | `#3fc7e4` | `#b3c1e6`  | `#9cb0e4`    |
| mark-special-2 | `#ab64af` | `#5d78b2`  | `#7081ad`    |
| mark-neutral   | `#4a4743` | `#484743`  | `#494843`    |

| Pair (dark solids)  | ΔE normal | Protanopia | Deuteranopia |
| ------------------- | --------- | ---------- | ------------ |
| good – bad          | 28.8      | 22.7       | 11.3         |
| good – dubious      | 18.7      | 7.5        | 12.7         |
| good – poor         | 22.5      | 15.5       | 9.0          |
| dubious – poor      | 14.4      | 15.5       | 13.0         |
| poor – bad          | 9.1       | 9.6        | 7.1          |
| accent – good       | 25.9      | 23.4       | 21.6         |
| accent – bad        | 26.3      | 25.4       | 24.4         |
| accent – special    | 17.5      | 16.2       | 13.5         |
| accent – special-2  | 14.3      | 13.3       | 11.5         |
| special – special-2 | 26.3      | 23.8       | 15.4         |
| good – special      | 12.5      | 12.4       | 12.0         |
| bad – neutral       | 25.7      | 14.6       | 23.2         |

- Dichromats see two hue families: yellow-side (green, amber, orange, red) and blue-side (indigo, cyan, magenta). The accent is on the blue side and every quality mark on the yellow side, so "selected" never looks like "good" or "bad": 21.6 or more in all three views.
- Inside the yellow side, lightness is the only second channel, which is why it is staggered. Two dark pairs sit just under the bar of 8: good vs dubious under protanopia (7.5) and poor vs bad under deuteranopia (7.1). The glyphs carry those.
- Status text (step 11), dark: success vs danger 21.4 / 16.7 / 8.5; success vs warn 15.2 / 5.7 / 11.0; warn vs danger 18.6 / 19.6 / 16.9. Status text always comes with an icon or a word.
- For comparison, today: great vs blunder 2.0 under deuteranopia; accent vs mark-good 6.9 under protanopia; warn vs mark-mistake 4.9 with normal vision.
- Cyan and magenta at equal lightness collapse to 0.6 under deuteranopia. That is why special B is 0.16 darker than special A.
- Light mode has less lightness room (labels need L ≤ 0.535). Four ordinal pairs sit at 6.7–7.9 and success vs warn text at 5.6. Revisit before light ships.
- Rule: every mark has a glyph and a label, every status an icon or word, every selected state a shape change.

## 8. Rename and delete map

Values change for every token; this table lists name changes. "(triage)" means the old utility covered two jobs and each use must be checked.

| Old                                                                                                                                 | New                                                                                                                                                                                                                                                                                            | Notes                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chrome`, `canvas`, `surface*`, `control*`, `line*`, `fg*`                                                                          | same names                                                                                                                                                                                                                                                                                     | New warm values. `line-strong` now also means "3:1 control edge": inputs, checkboxes and switch tracks move from `border-line` to `border-line-strong`                                                                                                                                                                                                                                      |
| `chrome-glass`, `control-glass`, `control-hover-glass`, `line-subtle-glass`, `line-glass`, `line-strong-glass`, `danger-soft-glass` | generated glass override block                                                                                                                                                                                                                                                                 | Not contract tokens. Marketing `.glass` and `.btn-outline` use `line` inside a glass scope                                                                                                                                                                                                                                                                                                  |
| `fg-muted-glass`, `fg-subtle-glass`                                                                                                 | delete, use `fg-muted`, `fg-subtle`                                                                                                                                                                                                                                                            | Base steps now pass on every surface                                                                                                                                                                                                                                                                                                                                                        |
| `accent` as text, border, ring                                                                                                      | `accent`                                                                                                                                                                                                                                                                                       | `ring-accent/70` becomes `ring-accent`                                                                                                                                                                                                                                                                                                                                                      |
| `bg-accent` (58 uses)                                                                                                               | `bg-accent-solid`                                                                                                                                                                                                                                                                              | (triage) dots, bars, switch on                                                                                                                                                                                                                                                                                                                                                              |
| `bg-accent/NN`                                                                                                                      | `bg-accent-soft` or `bg-accent-soft-hover`                                                                                                                                                                                                                                                     | Also the `color-mix` hover in `button.tsx`                                                                                                                                                                                                                                                                                                                                                  |
| `border-accent/NN`                                                                                                                  | `border-accent-line`                                                                                                                                                                                                                                                                           |                                                                                                                                                                                                                                                                                                                                                                                             |
| `accent-strong`                                                                                                                     | `accent-solid`                                                                                                                                                                                                                                                                                 | Label becomes `text-solid-fg`                                                                                                                                                                                                                                                                                                                                                               |
| `accent-soft`, `accent-fg`                                                                                                          | same                                                                                                                                                                                                                                                                                           |                                                                                                                                                                                                                                                                                                                                                                                             |
| accent meaning "success"                                                                                                            | `success*`                                                                                                                                                                                                                                                                                     | `notice.tsx` success, `PuzzleFeedbackCard` correct, `SettingsPage` and `OpenRouterSettingsCard` saved, `ManagedEngineRow` installed, `UpdatesSection` and `UpdateButton` checks, `DoneStep` done, `EnginesStep` check, `Stepper` done, `step-parts` success, `ScoreBar` wins, `InsightsGames` won, `InsightsReport` stayed in book, `EngineCompare` agree, `ReviewOpeningPanel` accent tone |
| `info`, `info-soft`                                                                                                                 | same names, alias of accent                                                                                                                                                                                                                                                                    | `bg-info` solid (`StudyExplorer` bar, `BoardCards` dot) becomes `bg-accent-solid`                                                                                                                                                                                                                                                                                                           |
| `warn`, `warn-soft`                                                                                                                 | same                                                                                                                                                                                                                                                                                           | `bg-warn` becomes `bg-warn-solid`; `bg-warn/15` becomes `bg-warn-soft`; `border-warn/25` becomes `border-warn-line`                                                                                                                                                                                                                                                                         |
| `warn` on stars, titles, trophy                                                                                                     | not warn                                                                                                                                                                                                                                                                                       | Followed star (`FollowedGames`, `TournamentPage`) becomes `text-accent`; player titles (`broadcast-parts`, `Crosstable`, `TournamentPage`) and the trophy become `text-fg-muted`                                                                                                                                                                                                            |
| `caution`                                                                                                                           | delete                                                                                                                                                                                                                                                                                         | Confetti uses `mark-poor`; site `.q-mistake` uses `mark-poor-text`, `.q-inacc` uses `mark-dubious-text`                                                                                                                                                                                                                                                                                     |
| `danger`, `danger-soft`                                                                                                             | same                                                                                                                                                                                                                                                                                           | Solid `bg-danger` becomes `bg-danger-solid`; `/15` tints become `bg-danger-soft`; `border-danger/NN` becomes `border-danger-line`; `text-danger/80` becomes `text-danger`                                                                                                                                                                                                                   |
| `mark-book`, `mark-book-text`                                                                                                       | `mark-neutral`, `mark-neutral-text`                                                                                                                                                                                                                                                            | Glyph uses `fg`                                                                                                                                                                                                                                                                                                                                                                             |
| `mark-brilliant`, `mark-great`                                                                                                      | `mark-special`                                                                                                                                                                                                                                                                                 |                                                                                                                                                                                                                                                                                                                                                                                             |
| `mark-excellent`, `mark-good`                                                                                                       | `mark-good`                                                                                                                                                                                                                                                                                    |                                                                                                                                                                                                                                                                                                                                                                                             |
| `mark-inaccuracy`                                                                                                                   | `mark-dubious`                                                                                                                                                                                                                                                                                 |                                                                                                                                                                                                                                                                                                                                                                                             |
| `mark-mistake`                                                                                                                      | `mark-poor`                                                                                                                                                                                                                                                                                    |                                                                                                                                                                                                                                                                                                                                                                                             |
| `mark-blunder`, `mark-miss`                                                                                                         | `mark-bad`                                                                                                                                                                                                                                                                                     | Miss by severity when available                                                                                                                                                                                                                                                                                                                                                             |
| `text-mark-*`                                                                                                                       | `text-mark-*-text`                                                                                                                                                                                                                                                                             | In `annotationTone` (`lib/ui.ts`)                                                                                                                                                                                                                                                                                                                                                           |
| `mark-fg`                                                                                                                           | `solid-fg`                                                                                                                                                                                                                                                                                     |                                                                                                                                                                                                                                                                                                                                                                                             |
| `mark-blunder` on clocks (`PlayerIdentity`, `broadcast-parts`)                                                                      | `bg-danger-solid text-solid-fg` box                                                                                                                                                                                                                                                            | 4.6:1; red text on the ivory box cannot pass                                                                                                                                                                                                                                                                                                                                                |
| `bg-mark-blunder/15 text-mark-blunder` (`PlayerIdentity`)                                                                           | `bg-danger-soft text-danger`                                                                                                                                                                                                                                                                   |                                                                                                                                                                                                                                                                                                                                                                                             |
| `square-ref`                                                                                                                        | `accent` for the prose, board ring per section 5                                                                                                                                                                                                                                               | Add a dotted underline so it is not colour alone                                                                                                                                                                                                                                                                                                                                            |
| `piece-white`, `eval-white`                                                                                                         | `side-white`                                                                                                                                                                                                                                                                                   |                                                                                                                                                                                                                                                                                                                                                                                             |
| `piece-black`, `eval-black`                                                                                                         | `side-black`                                                                                                                                                                                                                                                                                   |                                                                                                                                                                                                                                                                                                                                                                                             |
| `side-white`, `side-white-fg`, `side-black`                                                                                         | same names                                                                                                                                                                                                                                                                                     | New values; add `side-black-fg`                                                                                                                                                                                                                                                                                                                                                             |
| new                                                                                                                                 | `solid-fg`, `accent-solid`, `accent-solid-hover`, `accent-soft-hover`, `accent-line`, `info-line`, `success*`, `warn-line`, `warn-solid`, `danger-line`, `danger-solid`, `mark-poor*`, `mark-special*`, `mark-special-2*`, `mark-dubious*`, `mark-bad*`, `mark-neutral*`, `board-*`, `arrow-*` |                                                                                                                                                                                                                                                                                                                                                                                             |

Literals to replace with tokens:

- `rgb(143 182 111 / …)` everywhere (app.css `::selection` and `.onb-glow`, play.css, `broadcast-parts`, `BoardCards`, `play-card-parts`, `DoneStep`, `step-parts`, marketing styles): accent tokens. `::selection` becomes `accent-solid` at 35% (fg on it 9.3:1).
- `rgb(96 165 250 / …)` and `rgb(255 154 141 / …)`: accent and danger tokens.
- `#557a45`, `#1b241b` (`step-parts` `tileSelected`): `accent-line`, `accent-soft`.
- `#1b1d20` (`ReviewSummary` miss icon), `#1b1d21` (play.css): `solid-fg`, `surface`.
- board.css: every `rgb(...)` highlight becomes a `--cg-*` variable set per theme; `rgb(155 199 0 / 0.38)` and `rgb(240 96 77 / …)` in the onboarding board likewise.
- marketing: `rgb(30 33 37 / 0.72)`, `rgb(17 19 21 / 0.6)`, `rgb(38 53 39 / 0.8)`, `--sq-last`, and the hex fallbacks in `useBoardConfetti.ts`.

Build notes:

- `tokens.json` gains three parts: ramps (authored OKLCH per mode), semantic (name to ramp step per mode), fixed (side, board, arrow). The generator emits `oklch()`.
- The highlight rule lives in one shared function next to `boardThemeSquareColors`, used for the 11 presets and for custom square colours. `useCgBoardBackground` already sets per-board variables and can set these too.
- Add a generator test that fails when a text pair drops under 4.5 or a solid label under 4.5, so user themes are validated by the same check.

## 9. Brand directions, the website, open questions

|                                                          | A. Indigo (recommended)                                                             | B. Saffron                                        | C. Sage, kept                                    |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------ |
| Hue                                                      | 277                                                                                 | 65                                                | 132 (today)                                      |
| Solid / text / soft (dark)                               | `#808bfb` / `#aab5fc` / `#242743`                                                   | `#ea942f` / `#e9ac70` / `#3b240c`                 | `#84b658` / `#a2c982` / `#212f14`                |
| Nearest status hue                                       | danger, 108°                                                                        | warn, 15°                                         | success, 28°                                     |
| ΔE to nearest status solid (normal / worst colour-blind) | 26 / 22                                                                             | 7 / 6 (warn)                                      | 7 / 6 (success); 5 vs mistake under deuteranopia |
| Board themes within 30°                                  | blue, purple, sapphire                                                              | brown (default), wood, walnut                     | green                                            |
| Chroma kept under protanopia / deuteranopia              | 99% / 104%                                                                          | 90% / 94%                                         | 84% / 70%                                        |
| Distance from ivory's complement                         | 10°                                                                                 | 158°                                              | 135°                                             |
| Meaning conflicts                                        | none; info folds in                                                                 | warn must go or merge; clashes with book and wood | "selected" still equals "good move"              |
| Migration                                                | accent values change; success split out                                             | same, plus a new warn                             | none                                             |
| In the app                                               | focus, selection, primary button, links, selected move, selection tint on the board | same places, warm on warm                         | as today                                         |
| On the site                                              | CTA, active clock, glow behind the board                                            | CTA, glow; blends into the board                  | as today                                         |

- **Recommendation: A.** It is the only direction with no collision in the budget, and the only one a colour-blind player sees at full strength. It also has a story: indigo is the dye named after India, beside ivory pieces.
- Its cost: three non-default boards share its hue, which is why board tints are derived per theme and lighten on those boards.
- Also checked: peacock teal (195) keeps only 12% / 33% of its chroma under protanopia / deuteranopia, so it reads grey. Violet (300) is a workable runner-up: 85° from danger, but 33° off the complement and on top of the purple board.

**Where colour enters the website** (dark values; about one coloured element per job, the rest stays ivory on warm grey)

1. **Board squares get a warm tone** instead of white at 4.5%: light `#433528` (oklch 0.34 0.03 65), dark `#2c2219` (oklch 0.26 0.022 60). Still a ghost board, 1.3:1 between squares, and the fade to the left stays.
2. **The last move is lit** with the board's own rule: `rgb(179 159 25 / 0.45)`, giving `#756521` / `#695a19` (ΔE 17.8 / 21.7). It is the brightest colour on the board and moves as the position plays.
3. **The CTA is `accent-solid`** with an ink label (6.2:1); the secondary button is an ivory outline. One solid accent per viewport.
4. **Clocks**: the side to move gets an accent underline or running dot; the boxes stay `side-white` and `side-black`.
5. **Eval bar**: `side-white` and `side-black`, with an accent tick at the current evaluation.
6. **One move mark** on the hero board (a cyan "!!" badge) shows the product and adds a second colour point.
7. **A soft accent glow** (10–14% alpha) behind the far corner of the board, as the app's onboarding already does.
8. **Links and focus** use `accent`. Status colours appear only inside product screenshots.

**Open questions**

1. Is indigo approved as the brand? Everything else works with violet (300) by swapping one ramp.
2. Staggered status lightness (section 0, point 1): accept, or hold equal lightness and rely on glyphs alone?
3. Lavender selection on the brown board: accept after seeing it? The fallback is the sun family for both tints plus the two-tone ring for selection.
4. Legal-move dots get heavier (ink at 0.66 with an ivory rim) to reach 3:1. Accept, or treat dots as advisory and keep them subtle?
5. Miss: is its severity available where marks are drawn? If not it stays at `mark-bad`.
6. Player titles and the trophy go neutral. If gold is wanted for honours, amber gains a second meaning.
7. `BoardCards` shows an info dot and an accent dot as two states. With info merged, one needs another signal; I did not trace what each means.
8. Light mode values are computed and pass contrast, but four ordinal pairs are weak for colour-blind users and nobody has looked at them.
9. Does the app icon stay an ivory knight on ink, or take an indigo ground?

**Not verified:** nothing was rendered. Whether the periwinkle solid, the warm greys and the lavender selection look right is for the showcase page to settle.

---

# Delta to design/colour-system.md: cool neutral family ("Slate")

Read-only again; nothing in the repo changed. All numbers are computed, nothing was rendered. Indigo (h 277), every hue ramp, the mark rule, the board tint table and the text-on-tinted-fill tables are unchanged. This replaces the warm neutral ramp and everything derived from it, which reverses the old fixed decision "neutrals are warm, matching the ivory text".

## 1. New neutral ramp

**Choice: a near-neutral grey tinted with the accent's own hue (277), chroma 0.002–0.012.** A grey that shares the accent hue reads as neutral next to indigo, whereas a pure grey looks faintly yellow beside it. The canvas also drops from L 0.185 to 0.17 so text and edges read crisper, without going to the near-black of Linear or Vercel.

**Runner-up: pure grey (chroma 0), same lightness steps.** It is the Vercel look and is one line to switch in the lab; contrast numbers differ by under 0.1.

Step jobs are unchanged: 1–3 backgrounds, 4–5 fills, 6–8 borders, 9–12 text.

**neutral** (h 277)

| Step | Dark OKLCH      | Dark hex  | Light OKLCH     | Light hex |
| ---- | --------------- | --------- | --------------- | --------- |
| 1    | 0.17 0.005 277  | `#0f0f12` | 0.99 0.002 277  | `#fbfcfd` |
| 2    | 0.20 0.006 277  | `#151619` | 0.975 0.003 277 | `#f6f7f9` |
| 3    | 0.235 0.007 277 | `#1d1e21` | 0.955 0.004 277 | `#eff0f3` |
| 4    | 0.27 0.008 277  | `#25262a` | 0.93 0.005 277  | `#e7e8eb` |
| 5    | 0.30 0.008 277  | `#2d2d32` | 0.90 0.006 277  | `#dddee2` |
| 6    | 0.335 0.009 277 | `#35363b` | 0.88 0.006 277  | `#d6d7db` |
| 7    | 0.395 0.010 277 | `#45464c` | 0.825 0.008 277 | `#c4c5cb` |
| 8    | 0.54 0.011 277  | `#6d6e75` | 0.62 0.011 277  | `#84868d` |
| 9    | 0.68 0.011 277  | `#96989f` | 0.49 0.012 277  | `#5e6067` |
| 10   | 0.78 0.009 277  | `#b6b7bd` | 0.42 0.012 277  | `#4b4d54` |
| 11   | 0.89 0.006 277  | `#d9dadf` | 0.32 0.010 277  | `#313238` |
| 12   | 0.965 0.004 277 | `#f3f3f6` | 0.20 0.008 277  | `#15161a` |

Semantic mapping is unchanged (same steps per token in section 3).

## 2. What moves with the neutrals

**`fg` leaves ivory and becomes n12 (`#f3f3f6`).** Ivory on cool grey is the two-temperature problem the audit started from. The board and the pieces stay as the only warm objects on screen.

| Token                    | Old value                                                   | New value                                                                                               | Note                                                    |
| ------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `fg`                     | `#f4f1ea`                                                   | n12 `#f3f3f6` (dark), `#15161a` (light)                                                                 |                                                         |
| `solid-fg`               | `#141210` / `#fbfaf6`                                       | n1 dark `#0f0f12` / n1 light `#fbfcfd`                                                                  |                                                         |
| `side-white`             | `#f4f1ea`                                                   | `#f3f3f6`                                                                                               | fixed in both modes                                     |
| `side-white-fg`          | `#141210`                                                   | `#0f0f12`                                                                                               |                                                         |
| `side-black`             | `#312f2b`                                                   | `#2d2d32` (n5 dark)                                                                                     |                                                         |
| `side-black-fg`          | `#f4f1ea`                                                   | `#f3f3f6`                                                                                               |                                                         |
| `board-ink`              | `#141210`                                                   | `#0f0f12`                                                                                               |                                                         |
| `board-ivory`            | `#f4f1ea`                                                   | `#f3f3f6`                                                                                               | rename to `board-white`; "ivory" no longer describes it |
| `mark-neutral` / `-text` | `#4a4743` / `#bab7b0`                                       | n7 `#45464c` / n10 `#b6b7bd`                                                                            | glyph still `fg`                                        |
| Glass block              | ivory `rgb(244 241 234 / α)`, chrome `rgb(27 25 22 / 0.94)` | `rgb(243 243 246 / α)` at the same alphas (0.09, 0.13, 0.07, 0.10, 0.16), chrome `rgb(21 22 25 / 0.94)` |                                                         |
| `::selection`            | accent-solid at 35%                                         | same rule; result `#373a64`, `fg` on it 9.7:1                                                           |                                                         |
| Arrow casing             | ivory                                                       | `board-white`                                                                                           | arrow fills unchanged                                   |
| Website board squares    | warm `#433528` / `#2c2219`                                  | neutral n4 `#25262a` / n2 `#151619`                                                                     | see below                                               |

**Website board.** The warm squares go; at ghost lightness a brown tint reads as mud against cool grey. Squares become n4 and n2 (1.2:1 between them, close to today's ghost board). The lit last move stays the brightest thing on it: the board rule gives `rgb(179 159 25 / 0.45)`, landing on `#655c22` / `#5c5419`, ΔE 21.4 / 24.8.

Text edits to the spec:

- Section 0, bullet 2: "Neutrals go warm (hue 80–87)" becomes "Neutrals are near-neutral, tinted with the accent hue (277)".
- Section 0, bullet 1 and section 9: drop "the complement of the ivory text" and "10° from ivory's complement". The reason for indigo is now its distance from every status hue (108° or more) and that it survives colour blindness; the neutrals are built from it.
- Section 5: "ink plus ivory" becomes "ink plus white". The guarantee is unchanged.
- Section 5, eval bar: "the ivory of the text" becomes "the white of the text".
- Section 9, website items 1 and 2: replace with the paragraph above.

## 3. Re-checked contrast (rows that change)

Cells are WCAG ratio / APCA Lc. Text-on-tinted-fill tables and the colour-blind tables do not change, apart from the `mark-neutral` row.

**Dark: text and edges on neutral backgrounds**

| Foreground                       | canvas n1  | surface n2 | raised n3 | control n4 | control-hover n5 |
| -------------------------------- | ---------- | ---------- | --------- | ---------- | ---------------- |
| fg (n12)                         | 17.3 / 100 | 16.3 / 99  | 15.1 / 98 | 13.6 / 97  | 12.4 / 96        |
| fg-secondary (n11)               | 13.7 / 84  | 13.0 / 83  | 11.9 / 82 | 10.8 / 81  | 9.8 / 80         |
| fg-muted (n10)                   | 9.6 / 63   | 9.0 / 63   | 8.3 / 62  | 7.6 / 60   | 6.8 / 59         |
| fg-subtle (n9)                   | 6.6 / 46   | 6.3 / 46   | 5.8 / 45  | 5.2 / 44   | 4.8 / 42         |
| line-strong (n8), edge           | 3.8 / 26   | 3.6 / 26   | 3.3 / 25  | 3.0 / 24   | 2.7 / 22         |
| accent (11)                      | 9.8 / 64   | 9.2 / 64   | 8.5 / 63  | 7.7 / 62   | 7.0 / 60         |
| accent-solid (9) as ring or icon | 6.4 / 45   | 6.0 / 44   | 5.6 / 43  | 5.0 / 42   | 4.6 / 41         |
| success (11)                     | 11.1 / 71  | 10.5 / 71  | 9.6 / 70  | 8.7 / 68   | 7.9 / 67         |
| warn (11)                        | 13.2 / 82  | 12.5 / 81  | 11.5 / 80 | 10.4 / 79  | 9.5 / 78         |
| danger (11)                      | 7.4 / 51   | 7.0 / 51   | 6.4 / 50  | 5.8 / 48   | 5.3 / 47         |
| mark-poor-text                   | 9.0 / 60   | 8.5 / 60   | 7.8 / 59  | 7.1 / 57   | 6.4 / 56         |
| mark-special-text                | 12.1 / 76  | 11.4 / 76  | 10.5 / 75 | 9.5 / 74   | 8.6 / 72         |
| mark-special-2-text              | 7.3 / 51   | 6.9 / 50   | 6.4 / 49  | 5.8 / 48   | 5.3 / 47         |

**Dark: label or glyph on solid fills** (`solid-fg` `#0f0f12`)

| Fill                          | Hex       | On solid (9) | On hover (10) | Fill vs canvas |
| ----------------------------- | --------- | ------------ | ------------- | -------------- |
| accent-solid                  | `#808bfb` | 6.4 / 47     | 7.8 / 55      | 6.4            |
| success-solid, mark-good      | `#4ac18a` | 8.5 / 59     | 10.1 / 68     | 8.5            |
| warn-solid, mark-dubious      | `#ebb34b` | 10.1 / 67    | 11.9 / 76     | 10.1           |
| mark-poor                     | `#d57b3e` | 6.1 / 46     | 7.4 / 53      | 6.1            |
| danger-solid, mark-bad        | `#ce5954` | 4.7 / 36     | 5.7 / 43      | 4.7            |
| mark-special                  | `#3fc7e4` | 9.6 / 65     | 11.4 / 74     | 9.6            |
| mark-special-2                | `#ab64af` | 4.7 / 36     | 5.8 / 43      | 4.7            |
| mark-neutral (n7), glyph `fg` | `#45464c` | 8.5 / 88     | –             | 2.0            |

**Light: text and edges on neutral backgrounds**

| Foreground                       | surface n1 | canvas n2  | sunken n3 | control n4 | control-hover n5 |
| -------------------------------- | ---------- | ---------- | --------- | ---------- | ---------------- |
| fg (n12)                         | 17.6 / 103 | 16.9 / 100 | 15.9 / 96 | 14.8 / 91  | 13.4 / 85        |
| fg-secondary (n11)               | 12.4 / 97  | 11.9 / 94  | 11.2 / 90 | 10.4 / 85  | 9.5 / 80         |
| fg-muted (n10)                   | 8.2 / 87   | 7.9 / 84   | 7.4 / 80  | 6.9 / 76   | 6.3 / 70         |
| fg-subtle (n9)                   | 6.1 / 79   | 5.9 / 76   | 5.5 / 72  | 5.1 / 68   | 4.7 / 62         |
| line-strong (n8), edge           | 3.5 / 62   | 3.4 / 59   | 3.2 / 55  | 3.0 / 50   | 2.7 / 45         |
| accent (11)                      | 7.6 / 85   | 7.3 / 82   | 6.8 / 78  | 6.4 / 73   | 5.8 / 67         |
| accent-solid (9) as ring or icon | 5.7 / 77   | 5.5 / 74   | 5.2 / 70  | 4.8 / 65   | 4.4 / 60         |
| success (11)                     | 6.9 / 82   | 6.6 / 79   | 6.2 / 75  | 5.8 / 71   | 5.3 / 65         |
| warn (11)                        | 6.7 / 82   | 6.4 / 79   | 6.1 / 75  | 5.6 / 70   | 5.1 / 64         |
| danger (11)                      | 12.1 / 95  | 11.6 / 92  | 10.9 / 88 | 10.2 / 83  | 9.3 / 77         |
| mark-poor-text                   | 9.3 / 90   | 8.9 / 87   | 8.4 / 83  | 7.8 / 78   | 7.1 / 72         |
| mark-special-text                | 6.7 / 82   | 6.4 / 79   | 6.0 / 74  | 5.6 / 70   | 5.1 / 64         |
| mark-special-2-text              | 12.4 / 95  | 11.9 / 92  | 11.2 / 88 | 10.4 / 84  | 9.5 / 78         |

**Light: label or glyph on solid fills** (`solid-fg` `#fbfcfd`)

| Fill                          | Hex       | On solid (9) | On hover (10) | Fill vs canvas |
| ----------------------------- | --------- | ------------ | ------------- | -------------- |
| accent-solid                  | `#5354d3` | 5.7 / 82     | 7.0 / 87      | 5.5            |
| success-solid, mark-good      | `#107c52` | 5.1 / 79     | 6.2 / 84      | 4.9            |
| warn-solid, mark-dubious      | `#8d650e` | 5.1 / 79     | 6.2 / 84      | 4.9            |
| mark-poor                     | `#8a4309` | 7.1 / 88     | 8.6 / 92      | 6.8            |
| danger-solid, mark-bad        | `#861118` | 9.7 / 94     | 11.6 / 97     | 9.3            |
| mark-special                  | `#117a8e` | 4.9 / 77     | 5.9 / 83      | 4.7            |
| mark-special-2                | `#6d2073` | 9.7 / 94     | 11.7 / 98     | 9.3            |
| mark-neutral (n7), glyph `fg` | `#c4c5cb` | 10.5 / 72    | –             | 1.6            |

**Fixed chess pairs**

| Pair                                                | WCAG / Lc                             |
| --------------------------------------------------- | ------------------------------------- |
| `side-white-fg` `#0f0f12` on `side-white` `#f3f3f6` | 17.3 / 98                             |
| `side-black-fg` `#f3f3f6` on `side-black` `#2d2d32` | 12.4 / 96                             |
| `side-black` vs dark canvas (edge)                  | 1.40, still needs the 1px `line` ring |
| `side-white` vs light canvas (edge)                 | 1.03, still needs the ring            |

**Two-tone board marks** (ink `#0f0f12`, white `#f3f3f6`)

| Theme     | Best of ink, white vs light / dark square | Dot, best of core and rim |
| --------- | ----------------------------------------- | ------------------------- |
| brown     | 13.9 / 6.1                                | 5.5 / 3.5                 |
| green     | 16.2 / 5.7                                | 5.8 / 3.4                 |
| blue      | 15.3 / 5.6                                | 5.7 / 3.4                 |
| purple    | 14.7 / 4.4                                | 5.6 / 3.2                 |
| gray      | 13.6 / 5.9                                | 5.4 / 3.5                 |
| rose      | 14.5 / 5.1                                | 5.5 / 3.2                 |
| newspaper | 16.8 / 6.2                                | 5.9 / 3.6                 |
| wood      | 11.0 / 4.5                                | 4.9 / 3.3                 |
| walnut    | 8.5 / 7.4                                 | 4.3 / 5.0                 |
| slate     | 12.4 / 5.5                                | 5.2 / 3.9                 |
| sapphire  | 5.2 / 5.5                                 | 3.2 / 3.8                 |

Results:

- Every text pair still passes 4.5:1 in both modes. Lowest: `fg-subtle` on `control-hover`, 4.8 dark and 4.7 light (was 4.6).
- `line-strong` now reaches 3.0:1 on `control` (n4) as well as n1–n3, in both modes.
- Board marks: worst square 4.4:1 for solid ink or white (was 4.3), 3.2:1 for the dot (was 3.1). Arrows with the white casing: 3.07–3.08:1 on their worst square, as before.
- `mark-neutral` stays clear of every other mark under colour-blind simulation: its closest is `mark-bad` at ΔE 15.2.
- APCA notes are unchanged: `fg-subtle` is captions only (Lc 42–46 dark), and labels on `danger-solid` and `mark-special-2` stay semibold (Lc 36).

## 4. Other changes for a modern feel

- **Keep the accent's chroma and solid as they are.** A deeper indigo (`#5c5fe6`, the Linear look) only reaches 4.5:1 with a white label and 3.9:1 with ink, so it would break the single `solid-fg` rule that keeps user themes safe.
- **Use the accent less often.** Reserve it for the focus ring, the one primary button per region, the selected move, links, switch-on and the board's selection tint. Selected rows, tabs, tiles and filter chips move to `control-hover` fill with `fg` text. This is a usage rule, not a token change, and it is where most of the "small doses" effect comes from.
- **Prefer hairlines to fills for structure.** Separate cards and sections with `line-subtle` rather than stepping the background; the darker canvas makes those lines read crisply (1.5:1 on surface).
- **Quiet the notices.** Status notices use `surface` with a coloured icon and an `X-line` border; keep `X-soft` fills for badges only.
- **Not colour, but part of the same impression:** the serif headline in the commentary and the default brown board both read as classic. The board is fine as the one warm object; the serif is worth a separate look.

## For the theme lab

Add this as a second neutral family ("Slate") beside the warm one ("Sand"), with `fg`, `solid-fg`, `side-*`, `board-ink`/`board-white`, `mark-neutral`, the glass block and the site squares switching together. A third toggle for the pure-grey runner-up needs only chroma set to 0 on the same lightness steps.
