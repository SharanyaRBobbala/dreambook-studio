// Each journal is locked with the owner's passcode using the browser's built-in
// Web Crypto: PBKDF2 turns the passcode into an AES-GCM key, and only the
// encrypted bytes are saved. Nobody (not even the website) can read them.
import type { Theme } from "./theme";

export type Dream = { id: string; title: string; why: string; cat: string; won: boolean };
export type Step = { id: string; text: string; dream: string; m: number; done: boolean };
export type Habit = { id: string; name: string; dream: string };
export type JournalData = {
  v: 1;
  start: { y: number; m: number }; // first month of the journal's 13-month run
  dreams: Dream[];
  interests: { id: string; name: string; note: string }[];
  steps: Step[];
  habits: Habit[];
  days: Record<string, string[]>; // "2026-12-08" -> habit ids done that day
  favs: string[];
};
export type PublicTheme = Omit<Theme, "starterDreams" | "starterHabits">;
export type SavedJournal = {
  id: string; createdAt: number; coverName: string; theme: PublicTheme;
  salt: string; iv: string; ct: string;
};

const TE = new TextEncoder(), TD = new TextDecoder();
const b64 = (u: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function deriveKey(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", TE.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: 250_000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

export async function seal(data: JournalData, key: CryptoKey, salt: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, TE.encode(JSON.stringify(data)));
  return { salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

/** Throws if the passcode is wrong (AES-GCM refuses to decrypt). */
export async function unseal(j: SavedJournal, pass: string) {
  const salt = unb64(j.salt);
  const key = await deriveKey(pass, salt);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(j.iv) as BufferSource }, key, unb64(j.ct) as BufferSource);
  return { key, salt, data: JSON.parse(TD.decode(pt)) as JournalData };
}

// ---- this-device storage ----
const KEY = "journal-maker:v1";
export function loadAll(): SavedJournal[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}
export function saveOne(j: SavedJournal) {
  const all = loadAll().filter((x) => x.id !== j.id);
  localStorage.setItem(KEY, JSON.stringify([j, ...all]));
}
export function removeOne(id: string) {
  localStorage.setItem(KEY, JSON.stringify(loadAll().filter((x) => x.id !== id)));
}
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
