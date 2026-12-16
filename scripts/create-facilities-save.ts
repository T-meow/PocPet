import { mapRegions, landmarkNodes, landmarkId } from '../src/core/landmarkProgress';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createDefaultPet, normalizePet } from '../src/core/petState';
import { getNextUpgradeHeartCost, getPetEnergyCap, getPetStatCap, maxPetLevel } from '../src/core/petStats';
import { builtinFuroManifest, builtinDoroManifest, builtinPetModManifests } from '../src/core/builtinPetModManifests';
import { getNeighborIdentities } from '../src/core/neighbors';
import { partnerScheduleMaxSkillLevel } from '../src/core/partnerSchedule';
import { dreamProjectCategories, dreamStageDefinitions, dreamTotalCoinCost, isClassicEndgameComplete } from '../src/core/classicEndgame';
import { getMuseumStageCost, museumQuests, museumRegions, type MuseumQuestId } from '../src/core/museumData';
import { getMuseumOpenHalls } from '../src/core/museumState';
import { acceptMuseumQuest } from '../src/core/museum';
import { acceptCommunityTask, advanceCommunityBoard, canClaimCommunityTask, getCommunityTasks } from '../src/core/communityCommissions';
import { acceptSpecialtyOrder, canClaimSpecialtyOrder, getSpecialtyCandidates, specialtyGoods } from '../src/core/communitySpecialtyOrders';
import { getCommunityActivityBoard, getProjectDelivery } from '../src/core/communityActivities';
import { startCommunityProject, contributeCommunityProject, finishCommunityProject } from '../src/core/communityProjectActions';
import { advanceAdventureCommissions, startAdventureCommission } from '../src/core/adventureCommissions';
import { getCampaignClaimReason, startExplorationCampaign } from '../src/core/explorationCampaign';
import { plantCommunityCrop } from '../src/core/community';
import { facilityIds } from '../src/core/communityData';
import { regionIds, getRegionUnlocked } from '../src/core/expeditionData';
import { communityCrops, cropIds, getCropUnlockReason } from '../src/core/foodCatalog';
import { durableToolIds } from '../src/core/fieldEquipmentData';
import { cookingMethods, kitchenMaterials } from '../src/core/kitchenRecipes';
import { gardenTreeSaplingItemIds, plantTree } from '../src/core/garden';
import { valleyQuestIds } from '../src/core/valleyQuests';
import { createSaveFileText, parseSaveFileText } from '../src/core/saveCodec';
import { explorationBackpackCapacities } from '../src/core/explorationTravelData';

const now = Date.now();
const hour = 3_600_000;
const actor = builtinFuroManifest;
const neighbors = getNeighborIdentities(builtinPetModManifests.map(manifest => ({ manifest })), actor.id);
let pet = createDefaultPet(now);
pet.name = '全设施测试';
pet.level = maxPetLevel - 1;
pet.coins = 100_000;
pet.hearts = 100_000;
pet.goldenAppleGacha.tickets = 100;
pet.goldenAppleGacha.specialTickets = 50;
for (const { id } of builtinPetModManifests) pet.community.relationships[id] = { points: 150 };
for (const category of dreamProjectCategories) {
  pet.partnerSchedule.skills[category] = { level: partnerScheduleMaxSkillLevel, xp: 0, masterCompletions: 60 };
  pet.achievements.counters.partnerScheduleClaimCountsByCategory[category] = 100;
  pet.achievements.counters.partnerScheduleLongClaimCountsByCategory[category] = 30;
  pet.classicEndgame.projects[category] = { completedStages: dreamStageDefinitions.length, currentStageCoins: 0, completedAt: now };
}
pet.achievements.counters.partnerScheduleClaimCount = 100 * dreamProjectCategories.length;
pet.classicEndgame.completedAt = now;
pet.classicEndgame.lifetimeCoinsInvested = dreamTotalCoinCost;
pet.hasSeenCommonDreamsUnlock = true;
pet.adventure = { ...pet.adventure, completed: { tutorial: 1, valley: 1 },
  landmarks: mapRegions.flatMap(region => landmarkNodes.map(node => landmarkId(region, node))), valleyCompleted: [...valleyQuestIds], starterClaimed: true, starterMealsClaimed: true, backpackLevel: explorationBackpackCapacities.length - 1 };
