import { type NeighborEventContext, type PetState } from './pet';
import { checksumText, createSaveFileText, decodeSaveSnapshot, loadStoredPetJson, readActiveModSummary, UnsupportedSaveVersionError, type SaveFailureStage, type PocPetSaveModSummary } from './saveCodec';
import { migrationCompensationItems, prepareMigrationCompensation, type MigrationItemId, type SaveMetadata } from './saveMetadata';
import { applyLocalPetPreferences, persistPetPreferences } from './petPreferences';
import { persistLocalPetHistory } from './localPetHistory';
import { t } from '../i18n';
import { commitActivePetMod, getStoredPetModManifest } from './modStorage';
import { appBuild } from '../platform/edition';
import { cancelPendingNativeSave, queueNativeSave } from '../platform/nativeSave';

const storageKey = 'pocpet.pet.v1';
const backupStorageKey = 'pocpet.pet.v1.backup';
const importBackupStorageKey = 'pocpet.pet.v1.import-backup';
const corruptStorageKey = 'pocpet.pet.v1.corrupt';
const identityStorageKey = 'pocpet.pet.v1.identity';
export const formatBackupStoragePrefix = 'pocpet.pet.v1.pre-format-v2.';
export const migrationLedgerStorageKey = 'pocpet.save-v2.migrations';
const storageFeedback: string[] = [];
export const takeStorageFeedback = () => storageFeedback.splice(0);
export const upgradeStorageKey = `pocpet.pet.v1.pre-upgrade.${appBuild.version}`;
const upgradePattern = /^pocpet\.pet\.v1\.pre-upgrade\.\d+\.\d+\.\d+$/;
const upgradeLimit = 3;
let expectedRaw: string | null | undefined;
// Load also records corrupt bytes for recovery. Only reuse a successful read or write.
let knownPrimary = false;
let persistedIdentity: PocPetSaveModSummary | undefined;
let lastRollingBackupAt = 0;
let upgradeBackupBlocked = false;
let unsupportedSaveBlocked = false;
let migrationRecordWarningShown = false;
let storageGeneration = 0;
export const getStorageGeneration = () => storageGeneration;

export type PetStorageLoadResult =
  | { status: 'missing' }
  | { status: 'ok'; pet: PetState; raw: string; persistenceError?: 'upgradeBackup' }
  | { status: 'unavailable'; stage: 'storage'; detail: string }
  | { status: 'corrupt'; raw: string; backup: PetState | null; stage: SaveFailureStage; detail?: string };

const isValidStoredPetRaw = (raw: string) => {
  try {
    decodeSaveSnapshot(raw);
    return true;
  } catch {
    return false;
  }
};

const preserveCorruptRaw = (raw: string) => {
  try {
    writeRecoveryCopy(corruptStorageKey, raw, getStoredSaveIdentity());
  } catch {
    // Keep the primary key untouched when storage is unavailable or full.
  }
};

export const hasStoredPet = () => window.localStorage.getItem(storageKey) !== null;

