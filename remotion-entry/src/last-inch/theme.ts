export const INK = "#07090d";
export const INK_SOFT = "#0d1016";
export const BONE = "#f5efe2";

export const RED = "#d8452f";
export const RED_LIGHT = "#ff7255";
export const RED_DARK = "#8d2218";
export const BLUE = "#2e7fd6";
export const BLUE_LIGHT = "#70b8ff";
export const BLUE_DARK = "#17477f";

export const GOLD = "#ffc247";
export const GOLD_LIGHT = "#ffe9a6";
export const GOLD_DEEP = "#e08a18";
export const GOLD_DARK = "#8c4a0d";

export const FONT_SERIF = "'Linux Libertine Display O', 'C059', 'DejaVu Serif', serif";
export const FONT_EDITORIAL = "'C059', 'Linux Libertine O', 'DejaVu Serif', serif";
export const FONT_SANS = "'Lato', 'DejaVu Sans', sans-serif";
export const FONT_MONO = "'DejaVu Sans Mono', monospace";

export type ShotId =
  | "s01_desert"
  | "s02_map"
  | "s03_pickaxes"
  | "s04_surface_dig"
  | "s05_a_close"
  | "s06_b_abandons"
  | "s07_b_new_hole"
  | "s08_timelapse"
  | "s09_a_hardrock"
  | "s10_b_laughs"
  | "s11_b_leaves"
  | "s12_clang"
  | "s13_a_freeze"
  | "s14_clear_rubble"
  | "s15_gold_light"
  | "s16_cavern"
  | "s17_celebrate"
  | "s18_b_rush"
  | "s19_b_sees_gold"
  | "s20_b_looks_back"
  | "s21_cutaway"
  | "s22_b_realization"
  | "s23_ending"
  | "s24_final_card";

export type ShotDef = {
  id: ShotId;
  n: number;
  start: number;
  duration: number;
  act: number;
  title: string;
  note: string;
};

export const SHOTS: ShotDef[] = [
  { id: "s01_desert", n: 1, start: 0, duration: 84, act: 1, title: "The Desert", note: "Wide magic-hour desert; two tiny figures crest a dune toward a buried secret." },
  { id: "s02_map", n: 2, start: 84, duration: 66, act: 1, title: "The Map", note: "Two-shot over an old map: A points with certainty, B jabs at a different spot." },
  { id: "s03_pickaxes", n: 3, start: 150, duration: 60, act: 1, title: "Pickaxes Up", note: "Low angle: both seize their pickaxes and hoist them; cut on the rise." },
  { id: "s04_surface_dig", n: 4, start: 210, duration: 108, act: 2, title: "One Spot, Two Tempers", note: "Wide lateral truck: A strikes a steady rhythm at one hole; B digs twice, stops, looks around." },
  { id: "s05_a_close", n: 5, start: 318, duration: 72, act: 2, title: "The Steady Rhythm", note: "Close on A's swings; dust and chips fly; B drifts off in the soft background." },
  { id: "s06_b_abandons", n: 6, start: 390, duration: 66, act: 2, title: "Not Here", note: "B tries a second spot, loses interest between swings and shoulders his pick." },
  { id: "s07_b_new_hole", n: 7, start: 456, duration: 54, act: 2, title: "Somewhere Else", note: "B trots to a third spot; A's rhythm never breaks in the background." },
  { id: "s08_timelapse", n: 8, start: 510, duration: 120, act: 2, title: "Time Passes", note: "Time-lapse sky and shadows: one deep crater on the left, a trail of shallow holes on the right." },
  { id: "s09_a_hardrock", n: 9, start: 630, duration: 108, act: 2, title: "Hard Rock", note: "Cross-section of A's shaft: every swing rings off stone; exhaustion sets in; he keeps going." },
  { id: "s10_b_laughs", n: 10, start: 738, duration: 102, act: 2, title: "The Laugh", note: "B looks from his latest shallow hole to A and laughs, pointing; A never looks up." },
  { id: "s11_b_leaves", n: 11, start: 840, duration: 60, act: 2, title: "The Abandoned Hole", note: "One last lazy swing, then B shoulders his pick and walks away from the shallow hole." },
  { id: "s12_clang", n: 12, start: 900, duration: 36, act: 3, title: "Clang", note: "Macro: A's pick tip strikes metal-veined gold; sparks, shockwave, flash." },
  { id: "s13_a_freeze", n: 13, start: 936, duration: 54, act: 3, title: "Frozen", note: "A hangs motionless at the impact, gold light flickering across his face." },
  { id: "s14_clear_rubble", n: 14, start: 990, duration: 66, act: 3, title: "Under the Rubble", note: "A kneels and brushes rocks away; golden light swells through the cracks." },
  { id: "s15_gold_light", n: 15, start: 1056, duration: 60, act: 3, title: "Gold Light", note: "Close-up: golden light bathes A's face as wonder overtakes him." },
  { id: "s16_cavern", n: 16, start: 1116, duration: 60, act: 3, title: "The Deposit", note: "Grand pull-back: A's shaft opens into a vast cavern of gold; he is a small silhouette." },
  { id: "s17_celebrate", n: 17, start: 1176, duration: 84, act: 3, title: "Belief", note: "A freezes, grins, then erupts: pick raised, fist pumping, two exultant jumps." },
  { id: "s18_b_rush", n: 18, start: 1260, duration: 78, act: 4, title: "The Rush", note: "B sprints toward the golden glow, scarf streaming, feet kicking up dust." },
  { id: "s19_b_sees_gold", n: 19, start: 1338, duration: 54, act: 4, title: "He Sees It", note: "B arrives breathless at the rim; gold light floods his face." },
  { id: "s20_b_looks_back", n: 20, start: 1392, duration: 48, act: 4, title: "The Other Hole", note: "B's eyes travel from A's glowing shaft to his own shallow abandoned hole." },
  { id: "s21_cutaway", n: 21, start: 1440, duration: 96, act: 4, title: "The Last Inch", note: "Cutaway: the vein beneath A's cavern dead-ends one thin inch under B's hole." },
  { id: "s22_b_realization", n: 22, start: 1536, duration: 54, act: 4, title: "The Fall", note: "Close-up: B's face breaks; his fingers slacken and the pickaxe drops." },
  { id: "s23_ending", n: 23, start: 1590, duration: 114, act: 5, title: "Two Holes", note: "B sits idle at his hole; A rests beside the gold in the distance; camera pulls away." },
  { id: "s24_final_card", n: 24, start: 1704, duration: 96, act: 5, title: "Final Card", note: "Fade to black; the line: YOU MAY BE CLOSER THAN YOU THINK." },
];

export const TOTAL_FRAMES = 1800;
export const FPS = 30;

export const SHOT_BY_ID = SHOTS.reduce<Record<string, ShotDef>>((acc, shot) => {
  acc[shot.id] = shot;
  return acc;
}, {});
