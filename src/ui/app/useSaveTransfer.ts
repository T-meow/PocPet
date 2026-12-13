import { useRef, useState, type ChangeEvent } from 'react';
import { defaultPetBirthday, withBackfilledBirthday, type PetBirthday, type PetState } from '../../core/pet';
import { playAfterUnlock, playSfx } from '../../core/audio';
import { assertStorageUnchanged, getStoredSaveIdentity, getImportBackup, replacePetFromImport } from '../../core/storage';
import { type ActivePetMod } from '../../core/mod';
import { builtinMintMod } from '../../core/builtinPetMods';
import { loadActivePetMod, loadPetMod, setActivePetMod } from '../../core/modStorage';
import { createSaveFileText, mintSaveAppId, parseSaveFileText, type PocPetImportedSave } from '../../core/saveCodec';
import { resolveImportedSaveMod } from '../../core/saveImport';
import type { useMusicCompanion } from './useMusicCompanion';
import { t, type LanguageCode } from '../../i18n';
import { createSaveFileName, saveTextFile, shareTextFile, saveFileResultMessage } from '../../platform/saveTextFile';
import type { usePetSession } from './usePetSession';
import type { useToyIntegration } from './useToyIntegration';
import type { BackupSnapshot } from '../../platform/automaticBackup';

type TransferOptions = {
  gate: ReturnType<typeof useImportGate>;
  petRef: ReturnType<typeof usePetSession>['petRef'];
  adoptCommittedPet: (pet: PetState) => void;
  activeMod: ActivePetMod | null;
  setActiveMod: (mod: ActivePetMod | null) => void;
  setModMessage: (text: string) => void;
  setDraftName: (name: string) => void;
  setDraftBirthday: (birthday: PetBirthday | undefined) => void;
  modChangePendingRef: { current: boolean };
  modDeletePendingRef: { current: boolean };
  music: Pick<ReturnType<typeof useMusicCompanion>, 'pause' | 'detach'>;
  musicBlocked: boolean;
  toyIntegration: Pick<ReturnType<typeof useToyIntegration>, 'upload' | 'restore'>;
  language: LanguageCode;
};

const readFileText = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error(t('ui.settings.save.readFileFailed')));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsText(file);
  });

export const useImportGate = () => {
  const [pendingImportedSave, setPendingImportedSave] = useState<PocPetImportedSave | null>(null);
  const [isImportingSave, setIsImportingSave] = useState(false);
  const importInProgressRef = useRef(false);
  return { pendingImportedSave, setPendingImportedSave, isImportingSave, setIsImportingSave, importInProgressRef };
};

