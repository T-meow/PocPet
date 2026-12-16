import { recordEarnedCoins, recordEarnedHearts } from './achievements';
import { getProductionHeartReward, grantActivityHearts } from './activityHearts';
import { getEffectiveDailyDateKey } from './gameClock';
import { addInventoryItem, removeInventoryItem } from './items';
import { canSpendCompanionTime } from './kitchen';
import type { Inventory, PetState } from './petTypes';
import { inventoryItemLimit } from './saveMetadata';
import { getCommunityDay, acceptCommunityTask, cancelCommunityTask, claimCommunityTask, recordCommunityTaskEvent } from './communityCommissions';
import { recordMuseumEvent } from './museumEvents';
import type { CommunityCrop, CommunityRoute } from './communityTypes';
import { communityCrops, getCropUnlockReason, type CropId } from './foodCatalog';
import { getToolUsesLeft, spendToolUse } from './toolDurability';
import { waterCrop } from './cropWater';
import { getWeatherForDate } from './weather';
import { getDecorationEffects } from './decorationEffects';
import { clampCoins } from './petStats';
import { canDoFarmWork, finishFarmNeighborAction, type FarmNeighborCandidates } from './farmNeighbor';
export { communityCrops } from './foodCatalog';

export const communityConfig = { herbHours: 6, carrotHours: 4, herbYield: 4, carrotYield: 3, commissionCoins: 160, orderCoins: 320, orderHearts: 25 } as const;
const fail = (pet: PetState, recentEvent: string): PetState => ({ ...pet, recentEvent });
const fits = (pet: PetState, items: Inventory) => Object.entries(items).every(([id, n]) => (pet.inventory[id] ?? 0) + n <= inventoryItemLimit);
const add = (pet: PetState, items: Inventory) => Object.entries(items).reduce((stock, [id, n]) => addInventoryItem(stock, id, n), pet.inventory);
export { getCommunityDay };
export const getCommunityCommissionId = (pet: PetState, now = Date.now()) => `search:${getCommunityDay(pet, now)}`;
export const acceptCommunityCommission = acceptCommunityTask;
export const cancelCommunityCommission = cancelCommunityTask;
export const claimCommunityCommission = claimCommunityTask;

