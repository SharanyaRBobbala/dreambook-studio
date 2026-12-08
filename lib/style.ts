// Turns a theme palette into CSS custom properties. Every component reads
// var(--accent), var(--paper)... so one object restyles the whole journal.
import type { CSSProperties } from "react";
import { FONT_FAMILY, type Theme } from "./theme";

export function themeVars(t: Pick<Theme, "palette" | "font">): CSSProperties {
  const p = t.palette;
  return {
    "--bg": p.bg, "--paper": p.paper, "--ink": p.ink, "--muted": p.muted, "--accent": p.accent,
    "--soft": p.soft, "--line": p.line, "--cover-ink": p.coverInk,
    "--c1": p.cover[0], "--c2": p.cover[1], "--c3": p.cover[2], "--c4": p.cover[3], "--c5": p.cover[4],
    "--display": FONT_FAMILY[t.font],
  } as CSSProperties;
}

export const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
