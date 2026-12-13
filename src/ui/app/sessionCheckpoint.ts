import type { PetState } from '../../core/petTypes';

export const checkpointInterval = 10_000;

// An explicit player action never goes through this filter. Time alone is
// replayable from lastUpdatedAt, but observable settlements must commit now.
export const canDeferTick = (before: PetState, next: PetState, elapsed: number) =>
  elapsed >= 0 && elapsed < checkpointInterval &&
  before.timeGuard.maxDailyDateKey === next.timeGuard.maxDailyDateKey &&
  before.recentEvent === next.recentEvent && before.level === next.level &&
  before.coins === next.coins && before.hearts === next.hearts &&
  before.goldenAppleGacha.tickets === next.goldenAppleGacha.tickets &&
  before.inventory === next.inventory && before.achievements.unlockedAtById === next.achievements.unlockedAtById &&
  before.adventure.pending === next.adventure.pending &&
  before.partnerSchedule.pendingResult === next.partnerSchedule.pendingResult &&
  before.community.fishing.pending === next.community.fishing.pending &&
  before.community.market.visitors === next.community.market.visitors &&
  before.returnWelcome === next.returnWelcome && before.isSleeping === next.isSleeping;