export const loadPet = (now = Date.now(), eventContext?: NeighborEventContext, fallbackName?: string, deferWrite = false): PetStorageLoadResult => {
  storageGeneration++;
  upgradeBackupBlocked = false;
  unsupportedSaveBlocked = false;
  migrationRecordWarningShown = false;
  knownPrimary = false;
  try {
    const raw = window.localStorage.getItem(storageKey);
    expectedRaw = raw;
    persistedIdentity = getStoredSaveIdentity();
    const result = loadStoredPetJson(raw, now, eventContext, fallbackName ?? persistedIdentity?.defaultPetName);
    if (result.status === 'ok') {
      knownPrimary = true;
      try {
        const identity = getStoredSaveIdentity();
        // Capture legacy identity before a later import or role change alters the library.
        if (window.localStorage.getItem(identityStorageKey) === null) {
          for (const key of [backupStorageKey, upgradeStorageKey, corruptStorageKey]) {
            const copy = window.localStorage.getItem(key);
            if (copy && window.localStorage.getItem(`${key}.identity`) === null) writeRecoveryCopy(key, copy, identity);
          }
        }
        if (window.localStorage.getItem(upgradeStorageKey) === null) {
          pruneUpgradeCopies(raw!, now);
          writeRecoveryCopy(upgradeStorageKey, raw!, identity);
          pruneUpgradeCopies(raw!, now);
        }
        if (window.localStorage.getItem(identityStorageKey) === null) setStoredSaveIdentity(identity);
      } catch {
        // The primary is valid: allow viewing/export, but never overwrite its unpreserved bytes.
        upgradeBackupBlocked = true;
        return { ...result, raw: raw!, pet: applyLocalPetPreferences(result.pet), persistenceError: 'upgradeBackup' };
      }
      const restored = applyLocalPetPreferences(result.pet);
      if (!deferWrite && restored.saveMetadata.compensation === 'pending') {
        try { return { ...result, raw: raw!, pet: persistCurrentPet(restored, getStoredSaveIdentity(), now) }; }
        catch { upgradeBackupBlocked = true; return { ...result, raw: raw!, pet: restored, persistenceError: 'upgradeBackup' }; }
      }
      return { ...result, raw: raw!, pet: restored };
    }
    if (result.status === 'corrupt' && result.stage === 'version') {
      unsupportedSaveBlocked = true;
      return { ...result, backup: null };
    }
    const backupResult = loadStoredPetJson(window.localStorage.getItem(backupStorageKey), now, eventContext, fallbackName);
    if (result.status === 'missing' && backupResult.status !== 'ok') return result;
    if (result.status === 'corrupt') preserveCorruptRaw(result.raw);
    return {
      status: 'corrupt', raw: raw ?? '',
      stage: result.status === 'corrupt' ? result.stage : 'storage',
      detail: result.status === 'corrupt' ? result.detail : undefined,
      backup: backupResult.status === 'ok' ? backupResult.pet : null,
    };
  } catch (error) {
    return { status: 'unavailable', stage: 'storage', detail: String(error) };
  }
};

export const getStoredSaveIdentity = (): PocPetSaveModSummary | undefined => {
  try {
    const raw = window.localStorage.getItem(identityStorageKey);
    if (raw !== null) return readActiveModSummary(JSON.parse(raw));
    const primary = window.localStorage.getItem(storageKey);
    if (primary) {
      try { const embedded = decodeSaveSnapshot(primary).activeMod; if (embedded) return embedded; } catch { /* Legacy data may use the existing Mod library. */ }
    }
    return readActiveModSummary(getStoredPetModManifest());
  } catch { return undefined; }
};
export const setStoredSaveIdentity = (identity?: PocPetSaveModSummary) => {
  assertStorageUnchanged();
  window.localStorage.setItem(identityStorageKey, JSON.stringify(identity ?? null));
};
const readRecoveryIdentity = (key: string, raw: string): PocPetSaveModSummary | undefined => {
  try {
    const metadata = window.localStorage.getItem(`${key}.identity`);
    if (metadata === null) {
      return window.localStorage.getItem(identityStorageKey) === null ? getStoredSaveIdentity() : undefined;
    }
    const stored = JSON.parse(metadata);
    return stored?.checksum === checksumText(raw) ? readActiveModSummary(stored.activeMod) : undefined;
  } catch { return undefined; }
};
const writeRecoveryCopy = (key: string, raw: string, identity?: PocPetSaveModSummary) => {
  const metadataKey = `${key}.identity`;
  const previousRaw = window.localStorage.getItem(key);
  const previousMetadata = window.localStorage.getItem(metadataKey);
  try {
    window.localStorage.setItem(metadataKey, JSON.stringify({ checksum: checksumText(raw), activeMod: identity ?? null }));
    window.localStorage.setItem(key, raw);
  } catch (error) {
    try {
      restoreStorageValue(key, previousRaw);
      restoreStorageValue(metadataKey, previousMetadata);
    } catch { /* A mismatched sidecar is ignored when reading recovery points. */ }
    throw error;
  }
};
const readMigrationRecord = (raw: string | null, saveId: string): { ledger: Record<string, unknown>; delivered: SaveMetadata['pendingItems'] } | undefined => {
  try {
    const parsed: unknown = raw === null ? {} : JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    const ledger = parsed as Record<string, unknown>;
    const record = Object.prototype.hasOwnProperty.call(ledger, saveId) ? ledger[saveId] : undefined;
    if (record === undefined) return { ledger, delivered: {} };
    if (record === true) return { ledger, delivered: migrationCompensationItems };
    if (!record || typeof record !== 'object' || Array.isArray(record) || !('delivered' in record)) return undefined;
    const amounts = record.delivered;
    if (!amounts || typeof amounts !== 'object' || Array.isArray(amounts)) return undefined;
    const delivered: SaveMetadata['pendingItems'] = {};
    for (const itemId of Object.keys(migrationCompensationItems) as MigrationItemId[]) {
      const amount = (amounts as Record<string, unknown>)[itemId];
      if (!Number.isInteger(amount) || (amount as number) < 0 || (amount as number) > migrationCompensationItems[itemId]) return undefined;
      delivered[itemId] = amount as number;
    }
    return { ledger, delivered };
  } catch { return undefined; }
};

