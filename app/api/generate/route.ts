// POST /api/generate  ->  { theme, mode, note? }
// The browser never sees the API key: only this server route talks to Claude.
import { NextResponse } from "next/server";
import { RequestSchema } from "@/lib/theme";
import { generateTheme } from "@/lib/generate";

export const runtime = "nodejs";
export const maxDuration = 60; // seconds (Vercel allows up to 60 on the free plan)

// Tiny in-memory rate limit: 6 journals per visitor per 10 minutes.
// Good enough to stop accidental spam; for real traffic use a shared store
// like Upstash Redis, because serverless instances don't share memory.
const hits = new Map<string, number[]>();
const WINDOW = 10 * 60 * 1000, LIMIT = 6;

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) {
    return NextResponse.json({ error: "You've made a lot of journals quickly! Try again in a few minutes." }, { status: 429 });
  }
  hits.set(ip, [...recent, now]);

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please check your answers: " + parsed.error.issues[0]?.message }, { status: 400 });
  }

  const result = await generateTheme(parsed.data);
  return NextResponse.json(result);
}
