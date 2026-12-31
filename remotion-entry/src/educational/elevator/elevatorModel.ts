// Cartoon 3D model of a traction elevator cutaway used by the 15 s demo.
import {
  arcTorus,
  box,
  capsule,
  cylinder,
  roundedBox,
  sphere,
  torus,
  type MeshData,
} from "../../studio/cartoon/primitives";
import type {LightDef, MaterialDef} from "../../studio/cartoon/materials";
import type {SceneModel, SceneNodeDef, SceneObjectDef} from "../../studio/cartoon/scene";
import type {RGB} from "../../studio/cartoon/math";
import {RIG} from "./elevatorRig";

const PI = Math.PI;

const materials: Record<string, MaterialDef> = {
  wall: {color: [0.22, 0.32, 0.48], roughness: 0.85, specular: 0.2, rim: 0.5},
  wallBack: {color: [0.14, 0.22, 0.36], roughness: 0.9, specular: 0.1, rim: 0.35},
  floor: {color: [0.36, 0.42, 0.54], roughness: 0.88, specular: 0.2, contactReceiver: true, rim: 0.22},
  floorDark: {color: [0.24, 0.29, 0.41], roughness: 0.85, specular: 0.2, rim: 0.3},
  facade: {color: [0.84, 0.76, 0.62], roughness: 0.8, specular: 0.2, rim: 0.25},
  facadeTrim: {color: [1.0, 0.76, 0.30], roughness: 0.4, specular: 0.7, rim: 0.4},
  lobbyMat: {color: [0.55, 0.20, 0.24], roughness: 0.95, specular: 0.1, rim: 0.18},
  steel: {color: [0.66, 0.74, 0.84], roughness: 0.38, specular: 0.85},
  darkSteel: {color: [0.20, 0.25, 0.34], roughness: 0.5, specular: 0.55},
  rail: {color: [0.78, 0.84, 0.92], roughness: 0.3, specular: 0.9},
  rope: {color: [0.27, 0.26, 0.30], roughness: 0.86, specular: 0.18, rim: 0.4},
  sheave: {color: [1.0, 0.60, 0.22], roughness: 0.38, specular: 0.65},
  sheaveSpoke: {color: [1.0, 0.83, 0.42], roughness: 0.32, specular: 0.7},
  sheaveMark: {color: [0.95, 0.25, 0.24], roughness: 0.4, specular: 0.5},
  gearbox: {color: [0.22, 0.50, 0.60], roughness: 0.5, specular: 0.55},
  motor: {color: [0.25, 0.68, 0.64], roughness: 0.45, specular: 0.7},
  cabin: {color: [0.96, 0.44, 0.30], roughness: 0.55, specular: 0.45},
  cabinDark: {color: [0.24, 0.29, 0.40], roughness: 0.6, specular: 0.45},
  cabinInterior: {color: [0.90, 0.82, 0.64], emission: [0.08, 0.06, 0.03], unlit: true, roughness: 0.8, specular: 0.15},
  cabinGold: {color: [0.97, 0.75, 0.31], roughness: 0.35, specular: 0.75},
  counterweight: {color: [0.28, 0.54, 0.90], roughness: 0.55, specular: 0.5},
  cwGroove: {color: [0.14, 0.30, 0.56], roughness: 0.6, specular: 0.3},
  buffer: {color: [0.96, 0.52, 0.18], roughness: 0.5, specular: 0.4},
  indicatorAmber: {color: [1, 0.68, 0.2], emission: [0.85, 0.42, 0.05], unlit: true, noOutline: true, castShadow: false},
  indicatorGreen: {color: [0.4, 1, 0.62], emission: [0.25, 0.85, 0.42], unlit: true, noOutline: true, castShadow: false},
  cabinLamp: {color: [1, 0.88, 0.62], emission: [1.0, 0.78, 0.4], unlit: true, noOutline: true, castShadow: false},
  skin: {color: [0.96, 0.74, 0.55], unlit: true, roughness: 0.7, specular: 0.25},
  hair: {color: [0.17, 0.12, 0.10], roughness: 0.8, specular: 0.25},
  shirt: {color: [0.16, 0.76, 0.74], roughness: 0.65, specular: 0.3},
  pants: {color: [0.15, 0.20, 0.36], roughness: 0.8, specular: 0.2},
  shoes: {color: [0.09, 0.10, 0.14], roughness: 0.7, specular: 0.35},
  eye: {color: [0.06, 0.07, 0.10], roughness: 0.4, specular: 0.4},
};

