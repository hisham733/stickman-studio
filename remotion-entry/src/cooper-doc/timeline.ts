export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const TOTAL_FRAMES = 5400;

export type SceneInfo = {
  readonly id: string;
  readonly title: string;
  readonly start: number;
  readonly end: number;
  readonly music: string;
};

export const SCENES: readonly SceneInfo[] = [
  { id: "s1_the_mysterious_passenger", title: "The Mysterious Passenger", start: 0, end: 900, music: "s1_the_mysterious_passenger_suspense.mp3" },
  { id: "s2_the_demand", title: "The Demand", start: 900, end: 1623, music: "s2_the_demand_suspense.mp3" },
  { id: "s3_the_disappearance", title: "The Disappearance", start: 1623, end: 2382, music: "s3_the_disappearance_suspense.mp3" },
  { id: "s4_the_search", title: "The Search", start: 2382, end: 3108, music: "s4_the_search_suspense.mp3" },
  { id: "s5_the_money_in_the_river", title: "The Money in the River", start: 3108, end: 3933, music: "s5_the_money_in_the_river_suspense.mp3" },
  { id: "s6_the_unsolved_mystery", title: "The Unsolved Mystery", start: 3933, end: 5400, music: "s6_the_unsolved_mystery_suspense.mp3" },
];

export type AudioLine = {
  readonly n: number;
  readonly scene: number;
  readonly file: string;
  readonly text: string;
  readonly start: number;
  readonly frames: number;
  readonly marker: boolean;
};

