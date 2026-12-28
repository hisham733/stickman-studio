'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { resolveGraphics, classifyBackend } = require(
  path.join(__dirname, '..', 'scripts', 'graphics-backend.cjs')
);

const SOFTWARE_INFO = {
  webgl: { webgl: true },
  glRenderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)',
  displayType: 'ANGLE_SWIFTSHADER',
  glImplementationParts: '(gl=egl-angle,angle=swiftshader)',
  gpuDevices: [],
  glFlagTokens: ['--use-angle=swiftshader-webgl'],
  gl: null,
  env: [],
};
const NVIDIA_INFO = {
  webgl: { webgl: true },
  glRenderer: 'ANGLE (NVIDIA, Vulkan 1.4.312 (NVIDIA Quadro M1200), NVIDIA-580)',
  displayType: 'ANGLE_VULKAN',
  glImplementationParts: '(gl=egl-angle,angle=vulkan)',
  gpuDevices: [],
  glFlagTokens: ['--use-gl=angle'],
  gl: 'angle',
  env: [],
};
const INTEL_INFO = {
  webgl: { webgl: true },
  glRenderer: 'ANGLE (Intel, Vulkan 1.4.354 (Intel(R) HD Graphics P630), Intel open-source Mesa driver)',
  displayType: 'ANGLE_VULKAN',
  glImplementationParts: '(gl=egl-angle,angle=vulkan)',
  gpuDevices: [],
  glFlagTokens: ['--use-gl=angle'],
  gl: 'angle',
  env: ['VK_ICD_FILENAMES'],
};

function fakeProbe(byLabel) {
  return async ({ label, gl, env }) => {
    const spec = byLabel[label];
    if (!spec) {
      return {
        ok: false,
        error: 'simulated unavailable',
        info: { ...SOFTWARE_INFO, webgl: { webgl: false }, gl, env: Object.keys(env || {}) },
        classification: { kind: 'none', hardware: false, software: false, webglOk: false, vendor: 'unknown', backend: 'unavailable' },
      };
    }
    return {
      ok: Boolean(spec.info.webgl && spec.info.webgl.webgl),
      info: { ...spec.info, gl, env: Object.keys(env || {}) },
      classification: classifyBackend(spec.info),
    };
  };
}

