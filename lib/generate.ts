// The GenAI core. We ask Claude for two things IN PARALLEL so the whole request
// stays fast enough for a serverless function:
//   A) "style": title, colours, quotes, badge names, starter dreams & habits
//   B) "stickers": 8 hand-drawn SVG stickers that match the person's theme
// Each call uses tool-calling with a JSON schema, so Claude must answer in a
// shape we can validate. Then we sanitize and stitch both halves together.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { ThemeSchema, StickerSchema, FONTS, type Theme, type ThemeRequest } from "./theme";
import { cleanSvg, cleanText } from "./sanitize";
import { repairPalette } from "./palette";
import { demoTheme } from "./demo";

const StylePart = ThemeSchema.pick({
  title: true, tagline: true, font: true, palette: true, quotes: true, categories: true,
  starterDreams: true, starterHabits: true, copy: true,
}).extend({
  streakName: z.string().max(24).describe("themed streak name, e.g. bloom streak, nitro streak"),
  badgeNames: z.array(z.string().max(24)).length(8).describe("names for 3,7,14,21,30,50,100,365-day badges, small to epic"),
});
const StickerPart = z.object({
  stickers: z.array(StickerSchema).min(6).max(8)
    .describe("8 stickers. The FIRST FOUR are streak growth stages from smallest to most epic (e.g. seed, bud, flower, bouquet)"),
});

const BRIEF = (r: ThemeRequest) => `Person's name: ${r.name}
Things they love: ${r.loves.join(", ") || "not given"}
Their vibe in their words: ${r.vibe || "not given"}
Colours they picked: ${r.colors.join(", ") || "let you choose"}
Font style they want: ${r.font}
What they want this year: ${r.goals || "not given"}`;

const STYLE_SYSTEM = `You design personal goal journals. Given a person's tastes, return a cohesive theme.
Rules: colours are 6-digit hex. If they picked colours, build the palette from them. Text must be readable:
ink on paper at least 7:1 contrast, white on accent at least 4.5:1, coverInk readable on all cover colours.
Category colours are light pastels because dark text sits on them. Quotes are short (under 10 words), original,
upbeat, and match their interests (racing words for car lovers, glow words for makeup lovers). Never copy song
lyrics, brand slogans other than very common phrases, or characters from films/games. Starter dreams come from
what they want this year; habits are small daily actions that move those dreams forward. font must be ${FONTS.join("/")}.`;

const STICKER_SYSTEM = `You are a sticker illustrator who draws in SVG. Draw cute, flat, kawaii-style stickers
that match the person's interests. Each sticker: inner SVG markup only (no <svg> tag), using only path, circle,
ellipse, rect, polygon, line, g and simple gradients. Use the viewBox you declare (usually 0 0 64 64), keep it
under 1500 characters, bold friendly shapes, soft colours with a darker outline or shadow so it reads on any
background. No text, no images, no <use>, no scripts, no copyrighted characters, logos or real brands.
Each sticker gets 3-5 short, sweet, motivating messages it "says" when tapped (may use {n} for their name),
and an animation that suits it (spin for suns/wheels, sway for plants, jump for people/rockets...).`;

async function askTool<T extends z.ZodTypeAny>(client: Anthropic, model: string, system: string, brief: string,
  schema: T, toolName: string, maxTokens: number): Promise<z.infer<T>> {
  const { $schema, ...inputSchema } = z.toJSONSchema(schema) as Record<string, unknown>;
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.messages.create({
      model,
      max_tokens: maxTokens,
      system,
      tools: [{ name: toolName, description: "Return the result", input_schema: inputSchema as Anthropic.Tool.InputSchema }],
      tool_choice: { type: "tool", name: toolName },
      messages: [{
        role: "user",
        content: brief + (lastError ? `\n\nYour last answer failed validation, fix these: ${lastError}` : ""),
      }],
    });
    const call = res.content.find((b) => b.type === "tool_use");
    const parsed = schema.safeParse(call && "input" in call ? call.input : null);
    if (parsed.success) return parsed.data;
    lastError = parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  }
  throw new Error("model output failed validation: " + lastError);
}

export async function generateTheme(req: ThemeRequest): Promise<{ theme: Theme; mode: "ai" | "demo"; note?: string }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { theme: demoTheme(req), mode: "demo", note: "No API key set, so a built-in sticker pack was used." };

  const client = new Anthropic({ apiKey: key });
  const styleModel = process.env.STYLE_MODEL || "claude-haiku-5-5";
  const stickerModel = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
  const brief = BRIEF(req);

  try {
    const [style, art] = await Promise.all([
      askTool(client, styleModel, STYLE_SYSTEM, brief, StylePart, "create_theme", 6000),
      askTool(client, stickerModel, STICKER_SYSTEM, brief, StickerPart, "draw_stickers", 14000),
    ]);
    return { theme: assemble(style, art.stickers, req), mode: "ai" };
  } catch (err) {
    console.error("AI generation failed, falling back to demo:", err);
    return { theme: demoTheme(req), mode: "demo", note: "The AI was busy, so a built-in sticker pack was used. Try again in a minute." };
  }
}

export function assemble(style: z.infer<typeof StylePart>, rawStickers: Theme["stickers"], req: ThemeRequest): Theme {
  // sanitize every drawing and drop any that end up empty
  const seen = new Set<string>();
  const stickers = rawStickers
    .map((s, i) => {
      let id = s.id; while (seen.has(id)) id = `${s.id}-${i}`; seen.add(id);
      return { ...s, id, name: cleanText(s.name, 30), svg: cleanSvg(s.svg, `s${i}`), messages: s.messages.map((m) => cleanText(m, 70)) };
    })
    .filter((s) => /<(path|circle|ellipse|rect|polygon)/.test(s.svg));
  if (stickers.length < 4) throw new Error("too few usable stickers");

  const ids = stickers.map((s) => s.id);
  const palette = repairPalette(style.palette);

  const theme: Theme = {
    title: cleanText(style.title, 40) || `${req.name}'s Dream Book`,
    tagline: cleanText(style.tagline, 60),
    font: style.font,
    palette,
    stickers,
    quotes: style.quotes.map((q) => cleanText(q, 70)).filter(Boolean),
    streak: { name: cleanText(style.streakName, 24) || "streak", stages: [0, 7, 14, 21].map((days, i) => ({ days, stickerId: ids[i] })) },
    badges: [3, 7, 14, 21, 30, 50, 100, 365].map((days, i) => ({
      days, name: cleanText(style.badgeNames[i], 24),
      // bigger milestones get more stickers in their badge
      stickerIds: ids.slice(i % ids.length, (i % ids.length) + (i < 4 ? 1 : Math.min(3, i - 2))),
    })),
    categories: style.categories.map((c) => ({ ...c, label: cleanText(c.label, 24) })),
    starterDreams: style.starterDreams.map((d) => ({ title: cleanText(d.title, 90), why: cleanText(d.why, 200), category: d.category })),
    starterHabits: style.starterHabits.map((h) => cleanText(h, 60)),
    copy: { perfectDay: cleanText(style.copy.perfectDay, 80), emptyDreams: cleanText(style.copy.emptyDreams, 100), emptyHabits: cleanText(style.copy.emptyHabits, 100) },
  };
  return ThemeSchema.parse(theme);
}