export const AUDIO_LINES: readonly AudioLine[] = [
  // Scene 1 — Airport / boarding (0.0–30.0)
  { n: 1, scene: 0, file: "s1_the_mysterious_passenger_01.mp3", start: 11, frames: 208, marker: false, text: "November 24th, *1971.* A quiet man walked into an airport in *Portland,* Oregon." },
  { n: 2, scene: 0, file: "s1_the_mysterious_passenger_02.mp3", start: 292, frames: 118, marker: false, text: "He bought a one-way ticket to *Seattle.* He called himself Dan *Cooper.*" },
  { n: 3, scene: 0, file: "s1_the_mysterious_passenger_03.mp3", start: 480, frames: 185, marker: false, text: "Nobody knew that this ordinary-looking passenger was about to create one of America's greatest unsolved *mysteries.*" },
  { n: 4, scene: 0, file: "s1_the_mysterious_passenger_04.mp3", start: 752, frames: 93, marker: false, text: "Years later, the world would know him as *D.B. Cooper.*" },
  // Scene 2 — In flight / the note (30.0–54.1)
  { n: 5, scene: 1, file: "s2_the_demand_01.mp3", start: 1090, frames: 86, marker: false, text: "During the flight, Cooper handed a flight attendant a *note.*" },
  { n: 6, scene: 1, file: "s2_the_demand_02.mp3", start: 1206, frames: 84, marker: false, text: "He claimed that he had a bomb inside his *briefcase.*" },
  { n: 7, scene: 1, file: "s2_the_demand_03.mp3", start: 1319, frames: 77, marker: false, text: "The note demanded two hundred thousand *dollars.*" },
  { n: 8, scene: 1, file: "s2_the_demand_04.mp3", start: 1425, frames: 170, marker: false, text: "He demanded four *parachutes* as well. The crew followed his demands, while authorities prepared the *ransom.*" },
  // Scene 3 — Seattle, takeoff and jump (54.1–79.4)
  { n: 9, scene: 2, file: "s3_the_disappearance_01.mp3", start: 1634, frames: 121, marker: false, text: "When the plane landed in Seattle, Cooper received the money and *parachutes.*" },
  { n: 10, scene: 2, file: "s3_the_disappearance_02.mp3", start: 1785, frames: 99, marker: false, text: "He released the passengers, but kept several crew members *aboard.*" },
  { n: 11, scene: 2, file: "s3_the_disappearance_03.mp3", start: 1911, frames: 122, marker: false, text: "The aircraft took off again. Its destination was supposed to be *Mexico City.*" },
  { n: 12, scene: 2, file: "s3_the_disappearance_04.mp3", start: 2060, frames: 115, marker: false, text: "But somewhere during the night, Cooper vanished from the aircraft with the ransom *money.*" },
  // Scene 4 — FBI investigation (79.4–103.6)
  { n: 13, scene: 3, file: "s4_the_search_01.mp3", start: 2424, frames: 49, marker: false, text: "The pilots landed *safely.*" },
  { n: 14, scene: 3, file: "s4_the_search_02.mp3", start: 2503, frames: 129, marker: false, text: "But Cooper was gone. The FBI launched a massive investigation known as *NORJAK.*" },
  { n: 15, scene: 3, file: "s4_the_search_03.mp3", start: 2662, frames: 181, marker: false, text: "Investigators searched, interviewed witnesses, examined evidence, and followed hundreds of *leads.*" },
  { n: 16, scene: 3, file: "s4_the_search_04.mp3", start: 2873, frames: 69, marker: false, text: "Yet nobody could prove who he really *was.*" },
  // Scene 5 — Columbia River / 1980 money (103.6–131.1)
  { n: 17, scene: 4, file: "s5_the_money_in_the_river_01.mp3", start: 3153, frames: 114, marker: false, text: "Then, in *1980,* something extraordinary *happened.*" },
  { n: 18, scene: 4, file: "s5_the_money_in_the_river_02.mp3", start: 3303, frames: 160, marker: false, text: "A young boy discovered a package containing five thousand eight hundred dollars near the Columbia *River.*" },
  { n: 19, scene: 4, file: "s5_the_money_in_the_river_03.mp3", start: 3499, frames: 86, marker: false, text: "The serial numbers matched the ransom money given to *Cooper.*" },
  { n: 20, scene: 4, file: "s5_the_money_in_the_river_04.mp3", start: 3627, frames: 160, marker: false, text: "But the discovery created even more questions. How did the money get there? And what happened to the *rest?*" },
  // Scene 6 — Unsolved / title cards (131.1–180.0)
  { n: 21, scene: 5, file: "s6_the_unsolved_mystery_01.mp3", start: 3945, frames: 179, marker: false, text: "Did Cooper survive the jump? Did he disappear into the wilderness? Or did the forest become his final resting *place?*" },
  { n: 22, scene: 5, file: "s6_the_unsolved_mystery_02.mp3", start: 4169, frames: 177, marker: false, text: "The FBI redirected its investigative resources in *2016.* But the mystery remains." },
  { n: 23, scene: 5, file: "s6_the_unsolved_mystery_03.mp3", start: 4391, frames: 189, marker: false, text: "His real identity is still unknown. His body was never found. And the fate of the missing money remains a *mystery.*" },
  { n: 24, scene: 5, file: "s6_the_unsolved_mystery_04.mp3", start: 4625, frames: 213, marker: false, text: "One *man.* Two hundred thousand *dollars.* One jump into the *darkness.* And a mystery that has lasted for more than fifty *years.*" },
  { n: 25, scene: 5, file: "s6_the_unsolved_mystery_05.mp3", start: 4935, frames: 78, marker: true, text: "WHO WAS D.B. COOPER?" },
  { n: 26, scene: 5, file: "s6_the_unsolved_mystery_06.mp3", start: 5055, frames: 90, marker: true, text: "WHAT REALLY HAPPENED THAT NIGHT?" },
  { n: 27, scene: 5, file: "s6_the_unsolved_mystery_07.mp3", start: 5184, frames: 84, marker: true, text: "THE CASE REMAINS UNSOLVED." },
];

export type CaptionWord = {
  readonly text: string;
  readonly highlight: boolean;
  readonly start: number;
  readonly end: number;
};

