// src/game/chars/palette.js — every ramp the pixel characters are painted with (no DOM, so Node can count the budget).
// A level adds the ramps of the cast it shows to its own palette: `charRamps('snow', 'dwarfs', ...)`.
// A figure paints a part at its ramp's MID step (index 2 of five or six, index 1 of four) and shades ±1 from it, so
// every ramp below is written dark → light with the material's own colour at that mid step.
import { rampFrom } from '../../../engine/pixelcore.js';

export const INK = 0x0b0a10;                 // outline and eye of every figure

// ── skin (six steps: the face patch is painted one step above the head) ───────────────────────────────────
export const SKIN_FAIR = rampFrom([0x6a3630, 0xa8685a, 0xdca08c, 0xf4c8b4, 0xfce0d0, 0xfff2e8], 6);   // Snow White
export const SKIN_ROSY = rampFrom([0x5a2a22, 0x9c5440, 0xd08060, 0xe8a884, 0xf8ccac, 0xffe4cc], 6);   // the dwarfs
export const SKIN_TAN = rampFrom([0x3a2016, 0x74482e, 0xa87048, 0xcc9468, 0xe8bc90, 0xf8dcbc], 6);    // hunter, guards
export const SKIN_PALE = rampFrom([0x2a2634, 0x5c5468, 0x9c94a8, 0xc4bccc, 0xe4e0ec, 0xf8f6fc], 6);   // the queen
export const NOSE_RED = rampFrom([0x4a1210, 0xa02c1c, 0xd8583c, 0xf08a68], 4);                         // Sneezy's nose

// ── Snow White ───────────────────────────────────────────────────────────────────────────────────────────
export const IVORY = rampFrom([0x4a4852, 0x8c8a94, 0xcfcac8, 0xe8e4dc, 0xf8f4ec, 0xfffcf4], 6);
export const BODICE = rampFrom([0x0e1230, 0x1c2a5c, 0x2c4690, 0x4468b8, 0x6a90d8, 0x9cb8f0], 6);
export const CLOAK_BLUE = rampFrom([0x1c2634, 0x3a4c62, 0x5c7088, 0x8098b0, 0xa8bccc, 0xd0dce8], 6);
export const HAIR_BLACK = rampFrom([0x07060a, 0x16121c, 0x2c2434, 0x4c4050], 4);
export const RIBBON_RED = rampFrom([0x4a0a12, 0x8a1420, 0xc8282c, 0xec4c44, 0xf88070], 5);
export const SHOE_DARK = rampFrom([0x0c0a0e, 0x2a2026, 0x4a3a40], 3);

// ── the seven dwarfs: one hat colour each (the prince's sash reuses it) ──────────────────────────────────
export const HAT_TEAL = rampFrom([0x0a2420, 0x1a5a4c, 0x2a8a70, 0x4cb090, 0x80d0b0], 5);      // Doc
export const HAT_RED = rampFrom([0x3a0c10, 0x7a1818, 0xbc3024, 0xe8583c, 0xf88868], 5);       // Grumpy
export const HAT_ORANGE = rampFrom([0x3a1c08, 0x8a4410, 0xd87c1c, 0xf4a840, 0xfcc870], 5);    // Happy
export const HAT_LAVENDER = rampFrom([0x1c1c3c, 0x44448a, 0x7c7cc4, 0xa8a8e0, 0xd0d0f4], 5);  // Sleepy
export const HAT_GREEN = rampFrom([0x10240e, 0x2a5418, 0x54882c, 0x84b44c, 0xb0d878], 5);     // Bashful
export const HAT_MUSTARD = rampFrom([0x33280a, 0x7a6010, 0xc89c1c, 0xecc848, 0xf8e078], 5);   // Sneezy
export const HAT_PURPLE = rampFrom([0x1e1030, 0x482270, 0x7c44ac, 0xa870d8, 0xcc9cf0], 5);    // Dopey

export const BEARD_WHITE = rampFrom([0x4a4a56, 0x8c8c98, 0xd0d0d8, 0xf0f0f4, 0xffffff], 5);
export const BEARD_BLACK = rampFrom([0x0a0a0e, 0x1c1c24, 0x383842, 0x5a5a68], 4);
export const BEARD_AUBURN = rampFrom([0x2a100a, 0x6e2c12, 0xb04c1c, 0xd87c34, 0xf0a860], 5);
export const BEARD_GREY = rampFrom([0x2a2a34, 0x5c5c68, 0x9494a0, 0xbcbcc8, 0xdcdce4], 5);
export const BEARD_BROWN = rampFrom([0x1e120c, 0x4c2c18, 0x845428, 0xb07c44, 0xd0a068], 5);