const persistCurrentPet = (pet: PetState, identity?: PocPetSaveModSummary, now = Date.now()): PetState => {
  const previousRaw = window.localStorage.getItem(storageKey);
  const needsMigrationRecord = pet.saveMetadata.origin === 'legacy' && pet.saveMetadata.compensation !== 'ineligible';
  const previousLedger = needsMigrationRecord ? window.localStorage.getItem(migrationLedgerStorageKey) : null;
  const record = needsMigrationRecord ? readMigrationRecord(previousLedger, pet.saveMetadata.id) : undefined;
  const migrationRecordInvalid = needsMigrationRecord && !record;
  // Unknown delivery history must not grant another gift or block ordinary progress.
  // Preserve both the original ledger and pending entitlement until it can be verified.
  const prepared: ReturnType<typeof prepareMigrationCompensation> = record ? prepareMigrationCompensation(pet, record.delivered) : { pet, granted: {}, delivered: undefined };
  const next = prepared.pet;
  const raw = createSaveFileText(next, identity, now);
  const nextLedger = record && prepared.delivered ? JSON.stringify({ ...record.ledger, [next.saveMetadata.id]: { delivered: prepared.delivered } }) : previousLedger;
  try {
    window.localStorage.setItem(storageKey, raw);
    if (nextLedger !== previousLedger && nextLedger !== null) window.localStorage.setItem(migrationLedgerStorageKey, nextLedger);
  } catch (error) {
    try {
      restoreStorageValue(storageKey, previousRaw);
      if (needsMigrationRecord) restoreStorageValue(migrationLedgerStorageKey, previousLedger);
    } catch { /* Retain recovery copies and the original error. */ }
    throw error;
  }
  expectedRaw = raw;
  knownPrimary = true;
  persistedIdentity = identity;
  persistPetPreferences(next);
  persistLocalPetHistory(next);
  if (migrationRecordInvalid) {
    if (!migrationRecordWarningShown && (pet.saveMetadata.compensation === 'pending' || Object.keys(pet.saveMetadata.pendingItems).length > 0)) {
      storageFeedback.push(t('pet.reward.saveMigrationRecordInvalid'));
      migrationRecordWarningShown = true;
    }
  } else if (Object.keys(prepared.granted).length) {
    storageFeedback.push(t('pet.reward.saveMigrationGift', { biscuits: prepared.granted.emergency_biscuit ?? 0, milk: prepared.granted.strawberry_milk ?? 0 })
      + (Object.keys(next.saveMetadata.pendingItems).length ? t('pet.reward.saveMigrationPending') : ''));
  } else if (pet.saveMetadata.compensation === 'pending' && Object.keys(next.saveMetadata.pendingItems).length) storageFeedback.push(t('pet.reward.saveMigrationPending'));
  return next;
};

