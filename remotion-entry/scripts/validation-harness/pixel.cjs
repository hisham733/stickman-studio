'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');

const VALID_METRICS = new Set(['ssim', 'psnr', 'mae']);

function validateDimensions(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new ValidationError(`invalid frame dimensions: ${width}x${height}`, 'invalid_dimensions');
  }
  return width * height * 4;
}

function normalizeMetrics(metrics) {
  if (metrics === undefined || metrics === null) return { ssim: false, psnr: false, mae: false };
  if (Array.isArray(metrics)) {
    for (const item of metrics) {
      if (!VALID_METRICS.has(item)) {
        throw new ValidationError(`unknown metric: ${item}`, 'invalid_metrics');
      }
    }
    return { ssim: metrics.includes('ssim'), psnr: metrics.includes('psnr'), mae: metrics.includes('mae') };
  }
  if (typeof metrics !== 'object') {
    throw new ValidationError('metrics must be an object or array', 'invalid_metrics');
  }
  for (const key of Object.keys(metrics)) {
    if (!VALID_METRICS.has(key)) {
      throw new ValidationError(`unknown metric: ${key}`, 'invalid_metrics');
    }
  }
  return {
    ssim: Boolean(metrics.ssim),
    psnr: Boolean(metrics.psnr),
    mae: Boolean(metrics.mae),
  };
}

function parseMetricsList(text) {
  if (!text) return { ssim: false, psnr: false, mae: false };
  const list = String(text)
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return normalizeMetrics(list);
}

function validateRgbaBuffer(buffer, options = {}) {
  const { width, height } = options;
  const label = options.label || 'frame';
  const expected = validateDimensions(width, height);
  if (buffer === undefined || buffer === null) {
    throw new ValidationError(`${label}: missing raw RGBA buffer`, 'missing_frame', { label });
  }
  if (!(buffer instanceof Uint8Array)) {
    throw new ValidationError(`${label}: expected raw Buffer/Uint8Array`, 'corrupted_frame', { label });
  }
  if (buffer.byteLength !== expected) {
    throw new ValidationError(
      `${label}: corrupted raw RGBA output (${buffer.byteLength} bytes, expected ${expected})`,
      'corrupted_frame',
      { label, actual_bytes: buffer.byteLength, expected_bytes: expected },
    );
  }
  return buffer;
}

function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function round(value, digits = 6) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function compareRgbaFrames(bufferA, bufferB, options = {}) {
  const { width, height } = options;
  const metrics = normalizeMetrics(options.metrics);
  const a = validateRgbaBuffer(bufferA, { width, height, label: options.labelA || 'baseline' });
  const b = validateRgbaBuffer(bufferB, { width, height, label: options.labelB || 'candidate' });
  const totalPixels = width * height;
  let differingPixels = 0;
  let maxChannelDifference = 0;
  let absSum = 0;
  let sqSum = 0;
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumYY = 0;
  let sumXY = 0;

  for (let pixel = 0; pixel < totalPixels; pixel += 1) {
    const offset = pixel * 4;
    const dr = Math.abs(a[offset] - b[offset]);
    const dg = Math.abs(a[offset + 1] - b[offset + 1]);
    const db = Math.abs(a[offset + 2] - b[offset + 2]);
    const da = Math.abs(a[offset + 3] - b[offset + 3]);
    const pixelMax = Math.max(dr, dg, db, da);
    if (pixelMax > 0) differingPixels += 1;
    if (pixelMax > maxChannelDifference) maxChannelDifference = pixelMax;
    absSum += dr + dg + db + da;
    if (metrics.psnr) sqSum += dr * dr + dg * dg + db * db + da * da;
    if (metrics.ssim) {
      const x = 0.299 * a[offset] + 0.587 * a[offset + 1] + 0.114 * a[offset + 2];
      const y = 0.299 * b[offset] + 0.587 * b[offset + 1] + 0.114 * b[offset + 2];
      sumX += x;
      sumY += y;
      sumXX += x * x;
      sumYY += y * y;
      sumXY += x * y;
    }
  }

  const hashA = sha256Buffer(a);
  const hashB = sha256Buffer(b);
  const equal = differingPixels === 0;
  const result = {
    ok: equal && hashA === hashB,
    equal,
    pixel_identical: equal,
    width,
    height,
    total_pixels: totalPixels,
    differing_pixels: differingPixels,
    max_channel_difference: maxChannelDifference,
    max_pixel_difference: maxChannelDifference,
    hash_a: hashA,
    hash_b: hashB,
    hashes_equal: hashA === hashB,
    metrics_requested: metrics,
  };

  if (metrics.mae) {
    result.mae = absSum === 0 ? 0 : round(absSum / (totalPixels * 4), 9);
  }
  if (metrics.psnr) {
    const mse = sqSum / (totalPixels * 4);
    if (mse === 0) {
      result.psnr_db = null;
      result.psnr_infinite = true;
    } else {
      result.psnr_db = round(10 * Math.log10((255 * 255) / mse), 6);
      result.psnr_infinite = false;
    }
  }
  if (metrics.ssim) {
    const meanX = sumX / totalPixels;
    const meanY = sumY / totalPixels;
    const varianceX = Math.max(0, sumXX / totalPixels - meanX * meanX);
    const varianceY = Math.max(0, sumYY / totalPixels - meanY * meanY);
    const covariance = sumXY / totalPixels - meanX * meanY;
    const c1 = (0.01 * 255) ** 2;
    const c2 = (0.03 * 255) ** 2;
    const numerator = (2 * meanX * meanY + c1) * (2 * covariance + c2);
    const denominator = (meanX * meanX + meanY * meanY + c1) * (varianceX + varianceY + c2);
    result.ssim = denominator === 0 ? 1 : round(numerator / denominator, 9);
  }
  return result;
}

