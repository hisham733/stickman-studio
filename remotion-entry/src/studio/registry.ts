export type StudioRegistryEntry = {
  readonly id: string;
};

export type Unregister = () => void;

export class StudioRegistry<T extends StudioRegistryEntry> {
  private readonly entries = new Map<string, T>();
  private readonly kind: string;

  constructor(kind: string) {
    this.kind = kind;
  }

  register(entry: T): Unregister {
    const id = entry.id.trim();
    if (id.length === 0) {
      throw new Error(`${this.kind} registration requires a non-empty id`);
    }
    if (this.entries.has(id)) {
      throw new Error(`${this.kind} '${id}' is already registered`);
    }
    this.entries.set(id, entry);
    return () => {
      if (this.entries.get(id) === entry) {
        this.entries.delete(id);
      }
    };
  }

  replace(entry: T): void {
    const id = entry.id.trim();
    if (id.length === 0) {
      throw new Error(`${this.kind} registration requires a non-empty id`);
    }
    if (!this.entries.has(id)) {
      throw new Error(`${this.kind} '${id}' is not registered`);
    }
    this.entries.set(id, entry);
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  get(id: string): T | undefined {
    return this.entries.get(id);
  }

  require(id: string): T {
    const entry = this.entries.get(id);
    if (entry === undefined) {
      const available = this.ids().join(", ") || "(none)";
      throw new Error(
        `Unknown ${this.kind} '${id}'. Registered ${this.kind}s: ${available}`,
      );
    }
    return entry;
  }

  list(): readonly T[] {
    return Array.from(this.entries.values()).sort((left, right) =>
      left.id.localeCompare(right.id),
    );
  }

  ids(): readonly string[] {
    return this.list().map((entry) => entry.id);
  }
}
