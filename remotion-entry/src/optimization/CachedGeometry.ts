export type GeometrySeed = string | number;

export type GeometryParameterValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly GeometryParameterValue[]
  | { readonly [key: string]: GeometryParameterValue };

export type GeometryParams = { readonly [key: string]: GeometryParameterValue };

export type CachedGeometryStats = {
  readonly entries: number;
  readonly hits: number;
  readonly misses: number;
  readonly evictions: number;
  readonly maxEntries: number;
};

export const DEFAULT_GEOMETRY_CACHE_MAX_ENTRIES = 512;

const FRAME_DEPENDENT_KEYS = new Set([
  "frame",
  "localFrame",
  "currentFrame",
  "time",
  "seconds",
  "progress",
  "fps",
  "timeInFrames",
]);

function assertStaticParams(value: unknown, path: string): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertStaticParams(item, `${path}[${index}]`));
    return;
  }
  if (typeof value !== "object" || value === null) {
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (FRAME_DEPENDENT_KEYS.has(key)) {
      throw new Error(
        `CachedGeometry parameter "${path}.${key}" is frame-dependent; keep animated inputs out of cached geometry.`,
      );
    }
    assertStaticParams(child, `${path}.${key}`);
  }
}

function canonicalize(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (Number.isNaN(value)) return "NaN";
    if (value === Infinity) return "Infinity";
    if (value === -Infinity) return "-Infinity";
    if (Object.is(value, -0)) return "-0";
    return String(value);
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalize(record[key])}`).join(",")}}`;
  }
  throw new TypeError(`CachedGeometry cannot serialize parameter type ${typeof value}`);
}

export function geometryKey(seed: GeometrySeed, params: GeometryParams = {}): string {
  if (typeof seed !== "string" && (typeof seed !== "number" || !Number.isFinite(seed))) {
    throw new TypeError("CachedGeometry seed must be a finite number or a string.");
  }
  if (typeof params !== "object" || params === null || Array.isArray(params)) {
    throw new TypeError("CachedGeometry params must be a plain object.");
  }
  assertStaticParams(params, "params");
  return `geometry:v1:${canonicalize(seed)}:${canonicalize(params)}`;
}

export class CachedGeometry {
  public readonly maxEntries: number;
  private readonly values = new Map<string, unknown>();
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  constructor(maxEntries: number = DEFAULT_GEOMETRY_CACHE_MAX_ENTRIES) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new RangeError("CachedGeometry maxEntries must be a positive integer.");
    }
    this.maxEntries = maxEntries;
  }

  public get size(): number {
    return this.values.size;
  }

  public get<T>(key: string, create: () => T): T {
    if (typeof key !== "string" || key.length === 0) {
      throw new TypeError("CachedGeometry key must be a non-empty string.");
    }
    if (this.values.has(key)) {
      const existing = this.values.get(key) as T;
      this.values.delete(key);
      this.values.set(key, existing);
      this.hits += 1;
      return existing;
    }
    this.misses += 1;
    const created = create();
    this.values.set(key, created);
    while (this.values.size > this.maxEntries) {
      const oldest = this.values.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.values.delete(oldest);
      this.evictions += 1;
    }
    return created;
  }

  public getOrCreate<T>(
    seed: GeometrySeed,
    params: GeometryParams,
    create: () => T,
  ): T {
    return this.get(geometryKey(seed, params), create);
  }

  public has(key: string): boolean {
    return this.values.has(key);
  }

  public delete(key: string): boolean {
    return this.values.delete(key);
  }

  public clear(): void {
    this.values.clear();
  }

  public stats(): CachedGeometryStats {
    return {
      entries: this.values.size,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      maxEntries: this.maxEntries,
    };
  }
}

export const defaultGeometryCache = new CachedGeometry(DEFAULT_GEOMETRY_CACHE_MAX_ENTRIES);

export function cachedGeometry<T>(
  seed: GeometrySeed,
  params: GeometryParams,
  create: () => T,
  cache: CachedGeometry = defaultGeometryCache,
): T {
  return cache.getOrCreate(seed, params, create);
}
