// Black Swan design tokens. Source of truth: the brand theme (shadcn-style variables, docs/theme.css).
// One dark theme: near-black ground, zinc text, gold (#e3af35) as the single accent, system fonts.
// The semantic names below (ink, card, gold, red, …) are what the UI uses; this maps the theme onto them.
// "inv" tokens style the popup header, the settings side panel and the page bar: a raised dark card.

export type Theme = "dark";
export type ThemeSetting = "auto" | "light" | "dark";

export const THEME = `
  --bg: #09090b; --card: #101013; --ink: #fafafa; --ink-2: #e4e4e7; --muted: #a1a1aa;
  --line: rgba(255, 255, 255, 0.08); --line-soft: rgba(255, 255, 255, 0.06); --input: rgba(255, 255, 255, 0.14);
  --fill: #17171b; --fill-2: #1c1c21;
  --primary: #ffffff; --primary-ink: #09090b;
  --yellow: #e3af35; --yellow-edge: #c2820a; --yellow-ink: #09090b; --halo: #e3af35;
  --cream: rgba(227, 175, 53, 0.12); --cream-ink: #e3af35; --cream-line: rgba(227, 175, 53, 0.32); --gold: #e3af35; --gold-hover: #f0c86a;
  --green-bg: rgba(74, 222, 128, 0.1); --green-ink: #4ade80; --green-line: rgba(74, 222, 128, 0.3);
  --red-bg: rgba(255, 100, 103, 0.1); --red-ink: oklch(0.704 0.191 22.216); --red-line: rgba(255, 100, 103, 0.32);
  --focus: #e3af35; --radius: 14px; --shadow: 0 4px 8px -1px rgba(0, 0, 0, 0.1);
  --float-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08), 0 18px 48px rgba(0, 0, 0, 0.45);
  --inv-bg: #101013; --inv-ink: #fafafa; --inv-muted: #a1a1aa; --inv-accent: #e3af35; --inv-kicker: #e3af35;
  --inv-fill: #1c1c21; --inv-line: rgba(255, 255, 255, 0.08);
`;

/** Chips inside the header and the page bar. */
export const CHIPS_ON_INV = `
  --chip-red-bg: rgba(255, 100, 103, 0.12); --chip-red-ink: oklch(0.704 0.191 22.216); --chip-red-line: rgba(255, 100, 103, 0.32);
  --chip-cream-bg: rgba(227, 175, 53, 0.14); --chip-cream-ink: #e3af35; --chip-cream-line: rgba(227, 175, 53, 0.32);
  --chip-green-bg: rgba(74, 222, 128, 0.12); --chip-green-ink: #4ade80; --chip-green-line: rgba(74, 222, 128, 0.3);
`;

export const FONT_STACK = `ui-sans-serif, system-ui, sans-serif`;
export const MONO_STACK = `ui-monospace, SFMono-Regular, monospace`;

/** Black Swan has one theme. The setting is kept so older saved settings still load. */
export function resolveTheme(_setting?: ThemeSetting): Theme {
  return "dark";
}

/** The swan on its gold disc. Same drawing as src/assets/icons/swan.svg. */
export const SWAN_PATH =
  "M8.2 8 10.6 5.6C11.2 4.3 13.3 4.1 13.9 5.6 14.7 7.6 13.6 9.6 12.9 11.6 12.2 13.6 12.3 15.8 14 17.4 17.4 17.8 21.6 15.6 26.4 12.4 26.8 16.6 25.4 20.4 21.6 22.4 17.6 24.4 11.6 24.2 8.8 21.8 7.2 20.4 7.8 18.6 9.8 17 11 15.6 11.2 13.2 11.5 11 11.8 9.2 12 7.8 11.6 7.2z";
export const WING_PATH = "M15 19.9C18.2 20.3 21.6 18.8 24.2 15.6";

export const SWAN_SVG = (size = 26) =>
  `<svg class="swan" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#e3af35"></circle><path fill="#09090b" d="${SWAN_PATH}"></path><path fill="none" stroke="#e3af35" stroke-width="0.9" stroke-linecap="round" d="${WING_PATH}"></path></svg>`;