const recoveryStorageKeys = () => {
  const keys = new Set([backupStorageKey, upgradeStorageKey, corruptStorageKey]);
  try {
    for (let index = 0; index < window.localStorage.length; index++) {
      const key = window.localStorage.key(index);
      if (key && (upgradePattern.test(key) || (key.startsWith(formatBackupStoragePrefix) && !key.endsWith('.identity')))) keys.add(key);
    }
  } catch { /* Known keys and independent backup stores can still be checked. */ }
  return [...keys];
};
export const getStoredRecoveryCopies = () => recoveryStorageKeys()
  .flatMap((key) => {
    try { const raw = window.localStorage.getItem(key); return raw ? [{ key, raw, activeMod: readRecoveryIdentity(key, raw) }] : []; } catch { return []; }
  });

// Never rotate another playthrough, a future recovery point, or unreadable
// bytes. The latest three *restorable* copies must exist before any removal.
const pruneUpgradeCopies = (primary: string, now: number) => {
  const keys = recoveryStorageKeys().filter(key => upgradePattern.test(key));
  if (keys.length <= upgradeLimit) return;
  const snapshot = decodeSaveSnapshot(primary);
  const stamp = (value: typeof snapshot) => value.exportedAt ? Date.parse(value.exportedAt) : value.pet.lastUpdatedAt;
  const copies = keys.flatMap(key => {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    try {
      const copy = decodeSaveSnapshot(raw);
      if (copy.pet.saveMetadata.id !== snapshot.pet.saveMetadata.id || !(stamp(copy) <= stamp(snapshot))
        || copy.pet.lastUpdatedAt > snapshot.pet.lastUpdatedAt || loadStoredPetJson(raw, now).status !== 'ok') return [];
      return [{ key, raw, time: stamp(copy) }];
    } catch { return []; }
  }).sort((a, b) => Number(b.key === upgradeStorageKey) - Number(a.key === upgradeStorageKey) || b.time - a.time);
  for (const { key, raw } of copies.slice(upgradeLimit)) {
    if (window.localStorage.getItem(storageKey) !== primary || window.localStorage.getItem(key) !== raw) return;
    window.localStorage.removeItem(key);
    window.localStorage.removeItem(key + '.identity');
  }
};

export const retryUpgradeBackup = () => {
  if (!upgradeBackupBlocked || !expectedRaw || window.localStorage.getItem(storageKey) !== expectedRaw) return false;
  const raw = expectedRaw;
  const identity = getStoredSaveIdentity();
  if (window.localStorage.getItem(upgradeStorageKey) === null) writeRecoveryCopy(upgradeStorageKey, raw, identity);
  if (window.localStorage.getItem(identityStorageKey) === null) window.localStorage.setItem(identityStorageKey, JSON.stringify(identity ?? null));
  if (window.localStorage.getItem(storageKey) !== raw) return false;
  upgradeBackupBlocked = false;
  return true;
};
export const assertStorageUnchanged = () => {
  if (unsupportedSaveBlocked) throw new UnsupportedSaveVersionError(t('ui.settings.save.newerVersion'));
  if (upgradeBackupBlocked) throw new Error('upgrade-backup-blocked');
  const raw = window.localStorage.getItem(storageKey);
  if (expectedRaw !== undefined && raw !== expectedRaw) throw new Error('storage-conflict');
  return raw;
};

export const backupCurrentPet = () => {
  const raw = assertStorageUnchanged();
  if (raw === null || !isValidStoredPetRaw(raw)) return false;
  // Role selection may change before React writes the corresponding next pet state.
  writeRecoveryCopy(backupStorageKey, raw, expectedRaw === undefined ? getStoredSaveIdentity() : persistedIdentity);
  return true;
};

export const saveImportBackup = (saveText: string) => {
  assertStorageUnchanged();
  window.localStorage.setItem(importBackupStorageKey, saveText);
};

export const getImportBackup = () => window.localStorage.getItem(importBackupStorageKey);

const mirrorCurrentPet = (immediate = true) => {
  const raw = expectedRaw!;
  const generation = storageGeneration;
  queueNativeSave(raw, immediate, () => generation === storageGeneration && window.localStorage.getItem(storageKey) === raw);
};

export const savePet = (pet: PetState, immediateNative = true) => {
  const previous = assertStorageUnchanged();
  if (previous !== null && !knownPrimary) decodeSaveSnapshot(previous);
  try {
    if (Date.now() - lastRollingBackupAt >= 5 * 60_000 && backupCurrentPet()) lastRollingBackupAt = Date.now();
  } catch {
    // A failed backup must not block the primary atomic localStorage write.
  }
  const saved = persistCurrentPet(pet, getStoredSaveIdentity());
  mirrorCurrentPet(immediateNative);
  return saved;
};

