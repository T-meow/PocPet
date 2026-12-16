import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { advancePet, evaluateAchievementUnlocks, type AchievementView, type NeighborEventContext, type PetState } from '../../core/pet';
import { playSfx, setAudioTemporarilyMuted } from '../../core/audio';
import { retryUpgradeBackup, savePet, savePetForMod, takeStorageFeedback } from '../../core/storage';
import type { PocPetSaveModSummary } from '../../core/saveCodec';
import { updatePetSession, type FeedbackMode, type PetSessionState } from './petSessionFeedback';
import { cancelPendingNativeSave, flushNativeSave, subscribeNativeSave } from '../../platform/nativeSave';
import { localTestSaves, petStorageKey } from '../../platform/saveStorage';
import { advanceSessionTick } from '../../core/petLifecycle';
import { canDeferTick } from './sessionCheckpoint';
import { prepareTimePause, resumePetTime } from '../../core/timePause';
import { commitTimePauseAfterBackup, type TimePauseBackupWriter } from './timePauseTransaction';
import { applyNativeListeningReceipt, type NativeListeningReceipt } from '../../core/musicCompanion';

export type AchievementToast = { kind: 'single'; achievement: AchievementView } | { kind: 'review' };

interface CommitOptions {
  silent?: boolean;
}

interface PetSession {
  pet: PetState;
  petRef: MutableRefObject<PetState>;
  setPet: Dispatch<SetStateAction<PetState>>;
  setPetWithFeedback: Dispatch<SetStateAction<PetState>>;
  setPetWithEventFeedback: Dispatch<SetStateAction<PetState>>;
  commitPet: (next: PetState, options?: CommitOptions) => PetState;
  achievementToast: AchievementToast | null;
  setAchievementToast: Dispatch<SetStateAction<AchievementToast | null>>;
  persistenceError: string;
  retryPersistence: () => void;
  adoptCommittedPet: (pet: PetState) => void;
  saveAction: (pet: PetState, mode?: FeedbackMode, identity?: PocPetSaveModSummary) => PetState | undefined;
  saveListeningReceipt: (owner: string, receipt: NativeListeningReceipt) => PetState | undefined;
  timePauseBusy: boolean;
  freezeTime: (backup: TimePauseBackupWriter) => Promise<boolean>;
  resumeTime: () => void;
}

