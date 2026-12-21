import "@chaturanga/tokens/tokens.css";
import "@fontsource-variable/geist";
import "../src/site.css";
import { Layout as OriginalLayout } from "@rspress/core/theme-original";
import { Brand } from "../src/nav/SiteNav";

export * from "@rspress/core/theme-original";

/** Rspress's layout for the docs, with our brand (the knight mark, never redrawn) as its title. */
export function Layout() {
  return <OriginalLayout navTitle={<Brand />} />;
}
