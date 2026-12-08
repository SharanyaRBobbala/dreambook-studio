# Dreambook Studio

A website where anyone can make their own goal journal. They choose what they love (flowers, makeup, race cars,
space, football…), their colours and their lettering, then **Claude designs the whole journal**: it draws custom
SVG stickers, builds a readable colour palette, writes quotes and sticker messages, names a themed streak and its
badges, and turns their goals into starter dreams and daily habits. Each journal is locked with the owner's
passcode and encrypted in their browser.

**Stack:** Next.js 14 (App Router) · TypeScript · Anthropic Claude API (tool calling with JSON schemas) · Zod ·
DOMPurify · Web Crypto (PBKDF2 + AES-GCM) · deploys on Vercel.

---

## Run it on your computer

```bash
npm install
cp .env.example .env.local     # paste your ANTHROPIC_API_KEY (or leave empty for demo mode)
npm run dev                    # open http://localhost:3000
```

With no API key the site runs in **demo mode**: it still works end to end using three hand-drawn sticker packs
(flowers & cafe, glam/makeup, speed/space), picked from what the person says they love.

## Put it online (Vercel, free tier)

1. Push this folder to a new GitHub repo.
2. Go to vercel.com → **Add New → Project** → import the repo. Vercel detects Next.js automatically.
3. In **Settings → Environment Variables** add:
   - `ANTHROPIC_API_KEY` (from console.anthropic.com)
   - `NEXT_PUBLIC_SITE_URL` = your live address, e.g. `https://dreambook-studio.vercel.app`
   - optional `ANTHROPIC_MODEL` (sticker artist, default `claude-sonnet-5-5`) and `STYLE_MODEL` (default `claude-haiku-5-5`)
4. Click **Deploy**, then redeploy once after setting `NEXT_PUBLIC_SITE_URL` so the sitemap uses it.

Set a monthly spend limit in the Anthropic console: every journal someone generates costs a few cents.

## Get found on Google and Bing

The site already serves what search engines need: `/sitemap.xml`, `/robots.txt` (keeps `/api` out of search),
a title, description and canonical link, and a share-preview image at `/opengraph-image`.

1. **Google Search Console** (search.google.com/search-console) → Add property → **URL prefix** → your address.
   Choose the **HTML tag** method, copy only the `content="…"` value into the Vercel variable
   `GOOGLE_SITE_VERIFICATION`, redeploy, then click **Verify**.
   (If you use your own domain, the **Domain** property with a DNS record works too.)
2. In Search Console → **Sitemaps** → submit `sitemap.xml`.
3. **URL Inspection** → paste your home page → **Request indexing**.
4. **Bing Webmaster Tools** (bing.com/webmasters) → sign in → **Import from Google Search Console**
   (one click, also covers DuckDuckGo and Yahoo, which use Bing's index).
5. Help people find it: a custom domain (about $10/year, add it in Vercel → Settings → Domains), links from your
   GitHub README, LinkedIn and portfolio, and sharing the link. New sites usually appear in search within a few days
   to a few weeks; Search Console shows the progress.

---

## How it works

```
Browser (Create page) ──POST /api/generate──▶ Next.js route (server)
                                              ├─ validate input (Zod)
                                              ├─ rate limit per visitor
                                              ├─ Claude call A (style)   ┐ run in parallel
                                              ├─ Claude call B (stickers)┘
                                              ├─ validate output (Zod), retry once with the errors
                                              ├─ sanitize SVG + fix unreadable colours
                                              └─ return one Theme JSON
Browser ◀── Theme ── preview, tweak colours, set passcode ── encrypt ── localStorage
```

### Files worth knowing (and how to explain them in an interview)

| File | What it does | Why it's built that way |
|---|---|---|
| `lib/theme.ts` | One Zod schema for the whole theme | The same schema becomes the JSON schema Claude must follow, the runtime validator for its answer, and the TypeScript type. One source of truth, no drift. |
| `lib/generate.ts` | The GenAI core | Two tool-calling requests in `Promise.all`: a fast model for words/colours, a stronger one for drawing. Parallel calls keep the route under the 60-second serverless limit. `tool_choice` forces structured output; if validation fails we send the errors back once ("self-repair") before falling back to demo mode. |
| `lib/sanitize.ts` | Cleans AI-written SVG | Model output is untrusted input. DOMPurify keeps only drawing tags and attributes (no `<script>`, event handlers, `<use>`, links or external images), external `url()`s are removed, and gradient ids get a per-sticker prefix so stickers never clash. It runs on the server **and** again in the browser. |
| `lib/palette.ts` | Colour maths | Uses the WCAG contrast formula to check the AI's colours and quietly fixes any text that would be hard to read. Also builds a full palette from up to 5 picked colours. |
| `app/api/generate/route.ts` | The only server endpoint | Keeps the API key on the server, validates input, and rate-limits (in memory; swap for Upstash Redis when traffic grows, since serverless instances don't share memory). |
| `lib/vault.ts` | Passcode lock | PBKDF2 (250k iterations) turns the passcode into an AES-GCM key; only ciphertext is stored. A wrong passcode simply fails to decrypt. Nobody else, including the site owner, can read a journal. |
| `components/Stickers.tsx` | Talking stickers | Tap → CSS animation + sparkle burst + speech bubble. Messages come from a shuffled "deck" so they don't repeat until all are used; liked lines are added twice so they come back more often. A random on-screen sticker talks every 20 seconds. |
| `components/Create.tsx` | The design wizard | Live cover preview while you choose; after generation, everything is editable (title, every colour, which starter goals to keep). |
| `components/Journal.tsx` | The journal itself | Dreams with progress, a daily habit calendar with a themed streak (stages use the AI's stickers), 8 milestone badges, a 13-month checklist, interests, rotating quotes with likes, auto-save, auto-lock after 15 idle minutes and a midnight day rollover. |

### Talking points

- **Structured output, not free text**: the model fills a schema through tool calling, and the server validates it.
- **Defence in depth**: input validation → output validation → SVG sanitizing → colour-contrast repair → sanitizing again on render.
- **Graceful degradation**: no key, a timeout or bad output all fall back to a complete demo journal instead of an error page.
- **Privacy by design**: the server never sees journal contents; encryption happens in the browser.
- **Latency budget**: two smaller parallel calls instead of one huge one.

## Ideas for version 2

- Accounts + cloud sync (Supabase or Firebase) so a journal follows you across devices (encrypt before upload).
- Keepsake PDF export of the year (jsPDF), and a shareable read-only cover card.
- A "redraw this sticker" button that re-prompts for just one sticker.
- Cache themes by prompt hash to save API cost, and a shared rate limiter (Upstash).
- Tests: unit tests for `cleanSvg` and `repairPalette`, a Playwright test of the create → lock → unlock flow.
