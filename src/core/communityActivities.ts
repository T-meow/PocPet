import { canSpendCompanionTime } from './kitchen';
import { getEffectiveDailyDateKey } from './gameClock';
import { getWeekStartDateKey } from './dailyReset';
import { projectIds } from './expeditionData';
import type { ProjectTheme } from './communityProjectData';
import { getProjectTheme, getProjectThemes, isProjectTheme } from './communityThemes';
import { getGatheringSeason, seasonalGatherings } from './gatheringSeasons';
import { getDish, getRecipeUnlockReason } from './kitchenRecipes';
import { completedChapter, completedLandmark, landmarkNames } from './landmarkProgress';
import type { CommunityActivityBoard } from './communityTypes';
import type { ProjectId } from './expeditionTypes';
import type { Inventory, PetState } from './petTypes';

export const getProjectThemeReason = (pet: PetState, id: ProjectId, theme: ProjectTheme, now = Date.now()): string => {
  if (!isProjectTheme(id, theme)) return '这个活动没有该主题';
  const definition = getProjectTheme(id, theme);
  if (definition.season && definition.season !== getGatheringSeason(getEffectiveDailyDateKey(pet, now))) return `${seasonalGatherings[definition.season].name}在 ${seasonalGatherings[definition.season].months}开放`;
  if (!((pet.adventure.completed.tutorial ?? 0) > 0)) return '先完成并结算新手踩点';
  if (id === 'riverside') {
    if (!pet.community.firstOrderDelivered) return '先给修渠邻居送出第一碗社区暖粥';
    if (definition.region && !completedLandmark(pet.adventure, definition.region, 'story')) return `先完成${landmarkNames[definition.region].story}地标`;
  }
  if (id === 'exhibition') {
    if (theme === 'garden' && !pet.community.facilities.fishing_hut.built) return '先建好钓鱼小屋';
    if (theme === 'garden' && Object.keys(pet.community.fishing.journal).length < 2) return '鱼类手账记下任意两种鱼，不要求珍稀鱼';
    if (theme === 'journey' && (!completedChapter(pet.adventure, 'forest') || !completedChapter(pet.adventure, 'coast'))) return '先完成林地与海岸各八个地标';
  }
  if (id === 'observatory' && (!completedChapter(pet.adventure, 'observatory') || pet.community.expedition.regions.station.base < 1)) return '先完成观测站八个地标，并建好一级休息基地';
  const menu = definition.meals;
  for (const item of Object.keys(menu)) {
    const dish = getDish(item);
    const reason = dish ? getRecipeUnlockReason(pet, dish.recipe.id, dish.recipe.variantKey) : '';
    if (reason) return reason;
  }
  return '';
};

// Reading an invitation and advancing the saved board use exactly the same selector.
export const getCommunityActivityBoard = (pet: PetState, now = Date.now()): CommunityActivityBoard => {
  const current = pet.community.activityBoard;
  if (pet.timePause) return current;
  const week = getWeekStartDateKey(getEffectiveDailyDateKey(pet, now));
  if (current.week >= week && current.project) return current;
  const eligible = projectIds.filter(id => getProjectThemes(id).some(theme => !getProjectThemeReason(pet, id, theme.id, now)));
  const previous = current.project ?? current.previousProject;
  const start = previous ? projectIds.indexOf(previous) + 1 : 0;
  const project = Array.from({ length: projectIds.length }, (_, i) => projectIds[(start + i) % projectIds.length]).find(id => eligible.includes(id));
  if (!project && current.week === week) return current;
  if (current.sequence >= Number.MAX_SAFE_INTEGER) return current;
  const sequence = current.sequence + Number(Boolean(project));
  return { week, sequence, accepted: false, ...(previous ? { previousProject: previous } : {}),
    ...(project ? { project, invitationId: `activity:${sequence}:${project}` } : {}) };
};
export const advanceCommunityActivities = (pet: PetState, now = Date.now()): PetState => {
  const board = getCommunityActivityBoard(pet, now);
  return board === pet.community.activityBoard ? pet : { ...pet, community: { ...pet.community, activityBoard: board } };
};
export const getProjectDelivery = (pet: PetState, id: ProjectId): Inventory => {
  const p = pet.community.expedition.projects[id], data = getProjectTheme(id, p.theme);
  return p.stage === 0 ? data.supplies : p.stage === 1 ? data.meals : {};
};
export const getProjectContributionReason = (pet: PetState, id: ProjectId) => {
  const p = pet.community.expedition.projects[id];
  if (pet.timePause) return '时间已冻结，恢复后继续筹备';
  if (!p.theme || p.reward) return '先接下活动邀请';
  if (!canSpendCompanionTime(pet) || pet.pomodoro.isRunning) return '等伙伴休息或忙完后，再一起准备';
  if (Object.entries(getProjectDelivery(pet, id)).some(([item, n]) => (pet.inventory[item] ?? 0) < n)) return '本阶段物资还未备齐，已交付阶段会一直保留';
  if (p.stage === 2 && (pet.hunger < 4 || pet.energy < 4)) return '举办需要饱食 4、体力 4，请先补充';
  if (p.completed >= Number.MAX_SAFE_INTEGER) return '活动记录已达上限';
  return '';
};
export const getCommunityActivityReminder = (pet: PetState, now = Date.now()) => {
  const projects = pet.community.expedition.projects;
  if (projectIds.some(id => projects[id].reward)) return { text: '邻居回礼待领取', ready: true };
  if (projectIds.some(id => projects[id].theme && projects[id].stage === 2 && !getProjectContributionReason(pet, id))) return { text: '活动已备齐，随时举办', ready: true };
  if (projectIds.some(id => projects[id].theme)) return { text: '社区活动筹备中', ready: false };
  const board = getCommunityActivityBoard(pet, now);
  return board.project && !board.accepted ? { text: '本周活动邀请', ready: true } : undefined;
};