pet.community = { ...pet.community, gardenBuilt: true, irrigationFound: true,
  herbDiscovered: true, repairStep: 2, firstOrderDelivered: true,
  upgrades: { garden: 6, coop: 3, barn: 3, fishing_hut: 5 },
  plots: Array.from({ length: 6 }, (_, index) => ({ id: index + 1 })), discoveredCrops: [...cropIds],
  waterAccess: { forest_pool: { found: true, built: true }, coast_pier: { found: true, built: true } },
};
for (const id of facilityIds) pet.community.facilities[id] = { found: true, work: 2, built: true };
pet.community.market = { ...pet.community.market, level: 2, lastVisitAt: now };
for (const id of regionIds) pet.community.expedition.regions[id] = {
  ...pet.community.expedition.regions[id], surveyed: true, base: 2, storyAt: now,
};
pet.garden = { ...pet.garden, slots: pet.garden.slots.map(slot => ({ ...slot, unlocked: true })),
  tools: { wateringCanLevel: 3, shovelLevel: 3, fertilizerBoxLevel: 3 } };
pet.kitchen = { ...pet.kitchen, starterClaimed: true, equipment: cookingMethods.map(method => method.id) };
pet.inventory = { ...pet.inventory, community_wood: 200, community_stone: 200,
  golden_apple: 300, normal_fertilizer: 50, heart_fertilizer: 30, harvest_nutrient: 20,
  creek_aquamarine: 30, hill_sunstone: 30, forest_emerald: 30, tidal_pearl: 30, star_sapphire: 30,
  animal_feed: 50, nutrient_compost: 30, fishing_bait: 50, river_bait: 50,
  field_dressing: 20, comfort_charm: 20, trail_mix: 20,
  dish_carrot_rice: 20, dish_mushroom_rice: 20, dish_herb_porridge: 20,
  dish_honey_drink: 20, apple: 20, farm_milk: 30, creek_herb: 30,
  valley_mushroom: 30, hill_honey: 30, forest_berry: 30, pine_resin: 30,
  coast_kelp: 30, sea_glass: 30, observatory_part: 30,
};
for (const id of durableToolIds) pet.inventory[id] = 2;
for (const crop of Object.values(communityCrops)) {
  pet.inventory[crop.seed] = 20;
  pet.inventory[crop.product] = 30;
}
for (const material of kitchenMaterials) pet.inventory[material.id] = 30;
for (const id of Object.keys(specialtyGoods)) pet.inventory[id] = 30;
for (const id of Object.values(gardenTreeSaplingItemIds)) pet.inventory[id] = 3;

// One completed local quest per hall leaves the other set available for play.
const completedQuests: MuseumQuestId[] = ['valley_record', 'hills_record', 'forest_collect', 'coast_record', 'station_research'];
for (const id of completedQuests) {
  const { region, objectives } = museumQuests[id];
  pet.museum.quests[id] = { acceptedAt: now, completedAt: now, progress: Object.fromEntries(objectives.map(o => [o.key, o.amount])) };
  pet.museum.halls[region] = { stage: 3, invested: 0, openedAt: now };
  for (let stage = 0; stage < 3; stage++) {
    const cost = getMuseumStageCost(region, stage);
    pet.museum.coinsSpent += cost.coins;
    pet.museum.applesSpent += cost.apples;
  }
}
pet = acceptMuseumQuest(pet, 'valley_kitchen', now);
pet.museum.quests.valley_kitchen!.progress = { 'crop:carrot': 2, 'animal:egg': 1 };
pet = acceptMuseumQuest(pet, 'station_dinner', now);

// Use real order identities and rewards so imports also work on another game day.
pet = advanceCommunityBoard(pet, now);
pet.community.candidates[2] = 'vegetables';
pet = acceptCommunityTask(pet, `vegetables:${pet.community.boardDay}`, now);
pet = acceptSpecialtyOrder(pet, getSpecialtyCandidates(pet, now)[0].id, now);
const { project, invitationId } = getCommunityActivityBoard(pet, now);
assert.ok(project && invitationId);
pet = startCommunityProject(pet, project, 'journey', invitationId, now);
for (const stage of [0, 1]) {
  for (const [id, amount] of Object.entries(getProjectDelivery(pet, project))) {
    pet.inventory[id] = (pet.inventory[id] ?? 0) + amount;
  }
  pet = contributeCommunityProject(pet, project, invitationId, stage, now);
}
pet = finishCommunityProject(pet, project, invitationId, actor.id, actor.defaultPetName, now);
pet = startExplorationCampaign(pet, neighbors, actor.id, now);
pet.adventure.campaign.visits.valley_bridge = ['continue'];
pet.adventure.campaign.tasks[1] = { completedAt: now };
pet = startAdventureCommission(pet, builtinDoroManifest.id, builtinDoroManifest.defaultPetName, 'forest', now);
const commission = pet.adventure.commissions[0];
commission.startedAt = now - commission.durationMs;
commission.endsAt = now;
pet = advanceAdventureCommissions(pet, now);
pet.inventory.golden_apple = 300;