async function main() {
  // Classification
  assert.equal(classifyBackend(SOFTWARE_INFO).kind, 'software');
  assert.equal(classifyBackend(NVIDIA_INFO).kind, 'hardware');
  assert.equal(classifyBackend(NVIDIA_INFO).vendor, 'NVIDIA');
  assert.equal(classifyBackend(INTEL_INFO).vendor, 'Intel');
  assert.equal(classifyBackend({ webgl: { webgl: false }, glRenderer: '' }).kind, 'none');

  // Deterministic default
  let result = await resolveGraphics(
    { profile: 'deterministic', outputPolicy: 'pixel_locked', keepBrowser: false },
    { probeCandidate: fakeProbe({ 'default-swiftshader': { info: SOFTWARE_INFO } }) }
  );
  assert.equal(result.report.resolvedProfile, 'deterministic');
  assert.equal(result.report.selected.backend, 'swiftshader');
  assert.equal(result.report.selected.kind, 'software');
  assert.equal(result.report.selected.gl, null);
  assert.deepEqual(result.report.selected.env, {});
  assert.equal(result.report.selected.hardwareEncoding, false);
  assert.equal(result.report.fallbackReason, null);
  assert.equal(result.report.attempts.length, 1);

  // Deterministic falls back to explicit swangle only if default is not software
  result = await resolveGraphics(
    { profile: 'deterministic', outputPolicy: 'pixel_locked' },
    {
      probeCandidate: fakeProbe({
        'default-swiftshader': { info: NVIDIA_INFO },
        'swangle-swiftshader': { info: { ...SOFTWARE_INFO, gl: 'swangle' } },
      }),
    }
  );
  assert.equal(result.gl, 'swangle');
  assert.equal(result.report.attempts.length, 2);
  assert.equal(result.report.attempts[0].accepted, false);
  assert.equal(result.report.attempts[1].accepted, true);

  // Fast selects hardware ANGLE NVIDIA
  result = await resolveGraphics(
    { profile: 'fast', outputPolicy: 'draft' },
    {
      probeCandidate: fakeProbe({
        'angle-default': { info: NVIDIA_INFO },
        'angle-intel-icd': { info: INTEL_INFO },
      }),
    }
  );
  assert.equal(result.report.resolvedProfile, 'fast');
  assert.equal(result.report.selected.backend, 'hardware-angle');
  assert.equal(result.report.selected.hardwareAccelerated, true);
  assert.equal(result.report.selected.vendor, 'NVIDIA');
  assert.equal(result.gl, 'angle');
  assert.equal(result.report.selected.hardwareEncoding, false);

  // Fast fails closed when hardware unavailable
  await assert.rejects(
    resolveGraphics(
      { profile: 'fast', outputPolicy: 'draft' },
      { probeCandidate: fakeProbe({}) }
    ),
    (error) => error.code === 'graphics_unavailable'
  );

  // Fast + pixel_locked is rejected explicitly
  await assert.rejects(
    resolveGraphics(
      { profile: 'fast', outputPolicy: 'pixel_locked' },
      { probeCandidate: fakeProbe({ 'angle-default': { info: NVIDIA_INFO } }) }
    ),
    (error) => error.code === 'graphics_policy_conflict'
  );

  // Invalid settings
  await assert.rejects(
    resolveGraphics({ profile: 'turbo', outputPolicy: 'draft' }),
    (error) => error.code === 'invalid_graphics_profile'
  );
  await assert.rejects(
    resolveGraphics({ profile: 'auto', outputPolicy: 'unknown' }),
    (error) => error.code === 'invalid_graphics_output_policy'
  );

  // Auto + pixel_locked detects hardware but keeps deterministic fallback
  result = await resolveGraphics(
    { profile: 'auto', outputPolicy: 'pixel_locked' },
    {
      probeCandidate: fakeProbe({
        'angle-default': { info: NVIDIA_INFO },
        'default-swiftshader': { info: SOFTWARE_INFO },
      }),
    }
  );
  assert.equal(result.report.resolvedProfile, 'deterministic');
  assert.equal(result.report.selected.backend, 'swiftshader');
  assert.equal(result.report.fallbackReason, 'output_policy_pixel_locked');
  assert.equal(result.report.hardwareProbe.available, true);
  assert.equal(result.report.hardwareProbe.vendor, 'NVIDIA');

  // Auto + draft selects hardware when available
  result = await resolveGraphics(
    { profile: 'auto', outputPolicy: 'draft' },
    { probeCandidate: fakeProbe({ 'angle-default': { info: NVIDIA_INFO } }) }
  );
  assert.equal(result.report.resolvedProfile, 'fast');
  assert.equal(result.report.selected.backend, 'hardware-angle');
  assert.equal(result.report.fallbackReason, null);

  // Auto + draft falls back safely when hardware unavailable
  result = await resolveGraphics(
    { profile: 'auto', outputPolicy: 'draft' },
    {
      probeCandidate: fakeProbe({
        'default-swiftshader': { info: SOFTWARE_INFO },
      }),
    }
  );
  assert.equal(result.report.resolvedProfile, 'deterministic');
  assert.equal(result.report.selected.backend, 'swiftshader');
  assert.match(result.report.fallbackReason, /^hardware_unavailable:/);
  assert.equal(result.report.hardwareProbe.available, false);

  // Auto falls back safely when hardware probe throws init failure
  result = await resolveGraphics(
    { profile: 'auto', outputPolicy: 'draft' },
    {
      probeCandidate: async ({ label }) => {
        if (label === 'angle-default') {
          throw new Error('simulated browser init failure');
        }
        return {
          ok: true,
          info: { ...SOFTWARE_INFO },
          classification: classifyBackend(SOFTWARE_INFO),
        };
      },
    }
  );
  assert.equal(result.report.resolvedProfile, 'deterministic');
  assert.match(result.report.fallbackReason, /^hardware_unavailable:/);
  assert.equal(result.report.attempts.length, 3);
  assert.equal(result.report.attempts.at(-1).accepted, true);

  process.stdout.write('graphics-backend tests passed\n');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
