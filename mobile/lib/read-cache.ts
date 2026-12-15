type Entry = { value?: unknown; updatedAt: number; pending?: Promise<unknown> };

const MAX_ENTRIES = 64;
const MAX_STALE_MS = 15 * 60 * 1000;

export class ReadCache {
  private entries = new Map<string, Entry>();

  peek<T>(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (Date.now() - entry.updatedAt > MAX_STALE_MS) {
      if (!entry.pending) this.entries.delete(key);
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value as T | undefined;
  }

  load<T>(key: string, maxAgeMs: number, request: () => Promise<T>): Promise<T> {
    this.prune();
    let entry = this.entries.get(key);
    if (entry?.pending) return entry.pending as Promise<T>;
    if (entry && maxAgeMs > 0 && entry.value !== undefined && Date.now() - entry.updatedAt < maxAgeMs) {
      return Promise.resolve(this.peek<T>(key) as T);
    }

    entry ??= { updatedAt: 0 };
    this.entries.delete(key);
    this.entries.set(key, entry);
    if (this.entries.size > MAX_ENTRIES) {
      const oldest = [...this.entries].find(([candidate, value]) => candidate !== key && !value.pending)?.[0];
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    const current = entry;
    const pending = Promise.resolve().then(request).then((value) => {
      current.value = value;
      current.updatedAt = Date.now();
      return value;
    }).finally(() => {
      current.pending = undefined;
      if (current.value === undefined && this.entries.get(key) === current) this.entries.delete(key);
      this.prune();
    });
    current.pending = pending;
    return pending;
  }

  prune() {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (!entry.pending && now - entry.updatedAt > MAX_STALE_MS) this.entries.delete(key);
    }
    for (const [key, entry] of this.entries) {
      if (this.entries.size <= MAX_ENTRIES) break;
      if (!entry.pending) this.entries.delete(key);
    }
  }

  invalidate(prefix: string) {
    for (const key of this.entries.keys()) {
      if (key === prefix || key.startsWith(prefix + '/') || key.startsWith(prefix + '?')) this.entries.delete(key);
    }
  }

  clear() {
    this.entries.clear();
  }
}

export const publicReadCache = new ReadCache();
