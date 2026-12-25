import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { SHOTS, TOTAL_FRAMES, FPS, type ShotId } from "./theme";
import { Shot01Desert, Shot02Map, Shot03Pickaxes } from "./Act1";
import { Shot04SurfaceDig, Shot05AClose, Shot06BAbandons, Shot07BNewHole, Shot08Timelapse, Shot09AHardRock, Shot10BLaughs, Shot11BLeaves } from "./Act2";
import { Shot12Clang, Shot13AHolds, Shot14ClearRubble, Shot15GoldLight, Shot16Cavern, Shot17Celebrate } from "./Act3";
import { Shot18BRush, Shot19BSeesGold, Shot20BLooksBack, Shot21Cutaway } from "./Act4";
import { Shot22BFall, Shot23Ending, Shot24FinalCard } from "./Act5";

const Placeholder: React.FC<{ title: string }> = ({ title }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: `linear-gradient(${140 + f}deg,#2a1310,#8a4a22)` }}>
      <div style={{ color: "#ffe8c0", fontFamily: "serif", fontSize: 64, margin: "auto", opacity: 0.7 }}>{title}</div>
    </AbsoluteFill>
  );
};

const REGISTRY: Partial<Record<ShotId, React.FC>> = {
  s01_desert: Shot01Desert,
  s02_map: Shot02Map,
  s03_pickaxes: Shot03Pickaxes,
  s04_surface_dig: Shot04SurfaceDig,
  s05_a_close: Shot05AClose,
  s06_b_abandons: Shot06BAbandons,
  s07_b_new_hole: Shot07BNewHole,
  s08_timelapse: Shot08Timelapse,
  s09_a_hardrock: Shot09AHardRock,
  s10_b_laughs: Shot10BLaughs,
  s11_b_leaves: Shot11BLeaves,
  s12_clang: Shot12Clang,
  s13_a_freeze: Shot13AHolds,
  s14_clear_rubble: Shot14ClearRubble,
  s15_gold_light: Shot15GoldLight,
  s16_cavern: Shot16Cavern,
  s17_celebrate: Shot17Celebrate,
  s18_b_rush: Shot18BRush,
  s19_b_sees_gold: Shot19BSeesGold,
  s20_b_looks_back: Shot20BLooksBack,
  s21_cutaway: Shot21Cutaway,
  s22_b_realization: Shot22BFall,
  s23_ending: Shot23Ending,
  s24_final_card: Shot24FinalCard,
};

export const TheLastInch: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Audio src={staticFile("last-inch/audio/final_mix.wav")} volume={1} />
      {SHOTS.map((shot) => {
        const Comp = REGISTRY[shot.id];
        return (
          <Sequence key={shot.id} from={shot.start} durationInFrames={shot.duration} name={`${shot.id}`}>
            {Comp ? <Comp /> : <Placeholder title={`${shot.n}. ${shot.title}`} />}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export { TOTAL_FRAMES, FPS };
