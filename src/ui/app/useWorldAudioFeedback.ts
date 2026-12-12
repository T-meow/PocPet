import { useEffect, useRef, type MouseEvent } from 'react';
import { playSfx, queueButtonSfx, unlockAudio } from '../../core/audio';
import type { PetState } from '../../core/petTypes';
import type { ActivePage } from './useAppNavigation';
import { createFishingBiteCue, getWorldActionSfx } from './worldAudio';

export const handleUiAudioCapture = ({ target }: MouseEvent<HTMLElement>) => {
  const control = target instanceof Element
    ? target.closest('button, summary, [role="button"], input[type="checkbox"], input[type="radio"]')
    : null;
  // Game boards already handle pointer releases, keyboard input and click sounds.
  if (!control || control.closest(':disabled, [aria-disabled="true"], [data-minigames-root], .matching-board, .catch-board, .bubbles-board')) {
    void unlockAudio();
    return;
  }
  if (control.tagName === 'SUMMARY') {
    queueButtonSfx(control.parentElement?.hasAttribute('open') ? 'close' : 'open');
  } else if (control.hasAttribute('aria-expanded') || control.getAttribute('aria-haspopup') === 'dialog') {
    queueButtonSfx(control.getAttribute('aria-expanded') === 'true' ? 'close' : 'open');
  } else {
    queueButtonSfx('tap');
  }
};

export const useWorldAudioFeedback = (pet: PetState, page: ActivePage, blocked: boolean, actorId: string) => {
  const previous = useRef({ pet, page, blocked, actorId });
  useEffect(() => {
    const before = previous.current;
    previous.current = { pet, page, blocked, actorId };
    if (blocked || before.blocked || before.page !== page || before.actorId !== actorId) return;
    const sound = getWorldActionSfx(before.pet, pet, page);
    if (sound) playSfx(sound);
  }, [pet, page, blocked, actorId]);

  const biteCue = useRef(createFishingBiteCue());
  const session = pet.community.fishing.active?.mode === 'manual' ? pet.community.fishing.active : undefined;
  useEffect(() => {
    if (blocked || page !== 'community' || !session || session.phase !== 'waiting') return;
    const timer = window.setTimeout(() => {
      if (biteCue.current(session, Date.now())) playSfx('fishing_bite');
    }, Math.max(0, session.biteAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [blocked, page, session?.id, session?.biteAt, session?.phase]);
};
