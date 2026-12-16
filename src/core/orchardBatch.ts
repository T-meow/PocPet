import { getEffectiveDailyDateKey } from './gameClock';
import { finishFarmNeighborAction, type FarmNeighborCandidates } from './farmNeighbor';
import { advanceGarden, fertilizeTree, gardenFertilizerItemIds, gardenTreeSaplingItemIds, getGardenActionBlockedReason, getGardenCarePreview, goldenAppleTreeLimit, harvestTree, isOrdinaryGardenTree, plantTree, waterTree } from './garden';
import type { GardenTreeId, PetState } from './petTypes';
import { t } from '../i18n';

export type OrchardBatch = { kind: 'water' | 'fertilize' | 'harvest' } | { kind: 'plant'; treeId: GardenTreeId };

export const saplingCapacity = (pet: PetState, treeId: GardenTreeId) => {
  const stock = pet.inventory[gardenTreeSaplingItemIds[treeId]] ?? 0;
  if (treeId !== 'golden_apple_tree') return stock;
  return Math.min(stock, Math.max(0, goldenAppleTreeLimit - pet.garden.slots.filter(slot => slot.treeId === treeId).length));
};

// Both the action labels and the transaction use the same ordered selection.
export const orchardTargets = (pet: PetState, action: OrchardBatch, now: number) => {
  const slots = pet.garden.slots.filter(slot => slot.unlocked);
  const day = getEffectiveDailyDateKey(pet, now);
  switch (action.kind) {
    case 'plant':
      return slots.filter(slot => slot.state === 'empty').slice(0, saplingCapacity(pet, action.treeId));
    case 'water':
      return slots.filter(slot => slot.state === 'growing' && slot.lastWateredDateKey !== day
        && getGardenCarePreview(pet, slot, 'water', now).actualReductionMs > 0);
    case 'fertilize':
      return slots.filter(slot => slot.state === 'growing' && slot.treeId && isOrdinaryGardenTree(slot.treeId)
        && getGardenCarePreview(pet, slot, 'normal', now).actualReductionMs > 0)
        .slice(0, pet.inventory[gardenFertilizerItemIds.normal] ?? 0);
    case 'harvest':
      return slots.filter(slot => slot.state === 'ready');
  }
};

export const runOrchardBatch = (pet: PetState, action: OrchardBatch, now: number, neighbors?: FarmNeighborCandidates) => {
  if (!Number.isFinite(now) || getGardenActionBlockedReason(pet, now, true)) return pet;
  const before = advanceGarden(pet, now);
  const slots = orchardTargets(before, action, now);
  let next = before, count = 0;
  for (const { slotIndex } of slots) {
    const current = next;
    switch (action.kind) {
      case 'plant': next = plantTree(current, slotIndex, action.treeId, now, null); break;
      case 'water': next = waterTree(current, slotIndex, now, null); break;
      case 'fertilize': next = fertilizeTree(current, slotIndex, 'normal', now, 1, null); break;
      case 'harvest': next = harvestTree(current, slotIndex, now, null); break;
    }
    if (next.lastInteractionAt === now && (next.inventory !== current.inventory
      || next.garden.dailyWaterCount > current.garden.dailyWaterCount
      || next.garden.lifetimeHarvestCount > current.garden.lifetimeHarvestCount)) count++;
  }
  if (!count) return next;
  const summary = action.kind === 'plant' ? `栽种${t('ui.garden.trees.' + action.treeId + '.name')} ×${count}`
    : action.kind === 'water' ? `浇水 ${count} 棵`
    : action.kind === 'fertilize' ? `照料 ${count} 棵普通树，消耗普通肥 ×${count}`
    : `收获 ${count} 棵，获得 ${next.hearts - before.hearts} 颗心心${count < slots.length ? '，超出容量的收获仍留在树上' : ''}`;
  return finishFarmNeighborAction({ ...next, recentEvent: `果园已${summary}。` }, '打理果园', now, neighbors);
};
