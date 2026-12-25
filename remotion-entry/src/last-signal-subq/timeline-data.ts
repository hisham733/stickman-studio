import type { Timeline } from "./types";

export const TIMELINE: Timeline = {
  "title": "THE LAST SIGNAL - PART 1: DON'T ANSWER THE PHONE",
  "fps": 30,
  "width": 1080,
  "height": 1920,
  "totalFrames": 5400,
  "durationSeconds": 180,
  "scenes": [
    {
      "id": "s1_first_call",
      "title": "The First Call",
      "start": 0,
      "end": 840
    },
    {
      "id": "s2_man_who_doesnt_move",
      "title": "The Man Who Doesn't Move",
      "start": 840,
      "end": 1590
    },
    {
      "id": "s3_abandoned_station",
      "title": "The Abandoned Gas Station",
      "start": 1590,
      "end": 2550
    },
    {
      "id": "s4_recording",
      "title": "The Recording",
      "start": 2550,
      "end": 3360
    },
    {
      "id": "s5_truth",
      "title": "The Truth",
      "start": 3360,
      "end": 4200
    },
    {
      "id": "s6_final_call",
      "title": "The Final Call",
      "start": 4200,
      "end": 5400
    }
  ],
  "shots": [
    {
      "n": 1,
      "id": "s1_first_call_sh01",
      "scene": "s1_first_call",
      "sceneIndex": 0,
      "start": 0,
      "end": 110,
      "duration": 110,
      "visual": "forestRoadTitle",
      "title": "2:17 AM - Forest Road",
      "action": "Rain and fog swallow a black car as it cuts through the pines. The title flares across the windshield light.",
      "camera": "Low lateral track, slow push-in."
    },
    {
      "n": 2,
      "id": "s1_first_call_sh02",
      "scene": "s1_first_call",
      "sceneIndex": 0,
      "start": 110,
      "end": 215,
      "duration": 105,
      "visual": "carInteriorPhone",
      "title": "Alone at the Wheel",
      "action": "Interior profile: Adam drives, knuckles tight, trees streaking past. A phone lights up on the passenger seat and vibrates.",
      "camera": "Dashboard-level push toward Adam."
    },
    {
      "n": 3,
      "id": "s1_first_call_sh03",
      "scene": "s1_first_call",
      "sceneIndex": 0,
      "start": 215,
      "end": 310,
      "duration": 95,
      "visual": "phoneUnknown",
      "title": "Unknown Caller",
      "action": "Overhead close-up of the phone: UNKNOWN CALLER pulses over a dead-grey face. A thumb hovers, then taps answer.",
      "camera": "Locked top-down push into the screen."
    },
    {
      "n": 4,
      "id": "s1_first_call_sh04",
      "scene": "s1_first_call",
      "sceneIndex": 0,
      "start": 310,
      "end": 425,
      "duration": 115,
      "visual": "adamCallClose",
      "title": "Do Not Stop the Car",
      "action": "Adam holds the phone to his ear. His eyes dart as the distorted voice leaks out of the earpiece as a waveform.",
      "camera": "Slow handheld push, shallow focus."
    },
    {
      "n": 5,
      "id": "s1_first_call_sh05",
      "scene": "s1_first_call",
      "sceneIndex": 0,
      "start": 425,
      "end": 525,
      "duration": 100,
      "visual": "carInteriorWho",
      "title": "Who Is This?",
      "action": "Medium two-shot inside the car: phone glow paints Adam's face; his grip tightens on the wheel.",
      "camera": "Slight drift and rack focus to phone."
    },
    {
      "n": 6,
      "id": "s1_first_call_sh06",
      "scene": "s1_first_call",
      "sceneIndex": 0,
      "start": 525,
      "end": 635,
      "duration": 110,
      "visual": "callEndedFigureAhead",
      "title": "Call Ended",
      "action": "The screen flips to CALL ENDED. Headlights sweep the fog and a narrow silhouette takes shape in the road.",
      "camera": "Push through the windshield."
    },
    {
      "n": 7,
      "id": "s1_first_call_sh07",
      "scene": "s1_first_call",
      "sceneIndex": 0,
      "start": 635,
      "end": 735,
      "duration": 100,
      "visual": "roadFigureWide",
      "title": "The Man in the Road",
      "action": "Wide through rain: a motionless man stands dead center in the headlight beams, wearing a coat cut like Adam's.",
      "camera": "Slow push-in with rain streaks."
    },
    {
      "n": 8,
      "id": "s1_first_call_sh08",
      "scene": "s1_first_call",
      "sceneIndex": 0,
      "start": 735,
      "end": 840,
      "duration": 105,
      "visual": "carApproachFigure",
      "title": "Too Late to Stop",
      "action": "The car closes on the figure. Distance collapses. Adam's foot moves to the brake as the silhouette refuses to flinch.",
      "camera": "Forward tracking, braking judder."
    },
    {
      "n": 9,
      "id": "s2_man_who_doesnt_move_sh01",
      "scene": "s2_man_who_doesnt_move",
      "sceneIndex": 1,
      "start": 840,
      "end": 935,
      "duration": 95,
      "visual": "brakeSkid",
      "title": "Brake",
      "action": "Tires lock. The car slews sideways, headlights smearing across wet trees and the unmoving figure.",
      "camera": "Whip pan with heavy camera shake."
    },
    {
      "n": 10,
      "id": "s2_man_who_doesnt_move_sh02",
      "scene": "s2_man_who_doesnt_move",
      "sceneIndex": 1,
      "start": 935,
      "end": 1025,
      "duration": 90,
      "visual": "carDoorExit",
      "title": "Out of the Car",
      "action": "The door bursts open. Adam steps into the cold, breath visible, one hand still on the frame.",
      "camera": "Low angle, quick tilt up."
    },
    {
      "n": 11,
      "id": "s2_man_who_doesnt_move_sh03",
      "scene": "s2_man_who_doesnt_move",
      "sceneIndex": 1,
      "start": 1025,
      "end": 1115,
      "duration": 90,
      "visual": "adamApproachFigure",
      "title": "Hey! Are You Okay?",
      "action": "Adam crosses the wet road toward the figure. His stride is cautious, then urgent.",
      "camera": "Tracking shot from behind Adam."
    },
    {
      "n": 12,
      "id": "s2_man_who_doesnt_move_sh04",
      "scene": "s2_man_who_doesnt_move",
      "sceneIndex": 1,
      "start": 1115,
      "end": 1210,
      "duration": 95,
      "visual": "figureFaceOff",
      "title": "The Same Clothes",
      "action": "Reverse angle: the stranger's face is a white blank beneath a hood. Jacket, trousers, stance: exactly Adam's.",
      "camera": "Slow orbit to a tight two-shot."
    },
    {
      "n": 13,
      "id": "s2_man_who_doesnt_move_sh05",
      "scene": "s2_man_who_doesnt_move",
      "sceneIndex": 1,
      "start": 1210,
      "end": 1305,
      "duration": 95,
      "visual": "headlightsFlickerGone",
      "title": "Gone",
      "action": "Headlights stutter. In the dark between two flashes the figure is simply not there.",
      "camera": "Locked wide, violent flicker."
    },
    {
      "n": 14,
      "id": "s2_man_who_doesnt_move_sh06",
      "scene": "s2_man_who_doesnt_move",
      "sceneIndex": 1,
      "start": 1305,
      "end": 1400,
      "duration": 95,
      "visual": "adamRuns",
      "title": "Run",
      "action": "Adam sprints back through the rain, arms pumping, headlights bouncing wild across the trees.",
      "camera": "Handheld chase from the side."
    },
    {
      "n": 15,
      "id": "s2_man_who_doesnt_move_sh07",
      "scene": "s2_man_who_doesnt_move",
      "sceneIndex": 1,
      "start": 1400,
      "end": 1495,
      "duration": 95,
      "visual": "carPhoneRing",
      "title": "It Rings Again",
      "action": "He dives into the driver's seat. The phone screams on the passenger seat, screen blazing.",
      "camera": "Interior close, rapid push."
    },
    {
      "n": 16,
      "id": "s2_man_who_doesnt_move_sh08",
      "scene": "s2_man_who_doesnt_move",
      "sceneIndex": 1,
      "start": 1495,
      "end": 1590,
      "duration": 95,
      "visual": "phoneThreat",
      "title": "I Told You Not to Stop",
      "action": "Adam answers. The voice hits like a fist. In the rear-view mirror, a shape stands where there was nothing.",
      "camera": "Extreme close-up, mirror in frame."
    },
    {
      "n": 17,
      "id": "s3_abandoned_station_sh01",
      "scene": "s3_abandoned_station",
      "sceneIndex": 2,
      "start": 1590,
      "end": 1710,
      "duration": 120,
      "visual": "gasStationWide",
      "title": "Last Stop",
      "action": "The forest opens on a dead gas station. The canopy buzzes. The sign bleeds red. One door hangs open.",
      "camera": "High wide establishing, slow descent."
    },
    {
      "n": 18,
      "id": "s3_abandoned_station_sh02",
      "scene": "s3_abandoned_station",
      "sceneIndex": 2,
      "start": 1710,
      "end": 1820,
      "duration": 110,
      "visual": "stationDoorApproach",
      "title": "The Door Is Open",
      "action": "Adam walks toward the storefront, shoulders hunched, phone light trembling over cracked asphalt.",
      "camera": "Low tracking behind Adam."
    },
    {
      "n": 19,
      "id": "s3_abandoned_station_sh03",
      "scene": "s3_abandoned_station",
      "sceneIndex": 2,
      "start": 1820,
      "end": 1940,
      "duration": 120,
      "visual": "stationInteriorEntry",
      "title": "Inside",
      "action": "He steps inside. Shelves are stripped. Dust hangs. The door swings shut behind him.",
      "camera": "Steadicam follow, turn with him."
    },
    {
      "n": 20,
      "id": "s3_abandoned_station_sh04",
      "scene": "s3_abandoned_station",
      "sceneIndex": 2,
      "start": 1940,
      "end": 2060,
      "duration": 120,
      "visual": "lightsFlickerAisle",
      "title": "Stutter",
      "action": "Fluorescent tubes stutter on and off. Each blackout leaves a different shadow in the aisle.",
      "camera": "Slow tilt up to the failing lights."
    },
    {
      "n": 21,
      "id": "s3_abandoned_station_sh05",
      "scene": "s3_abandoned_station",
      "sceneIndex": 2,
      "start": 2060,
      "end": 2180,
      "duration": 120,
      "visual": "tvWakes",
      "title": "The Television",
      "action": "An old television wakes by itself. Static hisses. The screen blooms into a pale news desk.",
      "camera": "Push toward the CRT."
    },
    {
      "n": 22,
      "id": "s3_abandoned_station_sh06",
      "scene": "s3_abandoned_station",
      "sceneIndex": 2,
      "start": 2180,
      "end": 2300,
      "duration": 120,
      "visual": "tvNewsTomorrow",
      "title": "Tomorrow's News",
      "action": "The news banner reads BODY FOUND NEAR FOREST ROAD - DRIVER IDENTIFIED AS ADAM. The date stamp is tomorrow.",
      "camera": "Tight screen insert, unstable zoom."
    },
    {
      "n": 23,
      "id": "s3_abandoned_station_sh07",
      "scene": "s3_abandoned_station",
      "sceneIndex": 2,
      "start": 2300,
      "end": 2425,
      "duration": 125,
      "visual": "adamTurnsEmpty",
      "title": "Finally... You Arrived",
      "action": "A voice behind him: Finally... you arrived. Adam spins. The aisle behind him is empty.",
      "camera": "Whip pan from TV to empty aisle."
    },
    {
      "n": 24,
      "id": "s3_abandoned_station_sh08",
      "scene": "s3_abandoned_station",
      "sceneIndex": 2,
      "start": 2425,
      "end": 2550,
      "duration": 125,
      "visual": "entityBehindWhisper",
      "title": "Nobody There",
      "action": "He searches the darkness. A tall shadow peels away behind a shelf, but when the light hits it there is only a hanging coat.",
      "camera": "Handheld search, push into black."
    },
    {
      "n": 25,
      "id": "s4_recording_sh01",
      "scene": "s4_recording",
      "sceneIndex": 3,
      "start": 2550,
      "end": 2650,
      "duration": 100,
      "visual": "securityDoorOpen",
      "title": "Security",
      "action": "A back door creaks open onto a cramped security room. Monitors glow green through dust.",
      "camera": "Push through doorway."
    },
    {
      "n": 26,
      "id": "s4_recording_sh02",
      "scene": "s4_recording",
      "sceneIndex": 3,
      "start": 2650,
      "end": 2750,
      "duration": 100,
      "visual": "securityMonitors",
      "title": "Still Recording",
      "action": "A wall of monitors. One feed is live: the gas station aisle, timestamp running.",
      "camera": "Slow pan across the monitor wall."
    },
    {
      "n": 27,
      "id": "s4_recording_sh03",
      "scene": "s4_recording",
      "sceneIndex": 3,
      "start": 2750,
      "end": 2850,
      "duration": 100,
      "visual": "cctvAdamEntering",
      "title": "Adam Enters",
      "action": "On screen, Adam walks into the station, phone raised. The CCTV version moves a beat behind the real man.",
      "camera": "Push into the live screen."
    },
    {
      "n": 28,
      "id": "s4_recording_sh04",
      "scene": "s4_recording",
      "sceneIndex": 3,
      "start": 2850,
      "end": 2955,
      "duration": 105,
      "visual": "cctvDoubleBehind",
      "title": "Someone Behind Him",
      "action": "Another figure enters the feed behind Adam. It is tall. It is wrong. It has Adam's coat.",
      "camera": "Tight monitor insert, scanlines."
    },
    {
      "n": 29,
      "id": "s4_recording_sh05",
      "scene": "s4_recording",
      "sceneIndex": 3,
      "start": 2955,
      "end": 3060,
      "duration": 105,
      "visual": "monitorPushDouble",
      "title": "The Same Face",
      "action": "The figure turns. The face is Adam's: same white head, same eyes, same jacket.",
      "camera": "Aggressive push into the face."
    },
    {
      "n": 30,
      "id": "s4_recording_sh06",
      "scene": "s4_recording",
      "sceneIndex": 3,
      "start": 3060,
      "end": 3160,
      "duration": 100,
      "visual": "cctvAdamTurns",
      "title": "It Looks at the Camera",
      "action": "The recorded Adam stops. Slowly, he turns toward the CCTV lens.",
      "camera": "Crop in, glitch cuts."
    },
    {
      "n": 31,
      "id": "s4_recording_sh07",
      "scene": "s4_recording",
      "sceneIndex": 3,
      "start": 3160,
      "end": 3260,
      "duration": 100,
      "visual": "cctvAdamSmiles",
      "title": "Smile",
      "action": "Recorded Adam smiles with too many teeth. The timestamp corrupts.",
      "camera": "Extreme close-up, RGB split."
    },
    {
      "n": 32,
      "id": "s4_recording_sh08",
      "scene": "s4_recording",
      "sceneIndex": 3,
      "start": 3260,
      "end": 3360,
      "duration": 100,
      "visual": "monitorsBlackout",
      "title": "Black",
      "action": "Every monitor dies at once. In the dark glass, Adam's reflection is still smiling.",
      "camera": "Pull back from dead screens."
    },
    {
      "n": 33,
      "id": "s5_truth_sh01",
      "scene": "s5_truth",
      "sceneIndex": 4,
      "start": 3360,
      "end": 3465,
      "duration": 105,
      "visual": "phoneRingsBelow",
      "title": "Downstairs",
      "action": "A telephone rings somewhere below the floor. Adam freezes, listening.",
      "camera": "Low angle, slow turn to the floor."
    },
    {
      "n": 34,
      "id": "s5_truth_sh02",
      "scene": "s5_truth",
      "sceneIndex": 4,
      "start": 3465,
      "end": 3570,
      "duration": 105,
      "visual": "staircaseDescent",
      "title": "The Staircase",
      "action": "A concrete stairwell descends into the dark. Bare bulbs swing. He takes one step, then another.",
      "camera": "Following shot down the stairs."
    },
    {
      "n": 35,
      "id": "s5_truth_sh03",
      "scene": "s5_truth",
      "sceneIndex": 4,
      "start": 3570,
      "end": 3675,
      "duration": 105,
      "visual": "phoneRoomWide",
      "title": "The Phone Room",
      "action": "At the bottom: a long room papered with old telephones, cables hanging like vines.",
      "camera": "Wide reveal from the last step."
    },
    {
      "n": 36,
      "id": "s5_truth_sh04",
      "scene": "s5_truth",
      "sceneIndex": 4,
      "start": 3675,
      "end": 3780,
      "duration": 105,
      "visual": "phoneWallDates",
      "title": "Every Date",
      "action": "Close on the phones: each display shows a different date, 1974, 1989, 1998, 2007, tomorrow.",
      "camera": "Lateral track along the wall."
    },
    {
      "n": 37,
      "id": "s5_truth_sh05",
      "scene": "s5_truth",
      "sceneIndex": 4,
      "start": 3780,
      "end": 3885,
      "duration": 105,
      "visual": "adamAnswersOldPhone",
      "title": "He Answers",
      "action": "One phone is ringing. Adam lifts the receiver. The ringing stops in his hand.",
      "camera": "Over-shoulder, tight on the receiver."
    },
    {
      "n": 38,
      "id": "s5_truth_sh06",
      "scene": "s5_truth",
      "sceneIndex": 4,
      "start": 3885,
      "end": 3990,
      "duration": 105,
      "visual": "phoneTruthVoice",
      "title": "You Never Left",
      "action": "The voice on the line: You were never driving to the gas station, Adam. You never left this place.",
      "camera": "Slow push on Adam's face."
    },
    {
      "n": 39,
      "id": "s5_truth_sh07",
      "scene": "s5_truth",
      "sceneIndex": 4,
      "start": 3990,
      "end": 4095,
      "duration": 105,
      "visual": "adamReactionTrapped",
      "title": "What Do You Mean?",
      "action": "Adam pulls the receiver away, stares at it, then at the room. Every phone has begun to ring.",
      "camera": "Handheld spin, rack focus."
    },
    {
      "n": 40,
      "id": "s5_truth_sh08",
      "scene": "s5_truth",
      "sceneIndex": 4,
      "start": 4095,
      "end": 4200,
      "duration": 105,
      "visual": "doorSlamsLocks",
      "title": "Trapped",
      "action": "The heavy door at the top of the stairs slams. Locks snap one after another. The lights go red.",
      "camera": "Whip tilt to door, hard shake."
    },
    {
      "n": 41,
      "id": "s6_final_call_sh01",
      "scene": "s6_final_call",
      "sceneIndex": 5,
      "start": 4200,
      "end": 4340,
      "duration": 140,
      "visual": "photoWall",
      "title": "1998",
      "action": "A wall of photographs. One catches his eye: the gas station, years younger, and Adam standing in front.",
      "camera": "Slow dolly along the frames."
    },
    {
      "n": 42,
      "id": "s6_final_call_sh02",
      "scene": "s6_final_call",
      "sceneIndex": 5,
      "start": 4340,
      "end": 4470,
      "duration": 130,
      "visual": "photo1998Close",
      "title": "The Same Face",
      "action": "Close-up: the 1998 photo shows Adam unchanged. The date is handwritten beneath it.",
      "camera": "Macro push, dust motes."
    },
    {
      "n": 43,
      "id": "s6_final_call_sh03",
      "scene": "s6_final_call",
      "sceneIndex": 5,
      "start": 4470,
      "end": 4620,
      "duration": 150,
      "visual": "phoneRingsHand",
      "title": "The Call",
      "action": "His phone rings in his hand. The screen reads UNKNOWN. He stares at it, breathing hard.",
      "camera": "Handheld close, phone foreground."
    },
    {
      "n": 44,
      "id": "s6_final_call_sh04",
      "scene": "s6_final_call",
      "sceneIndex": 5,
      "start": 4620,
      "end": 4780,
      "duration": 160,
      "visual": "adamAnswersFinal",
      "title": "Can You Hear Me?",
      "action": "He answers. A child's voice, thin and distant: Adam... can you hear me?",
      "camera": "Extreme close-up on Adam."
    },
    {
      "n": 45,
      "id": "s6_final_call_sh05",
      "scene": "s6_final_call",
      "sceneIndex": 5,
      "start": 4780,
      "end": 4930,
      "duration": 150,
      "visual": "sonRevealVoice",
      "title": "I'm Your Son",
      "action": "Adam asks who it is. The answer lands: I'm your son.",
      "camera": "Slow zoom, background falls away."
    },
    {
      "n": 46,
      "id": "s6_final_call_sh06",
      "scene": "s6_final_call",
      "sceneIndex": 5,
      "start": 4930,
      "end": 5090,
      "duration": 160,
      "visual": "adamFreeze",
      "title": "Don't Open the Door",
      "action": "Adam freezes. The voice: Dad... don't open the door.",
      "camera": "Locked close-up, micro-shake."
    },
    {
      "n": 47,
      "id": "s6_final_call_sh07",
      "scene": "s6_final_call",
      "sceneIndex": 5,
      "start": 5090,
      "end": 5240,
      "duration": 150,
      "visual": "threeKnocksDoor",
      "title": "Three Knocks",
      "action": "Three heavy knocks shake the door. Dust falls from the frame.",
      "camera": "Wide door shot, impact shake."
    },
    {
      "n": 48,
      "id": "s6_final_call_sh08",
      "scene": "s6_final_call",
      "sceneIndex": 5,
      "start": 5240,
      "end": 5400,
      "duration": 160,
      "visual": "adamReachesHandleFinal",
      "title": "The Handle",
      "action": "Adam walks to the door. His hand reaches for the handle. Cut to black. TO BE CONTINUED.",
      "camera": "Push to hand, hard cut."
    }
  ],
  "voices": [
    {
      "id": "s1_01",
      "scene": "s1_first_call",
      "speaker": "narrator",
      "text": "2:17 AM. A remote forest road. Adam is driving home *alone.*",
      "file": "voices/s1_01.mp3",
      "start": 14,
      "end": 158,
      "duration": 144
    },
    {
      "id": "s1_02",
      "scene": "s1_first_call",
      "speaker": "narrator",
      "text": "Then his phone rings. *Unknown caller.*",
      "file": "voices/s1_02.mp3",
      "start": 166,
      "end": 239,
      "duration": 73
    },
    {
      "id": "s1_03",
      "scene": "s1_first_call",
      "speaker": "adam",
      "text": "Hello?",
      "file": "voices/s1_03.mp3",
      "start": 247,
      "end": 259,
      "duration": 12
    },
    {
      "id": "s1_04",
      "scene": "s1_first_call",
      "speaker": "phone",
      "text": "Adam... listen carefully. *Do not stop the car.*",
      "file": "voices/s1_04.mp3",
      "start": 324,
      "end": 402,
      "duration": 78
    },
    {
      "id": "s1_05",
      "scene": "s1_first_call",
      "speaker": "adam",
      "text": "Who is this?",
      "file": "voices/s1_05.mp3",
      "start": 439,
      "end": 461,
      "duration": 22
    },
    {
      "id": "s1_06",
      "scene": "s1_first_call",
      "speaker": "phone",
      "text": "It's me. You... *ten minutes from now.*",
      "file": "voices/s1_06.mp3",
      "start": 539,
      "end": 600,
      "duration": 61
    },
    {
      "id": "s1_07",
      "scene": "s1_first_call",
      "speaker": "narrator",
      "text": "The line goes dead. And in the headlights, a man is standing in the middle of the *road.*",
      "file": "voices/s1_07.mp3",
      "start": 649,
      "end": 778,
      "duration": 129
    },
    {
      "id": "s2_01",
      "scene": "s2_man_who_doesnt_move",
      "speaker": "narrator",
      "text": "Adam slams the brakes and steps out into the *cold.*",
      "file": "voices/s2_01.mp3",
      "start": 854,
      "end": 941,
      "duration": 87
    },
    {
      "id": "s2_02",
      "scene": "s2_man_who_doesnt_move",
      "speaker": "adam",
      "text": "Hey! Are you *okay?*",
      "file": "voices/s2_02.mp3",
      "start": 949,
      "end": 1001,
      "duration": 52
    },
    {
      "id": "s2_03",
      "scene": "s2_man_who_doesnt_move",
      "speaker": "narrator",
      "text": "The man doesn't move. He doesn't *blink.*",
      "file": "voices/s2_03.mp3",
      "start": 1039,
      "end": 1107,
      "duration": 68
    },
    {
      "id": "s2_04",
      "scene": "s2_man_who_doesnt_move",
      "speaker": "narrator",
      "text": "Then Adam sees it. The stranger is wearing exactly the *same clothes.*",
      "file": "voices/s2_04.mp3",
      "start": 1129,
      "end": 1244,
      "duration": 115
    },
    {
      "id": "s2_05",
      "scene": "s2_man_who_doesnt_move",
      "speaker": "narrator",
      "text": "The headlights flicker. And the man is *gone.*",
      "file": "voices/s2_05.mp3",
      "start": 1252,
      "end": 1328,
      "duration": 76
    },
    {
      "id": "s2_06",
      "scene": "s2_man_who_doesnt_move",
      "speaker": "narrator",
      "text": "Adam runs back to the car. His phone is ringing *again.*",
      "file": "voices/s2_06.mp3",
      "start": 1336,
      "end": 1428,
      "duration": 92
    },
    {
      "id": "s2_07",
      "scene": "s2_man_who_doesnt_move",
      "speaker": "phone",
      "text": "I told you *not to stop!*",
      "file": "voices/s2_07.mp3",
      "start": 1509,
      "end": 1546,
      "duration": 37
    },
    {
      "id": "s3_01",
      "scene": "s3_abandoned_station",
      "speaker": "narrator",
      "text": "He drives until the trees open onto an abandoned gas station. The sign is dead. The door is *open.*",
      "file": "voices/s3_01.mp3",
      "start": 1604,
      "end": 1801,
      "duration": 197
    },
    {
      "id": "s3_02",
      "scene": "s3_abandoned_station",
      "speaker": "narrator",
      "text": "Inside, the lights stutter. An old television wakes on its *own.*",
      "file": "voices/s3_02.mp3",
      "start": 1809,
      "end": 1923,
      "duration": 114
    },
    {
      "id": "s3_03",
      "scene": "s3_abandoned_station",
      "speaker": "tv",
      "text": "Breaking news. A body has been found near Forest Road. The driver has been identified as *Adam.*",
      "file": "voices/s3_03.mp3",
      "start": 1931,
      "end": 2097,
      "duration": 166
    },
    {
      "id": "s3_04",
      "scene": "s3_abandoned_station",
      "speaker": "narrator",
      "text": "The date on the screen is *tomorrow.*",
      "file": "voices/s3_04.mp3",
      "start": 2105,
      "end": 2161,
      "duration": 56
    },
    {
      "id": "s3_05",
      "scene": "s3_abandoned_station",
      "speaker": "entity",
      "text": "Finally... you *arrived.*",
      "file": "voices/s3_05.mp3",
      "start": 2314,
      "end": 2355,
      "duration": 41
    },
    {
      "id": "s3_06",
      "scene": "s3_abandoned_station",
      "speaker": "narrator",
      "text": "Adam spins around. The room behind him is *empty.*",
      "file": "voices/s3_06.mp3",
      "start": 2439,
      "end": 2523,
      "duration": 84
    },
    {
      "id": "s4_01",
      "scene": "s4_recording",
      "speaker": "narrator",
      "text": "A door at the back leads to a security room. Dusty monitors. One of them is still *recording.*",
      "file": "voices/s4_01.mp3",
      "start": 2564,
      "end": 2729,
      "duration": 165
    },
    {
      "id": "s4_02",
      "scene": "s4_recording",
      "speaker": "narrator",
      "text": "The footage shows Adam walking into the *gas station.*",
      "file": "voices/s4_02.mp3",
      "start": 2737,
      "end": 2819,
      "duration": 82
    },
    {
      "id": "s4_03",
      "scene": "s4_recording",
      "speaker": "narrator",
      "text": "But someone is standing right *behind him.*",
      "file": "voices/s4_03.mp3",
      "start": 2827,
      "end": 2891,
      "duration": 64
    },
    {
      "id": "s4_04",
      "scene": "s4_recording",
      "speaker": "narrator",
      "text": "The stranger looks exactly like *Adam.*",
      "file": "voices/s4_04.mp3",
      "start": 2899,
      "end": 2962,
      "duration": 63
    },
    {
      "id": "s4_05",
      "scene": "s4_recording",
      "speaker": "narrator",
      "text": "On the screen, the recorded Adam turns toward the camera. And *smiles.*",
      "file": "voices/s4_05.mp3",
      "start": 2970,
      "end": 3087,
      "duration": 117
    },
    {
      "id": "s4_06",
      "scene": "s4_recording",
      "speaker": "narrator",
      "text": "Every monitor goes *black.*",
      "file": "voices/s4_06.mp3",
      "start": 3274,
      "end": 3315,
      "duration": 41
    },
    {
      "id": "s5_01",
      "scene": "s5_truth",
      "speaker": "narrator",
      "text": "Somewhere below him, a telephone begins to *ring.*",
      "file": "voices/s5_01.mp3",
      "start": 3374,
      "end": 3460,
      "duration": 86
    },
    {
      "id": "s5_02",
      "scene": "s5_truth",
      "speaker": "narrator",
      "text": "He follows the sound down an underground staircase. Into a room filled with old *telephones.*",
      "file": "voices/s5_02.mp3",
      "start": 3479,
      "end": 3640,
      "duration": 161
    },
    {
      "id": "s5_03",
      "scene": "s5_truth",
      "speaker": "narrator",
      "text": "Every phone displays a different *date.*",
      "file": "voices/s5_03.mp3",
      "start": 3648,
      "end": 3702,
      "duration": 54
    },
    {
      "id": "s5_04",
      "scene": "s5_truth",
      "speaker": "narrator",
      "text": "One of them is ringing. He *answers.*",
      "file": "voices/s5_04.mp3",
      "start": 3710,
      "end": 3769,
      "duration": 59
    },
    {
      "id": "s5_05",
      "scene": "s5_truth",
      "speaker": "phone",
      "text": "You were never driving to the gas station, *Adam.*",
      "file": "voices/s5_05.mp3",
      "start": 3794,
      "end": 3874,
      "duration": 80
    },
    {
      "id": "s5_06",
      "scene": "s5_truth",
      "speaker": "adam",
      "text": "What do you *mean?*",
      "file": "voices/s5_06.mp3",
      "start": 3899,
      "end": 3920,
      "duration": 21
    },
    {
      "id": "s5_07",
      "scene": "s5_truth",
      "speaker": "phone",
      "text": "You never left this *place.*",
      "file": "voices/s5_07.mp3",
      "start": 4004,
      "end": 4047,
      "duration": 43
    },
    {
      "id": "s5_08",
      "scene": "s5_truth",
      "speaker": "narrator",
      "text": "Behind him, a heavy door slams shut. The locks click. *Trapped.*",
      "file": "voices/s5_08.mp3",
      "start": 4055,
      "end": 4184,
      "duration": 129
    },
    {
      "id": "s6_01",
      "scene": "s6_final_call",
      "speaker": "narrator",
      "text": "On the wall, an old photograph catches his eye. It's dated 1998. Adam is standing in front of the *gas station.*",
      "file": "voices/s6_01.mp3",
      "start": 4214,
      "end": 4445,
      "duration": 231
    },
    {
      "id": "s6_02",
      "scene": "s6_final_call",
      "speaker": "narrator",
      "text": "His phone rings. He *answers.*",
      "file": "voices/s6_02.mp3",
      "start": 4453,
      "end": 4514,
      "duration": 61
    },
    {
      "id": "s6_03",
      "scene": "s6_final_call",
      "speaker": "phone",
      "text": "Adam... can you *hear me?*",
      "file": "voices/s6_03.mp3",
      "start": 4522,
      "end": 4553,
      "duration": 31
    },
    {
      "id": "s6_04",
      "scene": "s6_final_call",
      "speaker": "adam",
      "text": "Yes. Who are *you?*",
      "file": "voices/s6_04.mp3",
      "start": 4634,
      "end": 4684,
      "duration": 50
    },
    {
      "id": "s6_05",
      "scene": "s6_final_call",
      "speaker": "phone",
      "text": "I'm your *son.*",
      "file": "voices/s6_05.mp3",
      "start": 4794,
      "end": 4817,
      "duration": 23
    },
    {
      "id": "s6_06",
      "scene": "s6_final_call",
      "speaker": "narrator",
      "text": "Adam *freezes.*",
      "file": "voices/s6_06.mp3",
      "start": 4944,
      "end": 4971,
      "duration": 27
    },
    {
      "id": "s6_07",
      "scene": "s6_final_call",
      "speaker": "phone",
      "text": "Dad... don't open the *door.*",
      "file": "voices/s6_07.mp3",
      "start": 4979,
      "end": 5029,
      "duration": 50
    },
    {
      "id": "s6_08",
      "scene": "s6_final_call",
      "speaker": "narrator",
      "text": "Three loud knocks echo from the *other side.*",
      "file": "voices/s6_08.mp3",
      "start": 5104,
      "end": 5167,
      "duration": 63
    },
    {
      "id": "s6_09",
      "scene": "s6_final_call",
      "speaker": "narrator",
      "text": "He walks toward the door. His hand reaches for the *handle.*",
      "file": "voices/s6_09.mp3",
      "start": 5254,
      "end": 5345,
      "duration": 91
    },
    {
      "id": "s6_10",
      "scene": "s6_final_call",
      "speaker": "narrator",
      "text": "And the screen cuts to *black.*",
      "file": "voices/s6_10.mp3",
      "start": 5353,
      "end": 5391,
      "duration": 38
    }
  ],
  "captions": [
    {
      "id": "s1_01_c1",
      "voice": "s1_01",
      "speaker": "narrator",
      "text": "2:17 AM.",
      "start": 16,
      "end": 36
    },
    {
      "id": "s1_01_c2",
      "voice": "s1_01",
      "speaker": "narrator",
      "text": "A remote forest road.",
      "start": 37,
      "end": 89
    },
    {
      "id": "s1_01_c3",
      "voice": "s1_01",
      "speaker": "narrator",
      "text": "Adam is driving home alone.",
      "start": 90,
      "end": 156
    },
    {
      "id": "s1_02_c1",
      "voice": "s1_02",
      "speaker": "narrator",
      "text": "Then his phone rings.",
      "start": 168,
      "end": 208
    },
    {
      "id": "s1_02_c2",
      "voice": "s1_02",
      "speaker": "narrator",
      "text": "Unknown caller.",
      "start": 209,
      "end": 237
    },
    {
      "id": "s1_03_c1",
      "voice": "s1_03",
      "speaker": "adam",
      "text": "Hello?",
      "start": 249,
      "end": 257
    },
    {
      "id": "s1_04_c1",
      "voice": "s1_04",
      "speaker": "phone",
      "text": "Adam...",
      "start": 326,
      "end": 338
    },
    {
      "id": "s1_04_c2",
      "voice": "s1_04",
      "speaker": "phone",
      "text": "listen carefully.",
      "start": 339,
      "end": 368
    },
    {
      "id": "s1_04_c3",
      "voice": "s1_04",
      "speaker": "phone",
      "text": "Do not stop the car.",
      "start": 369,
      "end": 400
    },
    {
      "id": "s1_05_c1",
      "voice": "s1_05",
      "speaker": "adam",
      "text": "Who is this?",
      "start": 441,
      "end": 459
    },
    {
      "id": "s1_06_c1",
      "voice": "s1_06",
      "speaker": "phone",
      "text": "It's me.",
      "start": 541,
      "end": 554
    },
    {
      "id": "s1_06_c2",
      "voice": "s1_06",
      "speaker": "phone",
      "text": "You...",
      "start": 555,
      "end": 565
    },
    {
      "id": "s1_06_c3",
      "voice": "s1_06",
      "speaker": "phone",
      "text": "ten minutes from now.",
      "start": 566,
      "end": 598
    },
    {
      "id": "s1_07_c1",
      "voice": "s1_07",
      "speaker": "narrator",
      "text": "The line goes dead.",
      "start": 651,
      "end": 679
    },
    {
      "id": "s1_07_c2",
      "voice": "s1_07",
      "speaker": "narrator",
      "text": "And in the headlights, a man is",
      "start": 680,
      "end": 726
    },
    {
      "id": "s1_07_c3",
      "voice": "s1_07",
      "speaker": "narrator",
      "text": "standing in the middle of the road.",
      "start": 727,
      "end": 776
    },
    {
      "id": "s2_01_c1",
      "voice": "s2_01",
      "speaker": "narrator",
      "text": "Adam slams the brakes and steps out into the cold.",
      "start": 856,
      "end": 939
    },
    {
      "id": "s2_02_c1",
      "voice": "s2_02",
      "speaker": "adam",
      "text": "Hey!",
      "start": 951,
      "end": 962
    },
    {
      "id": "s2_02_c2",
      "voice": "s2_02",
      "speaker": "adam",
      "text": "Are you okay?",
      "start": 963,
      "end": 999
    },
    {
      "id": "s2_03_c1",
      "voice": "s2_03",
      "speaker": "narrator",
      "text": "The man doesn't move.",
      "start": 1041,
      "end": 1076
    },
    {
      "id": "s2_03_c2",
      "voice": "s2_03",
      "speaker": "narrator",
      "text": "He doesn't blink.",
      "start": 1077,
      "end": 1105
    },
    {
      "id": "s2_04_c1",
      "voice": "s2_04",
      "speaker": "narrator",
      "text": "Then Adam sees it.",
      "start": 1131,
      "end": 1161
    },
    {
      "id": "s2_04_c2",
      "voice": "s2_04",
      "speaker": "narrator",
      "text": "The stranger is wearing exactly the same clothes.",
      "start": 1162,
      "end": 1242
    },
    {
      "id": "s2_05_c1",
      "voice": "s2_05",
      "speaker": "narrator",
      "text": "The headlights flicker.",
      "start": 1254,
      "end": 1293
    },
    {
      "id": "s2_05_c2",
      "voice": "s2_05",
      "speaker": "narrator",
      "text": "And the man is gone.",
      "start": 1294,
      "end": 1326
    },
    {
      "id": "s2_06_c1",
      "voice": "s2_06",
      "speaker": "narrator",
      "text": "Adam runs back to the car.",
      "start": 1338,
      "end": 1381
    },
    {
      "id": "s2_06_c2",
      "voice": "s2_06",
      "speaker": "narrator",
      "text": "His phone is ringing again.",
      "start": 1382,
      "end": 1426
    },
    {
      "id": "s2_07_c1",
      "voice": "s2_07",
      "speaker": "phone",
      "text": "I told you not to stop!",
      "start": 1511,
      "end": 1544
    },
    {
      "id": "s3_01_c1",
      "voice": "s3_01",
      "speaker": "narrator",
      "text": "He drives until the trees open",
      "start": 1606,
      "end": 1668
    },
    {
      "id": "s3_01_c2",
      "voice": "s3_01",
      "speaker": "narrator",
      "text": "onto an abandoned gas station.",
      "start": 1669,
      "end": 1731
    },
    {
      "id": "s3_01_c3",
      "voice": "s3_01",
      "speaker": "narrator",
      "text": "The sign is dead.",
      "start": 1732,
      "end": 1767
    },
    {
      "id": "s3_01_c4",
      "voice": "s3_01",
      "speaker": "narrator",
      "text": "The door is open.",
      "start": 1768,
      "end": 1799
    },
    {
      "id": "s3_02_c1",
      "voice": "s3_02",
      "speaker": "narrator",
      "text": "Inside, the lights stutter.",
      "start": 1811,
      "end": 1859
    },
    {
      "id": "s3_02_c2",
      "voice": "s3_02",
      "speaker": "narrator",
      "text": "An old television wakes on its own.",
      "start": 1860,
      "end": 1921
    },
    {
      "id": "s3_03_c1",
      "voice": "s3_03",
      "speaker": "tv",
      "text": "Breaking news.",
      "start": 1933,
      "end": 1958
    },
    {
      "id": "s3_03_c2",
      "voice": "s3_03",
      "speaker": "tv",
      "text": "A body has been found near Forest Road.",
      "start": 1959,
      "end": 2028
    },
    {
      "id": "s3_03_c3",
      "voice": "s3_03",
      "speaker": "tv",
      "text": "The driver has been identified as Adam.",
      "start": 2029,
      "end": 2095
    },
    {
      "id": "s3_04_c1",
      "voice": "s3_04",
      "speaker": "narrator",
      "text": "The date on the screen is tomorrow.",
      "start": 2107,
      "end": 2159
    },
    {
      "id": "s3_05_c1",
      "voice": "s3_05",
      "speaker": "entity",
      "text": "Finally...",
      "start": 2316,
      "end": 2333
    },
    {
      "id": "s3_05_c2",
      "voice": "s3_05",
      "speaker": "entity",
      "text": "you arrived.",
      "start": 2334,
      "end": 2353
    },
    {
      "id": "s3_06_c1",
      "voice": "s3_06",
      "speaker": "narrator",
      "text": "Adam spins around.",
      "start": 2441,
      "end": 2472
    },
    {
      "id": "s3_06_c2",
      "voice": "s3_06",
      "speaker": "narrator",
      "text": "The room behind him is empty.",
      "start": 2473,
      "end": 2521
    },
    {
      "id": "s4_01_c1",
      "voice": "s4_01",
      "speaker": "narrator",
      "text": "A door at the back leads to a security room.",
      "start": 2566,
      "end": 2645
    },
    {
      "id": "s4_01_c2",
      "voice": "s4_01",
      "speaker": "narrator",
      "text": "Dusty monitors.",
      "start": 2646,
      "end": 2673
    },
    {
      "id": "s4_01_c3",
      "voice": "s4_01",
      "speaker": "narrator",
      "text": "One of them is still recording.",
      "start": 2674,
      "end": 2727
    },
    {
      "id": "s4_02_c1",
      "voice": "s4_02",
      "speaker": "narrator",
      "text": "The footage shows Adam walking into the gas station.",
      "start": 2739,
      "end": 2817
    },
    {
      "id": "s4_03_c1",
      "voice": "s4_03",
      "speaker": "narrator",
      "text": "But someone is standing right behind him.",
      "start": 2829,
      "end": 2889
    },
    {
      "id": "s4_04_c1",
      "voice": "s4_04",
      "speaker": "narrator",
      "text": "The stranger looks exactly like Adam.",
      "start": 2901,
      "end": 2960
    },
    {
      "id": "s4_05_c1",
      "voice": "s4_05",
      "speaker": "narrator",
      "text": "On the screen, the recorded Adam turns toward the camera.",
      "start": 2972,
      "end": 3067
    },
    {
      "id": "s4_05_c2",
      "voice": "s4_05",
      "speaker": "narrator",
      "text": "And smiles.",
      "start": 3068,
      "end": 3085
    },
    {
      "id": "s4_06_c1",
      "voice": "s4_06",
      "speaker": "narrator",
      "text": "Every monitor goes black.",
      "start": 3276,
      "end": 3313
    },
    {
      "id": "s5_01_c1",
      "voice": "s5_01",
      "speaker": "narrator",
      "text": "Somewhere below him, a telephone begins to ring.",
      "start": 3376,
      "end": 3458
    },
    {
      "id": "s5_02_c1",
      "voice": "s5_02",
      "speaker": "narrator",
      "text": "He follows the sound down an underground staircase.",
      "start": 3481,
      "end": 3570
    },
    {
      "id": "s5_02_c2",
      "voice": "s5_02",
      "speaker": "narrator",
      "text": "Into a room filled with old telephones.",
      "start": 3571,
      "end": 3638
    },
    {
      "id": "s5_03_c1",
      "voice": "s5_03",
      "speaker": "narrator",
      "text": "Every phone displays a different date.",
      "start": 3650,
      "end": 3700
    },
    {
      "id": "s5_04_c1",
      "voice": "s5_04",
      "speaker": "narrator",
      "text": "One of them is ringing.",
      "start": 3712,
      "end": 3749
    },
    {
      "id": "s5_04_c2",
      "voice": "s5_04",
      "speaker": "narrator",
      "text": "He answers.",
      "start": 3750,
      "end": 3767
    },
    {
      "id": "s5_05_c1",
      "voice": "s5_05",
      "speaker": "phone",
      "text": "You were never driving to the gas station, Adam.",
      "start": 3796,
      "end": 3872
    },
    {
      "id": "s5_06_c1",
      "voice": "s5_06",
      "speaker": "adam",
      "text": "What do you mean?",
      "start": 3901,
      "end": 3918
    },
    {
      "id": "s5_07_c1",
      "voice": "s5_07",
      "speaker": "phone",
      "text": "You never left this place.",
      "start": 4006,
      "end": 4045
    },
    {
      "id": "s5_08_c1",
      "voice": "s5_08",
      "speaker": "narrator",
      "text": "Behind him, a heavy door slams shut.",
      "start": 4057,
      "end": 4132
    },
    {
      "id": "s5_08_c2",
      "voice": "s5_08",
      "speaker": "narrator",
      "text": "The locks click.",
      "start": 4133,
      "end": 4166
    },
    {
      "id": "s5_08_c3",
      "voice": "s5_08",
      "speaker": "narrator",
      "text": "Trapped.",
      "start": 4167,
      "end": 4182
    },
    {
      "id": "s6_01_c1",
      "voice": "s6_01",
      "speaker": "narrator",
      "text": "On the wall, an old photograph catches his eye.",
      "start": 4216,
      "end": 4315
    },
    {
      "id": "s6_01_c2",
      "voice": "s6_01",
      "speaker": "narrator",
      "text": "It's dated 1998.",
      "start": 4316,
      "end": 4350
    },
    {
      "id": "s6_01_c3",
      "voice": "s6_01",
      "speaker": "narrator",
      "text": "Adam is standing in front of the gas station.",
      "start": 4351,
      "end": 4443
    },
    {
      "id": "s6_02_c1",
      "voice": "s6_02",
      "speaker": "narrator",
      "text": "His phone rings.",
      "start": 4455,
      "end": 4489
    },
    {
      "id": "s6_02_c2",
      "voice": "s6_02",
      "speaker": "narrator",
      "text": "He answers.",
      "start": 4490,
      "end": 4512
    },
    {
      "id": "s6_03_c1",
      "voice": "s6_03",
      "speaker": "phone",
      "text": "Adam...",
      "start": 4524,
      "end": 4532
    },
    {
      "id": "s6_03_c2",
      "voice": "s6_03",
      "speaker": "phone",
      "text": "can you hear me?",
      "start": 4533,
      "end": 4551
    },
    {
      "id": "s6_04_c1",
      "voice": "s6_04",
      "speaker": "adam",
      "text": "Yes.",
      "start": 4636,
      "end": 4648
    },
    {
      "id": "s6_04_c2",
      "voice": "s6_04",
      "speaker": "adam",
      "text": "Who are you?",
      "start": 4649,
      "end": 4682
    },
    {
      "id": "s6_05_c1",
      "voice": "s6_05",
      "speaker": "phone",
      "text": "I'm your son.",
      "start": 4796,
      "end": 4815
    },
    {
      "id": "s6_06_c1",
      "voice": "s6_06",
      "speaker": "narrator",
      "text": "Adam freezes.",
      "start": 4946,
      "end": 4969
    },
    {
      "id": "s6_07_c1",
      "voice": "s6_07",
      "speaker": "phone",
      "text": "Dad...",
      "start": 4981,
      "end": 4992
    },
    {
      "id": "s6_07_c2",
      "voice": "s6_07",
      "speaker": "phone",
      "text": "don't open the door.",
      "start": 4993,
      "end": 5027
    },
    {
      "id": "s6_08_c1",
      "voice": "s6_08",
      "speaker": "narrator",
      "text": "Three loud knocks echo from the other side.",
      "start": 5106,
      "end": 5165
    },
    {
      "id": "s6_09_c1",
      "voice": "s6_09",
      "speaker": "narrator",
      "text": "He walks toward the door.",
      "start": 5256,
      "end": 5294
    },
    {
      "id": "s6_09_c2",
      "voice": "s6_09",
      "speaker": "narrator",
      "text": "His hand reaches for the handle.",
      "start": 5295,
      "end": 5343
    },
    {
      "id": "s6_10_c1",
      "voice": "s6_10",
      "speaker": "narrator",
      "text": "And the screen cuts to black.",
      "start": 5355,
      "end": 5389
    }
  ],
  "sfx": [
    {
      "shot": 1,
      "frame": 0,
      "file": "sfx/rain_forest.mp3",
      "volume": 0.28,
      "label": "forest rain"
    },
    {
      "shot": 1,
      "frame": 8,
      "file": "sfx/car_engine.mp3",
      "volume": 0.3,
      "label": "car engine"
    },
    {
      "shot": 1,
      "frame": 20,
      "file": "sfx/title_boom.mp3",
      "volume": 0.55,
      "label": "title boom"
    },
    {
      "shot": 2,
      "frame": 110,
      "file": "sfx/car_engine.mp3",
      "volume": 0.25,
      "label": "car engine"
    },
    {
      "shot": 2,
      "frame": 138,
      "file": "sfx/phone_vibrate.mp3",
      "volume": 0.45,
      "label": "phone vibrates"
    },
    {
      "shot": 3,
      "frame": 215,
      "file": "sfx/phone_vibrate.mp3",
      "volume": 0.42,
      "label": "phone vibrates"
    },
    {
      "shot": 3,
      "frame": 267,
      "file": "sfx/phone_click.mp3",
      "volume": 0.55,
      "label": "answer tap"
    },
    {
      "shot": 4,
      "frame": 314,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.4,
      "label": "heartbeat"
    },
    {
      "shot": 4,
      "frame": 364,
      "file": "sfx/glitch.mp3",
      "volume": 0.28,
      "label": "phone distortion"
    },
    {
      "shot": 5,
      "frame": 425,
      "file": "sfx/car_engine.mp3",
      "volume": 0.2,
      "label": "car engine"
    },
    {
      "shot": 5,
      "frame": 467,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.35,
      "label": "heartbeat"
    },
    {
      "shot": 6,
      "frame": 525,
      "file": "sfx/monitor_off.mp3",
      "volume": 0.35,
      "label": "call ends"
    },
    {
      "shot": 6,
      "frame": 573,
      "file": "sfx/riser.mp3",
      "volume": 0.3,
      "label": "approach riser"
    },
    {
      "shot": 7,
      "frame": 635,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.42,
      "label": "heartbeat"
    },
    {
      "shot": 7,
      "frame": 685,
      "file": "sfx/brake_screech.mp3",
      "volume": 0.55,
      "label": "brake"
    },
    {
      "shot": 8,
      "frame": 745,
      "file": "sfx/car_engine.mp3",
      "volume": 0.3,
      "label": "car engine"
    },
    {
      "shot": 8,
      "frame": 795,
      "file": "sfx/brake_screech.mp3",
      "volume": 0.72,
      "label": "brake screech"
    },
    {
      "shot": 9,
      "frame": 844,
      "file": "sfx/brake_screech.mp3",
      "volume": 0.78,
      "label": "brake screech"
    },
    {
      "shot": 9,
      "frame": 888,
      "file": "sfx/whoosh.mp3",
      "volume": 0.35,
      "label": "skid"
    },
    {
      "shot": 10,
      "frame": 941,
      "file": "sfx/car_door.mp3",
      "volume": 0.62,
      "label": "door opens"
    },
    {
      "shot": 10,
      "frame": 960,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.48,
      "label": "step"
    },
    {
      "shot": 11,
      "frame": 1033,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.42,
      "label": "step"
    },
    {
      "shot": 11,
      "frame": 1061,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.46,
      "label": "step"
    },
    {
      "shot": 11,
      "frame": 1089,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.4,
      "label": "step"
    },
    {
      "shot": 12,
      "frame": 1115,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.45,
      "label": "heartbeat"
    },
    {
      "shot": 12,
      "frame": 1163,
      "file": "sfx/flicker_zap.mp3",
      "volume": 0.56,
      "label": "headlight flicker"
    },
    {
      "shot": 13,
      "frame": 1220,
      "file": "sfx/flicker_zap.mp3",
      "volume": 0.58,
      "label": "flicker"
    },
    {
      "shot": 13,
      "frame": 1240,
      "file": "sfx/flicker_zap.mp3",
      "volume": 0.66,
      "label": "flicker"
    },
    {
      "shot": 13,
      "frame": 1260,
      "file": "sfx/whoosh.mp3",
      "volume": 0.42,
      "label": "vanishes"
    },
    {
      "shot": 14,
      "frame": 1311,
      "file": "sfx/footstep_run.mp3",
      "volume": 0.5,
      "label": "run"
    },
    {
      "shot": 14,
      "frame": 1329,
      "file": "sfx/footstep_run.mp3",
      "volume": 0.54,
      "label": "run"
    },
    {
      "shot": 14,
      "frame": 1347,
      "file": "sfx/footstep_run.mp3",
      "volume": 0.5,
      "label": "run"
    },
    {
      "shot": 14,
      "frame": 1365,
      "file": "sfx/footstep_run.mp3",
      "volume": 0.46,
      "label": "run"
    },
    {
      "shot": 15,
      "frame": 1404,
      "file": "sfx/car_door.mp3",
      "volume": 0.55,
      "label": "door"
    },
    {
      "shot": 15,
      "frame": 1418,
      "file": "sfx/phone_ring.mp3",
      "volume": 0.55,
      "label": "phone rings"
    },
    {
      "shot": 16,
      "frame": 1495,
      "file": "sfx/phone_vibrate.mp3",
      "volume": 0.35,
      "label": "phone"
    },
    {
      "shot": 16,
      "frame": 1515,
      "file": "sfx/glitch.mp3",
      "volume": 0.42,
      "label": "voice glitch"
    },
    {
      "shot": 16,
      "frame": 1543,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.48,
      "label": "heartbeat"
    },
    {
      "shot": 17,
      "frame": 1590,
      "file": "sfx/rain_forest.mp3",
      "volume": 0.3,
      "label": "rain"
    },
    {
      "shot": 17,
      "frame": 1605,
      "file": "sfx/flicker_zap.mp3",
      "volume": 0.35,
      "label": "sign buzz"
    },
    {
      "shot": 17,
      "frame": 1645,
      "file": "sfx/whoosh.mp3",
      "volume": 0.2,
      "label": "wind"
    },
    {
      "shot": 18,
      "frame": 1710,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.42,
      "label": "step"
    },
    {
      "shot": 18,
      "frame": 1740,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.46,
      "label": "step"
    },
    {
      "shot": 18,
      "frame": 1768,
      "file": "sfx/door_open.mp3",
      "volume": 0.38,
      "label": "door creak"
    },
    {
      "shot": 19,
      "frame": 1820,
      "file": "sfx/door_open.mp3",
      "volume": 0.48,
      "label": "door"
    },
    {
      "shot": 19,
      "frame": 1848,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.38,
      "label": "step"
    },
    {
      "shot": 19,
      "frame": 1875,
      "file": "sfx/door_slam.mp3",
      "volume": 0.34,
      "label": "door shuts"
    },
    {
      "shot": 20,
      "frame": 1950,
      "file": "sfx/flicker_zap.mp3",
      "volume": 0.5,
      "label": "flicker"
    },
    {
      "shot": 20,
      "frame": 1986,
      "file": "sfx/flicker_zap.mp3",
      "volume": 0.58,
      "label": "flicker"
    },
    {
      "shot": 20,
      "frame": 2022,
      "file": "sfx/flicker_zap.mp3",
      "volume": 0.48,
      "label": "flicker"
    },
    {
      "shot": 21,
      "frame": 2060,
      "file": "sfx/tv_static.mp3",
      "volume": 0.58,
      "label": "TV static"
    },
    {
      "shot": 21,
      "frame": 2090,
      "file": "sfx/monitor_off.mp3",
      "volume": 0.25,
      "label": "power surge"
    },
    {
      "shot": 22,
      "frame": 2180,
      "file": "sfx/tv_static.mp3",
      "volume": 0.28,
      "label": "TV static"
    },
    {
      "shot": 22,
      "frame": 2225,
      "file": "sfx/glitch.mp3",
      "volume": 0.3,
      "label": "news interference"
    },
    {
      "shot": 23,
      "frame": 2300,
      "file": "sfx/whoosh.mp3",
      "volume": 0.48,
      "label": "turn"
    },
    {
      "shot": 23,
      "frame": 2320,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.42,
      "label": "heartbeat"
    },
    {
      "shot": 24,
      "frame": 2425,
      "file": "sfx/whisper.mp3",
      "volume": 0.5,
      "label": "whisper"
    },
    {
      "shot": 24,
      "frame": 2465,
      "file": "sfx/flicker_zap.mp3",
      "volume": 0.4,
      "label": "flicker"
    },
    {
      "shot": 25,
      "frame": 2550,
      "file": "sfx/door_open.mp3",
      "volume": 0.55,
      "label": "door"
    },
    {
      "shot": 25,
      "frame": 2580,
      "file": "sfx/cctv_hum.mp3",
      "volume": 0.34,
      "label": "CCTV hum"
    },
    {
      "shot": 26,
      "frame": 2650,
      "file": "sfx/cctv_hum.mp3",
      "volume": 0.44,
      "label": "CCTV hum"
    },
    {
      "shot": 26,
      "frame": 2695,
      "file": "sfx/glitch.mp3",
      "volume": 0.28,
      "label": "monitor glitch"
    },
    {
      "shot": 27,
      "frame": 2750,
      "file": "sfx/cctv_hum.mp3",
      "volume": 0.4,
      "label": "CCTV hum"
    },
    {
      "shot": 27,
      "frame": 2778,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.35,
      "label": "heartbeat"
    },
    {
      "shot": 28,
      "frame": 2850,
      "file": "sfx/cctv_hum.mp3",
      "volume": 0.34,
      "label": "CCTV hum"
    },
    {
      "shot": 28,
      "frame": 2876,
      "file": "sfx/glitch.mp3",
      "volume": 0.4,
      "label": "figure appears"
    },
    {
      "shot": 28,
      "frame": 2900,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.45,
      "label": "heartbeat"
    },
    {
      "shot": 29,
      "frame": 2963,
      "file": "sfx/riser.mp3",
      "volume": 0.42,
      "label": "riser"
    },
    {
      "shot": 29,
      "frame": 3007,
      "file": "sfx/glitch.mp3",
      "volume": 0.52,
      "label": "glitch"
    },
    {
      "shot": 30,
      "frame": 3070,
      "file": "sfx/glitch.mp3",
      "volume": 0.36,
      "label": "glitch"
    },
    {
      "shot": 30,
      "frame": 3102,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.44,
      "label": "heartbeat"
    },
    {
      "shot": 31,
      "frame": 3168,
      "file": "sfx/glitch.mp3",
      "volume": 0.48,
      "label": "glitch"
    },
    {
      "shot": 31,
      "frame": 3190,
      "file": "sfx/sting.mp3",
      "volume": 0.52,
      "label": "sting"
    },
    {
      "shot": 32,
      "frame": 3266,
      "file": "sfx/monitor_off.mp3",
      "volume": 0.62,
      "label": "monitors off"
    },
    {
      "shot": 32,
      "frame": 3315,
      "file": "sfx/door_slam.mp3",
      "volume": 0.3,
      "label": "door"
    },
    {
      "shot": 33,
      "frame": 3370,
      "file": "sfx/old_phone_ring.mp3",
      "volume": 0.46,
      "label": "phone rings"
    },
    {
      "shot": 33,
      "frame": 3402,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.38,
      "label": "heartbeat"
    },
    {
      "shot": 34,
      "frame": 3477,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.42,
      "label": "step"
    },
    {
      "shot": 34,
      "frame": 3503,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.44,
      "label": "step"
    },
    {
      "shot": 34,
      "frame": 3529,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.42,
      "label": "step"
    },
    {
      "shot": 34,
      "frame": 3553,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.46,
      "label": "step"
    },
    {
      "shot": 35,
      "frame": 3570,
      "file": "sfx/ticking.mp3",
      "volume": 0.3,
      "label": "clock ticks"
    },
    {
      "shot": 35,
      "frame": 3582,
      "file": "sfx/old_phone_ring.mp3",
      "volume": 0.35,
      "label": "phone rings"
    },
    {
      "shot": 36,
      "frame": 3675,
      "file": "sfx/ticking.mp3",
      "volume": 0.38,
      "label": "clock ticks"
    },
    {
      "shot": 36,
      "frame": 3705,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.34,
      "label": "heartbeat"
    },
    {
      "shot": 37,
      "frame": 3788,
      "file": "sfx/phone_click.mp3",
      "volume": 0.58,
      "label": "answer"
    },
    {
      "shot": 37,
      "frame": 3815,
      "file": "sfx/glitch.mp3",
      "volume": 0.3,
      "label": "line noise"
    },
    {
      "shot": 38,
      "frame": 3895,
      "file": "sfx/glitch.mp3",
      "volume": 0.36,
      "label": "voice glitch"
    },
    {
      "shot": 38,
      "frame": 3933,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.46,
      "label": "heartbeat"
    },
    {
      "shot": 39,
      "frame": 3990,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.44,
      "label": "heartbeat"
    },
    {
      "shot": 39,
      "frame": 4028,
      "file": "sfx/whoosh.mp3",
      "volume": 0.34,
      "label": "spin"
    },
    {
      "shot": 40,
      "frame": 4099,
      "file": "sfx/door_slam.mp3",
      "volume": 0.72,
      "label": "door slams"
    },
    {
      "shot": 40,
      "frame": 4129,
      "file": "sfx/locks.mp3",
      "volume": 0.62,
      "label": "locks"
    },
    {
      "shot": 41,
      "frame": 4200,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.42,
      "label": "heartbeat"
    },
    {
      "shot": 41,
      "frame": 4236,
      "file": "sfx/flicker_zap.mp3",
      "volume": 0.36,
      "label": "flicker"
    },
    {
      "shot": 42,
      "frame": 4350,
      "file": "sfx/sting.mp3",
      "volume": 0.4,
      "label": "photo sting"
    },
    {
      "shot": 43,
      "frame": 4478,
      "file": "sfx/phone_ring.mp3",
      "volume": 0.52,
      "label": "phone rings"
    },
    {
      "shot": 43,
      "frame": 4490,
      "file": "sfx/phone_vibrate.mp3",
      "volume": 0.38,
      "label": "vibrate"
    },
    {
      "shot": 44,
      "frame": 4632,
      "file": "sfx/phone_click.mp3",
      "volume": 0.58,
      "label": "answer"
    },
    {
      "shot": 44,
      "frame": 4650,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.46,
      "label": "heartbeat"
    },
    {
      "shot": 45,
      "frame": 4786,
      "file": "sfx/glitch.mp3",
      "volume": 0.3,
      "label": "voice glitch"
    },
    {
      "shot": 45,
      "frame": 4810,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.5,
      "label": "heartbeat"
    },
    {
      "shot": 46,
      "frame": 4930,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.48,
      "label": "heartbeat"
    },
    {
      "shot": 46,
      "frame": 4966,
      "file": "sfx/heartbeat.mp3",
      "volume": 0.54,
      "label": "heartbeat"
    },
    {
      "shot": 47,
      "frame": 5110,
      "file": "sfx/knock.mp3",
      "volume": 0.82,
      "label": "knock 1"
    },
    {
      "shot": 47,
      "frame": 5138,
      "file": "sfx/knock.mp3",
      "volume": 0.88,
      "label": "knock 2"
    },
    {
      "shot": 47,
      "frame": 5166,
      "file": "sfx/knock.mp3",
      "volume": 0.9,
      "label": "knock 3"
    },
    {
      "shot": 48,
      "frame": 5252,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.42,
      "label": "step"
    },
    {
      "shot": 48,
      "frame": 5282,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.44,
      "label": "step"
    },
    {
      "shot": 48,
      "frame": 5312,
      "file": "sfx/footstep_dirt.mp3",
      "volume": 0.4,
      "label": "step"
    },
    {
      "shot": 48,
      "frame": 5320,
      "file": "sfx/riser.mp3",
      "volume": 0.48,
      "label": "riser"
    },
    {
      "shot": 48,
      "frame": 5366,
      "file": "sfx/door_open.mp3",
      "volume": 0.35,
      "label": "handle"
    },
    {
      "shot": 48,
      "frame": 5380,
      "file": "sfx/title_boom.mp3",
      "volume": 0.72,
      "label": "final boom"
    }
  ],
  "music": {
    "file": "music/score.mp3",
    "start": 0,
    "duration": 5400,
    "volume": 0.34
  },
  "voiceVolume": 0.95
};
