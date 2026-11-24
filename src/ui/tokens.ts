// sanityquery.com design tokens (from the Sanity site's src/index.css and tailwind.config.ts).
// Warm paper background, rust primary, serif headings (Fraunces), sans body (Source Sans 3),
// 0.75rem radius. The extension never loads web fonts, so it falls back to local fonts
// unless the font files are bundled in src/assets/fonts (see README).

export const TOKENS_CSS = `
  --background: 35 32% 94%;
  --foreground: 22 24% 11%;
  --card: 40 35% 99%;
  --card-foreground: 22 24% 11%;
  --primary: 12 62% 36%;
  --primary-foreground: 40 50% 98%;
  --secondary: 32 28% 90%;
  --secondary-foreground: 22 22% 18%;
  --muted: 30 16% 86%;
  --muted-foreground: 22 12% 34%;
  --accent: 28 42% 88%;
  --accent-foreground: 22 28% 16%;
  --destructive: 0 72% 48%;
  --destructive-foreground: 0 0% 100%;
  --border: 26 22% 72%;
  --input: 26 20% 70%;
  --ring: 12 62% 36%;
  --olive: 88 22% 34%;
  --amber: 32 90% 46%;
  --halo: 45 95% 58%;
  --radius: 0.75rem;
  --font-serif: Fraunces, "Iowan Old Style", "Palatino Linotype", Georgia, serif;
  --font-sans: "Source Sans 3", system-ui, -apple-system, "Segoe UI", sans-serif;
`;
