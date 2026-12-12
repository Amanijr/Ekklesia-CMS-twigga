/**
 * Derive scoped CSS custom properties from church branding colours.
 *
 * Canvas tokens (ivory, white, muted text) stay on the global Ekklesia defaults.
 * Churches customize the *mixture* — accent family, optional structural primary,
 * optional second supporting tone — per docs/ekklesia/brand-usage.md ratios.
 */

export interface ChurchBrandingColours {
  primaryColor?: string | null;
  secondaryColor?: string | null;
  accentColor?: string | null;
}

const CHARCOAL = '#171717';
const WHITE = '#ffffff';

type Rgb = { r: number; g: number; b: number };

function parseHex(hex: string): Rgb | null {
  const normalized = hex.trim();
  if (!/^#[0-9A-Fa-f]{6}$/.test(normalized)) return null;
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

function toHex({ r, g, b }: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** sRGB relative luminance (WCAG). */
function luminance(rgb: Rgb): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function mixHex(base: string, blend: string, blendWeight: number): string {
  const a = parseHex(base);
  const b = parseHex(blend);
  if (!a || !b) return base;
  const t = Math.max(0, Math.min(1, blendWeight));
  return toHex({
    r: a.r * (1 - t) + b.r * t,
    g: a.g * (1 - t) + b.g * t,
    b: a.b * (1 - t) + b.b * t,
  });
}

function inkOnLight(accentHex: string): string {
  const accent = parseHex(accentHex);
  const white = parseHex(WHITE);
  if (!accent || !white) return '#8a6a24';
  let rgb = { ...accent };
  for (let i = 0; i < 12; i += 1) {
    if (contrastRatio(rgb, white) >= 4.5) return toHex(rgb);
    rgb = {
      r: rgb.r * 0.88,
      g: rgb.g * 0.88,
      b: rgb.b * 0.88,
    };
  }
  return toHex(rgb);
}

function isDarkStructural(hex: string): boolean {
  const rgb = parseHex(hex);
  if (!rgb) return false;
  return luminance(rgb) < 0.22;
}

/**
 * Build CSS variables to set on a church-scoped wrapper (`<div style={…}>`).
 * Empty when no `primaryColor` — global Ekklesia tokens apply unchanged.
 */
export function deriveChurchThemeVars(
  branding: ChurchBrandingColours,
): Record<string, string> {
  const primary = branding.primaryColor?.trim();
  if (!primary || !parseHex(primary)) return {};

  const strong = mixHex(primary, CHARCOAL, 0.22);
  const soft = mixHex(primary, WHITE, 0.58);
  const tint = mixHex(primary, WHITE, 0.82);
  const ink = inkOnLight(primary);

  const vars: Record<string, string> = {
    '--brand-gold': primary,
    '--brand-gold-strong': strong,
    '--brand-gold-soft': soft,
    '--brand-gold-tint': tint,
    '--brand-gold-ink': ink,
    '--ring': ink,
    '--accent': primary,
    '--accent-foreground': CHARCOAL,
    '--gradient-gold': `linear-gradient(110deg, ${soft} 0%, ${primary} 35%, ${strong} 70%, ${mixHex(primary, WHITE, 0.35)} 100%)`,
    /* Match tokens.css: ~22% gold into charcoal rail */
    '--sidebar-active-bg': mixHex(CHARCOAL, primary, 0.22),
    '--sidebar-active-border': mixHex(strong, WHITE, 0.35),
    '--sidebar-active-accent': strong,
    '--sidebar-active-muted': mixHex('#f8f4ea', strong, 0.28),
  };

  const secondary = branding.secondaryColor?.trim();
  if (secondary && parseHex(secondary) && isDarkStructural(secondary)) {
    vars['--primary'] = secondary;
    vars['--primary-hover'] = mixHex(secondary, CHARCOAL, 0.35);
    vars['--primary-foreground'] = WHITE;
  }

  const accent = branding.accentColor?.trim();
  if (accent && parseHex(accent)) {
    vars['--sky'] = accent;
    vars['--sky-soft'] = mixHex(accent, WHITE, 0.86);
  }

  return vars;
}