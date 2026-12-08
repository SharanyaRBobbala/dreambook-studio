"use client";
// The journal's front cover, drawn entirely from the theme.
// Used small on the shelf, medium in the preview, and big on the lock screen.
import type { Theme } from "@/lib/theme";
import type { PublicTheme } from "@/lib/vault";
import { themeVars } from "@/lib/style";
import { Sticker } from "./Stickers";

export function Cover({ theme, big = false, children, title }: {
  theme: Theme | PublicTheme; big?: boolean; children?: React.ReactNode; title?: string;
}) {
  const st = theme.stickers;
  const heroId = theme.streak.stages[3]?.stickerId;
  const hero = st.find((s) => s.id === heroId) || st[0];
  const row = st.filter((s) => s !== hero).slice(0, big ? 5 : 4);
  return (
    <div className={"cover" + (big ? " big" : "")} style={{ ...themeVars(theme), fontSize: big ? 18 : 12 }}>
      <div className="ct">{title || theme.title}</div>
      <div className="tg">{theme.tagline}</div>
      {hero && <Sticker s={hero} className="hero-st bob" />}
      {children}
      <div className="row" style={{ marginTop: children ? 14 : "auto" }}>
        {row.map((s, i) => (
          <Sticker key={s.id} s={s} className="bob" style={{ width: big ? 58 : 34, height: big ? 58 : 34, animationDelay: i * 0.4 + "s" }} />
        ))}
      </div>
    </div>
  );
}
