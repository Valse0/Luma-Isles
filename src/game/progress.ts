import { detectLang, type Lang } from '../i18n';

/** The slice of Storage this module needs (so tests can pass a fake). */
export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface Saved {
  v: 1;
  stars: Record<string, number>;
  lang?: Lang;
  sound: boolean;
}

const KEY = 'luma-isles:v1';

/**
 * Saved progress, language and sound setting. Storage can be missing or throw
 * (private mode, blocked cookies), so every access is guarded and the game
 * simply keeps going with in-memory state.
 */
export class Progress {
  private data: Saved = { v: 1, stars: {}, sound: true };

  constructor(
    private readonly storage: KV | null,
    private readonly unlockAll = false,
  ) {
    try {
      const raw = storage?.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Saved>;
        if (parsed && parsed.v === 1 && typeof parsed.stars === 'object' && parsed.stars) {
          this.data = {
            v: 1,
            stars: { ...parsed.stars },
            lang: parsed.lang === 'tr' || parsed.lang === 'en' ? parsed.lang : undefined,
            sound: parsed.sound !== false,
          };
        }
      }
    } catch {
      /* ignore broken or unavailable storage */
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* ignore */
    }
  }

  stars(id: number): number {
    const s = this.data.stars[String(id)];
    return typeof s === 'number' && s >= 0 && s <= 3 ? s : 0;
  }

  /** Keeps the best result. Returns true if this is the first time the level was completed. */
  complete(id: number, stars: number): boolean {
    const first = this.stars(id) === 0 && stars > 0;
    if (stars > this.stars(id)) {
      this.data.stars[String(id)] = stars;
      this.save();
    }
    return first;
  }

  isUnlocked(id: number): boolean {
    return this.unlockAll || id <= 1 || this.stars(id - 1) > 0;
  }

  /** The first level that is unlocked but not yet completed (or the last level). */
  nextLevel(total: number): number {
    for (let id = 1; id <= total; id++) if (this.stars(id) === 0) return Math.min(id, total);
    return total;
  }

  totalStars(): number {
    return Object.values(this.data.stars).reduce((a, b) => a + b, 0);
  }

  get lang(): Lang {
    return this.data.lang ?? detectLang(typeof navigator !== 'undefined' ? navigator.language : '');
  }

  set lang(l: Lang) {
    this.data.lang = l;
    this.save();
  }

  get sound(): boolean {
    return this.data.sound;
  }

  set sound(on: boolean) {
    this.data.sound = on;
    this.save();
  }
}
