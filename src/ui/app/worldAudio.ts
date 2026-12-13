import type { BgmMode, SfxId } from '../../core/audio';
import type { FishingSession, AnimalId, FacilityId } from '../../core/communityTypes';
import type { CourtyardAction, CourtyardState } from '../../core/courtyardTypes';
import type { RegionId, ProjectId } from '../../core/expeditionTypes';
import type { HomeVisitState } from '../../core/homeVisitState';
import type { PetState } from '../../core/petTypes';
import { isNightTime } from '../../core/utils';
import type { CommunityTab } from '../CommunityPage';
import type { ActivePage } from './useAppNavigation';

export const getPageBgmMode = (page: ActivePage, shopOpen: boolean, sleeping: boolean, communityTab: CommunityTab, now = Date.now()): BgmMode => {
  if (shopOpen) return 'shop';
  if (sleeping) return 'sleep';
  if (page === 'community' && communityTab === 'fishing') return 'fishing';
  if (page === 'adventure') return 'adventure';
  if (isNightTime(now)) return 'night';
  if (page === 'garden' || page === 'community' || page === 'courtyard') return 'garden';
  if (page === 'partnerSchedule') return 'community';
  return 'room';
};

const getHomeVisitSfx = (before: HomeVisitState, after: HomeVisitState): SfxId | undefined => {
  if (before === after) return;
  const guest = after.active;
  if (guest && guest.id > before.sequence) return 'notification';
  if (before.active && !guest) return 'world_step';
  if (guest && guest.id === before.active?.id && before.day === after.day) {
    const previous = before.daily[guest.neighborId], current = after.daily[guest.neighborId];
    if (current?.foodId && !previous?.foodId) return 'action_eat';
    if (current?.played && !previous?.played) return 'action_work_play_medicine';
  }
  // Gifts can be collected long after the guest left, including on another day.
  if (before.pending !== after.pending) {
    for (const [id, gift] of Object.entries(before.pending)) {
      if (!after.pending[id]) return gift.premium ? 'gacha_reveal' : 'purchase';
    }
  }
};

const courtyardSounds: Record<CourtyardAction, SfxId> = {
  chat: 'pet_touch', play: 'action_work_play_medicine', share: 'action_eat', help: 'pet_heart',
};

const getCourtyardSfx = (before: CourtyardState, after: CourtyardState): SfxId | undefined => {
  if (before === after) return;
  const result = after.lastInteraction;
  if (result && result.sequence > before.interactionsCount) {
    return result.premium && !result.pending ? 'gacha_reveal' : courtyardSounds[result.action];
  }
  if (before.pendingGifts !== after.pendingGifts && Object.entries(before.pendingGifts).some(
    ([id, count]) => (after.pendingGifts[id] ?? 0) < count,
  )) return 'purchase';
};