// Called only after a valid exploration node has paid its costs. The finding is
// permanent, while the actual seed still obeys the travel bag and return rules.
export const discoverCommunityFinds = (pet: PetState, now: number, _purpose?: CommunityRoute): { pet: PetState; items: Inventory } => {
  const c = pet.community, day = getEffectiveDailyDateKey(pet, now);
  const seed = day > c.seedForageDay;
  const forage = c.tasks.some(task => task.template === 'forage' && !task.found && now >= task.acceptedAt);
  let next = { ...pet, community: { ...c, irrigationFound: true, herbDiscovered: true, seedForageDay: seed ? day : c.seedForageDay } };
  next = recordCommunityTaskEvent(next, 'search', now);
  if (forage) next = recordCommunityTaskEvent(next, 'forage', now);
  return { pet: next, items: { ...(seed ? { creek_herb_seed: 2 } : {}), ...(forage ? { creek_herb: 1 } : {}) } };
};
const setPlotCrop = (pet: PetState, plotId: number, crop?: CommunityCrop): PetState => ({ ...pet, community: { ...pet.community, plots: pet.community.plots.map(plot => plot.id === plotId ? { ...plot, crop, lastCrop: crop?.id ?? plot.lastCrop ?? plot.crop?.id } : plot) } });
export const plantCommunityCrop = (pet: PetState, plotId: number, id: keyof typeof communityCrops, now = Date.now(), neighbors?: FarmNeighborCandidates): PetState => {
  const c = pet.community, definition = communityCrops[id];
  const plot = c.plots.find(plot => plot.id === plotId);
  if (!definition || !plot || !canDoFarmWork(pet, now) || !c.gardenBuilt || plot.crop || getCropUnlockReason(pet, id) || (pet.inventory[definition.seed] ?? 0) < 1) return pet;
  const plantedAt = Math.max(now, pet.lastUpdatedAt);
  const crop = { id, plantedAt, readyAt: plantedAt + Math.round(definition.hours * 3600000 * (1 - getDecorationEffects(pet).creek_fountain / 100)) };
  const raining = getWeatherForDate(plantedAt) === 'rainy';
  return finishFarmNeighborAction({
    ...setPlotCrop(pet, plotId, raining ? waterCrop(crop, plantedAt) : crop),
    inventory: removeInventoryItem(pet.inventory, definition.seed),
    recentEvent: `第 ${plotId} 块菜地种下了一份期待。${raining ? '雨水已经浇透了土壤，水壶耐久不变。' : '成熟后会一直等你，不会因离线枯萎。'}`,
  }, '播种', now, neighbors);
};
export const plantCommunityCrops = (pet: PetState, seeds: { plotId: number; cropId: CropId }[], now = Date.now(), neighbors?: FarmNeighborCandidates): PetState => {
  let planted = 0;
  for (const { plotId, cropId } of seeds) {
    const next = plantCommunityCrop(pet, plotId, cropId, now, null);
    if (next !== pet) planted++;
    pet = next;
  }
  return planted ? finishFarmNeighborAction({ ...pet, recentEvent: `已播种 ${planted} 块菜地，消耗种子 ×${planted}。${planted < seeds.length ? '其余地块暂不可播种或种子不足。' : '成熟后会一直等你。'}` }, '播种', now, neighbors) : pet;
};
export const careCommunityCrop = (pet: PetState, plotId: number, plantedAt: number, action: 'water' | 'fertilize', now = Date.now(), neighbors?: FarmNeighborCandidates): PetState => {
  const crop = pet.community.plots.find(plot => plot.id === plotId)?.crop;
  if (!canDoFarmWork(pet, now) || !crop || crop.plantedAt !== plantedAt || Math.max(now, pet.lastUpdatedAt) >= crop.readyAt) return pet;
  if (action === 'water') {
    if (crop.watered) return pet;
    const use = spendToolUse(pet, 'field_watering_can');
    if (!use) return pet;
    return finishFarmNeighborAction({ ...setPlotCrop(use.pet, plotId, waterCrop(crop, Math.max(now, pet.lastUpdatedAt))), recentEvent: `第 ${plotId} 块菜地浇水完成，本轮已缩短生长时间。浇水壶耐久 −1${use.broken ? '，这只壶已用尽' : ''}。` }, '浇水', now, neighbors);
  }
  if (action !== 'fertilize' || crop.fertilized || !(pet.inventory.nutrient_compost ?? 0)) return pet;
  return finishFarmNeighborAction({ ...setPlotCrop(pet, plotId, { ...crop, fertilized: true }), inventory: removeInventoryItem(pet.inventory, 'nutrient_compost'), recentEvent: `第 ${plotId} 块菜地施入营养堆肥 ×1，本轮收获 +1 份。` }, '施肥', now, neighbors);
};
export const careCommunityCrops = (pet: PetState, plots: { id: number; plantedAt: number }[], now = Date.now(), neighbors?: FarmNeighborCandidates): PetState => {
  if (!Number.isFinite(now) || !canDoFarmWork(pet, now)) return pet;
  let watered = 0, fertilized = 0;
  const cared = new Set<number>();
  for (const { id, plantedAt } of [...plots].sort((a, b) => a.id - b.id)) {
    // Fertilize before watering, since watering can make this crop mature immediately.
    const fed = careCommunityCrop(pet, id, plantedAt, 'fertilize', now, null);
    if (fed !== pet) { fertilized++; cared.add(id); }
    pet = fed;
    const wet = careCommunityCrop(pet, id, plantedAt, 'water', now, null);
    if (wet !== pet) { watered++; cared.add(id); }
    pet = wet;
  }
  return cared.size ? finishFarmNeighborAction({ ...pet, recentEvent: `一键照料 ${cared.size} 块菜地：施肥 ${fertilized} 块、浇水 ${watered} 块，消耗堆肥 ×${fertilized}、水壶耐久 ${watered} 次。工具或堆肥不足的地块可补充后继续照料。` }, '照料', now, neighbors) : pet;
};
export const getCommunityCropYield = (pet: PetState, plotId: number) => {
  const crop = pet.community.plots.find(plot => plot.id === plotId)?.crop;
  return crop ? communityCrops[crop.id].yield + Number(Boolean(crop.fertilized)) + Number(getToolUsesLeft(pet, 'harvest_sickle') > 0) : 0;
};
export const harvestCommunityCrop = (pet: PetState, plotId: number, plantedAt: number, now = Date.now(), neighbors?: FarmNeighborCandidates): PetState => {
  if (!Number.isFinite(now) || pet.timePause) return pet;
  const c = pet.community, crop = c.plots.find(plot => plot.id === plotId)?.crop;
  if (!canDoFarmWork(pet, now) || !crop || crop.plantedAt !== plantedAt || now < crop.readyAt) return pet;
  const sickle = getToolUsesLeft(pet, 'harvest_sickle') > 0;
  const definition = communityCrops[crop.id], quantity = getCommunityCropYield(pet, plotId), items: Inventory = { [definition.product]: quantity };
  if (!fits(pet, items)) return fail(pet, '仓库放不下这次收获，作物会留在菜地等你。');
  const use = sickle ? spendToolUse(pet, 'harvest_sickle') : undefined;
  if (sickle && !use) return pet;
  pet = use?.pet ?? pet;
  pet = setPlotCrop(pet, plotId);
  pet = recordMuseumEvent(pet, `crop:${definition.product}`, quantity, now);
  const hearts = getProductionHeartReward(definition.hours);
  return finishFarmNeighborAction(grantActivityHearts({ ...pet, inventory: add(pet, items), community: { ...pet.community, discoveredCrops: [...new Set([...c.discoveredCrops, crop.id])] }, recentEvent: `第 ${plotId} 块菜地收获${definition.name} ${quantity} 份、${hearts} 颗小心心。${sickle ? `精收镰刀耐久 −1${use?.broken ? '，这把镰刀已用尽' : ''}。` : ''}${crop.id === 'wheat' ? `可免费磨出面粉 ${quantity * 2} 份；本轮种子成本 24 金币。` : '仓库、加工台与厨房共用这些食材。'}` }, hearts), '收获', now, neighbors);
};
export const harvestCommunityCrops = (pet: PetState, plots: { id: number; plantedAt: number }[], now = Date.now(), neighbors?: FarmNeighborCandidates): PetState => {
  let harvested = 0, hearts = 0;
  const produce: Partial<Record<CropId, number>> = {};
  for (const { id, plantedAt } of [...plots].sort((a, b) => a.id - b.id)) {
    const crop = pet.community.plots.find(plot => plot.id === id)?.crop;
    if (!crop || crop.plantedAt !== plantedAt) continue;
    const quantity = getCommunityCropYield(pet, id), next = harvestCommunityCrop(pet, id, plantedAt, now, null);
    if (!next.community.plots.find(plot => plot.id === id)?.crop) {
      harvested++;
      hearts += getProductionHeartReward(communityCrops[crop.id].hours);
      produce[crop.id] = (produce[crop.id] ?? 0) + quantity;
    }
    pet = next;
  }
  const summary = (Object.entries(produce) as [CropId, number][]).map(([id, quantity]) => `${communityCrops[id].name} ×${quantity}`).join('、');
  return harvested ? finishFarmNeighborAction({ ...pet, recentEvent: `一键收获 ${harvested} 块菜地：${summary}，获得 ${hearts} 颗小心心。${harvested < plots.length ? '其余作物保留在菜地，可在成熟或腾出仓库后收获。' : ''}` }, '收获', now, neighbors) : pet;
};
export const deliverCommunityOrder = (pet: PetState): PetState => {
  if (!canSpendCompanionTime(pet) || !pet.community.gardenBuilt || pet.community.firstOrderDelivered || (pet.inventory.dish_herb_porridge ?? 0) < 1) return pet;
  const { orderCoins, orderHearts } = communityConfig;
  if (clampCoins(pet.coins + orderCoins) !== pet.coins + orderCoins) return fail(pet, '金币已满，暖粥与首次送餐酬谢继续保留。');
  return recordEarnedHearts(recordEarnedCoins({ ...pet, inventory: removeInventoryItem(pet.inventory, 'dish_herb_porridge'), coins: pet.coins + orderCoins, hearts: pet.hearts + orderHearts,
    community: { ...pet.community, firstOrderDelivered: true }, recentEvent: `把第一碗香草暖粥送给了修渠的邻居。收到 ${orderCoins} 金币、${orderHearts} 小心心，体力上限永久 +3。` }, orderCoins), orderHearts);
};