const meshes: Record<string, MeshData> = {
  backWall: box(5, 14.8, 0.28),
  sideWall: box(0.28, 14.8, 2.78),
  floorSlab: box(7.6, 0.26, 5.4),
  landing: box(1.2, 0.24, 2.78),
  facadeLeft: box(0.75, 14.8, 0.16),
  facadeRight: box(2.65, 14.8, 0.16),
  facadeTop: box(1.6, 12.65, 0.16),
  facadeBand: box(5.0, 0.12, 0.06),
  doorPanel: box(0.8, 2.15, 0.08),
  doorFrameSide: box(0.14, 2.16, 0.1),
  doorFrameTop: box(1.88, 0.16, 0.1),
  indicatorPanel: box(0.52, 0.2, 0.08),
  indicatorLight: box(0.17, 0.065, 0.035),
  callPanel: box(0.2, 0.32, 0.06),
  callButton: box(0.09, 0.06, 0.03),
  lobbyMat: box(2.3, 0.05, 1.0),
  machineFloor: box(5.0, 0.25, 2.78),
  rail: box(0.12, 12.0, 0.12),
  buffer: cylinder(0.16, 0.16, 0.42, 16),
  bufferCw: cylinder(0.14, 0.14, 0.3, 16),
  bedplate: box(3.6, 0.2, 1.15),
  gearbox: roundedBox(1.05, 0.72, 0.64, 5, 8),
  motor: cylinder(0.36, 0.36, 0.86, 28),
  motorCap: cylinder(0.3, 0.3, 0.1, 22),
  motorRing: torus(0.385, 0.045, 28, 8),
  axle: cylinder(0.13, 0.13, 0.5, 18),
  sheaveWheel: cylinder(0.84, 0.84, 0.3, 36),
  sheaveSpoke: box(1.62, 0.16, 0.34),
  sheaveMark: box(0.26, 0.19, 0.35),
  sheaveHub: cylinder(0.2, 0.2, 0.42, 20),
  ropeArc: arcTorus(RIG.sheave.radius, RIG.ropeMinor, PI / 2, PI * 1.5, 36, 10),
  ropeUnit: cylinder(RIG.ropeMinor, RIG.ropeMinor, 1, 10, true),
  cabinBack: box(1.86, 2.32, 0.12),
  cabinSide: box(0.12, 2.32, 1.5),
  cabinRoof: box(1.98, 0.16, 1.62),
  cabinFloor: box(1.95, 0.16, 1.62),
  cabinInterior: box(1.62, 2.0, 0.06),
  cabinPost: box(0.1, 2.32, 0.1),
  cabinBeam: box(1.86, 0.12, 0.1),
  cabinLight: box(0.9, 0.05, 0.08),
  cabinHitch: box(0.3, 0.18, 0.5),
  cabinSill: box(1.95, 0.08, 0.1),
  cwBody: roundedBox(0.72, 2.1, 0.44, 6, 8),
  cwCap: box(0.78, 0.12, 0.5),
  cwGroove: box(0.74, 0.035, 0.46),
  cwHitch: box(0.26, 0.16, 0.45),
  torso: roundedBox(0.44, 0.56, 0.27, 5, 8),
  hips: roundedBox(0.36, 0.24, 0.26, 5, 6),
  head: sphere(0.23, 24, 16),
  hair: sphere(0.238, 24, 16),
  face: sphere(0.17, 20, 14),
  eye: sphere(0.022, 12, 8),
  smile: box(0.085, 0.018, 0.03),
  arm: capsule(0.078, 0.4, 14, 4),
  hand: sphere(0.075, 14, 10),
  leg: capsule(0.095, 0.42, 14, 4),
  shoe: roundedBox(0.19, 0.12, 0.32, 5, 6),
};

