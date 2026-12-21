import { defineConfig } from "@rspress/core";
import { stauntyPieceCss } from "./piece-css";
import { NAV_LINKS } from "./src/nav/links";

/** The one Rsbuild plugin API this config uses (Rspress types its plugins' `api` loosely). */
type TransformApi = {
  transform: (descriptor: { test: RegExp }, handler: () => string) => void;
};

/** Fills src/hero/pieces.css with the Staunty pieces when it is bundled (see piece-css.ts). */
const stauntyPieces = {
  name: "staunty-pieces",
  setup(api: TransformApi) {
    api.transform({ test: /src[\\/]hero[\\/]pieces\.css$/ }, () => stauntyPieceCss());
  }
};

export default defineConfig({
  root: "pages",
  outDir: "dist",
  title: "Ashwamat",
  description: "A chess app for your computer: play, review your games and train.",
  icon: "/knight-mark.svg",
  lang: "en",
  themeConfig: {
    darkMode: "force-dark",
    nav: NAV_LINKS.map(({ text, href }) => ({ text, link: href })),
    sidebar: {
      "/docs/": [{ text: "Getting started", link: "/docs/" }]
    }
  },
  builderConfig: {
    plugins: [stauntyPieces]
  }
});
