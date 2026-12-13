import { getMuseumVisitReason } from '../../core/museumJourney';
import { getCommunityTasks, canClaimCommunityTask, commissionDefinitions } from '../../core/communityCommissions';
import { canClaimSpecialtyOrder, specialtyGoods } from '../../core/communitySpecialtyOrders';
import { getCommunityActivityBoard, getProjectContributionReason, getProjectDelivery } from '../../core/communityActivities';
import { communityProjects, type ProjectTheme } from '../../core/communityProjectData';
import { getProjectTheme } from '../../core/communityThemes';
import { projectIds } from '../../core/expeditionData';
import { getExplorationSource } from '../../core/explorationSources';
import { getDish } from '../../core/kitchenRecipes';
import { fish } from '../../core/communityData';
import { communityCrops } from '../../core/foodCatalog';
import { getInventoryItem } from '../../core/items';
import { museumQuestIds, museumQuests, museumVisits, museumVisitIds } from '../../core/museumData';
import { getMuseumPrerequisite } from '../../core/museumEvents';
import { expeditionRegionForMap, parseLandmarkId } from '../../core/landmarkProgress';
import type { WaterId } from '../../core/communityTypes';
import type { RecipeId } from '../../core/companionActivityTypes';
import type { ItemId, PetState, Inventory } from '../../core/petTypes';
import type { OutpostRequest } from '../outpostNavigation';

export type Destination =
  | { page: 'kitchen'; recipe?: RecipeId; quantity: number }
  | { page: 'community'; place: 'field' | 'coop' | 'barn' | 'pond'; water?: WaterId }
  | { page: 'adventure'; request: OutpostRequest };

export type TaskProgress = { key: string; title: string; detail: string; ready?: boolean; next?: Destination };
export const weeklyKey = (pet: PetState, id: typeof projectIds[number]) => {
  const project = pet.community.expedition.projects[id];
  if (!project.theme && !project.reward) {
    const board = getCommunityActivityBoard(pet);
    if (board.project === id && !board.accepted) return 'preview:' + id + ':' + board.invitationId;
  }
  return 'weekly:' + id + ':' + (project.reward?.id ?? project.invitationId ?? 'legacy:' + project.completed);
};
export const taskItemRoute = (pet: PetState, item: string, quantity: number): Destination | undefined => {
  const dish = getDish(item);
  if (dish) return { page: 'kitchen', recipe: dish.recipe.id, quantity };
  const water = fish[item as keyof typeof fish]?.water;
  if (water) return { page: 'community', place: 'pond', water };
  if (item === 'egg' || item === 'farm_milk' || item in communityCrops)
    return { page: 'community', place: item === 'egg' ? 'coop' : item === 'farm_milk' ? 'barn' : 'field' };
  const source = getExplorationSource(pet, item);
  if (source) return { page: 'adventure', request: { view: 'manual', ...source } };
};
const shortage = (pet: PetState, stock: Inventory) => {
  const items = Object.entries(stock).filter(([id, n]) => (pet.inventory[id] ?? 0) < n);
  if (!items.length) return;
  const [id, count] = items[0], missing = count - (pet.inventory[id] ?? 0);
  return {
    detail: (getInventoryItem(id as ItemId)?.name ?? id) + ' 还差 ' + missing + (items.length > 1 ? ' · 共缺 ' + items.length + ' 种' : ''),
    next: taskItemRoute(pet, id, missing),
  };
};

export const museumVisitRoute = (visit: typeof museumVisitIds[number]): Destination => {
  const location = parseLandmarkId(museumVisits[visit].destination);
  return { page: 'adventure', request: { view: 'manual', region: expeditionRegionForMap[location.region], node: location.node, museumVisit: visit } };
};

// Derive progress exclusively from committed game records, never from the pin.
export const taskProgress = (pet: PetState, key: string, previewTheme?: ProjectTheme): TaskProgress | undefined => {
  if (!key) return;
  const task = getCommunityTasks(pet).find(t => 'daily:' + t.id === key);
  if (task) {
    const def = commissionDefinitions[task.template], title = def.name;
    if (canClaimCommunityTask(pet, task)) return { key, title, detail: '可以交付', ready: true };
    if (def.event && !task.found) {
      const next: Destination | undefined = def.water ? { page: 'community', place: 'pond', water: def.water }
        : def.recipe ? { page: 'kitchen', recipe: def.recipe, quantity: 1 }
        : def.region ? { page: 'adventure', request: { view: 'manual', region: def.region, node: def.node } } : undefined;
      return { key, title, detail: def.deliveryItem ? '携带便当，前往目标地标' : '待记录新的行动', next };
    }
    return { key, title, detail: '等待交付', ...shortage(pet, def.take ?? {}) };
  }
  const order = pet.community.specialtyOrders.active;
  if (order && key === 'order:' + order.id) {
    const ready = canClaimSpecialtyOrder(pet);
    return { key, title: '收购' + specialtyGoods[order.item].name, ready, detail: ready ? '可以交付' : '等待交付',
      ...shortage(pet, { [order.item]: order.quantity }) };
  }
  if (key.startsWith('weekly:') || key.startsWith('preview:')) {
    const project = projectIds.find(id => key === weeklyKey(pet, id));
    if (!project) return;
    const p = pet.community.expedition.projects[project], title = communityProjects[project].name;
    if (key.startsWith('preview:')) {
      return { key, title, detail: previewTheme ? '待接取 · ' + getProjectTheme(project, previewTheme).name : '待接取' };
    }
    if (p.reward) return { key, title, detail: '邻居回礼待领取', ready: true };
    if (!p.theme) return;
    const blocked = getProjectContributionReason(pet, project);
    return { key, title, ready: !blocked, detail: blocked || ['物资可交付', '料理可交付', '可以举办'][p.stage],
      ...shortage(pet, getProjectDelivery(pet, project)) };
  }
  const id = museumQuestIds.find(q => key === 'museum:' + q);
  if (!id) return;
  const state = pet.museum.quests[id], def = museumQuests[id];
  if (!state || state.completedAt) return;
  const goal = def.objectives.find(g => (state.progress[g.key] ?? 0) < g.amount && !getMuseumPrerequisite(pet, id, g.key));
  if (!goal) return { key, title: def.title, detail: '查看委托进度' };
  const [kind, value, target] = goal.key.split(':'), count = state.progress[goal.key] ?? 0;
  let next: Destination | undefined;
  if (kind === 'cook') next = { page: 'kitchen', recipe: value as RecipeId, quantity: goal.amount - count };
  if (kind === 'gather' || kind === 'research') next = { page: 'adventure', request: { view: 'manual', region: def.region, node: 'gather', target: target ?? value } };
  if (kind === 'fish') next = { page: 'community', place: 'pond', water: value as WaterId };
  if (kind === 'crop' || kind === 'animal') next = taskItemRoute(pet, value, goal.amount - count);
  const visit = museumVisitIds.find(v => kind === 'visit' && v === value);
  if (visit && !getMuseumVisitReason(pet, visit)) next = museumVisitRoute(visit);
  if (visit === 'station_dinner' && !next) next = { page: 'kitchen', quantity: 1 };
  return { key, title: def.title, detail: goal.label + ' ' + count + '/' + goal.amount, next };
};