const nodes: SceneNodeDef[] = [
  {id: "root"},
  {id: "doorLeft", parent: "root", transform: {position: [-1.35, 1.075, RIG.door.z]}},
  {id: "doorRight", parent: "root", transform: {position: [-0.55, 1.075, RIG.door.z]}},
  {id: "sheave", parent: "root", transform: {position: [RIG.sheave.x, RIG.sheave.y, RIG.sheave.z]}},
  {id: "cabin", parent: "root", transform: {position: [RIG.cabin.x, RIG.cabin.startY, 0]}},
  {id: "counterweight", parent: "root", transform: {position: [RIG.counterweight.x, RIG.counterweight.startY, 0]}},
  {id: "ropeCabinA", parent: "root"},
  {id: "ropeCabinB", parent: "root"},
  {id: "ropeCwA", parent: "root"},
  {id: "ropeCwB", parent: "root"},
];

const objects: SceneObjectDef[] = [];

function add(
  id: string,
  mesh: string,
  material: string,
  node = "root",
  transform?: SceneObjectDef["transform"],
  extra?: Partial<SceneObjectDef>,
) {
  objects.push({id, mesh, material, node, transform, ...extra});
}

// ---------------------------------------------------------------- structure
add("backWall", "backWall", "wallBack", "root", {position: [0, 7.4, RIG.backZ + 0.02]});
add("sideWallL", "sideWall", "wall", "root", {position: [-2.34, 7.4, 0.05]}, {clip: true});
add("sideWallR", "sideWall", "wall", "root", {position: [2.34, 7.4, 0.05]}, {clip: true});
add("facadeLeft", "facadeLeft", "facade", "root", {position: [-2.125, 7.4, 1.52]}, {clip: true});
add("facadeRight", "facadeRight", "facade", "root", {position: [1.175, 7.4, 1.52]}, {clip: true});
add("facadeTop", "facadeTop", "facade", "root", {position: [-0.95, 8.475, 1.52]}, {clip: true});
add("facadeBandA", "facadeBand", "facadeTrim", "root", {position: [0, 4.4, 1.63]}, {clip: true});
add("facadeBandB", "facadeBand", "facadeTrim", "root", {position: [0, 10.5, 1.63]}, {clip: true});
add("lobbyMat", "lobbyMat", "lobbyMat", "root", {position: [-0.95, 0.025, 2.35]});
add("floor", "floorSlab", "floor", "root", {position: [0, -0.13, 1.07]});
add("landingL", "landing", "floor", "root", {position: [-3.08, 6.88, 0.05]});
add("landingR", "landing", "floor", "root", {position: [3.08, 6.88, 0.05]});
add("machineFloor", "machineFloor", "floor", "root", {position: [0, 12.225, 0.05]});

// Door frame + indicator (peel with the facade during the cutaway wipe).
add("doorFrameL", "doorFrameSide", "facadeTrim", "root", {position: [-1.8, 1.12, 1.64]}, {clip: true});
add("doorFrameR", "doorFrameSide", "facadeTrim", "root", {position: [-0.1, 1.12, 1.64]}, {clip: true});
add("doorFrameT", "doorFrameTop", "facadeTrim", "root", {position: [-0.95, 2.23, 1.64]}, {clip: true});
add("indicatorPanel", "indicatorPanel", "darkSteel", "root", {position: [-0.95, 2.62, 1.63]}, {clip: true});
add("indicatorAmber", "indicatorLight", "indicatorAmber", "root", {position: [-0.95, 2.62, 1.69]}, {clip: true});
add("indicatorGreen", "indicatorLight", "indicatorGreen", "root", {position: [-0.95, 2.62, 1.69]}, {clip: true, visible: false});
add("doorLeft", "doorPanel", "steel", "doorLeft", undefined, {clip: true});
add("doorRight", "doorPanel", "steel", "doorRight", undefined, {clip: true});
add("callPanel", "callPanel", "darkSteel", "root", {position: [0.05, 1.15, 1.63]}, {clip: true});
add("callButton", "callButton", "indicatorAmber", "root", {position: [0.05, 1.23, 1.68]}, {clip: true});

// Guide rails, buffers.
for (const [i, x] of [[-2.05], [0.1], [0.49], [1.41]].entries()) {
  add(`rail${i}`, "rail", "rail", "root", {position: [x[0], 6.0, -1.2]});
}
add("cabinBuffer", "buffer", "buffer", "root", {position: [-0.95, 0.21, 0]});
add("cwBuffer", "bufferCw", "buffer", "root", {position: [0.95, 0.15, 0]});

