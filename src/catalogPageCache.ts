export function catalogPageWindow(index: number, pageCount: number): number[] {
  return Array.from({ length: 10 }, (_, offset) => index - 4 + offset).filter(page => page >= 0 && page < pageCount);
}

type Entry = {
  controller: AbortController;
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
  state: 'queued' | 'loading' | 'ready';
  release?: () => void;
};

/** A bounded working set; eviction cancels queued/running work and releases decoded images. */
export class CatalogPageCache {
  private entries = new Map<number, Entry>();
  private active = 0;
  private disposed = false;

  private load: (index: number, signal: AbortSignal) => Promise<() => void>;
  private capacity: number;
  private concurrency: number;

  constructor(load: (index: number, signal: AbortSignal) => Promise<() => void>, capacity = 10, concurrency = 2) {
    this.load = load; this.capacity = capacity; this.concurrency = concurrency;
  }

  retain(indices: number[]): void {
    if (this.disposed) return;
    const keep = new Set(indices.slice(0, this.capacity));
    for (const [index, entry] of this.entries) {
      if (keep.has(index)) continue;
      this.entries.delete(index);
      entry.controller.abort();
      entry.release?.();
      entry.resolve();
    }
    for (const index of keep) {
      if (this.entries.has(index)) continue;
      let resolve!: () => void;
      let reject!: (error: unknown) => void;
      const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
      // Callers still observe failures via ready(); this also covers background evictions.
      void promise.catch(() => {});
      this.entries.set(index, { controller: new AbortController(), promise, resolve, reject, state: 'queued' });
    }
    this.pump();
  }

  ready(index: number): Promise<void> {
    return this.entries.get(index)?.promise ?? Promise.resolve();
  }

  private pump(): void {
    if (this.disposed) return;
    for (const [index, entry] of this.entries) {
      if (this.active >= this.concurrency) break;
      if (entry.state !== 'queued') continue;
      this.active++;
      entry.state = 'loading';
      void this.load(index, entry.controller.signal).then(release => {
        if (this.disposed || entry.controller.signal.aborted || this.entries.get(index) !== entry) release();
        else { entry.release = release; entry.state = 'ready'; }
        entry.resolve();
      }, error => {
        if (entry.controller.signal.aborted) entry.resolve();
        else entry.reject(error);
      }).finally(() => { this.active--; this.pump(); });
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const entry of this.entries.values()) {
      entry.controller.abort(); entry.release?.(); entry.resolve();
    }
    this.entries.clear();
  }
}