export const usePetSession = (
  initialPet: PetState,
  isHomeRef: MutableRefObject<boolean>,
  eventContext?: NeighborEventContext,
  initialPersistenceError = '',
  onFeedback?: (text: string) => void,
): PetSession => {
  const [session, setSession] = useState<PetSessionState>({ pet: initialPet, feedback: [] });
  const { pet } = session;
  const sessionRef = useRef(session);
  const petRef = useRef(pet);
  const [persistenceError, setPersistenceError] = useState(initialPersistenceError);
  const [nativeSaveError, setNativeSaveError] = useState('');
  const paused = useRef(Boolean(initialPersistenceError));
  const timePauseInProgress = useRef(false);
  const [timePauseBusy, setTimePauseBusy] = useState(false);
  const feedbackId = useRef(0);
  const dirty = useRef(false);
  const pendingToast = useRef<{ pet: PetState; toast: AchievementToast }>();
  const lastSave = useRef(0);
  const persist = (next: PetState, immediateNative = true, identity?: PocPetSaveModSummary) => {
    try {
      const saved = identity ? savePetForMod(next, identity) : savePet(next, immediateNative);
      lastSave.current = Date.now();
      dirty.current = false;
      for (const message of takeStorageFeedback()) onFeedbackRef.current?.(message);
      return saved;
    } catch (error) {
      paused.current = true;
      const conflict = error instanceof Error && error.message === 'storage-conflict';
      if (conflict) cancelPendingNativeSave();
      setPersistenceError(conflict ? 'conflict' : 'saveError');
      return undefined;
    }
  };
  const persistRef = useRef(persist);
  persistRef.current = persist;
  const publish = useCallback((next: PetSessionState) => {
    sessionRef.current = next;
    petRef.current = next.pet;
    setSession(next);
  }, []);
  const applyUpdate = useCallback((action: SetStateAction<PetState>, mode: FeedbackMode, tick = false, identity?: PocPetSaveModSummary) => {
    if (paused.current || timePauseInProgress.current || (identity && petRef.current.timePause)) return;
    const id = ++feedbackId.current;
    const current = sessionRef.current;
    const next = updatePetSession(current, action, mode, id);
    if (next === current) return current.pet;
    if (tick && canDeferTick(current.pet, next.pet, Date.now() - lastSave.current)) {
      dirty.current = true;
      publish(next);
      return next.pet;
    }
    // Actions and rewards must be durable before their success is published.
    const saved = persistRef.current(next.pet, true, identity);
    const notice = pendingToast.current;
    pendingToast.current = undefined;
    if (saved && notice?.pet === next.pet) {
      setAchievementToast(notice.toast);
      playSfx('notification');
    }
    if (saved) publish({ ...next, pet: saved });
    return saved;
  }, [publish]);
  const setPet = useCallback<Dispatch<SetStateAction<PetState>>>((action) => applyUpdate(action, 'quiet'), [applyUpdate]);
  const setPetWithFeedback = useCallback<Dispatch<SetStateAction<PetState>>>((action) => applyUpdate(action, 'action'), [applyUpdate]);
  const setPetWithEventFeedback = useCallback<Dispatch<SetStateAction<PetState>>>((action) => applyUpdate(action, 'event'), [applyUpdate]);
  const saveListeningReceipt = (owner: string, receipt: NativeListeningReceipt) => {
    if (paused.current || timePauseInProgress.current) return undefined;
    const current = sessionRef.current;
    const next = applyNativeListeningReceipt(current.pet, owner, receipt);
    if (next === current.pet) return current.pet;
    // This only records audio already heard before a freeze. Frozen gameplay
    // stays unchanged; the listening time and receipt are persisted together.
    const saved = persistRef.current(next);
    if (saved) publish({ ...current, pet: saved });
    return saved;
  };
  const deliveredId = useRef(0);
  const onFeedbackRef = useRef(onFeedback);
  onFeedbackRef.current = onFeedback;
  useEffect(() => {
    for (const entry of session.feedback) {
      if (entry.id <= deliveredId.current) continue;
      deliveredId.current = entry.id;
      onFeedbackRef.current?.(entry.text);
    }
  }, [session.feedback]);
  const [achievementToast, setAchievementToast] = useState<AchievementToast | null>(null);
  const adoptCommittedPet = (saved: PetState) => {
    lastSave.current = Date.now();
    dirty.current = false;
    paused.current = false;
    setPersistenceError('');
    publish({ pet: saved, feedback: [] });
  };
  const retryPersistence = () => {
    if (persistenceError === 'upgradeBackup') {
      try { if (!retryUpgradeBackup()) { setPersistenceError('conflict'); return; } }
      catch { return; }
    }
    if (persistenceError === 'saveError' || persistenceError === 'upgradeBackup') {
      const saved = persist(petRef.current);
      if (saved) adoptCommittedPet(saved);
    }
    void flushNativeSave();
  };

  useEffect(() => {
    if (localTestSaves) return;
    const changed = (event: StorageEvent) => {
      if (event.key === petStorageKey || event.key === null) {
        paused.current = true;
        cancelPendingNativeSave();
        setPersistenceError('conflict');
      }
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);

  const commitPet = (next: PetState, options: CommitOptions = {}) => {
    if (next.timePause) return next;
    const result = evaluateAchievementUnlocks(next);
    if (!options.silent && isHomeRef.current && result.unlocked.length > 0) {
      pendingToast.current = { pet: result.pet, toast:
        result.unlocked.length === 1 && !result.pet.achievements.pendingReviewNotice
          ? { kind: 'single', achievement: result.unlocked[0] }
          : { kind: 'review' } };
    }
    return result.pet;
  };

  const commitRef = useRef(commitPet);
  commitRef.current = commitPet;
  const eventContextRef = useRef(eventContext);
  eventContextRef.current = eventContext;

  const freezeTime = async (backup: TimePauseBackupWriter) => {
    if (paused.current || nativeSaveError || timePauseInProgress.current || petRef.current.timePause) return false;
    timePauseInProgress.current = true;
    setTimePauseBusy(true);
    try {
      const candidate = prepareTimePause(petRef.current, Date.now(), eventContextRef.current);
      const { timePause, ...settled } = candidate;
      const saved = persistRef.current(commitRef.current(settled, { silent: true }));
      if (!saved) throw new Error('当前存档写入失败，请先修复存档，再备份并冻结。');
      publish({ pet: saved, feedback: [] });
      return await commitTimePauseAfterBackup({ ...saved, timePause }, backup,
        () => !paused.current && petRef.current === saved,
        (frozen) => {
          const committed = persistRef.current(frozen);
          if (committed) publish({ pet: committed, feedback: [] });
          return committed;
        });
    } finally {
      timePauseInProgress.current = false;
      setTimePauseBusy(false);
    }
  };

  const resumeTime = () => {
    if (paused.current || timePauseInProgress.current || !petRef.current.timePause) return;
    const resumed = persistRef.current(resumePetTime(petRef.current));
    if (resumed) publish({ pet: resumed, feedback: [] });
  };

  useLayoutEffect(() => {
    if (paused.current) return;
    const saved = persistRef.current(petRef.current);
    if (saved && saved !== petRef.current) publish({ ...sessionRef.current, pet: saved });
  }, []);

  useEffect(() => subscribeNativeSave(setNativeSaveError), []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      applyUpdate((current) => commitRef.current(advanceSessionTick(current, Date.now(), eventContextRef.current)), 'event', true);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const flush = () => {
      if (paused.current || timePauseInProgress.current) return;
      if (dirty.current) {
        const saved = persistRef.current(petRef.current);
        if (saved && saved !== petRef.current) publish({ ...sessionRef.current, pet: saved });
      }
      void flushNativeSave();
    };
    const handleVisibilityChange = () => {
      const isVisible = document.visibilityState === 'visible';
      setAudioTemporarilyMuted(!isVisible);
      if (isVisible) {
        applyUpdate((current) => commitRef.current(advancePet(current, Date.now(), eventContextRef.current)), 'event');
      } else flush();
    };

    setAudioTemporarilyMuted(document.visibilityState !== 'visible');
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flush);
    return () => { document.removeEventListener('visibilitychange', handleVisibilityChange); window.removeEventListener('pagehide', flush); };
  }, []);

  return { pet, petRef, setPet, setPetWithFeedback, setPetWithEventFeedback, commitPet, achievementToast, setAchievementToast, persistenceError: persistenceError || (nativeSaveError ? 'nativeSave' : ''), retryPersistence, adoptCommittedPet, saveAction: (next, mode = 'quiet', identity) => applyUpdate(next, mode, false, identity), saveListeningReceipt, timePauseBusy, freezeTime, resumeTime };
};
