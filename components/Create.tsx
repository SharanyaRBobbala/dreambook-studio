"use client";
// The "make your journal" page: questions on the left, a live cover on the right.
// Step 1 collects tastes, step 2 shows what the AI designed so the person can
// tweak colours, keep or drop starter goals, and lock it with a passcode.
import { useEffect, useMemo, useState } from "react";
import { LOVES, PRESET_PALETTES, FONTS, FONT_FAMILY, type Theme, type ThemeRequest } from "@/lib/theme";
import { demoTheme } from "@/lib/demo";
import { paletteFromColors } from "@/lib/palette";
import { deriveKey, seal, saveOne, uid, type JournalData, type SavedJournal } from "@/lib/vault";
import { themeVars } from "@/lib/style";
import { Cover } from "./Cover";
import { Sticker, TalkProvider } from "./Stickers";

const WAIT = ["Mixing your colours…", "Drawing your stickers…", "Writing your quotes…", "Planting your streak garden…", "Adding sparkles…"];
type Opened = { saved: SavedJournal; key: CryptoKey; salt: Uint8Array; data: JournalData };

export function Create({ onDone, onBack }: { onDone: (o: Opened) => void; onBack: () => void }) {
  const [req, setReq] = useState<ThemeRequest>({ name: "", loves: [], vibe: "", colors: [], goals: "", font: "playful" });
  const [stage, setStage] = useState<"form" | "loading" | "preview">("form");
  const [theme, setTheme] = useState<Theme | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [wait, setWait] = useState(0);
  const [keepD, setKeepD] = useState<boolean[]>([]);
  const [keepH, setKeepH] = useState<boolean[]>([]);
  const [p1, setP1] = useState(""); const [p2, setP2] = useState("");
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof ThemeRequest>(k: K, v: ThemeRequest[K]) => setReq((r) => ({ ...r, [k]: v }));
  // Before the AI answers, preview with sample stickers and the chosen colours.
  const sample = useMemo(() => demoTheme({ ...req, name: req.name || "you" }), [req]);
  const shown = theme || sample;

  useEffect(() => {
    if (stage !== "loading") return;
    const t = setInterval(() => setWait((w) => (w + 1) % WAIT.length), 2200);
    return () => clearInterval(t);
  }, [stage]);

  async function generate() {
    setErr(""); setStage("loading");
    try {
      const res = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Something went wrong");
      setTheme(json.theme); setNote(json.note || "");
      setKeepD(json.theme.starterDreams.map(() => true)); setKeepH(json.theme.starterHabits.map(() => true));
      setStage("preview"); window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setErr((e as Error).message); setStage("form");
    }
  }

  async function create() {
    if (!theme) return;
    if (p1.length < 4) return setErr("Your passcode needs at least 4 characters.");
    if (p1 !== p2) return setErr("The two passcodes don't match.");
    setBusy(true); setErr("");
    const now = new Date();
    const cats = theme.categories.map((c) => c.id);
    const data: JournalData = {
      v: 1, start: { y: now.getFullYear(), m: now.getMonth() },
      dreams: theme.starterDreams.filter((_, i) => keepD[i]).map((d) => ({ id: uid(), title: d.title, why: d.why, cat: cats.includes(d.category) ? d.category : cats[0], won: false })),
      interests: req.loves.map((l) => ({ id: uid(), name: l, note: "" })),
      steps: [], habits: theme.starterHabits.filter((_, i) => keepH[i]).map((h) => ({ id: uid(), name: h, dream: "" })),
      days: {}, favs: [],
    };
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(p1, salt);
    const { starterDreams, starterHabits, ...pub } = theme;
    const saved: SavedJournal = { id: uid(), createdAt: Date.now(), coverName: req.name, theme: pub, ...(await seal(data, key, salt)) };
    saveOne(saved);
    onDone({ saved, key, salt, data });
  }

  const editPal = (k: keyof Theme["palette"], v: string, i?: number) => setTheme((t) => t && ({
    ...t, palette: k === "cover" ? { ...t.palette, cover: t.palette.cover.map((c, j) => (j === i ? v : c)) } : { ...t.palette, [k]: v },
  }));

  return (
    <TalkProvider stickers={shown.stickers} quotes={shown.quotes} name={req.name || "you"}>
      <div className="wrap">
        <nav className="nav"><button className="ghost" onClick={onBack}>‹ Back</button><span className="brand">Dreambook Studio</span></nav>
        <div className="create">
          <div className="panel" style={themeVars(stage === "preview" && theme ? theme : { palette: paletteFromColors([]), font: req.font })}>
            {stage === "loading" && (
              <div className="loading" aria-live="polite">
                <div className="st-row">{sample.stickers.slice(0, 4).map((s, i) => <Sticker key={s.id} s={s} className="bob" style={{ width: 56, height: 56, animationDelay: i * 0.3 + "s" }} />)}</div>
                <h2 style={{ fontSize: 28, color: "var(--accent)" }}>{WAIT[wait]}</h2>
                <p className="muted">The AI is designing your journal. This can take up to a minute.</p>
              </div>
            )}

            {stage === "form" && (
              <form onSubmit={(e) => { e.preventDefault(); generate(); }}>
                <h1 style={{ fontSize: 36, color: "#4b2a7a", marginBottom: 16 }}>Design your journal</h1>
                <div className="q"><label htmlFor="nm">Your name (for the cover)</label>
                  <input id="nm" required maxLength={30} value={req.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Sharru" /></div>
                <div className="q"><span className="lbl">What do you love? Pick up to 8</span>
                  <div className="chips">{LOVES.map((l) => {
                    const on = req.loves.includes(l);
                    return <button type="button" key={l} className="chip" aria-pressed={on}
                      onClick={() => set("loves", on ? req.loves.filter((x) => x !== l) : req.loves.length < 8 ? [...req.loves, l] : req.loves)}>{l}</button>;
                  })}</div></div>
                <div className="q"><label htmlFor="vb">Describe your vibe in your own words</label>
                  <input id="vb" maxLength={200} value={req.vibe} onChange={(e) => set("vibe", e.target.value)} placeholder="e.g. pastel and dreamy · dark neon racing · cosy cafe" /></div>
                <div className="q"><span className="lbl">Colours (pick up to 5, or leave empty and the AI chooses)</span>
                  <div className="swatches">
                    {req.colors.map((c, i) => (
                      <span key={i} className="sw" style={{ background: c }}>
                        <input type="color" aria-label={`Colour ${i + 1}`} value={c} onChange={(e) => set("colors", req.colors.map((x, j) => (j === i ? e.target.value : x)))} />
                      </span>
                    ))}
                    {req.colors.length < 5 && <button type="button" className="ghost" onClick={() => set("colors", [...req.colors, "#c4a5f5"])}>+ Add colour</button>}
                    {req.colors.length > 0 && <button type="button" className="ghost" onClick={() => set("colors", [])}>Let AI choose</button>}
                  </div>
                  <div className="presets">{PRESET_PALETTES.map((p) => (
                    <button type="button" key={p.name} className="preset" onClick={() => set("colors", p.colors)}>
                      <i>{p.colors.map((c) => <span key={c} style={{ background: c }} />)}</i>{p.name}</button>
                  ))}</div></div>
                <div className="q"><span className="lbl">Lettering style</span>
                  <div className="chips">{FONTS.map((f) => (
                    <button type="button" key={f} className="chip" aria-pressed={req.font === f} style={{ fontFamily: FONT_FAMILY[f], fontWeight: 400 }}
                      onClick={() => set("font", f)}>{f[0].toUpperCase() + f.slice(1)}</button>
                  ))}</div></div>
                <div className="q"><label htmlFor="gl">What do you want this year? (the AI turns this into starter dreams and daily habits)</label>
                  <textarea id="gl" maxLength={500} value={req.goals} onChange={(e) => set("goals", e.target.value)} placeholder="e.g. get a data job, run a 5k, save money, learn guitar" /></div>
                {err && <p className="err" role="alert">{err}</p>}
                <button className="btn" type="submit" disabled={!req.name.trim()}>Make my journal with AI</button>
              </form>
            )}

            {stage === "preview" && theme && (
              <div>
                <h1 style={{ fontSize: 34, color: "var(--accent)", marginBottom: 6 }}>Here's your journal!</h1>
                <p className="muted small">{note || "Tap any sticker to hear it talk. Change anything you like, then lock it with a passcode."}</p>
                <div className="q"><label htmlFor="tt">Title</label>
                  <input id="tt" maxLength={40} value={theme.title} onChange={(e) => setTheme({ ...theme, title: e.target.value })} /></div>
                <div className="q"><span className="lbl">Your stickers</span>
                  <div className="stgrid">{theme.stickers.map((s) => <figure key={s.id}><Sticker s={s} />{s.name}</figure>)}</div></div>
                <div className="q"><span className="lbl">Colours</span>
                  <div className="pal">
                    {theme.palette.cover.map((c, i) => <label key={i}><input type="color" value={c} onChange={(e) => editPal("cover", e.target.value, i)} />Cover {i + 1}</label>)}
                    {(["accent", "bg", "paper", "ink", "soft"] as const).map((k) => (
                      <label key={k}><input type="color" value={theme.palette[k]} onChange={(e) => editPal(k, e.target.value)} />{{ accent: "Buttons", bg: "Background", paper: "Pages", ink: "Text", soft: "Tabs" }[k]}</label>
                    ))}
                    <label><input type="color" value={theme.palette.coverInk} onChange={(e) => editPal("coverInk", e.target.value)} />Cover title</label>
                  </div></div>
                <div className="q"><span className="lbl">A few of your quotes</span>
                  <p className="display" style={{ color: "var(--accent)", fontSize: 20 }}>{theme.quotes.slice(0, 3).map((q) => q.replaceAll("{n}", req.name)).join("  ·  ")}</p></div>
                {theme.starterDreams.length > 0 && <div className="q"><span className="lbl">Starter dreams (untick any you don't want)</span>
                  <ul className="keep">{theme.starterDreams.map((d, i) => <li key={i}><label><input type="checkbox" checked={keepD[i]} onChange={(e) => setKeepD(keepD.map((x, j) => (j === i ? e.target.checked : x)))} />{d.title}</label></li>)}</ul></div>}
                {theme.starterHabits.length > 0 && <div className="q"><span className="lbl">Daily habits for your {theme.streak.name}</span>
                  <ul className="keep">{theme.starterHabits.map((h, i) => <li key={i}><label><input type="checkbox" checked={keepH[i]} onChange={(e) => setKeepH(keepH.map((x, j) => (j === i ? e.target.checked : x)))} />{h}</label></li>)}</ul></div>}
                <div className="q"><span className="lbl">Lock it with a passcode</span>
                  <div style={{ display: "grid", gap: 8 }}>
                    <input type="password" aria-label="Passcode" placeholder="Passcode (4+ characters)" value={p1} onChange={(e) => setP1(e.target.value)} />
                    <input type="password" aria-label="Passcode again" placeholder="Type it again" value={p2} onChange={(e) => setP2(e.target.value)} />
                    <p className="small muted" style={{ margin: 0 }}>Your pages are encrypted on this device. If you forget the passcode, nobody can open them, not even us.</p>
                  </div></div>
                {err && <p className="err" role="alert">{err}</p>}
                <div className="r" style={{ justifyContent: "flex-start" }}>
                  <button className="btn" onClick={create} disabled={busy}>{busy ? "Locking…" : "Create my journal"}</button>
                  <button className="ghost" onClick={generate}>Try another design</button>
                  <button className="ghost" onClick={() => setStage("form")}>Change my answers</button>
                </div>
              </div>
            )}
          </div>

          <aside className="side">
            <Cover theme={shown} title={theme ? theme.title : req.name ? `${req.name}'s Dream Book` : "Your Dream Book"} />
            <p className="small muted" style={{ textAlign: "center" }}>{theme ? "Your cover" : "Live preview with sample stickers. The AI draws your own."}</p>
          </aside>
        </div>
      </div>
    </TalkProvider>
  );
}