export const TUNIC_BROWN = rampFrom([0x1a120e, 0x4a3420, 0x7c5a34, 0xac8450, 0xd8b478], 5);   // Doc
export const TUNIC_SLATE = rampFrom([0x10141c, 0x283040, 0x44506a, 0x68788c, 0x90a0b4], 5);   // Grumpy
export const TUNIC_WHEAT = rampFrom([0x2a200e, 0x6c5420, 0xa88c38, 0xd8bc60, 0xf0d890], 5);   // Happy
export const TUNIC_DUSK = rampFrom([0x161a26, 0x36405a, 0x586888, 0x8090ac, 0xa8b8d0], 5);    // Sleepy
export const TUNIC_MOSS = rampFrom([0x141c12, 0x344428, 0x586c3c, 0x849460, 0xb0c088], 5);    // Bashful
export const TUNIC_RUST = rampFrom([0x2a120c, 0x6c3018, 0xa8502c, 0xd47c48, 0xf0a070], 5);    // Sneezy
export const TUNIC_LILAC = rampFrom([0x1e1a2a, 0x464060, 0x746c98, 0xa09cc4, 0xc8c4e4], 5);   // Dopey
export const TROUSER = rampFrom([0x100e12, 0x2c262c, 0x4c4448], 3);
export const BOOT = rampFrom([0x0a080a, 0x1e1818, 0x3a2e2a], 3);
export const HANDKERCHIEF = rampFrom([0x16305a, 0x3c6cb0, 0x7ca8e0, 0xc4dcf8], 4);            // Sneezy's

// ── castle folk ─────────────────────────────────────────────────────────────────────────────────────────
export const STEEL = rampFrom([0x14161c, 0x3a404c, 0x6c7484, 0xa0a8b8, 0xd8dce8], 5);
export const TABARD_RED = rampFrom([0x2a0a10, 0x6a1620, 0xa82c30, 0xd85848, 0xf08868], 5);
export const CHAIN = rampFrom([0x181a20, 0x40444e, 0x70747e, 0xa4a8b0], 4);
export const LEATHER = rampFrom([0x140e0a, 0x3c2616, 0x6c4424, 0x9c6c3c], 4);
export const WOOD_SHAFT = rampFrom([0x1a120c, 0x4c3420, 0x7c5a34], 3);
export const HUNT_GREEN = rampFrom([0x0c1a12, 0x1c3c24, 0x2c5c34, 0x4c8048, 0x78a868], 5);
export const FUR = rampFrom([0x1c140e, 0x4c3a26, 0x84684a, 0xb89c78], 4);
export const NIGHT_BLACK = rampFrom([0x07070a, 0x14141c, 0x24242e, 0x3c3c4a], 4);             // the assassin
export const GOWN_VIOLET = rampFrom([0x140e24, 0x2a1c4a, 0x4a3080, 0x6c4cb0, 0x9478d8], 5);   // the queen
export const CROWN_IRON = rampFrom([0x1c1c24, 0x4c4c5c, 0x8c8c9c, 0xc8c8d4], 4);
export const CLOAK_WHITE = rampFrom([0x4a4c58, 0x8c8e9c, 0xcfd0d8, 0xeeeef2, 0xffffff], 5);   // the prince
export const TUNIC_NAVY = rampFrom([0x0a1024, 0x14224a, 0x20387c, 0x3458ac, 0x5878d0], 5);
export const GOLD = rampFrom([0x3a2a08, 0x9a7418, 0xe0b030, 0xfce080], 4);

// ── the three visitors of level 4 ───────────────────────────────────────────────────────────────────────
export const SHAWL_PATCH = rampFrom([0x2a2218, 0x5c4c34, 0x8c7854, 0xb8a480], 4);   // the berry granny
export const APRON = rampFrom([0x3a3a40, 0x8c8c90, 0xc8c8c8, 0xf0f0ec], 4);
export const SILK_MAUVE = rampFrom([0x241828, 0x543c5c, 0x8c6c94, 0xc4a4c8], 4);    // the silk witch
export const RAG_GREY = rampFrom([0x141416, 0x38383e, 0x606068, 0x8c8c94], 4);      // the apple witch
export const BERRY = rampFrom([0x1c0a2a, 0x4c1c6c, 0x8c3ca8, 0xc070d8], 4);
export const APPLE_SKIN = rampFrom([0x3a0a0c, 0x8a1c1c, 0xcc3a2c, 0xe86a50], 4);
export const PASTRY = rampFrom([0x5a2030, 0xb04a5c, 0xe88a9c, 0xfcc8cc], 4);         // the silk witch's tray