function normalizeFrameInput(input) {
  const map = new Map();
  if (input instanceof Map) {
    for (const [frame, buffer] of input.entries()) map.set(Number(frame), buffer);
    return map;
  }
  if (Array.isArray(input)) {
    for (const item of input) {
      if (item && typeof item === 'object' && 'frame' in item && 'buffer' in item) {
        map.set(Number(item.frame), item.buffer);
      }
    }
    return map;
  }
  if (input && typeof input === 'object') {
    for (const [frame, buffer] of Object.entries(input)) map.set(Number(frame), buffer);
  }
  return map;
}

function compareFrameSets(input) {
  const { width, height } = input;
  const metrics = normalizeMetrics(input.metrics);
  const requireExact = input.requireExact !== false;
  const baseline = normalizeFrameInput(input.baseline);
  const candidate = normalizeFrameInput(input.candidate);
  const allFrames = Array.from(new Set([...baseline.keys(), ...candidate.keys()])).sort((a, b) => a - b);
  const results = [];
  const missing = [];
  const corrupted = [];
  let identicalFrames = 0;
  let differingFrames = 0;
  let differingPixelsTotal = 0;
  let maxChannelDifferenceOverall = 0;

  for (const frame of allFrames) {
    if (!baseline.has(frame) || !candidate.has(frame)) {
      missing.push(frame);
      results.push({
        frame,
        ok: false,
        pixel_identical: false,
        status: 'missing_frame',
        error: !baseline.has(frame) ? 'missing_baseline_frame' : 'missing_candidate_frame',
      });
      continue;
    }
    try {
      const comparison = compareRgbaFrames(baseline.get(frame), candidate.get(frame), {
        width,
        height,
        metrics,
        labelA: `baseline frame ${frame}`,
        labelB: `candidate frame ${frame}`,
      });
      const ok = requireExact ? comparison.equal : true;
      if (comparison.equal) identicalFrames += 1;
      else differingFrames += 1;
      differingPixelsTotal += comparison.differing_pixels;
      maxChannelDifferenceOverall = Math.max(maxChannelDifferenceOverall, comparison.max_channel_difference);
      results.push({ frame, ...comparison, ok });
    } catch (error) {
      const code = error && error.code ? error.code : 'comparison_error';
      corrupted.push({ frame, code, message: String((error && error.message) || error) });
      results.push({
        frame,
        ok: false,
        pixel_identical: false,
        status: code,
        error: code,
        message: String((error && error.message) || error),
      });
    }
  }

  const ok =
    allFrames.length > 0 &&
    missing.length === 0 &&
    corrupted.length === 0 &&
    (requireExact ? differingFrames === 0 : true);
  let status = 'pass';
  if (missing.length > 0) status = 'missing_frame';
  else if (corrupted.length > 0) status = 'corrupted_frame';
  else if (requireExact && differingFrames > 0) status = 'pixel_difference';
  else if (!requireExact && differingFrames > 0) status = 'differences_recorded';

  return {
    ok,
    status,
    require_exact: requireExact,
    total_frames: allFrames.length,
    identical_frames: identicalFrames,
    differing_frames: differingFrames,
    missing_frames: missing,
    corrupted_frames: corrupted,
    differing_pixels_total: differingPixelsTotal,
    max_channel_difference: maxChannelDifferenceOverall,
    frames: results,
  };
}

function verifyBaselineRepeatability(input) {
  const comparison = compareFrameSets({
    baseline: input.baselineRun1,
    candidate: input.baselineRun2,
    width: input.width,
    height: input.height,
    metrics: input.metrics,
    requireExact: true,
  });
  let status = 'repeatable';
  if (!comparison.ok) {
    if (comparison.missing_frames.length > 0 || comparison.corrupted_frames.length > 0) {
      status = 'baseline_output_invalid';
    } else {
      status = 'baseline_not_repeatable';
    }
  }
  return {
    ok: comparison.ok,
    status,
    candidate_attribution_allowed: comparison.ok,
    comparison,
  };
}

