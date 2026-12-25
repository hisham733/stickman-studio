import type { CharacterCasting, CharacterConfig } from "./types";
import type { CharacterRegistry } from "./characterRegistries";

export const BUILTIN_CHARACTERS: readonly CharacterConfig[] = [
  {
    id: "hero",
    name: "Mara",
    palette: {
      body: "#d8b48b",
      skin: "#f1c59c",
      accent: "#f0a83a",
      outline: "#11161f",
    },
    headShape: "round",
    accessory: "scarf",
    defaultPose: "stand",
    defaultExpression: "determined",
    defaultMotion: "idle",
    scale: 1,
  },
  {
    id: "partner",
    name: "Tariq",
    palette: {
      body: "#aa8462",
      skin: "#cf9f78",
      accent: "#3fb5a6",
      outline: "#0d151b",
    },
    headShape: "round",
    accessory: "cap",
    defaultPose: "stand",
    defaultExpression: "neutral",
    defaultMotion: "idle",
    scale: 1,
  },
  {
    id: "rival",
    name: "Vex",
    palette: {
      body: "#95796b",
      skin: "#e2ae8e",
      accent: "#db5353",
      outline: "#160d10",
    },
    headShape: "square",
    accessory: "none",
    defaultPose: "guard",
    defaultExpression: "smug",
    defaultMotion: "idle",
    scale: 1,
  },
  {
    id: "worker",
    name: "Bram",
    palette: {
      body: "#9f7b55",
      skin: "#c9956d",
      accent: "#efcf5c",
      outline: "#17140e",
    },
    headShape: "round",
    accessory: "helmet",
    defaultPose: "stand",
    defaultExpression: "neutral",
    defaultMotion: "idle",
    scale: 1,
  },
  {
    id: "wanderer",
    name: "Noor",
    palette: {
      body: "#b6997b",
      skin: "#e5ba94",
      accent: "#8c74df",
      outline: "#100e1b",
    },
    headShape: "round",
    accessory: "backpack",
    defaultPose: "stand",
    defaultExpression: "thinking",
    defaultMotion: "idle",
    scale: 1,
  },
];

export const registerBuiltInCharacters = (registry: CharacterRegistry): void => {
  for (const character of BUILTIN_CHARACTERS) {
    if (!registry.has(character.id)) {
      registry.register(character);
    }
  }
};

export const resolveCharacterConfig = (
  casting: CharacterCasting,
  registry: CharacterRegistry,
): CharacterConfig => {
  const base = registry.require(casting.libraryId);
  return {
    id: base.id,
    name: casting.name ?? base.name,
    palette: {
      ...base.palette,
      ...(casting.palette ?? {}),
    },
    headShape: casting.headShape ?? base.headShape,
    accessory: casting.accessory ?? base.accessory,
    defaultPose: casting.defaultPose ?? base.defaultPose,
    defaultExpression: casting.defaultExpression ?? base.defaultExpression,
    defaultMotion: casting.defaultMotion ?? base.defaultMotion,
    scale: casting.scale ?? base.scale,
  };
};