export type CaptionChunk = {
  readonly start: number;
  readonly end: number;
  readonly words: readonly CaptionWord[];
};

const wordsOf = (line: AudioLine): { text: string; highlight: boolean }[] =>
  line.text.split(/\s+/).filter(Boolean).map((raw) => {
    const highlight = raw.startsWith("*") || raw.endsWith("*") || raw.includes("*");
    return { text: raw.replace(/\*/g, ""), highlight };
  });

export const CAPTION_CHUNKS: readonly CaptionChunk[] = AUDIO_LINES.filter((l) => !l.marker).flatMap((line) => {
  const source = wordsOf(line);
  const weights = source.map((w) => Math.max(2, w.text.replace(/[^A-Za-z0-9$]/g, "").length + 1));
  const total = weights.reduce((a, b) => a + b, 0);
  let cursor = line.start;
  const timed: CaptionWord[] = source.map((w, i) => {
    const span = (line.frames * weights[i]) / total;
    const start = Math.round(cursor);
    cursor += span;
    const end = Math.max(start + 1, Math.round(cursor));
    return { ...w, start, end: Math.min(line.start + line.frames, end) };
  });
  // Keep chunks short and readable on a phone: max 4 words, max ~28 characters.
  const chunks: CaptionChunk[] = [];
  let current: CaptionWord[] = [];
  let chars = 0;
  const flush = () => {
    if (current.length === 0) return;
    chunks.push({ start: current[0].start, end: current[current.length - 1].end, words: current });
    current = [];
    chars = 0;
  };
  for (const word of timed) {
    const cleanLength = word.text.replace(/[^A-Za-z0-9$]/g, "").length;
    if (current.length >= 4 || (current.length > 0 && chars + cleanLength > 28)) flush();
    current.push(word);
    chars += cleanLength + 1;
    if (/[.!?]$/.test(word.text) && current.length >= 2) flush();
  }
  flush();
  return chunks;
});

export type ShotSpec = {
  readonly n: number;
  readonly scene: number;
  readonly start: number;
  readonly end: number;
  readonly title: string;
  readonly action: string;
  readonly camera: string;
};

