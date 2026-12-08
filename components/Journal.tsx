"use client";
// One person's journal: lock screen, then dreams, a daily habit calendar with a
// themed streak, a monthly checklist and interests. Everything is styled and
// decorated from the AI-made theme, and saved encrypted after every change.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { unseal, seal, saveOne, uid, type JournalData, type SavedJournal } from "@/lib/vault";
import { themeVars, dayKey, MONTHS } from "@/lib/style";
import { Cover } from "./Cover";
import { Sticker, TalkProvider, Heart } from "./Stickers";

type Open = { key: CryptoKey; salt: Uint8Array; data: JournalData };
type Tab = "dreams" | "daily" | "plan" | "interests";

export function Journal({ saved: initial, opened, onExit }: { saved: SavedJournal; opened?: Open; onExit: () => void }) {
  const [saved, setSaved] = useState(initial);
  const [open, setOpen] = useState<Open | null>(opened || null);
  const [pass, setPass] = useState(""); const [msg, setMsg] = useState("Enter your passcode");
  const t = saved.theme;

  async function unlock(e: React.FormEvent) {
    e.preventDefault(); setMsg("Checking…");
    try { setOpen(await unseal(saved, pass)); setPass(""); } catch { setMsg("That's not the passcode, try again"); }
  }

  if (!open) {
    return (
      <div className="jr" style={themeVars(t)}>
        <TalkProvider stickers={t.stickers} quotes={t.quotes} name={saved.coverName}>
          <div className="lockwrap">
            <Cover theme={t} big>
              <form onSubmit={unlock}>
                <p className="msg" aria-live="polite">{msg}</p>
                <input type="password" aria-label="Passcode" placeholder="Passcode" value={pass} onChange={(e) => setPass(e.target.value)} autoFocus />
                <button className="btn" type="submit">Unlock</button>
                <button className="ghost" type="button" style={{ background: "rgba(255,255,255,.8)" }} onClick={onExit}>Back to my shelf</button>
              </form>
            </Cover>
          </div>
        </TalkProvider>
      </div>
    );
  }
  return <Inside saved={saved} setSaved={setSaved} open={open} onLock={() => setOpen(null)} onExit={onExit} />;
}

