// WebGL2 Cartoon 3D renderer: toon/shadows, MSAA, ink outlines, bloom and particles.
import {
  mat4Multiply,
  normalMatrix3,
  normalize3,
  cross3,
  ortho,
  lookAt,
  perspective,
  mat4FromTransform,
  type V3,
} from "./math";
import {defaultBloom, defaultOutline} from "./materials";
import {
  shadowVertex,
  shadowFragment,
  mainVertex,
  mainFragment,
  particleVertex,
  particleFragment,
  fullscreenVertex,
  brightFragment,
  blurFragment,
  compositeFragment,
} from "./shaders";
import {
  resolveNodeTransforms,
  validateScene,
  type Pose,
  type SceneModel,
} from "./scene";
import type {MaterialDef} from "./materials";

type Program = {
  program: WebGLProgram;
  name: string;
  locs: Map<string, WebGLUniformLocation | null>;
};

type GpuMesh = {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  count: number;
};

type ProgramWithLoc = Program & {readonly loc: (uniform: string) => WebGLUniformLocation | null};

function makeProgram(gl: WebGL2RenderingContext, name: string, vsSource: string, fsSource: string): ProgramWithLoc {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error(`Cartoon shader allocation failed (${name})`);
    try {
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader) || "unknown";
        throw new Error(`Cartoon shader compile failed (${name}): ${log}`);
      }
      return shader;
    } catch (e) {
      gl.deleteShader(shader);
      throw e;
    }
  };
  const program = gl.createProgram();
  if (!program) throw new Error(`Cartoon program allocation failed (${name})`);
  const vs = compile(gl.VERTEX_SHADER, vsSource);
  const fs = compile(gl.FRAGMENT_SHADER, fsSource);
  try {
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Cartoon program link failed (${name}): ${gl.getProgramInfoLog(program) || "unknown"}`);
    }
  } catch (e) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.deleteProgram(program);
    throw e;
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const locs = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    name,
    locs,
    loc: (uniform: string) => {
      if (!locs.has(uniform)) locs.set(uniform, gl.getUniformLocation(program, uniform));
      return locs.get(uniform) ?? null;
    },
  };
}

function makeTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error("Cartoon texture allocation failed");
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function makeFbo(gl: WebGL2RenderingContext): WebGLFramebuffer {
  const fbo = gl.createFramebuffer();
  if (!fbo) throw new Error("Cartoon framebuffer allocation failed");
  return fbo;
}

function makeRenderbuffer(gl: WebGL2RenderingContext): WebGLRenderbuffer {
  const rb = gl.createRenderbuffer();
  if (!rb) throw new Error("Cartoon renderbuffer allocation failed");
  return rb;
}

function requireComplete(gl: WebGL2RenderingContext, label: string) {
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error(`Cartoon framebuffer incomplete (${label}): 0x${Number(status).toString(16)}`);
  }
}

export type CartoonStage = {
  dispose: () => void;
  draw: (pose: Pose) => void;
  device: string;
};

export function createCartoonStage(canvas: HTMLCanvasElement, model: SceneModel): CartoonStage {
  validateScene(model);
  const gl = canvas.getContext("webgl2", {
    depth: true,
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  if (!gl || !gl.getContextAttributes()?.depth) throw new Error("Cartoon scenes require WebGL2 depth");
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const device = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
  if (!/ANGLE/i.test(device) || /swiftshader|llvmpipe|softpipe|software|warp\b/i.test(device)) {
    throw new Error(`Verified hardware ANGLE WebGL2 required for cartoon scenes: ${device}`);
  }

  const programs: ProgramWithLoc[] = [];
  const buffers: WebGLBuffer[] = [];
  const vaos: WebGLVertexArrayObject[] = [];
  const textures: WebGLTexture[] = [];
  const fbos: WebGLFramebuffer[] = [];
  const renderbuffers: WebGLRenderbuffer[] = [];
  let disposed = false;

  const addProgram = (name: string, vs: string, fs: string) => {
    const p = makeProgram(gl, name, vs, fs);
    programs.push(p);
    return p;
  };

  const shadowProg = addProgram("shadow", shadowVertex, shadowFragment);
  const mainProg = addProgram("main", mainVertex, mainFragment);
  const particleProg = addProgram("particle", particleVertex, particleFragment);
  const brightProg = addProgram("bright", fullscreenVertex, brightFragment);
  const blurProg = addProgram("blur", fullscreenVertex, blurFragment);
  const compositeProg = addProgram("composite", fullscreenVertex, compositeFragment);

  const fsVao = gl.createVertexArray();
  if (fsVao) vaos.push(fsVao);

  // Upload all static meshes once. Draws only change uniforms and transforms.
  const gpuMeshes: Record<string, GpuMesh> = {};
  for (const [name, mesh] of Object.entries(model.meshes)) {
    if (mesh.vertices.length % 6 !== 0 || mesh.indices.length % 3 !== 0) {
      throw new Error(`Cartoon mesh ${name} has invalid vertex/index layout`);
    }
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    if (!vao || !vbo || !ibo) throw new Error(`Cartoon mesh allocation failed (${name})`);
    vaos.push(vao);
    buffers.push(vbo, ibo);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gpuMeshes[name] = {vao, vbo, ibo, count: mesh.indices.length};
  }
  gl.bindVertexArray(null);

  // Dynamic particle buffer.
  const particleVao = gl.createVertexArray();
  const particleVbo = gl.createBuffer();
  if (!particleVao || !particleVbo) throw new Error("Cartoon particle buffer allocation failed");
  vaos.push(particleVao);
  buffers.push(particleVbo);
  gl.bindVertexArray(particleVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, particleVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 36, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 36, 28);
  gl.bindVertexArray(null);

  if (model.objects.length > 253) throw new Error("Cartoon scene exceeds 253 objects");
  const objects = model.objects.map((object, index) => ({
    object,
    id: index + 1,
    mesh: gpuMeshes[object.mesh],
    material: model.materials[object.material],
  }));

  // Shadow map (depth-only).
  const shadowCfg = model.lights.shadow;
  const shadowRes = Math.max(64, Math.min(2048, Math.floor(shadowCfg.resolution || 1024)));
  const shadowTex = makeTexture(gl);
  textures.push(shadowTex);
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, shadowRes, shadowRes, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  const shadowFbo = makeFbo(gl);
  fbos.push(shadowFbo);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  requireComplete(gl, "shadow");

  const lightDir = normalize3(model.lights.directional.direction);
  const shadowUp: V3 = Math.abs(lightDir[1]) > 0.97 ? [0, 0, 1] : [0, 1, 0];
  const lightPos: V3 = [
    shadowCfg.center[0] - lightDir[0] * shadowCfg.distance,
    shadowCfg.center[1] - lightDir[1] * shadowCfg.distance,
    shadowCfg.center[2] - lightDir[2] * shadowCfg.distance,
  ];
  const lightView = lookAt(lightPos, shadowCfg.center, shadowUp);
  const lightProj = ortho(-shadowCfg.size, shadowCfg.size, -shadowCfg.size, shadowCfg.size, 0.1, shadowCfg.distance * 2 + 20);
  const lightVP = mat4Multiply(lightProj, lightView);

  // Render targets are recreated if canvas dimensions change.
  let width = 0, height = 0, samples = 1;
  let fboMain: WebGLFramebuffer | null = null;
  let fboResolve: WebGLFramebuffer | null = null;
  let colorTex: WebGLTexture | null = null;
  let auxTex: WebGLTexture | null = null;
  let colorRB: WebGLRenderbuffer | null = null;
  let auxRB: WebGLRenderbuffer | null = null;
  let depthRB: WebGLRenderbuffer | null = null;
  let bloomA: WebGLTexture | null = null;
  let bloomB: WebGLTexture | null = null;
  let bloomFboA: WebGLFramebuffer | null = null;
  let bloomFboB: WebGLFramebuffer | null = null;
  let bloomW = 0, bloomH = 0;

  const deleteTargets = () => {
    for (const rb of [colorRB, auxRB, depthRB]) if (rb) gl.deleteRenderbuffer(rb);
    for (const fbo of [fboMain, fboResolve]) if (fbo) gl.deleteFramebuffer(fbo);
    for (const tex of [colorTex, auxTex]) if (tex) gl.deleteTexture(tex);
    colorRB = auxRB = depthRB = null;
    fboMain = fboResolve = null;
    colorTex = auxTex = null;
  };

  const deleteBloom = () => {
    for (const tex of [bloomA, bloomB]) if (tex) gl.deleteTexture(tex);
    for (const fbo of [bloomFboA, bloomFboB]) if (fbo) gl.deleteFramebuffer(fbo);
    bloomA = bloomB = null;
    bloomFboA = bloomFboB = null;
  };

  const ensureTargets = (w: number, h: number) => {
    if (w === width && h === height && fboMain && fboResolve) return;
    deleteTargets();
    width = w;
    height = h;
    const maxSamples = Number(gl.getParameter(gl.MAX_SAMPLES)) || 4;
    samples = Math.max(1, Math.min(4, maxSamples));

    colorRB = makeRenderbuffer(gl);
    auxRB = makeRenderbuffer(gl);
    depthRB = makeRenderbuffer(gl);
    gl.bindRenderbuffer(gl.RENDERBUFFER, colorRB);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, auxRB);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRB);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);

    fboMain = makeFbo(gl);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboMain);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colorRB);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, auxRB);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRB);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    requireComplete(gl, "main-msaa");

    colorTex = makeTexture(gl);
    auxTex = makeTexture(gl);
    gl.bindTexture(gl.TEXTURE_2D, colorTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindTexture(gl.TEXTURE_2D, auxTex);
    // Aux carries exact object ids/normals: nearest sampling keeps ids crisp
    // and prevents particle ids interpolating into outline-eligible values.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    fboResolve = makeFbo(gl);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboResolve);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, auxTex, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    requireComplete(gl, "main-resolve");
  };

  const ensureBloom = (w: number, h: number) => {
    const bw = Math.max(1, Math.floor(w / 4));
    const bh = Math.max(1, Math.floor(h / 4));
    if (bw === bloomW && bh === bloomH && bloomA && bloomB) return;
    deleteBloom();
    bloomW = bw;
    bloomH = bh;
    bloomA = makeTexture(gl);
    bloomB = makeTexture(gl);
    for (const tex of [bloomA, bloomB]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    bloomFboA = makeFbo(gl);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFboA);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomA, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    requireComplete(gl, "bloom-a");
    bloomFboB = makeFbo(gl);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFboB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomB, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    requireComplete(gl, "bloom-b");
  };

  const setMeshUniforms = (prog: ProgramWithLoc, objectWorld: Float32Array, objectMaterial: MaterialDef, objectId: number, clipable: boolean, pose: Pose) => {
    const loc = prog.loc;
    gl.uniformMatrix4fv(loc("uModel"), false, objectWorld);
    gl.uniformMatrix3fv(loc("uNormalMat"), false, normalMatrix3(objectWorld));
    gl.uniform3fv(loc("uMatColor"), objectMaterial.color);
    gl.uniform1f(loc("uRoughness"), objectMaterial.roughness ?? 0.55);
    gl.uniform3fv(loc("uEmission"), objectMaterial.emission ?? [0, 0, 0]);
    gl.uniform1f(loc("uBands"), objectMaterial.bands ?? pose.bands ?? model.bands ?? 3);
    gl.uniform1f(loc("uRimScale"), objectMaterial.rim ?? 1);
    gl.uniform1f(loc("uSpecular"), objectMaterial.specular ?? 0.5);
    gl.uniform1i(loc("uUnlit"), objectMaterial.unlit ? 1 : 0);
    gl.uniform1i(loc("uContactReceiver"), objectMaterial.contactReceiver ? 1 : 0);
    gl.uniform1f(loc("uId"), objectMaterial.noOutline ? 0 : objectId);
    const clip = pose.clip;
    gl.uniform1i(loc("uClipEnabled"), clip?.enabled ? 1 : 0);
    gl.uniform1f(loc("uClipable"), clipable ? 1 : 0);
    gl.uniform3fv(loc("uClipNormal"), clip?.normal ?? [1, 0, 0]);
    gl.uniform1f(loc("uClipDistance"), clip?.distance ?? 0);
  };

  const draw = (pose: Pose) => {
    if (disposed) throw new Error("Cartoon stage disposed");
    if (gl.isContextLost()) throw new Error("Cartoon context lost");
    if (!pose || !pose.camera) throw new Error("Cartoon pose requires a camera");
    const cam = pose.camera;
    if (![...cam.eye, ...cam.target, cam.fov].every(Number.isFinite) || !(cam.fov > 0)) {
      throw new Error("Invalid cartoon camera");
    }
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h) throw new Error("Cartoon canvas has no size");
    ensureTargets(w, h);
    ensureBloom(w, h);

    const view = lookAt(cam.eye, cam.target, cam.up ?? [0, 1, 0]);
    const proj = perspective(cam.fov, w / h, cam.near ?? 0.08, cam.far ?? 90);
    const viewProj = mat4Multiply(proj, view);
    const nodeWorld = resolveNodeTransforms(model, pose);
    const clip = pose.clip;

    // 1. Directional shadow map.
    if (shadowCfg.enabled) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
      gl.viewport(0, 0, shadowRes, shadowRes);
      gl.drawBuffers([gl.NONE]);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.depthFunc(gl.LESS);
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shadowProg.program);
      gl.uniformMatrix4fv(shadowProg.loc("uLightVP"), false, lightVP);
      gl.uniform1i(shadowProg.loc("uClipEnabled"), clip?.enabled ? 1 : 0);
      gl.uniform3fv(shadowProg.loc("uClipNormal"), clip?.normal ?? [1, 0, 0]);
      gl.uniform1f(shadowProg.loc("uClipDistance"), clip?.distance ?? 0);
      gl.bindVertexArray(null);
      for (const item of objects) {
        const {object, material} = item;
        const visible = pose.visible?.[object.id] ?? object.visible ?? true;
        if (!visible) continue;
        if (material.castShadow === false || object.castShadow === false) continue;
        const world = mat4Multiply(nodeWorld[object.node], mat4FromTransform(object.transform));
        gl.uniformMatrix4fv(shadowProg.loc("uModel"), false, world);
        gl.uniform1f(shadowProg.loc("uClipable"), object.clip ? 1 : 0);
        gl.bindVertexArray(item.mesh.vao);
        gl.drawElements(gl.TRIANGLES, item.mesh.count, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
    }

    // 2. Main MRT pass into the multisampled framebuffer.
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboMain);
    gl.viewport(0, 0, w, h);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clearBufferfv(gl.COLOR, 0, new Float32Array([model.background[0], model.background[1], model.background[2], 1]));
    gl.clearBufferfv(gl.COLOR, 1, new Float32Array([0.5, 0.5, 0, 1]));
    gl.clearBufferfv(gl.DEPTH, 0, new Float32Array([1]));

    gl.useProgram(mainProg.program);
    gl.uniformMatrix4fv(mainProg.loc("uView"), false, view);
    gl.uniformMatrix4fv(mainProg.loc("uViewProj"), false, viewProj);
    gl.uniformMatrix4fv(mainProg.loc("uLightVP"), false, lightVP);
    gl.uniform3fv(mainProg.loc("uCamPos"), cam.eye);
    gl.uniform3fv(mainProg.loc("uLightDir"), lightDir);
    gl.uniform3fv(mainProg.loc("uLightColor"), model.lights.directional.color);
    gl.uniform1f(mainProg.loc("uLightIntensity"), model.lights.directional.intensity);
    gl.uniform3fv(mainProg.loc("uAmbientColor"), model.lights.ambient.color);
    gl.uniform1f(mainProg.loc("uAmbientIntensity"), model.lights.ambient.intensity);
    gl.uniform3fv(mainProg.loc("uRimColor"), model.lights.rim.color);
    gl.uniform1f(mainProg.loc("uRimIntensity"), model.lights.rim.intensity);
    gl.uniform1f(mainProg.loc("uRimPower"), model.lights.rim.power);
    gl.uniform1i(mainProg.loc("uShadowEnabled"), shadowCfg.enabled ? 1 : 0);
    gl.uniform1f(mainProg.loc("uShadowTexel"), 1 / shadowRes);
    gl.uniform1f(mainProg.loc("uShadowBias"), shadowCfg.bias ?? 0.0022);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.uniform1i(mainProg.loc("uShadowMap"), 0);

    const contacts = new Float32Array(32);
    const contactList = pose.contactShadows ?? [];
    const contactCount = Math.min(8, contactList.length);
    for (let i = 0; i < contactCount; i++) {
      const cs = contactList[i];
      contacts[i * 4] = cs.position[0];
      contacts[i * 4 + 1] = cs.position[2];
      contacts[i * 4 + 2] = cs.radius;
      contacts[i * 4 + 3] = cs.strength;
    }
    gl.uniform4fv(mainProg.loc("uContactShadows[0]"), contacts);
    gl.uniform1i(mainProg.loc("uContactCount"), contactCount);

    for (const item of objects) {
      const {object, material} = item;
      const visible = pose.visible?.[object.id] ?? object.visible ?? true;
      if (!visible) continue;
      const world = mat4Multiply(nodeWorld[object.node], mat4FromTransform(object.transform));
      setMeshUniforms(mainProg, world, material, item.id, Boolean(object.clip), pose);
      if (material.doubleSided) gl.disable(gl.CULL_FACE);
      else {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
      }
      gl.bindVertexArray(item.mesh.vao);
      gl.drawElements(gl.TRIANGLES, item.mesh.count, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);

    // 3. Deterministic particles as camera-facing depth-tested billboards in
    // the same MRT target (reliable circular sprites under MSAA).
    const particles = pose.particles ?? [];
    if (particles.length) {
      const forward = normalize3([cam.target[0] - cam.eye[0], cam.target[1] - cam.eye[1], cam.target[2] - cam.eye[2]]);
      const upRef: V3 = cam.up ?? [0, 1, 0];
      let right = cross3(forward, upRef);
      if (Math.hypot(right[0], right[1], right[2]) < 1e-6) right = cross3(forward, [0, 0, 1]);
      right = normalize3(right);
      const up = normalize3(cross3(right, forward));
      const data = new Float32Array(particles.length * 6 * 9);
      const corners: readonly [number, number, number, number][] = [
        [-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0],
        [-1, -1, 0, 1], [1, 1, 1, 0], [-1, 1, 0, 0],
      ];
      let o = 0;
      for (const p of particles) {
        const ext = Math.max(0.002, p.size * 0.5);
        for (const [sx, sy, u, v] of corners) {
          data[o++] = p.position[0] + right[0] * sx * ext + up[0] * sy * ext;
          data[o++] = p.position[1] + right[1] * sx * ext + up[1] * sy * ext;
          data[o++] = p.position[2] + right[2] * sx * ext + up[2] * sy * ext;
          data[o++] = p.color[0];
          data[o++] = p.color[1];
          data[o++] = p.color[2];
          data[o++] = 1;
          data[o++] = u;
          data[o++] = v;
        }
      }
      gl.useProgram(particleProg.program);
      gl.uniformMatrix4fv(particleProg.loc("uView"), false, view);
      gl.uniformMatrix4fv(particleProg.loc("uViewProj"), false, viewProj);
      gl.bindVertexArray(particleVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, particleVbo);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, particles.length * 6);
      gl.depthMask(true);
      gl.bindVertexArray(null);
    }

    // 4. Resolve MSAA into sampleable textures.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fboMain);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fboResolve);
    // WebGL2 requires COLOR_ATTACHMENTi to sit at draw-buffer slot i for blits.
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.readBuffer(gl.COLOR_ATTACHMENT1);
    gl.drawBuffers([gl.NONE, gl.COLOR_ATTACHMENT1]);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);

    // 5. Optional bloom (quarter resolution).
    const bloomCfg = pose.bloom === null ? null : {...(model.bloom ?? defaultBloom), ...(pose.bloom ?? {})};
    const bloomStrength = bloomCfg && bloomCfg.strength > 0 ? bloomCfg.strength : 0;
    if (bloomStrength > 0) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(fsVao);
      // bright pass
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFboA);
      gl.viewport(0, 0, bloomW, bloomH);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.useProgram(brightProg.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, colorTex);
      gl.uniform1i(brightProg.loc("uTex"), 0);
      gl.uniform2f(brightProg.loc("uTexel"), 1 / w, 1 / h);
      gl.uniform1f(brightProg.loc("uThreshold"), bloomCfg?.threshold ?? defaultBloom.threshold);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // horizontal + vertical blur
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFboB);
      gl.useProgram(blurProg.program);
      gl.bindTexture(gl.TEXTURE_2D, bloomA);
      gl.uniform1i(blurProg.loc("uTex"), 0);
      gl.uniform2f(blurProg.loc("uDir"), 1 / bloomW, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFboA);
      gl.bindTexture(gl.TEXTURE_2D, bloomB);
      gl.uniform2f(blurProg.loc("uDir"), 0, 1 / bloomH);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    }

    // 6. Final composite: ink outlines + bloom to the default framebuffer.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.useProgram(compositeProg.program);
    gl.bindVertexArray(fsVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colorTex);
    gl.uniform1i(compositeProg.loc("uColorTex"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, auxTex);
    gl.uniform1i(compositeProg.loc("uAuxTex"), 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, bloomA);
    gl.uniform1i(compositeProg.loc("uBloomTex"), 2);
    gl.uniform2f(compositeProg.loc("uTexel"), 1 / w, 1 / h);
    const outline = {...defaultOutline, ...(model.outline ?? {}), ...(pose.outline ?? {})};
    gl.uniform3fv(compositeProg.loc("uOutlineColor"), outline.color);
    gl.uniform1f(compositeProg.loc("uOutlineStrength"), outline.strength);
    gl.uniform1f(compositeProg.loc("uThickness"), outline.thickness);
    gl.uniform1f(compositeProg.loc("uNormalThreshold"), outline.normalThreshold);
    gl.uniform1f(compositeProg.loc("uDepthThreshold"), outline.depthThreshold);
    gl.uniform1f(compositeProg.loc("uBloomStrength"), bloomStrength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);

    const error = gl.getError();
    if (gl.isContextLost()) throw new Error("Cartoon context lost during drawing");
    if (error !== gl.NO_ERROR) throw new Error("Cartoon WebGL error " + error);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    deleteTargets();
    deleteBloom();
    gl.useProgram(null);
    gl.bindVertexArray(null);
    for (const p of programs) gl.deleteProgram(p.program);
    for (const b of buffers) gl.deleteBuffer(b);
    for (const v of vaos) gl.deleteVertexArray(v);
    for (const t of textures) gl.deleteTexture(t);
    for (const f of fbos) gl.deleteFramebuffer(f);
    for (const r of renderbuffers) gl.deleteRenderbuffer(r);
    gl.deleteTexture(shadowTex);
    gl.deleteFramebuffer(shadowFbo);
    programs.length = buffers.length = vaos.length = textures.length = fbos.length = renderbuffers.length = 0;
  };

  return {dispose, draw, device};
}
