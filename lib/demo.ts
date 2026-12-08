// Demo mode: when no ANTHROPIC_API_KEY is set (or the AI call fails), we still
// build a complete journal from hand-drawn sticker packs, so the site always works.
import flowers from "./packs/flowers.json";
import speed from "./packs/speed.json";
import glam from "./packs/glam.json";
import type { Theme, ThemeRequest, Sticker } from "./theme";
import { paletteFromColors } from "./palette";

const SPEEDY = /\b(cars?|bikes?|space|rockets?|rac(e|ing)|football|cricket|gaming|dinosaurs?|fitness|sports?|speed|neon)\b/i;
const GLAM = /\b(makeup|skincare|fashion|glam|beauty|nails?|pearls?)\b/i;

const QUOTES = [
  "Just do it.", "Easy. Go for it.", "Dream it. Do it.", "Discipline, for your own sake.", "Small steps still count.",
  "Show up for yourself today.", "Done is better than perfect.", "Future you is cheering for you.", "Make yourself proud.",
  "Start where you are.", "Progress, not pressure.", "Today counts.", "Rest, then rise again.", "Do it scared.",
  "You've got this, {n}.", "Tiny habits, big life.", "Win the morning, win the day.", "Be stubborn about your goals.",
  "Your only competition is yesterday's you.", "Consistency beats intensity.",
];

export function demoTheme(req: ThemeRequest): Theme {
  const text = req.loves.join(" ") + " " + req.vibe;
  const fast = SPEEDY.test(text) && !GLAM.test(text);
  const glamOn = GLAM.test(text);
  const fl = flowers.filter((s) => s.id !== "tulip-yellow");
  const pack = (fast ? speed : glamOn ? [fl[0], fl[3], fl[4], fl[2], ...glam, fl[8], fl[9]] : fl) as Sticker[];
  const palette = paletteFromColors(req.colors.length ? req.colors : fast ? ["#0f1030", "#2b1b66", "#00b4d8", "#ff2bd6", "#ffd400"] : []);
  const st = fast ? ["flag", "race-car", "rocket", "trophy"] : ["sun", "tulip", "lily-purple", "sunflower"];

  // Turn "get fit, learn guitar and travel" into separate starter dreams.
  const goals = req.goals.split(/\n|,|;|\band\b/i).map((g) => g.trim()).filter((g) => g.length > 2).slice(0, 5);

  return {
    title: `${req.name}'s Dream Book`,
    tagline: fast ? "goals · grind · a year of wins" : "dreams · interests · a year of little steps",
    font: req.font,
    palette,
    stickers: pack,
    quotes: QUOTES,
    streak: { name: fast ? "nitro streak" : "bloom streak", stages: st.map((id, i) => ({ days: [0, 7, 14, 21][i], stickerId: id })) },
    badges: [3, 7, 14, 21, 30, 50, 100, 365].map((days, i) => ({
      days,
      name: (fast
        ? ["Warm up", "First lap", "Turbo", "Podium", "Champion", "Legend", "Hall of fame", "Unstoppable"]
        : ["Little sprout", "Tulip", "Lily", "Sunflower", "Bouquet", "Garden", "Flower queen", "Forever bloom"])[i],
      stickerIds: [pack[i % pack.length].id],
    })),
    categories: [
      { id: "career", label: "Career & study", color: "#ffb3d9" }, { id: "health", label: "Health & glow up", color: "#ffd3ad" },
      { id: "travel", label: "Travel", color: "#bfe6ff" }, { id: "people", label: "Family & friends", color: "#ffc4c4" },
      { id: "money", label: "Money", color: "#c9f0c4" }, { id: "learn", label: "Learning & skills", color: "#e2cfff" },
      { id: "fun", label: "Fun & hobbies", color: "#fff0a3" },
    ],
    starterDreams: goals.map((g) => ({ title: g[0].toUpperCase() + g.slice(1), why: "", category: "career" })),
    starterHabits: fast ? ["Train or move for 30 minutes", "Deep work for 1 hour", "Sleep before midnight"]
      : ["Study for 1 hour", "Skincare routine", "Drink 8 glasses of water"],
    copy: {
      perfectDay: fast ? "Perfect day! You crossed the finish line." : "Perfect day! A new flower bloomed.",
      emptyDreams: "No dreams yet. Write the first one up there, big or tiny, it counts.",
      emptyHabits: "Add the little things you'll do every day, then tick them off here.",
    },
  };
}