export const useSaveTransfer = ({
  gate, petRef, adoptCommittedPet, activeMod, setActiveMod, setModMessage, setDraftName, setDraftBirthday,
  modChangePendingRef, modDeletePendingRef, music, musicBlocked, toyIntegration, language,
}: TransferOptions) => {
  const { pendingImportedSave, setPendingImportedSave, setIsImportingSave, importInProgressRef } = gate;
  const [saveText, setSaveText] = useState('');
  const [saveFileName, setSaveFileName] = useState('pocpet-save.pocpet');
  const [isSharingSaveFile, setSharingSaveFile] = useState(false);
  const [importSaveText, setImportSaveText] = useState('');
  const [pendingImportSourceText, setPendingImportSourceText] = useState('');
  const [hasImportBackup, setHasImportBackup] = useState(() => Boolean(getImportBackup()));
  const [isCloudUploadConfirmOpen, setCloudUploadConfirmOpen] = useState(false);
  const handleExportSave = () => {
    const text = createSaveFileText(petRef.current, getStoredSaveIdentity() ?? activeMod?.manifest);
    setSaveText(text);
    setSaveFileName(createSaveFileName(petRef.current.name));
    setModMessage(t('ui.settings.save.generated'));
  };

  const handleDownloadSave = async () => {
    const text = createSaveFileText(petRef.current, getStoredSaveIdentity() ?? activeMod?.manifest);
    setSaveText(text);
    const fileName = createSaveFileName(petRef.current.name);
    setSaveFileName(fileName);
    try {
      setModMessage(saveFileResultMessage(await saveTextFile(fileName, text)));
    } catch (error) {
      setModMessage(error instanceof Error ? error.message : t('ui.settings.save.saveFailed'));
      playSfx('error');
    }
  };

  const handleCopySave = async () => {
    try { await navigator.clipboard.writeText(saveText); setModMessage(t('ui.backup.copied')); }
    catch { setModMessage(t('ui.backup.copyFallback')); }
  };
  const handleShareSaveFile = async () => {
    if (!saveText || isSharingSaveFile) return;
    setSharingSaveFile(true);
    try { setModMessage(saveFileResultMessage(await shareTextFile(saveFileName, saveText))); }
    catch { setModMessage(t('ui.settings.save.phoneSaveFailed')); }
    finally { setSharingSaveFile(false); }
  };
  const handleExportBackup = async (snapshot: BackupSnapshot) => {
    setSaveText(snapshot.text);
    const fileName = createSaveFileName(snapshot.petName, snapshot.savedAt);
    setSaveFileName(fileName);
    try {
      setModMessage(saveFileResultMessage(await saveTextFile(fileName, snapshot.text)));
    } catch { setModMessage(t('ui.settings.save.saveFailed')); }
  };

  const handleConfirmCloudUpload = async () => {
    setCloudUploadConfirmOpen(false);
    try {
      await toyIntegration.upload();
      playAfterUnlock('notification');
    } catch (error) {
      setModMessage(error instanceof Error ? error.message : t('ui.settings.cloud.uploadFailed'));
      playSfx('error');
    }
  };

  const handleCloudRestore = async () => {
    try {
      const restored = await toyIntegration.restore();
      await prepareImportSaveFromText(restored.plainText);
      if (restored.recoveredFromPrevious) setModMessage(t('ui.settings.cloud.restoreFallback'));
    } catch (error) {
      setModMessage(error instanceof Error ? error.message : t('ui.settings.cloud.restoreFailed'));
      playSfx('error');
    }
  };

  const prepareImportSaveFromText = async (text: string) => {
    if (importInProgressRef.current) return;
    try {
      const imported = parseSaveFileText(text);
      if (musicBlocked) music.pause(); else await music.detach();
      setPendingImportedSave(imported);
      setPendingImportSourceText(text);
      setModMessage(t('ui.settings.save.previewReady'));
    } catch (error) {
      setPendingImportedSave(null);
      setPendingImportSourceText('');
      setModMessage(error instanceof Error ? error.message : t('ui.settings.save.importFailed'));
      playSfx('error');
    }
  };

  const handleConfirmImportSave = async () => {
    const preview = pendingImportedSave;
    const sourceText = pendingImportSourceText;
    if (!preview || !sourceText || importInProgressRef.current || modChangePendingRef.current || modDeletePendingRef.current) return;

    importInProgressRef.current = true;
    setIsImportingSave(true);
    const previousActiveModId = activeMod?.manifest.id;
    let activeModResourcesMayHaveChanged = false;
    let importCommitted = false;

    try {
      let imported = parseSaveFileText(sourceText, Date.now());
      const importedMod = imported.activeMod;
      const { mod: resolvedMod, missingImportedMod, usedMintFallback } = await resolveImportedSaveMod(imported, loadPetMod, loadActivePetMod);
      imported = parseSaveFileText(sourceText, Date.now(), (missingImportedMod ? importedMod?.defaultPetName : undefined) ?? resolvedMod?.manifest.defaultPetName);
      activeModResourcesMayHaveChanged = Boolean(resolvedMod);
      const nextPet = resolvedMod
        ? withBackfilledBirthday(imported.pet, resolvedMod.manifest.birthday)
        : importedMod
          ? imported.pet
          : withBackfilledBirthday(imported.pet, defaultPetBirthday);

      await music.detach(true);
      assertStorageUnchanged();
      setActivePetMod(resolvedMod?.manifest.id);
      activeModResourcesMayHaveChanged = true;
      const committedPet = replacePetFromImport(nextPet, createSaveFileText(petRef.current, getStoredSaveIdentity() ?? activeMod?.manifest), importedMod ?? resolvedMod?.manifest ?? null, sourceText);
      importCommitted = true;

      setHasImportBackup(true);
      setActiveMod(resolvedMod);
      adoptCommittedPet(committedPet);
      setDraftName(committedPet.name);
      setDraftBirthday(committedPet.birthday);
      setImportSaveText('');
      setPendingImportedSave(null);
      setPendingImportSourceText('');
      setModMessage(
        importedMod && missingImportedMod
          ? t(
              usedMintFallback
                ? 'ui.settings.save.importedMissingModFallbackMint'
                : 'ui.settings.save.importedMissingMod',
              { name: importedMod.name, version: importedMod.version },
            )
          : t('ui.settings.save.imported'),
      );
    } catch (error) {
      if (!importCommitted && activeModResourcesMayHaveChanged) {
        try {
          setActivePetMod(previousActiveModId);
          setActiveMod(previousActiveModId ? await loadPetMod(previousActiveModId) : null);
        } catch {
          // Keep the original import error; persistent pet storage rolls itself back.
        }
      }
      setModMessage(error instanceof Error ? error.message : t('ui.settings.save.importFailed'));
      playSfx('error');
    } finally {
      importInProgressRef.current = false;
      setIsImportingSave(false);
    }
  };

  const handleCancelImportSave = () => {
    if (importInProgressRef.current) return;
    setPendingImportedSave(null);
    setPendingImportSourceText('');
  };

  const handleImportSaveFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      await prepareImportSaveFromText(await readFileText(file));
    } catch (error) {
      setModMessage(error instanceof Error ? error.message : t('ui.settings.save.readFailed'));
    }
  };

  const handleRestoreImportBackup = () => {
    const backupText = getImportBackup();
    if (!backupText) {
      setHasImportBackup(false);
      setModMessage(t('ui.settings.save.importBackupMissing'));
      playSfx('error');
      return;
    }
    prepareImportSaveFromText(backupText);
  };

  const pendingImportExportTime = pendingImportedSave?.exportedAt
    ? new Date(pendingImportedSave.exportedAt).toLocaleString(language)
    : t('ui.settings.save.previewLegacyTime');
  const pendingImportModSummary = pendingImportedSave?.activeMod
    ?? (pendingImportedSave?.sourceApp === mintSaveAppId ? builtinMintMod.manifest : undefined);
  const pendingImportMod = pendingImportModSummary
    ? `${pendingImportModSummary.name} v${pendingImportModSummary.version}`
    : t('ui.settings.save.previewBuiltinMod');
  const pendingImportMessage = pendingImportedSave
    ? t('ui.settings.save.previewMessage', {
        name: pendingImportedSave.pet.name,
        level: pendingImportedSave.pet.level,
        exportedAt: pendingImportExportTime,
        mod: pendingImportMod,
        format: t(pendingImportedSave.requiresMigration ? 'ui.settings.save.formatLegacy' : 'ui.settings.save.formatV2'),
        migration: pendingImportedSave.requiresMigration ? t('ui.settings.save.previewMigration') : [
          t('ui.settings.save.previewCurrent'),
          t(pendingImportedSave.pet.saveMetadata.compensation === 'pending' ? 'ui.settings.save.migrationPending' : pendingImportedSave.pet.saveMetadata.origin === 'legacy' ? 'ui.settings.save.migrationComplete' : 'ui.settings.save.newProgress'),
          Object.keys(pendingImportedSave.pet.saveMetadata.pendingItems).length ? t('pet.reward.saveMigrationPending') : '',
        ].filter(Boolean).join(' '),
      })
    : '';
  return {
    saveText, setSaveText, isSharingSaveFile, importSaveText, setImportSaveText, hasImportBackup,
    isCloudUploadConfirmOpen, setCloudUploadConfirmOpen, pendingImportMessage, handleConfirmCloudUpload,
    handleCloudRestore, prepareImportSaveFromText, handleConfirmImportSave, handleCancelImportSave,
    handleImportSaveFileChange, handleRestoreImportBackup, handleExportSave, handleDownloadSave,
    handleCopySave, handleShareSaveFile, handleExportBackup,
  };
};