function readRawFrameFile(filePath, options = {}) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new ValidationError(`missing raw frame file: ${filePath}`, 'missing_frame', { file: filePath });
  }
  let buffer;
  try {
    buffer = fs.readFileSync(filePath);
  } catch (error) {
    throw new ValidationError(`failed to read raw frame file: ${filePath}`, 'missing_frame', {
      file: filePath,
      error: String((error && error.message) || error),
    });
  }
  return validateRgbaBuffer(buffer, {
    width: options.width,
    height: options.height,
    label: options.label || filePath,
  });
}

function writeRawFrameFile(filePath, buffer) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

function frameFileName(frame) {
  return `frame-${String(frame).padStart(6, '0')}.rgba`;
}

function writeFrameSetManifest(options) {
  const { outputDir, frames, width, height } = options;
  validateDimensions(width, height);
  fs.mkdirSync(outputDir, { recursive: true });
  const entries = [];
  for (const item of frames) {
    const buffer = item.buffer;
    validateRgbaBuffer(buffer, { width, height, label: `frame ${item.frame}` });
    const fileName = frameFileName(item.frame);
    const filePath = path.join(outputDir, fileName);
    writeRawFrameFile(filePath, buffer);
    entries.push({
      frame: Number(item.frame),
      file: fileName,
      bytes: buffer.byteLength,
      sha256: sha256Buffer(buffer),
    });
  }
  entries.sort((a, b) => a.frame - b.frame);
  const manifest = {
    schema_version: '1.0',
    kind: 'raw-rgba-frame-set',
    pixel_format: 'rgba',
    width,
    height,
    frame_count: entries.length,
    frames: entries,
    metadata: options.metadata || {},
  };
  fs.writeFileSync(path.join(outputDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

function loadFrameSetManifest(inputPath, options = {}) {
  if (!inputPath) {
    throw new ValidationError('manifest path is required', 'missing_manifest');
  }
  const resolved = path.resolve(inputPath);
  if (!fs.existsSync(resolved)) {
    throw new ValidationError(`manifest path not found: ${resolved}`, 'missing_manifest');
  }
  const stat = fs.statSync(resolved);
  const manifestPath = stat.isDirectory() ? path.join(resolved, 'manifest.json') : resolved;
  const baseDir = path.dirname(manifestPath);
  if (!fs.existsSync(manifestPath)) {
    const entries = [];
    for (const name of fs.readdirSync(resolved).sort()) {
      const match = /^frame-(\d+)\.rgba$/.exec(name);
      if (match) entries.push({ frame: Number(match[1]), file: name });
    }
    if (entries.length === 0) {
      throw new ValidationError(`no manifest or raw frame files found in ${resolved}`, 'missing_manifest');
    }
    const width = options.width;
    const height = options.height;
    validateDimensions(width, height);
    const map = new Map();
    for (const entry of entries) {
      map.set(entry.frame, readRawFrameFile(path.join(resolved, entry.file), { width, height, label: entry.file }));
    }
    return {
      manifest: { schema_version: '1.0', kind: 'raw-rgba-frame-set', width, height, frames: entries },
      manifestPath: null,
      baseDir: resolved,
      width,
      height,
      frames: map,
      entries,
    };
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    throw new ValidationError(`corrupted manifest: ${manifestPath}`, 'corrupted_manifest', {
      error: String((error && error.message) || error),
    });
  }
  const width = options.width || manifest.width;
  const height = options.height || manifest.height;
  validateDimensions(width, height);
  if (!Array.isArray(manifest.frames)) {
    throw new ValidationError(`manifest has no frames array: ${manifestPath}`, 'corrupted_manifest');
  }
  const map = new Map();
  const entries = [];
  for (const entry of manifest.frames) {
    const fileName = entry.file || frameFileName(entry.frame);
    const filePath = path.resolve(baseDir, fileName);
    const buffer = readRawFrameFile(filePath, {
      width,
      height,
      label: `frame ${entry.frame} (${fileName})`,
    });
    const actualHash = sha256Buffer(buffer);
    if (entry.sha256 && entry.sha256 !== actualHash) {
      throw new ValidationError(
        `corrupted output: frame ${entry.frame} hash ${actualHash} does not match manifest ${entry.sha256}`,
        'corrupted_frame',
        { frame: entry.frame, file: filePath },
      );
    }
    if (entry.bytes !== undefined && entry.bytes !== buffer.byteLength) {
      throw new ValidationError(
        `corrupted output: frame ${entry.frame} byte count mismatch`,
        'corrupted_frame',
        { frame: entry.frame, file: filePath },
      );
    }
    map.set(Number(entry.frame), buffer);
    entries.push({ ...entry, sha256: actualHash, bytes: buffer.byteLength });
  }
  return {
    manifest,
    manifestPath,
    baseDir,
    width,
    height,
    frames: map,
    entries,
  };
}

module.exports = {
  VALID_METRICS,
  validateDimensions,
  normalizeMetrics,
  parseMetricsList,
  validateRgbaBuffer,
  sha256Buffer,
  compareRgbaFrames,
  normalizeFrameInput,
  compareFrameSets,
  verifyBaselineRepeatability,
  readRawFrameFile,
  writeRawFrameFile,
  frameFileName,
  writeFrameSetManifest,
  loadFrameSetManifest,
};