export const SHOT_SPECS: readonly ShotSpec[] = [
  // S1 — Airport
  { n: 1, scene: 0, start: 0, end: 105, title: "Portland dusk", action: "Wide airport exterior: terminal windows, control tower, runway lights and parked plane; Cooper's journey begins.", camera: "Slow push-in; cut." },
  { n: 2, scene: 0, start: 105, end: 276, title: "Arrival at the terminal", action: "Cooper in suit and shades walks through terminal doors toward the ticket area while a clerk waits.", camera: "Tracking pan right; cut." },
  { n: 3, scene: 0, start: 276, end: 408, title: "Buying the ticket", action: "Medium ticket counter: clerk behind desk; Cooper approaches, speaks, pays and receives a paper ticket.", camera: "Push-in; cut." },
  { n: 4, scene: 0, start: 408, end: 525, title: "Dan Cooper ticket", action: "Close-up of ticket PORTLAND → SEATTLE / ONE WAY / DAN COOPER; Cooper walks toward gate in background.", camera: "Rack pan; cut." },
  { n: 5, scene: 0, start: 525, end: 669, title: "Gate 4", action: "Wide gate area under GATE 4 — FLIGHT 305; attendant checks ticket; Cooper exits through doorway right.", camera: "Medium push-in; cut." },
  { n: 6, scene: 0, start: 669, end: 795, title: "Boarding", action: "Exterior dusk: Cooper climbs boarding stairs into the aircraft doorway; plane fuselage and engine visible.", camera: "Tilt/pan up; cut." },
  { n: 7, scene: 0, start: 795, end: 900, title: "Takeoff", action: "Wide exterior: aircraft taxis and lifts off over runway lights at dusk; terminal recedes.", camera: "Slow push and hold; cut to cabin." },
  // S2 — In flight
  { n: 8, scene: 1, start: 900, end: 950, title: "Flight 305 in the air", action: "Aircraft profile in flight above night clouds; subtle cabin-light glow along fuselage.", camera: "Wide profile with subtle shake; cut." },
  { n: 9, scene: 1, start: 950, end: 1030, title: "Cabin aisle", action: "Cabin doorway: Cooper enters and walks down the aisle between seats while an attendant watches.", camera: "Tracking push down aisle; cut." },
  { n: 10, scene: 1, start: 1030, end: 1090, title: "Taking his seat", action: "Cooper reaches a row and sits; flight attendant approaches from the aisle.", camera: "Medium settle; cut." },
  { n: 11, scene: 1, start: 1090, end: 1178, title: "The note", action: "Close-up: seated Cooper hands a folded paper note to the flight attendant; their hands meet and the note changes hands.", camera: "Push-in; cut." },
  { n: 12, scene: 1, start: 1178, end: 1318, title: "The claim", action: "Attendant unfolds and reads the note; reaction changes to shock. Cut to Cooper calm, hand resting on briefcase.", camera: "Close reaction; sharp cut to briefcase; cut." },
  { n: 13, scene: 1, start: 1318, end: 1623, title: "Demands relayed", action: "Wide cabin: attendant hurries to cockpit door and shows the note; pilot turns, crew reacts; Cooper remains seated with briefcase. Radio calls go out.", camera: "Slow push through cabin; cut to night exterior." },
  // S3 — Seattle, takeoff and jump
  { n: 14, scene: 2, start: 1623, end: 1716, title: "Landing in Seattle", action: "Night exterior: aircraft descends, banks and lands on rain-slick runway; runway lights streak past.", camera: "Track/pan with plane; cut." },
  { n: 15, scene: 2, start: 1716, end: 1818, title: "Ransom on the tarmac", action: "Tarmac medium shot: cabin door open, passengers exit; bags of money and parachutes are handed to Cooper.", camera: "Push-in; cut." },
  { n: 16, scene: 2, start: 1818, end: 1911, title: "Crew held aboard", action: "Cockpit/cabin: crew watch Cooper in the doorway with bag; pilot at controls; aircraft engines start again.", camera: "Medium handheld; cut." },
  { n: 17, scene: 2, start: 1911, end: 2016, title: "Takeoff again", action: "Night exterior: aircraft accelerates, lifts off and climbs over dark clouds toward a distant horizon.", camera: "Push/pan; cut." },
  { n: 18, scene: 2, start: 2016, end: 2124, title: "Opening the door", action: "Rear cabin: Cooper opens the cabin door; wind and rain whip into cabin; crew watches from strapped seats; bag and parachute gripped.", camera: "Handheld shake; cut." },
  { n: 19, scene: 2, start: 2124, end: 2226, title: "The jump", action: "Night exterior: Cooper leaps from the aircraft; parachute canopy opens and inflates; the plane recedes.", camera: "Wide follow; cut." },
  { n: 20, scene: 2, start: 2226, end: 2310, title: "Descent into forest", action: "Extreme wide dark forest canopy: small figure under canopy drifts down among layered pines and mist.", camera: "Slow descent follow; cut." },
  { n: 21, scene: 2, start: 2310, end: 2382, title: "Into darkness", action: "Wide forest at night: the small figure and canopy disappear into black trees; branches close around them.", camera: "Slow push and hold; cut." },
  // S4 — Investigation
  { n: 22, scene: 3, start: 2382, end: 2475, title: "Reno airfield", action: "Night airfield: empty parked aircraft with open door; pilots and FBI agents approach the landing site.", camera: "Push-in; cut." },
  { n: 23, scene: 3, start: 2475, end: 2586, title: "FBI arrives", action: "Overcast forest edge: two agents arrive at the treeline carrying notebooks, flashlights and evidence bags.", camera: "Pan with agents; cut." },
  { n: 24, scene: 3, start: 2586, end: 2730, title: "Searching the woods", action: "Search line of agents and deputies moves through dense forest, scanning ground and trees.", camera: "Side tracking shot; cut." },
  { n: 25, scene: 3, start: 2730, end: 2856, title: "Evidence marker", action: "Low close: agent crouches and points at a numbered evidence marker; second agent photographs and writes notes.", camera: "Slow push-in; cut." },
  { n: 26, scene: 3, start: 2856, end: 2976, title: "Field headquarters", action: "Interior field HQ: wall map with pins, routes and evidence board labelled NORJAK; agents point and compare notes.", camera: "Overhead/pan across wall; cut." },
  { n: 27, scene: 3, start: 2976, end: 3108, title: "Unknown identity", action: "Close case file and mugshot silhouette; a hand places a question-mark card on the file; agent shakes head.", camera: "Slow push; cut to river." },
  // S5 — Money discovery
  { n: 28, scene: 4, start: 3108, end: 3228, title: "Columbia River, 1980", action: "Wide Columbia River: broad sandbar, moving water, forest edge and a weathered sign COLUMBIA RIVER / 1980.", camera: "Slow push-in; cut." },
  { n: 29, scene: 4, start: 3228, end: 3348, title: "A boy on the bank", action: "Medium boy walks along the sandbank, stops, notices something half-buried, bends and crouches.", camera: "Track/pan; cut." },
  { n: 30, scene: 4, start: 3348, end: 3474, title: "Unearthing the bundle", action: "Close ground shot: the boy pulls a rotted package from the sand; banknotes and bundle break into view.", camera: "Push-in; cut." },
  { n: 31, scene: 4, start: 3474, end: 3609, title: "The found money", action: "Medium boy holds the bundle wide-eyed and looks around the isolated riverbank; wind moves grass and water.", camera: "Pull back; cut." },
  { n: 32, scene: 4, start: 3609, end: 3762, title: "FBI lab", action: "FBI lab: agent at metal table under lamp examines banknotes, magnifier over a serial number, compares a ledger list.", camera: "Push-in across table; cut." },
  { n: 33, scene: 4, start: 3762, end: 3933, title: "Questions remain", action: "Wide evidence table: money bundle, serial list, river map and photos; two agents discuss and point; a question mark card is pinned.", camera: "Slow pan; cut to forest." },
  // S6 — Unsolved mystery / final cards
  { n: 34, scene: 5, start: 3933, end: 4050, title: "Dark forest", action: "Dark forest at night: rain, wind and empty canopy; fog drifts between pines.", camera: "Slow drift/pan; cut." },
  { n: 35, scene: 5, start: 4050, end: 4164, title: "The silhouette", action: "Cooper silhouette walks among wet trees and vanishes into darkness; rear tracking.", camera: "Rear tracking; cut." },
  { n: 36, scene: 5, start: 4164, end: 4314, title: "Archive 2016", action: "Archive room: shelves of file boxes; agent stamps and closes the Cooper file with tab 2016.", camera: "Push-in; cut." },
  { n: 37, scene: 5, start: 4314, end: 4455, title: "Evidence table", action: "Overhead evidence table: parachute, money bundle, sketch/ID, river map with pins and question marks; camera moves across objects.", camera: "Overhead pan; cut." },
  { n: 38, scene: 5, start: 4455, end: 4587, title: "Cooper in shadow", action: "Close Cooper in suit and shades turns slightly and glances back; shadow stretches across wall.", camera: "Slow push; cut." },
  { n: 39, scene: 5, start: 4587, end: 4710, title: "Evidence bag", action: "Close evidence bag with banknotes and serial label; gloved hand turns the bag under lamp light.", camera: "Slow push; cut." },
  { n: 40, scene: 5, start: 4710, end: 4845, title: "River into darkness", action: "Wide dark forest and river: camera pushes toward an empty bend and black water; nothing is resolved.", camera: "Push-in; cut." },
  { n: 41, scene: 5, start: 4845, end: 4935, title: "Last descent", action: "Wide forest canopy and night clouds: a faint silhouette and parachute vanish into black.", camera: "Slow pull; cut." },
  { n: 42, scene: 5, start: 4935, end: 5055, title: "Evidence flashes", action: "Rapid evidence flashes: ledger, river map, case file and evidence bag strobe under the question WHO WAS D.B. COOPER?", camera: "Fast cuts/flashes; cut." },
  { n: 43, scene: 5, start: 5055, end: 5184, title: "Title build", action: "Dark stage with light bars and drifting evidence fragments builds the question WHAT REALLY HAPPENED THAT NIGHT?", camera: "Bold zoom/impact; cut." },
  { n: 44, scene: 5, start: 5184, end: 5400, title: "Final title card", action: "Final card: THE CASE REMAINS UNSOLVED. plus title/subtitle handles, reconstruction note and quiet hold as music resolves.", camera: "Hold with slow drift." },
];

