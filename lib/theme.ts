// The "theme" is everything the AI designs for one person's journal.
// We describe it once with zod and use that single schema for three jobs:
//   1. the JSON schema we hand to Claude (so it answers in this exact shape),
//   2. validating what Claude sends back (never trust model output blindly),
//   3. the TypeScript type the rest of the app uses.
import { z } from "zod";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "6-digit hex colour like #ffb3d9");

export const ANIMS = ["spin", "bounce", "sway", "jump", "shake", "wiggle"] as const;
export const FONTS = ["playful", "elegant", "bold", "handwritten", "clean"] as const;

export const StickerSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,24}$/).describe("short kebab-case id, e.g. race-car"),
  name: z.string().max(30).describe("what it is, e.g. Race car"),
  viewBox: z.string().regex(/^0 0 \d{2,3} \d{2,3}$/).describe('usually "0 0 64 64"'),
  svg: z.string().max(6000).describe("inner SVG markup only (no <svg> wrapper): path, circle, ellipse, rect, polygon, line, g, linearGradient"),
  anim: z.enum(ANIMS).describe("how it moves when tapped"),
  messages: z.array(z.string().max(70)).min(3).max(6).describe("short cute lines the sticker says when tapped"),
});

export const ThemeSchema = z.object({
  title: z.string().max(40).describe("journal title, e.g. Sharru's Dream Book"),
  tagline: z.string().max(60).describe("tiny subtitle for the cover"),
  font: z.enum(FONTS),
  palette: z.object({
    bg: hex.describe("page background"),
    paper: hex.describe("card/paper colour, light in light themes"),
    ink: hex.describe("main text colour, high contrast on paper"),
    muted: hex.describe("secondary text, still readable on paper"),
    accent: hex.describe("buttons and highlights; white text must be readable on it"),
    soft: hex.describe("soft tint of accent for chips/tabs"),
    line: hex.describe("borders"),
    cover: z.array(hex).length(5).describe("5 colours blended across the cover, top to bottom"),
    coverInk: hex.describe("title colour on the cover, readable on cover colours"),
  }),
  stickers: z.array(StickerSchema).min(6).max(10),
  quotes: z.array(z.string().max(70)).min(15).max(30).describe("short motivational quotes in the person's vibe; may use {n} for their name"),
  streak: z.object({
    name: z.string().max(24).describe("themed name, e.g. bloom streak, nitro streak"),
    stages: z.array(z.object({ days: z.number().int().min(0).max(60), stickerId: z.string() })).length(4)
      .describe("4 growth stages at 0, 7, 14, 21 days, each pointing to a sticker id"),
  }),
  badges: z.array(z.object({ days: z.number().int(), name: z.string().max(24), stickerIds: z.array(z.string()).min(1).max(4) })).length(8)
    .describe("milestones at 3,7,14,21,30,50,100,365 days with themed names"),
  categories: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]{2,20}$/), label: z.string().max(24), color: hex })).min(5).max(8)
    .describe("dream categories with pastel/light card colours (dark text sits on them)"),
  starterDreams: z.array(z.object({ title: z.string().max(90), why: z.string().max(200), category: z.string() })).max(6),
  starterHabits: z.array(z.string().max(60)).max(6),
  copy: z.object({
    perfectDay: z.string().max(80),
    emptyDreams: z.string().max(100),
    emptyHabits: z.string().max(100),
  }).describe("little themed messages used around the app"),
});

export type Theme = z.infer<typeof ThemeSchema>;
export type Sticker = z.infer<typeof StickerSchema>;

// What the person fills in on the create page.
export const RequestSchema = z.object({
  name: z.string().trim().min(1).max(30),
  loves: z.array(z.string().max(24)).max(8),
  vibe: z.string().max(200).default(""),
  colors: z.array(hex).max(5).default([]),
  goals: z.string().max(500).default(""),
  font: z.enum(FONTS).default("playful"),
});
export type ThemeRequest = z.infer<typeof RequestSchema>;

export const LOVES = [
  "Flowers", "Makeup", "Skincare", "Fashion", "Coffee & boba", "Cars", "Bikes", "Space", "Football", "Cricket",
  "Gaming", "Anime", "Music", "Books", "Pets", "Ocean", "Travel", "Dinosaurs", "Art", "Fitness", "Cooking", "Nature",
];

export const PRESET_PALETTES: { name: string; colors: string[] }[] = [
  { name: "Pastel rainbow", colors: ["#ffd1e6", "#e6d4ff", "#cfe5ff", "#d4f2cf", "#ffe0bf"] },
  { name: "Barbie pink", colors: ["#ff5fb0", "#e0218a", "#ffd6e9", "#fff0f7", "#b80f6c"] },
  { name: "Midnight neon", colors: ["#0f1030", "#2b1b66", "#00e5ff", "#ff2bd6", "#c6ff00"] },
  { name: "Ocean breeze", colors: ["#0b4f8a", "#3fa7d6", "#a7e3f0", "#f4fbff", "#ffd166"] },
  { name: "Forest calm", colors: ["#1f4d3a", "#4f8a5b", "#cfe8c4", "#f6f1e3", "#e0a96d"] },
  { name: "Sunset", colors: ["#ff6b6b", "#ff9f43", "#feca57", "#ffeaa7", "#6c3483"] },
  { name: "Race day", colors: ["#111111", "#e10600", "#ffffff", "#ffd400", "#3a3a3a"] },
];

// Fonts we load from Google Fonts, keyed by the style the person picks.
export const FONT_FAMILY: Record<(typeof FONTS)[number], string> = {
  playful: "'Pacifico', cursive",
  elegant: "'Playfair Display', serif",
  bold: "'Bungee', sans-serif",
  handwritten: "'Caveat', cursive",
  clean: "'Quicksand', sans-serif",
};
