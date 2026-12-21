# Lichess mobile: system colours

## How Lichess mobile ties the board to the phone's colours

Source: lichess-org/mobile at commit `515063ede257e54986de5c98a174d96d24bfb41a` (17 Dec 2026). The clone is in /private/tmp/claude-501/s/470055005780/scratchpad/lichess-mobile. Nothing in the project was changed.
Permalink base: `https://github.com/lichess-org/mobile/blob/515063ede257e54986de5c98a174d96d24bfb41a/`

**What the user saw.** Three separate mechanisms can make the board look like it follows the phone:

- **"System" board theme (Android 12+ only).** The two square colours come from the wallpaper palette.
- **Board dimming in dark mode.** This is on by default: in dark mode the board gets a brightness filter of 0.85 (`kBoardDimmedBrightnessFilter`, `dimInDarkMode: true`, `lib/src/model/settings/board_preferences.dart` L18, L229, L242–246).
- **The reverse direction.** When system colours are off, and always on iOS, the app's UI colours are seeded from the board's dark square. The board drives the app, not the other way round.

### 1. Platforms

Android 12+ only.

- The palette comes from the `dynamic_system_colors` package (pubspec L30), read through its platform channel. They don't use `DynamicColorBuilder`.
- Every getter returns null unless the platform is Android (`lib/src/utils/color_palette.dart` L78–91):

```dart
CorePalettes? getSystemCorePalettes() {
  return defaultTargetPlatform == .android ? _corePalettes : null;
}
```

- The palette is loaded once at startup in `androidDisplayInitialization` (`lib/src/init.dart` L148–154). It is not re-read live. Android 14+ also supplies fully resolved light and dark schemes, which are preferred; on 12–13 the schemes are rebuilt from the core palette (`color_palette.dart` L42–72).
- iOS and desktop get nothing. There, the "System" theme is hidden from the board picker (`lib/src/view/settings/board_choice_screen.dart` L29–33). If the palette is missing, it falls back to the brown board (`board_preferences.dart` L327–328).

### 2. What comes from the system palette

When the "System colours" switch is on:

- **The whole app colour scheme.** All Material roles (surfaces, primary, secondary, error and so on) are the system scheme (`lib/src/theme.dart` L158–163, L194).
- **Fixed brand colours.** Lichess's own colours (cyan, green, red, brag and so on) are kept but `harmonizeWith(colorScheme.primary)`, meaning their hue is nudged slightly toward the system accent (`lib/src/styles/styles.dart` L146–156).
- **Squares and board highlights.** Last move, selected square, legal-move dots and premove dots, under the System board theme.
- **Pieces: no.** Piece sets are never tinted.
- **Error.** Android does not supply an error palette, so the fixed Material error palette is used (hue 25, chroma 84; `color_palette.dart` L20–25).
- **Next to the board.** Elements such as the eval gauge do not follow the app scheme. They use a "fidelity" scheme seeded from the board's dark square (`theme.dart` L92–101, `BoardColorScheme` in `styles.dart`).

### 3. How the squares are derived (`color_palette.dart` L103–126)

```dart
ChessboardColorScheme _boardColorSchemeFromPalettes(CorePalettes palettes) {
  final darkSquare = Color(palettes.secondary.get(60));
  final lightSquare = Color(palettes.primary.get(95));
  ...
  lastMove: HighlightDetails(solidColor: Color(palettes.tertiary.get(80)).withValues(alpha: 0.6)),
  selected: HighlightDetails(solidColor: Color(palettes.neutral.get(40)).withValues(alpha: 0.80)),
  validMoves: Color(palettes.neutral.get(40)).withValues(alpha: 0.40),
  validPremoves: Color(materialErrorPalette.get(40)).withValues(alpha: 0.30),
```

- **Light square:** primary palette, tone 95. That is the wallpaper's main hue, nearly white.
- **Dark square:** secondary palette, tone 60. Same hue family, but Android keeps the secondary palette at low chroma (about 16), so it is a muted mid-tone.
- **Highlights:** last move is tertiary T80 at 60% opacity. Selected square and legal-move dots are neutral T40 (80% and 40%). Premoves are error T40 at 30%.
- **Contrast guard:** there is no explicit check. Contrast is guaranteed by fixing the tones, which are HCT/CIELAB lightness values, so the result is the same for any hue. Tone 95 against tone 60 gives relative luminance of about 0.88 against 0.28, a contrast ratio of about 2.8:1 between the squares. The low-chroma secondary palette keeps the dark square from turning neon. The fixed tones for highlights keep them visible for the same reason.
- The derivation is computed once at load time.