// ------------------------------------------------------------- machine room
add("bedplate", "bedplate", "darkSteel", "root", {position: [0.3, 12.45, -0.25]});
add("gearbox", "gearbox", "gearbox", "root", {position: [0.92, 13.35, -0.47]});
add("motor", "motor", "motor", "root", {position: [1.62, 13.35, -0.47], rotation: [0, 0, PI / 2]});
add("motorCap", "motorCap", "darkSteel", "root", {position: [2.09, 13.35, -0.47], rotation: [0, 0, PI / 2]});
for (const [i, x] of [1.36, 1.62, 1.88].entries()) {
  add(`motorRing${i}`, "motorRing", "darkSteel", "root", {position: [x, 13.35, -0.47], rotation: [0, 0, PI / 2]});
}
add("axle", "axle", "rail", "root", {position: [0, 13.35, -0.22], rotation: [PI / 2, 0, 0]});

add("sheaveWheel", "sheaveWheel", "sheave", "sheave", {rotation: [PI / 2, 0, 0]});
add("sheaveSpokeA", "sheaveSpoke", "sheaveSpoke", "sheave");
add("sheaveSpokeB", "sheaveSpoke", "sheaveSpoke", "sheave", {rotation: [0, 0, PI / 2]});
add("sheaveMark", "sheaveMark", "sheaveMark", "sheave", {position: [0.58, 0, 0]});
add("sheaveHub", "sheaveHub", "darkSteel", "sheave", {rotation: [PI / 2, 0, 0]});

// Rope arcs over the sheave and the four vertical rope spans.
for (const [i, z] of [-RIG.ropeZ, RIG.ropeZ].entries()) {
  add(`ropeArc${i}`, "ropeArc", "rope", "root", {position: [0, RIG.sheave.y, z]});
}
add("ropeCabinA", "ropeUnit", "rope", "ropeCabinA");
add("ropeCabinB", "ropeUnit", "rope", "ropeCabinB");
add("ropeCwA", "ropeUnit", "rope", "ropeCwA");
add("ropeCwB", "ropeUnit", "rope", "ropeCwB");

// -------------------------------------------------------------------- cabin
add("cabinBack", "cabinBack", "cabin", "cabin", {position: [0, 0, -0.74]});
add("cabinInterior", "cabinInterior", "cabinInterior", "cabin", {position: [0, 0, -0.65]});
add("cabinSideL", "cabinSide", "cabin", "cabin", {position: [-0.87, 0, 0]});
add("cabinSideR", "cabinSide", "cabin", "cabin", {position: [0.87, 0, 0]});
add("cabinRoof", "cabinRoof", "cabin", "cabin", {position: [0, 1.16, 0]});
add("cabinFloor", "cabinFloor", "cabinDark", "cabin", {position: [0, -1.16, 0]});
add("cabinPostL", "cabinPost", "cabinGold", "cabin", {position: [-0.88, 0, 0.76]});
add("cabinPostR", "cabinPost", "cabinGold", "cabin", {position: [0.88, 0, 0.76]});
add("cabinBeam", "cabinBeam", "cabinGold", "cabin", {position: [0, 1.06, 0.76]});
add("cabinSill", "cabinSill", "cabinGold", "cabin", {position: [0, -1.12, 0.76]});
add("cabinLight", "cabinLight", "cabinLamp", "cabin", {position: [0, 1.03, 0.32]});
add("cabinHitch", "cabinHitch", "darkSteel", "cabin", {position: [0.05, RIG.cabin.attachmentY, 0]});

// ------------------------------------------------------------ counterweight
add("cwBody", "cwBody", "counterweight", "counterweight");
add("cwCapTop", "cwCap", "cabinGold", "counterweight", {position: [0, 1.02, 0]});
add("cwCapBottom", "cwCap", "cabinGold", "counterweight", {position: [0, -1.03, 0]});
for (const [i, y] of [-0.5, 0, 0.5].entries()) {
  add(`cwGroove${i}`, "cwGroove", "cwGroove", "counterweight", {position: [0, y, 0]});
}
add("cwHitch", "cwHitch", "darkSteel", "counterweight", {position: [-0.05, RIG.counterweight.attachmentY, 0]});