const restoreStorageValue = (key: string, value: string | null) => {
  if (value === null) window.localStorage.removeItem(key);
  else window.localStorage.setItem(key, value);
};

export const savePetForMod = (pet: PetState, identity: PocPetSaveModSummary) => {
  assertStorageUnchanged();
  const previousIdentity = window.localStorage.getItem(identityStorageKey);
  return commitActivePetMod(identity.id, () => {
    try {
      setStoredSaveIdentity(identity);
      return savePet(pet);
    } catch (error) {
      try { restoreStorageValue(identityStorageKey, previousIdentity); } catch { /* Keep the original save error. */ }
      throw error;
    }
  });
};

export const replacePetFromImport = (pet: PetState, importBackupText: string, identity?: PocPetSaveModSummary | null, sourceText?: string, now = Date.now()) => {
  const previousPrimary = assertStorageUnchanged();
  const previousBackup = window.localStorage.getItem(backupStorageKey);
  const previousBackupIdentity = window.localStorage.getItem(`${backupStorageKey}.identity`);
  const previousImportBackup = window.localStorage.getItem(importBackupStorageKey);
  const previousIdentity = window.localStorage.getItem(identityStorageKey);
  const previousMod = expectedRaw === undefined ? getStoredSaveIdentity() : persistedIdentity;
  if (sourceText) decodeSaveSnapshot(sourceText);

  try {
    window.localStorage.setItem(importBackupStorageKey, importBackupText);
    if (previousPrimary !== null && isValidStoredPetRaw(previousPrimary)) {
      writeRecoveryCopy(backupStorageKey, previousPrimary, previousMod);
    }
    if (identity !== undefined) setStoredSaveIdentity(identity ?? undefined);
    const saved = persistCurrentPet(applyLocalPetPreferences(pet), identity === undefined ? getStoredSaveIdentity() : identity ?? undefined, now);
    storageGeneration++;
    cancelPendingNativeSave();
    mirrorCurrentPet();
    return saved;
  } catch (error) {
    try {
      restoreStorageValue(storageKey, previousPrimary);
      restoreStorageValue(backupStorageKey, previousBackup);
      restoreStorageValue(`${backupStorageKey}.identity`, previousBackupIdentity);
      restoreStorageValue(importBackupStorageKey, previousImportBackup);
      restoreStorageValue(identityStorageKey, previousIdentity);
    } catch {
      // Preserve the original write error; callers keep the in-memory pet unchanged.
    }
    throw error;
  }
};

export const restorePetBackup = (now = Date.now(), eventContext?: NeighborEventContext): PetState | null => {
  assertStorageUnchanged();
  const backupRaw = window.localStorage.getItem(backupStorageKey);
  const identity = backupRaw ? readRecoveryIdentity(backupStorageKey, backupRaw) : undefined;
  const result = loadStoredPetJson(backupRaw, now, eventContext, identity?.defaultPetName);
  if (result.status !== 'ok' || backupRaw === null) return null;

  const primaryRaw = window.localStorage.getItem(storageKey);
  if (primaryRaw !== null && !isValidStoredPetRaw(primaryRaw)) preserveCorruptRaw(primaryRaw);
  return replacePetFromImport(result.pet, primaryRaw ?? '', identity ?? null, backupRaw, now);
};

export const getPreservedCorruptPetRaw = () => window.localStorage.getItem(corruptStorageKey);

export const clearPet = () => {
  assertStorageUnchanged();
  window.localStorage.removeItem(storageKey);
  cancelPendingNativeSave();
  storageGeneration++;
  expectedRaw = null;
  knownPrimary = false;
  persistedIdentity = undefined;
  window.localStorage.removeItem(backupStorageKey);
  window.localStorage.removeItem(`${backupStorageKey}.identity`);
  window.localStorage.removeItem(importBackupStorageKey);
  window.localStorage.removeItem(identityStorageKey);
};
