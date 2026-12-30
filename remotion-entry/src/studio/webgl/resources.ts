// Reusable resource cache and lifecycle helpers for GPU-native scenes.
// Keys are content/parameter based so React re-renders never re-upload or leak
// VAOs, buffers or textures.

export class ResourceCache<K, V> {
  private readonly map = new Map<K, V>();
  constructor(
    private readonly create: (key: K) => V,
    private readonly dispose?: (value: V) => void,
  ) {}

  get(key: K): V {
    const existing = this.map.get(key);
    if (existing !== undefined) return existing;
    const created = this.create(key);
    this.map.set(key, created);
    return created;
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  delete(key: K): boolean {
    const existing = this.map.get(key);
    if (existing === undefined) return false;
    this.map.delete(key);
    this.dispose?.(existing);
    return true;
  }

  clear(): void {
    if (this.dispose) {
      for (const value of this.map.values()) this.dispose(value);
    }
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

export type Disposable = { dispose(): void };

export class DisposableGroup {
  private readonly items: Disposable[] = [];
  add<T extends Disposable>(item: T): T {
    this.items.push(item);
    return item;
  }
  disposeAll(): void {
    for (const item of this.items.splice(0).reverse()) {
      try {
        item.dispose();
      } catch {
        // disposal must never mask the rendering error
      }
    }
  }
  get size(): number {
    return this.items.length;
  }
}
