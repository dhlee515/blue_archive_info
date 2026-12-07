import { isTauri } from './runtime';

export interface KVStore {
  /** 값이 없으면 null. 웹에서 저장된 문자열이 JSON 이 아니면 KVCorruptError */
  get<T = unknown>(key: string): Promise<T | null>;
  set<T = unknown>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

/**
 * 저장된 값이 JSON 으로 읽히지 않음 (손상). "값 없음(null)" 과 구분해야 호출부가 빈 데이터로 착각해
 * 원본을 덮어쓰지 않는다. `raw` 는 원본 문자열 (보관용).
 */
export class KVCorruptError extends Error {
  constructor(
    readonly key: string,
    readonly raw: string,
  ) {
    super(`저장된 값을 읽을 수 없습니다: ${key}`);
    this.name = 'KVCorruptError';
  }
}

class WebKVStore implements KVStore {
  async get<T>(key: string): Promise<T | null> {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new KVCorruptError(key, raw);
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    localStorage.setItem(key, JSON.stringify(value));
  }

  async remove(key: string): Promise<void> {
    localStorage.removeItem(key);
  }
}

class TauriKVStore implements KVStore {
  private storePromise: Promise<{
    get<T>(key: string): Promise<T | undefined>;
    set(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<boolean>;
    save(): Promise<void>;
  }> | null = null;

  private getStore() {
    if (!this.storePromise) {
      this.storePromise = (async () => {
        const { Store } = await import('@tauri-apps/plugin-store');
        return await Store.load('app.json');
      })();
    }
    return this.storePromise;
  }

  async get<T>(key: string): Promise<T | null> {
    const store = await this.getStore();
    const v = await store.get<T>(key);
    return v ?? null;
  }

  async set<T>(key: string, value: T): Promise<void> {
    const store = await this.getStore();
    await store.set(key, value);
    await store.save();
  }

  async remove(key: string): Promise<void> {
    const store = await this.getStore();
    await store.delete(key);
    await store.save();
  }
}

export const kvstore: KVStore = isTauri() ? new TauriKVStore() : new WebKVStore();