### 4. Opt-in or default

It is the default on Android 12+.

- On first launch, if a palette exists, the stored board theme is set to `BoardTheme.system` (`init.dart` L36–43).
- `systemColors` defaults to `true` (`lib/src/model/settings/general_preferences.dart` L98, L117).
- Settings > Theme has a "System colours" switch, shown only when a palette exists (`lib/src/view/settings/theme_settings_screen.dart` L120–128). Turning it on or off also switches the board theme to System, or back to the default board (`general_preferences.dart` L63–73).
- Users can also pick any other board while keeping system colours for the UI.

### 5. Related features

- **Custom background image** (`lib/src/view/settings/background_theme_choice_screen.dart` L67–125):
  - The user picks a photo.
  - It is quantised with `extractColorsFromImageProvider`, and the top colour by `Score.score` becomes the seed for a dark scheme.
  - The mean luminance is stored and used to choose a surface overlay of 0, 25, 50 or 80% opacity so text stays readable (`BackgroundImage.getFilterColor`).
  - Blur is optional (`isBlurred`, a `BackdropFilter` in `lib/src/widgets/background.dart` L155–175).
  - Surfaces become translucent: 50% over an image, 30% over a colour (`theme.dart` L282–308).
  - Choosing a background forces dark mode.
- **Solid background colours:** brown, gold, red, purple, lime and sepia, each used as a seed (`general_preferences.dart` L180–194).
- **AMOLED mode:** surfaces set to pure black (`theme.dart` L263–279).
- **Board sliders:** per-board brightness, contrast and hue filters (`board_preferences.dart` L137–151).
- **iOS:** a custom accent scheme (`makeIOSAccentColorScheme`, `theme.dart` L15–55) with tuned tones (light tone 50, dark tone 64, chroma 48), seeded from the board's dark square.

## What the equivalent would be for us

- **`systemPreferences.getAccentColor()`:** works on Windows and macOS and returns one RGBA hex. That is a single accent colour, not a five-palette wallpaper scheme like Android's. Windows fires an `accent-color-changed` event; on macOS we'd have to listen for a system notification. I did not check the exact notification name against our Electron version. Linux has nothing.
- **CSS `AccentColor` / `AccentColorText`:** CSS Color 4 system colours. Chromium support and whether Chromium hides the real value for privacy are unconfirmed for our Electron version, so test before relying on it. Passing the value from `getAccentColor()` over IPC is more reliable.
- **macOS wallpaper colours:** we can't read them. Electron has no API for wallpaper colours, and macOS exposes no wallpaper palette like Android 12's. A native addon could read the wallpaper file path and quantise the image as Lichess does for photos, but dynamic wallpapers and privacy rules make that fragile. I wouldn't do it. The realistic way to get a wallpaper-tinted look is to let the OS do the tinting: `BrowserWindow` `vibrancy` on macOS and `backgroundMaterial: 'mica' | 'acrylic'` on Windows 11. Those give a translucent, wallpaper-tinted window without us ever knowing the colours. That suits the title bar and sidebar, not the board.

### Sketch of a "System" board theme from one accent hue (OKLCH)

Copy Lichess: fix the lightness of each square so contrast doesn't depend on the hue, cap the chroma so no accent gives a garish board, and take only the hue from the accent. Fall back to a grey board when the accent is nearly grey (about C < 0.02), and to our default board when there is no accent at all.

For accent `oklch(L_a C_a h)`:

- **Light square:** `L = 0.93`, `C = min(0.035, 0.30·C_a)`, `h`
- **Dark square:** `L = 0.64`, `C = min(0.075, 0.55·C_a)`, `h`
- **Dark mode:** use `L` of 0.80 and 0.52 instead. That gives a similar ~3:1 dimmed look, like their 0.85 brightness filter.
- **Contrast check:** require `ΔL ≥ 0.27`. With these fixed values that is about 2.8–3:1 luminance contrast, the same as Lichess's T95/T60. Then gamut-map both squares to sRGB by reducing chroma, never lightness.
- **Highlights:** keep the per-board highlight values Fable worked out. If we generate them, use a hue 60–120° away at `L 0.80`, alpha 0.5–0.6, for last move, and neutral `L 0.40` at alpha 0.4–0.8 for selection and dots.
