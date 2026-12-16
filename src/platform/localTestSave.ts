import fixture from '../../docs/test-saves/full-facilities.pocpet.json?raw';
import { createSaveFileText, parseSaveFileText } from '../core/saveCodec';
import { localTestSaves, petStorageKey } from './saveStorage';

export const prepareLocalTestSave = () => {
  if (!localTestSaves || localTestSaves.stopped) return;
  // A release preview may share this origin. Only initialize the empty in-memory store.
  const now = Date.now();
  const { pet, activeMod } = parseSaveFileText(fixture, now);
  localTestSaves.setItem(petStorageKey, createSaveFileText(pet, activeMod, now));
};
