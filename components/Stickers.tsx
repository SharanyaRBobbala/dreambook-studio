"use client";
// Stickers + the "talk" system: tap a sticker -> it animates, bursts sparkles
// and says a line in a speech bubble (which you can like). Every ~20s a random
// sticker on screen talks by itself.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Sticker as S } from "@/lib/theme";
import { cleanSvg } from "@/lib/sanitize";

type TalkCtx = { talk: (el: Element, s: S) => void };
const Ctx = createContext<TalkCtx>({ talk: () => {} });

export function Sticker({ s, className = "", style }: { s: S; className?: string; style?: React.CSSProperties }) {
  const { talk } = useContext(Ctx);
  // Re-sanitize in the browser too: data in localStorage could be edited by hand.
  const html = useMemo(() => cleanSvg(s.svg, "c" + s.id), [s.svg, s.id]);
  return (
    <svg
      className={"st " + className}
      style={style}
      viewBox={s.viewBox}
      data-sid={s.id}
      role="img"
      aria-label={s.name}
      onClick={(e) => { e.stopPropagation(); talk(e.currentTarget, s); }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

const HEART = "M50 88C20 66 6 50 6 32 6 18 17 8 30 8c9 0 16 5 20 12 4-7 11-12 20-12 13 0 24 10 24 24 0 18-14 34-44 56Z";
export const Heart = () => (<svg viewBox="0 0 100 92" aria-hidden="true"><path d={HEART} /></svg>);
const SPK = ["#f9a8d4", "#c4b5fd", "#93c5fd", "#86efac", "#fdba74", "#ffd23f"];

type Bubble = { raw: string; text: string; left: number; y: number; tx: number; below: boolean; key: number };

export function TalkProvider({ children, stickers, quotes, name, favs, onToggleFav }: {
  children: React.ReactNode; stickers: S[]; quotes: string[]; name: string;
  favs?: string[]; onToggleFav?: (raw: string) => void;
}) {
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const decks = useRef<Record<string, string[]>>({});
  const last = useRef<Record<string, string>>({});
  const hideT = useRef<ReturnType<typeof setTimeout>>();
  const lastTap = useRef(0);
  const fill = useCallback((t: string) => t.replaceAll("{n}", name), [name]);

  // favourites change -> rebuild the shuffled decks so liked lines come back more
  useEffect(() => { decks.current = {}; }, [favs?.length]);

  const nextLine = useCallback((s: S) => {
    let d = decks.current[s.id];
    if (!d || !d.length) {
      const extra = quotes.filter((_, i) => i % 3 === s.id.length % 3);
      d = [...s.messages, ...extra, ...(favs || []), ...(favs || [])];
      for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
      if (d[0] === last.current[s.id]) d.push(d.shift()!);
      decks.current[s.id] = d;
    }
    const l = d.shift()!; last.current[s.id] = l; return l;
  }, [quotes, favs]);

  const talk = useCallback((el: Element, s: S) => {
    const cls = "a-" + s.anim;
    el.classList.remove(cls); void (el as HTMLElement).getBoundingClientRect(); el.classList.add(cls);
    el.addEventListener("animationend", () => el.classList.remove(cls), { once: true });
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < 10; i++) {
      const k = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      k.setAttribute("class", "spk"); k.setAttribute("viewBox", "0 0 100 92");
      k.innerHTML = `<path d="${HEART}" fill="${SPK[i % SPK.length]}"/>`;
      const a = (i / 10) * Math.PI * 2, dist = 50 + Math.random() * 40;
      Object.assign(k.style, { left: cx - 7 + "px", top: cy - 7 + "px" });
      k.style.setProperty("--dx", Math.cos(a) * dist + "px"); k.style.setProperty("--dy", Math.sin(a) * dist + "px");
      document.body.appendChild(k); setTimeout(() => k.remove(), 950);
    }
    const raw = nextLine(s);
    const w = Math.min(240, innerWidth - 16), left = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2));
    const below = r.top < 120;
    setBubble({ raw, text: fill(raw), left, y: below ? r.bottom + 14 : innerHeight - r.top + 14, tx: Math.max(16, Math.min(w - 16, cx - left)), below, key: Date.now() });
    clearTimeout(hideT.current);
    hideT.current = setTimeout(() => setBubble(null), onToggleFav ? 4500 : 3200);
  }, [nextLine, fill, onToggleFav]);

  const tap = useCallback((el: Element, s: S) => { lastTap.current = Date.now(); talk(el, s); }, [talk]);

  // a random visible sticker speaks up every 20 seconds
  useEffect(() => {
    const t = setInterval(() => {
      if (document.hidden || Date.now() - lastTap.current < 15000) return;
      if (document.activeElement?.matches("input,textarea,select") || document.querySelector(".dlg")) return;
      const vis = [...document.querySelectorAll<SVGElement>(".st[data-sid]")].filter((el) => {
        const b = el.getBoundingClientRect();
        return b.width > 24 && b.top > 80 && b.bottom < innerHeight - 10 && b.left > 0 && b.right < innerWidth && !el.closest("button");
      });
      const el = vis[Math.floor(Math.random() * vis.length)];
      const s = el && stickers.find((x) => x.id === el.dataset.sid);
      if (el && s) talk(el, s);
    }, 20000);
    return () => clearInterval(t);
  }, [stickers, talk]);

  return (
    <Ctx.Provider value={{ talk: tap }}>
      {children}
      {bubble && (
        <div
          key={bubble.key}
          className={"bubble" + (bubble.below ? " below" : "")}
          style={{ left: bubble.left, ...(bubble.below ? { top: bubble.y } : { bottom: bubble.y }), maxWidth: 240, ["--tx" as string]: bubble.tx + "px" }}
          onMouseEnter={() => clearTimeout(hideT.current)}
          onMouseLeave={() => { hideT.current = setTimeout(() => setBubble(null), 1800); }}
        >
          <span>{bubble.text}</span>
          {onToggleFav && (
            <button type="button" className="like" aria-label="Like and save" aria-pressed={!!favs?.includes(bubble.raw)}
              onClick={() => onToggleFav(bubble.raw)}><Heart /></button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}