function Inside({ saved, setSaved, open, onLock, onExit }: {
  saved: SavedJournal; setSaved: (s: SavedJournal) => void; open: Open; onLock: () => void; onExit: () => void;
}) {
  const t = saved.theme;
  const [d, setD] = useState<JournalData>(open.data);
  const [tab, setTab] = useState<Tab>("dreams");
  const [today, setToday] = useState(() => dayKey(new Date()));
  const [sel, setSel] = useState(today);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [status, setStatus] = useState("");
  const [showFavs, setShowFavs] = useState(false);
  const name = saved.coverName;
  const stickers = t.stickers;
  const byId = (id: string) => stickers.find((s) => s.id === id) || stickers[0];

  // ---- months: 13 from the start month, plus "Anytime" ----
  const months = useMemo(() => Array.from({ length: 13 }, (_, i) => {
    const dt = new Date(d.start.y, d.start.m + i, 1);
    return { y: dt.getFullYear(), m: dt.getMonth(), label: `${MONTHS[dt.getMonth()]} ${dt.getFullYear()}`, short: MONTHS[dt.getMonth()].slice(0, 3) };
  }), [d.start]);
  const curIdx = () => { const n = new Date(); const i = months.findIndex((o) => o.y === n.getFullYear() && o.m === n.getMonth()); return i < 0 ? 0 : i; };
  const [month, setMonth] = useState(curIdx);
  const [cmonth, setCmonth] = useState(curIdx);

  // ---- save: encrypt and store after a short pause, one write at a time ----
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setStatus("Saving…");
    const h = setTimeout(async () => {
      const next = { ...saved, ...(await seal(d, open.key, open.salt)) };
      saveOne(next); setSaved(next); setStatus("All changes saved on this device");
    }, 500);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);
  const up = (f: (x: JournalData) => JournalData) => setD((x) => f(structuredClone(x)));

  // ---- lock after 15 quiet minutes; roll over to a new day at midnight ----
  useEffect(() => {
    let idle = setTimeout(onLock, 15 * 60_000);
    const bump = () => { clearTimeout(idle); idle = setTimeout(onLock, 15 * 60_000); };
    const tick = setInterval(() => { const k = dayKey(new Date()); setToday((old) => { if (old !== k) setSel((s) => (s === old ? k : s)); return k; }); }, 60_000);
    addEventListener("click", bump); addEventListener("keydown", bump);
    return () => { clearTimeout(idle); clearInterval(tick); removeEventListener("click", bump); removeEventListener("keydown", bump); };
  }, [onLock]);

  const say = (text: string, undo?: () => void) => { setToast({ text, undo }); setTimeout(() => setToast((x) => (x?.text === text ? null : x)), 5000); };

  // ---- streak maths ----
  const frac = useCallback((k: string) => {
    if (!d.habits.length) return 0;
    const done = d.days[k] || [];
    return d.habits.filter((h) => done.includes(h.id)).length / d.habits.length;
  }, [d.habits, d.days]);
  const streak = useMemo(() => {
    const start = new Date(d.start.y, d.start.m, 1), end = new Date();
    let best = 0, run = 0;
    for (const x = new Date(start); x <= end; x.setDate(x.getDate() + 1)) { run = frac(dayKey(x)) === 1 ? run + 1 : 0; best = Math.max(best, run); }
    let cur = 0; const x = new Date(); if (frac(today) < 1) x.setDate(x.getDate() - 1);
    while (x >= start && frac(dayKey(x)) === 1) { cur++; x.setDate(x.getDate() - 1); }
    return { cur, best };
  }, [frac, d.start, today]);
  const stageSticker = (n: number) => byId([...t.streak.stages].reverse().find((s) => n >= s.days)?.stickerId || t.streak.stages[0].stickerId);
  const habitStreak = (id: string) => {
    let n = 0; const x = new Date(); const has = (k: string) => (d.days[k] || []).includes(id);
    if (!has(today)) x.setDate(x.getDate() - 1);
    while (has(dayKey(x))) { n++; x.setDate(x.getDate() - 1); }
    return n;
  };

  // ---- quotes ----
  const [qi, setQi] = useState(() => Math.floor(Math.random() * t.quotes.length));
  const [qRaw, setQRaw] = useState(t.quotes[qi]);
  const [qFade, setQFade] = useState(false);
  const nextQ = useCallback(() => {
    setQFade(true);
    setTimeout(() => {
      const f = d.favs.filter((x) => x !== qRaw);
      if (f.length && Math.random() < 0.4) setQRaw(f[Math.floor(Math.random() * f.length)]);
      else { const n = (qi + 1 + Math.floor(Math.random() * (t.quotes.length - 1))) % t.quotes.length; setQi(n); setQRaw(t.quotes[n]); }
      setQFade(false);
    }, 400);
  }, [d.favs, qRaw, qi, t.quotes]);
  useEffect(() => { const h = setInterval(nextQ, 7000); return () => clearInterval(h); }, [nextQ]);
  const toggleFav = (raw: string) => up((x) => { x.favs = x.favs.includes(raw) ? x.favs.filter((f) => f !== raw) : [...x.favs, raw]; return x; });
  const fill = (s: string) => s.replaceAll("{n}", name);

  // ---- progress numbers ----
  const total = d.steps.length, done = d.steps.filter((s) => s.done).length, won = d.dreams.filter((x) => x.won).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const cat = (id: string) => t.categories.find((c) => c.id === id) || t.categories[0];
  const tOk = frac(today) === 1;

  return (
    <div className="jr" style={themeVars(t)}>
      <TalkProvider stickers={stickers} quotes={t.quotes} name={name} favs={d.favs} onToggleFav={toggleFav}>
        <div className="wrap">
          <header className="top">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <Sticker s={byId(t.streak.stages[3].stickerId)} className="bob" style={{ width: 60, height: 60 }} />
              <div><h2>{t.title}</h2><div className="small muted">Locked with your passcode · locks itself after 15 quiet minutes</div></div>
            </div>
            <div className="acts">
              <button className={"pill" + (tOk && streak.cur ? "" : " off")} onClick={() => setTab("daily")} aria-label={`${streak.cur}-day ${t.streak.name}`}>
                <Sticker s={stageSticker(streak.cur)} />{streak.cur}</button>
              <button className="ghost" onClick={onExit}>My shelf</button>
              <button className="btn" onClick={onLock}>Lock</button>
            </div>
          </header>

          <div className="page">
            <div className="ribbon">
              <svg className="ring" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.6)" strokeWidth="12" />
                <circle cx="50" cy="50" r="42" fill="none" stroke="var(--accent)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${pct * 2.64} 264`} transform="rotate(-90 50 50)" />
                <text x="50" y="57" textAnchor="middle" fontSize="22" fontWeight="700" fill="currentColor">{pct}%</text>
              </svg>
              <div>
                <b>{total ? `${done} of ${total} steps done` : "Your year starts now"}</b>
                <small>{won} of {d.dreams.length} dreams achieved{streak.cur ? ` · ${streak.cur}-day ${t.streak.name}` : ""}</small>
              </div>
              <div className="rdeco">{stickers.slice(4, 8).map((s, i) => <Sticker key={s.id} s={s} className="bob" style={{ animationDelay: i * 0.5 + "s" }} />)}</div>
            </div>

            <div className="qstrip">
              <button className="qnext" onClick={nextQ} title="Tap for another quote"><span className={qFade ? "fade" : ""}>{fill(qRaw)}</span></button>
              <button className="like" style={{ width: 44, height: 44 }} aria-pressed={d.favs.includes(qRaw)} aria-label="Like and save this quote"
                onClick={() => { toggleFav(qRaw); say(d.favs.includes(qRaw) ? "Removed from favourites." : "Saved to your favourite quotes."); }}><Heart /></button>
              <button className="ghost small" style={{ padding: "0 12px" }} onClick={() => setShowFavs(true)}>Saved {d.favs.length}</button>
            </div>

            <nav className="tabs" role="tablist">
              {([["dreams", "My dreams"], ["daily", "Daily calendar"], ["plan", "Monthly checklist"], ["interests", "My interests"]] as [Tab, string][]).map(([k, l]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
              ))}
            </nav>

            {tab === "dreams" && <Dreams d={d} up={up} t={t} cat={cat} say={say} />}
            {tab === "daily" && (
              <div className="pane">
                <div className="streak">
                  <Sticker s={stageSticker(streak.cur)} className={"big" + (streak.cur ? "" : " off")} />
                  <div>
                    <div className="num">{streak.cur}<small>day {t.streak.name}</small></div>
                    <p style={{ margin: "6px 0 2px", fontWeight: 700 }}>
                      {!d.habits.length ? "Add your daily habits below to start your streak."
                        : tOk ? "Today is done! See you tomorrow." : streak.cur ? `Finish today's habits to keep your ${streak.cur}-day streak going!` : "Start your streak: finish all of today's habits."}
                    </p>
                    <div className="small">Best: {streak.best} {streak.best === 1 ? "day" : "days"}{(() => { const nb = t.badges.find((b) => b.days > streak.cur); return nb ? ` · ${nb.days - streak.cur} more to unlock ${nb.name}` : ""; })()}</div>
                  </div>
                  <div className="week">{Array.from({ length: 7 }, (_, i) => {
                    const n = new Date(); const x = new Date(n.getFullYear(), n.getMonth(), n.getDate() - n.getDay() + i); const k = dayKey(x);
                    const f = frac(k);
                    return <div key={k} className={k === today ? "t" : ""}>{"SMTWTFS"[i]}
                      <Sticker s={f === 1 ? stickers[(x.getDate()) % stickers.length] : byId(t.streak.stages[0].stickerId)} className={k > today ? "fu" : f === 1 ? "" : "no"} /></div>;
                  })}</div>
                </div>
                <div className="badges">{t.badges.map((b) => (
                  <div key={b.days} className={"badge" + (streak.best >= b.days ? "" : " lock")}>
                    <div className="ic">{b.stickerIds.map((id) => <Sticker key={id} s={byId(id)} />)}</div>{b.days} days<br />{b.name}
                  </div>
                ))}</div>
                <form className="add" onSubmit={(e) => {
                  e.preventDefault(); const f = e.currentTarget; const n = (f.elements.namedItem("h") as HTMLInputElement).value.trim(); const dr = (f.elements.namedItem("hd") as HTMLSelectElement).value;
                  if (n) { up((x) => { x.habits.push({ id: uid(), name: n, dream: dr }); return x; }); f.reset(); }
                }}>
                  <input name="h" maxLength={60} placeholder="Every day I will… e.g. Study for 1 hour" aria-label="New daily habit" />
                  <select name="hd" aria-label="Linked dream"><option value="">Not linked to a dream</option>{d.dreams.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select>
                  <button className="btn" type="submit">Add habit</button>
                </form>
                <div className="hchips">{d.habits.map((h, i) => (
                  <span key={h.id} className="hchip" style={{ background: t.categories[i % t.categories.length].color }}>{h.name}
                    <Sticker s={stageSticker(habitStreak(h.id))} />{habitStreak(h.id)}
                    <button className="x" aria-label={`Remove ${h.name}`} onClick={() => {
                      const old = d; up((x) => { x.habits = x.habits.filter((y) => y.id !== h.id); return x; }); say("Habit removed", () => setD(old));
                    }}>×</button></span>
                ))}</div>
                <div className="dgrid">
                  <div>
                    <div className="calnav">
                      <button className="ghost" disabled={cmonth === 0} onClick={() => setCmonth(cmonth - 1)} aria-label="Previous month">‹</button>
                      <h3>{months[cmonth].label}</h3>
                      <button className="ghost" disabled={cmonth === 12} onClick={() => setCmonth(cmonth + 1)} aria-label="Next month">›</button>
                    </div>
                    <div className="cal">
                      {"SMTWTFS".split("").map((w, i) => <div key={i} className="wd">{w}</div>)}
                      {Array.from({ length: new Date(months[cmonth].y, months[cmonth].m, 1).getDay() }, (_, i) => <div key={"e" + i} />)}
                      {Array.from({ length: new Date(months[cmonth].y, months[cmonth].m + 1, 0).getDate() }, (_, i) => {
                        const k = dayKey(new Date(months[cmonth].y, months[cmonth].m, i + 1)), f = frac(k);
                        return <button key={k} className={(f === 1 ? "full" : "") + (k === today ? " today" : "")} style={{ ["--f" as string]: f }}
                          aria-pressed={k === sel} disabled={k > today} onClick={() => setSel(k)} aria-label={`${MONTHS[months[cmonth].m]} ${i + 1}`}>{i + 1}</button>;
                      })}
                    </div>
                  </div>
                  <div className="dayp">
                    <h4>{sel === today ? "Today" : `${MONTHS[+sel.slice(5, 7) - 1]} ${+sel.slice(8)}`}</h4>
                    {d.habits.length ? (
                      <ul className="todo">{d.habits.map((h) => {
                        const on = (d.days[sel] || []).includes(h.id);
                        return <li key={h.id} className={on ? "done" : ""}>
                          <input type="checkbox" className="tick" checked={on} aria-label={`Done: ${h.name}`} onChange={(e) => {
                            const checked = e.target.checked;
                            up((x) => { const a = (x.days[sel] || []).filter((y) => y !== h.id); if (checked) a.push(h.id); if (a.length) x.days[sel] = a; else delete x.days[sel]; return x; });
                            if (checked && d.habits.every((y) => y.id === h.id || (d.days[sel] || []).includes(y.id))) say(fill(t.copy.perfectDay));
                          }} />
                          <span className="t">{h.name}</span><span /></li>;
                      })}</ul>
                    ) : <p className="muted">{t.copy.emptyHabits}</p>}
                  </div>
                </div>
                <h3 style={{ fontSize: 20, color: "var(--accent)", marginTop: 22 }}>My {t.streak.name} garden · {months[cmonth].label}</h3>
                <div className="garden">{(() => {
                  const o = months[cmonth], n = new Date(o.y, o.m + 1, 0).getDate(), out: JSX.Element[] = [];
                  for (let i = 1; i <= n; i++) if (frac(dayKey(new Date(o.y, o.m, i))) === 1) out.push(<Sticker key={i} s={stickers[i % stickers.length]} />);
                  return out.length ? out : <span className="small muted" style={{ paddingBottom: 14 }}>Every perfect day adds a sticker here.</span>;
                })()}</div>
              </div>
            )}
            {tab === "plan" && (
              <div className="pane">
                <div className="months">{[...months.map((o) => o.short), "Anytime"].map((s, i) => {
                  const st = d.steps.filter((x) => x.m === i);
                  return <button key={i} aria-pressed={i === month} onClick={() => setMonth(i)}>{s}<small>{st.filter((x) => x.done).length}/{st.length}</small></button>;
                })}</div>
                <h3 className="mh">{month === 13 ? "Anytime this year" : months[month].label}</h3>
                <form className="add" onSubmit={(e) => {
                  e.preventDefault(); const f = e.currentTarget; const v = (f.elements.namedItem("s") as HTMLInputElement).value.trim(); const dr = (f.elements.namedItem("sd") as HTMLSelectElement).value;
                  if (v) { up((x) => { x.steps.push({ id: uid(), text: v, dream: dr, m: month, done: false }); return x; }); f.reset(); }
                }}>
                  <input name="s" maxLength={120} placeholder="A little step… e.g. Finish 2 portfolio projects" aria-label="New step" />
                  <select name="sd" aria-label="Linked dream"><option value="">Not linked to a dream</option>{d.dreams.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select>
                  <button className="btn" type="submit">Add step</button>
                </form>
                <ul className="todo">{d.steps.filter((s) => s.m === month).map((s) => {
                  const dr = d.dreams.find((x) => x.id === s.dream);
                  return <li key={s.id} className={s.done ? "done" : ""}>
                    <input type="checkbox" className="tick" checked={s.done} aria-label="Done" onChange={(e) => { const c = e.target.checked; up((x) => { x.steps.find((y) => y.id === s.id)!.done = c; return x; }); }} />
                    <span className="t">{s.text}{dr && <small>for: {dr.title}</small>}</span>
                    <button className="x" aria-label="Delete step" onClick={() => { const old = d; up((x) => { x.steps = x.steps.filter((y) => y.id !== s.id); return x; }); say("Step removed", () => setD(old)); }}>×</button>
                  </li>;
                })}</ul>
                {!d.steps.some((s) => s.m === month) && <div className="empty"><Sticker s={stickers[2]} />Nothing planned here yet. What little step would make future-you proud?</div>}
              </div>
            )}
            {tab === "interests" && (
              <div className="pane">
                <form className="add" onSubmit={(e) => {
                  e.preventDefault(); const f = e.currentTarget; const n = (f.elements.namedItem("i") as HTMLInputElement).value.trim(); const no = (f.elements.namedItem("in") as HTMLInputElement).value.trim();
                  if (n) { up((x) => { x.interests.push({ id: uid(), name: n, note: no }); return x; }); f.reset(); }
                }}>
                  <input name="i" maxLength={50} placeholder="Something I love…" aria-label="New interest" />
                  <input name="in" maxLength={160} placeholder="What I want to try with it" aria-label="Note" />
                  <button className="btn" type="submit">Add</button>
                </form>
                <div className="ichips">{d.interests.map((n, i) => (
                  <div key={n.id} className="ichip" style={{ background: t.categories[(i + 2) % t.categories.length].color }}>
                    <div><b>{n.name}</b>{n.note && <span>{n.note}</span>}</div>
                    <button className="x" style={{ minHeight: 32, width: 32, background: "rgba(255,255,255,.7)" }} aria-label={`Remove ${n.name}`}
                      onClick={() => { const old = d; up((x) => { x.interests = x.interests.filter((y) => y.id !== n.id); return x; }); say("Interest removed", () => setD(old)); }}>×</button>
                  </div>
                ))}</div>
                {!d.interests.length && <div className="empty"><Sticker s={stickers[5] || stickers[0]} />What makes you light up? Add it here.</div>}
              </div>
            )}
          </div>
          <p className="status">{status}</p>
        </div>

        {showFavs && (
          <div className="dlg" onClick={(e) => e.target === e.currentTarget && setShowFavs(false)}>
            <div role="dialog" aria-modal="true" aria-label="My favourite quotes">
              <h3>My favourite quotes</h3>
              {d.favs.length ? d.favs.map((f) => (
                <div key={f} style={{ display: "flex", gap: 8, alignItems: "center", background: "var(--soft)", borderRadius: 14, padding: "6px 6px 6px 14px" }}>
                  <span className="display" style={{ flex: 1, color: "var(--accent)" }}>{fill(f)}</span>
                  <button className="ghost small" onClick={() => { setQRaw(f); setShowFavs(false); }}>Show</button>
                  <button className="x" aria-label="Remove" onClick={() => toggleFav(f)}>×</button>
                </div>
              )) : <p className="muted">Tap the heart on any quote or sticker message to save it here.</p>}
              <div className="r"><button className="ghost" onClick={() => setShowFavs(false)}>Close</button></div>
            </div>
          </div>
        )}
        {toast && (
          <div className="toast" role="status">{toast.text}
            {toast.undo && <button onClick={() => { toast.undo!(); setToast(null); }}>Undo</button>}</div>
        )}
      </TalkProvider>
    </div>
  );
}