export type SfxCue = { readonly at: number; readonly sound: string; readonly volume: number };

export const SFX_CUES: readonly SfxCue[] = [
  { at: 4, sound: "whoosh.mp3", volume: 0.1 },
  { at: 105, sound: "whoosh.mp3", volume: 0.1 },
  { at: 276, sound: "tick.mp3", volume: 0.2 },
  { at: 408, sound: "tick.mp3", volume: 0.2 },
  { at: 525, sound: "whoosh.mp3", volume: 0.1 },
  { at: 795, sound: "whoosh.mp3", volume: 0.12 },
  { at: 900, sound: "whoosh.mp3", volume: 0.11 },
  { at: 1030, sound: "tick.mp3", volume: 0.18 },
  { at: 1090, sound: "tick.mp3", volume: 0.21 },
  { at: 1178, sound: "whoosh.mp3", volume: 0.13 },
  { at: 1318, sound: "riser.mp3", volume: 0.16 },
  { at: 1623, sound: "whoosh.mp3", volume: 0.13 },
  { at: 1716, sound: "tick.mp3", volume: 0.18 },
  { at: 2016, sound: "whoosh.mp3", volume: 0.12 },
  { at: 2124, sound: "riser.mp3", volume: 0.24 },
  { at: 2124, sound: "whoosh.mp3", volume: 0.16 },
  { at: 2226, sound: "heartbeat.mp3", volume: 0.18 },
  { at: 2382, sound: "whoosh.mp3", volume: 0.12 },
  { at: 2475, sound: "whoosh.mp3", volume: 0.1 },
  { at: 2586, sound: "tick.mp3", volume: 0.15 },
  { at: 2730, sound: "tick.mp3", volume: 0.19 },
  { at: 2856, sound: "whoosh.mp3", volume: 0.1 },
  { at: 2976, sound: "tick.mp3", volume: 0.18 },
  { at: 3108, sound: "whoosh.mp3", volume: 0.11 },
  { at: 3348, sound: "tick.mp3", volume: 0.22 },
  { at: 3474, sound: "pop.mp3", volume: 0.16 },
  { at: 3609, sound: "whoosh.mp3", volume: 0.11 },
  { at: 3762, sound: "tick.mp3", volume: 0.16 },
  { at: 3933, sound: "whoosh.mp3", volume: 0.13 },
  { at: 4164, sound: "tick.mp3", volume: 0.17 },
  { at: 4314, sound: "whoosh.mp3", volume: 0.1 },
  { at: 4587, sound: "tick.mp3", volume: 0.16 },
  { at: 4845, sound: "riser.mp3", volume: 0.2 },
  { at: 4935, sound: "whoosh.mp3", volume: 0.2 },
  { at: 5055, sound: "riser.mp3", volume: 0.24 },
  { at: 5184, sound: "whoosh.mp3", volume: 0.22 },
];
