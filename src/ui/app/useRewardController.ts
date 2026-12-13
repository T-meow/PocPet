import { useState, type MutableRefObject } from 'react';
import {
  claimAvailableDateRewards,
  clampCoins,
  gardenCompensationCoins,
  gardenCompensationRewardId,
  recordEarnedCoins,
  type ClaimedDateReward,
  type PetState,
} from '../../core/pet';
import { playSfx } from '../../core/audio';
import { claimCommunityWorkGift, communityWorkGiftRewardId, communityWorkGiftTickets, isCommunityWorkGiftAvailable } from '../../core/communityWorkGift';
import { acknowledgementsGiftRewardId, claimAcknowledgementsGift } from '../../core/acknowledgementsGift';
import { t } from '../../i18n';

export type FloatingRewardConfig = { id: string; coins?: number; gachaTickets?: number; eventKey: string };
export type RewardPopupData = Pick<ClaimedDateReward, 'id' | 'title' | 'message' | 'coins' | 'hearts' | 'gachaTickets' | 'items'>;

const communityWorkFloatingReward: FloatingRewardConfig =
  { id: communityWorkGiftRewardId, gachaTickets: communityWorkGiftTickets, eventKey: 'ui.rewards.communityWorkGiftReceived' };

export const getAvailableFloatingReward = (pet: PetState) =>
  isCommunityWorkGiftAvailable(pet) ? communityWorkFloatingReward : undefined;

interface RewardControllerOptions {
  pet: PetState;
  petRef: MutableRefObject<PetState>;
  saveAction: (next: PetState, mode: 'event') => PetState | undefined;
  commitPet: (next: PetState) => PetState;
  hasLoadedModRef: MutableRefObject<boolean>;
  playAfterUnlock: (id: 'coin' | 'notification') => void;
}

export const useRewardController = ({ pet, petRef, saveAction, commitPet, hasLoadedModRef, playAfterUnlock }: RewardControllerOptions) => {
  const [queue, setQueue] = useState<RewardPopupData[]>([]);

  const enqueueReward = (reward: RewardPopupData) => {
    setQueue((current) => current.some((queued) => queued.id === reward.id) ? current : [...current, reward]);
  };

  const claimDateRewards = () => {
    if (!hasLoadedModRef.current) return;
    const current = petRef.current;
    const result = claimAvailableDateRewards(current);
    if (result.pet === current || !saveAction(commitPet(result.pet), 'event')) return;
    if (result.rewards.length) {
      result.rewards.forEach(enqueueReward);
      playSfx('notification');
    }
  };

  const claimFloatingReward = (reward: FloatingRewardConfig) => {
    if (!hasLoadedModRef.current || reward.id !== communityWorkGiftRewardId) return;
    const current = petRef.current;
    const result = claimCommunityWorkGift(current);
    if (!result.claimed || !saveAction(commitPet(result.pet), 'event')) return;
    const tickets = result.pet.goldenAppleGacha.tickets - current.goldenAppleGacha.tickets;
    playAfterUnlock('coin');
    enqueueReward({
      id: communityWorkGiftRewardId,
      title: t('ui.rewards.communityWorkGiftTitle'),
      message: t('ui.rewards.communityWorkGiftMessage', { count: tickets }),
      gachaTickets: tickets, items: [],
    });
  };

  const claimAcknowledgementsReward = () => {
    if (!hasLoadedModRef.current) return;
    const current = petRef.current;
    const next = claimAcknowledgementsGift(current);
    if (next !== current && saveAction(commitPet(next), 'event')) playAfterUnlock('coin');
  };

  const claimGardenCompensation = () => {
    const current = petRef.current;
    if (current.claimedRewardIds.includes(gardenCompensationRewardId)) return;
    const next = recordEarnedCoins({
      ...current, coins: clampCoins(current.coins + gardenCompensationCoins),
      claimedRewardIds: [...current.claimedRewardIds, gardenCompensationRewardId],
      recentEvent: t('pet.reward.gardenCompensation', { coins: gardenCompensationCoins }),
    }, gardenCompensationCoins);
    if (saveAction(commitPet(next), 'event')) playAfterUnlock('coin');
  };

  return {
    activeReward: queue[0],
    closeActiveReward: () => setQueue((current) => current.slice(1)),
    enqueueReward,
    availableFloatingReward: getAvailableFloatingReward(pet),
    hasClaimedAcknowledgementsGift: pet.claimedRewardIds.includes(acknowledgementsGiftRewardId),
    hasClaimedGardenCompensation: pet.claimedRewardIds.includes(gardenCompensationRewardId),
    claimDateRewards,
    claimFloatingReward,
    claimAcknowledgementsGift: claimAcknowledgementsReward,
    claimGardenCompensation,
  };
};