// ── beasts and the dragon ───────────────────────────────────────────────────────────────────────────────
export const WOLF_GREY = rampFrom([0x101014, 0x2c2c36, 0x50505e, 0x7c7c8c, 0xa8a8b4], 5);
export const CROW = rampFrom([0x050508, 0x101016, 0x1c1c26], 3);
export const DEER = rampFrom([0x1c120c, 0x3c2414, 0x6c4424, 0x9c6c3c, 0xc09058], 5);
export const BOAR = rampFrom([0x140e0c, 0x2c1e18, 0x4c382c, 0x745848, 0x9c7c68], 5);
export const DRAGON_BLACK = rampFrom([0x06060a, 0x12121c, 0x20202e, 0x34344a, 0x50506c], 5);
export const DRAGON_WING = rampFrom([0x0c0810, 0x1c1220, 0x301c38, 0x4a2c50], 4);
export const DRAGON_BELLY = rampFrom([0x1a1418, 0x3c2c30, 0x6c4c4c, 0x9c6c64], 4);
export const HORN = rampFrom([0x1c1a16, 0x4c4638, 0x8c8468, 0xc8c0a0], 4);
export const FIRE_GREEN = rampFrom([0x0a2a14, 0x1c6a2c, 0x3cb04c, 0x8cf07c, 0xe0ffd0], 5);
export const DARK_SERVANT = rampFrom([0x08060c, 0x16121e, 0x261e34, 0x3c3050], 4);   // the corrupted castle guards

/** Which ramps a cast member needs: `charRamps('snow', 'dwarfs')` → the arrays to hand to buildPalette. */
const SETS = {
  snow: [SKIN_FAIR, IVORY, BODICE, CLOAK_BLUE, HAIR_BLACK, RIBBON_RED, SHOE_DARK],
  dwarfs: [SKIN_ROSY, NOSE_RED, HAT_TEAL, HAT_RED, HAT_ORANGE, HAT_LAVENDER, HAT_GREEN, HAT_MUSTARD, HAT_PURPLE,
    BEARD_WHITE, BEARD_BLACK, BEARD_AUBURN, BEARD_GREY, BEARD_BROWN, TUNIC_BROWN, TUNIC_SLATE, TUNIC_WHEAT,
    TUNIC_DUSK, TUNIC_MOSS, TUNIC_RUST, TUNIC_LILAC, TROUSER, BOOT, HANDKERCHIEF],
  guard: [SKIN_TAN, STEEL, TABARD_RED, CHAIN, LEATHER, WOOD_SHAFT],
  hunter: [SKIN_TAN, HUNT_GREEN, FUR, BEARD_BROWN, LEATHER, BOOT, WOOD_SHAFT],
  queen: [SKIN_PALE, GOWN_VIOLET, CROWN_IRON, HAIR_BLACK],
  prince: [SKIN_FAIR, CLOAK_WHITE, TUNIC_NAVY, GOLD, HAIR_BLACK, BEARD_AUBURN, BEARD_BROWN, BEARD_GREY, BEARD_WHITE,
    HAT_TEAL, HAT_RED, HAT_ORANGE, HAT_LAVENDER, HAT_GREEN, HAT_MUSTARD, HAT_PURPLE, TROUSER, BOOT, STEEL],
  grannies: [SKIN_ROSY, SKIN_FAIR, SHAWL_PATCH, APRON, SILK_MAUVE, RAG_GREY, BERRY, APPLE_SKIN, PASTRY, BEARD_WHITE, LEATHER, WOOD_SHAFT, BOOT, TROUSER],
  assassin: [SKIN_TAN, NIGHT_BLACK, LEATHER, STEEL, WOOD_SHAFT],
  servant: [DARK_SERVANT, CROWN_IRON, FIRE_GREEN],
  wolf: [WOLF_GREY, CROW],
  deer: [DEER],
  boar: [BOAR],
  dragon: [DRAGON_BLACK, DRAGON_WING, DRAGON_BELLY, HORN, FIRE_GREEN, SKIN_PALE],
};

export function charRamps(...ids) {
  const out = [];
  for (const id of ids) { const s = SETS[id]; if (!s) throw new Error(`charRamps: unknown cast "${id}"`); for (const r of s) out.push(r); }
  return out;
}
