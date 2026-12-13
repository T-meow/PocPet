import { useEffect, useState, type ChangeEvent } from 'react';
import {
  createDefaultPet,
  defaultPetBirthday,
  getNeighborIdentities,
  getShopDefinitions,
  createItemRegistry,
  withPetIdentityBirthday,
  type NeighborEventContext,
  type PetState,
} from '../core/pet';
import { getAudioEnabled, playSfx, setAudioEnabled, syncBgm, unlockAudio } from '../core/audio';
import { clearPet, getPreservedCorruptPetRaw, loadPet, replacePetFromImport, type PetStorageLoadResult } from '../core/storage';
import { parsePetModZip, type ActivePetMod, type InstalledPetModSummary } from '../core/mod';
import { getPetModLibraryState, installPetMod, listInstalledPetMods, loadActivePetMod, loadPetMod, setActivePetMod } from '../core/modStorage';
import { decodeSaveSnapshot } from '../core/saveCodec';
import { resolveImportedSaveMod } from '../core/saveImport';
import { RolePicker } from './RolePicker';
import { t } from '../i18n';
import { createSaveFileName, saveTextFile, saveFileResultMessage } from '../platform/saveTextFile';
import { features, isNativeApp } from '../platform/edition';
import { setStoredSaveIdentity } from '../core/storage';
import { collectRecoveryCandidates, findNewerRecovery, readRecoveryCandidate, type SaveRecoveryCandidate } from '../platform/saveRecovery';
import { SaveRecovery } from './SaveRecovery';

import { PetApp } from './PetApp';

const createPetForMod = (mod: ActivePetMod | null) => {
  const fresh = createDefaultPet();
  if (!mod) return withPetIdentityBirthday(fresh, defaultPetBirthday);
  return {
    ...withPetIdentityBirthday(fresh, mod.manifest.birthday),
    name: mod.manifest.defaultPetName,
    recentEvent: mod.manifest.texts?.recentEvent ?? fresh.recentEvent,
  };
};

const createNeighborEventContext = (
  installedMods: readonly InstalledPetModSummary[],
  activeMod: ActivePetMod | null,
): NeighborEventContext => {
  const registry = createItemRegistry(activeMod);
  return {
    neighbors: getNeighborIdentities(installedMods, activeMod?.manifest.id),
      giftCandidates: getShopDefinitions(registry).filter((item) => !item.purchaseContents).map((item) => ({
      itemId: item.id,
      displayName: item.displayName,
      price: item.price,
    })),
  };
};

let initialAppLoadPromise: Promise<{
  mods: readonly InstalledPetModSummary[];
  mod: ActivePetMod | null;
  petResult: PetStorageLoadResult;
}> | undefined;

const loadInitialAppState = () => {
  if (!initialAppLoadPromise) {
    initialAppLoadPromise = Promise.resolve().then(() => {
      getPetModLibraryState();
      return Promise.all([listInstalledPetMods(), loadActivePetMod()]);
    })
      .then(([mods, mod]) => ({
        mods,
        mod,
        petResult: loadPet(Date.now(), createNeighborEventContext(mods, mod), mod?.manifest.defaultPetName, true),
      }));
  }
  return initialAppLoadPromise;
};

