export type Scene = {
  id: string;
  title: string;
  start: number;
  end: number;
};

export type Shot = {
  n: number;
  id: string;
  scene: string;
  sceneIndex: number;
  start: number;
  end: number;
  duration: number;
  visual: string;
  title: string;
  action: string;
  camera: string;
};

export type Voice = {
  id: string;
  scene: string;
  speaker: string;
  text: string;
  file: string;
  start: number;
  end: number;
  duration: number;
};

export type Caption = {
  id: string;
  voice: string;
  speaker: string;
  text: string;
  start: number;
  end: number;
};

export type Sfx = {
  shot: number;
  frame: number;
  file: string;
  volume: number;
  label: string;
};

export type Timeline = {
  title: string;
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  durationSeconds: number;
  scenes: Scene[];
  shots: Shot[];
  voices: Voice[];
  captions: Caption[];
  sfx: Sfx[];
  music: { file: string; start: number; duration: number; volume: number };
  voiceVolume: number;
};