// Compare committed outcomes, not button clicks or changing countdown text.
export const getWorldActionSfx = (before: PetState, after: PetState, page: ActivePage): SfxId | undefined => {
  if (before.createdAt !== after.createdAt || before.saveMetadata.id !== after.saveMetadata.id) return;
  const a = before.community, b = after.community;
  if (page === 'home') return getHomeVisitSfx(a.homeVisit, b.homeVisit);
  if (page === 'courtyard') return getCourtyardSfx(a.courtyard, b.courtyard);
  if (page === 'museum') {
    const old = before.museum, current = after.museum;
    if (current.hosted > old.hosted) return 'gacha_reveal';
    if (current.coinsSpent > old.coinsSpent) return 'notification';
    if (Object.keys(current.quests).length > Object.keys(old.quests).length) return 'open';
    if (before.coins !== after.coins && !current.draft) return 'coin';
  }
  if (page === 'community') {
    if (b.farmNeighbor && b.farmNeighbor.hiredDay !== a.farmNeighbor?.hiredDay) return 'purchase';
    const oldFish = a.fishing, fish = b.fishing;
    if (fish.active && fish.active.id !== oldFish.active?.id) return 'fishing_cast';
    if (oldFish.active && !fish.active) return fish.pending?.id === oldFish.active.id ? 'game_catch' : 'game_miss';
    if (oldFish.pending && !fish.pending) return 'purchase';
    if (oldFish.active && fish.active && fish.active.revision > oldFish.active.revision) {
      return fish.active.mode === 'manual' && oldFish.active.mode === 'manual' && (fish.active.phase !== oldFish.active.phase || fish.active.clicks > oldFish.active.clicks) ? 'fishing_reel' : 'tap';
    }
    if (!a.gardenBuilt && b.gardenBuilt) return 'notification';
    for (const id of Object.keys(b.facilities) as FacilityId[]) {
      if (!a.facilities[id].built && b.facilities[id].built) return 'notification';
    }
    if (Object.entries(b.upgrades).some(([id, level]) => level > a.upgrades[id as keyof typeof a.upgrades])) return 'notification';
    if (b.plots.some(plot => Boolean(plot.crop) !== Boolean(a.plots.find(previous => previous.id === plot.id)?.crop))) return 'world_harvest';
    for (const id of ['coop', 'barn'] as AnimalId[]) {
      if (b.animals[id].stock < a.animals[id].stock) return 'world_harvest';
      if (b.animals[id].feed > a.animals[id].feed) return 'tap';
      if (!a.animals[id].cared && b.animals[id].cared) return 'action_bath';
    }
    if (after.coins > before.coins) return 'coin';
    if (b.acceptedToday.length > a.acceptedToday.length || b.market.nextListingId > a.market.nextListingId) return 'open';
    if (a.market.open !== b.market.open) return b.market.open ? 'open' : 'close';
  }
  if (page === 'adventure') {
    const oldTrip = before.adventure.active, trip = after.adventure.active;
    if (after.adventure.pending && after.adventure.pending.id !== before.adventure.pending?.id) {
      return after.adventure.pending.returnReason === 'health' ? 'error' : 'notification';
    }
    if (before.adventure.pending && !after.adventure.pending) return 'purchase';
    if (trip && trip.id !== oldTrip?.id) return 'world_step';
    if (after.adventure.discoveries.length > before.adventure.discoveries.length) return 'pet_heart';
    if (oldTrip && trip && trip.revision > oldTrip.revision) {
      if (trip.choices.length > oldTrip.choices.length) return 'world_step';
      if (Object.values(trip.loot).reduce((n, count) => n + count, 0) < Object.values(oldTrip.loot).reduce((n, count) => n + count, 0)) return 'world_harvest';
      return 'tap';
    }
  }
  if (page === 'adventure') {
    const oldState = a.expedition, state = b.expedition;
    const oldTasks = before.adventure.commissions, tasks = after.adventure.commissions;
    if (tasks.some(task => !oldTasks.some(previous => previous.id === task.id))) return 'world_step';
    if (tasks.some(task => task.status === 'ready' && oldTasks.find(previous => previous.id === task.id)?.status === 'active')) return 'notification';
    if (after.adventure.commissionsCompleted > before.adventure.commissionsCompleted) return 'purchase';
    if (tasks.some(task => { const previous = oldTasks.find(value => value.id === task.id); return previous && (Object.values(task.items).reduce((sum, count) => sum + count, 0) < Object.values(previous.items).reduce((sum, count) => sum + count, 0) || previous.bonusRemaining && !task.bonusRemaining); })) return 'world_harvest';
    for (const id of Object.keys(state.regions) as RegionId[]) {
      if (!oldState.regions[id].surveyed && state.regions[id].surveyed) return 'pet_heart';
      if (state.regions[id].base > oldState.regions[id].base) return 'notification';
    }
    for (const id of Object.keys(state.projects) as ProjectId[]) {
      if (state.projects[id].completed > oldState.projects[id].completed) return 'notification';
      if (state.projects[id].stage > oldState.projects[id].stage) return 'action_work_play_medicine';
    }
  }
};

export const createFishingBiteCue = () => {
  let announcedId: string | undefined;
  return (session: FishingSession | undefined, now: number) => {
    if (!session || session.mode !== 'manual' || session.phase !== 'waiting' || now < session.biteAt || announcedId === session.id) return false;
    announcedId = session.id;
    return true;
  };
};
