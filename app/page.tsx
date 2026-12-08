"use client";
// The whole site is one page that switches between three views:
// the shelf (landing), the create wizard, and an open journal.
import { useEffect, useMemo, useState } from "react";
import { loadAll, removeOne, type JournalData, type SavedJournal } from "@/lib/vault";
import { demoTheme } from "@/lib/demo";
import { Cover } from "@/components/Cover";
import { Create } from "@/components/Create";
import { Journal } from "@/components/Journal";
import { TalkProvider } from "@/components/Stickers";

type View =
  | { kind: "home" }
  | { kind: "create" }
  | { kind: "journal"; saved: SavedJournal; opened?: { key: CryptoKey; salt: Uint8Array; data: JournalData } };

export default function Page() {
  const [view, setView] = useState<View>({ kind: "home" });
  const [shelf, setShelf] = useState<SavedJournal[]>([]);
  useEffect(() => { setShelf(loadAll()); }, [view]);

  const samples = useMemo(() => [
    demoTheme({ name: "Sharru", loves: ["Flowers", "Coffee & boba"], vibe: "pastel", colors: [], goals: "", font: "playful" }),
    demoTheme({ name: "Arjun", loves: ["Cars", "Space"], vibe: "neon racing", colors: [], goals: "", font: "bold" }),
    demoTheme({ name: "Maya", loves: ["Makeup"], vibe: "", colors: ["#ff5fb0", "#e0218a", "#ffd6e9", "#fff0f7", "#b80f6c"], goals: "", font: "elegant" }),
  ], []);

  if (view.kind === "create") {
    return <Create onBack={() => setView({ kind: "home" })} onDone={(o) => setView({ kind: "journal", saved: o.saved, opened: o })} />;
  }
  if (view.kind === "journal") {
    return <Journal key={view.saved.id} saved={view.saved} opened={view.opened} onExit={() => setView({ kind: "home" })} />;
  }

  return (
    <TalkProvider stickers={samples.flatMap((s) => s.stickers)} quotes={samples[0].quotes} name="you">
      <main className="wrap">
        <nav className="nav"><span className="brand">Dreambook Studio</span>
          <button className="btn" onClick={() => setView({ kind: "create" })}>Make my journal</button></nav>
        <section className="hero">
          <div>
            <h1>A goal journal that is totally, completely you.</h1>
            <p>Tell us what you love: flowers, makeup, race cars, space, football, anything. AI designs your colours,
              draws your own stickers, writes your quotes and builds a streak that grows as you show up every day.</p>
            <button className="btn" style={{ fontSize: 18, minHeight: 52, padding: "0 28px" }} onClick={() => setView({ kind: "create" })}>Make my journal with AI</button>
            <p className="small muted">Free · private · your pages are locked with your own passcode</p>
          </div>
          <div className="covers" aria-hidden="true">
            <div style={{ left: "2%", top: 40, transform: "rotate(-8deg)" }}><Cover theme={samples[2]} title="Maya's Glow Book" /></div>
            <div style={{ right: "2%", top: 30, transform: "rotate(7deg)" }}><Cover theme={samples[1]} title="Arjun's Turbo Year" /></div>
            <div style={{ left: "50%", top: 0, marginLeft: -115, zIndex: 2 }}><Cover theme={samples[0]} title="Sharru's Dream Book" /></div>
          </div>
        </section>
        <section className="steps3">
          <div><b>1 · Pick your vibe</b>Choose what you love, your colours and your lettering, and tell us your goals.</div>
          <div><b>2 · AI designs it</b>Stickers drawn just for you, matching colours, quotes, badges and starter habits.</div>
          <div><b>3 · Show up daily</b>Tick habits, plan monthly steps, grow your streak and unlock badges.</div>
        </section>
        {shelf.length > 0 && (
          <section>
            <h2 style={{ fontSize: 30, color: "#4b2a7a", marginBottom: 14 }}>My journals on this device</h2>
            <div className="shelf">{shelf.map((j) => (
              <div key={j.id}>
                <button onClick={() => setView({ kind: "journal", saved: j })} aria-label={`Open ${j.theme.title}`}><Cover theme={j.theme} /></button>
                <button className="ghost small" style={{ marginTop: 6, minHeight: 36 }} onClick={() => {
                  if (confirm(`Delete "${j.theme.title}" from this device? This can't be undone.`)) { removeOne(j.id); setShelf(loadAll()); }
                }}>Delete</button>
              </div>
            ))}</div>
          </section>
        )}
      </main>
    </TalkProvider>
  );
}
