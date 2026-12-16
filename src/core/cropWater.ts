import type { CommunityCrop } from './communityTypes';
import { communityCrops } from './foodCatalog';
import type { PetState } from './petTypes';
import { getWeatherForDate, nextWeatherChange } from './weather';

export const waterCrop = (crop: CommunityCrop, at: number): CommunityCrop => {
  if (crop.watered || at < crop.plantedAt || at >= crop.readyAt) return crop;
  const reduction = communityCrops[crop.id].hours * 3600000 * .2;
  return { ...crop, watered: true, readyAt: Math.max(at, crop.readyAt - reduction) };
};

// Only inspect the part of the offline interval where a crop could still grow.
// A shower and the watering can share one dose per crop, even across reloads.
export const waterCropsFromRain = (pet: PetState, now: number): PetState => {
  if (pet.timePause || !pet.community.gardenBuilt) return pet;
  let changed = false;
  const plots = pet.community.plots.map(plot => {
    const crop = plot.crop;
    if (!crop || crop.watered) return plot;
    const start = Math.max(crop.plantedAt, pet.lastUpdatedAt);
    const end = Math.min(now, start + communityCrops[crop.id].hours * 3600000);
    for (let at = start; at <= end && at < crop.readyAt; at = nextWeatherChange(at)) {
      if (getWeatherForDate(at) !== 'rainy') continue;
      changed = true;
      return { ...plot, crop: waterCrop(crop, at) };
    }
    return plot;
  });
  return changed ? { ...pet, community: { ...pet.community, plots } } : pet;
};
