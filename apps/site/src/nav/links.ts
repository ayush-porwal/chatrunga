const HOME_HREF = "/";

export const NAV_LINKS = [
  { id: "home", text: "Home", href: HOME_HREF },
  { id: "downloads", text: "Downloads", href: "/downloads" },
  { id: "docs", text: "Docs", href: "/docs/" }
] as const;

export type NavId = (typeof NAV_LINKS)[number]["id"];

export const BRAND_HREF = HOME_HREF;
