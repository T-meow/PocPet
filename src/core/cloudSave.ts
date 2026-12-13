import type { PetState } from './pet';
import { createSaveFilePlainText, decodeSaveSnapshot, parseSaveFileText, UnsupportedSaveVersionError, type PocPetImportedSave, type PocPetSaveModSummary } from './saveCodec';
import { t } from '../i18n';
import type { ToyCloudStorage } from '../platform/toySdk';

export const cloudSaveSchemaVersion = 1 as const;
export const cloudSaveChunkSize = 1024;
export const cloudSaveMaxChunksPerGeneration = 60;
export const cloudSaveMaxEncodedLength = cloudSaveChunkSize * cloudSaveMaxChunksPerGeneration;
export const cloudSaveMaxPlainBytes = 512 * 1024;
export const cloudSaveActiveKey = 'pocpet-save-active-v1';
export const authorFollowGiftCloudKey = 'pocpet-author-follow-gift-v2';
export type CloudSaveGeneration = 'a' | 'b';

export interface CloudSaveManifestV1 {
  schemaVersion: 1;
  generation: CloudSaveGeneration;
  encoding: 'zip-deflate-base64';
  chunkCount: number;
  encodedLength: number;
  checksum: string;
  contentChecksum?: string;
  uploadedAt: string;
  petName: string;
  petLevel: number;
  activeMod?: PocPetSaveModSummary;
}

export interface CloudSaveStatus {
  manifest?: CloudSaveManifestV1;
  activeGeneration?: CloudSaveGeneration;
  usedFallbackManifest: boolean;
}

export interface RestoredCloudSave {
  imported: PocPetImportedSave;
  plainText: string;
  manifest: CloudSaveManifestV1;
  generation: CloudSaveGeneration;
  recoveredFromPrevious: boolean;
}

class InvalidCloudSaveGenerationError extends Error {}

const manifestKey = (generation: CloudSaveGeneration) => `pocpet-save-${generation}-manifest-v1`;
const chunkKey = (generation: CloudSaveGeneration, index: number) =>
  `pocpet-save-${generation}-${String(index).padStart(2, '0')}`;

export const cloudSaveOwnedKeys = [
  cloudSaveActiveKey,
  manifestKey('a'),
  manifestKey('b'),
  ...(['a', 'b'] as const).flatMap((generation) =>
    Array.from({ length: cloudSaveMaxChunksPerGeneration }, (_, index) => chunkKey(generation, index))),
] as const;

const checksumText = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let hash = 0x811c9dc5;
  bytes.forEach((byte) => {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  });
  return hash.toString(16).padStart(8, '0');
};

const readManifest = (text: string | undefined, expectedGeneration: CloudSaveGeneration): CloudSaveManifestV1 | undefined => {
  if (!text) return undefined;
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const raw = value as Record<string, unknown>;
    if (typeof raw.schemaVersion === 'number' && raw.schemaVersion > cloudSaveSchemaVersion) throw new UnsupportedSaveVersionError(t('ui.settings.cloud.newerVersion'));
    if (
      raw.schemaVersion !== cloudSaveSchemaVersion
      || raw.generation !== expectedGeneration
      || raw.encoding !== 'zip-deflate-base64'
      || typeof raw.chunkCount !== 'number'
      || !Number.isInteger(raw.chunkCount)
      || raw.chunkCount < 1
      || raw.chunkCount > cloudSaveMaxChunksPerGeneration
      || typeof raw.encodedLength !== 'number'
      || !Number.isInteger(raw.encodedLength)
      || raw.encodedLength < 1
      || raw.encodedLength > cloudSaveMaxEncodedLength
      || typeof raw.checksum !== 'string'
      || !/^[0-9a-f]{8}$/.test(raw.checksum)
      || typeof raw.uploadedAt !== 'string'
      || !Number.isFinite(Date.parse(raw.uploadedAt))
      || typeof raw.petName !== 'string'
      || typeof raw.petLevel !== 'number'
    ) return undefined;
    const activeMod = raw.activeMod && typeof raw.activeMod === 'object' && !Array.isArray(raw.activeMod)
      ? raw.activeMod as Record<string, unknown>
      : undefined;
    return {
      schemaVersion: cloudSaveSchemaVersion,
      generation: expectedGeneration,
      encoding: 'zip-deflate-base64',
      chunkCount: raw.chunkCount,
      encodedLength: raw.encodedLength,
      checksum: raw.checksum,
      contentChecksum: typeof raw.contentChecksum === 'string' && /^[0-9a-f]{8}$/.test(raw.contentChecksum) ? raw.contentChecksum : undefined,
      uploadedAt: new Date(raw.uploadedAt).toISOString(),
      petName: raw.petName.slice(0, 32),
      petLevel: Math.max(1, Math.floor(raw.petLevel)),
      activeMod: activeMod
        && typeof activeMod.id === 'string'
        && typeof activeMod.name === 'string'
        && typeof activeMod.version === 'string'
        ? {
            id: activeMod.id.slice(0, 64),
            name: activeMod.name.slice(0, 48),
            version: activeMod.version.slice(0, 32),
          }
        : undefined,
    };
  } catch (error) {
    if (error instanceof UnsupportedSaveVersionError) throw error;
    return undefined;
  }
};

