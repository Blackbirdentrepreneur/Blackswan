// Black Swan design tokens. Source of truth: the brand theme (shadcn-style variables, docs/theme.css).
// One dark theme: near-black ground, white primary, zinc greys, coral destructive, system fonts.
// Gold (#e3af35) is only the theme's --ring: the keyboard focus outline.
// The semantic names below (ink, card, gold, red, …) are what the UI uses; this maps the theme onto them.
// "inv" tokens style the popup header, the settings side panel and the page bar: a raised dark card.

export type Theme = "dark";
export type ThemeSetting = "auto" | "light" | "dark";

export const THEME = `
  --bg: #09090b; --card: #101013; --ink: #fafafa; --ink-2: #e4e4e7; --muted: #a1a1aa;
  --line: rgba(255, 255, 255, 0.08); --line-soft: rgba(255, 255, 255, 0.06); --input: rgba(255, 255, 255, 0.14);
  --fill: #17171b; --fill-2: #1c1c21;
  --primary: #ffffff; --primary-ink: #09090b;
  --yellow: #fafafa; --yellow-edge: #e4e4e7; --yellow-ink: #09090b; --halo: #fafafa;
  --cream: #1c1c21; --cream-ink: #fafafa; --cream-line: rgba(255, 255, 255, 0.14); --gold: #fafafa; --gold-hover: #ffffff;
  --green-bg: transparent; --green-ink: #fafafa; --green-line: rgba(255, 255, 255, 0.14);
  --red-bg: oklch(0.704 0.191 22.216); --red-ink: #fafafa; --red-line: transparent;
  --focus: #e3af35; --radius: 14px; --shadow: 0 4px 8px -1px rgba(0, 0, 0, 0.1);
  --float-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08), 0 18px 48px rgba(0, 0, 0, 0.45);
  --inv-bg: #101013; --inv-ink: #fafafa; --inv-muted: #a1a1aa; --inv-accent: #fafafa; --inv-kicker: #a1a1aa;
  --inv-fill: #1c1c21; --inv-line: rgba(255, 255, 255, 0.08);
`;

/** Chips inside the header and the page bar. */
export const CHIPS_ON_INV = `
  --chip-red-bg: oklch(0.704 0.191 22.216); --chip-red-ink: #fafafa; --chip-red-line: transparent;
  --chip-cream-bg: #1c1c21; --chip-cream-ink: #fafafa; --chip-cream-line: rgba(255, 255, 255, 0.14);
  --chip-green-bg: transparent; --chip-green-ink: #fafafa; --chip-green-line: rgba(255, 255, 255, 0.14);
`;

export const FONT_STACK = `ui-sans-serif, system-ui, sans-serif`;
export const MONO_STACK = `ui-monospace, SFMono-Regular, monospace`;

/** Black Swan has one theme. The setting is kept so older saved settings still load. */
export function resolveTheme(_setting?: ThemeSetting): Theme {
  return "dark";
}

/** The swan on its white disc. Same drawing as src/assets/icons/swan.svg. */
export const SWAN_PATH =
  "M8.2 8 10.6 5.6C11.2 4.3 13.3 4.1 13.9 5.6 14.7 7.6 13.6 9.6 12.9 11.6 12.2 13.6 12.3 15.8 14 17.4 17.4 17.8 21.6 15.6 26.4 12.4 26.8 16.6 25.4 20.4 21.6 22.4 17.6 24.4 11.6 24.2 8.8 21.8 7.2 20.4 7.8 18.6 9.8 17 11 15.6 11.2 13.2 11.5 11 11.8 9.2 12 7.8 11.6 7.2z";
export const WING_PATH = "M15 19.9C18.2 20.3 21.6 18.8 24.2 15.6";

export const SWAN_SVG = (size = 26) =>
  `<svg class="swan" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#fafafa"></circle><path fill="#09090b" d="${SWAN_PATH}"></path><path fill="none" stroke="#fafafa" stroke-width="0.9" stroke-linecap="round" d="${WING_PATH}"></path></svg>`;
