import { advancePet } from './petLifecycle';
import { getPetEnergyCap, getPetStatCap, updatePetSatiety } from './petStats';
import type { PetState } from './petTypes';
import { getToolUsesLeft, spendToolUse } from './toolDurability';
import { getAdventureStepCount, getAdventureSteps } from './adventureData';
import { getAdventureChoicePreview } from './adventure';
import { getAdventureStageChoices } from './adventureGathering';
import { formatInteger } from './displayNumbers';
import { adventureTripProgress, campaignEventVisible, campaignVisitComplete, getCampaignState } from './explorationCampaignState';
import { getCampaignStepPreview } from './explorationCampaign';
import { getMuseumStepPreview } from './museumJourney';
import { museumVisits } from './museumData';

export type ExplorationSystem = 'adventure';
const activeTrip = (pet: PetState, system: ExplorationSystem) => pet[system].active;
const supportReason = (pet: PetState, system: ExplorationSystem) => {
  const trip = activeTrip(pet, system);
  return pet.timePause ? '时间冻结中' : !trip ? '仅限手动探索途中' : pet.health < getPetStatCap(pet, 'health') * .2 ? '健康过低，正在安全返程' : '';
};
export const getExplorationRescueQuote = (pet: PetState, system: ExplorationSystem) => {
  const cap = getPetStatCap(pet, 'hunger'), moodCap = getPetStatCap(pet, 'mood'), energyCap = getPetEnergyCap(pet);
  const trip = activeTrip(pet, system);
  const campaign = trip?.campaign && campaignEventVisible(pet) ? trip.campaign : undefined;
  const step = trip && getAdventureSteps(trip.rulesVersion, trip.region, trip.purpose, pet.community.expedition.regions.valley.base, trip.bag)[trip.choices.length];
  const ordinary = getAdventureStageChoices(pet, step?.choices ?? []).filter(choice => !choice.harvest && !choice.tool && !choice.check?.tool && !choice.item);
  const campaignPreview = trip?.museum ? getMuseumStepPreview(pet, trip.museum.visitId) : campaign ? getCampaignStepPreview(pet, campaign.visitId) : undefined;
  const blocked = campaignPreview ? pet.hunger < campaignPreview.hunger[1] || pet.energy < campaignPreview.energy[1] : ordinary.length > 0 && ordinary.every(choice => {
    const preview = getAdventureChoicePreview(pet, choice);
    return pet.hunger < (preview?.hunger[1] ?? choice.hunger) || pet.energy < (preview?.energy[1] ?? choice.energy);
  });
  const hasStep = trip?.museum ? trip.museum.step < museumVisits[trip.museum.visitId].steps.length : campaign ? !campaignVisitComplete(getCampaignState(pet, campaign.visitId), campaign.visitId) : Boolean(step);
  const visible = Boolean(hasStep && !supportReason(pet, system) && (pet.hunger <= cap * .3 || pet.energy <= energyCap * .3 || blocked));
  const hunger = Math.max(0, Math.min(cap - pet.hunger, Math.floor(cap * .8))), energy = Math.max(0, Math.min(energyCap - pet.energy, Math.floor(energyCap * .5))), mood = Math.max(0, Math.min(moodCap - pet.mood, Math.floor(moodCap * .2)));
  const reason = supportReason(pet, system) || (!visible ? '当前无需应急救援' : !hunger && !energy ? '饱食和体力都无需恢复' : pet.hearts < 100 ? `需要 100 心心，还差 ${formatInteger(100 - pet.hearts)} 心心` : '');
  return { cost: 100, hunger, energy, mood, reason, visible };
};
const recordRecovery = (pet: PetState, system: ExplorationSystem, energy: number, health: number, rest: boolean): PetState => {
  const t = activeTrip(pet, system)!;
  return { ...pet, adventure: { ...pet.adventure, active: { ...t, revision: t.revision + 1, energySpent: Math.max(0, (t.energySpent ?? 0) - energy), healthLost: Math.max(0, (t.healthLost ?? 0) - health), rested: t.rested || rest } } };
};
export const rescueExploration = (pet: PetState, system: ExplorationSystem, id: string, revision: number, now = Date.now()): PetState => {
  if (pet.timePause) return pet;
  pet = advancePet(pet, now);
  const t = activeTrip(pet, system), q = getExplorationRescueQuote(pet, system);
  if (!t || t.id !== id || t.revision !== revision || q.reason) return pet;
  return updatePetSatiety({ ...recordRecovery(pet, system, q.energy, 0, false), hearts: pet.hearts - q.cost, hunger: pet.hunger + q.hunger, energy: pet.energy + q.energy, mood: pet.mood + q.mood, lastInteractionAt: now,
    recentEvent: `邻居送来了应急物资包：饱食 +${formatInteger(q.hunger)}、体力 +${formatInteger(q.energy)}、心情 +${formatInteger(q.mood)}。花费 100 心心，可以继续当前行程。` });
};
export const getExplorationCampQuote = (pet: PetState, system: ExplorationSystem) => {
  const t = activeTrip(pet, system), cap = getPetStatCap(pet, 'health'), moodCap = getPetStatCap(pet, 'mood'), energyCap = getPetEnergyCap(pet);
  const energy = Math.max(0, Math.min(energyCap - pet.energy, Math.floor(energyCap * .25), t?.energySpent ?? 0));
  const health = Math.max(0, Math.min(cap - pet.health, 3, t?.healthLost ?? 0));
  const mood = Math.max(0, Math.min(moodCap - pet.mood, Math.floor(moodCap * .2)));
  const rested = pet.adventure.active?.rested;
  const progress = t ? adventureTripProgress(pet, t) : undefined;
  const checkpoint = t?.museum || t?.campaign?.mode === 'visit' ? Math.max(1, Math.floor(progress!.total / 2)) : t ? Math.floor(getAdventureStepCount(t.region, t.purpose) / 2) : 0;
  const atCheckpoint = Boolean(t && progress?.steps === checkpoint && progress.steps < progress.total);
  const reason = supportReason(pet, system) || (rested ? '本趟已休整过' : !atCheckpoint ? `仅在完成第 ${checkpoint} 阶段后、继续前进前可以休整` : getToolUsesLeft(pet, 'camp_kit') <= 0 ? '仓库中需要有剩余耐久的便携营具' : !energy && !health && !mood ? '当前没有需要恢复的状态' : '');
  return { energy, health, mood, reason, checkpoint, atCheckpoint };
};
export const restExplorationWithKit = (pet: PetState, system: ExplorationSystem, id: string, revision: number, now = Date.now()): PetState => {
  if (pet.timePause) return pet;
  pet = advancePet(pet, now);
  const t = activeTrip(pet, system), q = getExplorationCampQuote(pet, system);
  if (!t || t.id !== id || t.revision !== revision || q.reason) return pet;
  const use = spendToolUse(pet, 'camp_kit');
  if (!use) return pet;
  return { ...recordRecovery(use.pet, system, q.energy, q.health, true), energy: pet.energy + q.energy, health: pet.health + q.health, mood: pet.mood + q.mood, lastInteractionAt: now,
    recentEvent: `支起便携营具：体力 +${formatInteger(q.energy)}、心情 +${formatInteger(q.mood)}、健康 +${formatInteger(q.health)}。营具耐久 −1${use.broken ? '，已用尽' : ''}；本趟休整次数已使用。` };
};
