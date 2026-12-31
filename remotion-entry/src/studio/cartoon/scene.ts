import {
  mat4FromTransform,
  mat4Multiply,
  type Camera,
  type Mat4,
  type RGB,
  type Transform,
  type V3,
} from "./math";
import type {MeshData} from "./primitives";
import type {BloomConfig, LightDef, MaterialDef, OutlineConfig} from "./materials";

export type SceneNodeDef = {
  id: string;
  parent?: string;
  transform?: Transform;
};

export type SceneObjectDef = {
  id: string;
  mesh: string;
  material: string;
  node: string;
  transform?: Transform;
  clip?: boolean;
  visible?: boolean;
  castShadow?: boolean;
};

export type SceneModel = {
  nodes: readonly SceneNodeDef[];
  objects: readonly SceneObjectDef[];
  meshes: Record<string, MeshData>;
  materials: Record<string, MaterialDef>;
  lights: LightDef;
  background: RGB;
  bands?: number;
  bloom?: BloomConfig;
  outline?: OutlineConfig;
};

export type ClipPlane = {
  enabled: boolean;
  normal: V3;
  distance: number;
};

export type ContactShadow = {
  position: V3;
  radius: number;
  strength: number;
};

export type Particle = {
  position: V3;
  size: number;
  color: RGB;
};

export type Pose = {
  camera: Camera;
  transforms?: Record<string, Transform>;
  visible?: Record<string, boolean>;
  clip?: ClipPlane;
  contactShadows?: readonly ContactShadow[];
  particles?: readonly Particle[];
  bands?: number;
  bloom?: BloomConfig | null;
  outline?: Partial<OutlineConfig>;
};

const nodeMap = new WeakMap<SceneModel, Map<string, SceneNodeDef>>();

function getNodeMap(model: SceneModel) {
  let map = nodeMap.get(model);
  if (!map) {
    map = new Map(model.nodes.map((node) => [node.id, node]));
    nodeMap.set(model, map);
  }
  return map;
}

export function validateScene(model: SceneModel): void {
  const nodes = getNodeMap(model);
  if (nodes.size !== model.nodes.length) throw new Error("Duplicate cartoon scene node id");
  for (const node of model.nodes) {
    if (node.parent !== undefined && !nodes.has(node.parent)) {
      throw new Error(`Cartoon node ${node.id} references missing parent ${node.parent}`);
    }
  }
  // Detect parent cycles once per model.
  const state = new Map<string, number>();
  const visit = (id: string) => {
    const mark = state.get(id) ?? 0;
    if (mark === 1) throw new Error(`Cartoon node cycle at ${id}`);
    if (mark === 2) return;
    state.set(id, 1);
    const parent = nodes.get(id)?.parent;
    if (parent) visit(parent);
    state.set(id, 2);
  };
  for (const node of model.nodes) visit(node.id);
  const objectIds = new Set<string>();
  for (const object of model.objects) {
    if (objectIds.has(object.id)) throw new Error(`Duplicate cartoon object id ${object.id}`);
    objectIds.add(object.id);
    if (!nodes.has(object.node)) throw new Error(`Cartoon object ${object.id} references missing node ${object.node}`);
    if (!model.meshes[object.mesh]) throw new Error(`Cartoon object ${object.id} references missing mesh ${object.mesh}`);
    if (!model.materials[object.material]) {
      throw new Error(`Cartoon object ${object.id} references missing material ${object.material}`);
    }
  }
}

export type ResolvedTransforms = Record<string, Mat4>;

export function resolveNodeTransforms(model: SceneModel, pose: Pose): ResolvedTransforms {
  const nodes = getNodeMap(model);
  const resolved: ResolvedTransforms = {};
  const resolve = (id: string): Mat4 => {
    const cached = resolved[id];
    if (cached) return cached;
    const node = nodes.get(id);
    if (!node) throw new Error(`Unknown cartoon node ${id}`);
    const override = pose.transforms?.[id];
    const local = mat4FromTransform(override ? {...(node.transform ?? {}), ...override} : node.transform);
    const world = node.parent ? mat4Multiply(resolve(node.parent), local) : local;
    resolved[id] = world;
    return world;
  };
  for (const node of model.nodes) resolve(node.id);
  return resolved;
}