// --------------------------------------------------------------- characters
function addCharacter(prefix: string, parent: string, rootTransform: NonNullable<SceneObjectDef["transform"]>) {
  nodes.push(
    {id: prefix, parent, transform: rootTransform},
    {id: `${prefix}Torso`, parent: prefix, transform: {position: [0, 0.96, 0]}},
    {id: `${prefix}Head`, parent: `${prefix}Torso`, transform: {position: [0, 0.46, 0]}},
    {id: `${prefix}ArmL`, parent: `${prefix}Torso`, transform: {position: [-0.29, 0.21, 0], rotation: [0, 0, -0.14]}},
    {id: `${prefix}ArmR`, parent: `${prefix}Torso`, transform: {position: [0.29, 0.21, 0], rotation: [0, 0, 0.14]}},
    {id: `${prefix}LegL`, parent: prefix, transform: {position: [-0.11, 0.64, 0]}},
    {id: `${prefix}LegR`, parent: prefix, transform: {position: [0.11, 0.64, 0]}},
  );
  add(`${prefix}Torso`, "torso", "shirt", `${prefix}Torso`);
  add(`${prefix}Hips`, "hips", "pants", `${prefix}Torso`, {position: [0, -0.35, 0]});
  add(`${prefix}Head`, "head", "skin", `${prefix}Head`);
  add(`${prefix}Hair`, "hair", "hair", `${prefix}Head`);
  add(`${prefix}Face`, "face", "skin", `${prefix}Head`, {position: [0, -0.015, 0.145], scale: [0.95, 1.03, 0.7]});
  add(`${prefix}EyeL`, "eye", "eye", `${prefix}Head`, {position: [-0.062, 0.01, 0.252]});
  add(`${prefix}EyeR`, "eye", "eye", `${prefix}Head`, {position: [0.062, 0.01, 0.252]});
  add(`${prefix}Smile`, "smile", "eye", `${prefix}Head`, {position: [0, -0.085, 0.252]});
  for (const side of ["ArmL", "ArmR"]) {
    add(`${prefix}${side}Mesh`, "arm", "shirt", `${prefix}${side}`, {position: [0, -0.24, 0]});
    add(`${prefix}${side}Hand`, "hand", "skin", `${prefix}${side}`, {position: [0, -0.49, 0]});
  }
  for (const side of ["LegL", "LegR"]) {
    add(`${prefix}${side}Mesh`, "leg", "pants", `${prefix}${side}`, {position: [0, -0.3, 0]});
    add(`${prefix}${side}Shoe`, "shoe", "shoes", `${prefix}${side}`, {position: [0, -0.58, 0.06]});
  }
}

addCharacter("walker", "root", {position: [RIG.person.startX, 0, RIG.person.lobbyZ], rotation: [0, -PI / 2, 0]});
addCharacter("rider", "cabin", {position: [0.02, -1.08, 0.02]});

// Posed parts start hidden on the rider until the cutaway begins.
const riderSet = new Set(objects.filter((object) => object.node.startsWith("rider")).map((object) => object.id));
const riderObjectIds = objects.filter((object) => riderSet.has(object.id)).map((object) => object.id);
const walkerObjectIds = objects.filter((object) => object.node.startsWith("walker")).map((object) => object.id);
for (const object of objects) {
  if (riderSet.has(object.id)) object.visible = false;
}

const lights: LightDef = {
  directional: {direction: [-0.42, -0.86, -0.5], color: [1.0, 0.94, 0.83], intensity: 1.08},
  ambient: {color: [0.48, 0.60, 0.78], intensity: 0.68},
  rim: {color: [0.36, 0.86, 1.0], intensity: 0.45, power: 2.7},
  shadow: {enabled: true, center: [0, 7.2, 0], size: 10.4, distance: 26, resolution: 2048, bias: 0.0032},
};

const background: RGB = [0.032, 0.058, 0.115];

export const elevatorModel: SceneModel = {
  nodes,
  objects,
  meshes,
  materials,
  lights,
  background,
  bands: 3,
  bloom: {threshold: 0.72, strength: 0.5},
  outline: {color: [0.045, 0.06, 0.1], thickness: 1.4, strength: 1.0, normalThreshold: 0.34, depthThreshold: 0.012},
};

export const riderIds = riderObjectIds;
export const walkerIds = walkerObjectIds;