const loadZipText = async (base64: string) => {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(base64, { base64: true, checkCRC32: true });
  const files = Object.values(zip.files).filter((file) => !file.dir);
  if (files.length !== 1 || files[0].name !== 'save.json') throw new Error('Cloud save archive has invalid contents.');
  const text = await files[0].async('string');
  if (new TextEncoder().encode(text).length > cloudSaveMaxPlainBytes) throw new Error('Cloud save expands beyond the safety limit.');
  return text;
};

const canonicalValue = (value: unknown): unknown => Array.isArray(value) ? value.map(canonicalValue)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, entry]) => [key, canonicalValue(entry)])) : value;
const cloudContentText = (plainText: string) => {
  const { exportedAt: _exportedAt, ...snapshot } = JSON.parse(plainText);
  return JSON.stringify(canonicalValue(snapshot));
};
export const getCloudContentChecksum = (plainText: string) => checksumText(cloudContentText(plainText));

export const encodeCloudSave = async (
  pet: PetState,
  activeMod?: PocPetSaveModSummary | null,
  now = Date.now(),
) => {
  const plainText = createSaveFilePlainText(pet, activeMod, now);
  if (new TextEncoder().encode(plainText).length > cloudSaveMaxPlainBytes) throw new Error(t('ui.settings.cloud.tooLarge'));
  decodeSaveSnapshot(plainText);
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('save.json', plainText);
  const encoded = await zip.generateAsync({
    type: 'base64',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  if (encoded.length > cloudSaveMaxEncodedLength) {
    throw new Error(t('ui.settings.cloud.tooLarge'));
  }
  return {
    encoded,
    chunks: Array.from({ length: Math.ceil(encoded.length / cloudSaveChunkSize) }, (_, index) =>
      encoded.slice(index * cloudSaveChunkSize, (index + 1) * cloudSaveChunkSize)),
    checksum: checksumText(encoded),
    contentChecksum: getCloudContentChecksum(plainText),
    plainText,
  };
};

const readGeneration = async (
  storage: ToyCloudStorage,
  generation: CloudSaveGeneration,
  manifest?: CloudSaveManifestV1,
  now = Date.now(),
): Promise<RestoredCloudSave> => {
  const resolvedManifest = manifest ?? readManifest(
    (await storage.getCloudStorage([manifestKey(generation)]))[manifestKey(generation)],
    generation,
  );
  if (!resolvedManifest) {
    throw new InvalidCloudSaveGenerationError(`Cloud save generation ${generation.toUpperCase()} has no valid manifest.`);
  }
  const keys = Array.from({ length: resolvedManifest.chunkCount }, (_, index) => chunkKey(generation, index));
  const stored = await storage.getCloudStorage(keys);
  const encoded = keys.map((key) => stored[key] ?? '').join('');
  if (encoded.length !== resolvedManifest.encodedLength || checksumText(encoded) !== resolvedManifest.checksum) {
    throw new InvalidCloudSaveGenerationError(`Cloud save generation ${generation.toUpperCase()} is incomplete or damaged.`);
  }
  let plainText: string;
  let imported: PocPetImportedSave;
  try {
    plainText = await loadZipText(encoded);
    imported = parseSaveFileText(plainText, now);
  } catch (error) {
    if (error instanceof UnsupportedSaveVersionError) throw error;
    const message = error instanceof Error ? error.message : 'Cloud save payload could not be decoded.';
    throw new InvalidCloudSaveGenerationError(message);
  }
  return {
    imported,
    plainText,
    manifest: resolvedManifest,
    generation,
    recoveredFromPrevious: false,
  };
};

const parseActiveGeneration = (value: string | undefined): CloudSaveGeneration | undefined =>
  value === 'a' || value === 'b' ? value : undefined;

export const getCloudSaveStatus = async (storage: ToyCloudStorage): Promise<CloudSaveStatus> => {
  const keys = [cloudSaveActiveKey, manifestKey('a'), manifestKey('b')];
  const stored = await storage.getCloudStorage(keys);
  const requested = parseActiveGeneration(stored[cloudSaveActiveKey]);
  const manifests = {
    a: readManifest(stored[manifestKey('a')], 'a'),
    b: readManifest(stored[manifestKey('b')], 'b'),
  };
  if (requested && manifests[requested]) {
    return { activeGeneration: requested, manifest: manifests[requested], usedFallbackManifest: false };
  }
  const fallback = requested === 'a'
    ? 'b'
    : requested === 'b'
      ? 'a'
      : (['a', 'b'] as const)
          .filter((generation) => manifests[generation])
          .sort((left, right) => Date.parse(manifests[right]!.uploadedAt) - Date.parse(manifests[left]!.uploadedAt))[0];
  return fallback && manifests[fallback]
    ? { activeGeneration: fallback, manifest: manifests[fallback], usedFallbackManifest: Boolean(requested) }
    : { usedFallbackManifest: Boolean(requested) };
};

export const restoreCloudSave = async (storage: ToyCloudStorage, now = Date.now()): Promise<RestoredCloudSave> => {
  const status = await getCloudSaveStatus(storage);
  const first = status.activeGeneration;
  const generations: CloudSaveGeneration[] = first
    ? [first, first === 'a' ? 'b' : 'a']
    : ['a', 'b'];
  let firstError: unknown;
  for (let index = 0; index < generations.length; index += 1) {
    try {
      const result = await readGeneration(
        storage,
        generations[index],
        generations[index] === status.activeGeneration ? status.manifest : undefined,
        now,
      );
      return { ...result, recoveredFromPrevious: index > 0 || status.usedFallbackManifest };
    } catch (error) {
      if (!(error instanceof InvalidCloudSaveGenerationError)) throw error;
      firstError ??= error;
    }
  }
  throw firstError instanceof Error ? firstError : new Error('No usable cloud save was found.');
};

const writeInBatches = async (storage: ToyCloudStorage, entries: Array<[string, string]>) => {
  for (let index = 0; index < entries.length; index += 20) {
    await storage.setCloudStorage(Object.fromEntries(entries.slice(index, index + 20)));
  }
};

const otherGeneration = (generation: CloudSaveGeneration): CloudSaveGeneration =>
  generation === 'a' ? 'b' : 'a';

const isGenerationUsable = async (
  storage: ToyCloudStorage,
  generation: CloudSaveGeneration,
  manifest: CloudSaveManifestV1 | undefined,
  now: number,
) => {
  if (!manifest) return false;
  try {
    await readGeneration(storage, generation, manifest, now);
    return true;
  } catch (error) {
    if (error instanceof InvalidCloudSaveGenerationError) return false;
    throw error;
  }
};

const selectUploadGeneration = async (storage: ToyCloudStorage, now: number): Promise<CloudSaveGeneration> => {
  const keys = [cloudSaveActiveKey, manifestKey('a'), manifestKey('b')];
  const stored = await storage.getCloudStorage(keys);
  const requested = parseActiveGeneration(stored[cloudSaveActiveKey]);
  const manifests = {
    a: readManifest(stored[manifestKey('a')], 'a'),
    b: readManifest(stored[manifestKey('b')], 'b'),
  };

  // Validate both copies before choosing a write target: an inactive copy may
  // contain progress from a newer client after its final activation was interrupted.
  const usable: CloudSaveGeneration[] = [];
  for (const generation of ['a', 'b'] as const) {
    if (await isGenerationUsable(storage, generation, manifests[generation], now)) usable.push(generation);
  }
  if (requested) return usable.includes(requested) ? otherGeneration(requested) : requested;
  if (usable.length === 1) return otherGeneration(usable[0]);
  if (usable.length === 2) {
    const newest = Date.parse(manifests.a!.uploadedAt) >= Date.parse(manifests.b!.uploadedAt) ? 'a' : 'b';
    return otherGeneration(newest);
  }
  return 'a';
};

export const uploadCloudSave = async (
  storage: ToyCloudStorage,
  pet: PetState,
  activeMod?: PocPetSaveModSummary | null,
  now = Date.now(),
): Promise<CloudSaveManifestV1 & { unchanged?: boolean }> => {
  const payload = await encodeCloudSave(pet, activeMod, now);
  const generation = await selectUploadGeneration(storage, now);
  const status = await getCloudSaveStatus(storage);
  if (status.activeGeneration && status.manifest?.contentChecksum === payload.contentChecksum) {
    try {
      const existing = await readGeneration(storage, status.activeGeneration, status.manifest, now);
      if (cloudContentText(existing.plainText) === cloudContentText(payload.plainText)) return { ...status.manifest, unchanged: true };
    } catch (error) {
      if (!(error instanceof InvalidCloudSaveGenerationError)) throw error;
    }
  }
  const manifest: CloudSaveManifestV1 = {
    schemaVersion: cloudSaveSchemaVersion,
    generation,
    encoding: 'zip-deflate-base64',
    chunkCount: payload.chunks.length,
    encodedLength: payload.encoded.length,
    checksum: payload.checksum,
    contentChecksum: payload.contentChecksum,
    uploadedAt: new Date(now).toISOString(),
    petName: pet.name.slice(0, 32),
    petLevel: pet.level,
    activeMod: activeMod
      ? { id: activeMod.id, name: activeMod.name, version: activeMod.version }
      : undefined,
  };
  const manifestText = JSON.stringify(manifest);
  if (new TextEncoder().encode(manifestText).length > 1024) throw new Error(t('ui.settings.cloud.tooLarge'));
  await writeInBatches(storage, payload.chunks.map((chunk, index) => [chunkKey(generation, index), chunk]));
  await storage.setCloudStorage({ [manifestKey(generation)]: manifestText });
  const writtenManifest = await storage.getCloudStorage([manifestKey(generation)]);
  if (writtenManifest[manifestKey(generation)] !== manifestText) throw new InvalidCloudSaveGenerationError('Cloud save manifest failed read-back verification.');
  await readGeneration(storage, generation, manifest, now);
  await storage.setCloudStorage({ [cloudSaveActiveKey]: generation });
  if ((await storage.getCloudStorage([cloudSaveActiveKey]))[cloudSaveActiveKey] !== generation) {
    throw new InvalidCloudSaveGenerationError('Cloud save activation failed read-back verification.');
  }

  const staleKeys = Array.from(
    { length: cloudSaveMaxChunksPerGeneration - payload.chunks.length },
    (_, index) => chunkKey(generation, payload.chunks.length + index),
  );
  try {
    if (staleKeys.length > 0) await storage.removeCloudStorage(staleKeys);
  } catch {
    // The new generation is already active and valid; stale cleanup can wait for the next upload.
  }
  return manifest;
};

export const hasAuthorFollowGiftCloudMarker = async (storage: ToyCloudStorage) =>
  (await storage.getCloudStorage([authorFollowGiftCloudKey]))[authorFollowGiftCloudKey] === '1';

export const writeAuthorFollowGiftCloudMarker = async (storage: ToyCloudStorage) => {
  await storage.setCloudStorage({ [authorFollowGiftCloudKey]: '1' });
};

// A delayed reservation must never overwrite a confirmed '1'. Keep the two
// keys separate and let only a verified follower take over an abandoned claim.
const authorGiftReservationKey = 'pocpet-author-follow-reservation-v1';
const authorGiftReservationMs = 120_000;
const readAuthorGiftState = async (storage: ToyCloudStorage) => {
  const values = await storage.getCloudStorage([authorFollowGiftCloudKey, authorGiftReservationKey]);
  const marker = values[authorFollowGiftCloudKey];
  if (marker === '1') return { claimed: true };
  if (marker && !marker.startsWith('pending:')) throw new Error('无法确认关注礼状态，请稍后重试。');
  const raw = values[authorGiftReservationKey];
  if (!raw) {
    // Old pending markers have no clock. Their owner can resume as before;
    // a different save needs a fresh relation check.
    return { owner: marker?.slice('pending:'.length) };
  }
  const reservation = JSON.parse(raw);
  if (!reservation || typeof reservation.owner !== 'string' || !Number.isSafeInteger(reservation.at)) {
    throw new Error('无法确认关注礼领取记录，请稍后重试。');
  }
  return { owner: reservation.owner as string, at: reservation.at as number };
};

export const settleAuthorGift = async (
  storage: ToyCloudStorage, owner: string, verified: boolean, deliver: (grant: boolean) => boolean,
  now = Date.now(),
) => {
  let state = await readAuthorGiftState(storage);
  if (state.claimed) return deliver(false) ? 'synced' : 'retry';
  if (state.owner !== owner) {
    if (state.at !== undefined && now >= state.at && now - state.at < authorGiftReservationMs) return 'other';
    if (!verified) return 'unverified';
    await storage.setCloudStorage({ [authorGiftReservationKey]: JSON.stringify({ owner, at: now }) });
    state = await readAuthorGiftState(storage);
    if (state.claimed) return deliver(false) ? 'synced' : 'retry';
    if (state.owner !== owner || state.at !== now) return 'retry';
  }
  if (!deliver(true)) return 'retry';
  await writeAuthorFollowGiftCloudMarker(storage);
  if (!await hasAuthorFollowGiftCloudMarker(storage)) return 'retry';
  return 'paid';
};
