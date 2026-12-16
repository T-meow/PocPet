import type { BackupSnapshot } from './automaticBackup';
import { appBuild, isNativeApp } from './edition';

export const petStorageKey = 'pocpet.pet.v1';

// Keep each local playtest in its own document. A crashed tab cannot leave a
// save behind, and a late autosave after shutdown cannot reach localStorage.
class TestSaveStorage {
  private readonly values = new Map<string, string>();
  snapshots: BackupSnapshot[] = [];
  stopped = false;

  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { if (!this.stopped) this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
  stop() {
    this.stopped = true;
    this.values.clear();
    this.snapshots = [];
  }
}

export let localTestSaves: TestSaveStorage | undefined;
export const startLocalTestSession = () => {
  if (typeof __POCPET_PLAYTEST__ === 'undefined' || !__POCPET_PLAYTEST__ || !import.meta.env?.DEV
    || typeof window === 'undefined' || window.location?.origin !== 'http://127.0.0.1:5173'
    || appBuild.edition !== 'standard' || isNativeApp()) return;
  localTestSaves = new TestSaveStorage();
  return localTestSaves;
};

// Access localStorage lazily so blocked storage still goes through normal error handling.
export const getSaveStorage = () => localTestSaves ?? window.localStorage;