// Leave free slots alongside mature and growing examples.
pet = plantCommunityCrop(pet, 1, 'carrot', now);
pet = plantCommunityCrop(pet, 2, 'tomato', now);
const carrot = pet.community.plots[0].crop!;
carrot.plantedAt = now - (carrot.readyAt - carrot.plantedAt);
carrot.readyAt = now;
for (const animal of Object.values(pet.community.animals)) animal.stock = 4;
pet = plantTree(pet, 0, 'fruit_tree', now);
pet = plantTree(pet, 1, 'care_tree', now);
pet = plantTree(pet, 2, 'golden_apple_tree', now);
pet.garden.slots[0] = { ...pet.garden.slots[0], state: 'ready', plantedAt: now - 12 * hour, nextReadyAt: now, naturalReadyAt: now,
  pendingDrops: [{ itemId: 'tomato', amount: 1 }, { itemId: 'greens', amount: 1 }, { itemId: 'apple', amount: 2 }] };
pet.energy = getPetEnergyCap(pet);
pet.health = getPetStatCap(pet);
pet.cleanliness = getPetStatCap(pet);
pet.hunger = getPetStatCap(pet) * 0.8;
pet.mood = getPetStatCap(pet) * 0.8;
pet.isOverfed = false;
pet.recentEvent = '全设施测试 · 可邀请邻居、收获作物、交付订单，或到前哨领取伙伴带回的物资。';
pet = normalizePet(pet, now);

const text = createSaveFileText(pet, undefined, now);
// Exercise the real importer, including a much later import of the reusable file.
for (const importedAt of [now, now + 180 * 86_400_000]) {
  const loaded = parseSaveFileText(text, importedAt);
  assert.equal(loaded.formatVersion, 2);
  assert.equal(loaded.pet.lastUpdatedAt, importedAt);
  assert.equal(loaded.pet.health, pet.health);
  assert.equal(loaded.pet.energy, pet.energy);
  assert.equal(loaded.pet.community.gardenBuilt, true);
  assert.equal(loaded.pet.community.plots.length, 6);
  for (const id of facilityIds) assert.equal(loaded.pet.community.facilities[id].built, true, id);
  for (const id of regionIds) {
    assert.equal(getRegionUnlocked(loaded.pet, id), true, id);
    assert.equal(loaded.pet.community.expedition.regions[id].base, 2, id);
  }
  for (const id of cropIds) assert.equal(getCropUnlockReason(loaded.pet, id), '', id);
  assert.ok(loaded.pet.garden.slots.every(slot => slot.unlocked));
  assert.deepEqual(loaded.pet.kitchen.equipment, cookingMethods.map(method => method.id));
  assert.equal(loaded.pet.level, maxPetLevel - 1);
  assert.ok(loaded.pet.hearts >= getNextUpgradeHeartCost(loaded.pet));
  assert.ok(Object.values(loaded.pet.partnerSchedule.skills).every(skill => skill.level === partnerScheduleMaxSkillLevel));
  for (const { id } of builtinPetModManifests) assert.equal(loaded.pet.community.relationships[id]?.points, 150);
  assert.ok(isClassicEndgameComplete(loaded.pet));
  assert.deepEqual(getMuseumOpenHalls(loaded.pet.museum), museumRegions);
  assert.equal(loaded.pet.museum.quests.valley_kitchen?.progress['crop:carrot'], 2);
  assert.ok(loaded.pet.museum.quests.station_dinner?.acceptedAt);
  assert.ok(getCommunityTasks(loaded.pet).some(task => canClaimCommunityTask(loaded.pet, task)));
  assert.ok(canClaimSpecialtyOrder(loaded.pet));
  assert.ok(loaded.pet.community.expedition.projects[project].reward);
  assert.equal(getCampaignClaimReason(loaded.pet, 1), '');
  assert.equal(loaded.pet.garden.slots[0].state, 'ready');
  assert.ok(loaded.pet.community.plots[0].crop!.readyAt <= importedAt);
  for (const id of durableToolIds) assert.equal(loaded.pet.inventory[id], 2, id);
  assert.equal(loaded.pet.adventure.active, undefined);
  assert.equal(loaded.pet.adventure.commissions[0]?.status, 'ready');
}
const destination = new URL('../docs/test-saves/full-facilities.pocpet.json', import.meta.url);
await mkdir(new URL('.', destination), { recursive: true });
await writeFile(destination, text + '\n', 'utf8');
console.log(`已生成并验证：${fileURLToPath(destination)}`);