export const App = () => {
  const [initialPet, setInitialPet] = useState<PetState | null | undefined>(undefined);
  const [initialPersistenceError, setInitialPersistenceError] = useState('');
  const [startupRecovery, setStartupRecovery] = useState<Exclude<PetStorageLoadResult, { status: 'ok' }> | null>(null);
  const [recoveryCandidates, setRecoveryCandidates] = useState<SaveRecoveryCandidate[]>([]);
  const [rollbackDetected, setRollbackDetected] = useState(false);
  const [recoveryUnavailable, setRecoveryUnavailable] = useState(false);
  const [installedMods, setInstalledMods] = useState<readonly InstalledPetModSummary[]>([]);
  const [activeMod, setActiveMod] = useState<ActivePetMod | null>(null);
  const [modMessage, setModMessage] = useState('');
  const [isAudioEnabled, setAudioEnabledState] = useState(() => getAudioEnabled());

  useEffect(() => {
    let cancelled = false;
    const applyLoaded = async (petResult: PetStorageLoadResult, mod: ActivePetMod | null) => {
      const recovery = await collectRecoveryCandidates(mod?.manifest.defaultPetName, petResult.status === 'ok' ? petResult.raw : undefined);
      if (cancelled) return;
      // Some web containers disable the optional backup database. Keep their
      // healthy primary usable, while native recovery and unknown formats fail closed.
      const recoveryBlocked = recovery.unsupported || (isNativeApp() && recovery.unavailable);
      setRecoveryUnavailable(recoveryBlocked);
      if (petResult.status === 'ok') {
        const newer = findNewerRecovery(petResult.raw, recovery.candidates);
        if (newer.length && !recoveryBlocked && !petResult.persistenceError) {
          const original = decodeSaveSnapshot(petResult.raw);
          setRecoveryCandidates([...newer, { id: 'current', text: petResult.raw, format: 'stored', savedAt: original.exportedAt ? Date.parse(original.exportedAt) : original.pet.lastUpdatedAt, petName: original.pet.name, level: original.pet.level, activeMod: original.activeMod ?? mod?.manifest }]);
          setRollbackDetected(true);
          setStartupRecovery({ status: 'corrupt', raw: petResult.raw, backup: null, stage: 'storage' });
          setInitialPet(null);
          return;
        }
        setInitialPersistenceError(recoveryBlocked || (newer.length && petResult.persistenceError) ? 'recoveryCheck' : petResult.persistenceError ?? '');
        setInitialPet(petResult.pet);
        return;
      }
      setRecoveryCandidates(recovery.candidates);
      if (petResult.status !== 'missing' || recovery.candidates.length || recovery.unavailable || recovery.warnings.length) setStartupRecovery(petResult);
      if (recovery.unavailable) setModMessage(t('ui.backup.failed'));
      else if (recovery.warnings.length) setModMessage(t('ui.backup.skippedFiles', { count: recovery.warnings.length }));
      setInitialPet(null);
    };
    void loadInitialAppState()
      .then(async ({ mods, mod, petResult }) => {
        if (cancelled) return;
        setInstalledMods(mods);
        setActiveMod(mod);
        await applyLoaded(petResult, mod);
      })
      .catch(async (error) => {
        if (cancelled) return;
        setModMessage(error instanceof Error ? error.message : t('ui.settings.mod.loadFailed'));
        try { await applyLoaded(loadPet(Date.now(), undefined, undefined, true), null); }
        catch (cause) {
          if (cancelled) return;
          setRecoveryUnavailable(true);
          setStartupRecovery({ status: 'unavailable', stage: 'storage', detail: String(cause) });
          setInitialPet(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRecover = async (candidate: SaveRecoveryCandidate) => {
    try {
      let restored = readRecoveryCandidate(candidate);
      const resolution = await resolveImportedSaveMod(restored, loadPetMod, loadActivePetMod);
      restored = readRecoveryCandidate(candidate, (resolution.missingImportedMod ? restored.activeMod?.defaultPetName : undefined) ?? resolution.mod?.manifest.defaultPetName);
      const original = startupRecovery?.status === 'corrupt' ? startupRecovery.raw : '';
      const committedPet = replacePetFromImport(restored.pet, original, restored.activeMod ?? resolution.mod?.manifest ?? null, candidate.text);
      setActivePetMod(resolution.mod?.manifest.id);
      setActiveMod(resolution.mod);
      setInitialPersistenceError('');
      setInitialPet(committedPet);
      setStartupRecovery(null);
    } catch (error) { setModMessage(error instanceof Error ? error.message : t('ui.settings.save.recoveryRestoreFailed')); }
  };

  const handleExportCorruptSave = async () => {
    const raw = (startupRecovery?.status === 'corrupt' ? startupRecovery.raw : '') || getPreservedCorruptPetRaw();
    if (!raw) return;
    try {
      setModMessage(saveFileResultMessage(await saveTextFile(createSaveFileName(t('ui.settings.save.recoveryFileName')), raw)));
    } catch (error) {
      setModMessage(error instanceof Error ? error.message : t('ui.settings.save.saveFailed'));
      playSfx('error');
    }
  };

  const handleResetCorruptSave = () => {
    try {
      clearPet();
      setStartupRecovery(null);
      setInitialPet(null);
      setModMessage(t('ui.settings.save.recoveryReset'));
    } catch { setModMessage(t('ui.backup.recoveryStorage')); }
  };

  const handleAudioToggle = () => {
    const nextEnabled = !isAudioEnabled;
    setAudioEnabled(nextEnabled);
    setAudioEnabledState(nextEnabled);
    if (nextEnabled) {
      void unlockAudio().then(() => {
        syncBgm('room');
        playSfx('tap');
      });
    }
  };

  const startWithMod = (mod: ActivePetMod | null) => {
    setActivePetMod(mod?.manifest.id);
    setStoredSaveIdentity(mod?.manifest);
    setActiveMod(mod);
    setInitialPersistenceError('');
    setInitialPet(createPetForMod(mod));
    setModMessage(mod ? t('ui.settings.mod.active', { name: mod.manifest.name, version: mod.manifest.version }) : '');
  };

  const handleUseInstalledMod = async (modId: string) => {
    try {
      const loaded = await loadPetMod(modId);
      if (!loaded) throw new Error(t('ui.settings.mod.loadFailed'));
      startWithMod(loaded);
    } catch (error) {
      setModMessage(error instanceof Error ? error.message : t('ui.settings.mod.loadFailed'));
      playSfx('error');
    }
  };

  const handleImportMod = async (event: ChangeEvent<HTMLInputElement>) => {
    if (!features.importMod) return;
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = await parsePetModZip(file);
      await installPetMod(parsed);
      const mods = await listInstalledPetMods();
      setInstalledMods(mods);
      if (activeMod?.manifest.id === parsed.manifest.id) {
        setActiveMod(await loadPetMod(parsed.manifest.id));
      }
      setModMessage(parsed.warnings.length > 0
        ? t('ui.settings.mod.importedWithFallback', { name: parsed.manifest.name, count: parsed.warnings.length })
        : t('ui.settings.mod.installed', { name: parsed.manifest.name }));
    } catch (error) {
      setModMessage(error instanceof Error ? error.message : t('ui.settings.mod.importFailed'));
      playSfx('error');
    }
  };

  if (startupRecovery) {
    return <SaveRecovery candidates={recoveryCandidates} newerSave={rollbackDetected} stage={rollbackDetected || startupRecovery.status === 'missing' ? undefined : startupRecovery.stage}
      unavailable={startupRecovery.status === 'unavailable' || recoveryUnavailable} raw={startupRecovery.status === 'corrupt' ? startupRecovery.raw : ''} message={modMessage}
      onRestore={handleRecover} onExport={() => void handleExportCorruptSave()} onStartNew={handleResetCorruptSave}
      onImport={async (text) => handleRecover({ id: 'import', text, format: 'file', savedAt: Date.now(), petName: '', level: 0 })} />;
  }

  if (initialPet === undefined) {
    return (
      <RolePicker
        installedMods={[]}
        modMessage={modMessage}
        isAudioEnabled={isAudioEnabled}
        isLoading
        onUseInstalledMod={() => undefined}
        onImportMod={handleImportMod}
        onAudioToggle={handleAudioToggle}
      />
    );
  }

  if (!initialPet) {
    return (
      <RolePicker
        installedMods={installedMods}
        modMessage={modMessage}
        isAudioEnabled={isAudioEnabled}
        onUseInstalledMod={(modId) => void handleUseInstalledMod(modId)}
        onImportMod={handleImportMod}
        onAudioToggle={handleAudioToggle}
      />
    );
  }

  return (
    <PetApp
      key={initialPet.createdAt + ':' + (activeMod?.manifest.id ?? 'builtin')}
      initialPet={initialPet}
      initialPersistenceError={initialPersistenceError}
      initialActiveMod={activeMod}
      initialInstalledMods={installedMods}
      onResetToPicker={(storedMod, storedMods) => {
        setActiveMod(storedMod);
        setInstalledMods(storedMods);
        setInitialPet(null);
      }}
    />
  );
};