function Dreams({ d, up, t, cat, say }: {
  d: JournalData; up: (f: (x: JournalData) => JournalData) => void; t: SavedJournal["theme"];
  cat: (id: string) => SavedJournal["theme"]["categories"][number]; say: (s: string, u?: () => void) => void;
}) {
  return (
    <div className="pane">
      <form className="add" onSubmit={(e) => {
        e.preventDefault(); const f = e.currentTarget; const g = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value.trim();
        if (g("dt")) { up((x) => { x.dreams.unshift({ id: uid(), title: g("dt"), why: g("dw"), cat: g("dc"), won: false }); return x; }); f.reset(); }
      }}>
        <input name="dt" maxLength={90} placeholder="A dream… big or tiny" aria-label="New dream" />
        <select name="dc" aria-label="Category">{t.categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
        <button className="btn" type="submit">Add dream</button>
        <textarea name="dw" maxLength={300} placeholder="Why it matters to me (optional)" aria-label="Why it matters" />
      </form>
      <div className="cards">
        {d.dreams.map((x, i) => {
          const st = d.steps.filter((s) => s.dream === x.id), dn = st.filter((s) => s.done).length, c = cat(x.cat);
          return (
            <article key={x.id} className={"card" + (x.won ? " won" : "")} style={{ ["--cc" as string]: c.color, ["--r" as string]: [-1.2, 0.8, -0.4, 1.1][i % 4] + "deg" }}>
              <span className="tag">{c.label}</span><h3>{x.title}</h3>{x.why && <p>{x.why}</p>}
              <div className="bar"><i style={{ width: (st.length ? (dn / st.length) * 100 : 0) + "%" }} /></div>
              <div className="crow"><span>{st.length ? `${dn}/${st.length} steps` : "No steps yet"}</span>
                <span style={{ display: "flex", gap: 6 }}>
                  <button onClick={() => up((y) => { const z = y.dreams.find((q) => q.id === x.id)!; z.won = !z.won; return y; })}>{x.won ? "Undo" : "Achieved"}</button>
                  <button aria-label="Delete dream" onClick={() => { let old: JournalData | null = null; up((y) => { old = structuredClone(y); y.dreams = y.dreams.filter((q) => q.id !== x.id); return y; }); say("Dream removed", () => old && up(() => old!)); }}>Delete</button>
                </span></div>
            </article>
          );
        })}
        {!d.dreams.length && <div className="empty"><Sticker s={t.stickers[0]} />{t.copy.emptyDreams}</div>}
      </div>
    </div>
  );
}
