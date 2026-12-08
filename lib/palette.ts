// Turns up to 5 picked colours into a full, readable palette.
// Used in demo mode and when the person edits colours after the AI is done.
import type { Theme } from "./theme";

const toRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");

/** blend colour a toward colour b by t (0 = a, 1 = b) */
export const mix = (a: string, b: string, t: number) => {
  const x = toRgb(a), y = toRgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
};

/** WCAG relative luminance, 0 (black) to 1 (white) */
export const lum = (h: string) => {
  const [r, g, b] = toRgb(h).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};

const sat = (h: string) => {
  const c = toRgb(h).map((v) => v / 255);
  const mx = Math.max(...c), mn = Math.min(...c);
  return mx === 0 ? 0 : (mx - mn) / mx;
};

/** Darken a colour until white text on it is readable (4.5:1). */
export const readableAccent = (h: string) => {
  let c = h;
  for (let i = 0; i < 12 && contrast(c, "#ffffff") < 4.5; i++) c = mix(c, "#000000", 0.12);
  return c;
};

export function paletteFromColors(input: string[]): Theme["palette"] {
  const cols = input.length ? input : ["#ffd1e6", "#e6d4ff", "#cfe5ff", "#d4f2cf", "#ffe0bf"];
  const cover = Array.from({ length: 5 }, (_, i) => cols[i % cols.length]);
  const dark = cols.reduce((s, c) => s + lum(c), 0) / cols.length < 0.2;
  const vivid = [...cols].sort((a, b) => sat(b) - sat(a))[0];
  const accent = dark ? mix(vivid, "#000000", 0.1) : readableAccent(vivid);
  const darkest = [...cols].sort((a, b) => lum(a) - lum(b))[0];
  const bg = dark ? mix(darkest, "#000000", 0.35) : mix(cover[0], "#ffffff", 0.82);
  const paper = dark ? mix(bg, "#ffffff", 0.07) : "#ffffff";
  const ink = dark ? "#f4f1ff" : mix(accent, "#000000", 0.7);
  const avgCover = cover.reduce((s, c) => s + lum(c), 0) / 5;
  return {
    bg, paper, ink,
    muted: mix(ink, paper, 0.35),
    accent: dark ? readableAccent(accent) : accent,
    soft: mix(accent, paper, dark ? 0.7 : 0.82),
    line: mix(accent, paper, dark ? 0.6 : 0.7),
    cover,
    coverInk: avgCover > 0.45 ? mix(accent, "#000000", 0.55) : "#ffffff",
  };
}

/** Make sure model-chosen colours are actually readable; fix them if not. */
export function repairPalette(p: Theme["palette"]): Theme["palette"] {
  const out = { ...p };
  if (contrast(out.ink, out.paper) < 7) out.ink = lum(out.paper) > 0.4 ? mix(out.ink, "#000000", 0.6) : "#f4f1ff";
  if (contrast(out.muted, out.paper) < 4.5) out.muted = mix(out.ink, out.paper, 0.3);
  out.accent = readableAccent(out.accent);
  const avg = out.cover.reduce((s, c) => s + lum(c), 0) / 5;
  if (out.cover.every((c) => contrast(out.coverInk, c) < 3)) out.coverInk = avg > 0.45 ? "#2a1a3e" : "#ffffff";
  return out;
}
