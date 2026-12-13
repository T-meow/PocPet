import { museumQuestIds, museumQuests, type MuseumQuestId } from './museumData';
import type { Inventory, PetState } from './petTypes';
import type { RegionId } from './expeditionTypes';

export const getMuseumPrerequisite = (pet: PetState, id: MuseumQuestId, key: string) => {
  if (!key.startsWith('cook:') && !key.startsWith('visit:')) return;
  const objectives = museumQuests[id].objectives, progress = pet.museum.quests[id]?.progress;
  const index = objectives.findIndex(goal => goal.key === key);
  if (index < 1) return;
  return objectives.slice(0, index).find(goal => !goal.key.startsWith('cook:') && !goal.key.startsWith('visit:')
    && (progress?.[goal.key] ?? 0) < goal.amount);
};

// Call only inside an already guarded domain transaction, never on inventory transfers or readback.
export const recordMuseumEvent = (pet: PetState, key: string, quantity: number, at: number): PetState => {
  if (!pet.museum || pet.timePause || !Number.isFinite(quantity) || quantity <= 0) return pet;
  let quests = pet.museum.quests;
  for (const id of museumQuestIds) {
    const state = quests[id], def = museumQuests[id], objective = def.objectives.find(g => g.key === key);
    if (!state || state.completedAt || !objective || at < state.acceptedAt || (state.progress[key] ?? 0) >= objective.amount) continue;
    // Cooking and the final record follow the preparation objectives in the same commission.
    if (getMuseumPrerequisite(pet, id, key)) continue;
    const progress = { ...state.progress, [key]: Math.min(objective.amount, (state.progress[key] ?? 0) + Math.floor(quantity)) };
    quests = { ...quests, [id]: { ...state, progress, ...(def.objectives.every(g => (progress[g.key] ?? 0) >= g.amount) ? { completedAt: at } : {}) } };
  }
  return quests === pet.museum.quests ? pet : { ...pet, museum: { ...pet.museum, quests } };
};
export const recordMuseumGather = (pet: PetState, region: RegionId, items: Inventory, at: number) => Object.entries(items).reduce((next, [id, quantity]) => recordMuseumEvent(next, `gather:${region}:${id}`, quantity, at), pet);
