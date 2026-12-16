import { useState } from 'react';
import { OrchardScene, orchardDropIcon } from './OrchardScene';
import { OrchardQuickActions } from './OrchardQuickActions';
import { CommunityDetailDialog } from './community/CommunityDetailDialog';
import { weatherDisplay } from './WeatherScene';
import { saplingCapacity, type OrchardBatch } from '../core/orchardBatch';
import { getProductionHeartReward } from '../core/activityHearts';
import { HelpButton } from './help/HelpButton';
import { orchardHelp } from './help/productionHelp';
import { ArrowLeft, Droplets, Flower2, Leaf, Pickaxe, Recycle, ShoppingBag, Sparkles, Sprout, Wrench, X } from 'lucide-react';
import { giftBoxIcon } from '../assets';
import {
  gardenFertilizerItemIds,
  gardenNutrientItemId,
  gardenSlotUnlockCosts,
  gardenToolIds,
  gardenTreeDefinitions,
  gardenTreeIds,
  gardenTreeSaplingItemIds,
  formatGardenCareDuration,
  getGardenActionBlockedReason,
  getGardenCarePreview,
  getGardenClearCost,
  getGardenEnvironmentEffects,
  getGardenFertilizerReductionPercent,
  getGardenSaplingRecycleCoins,
  getGardenToolUpgradeCost,
  getGardenWaterReductionPercent,
  isOrdinaryGardenTree,
  getGardenView,
  getSeasonInfo,
  getEffectiveDailyDateKey,
  type GardenCarePreview,
  type GardenFertilizerId,
  type GardenToolId,
  type GardenTreeId,
  type ItemRegistry,
  type PetState,
} from '../core/pet';
import { t } from '../i18n';
import { DialogShell } from './DialogShell';
import { QuantityStepper } from './QuantityStepper';
import { formatCompactNumber } from './numberFormat';
import { activityText as L } from '../core/kitchenRecipes';

interface GardenPageProps {
  pet: PetState;
  registry: ItemRegistry;
  itemIconMap: Partial<Record<string, string>>;
  onBack: () => void;
  backLabel?: string;
  embedded?: boolean;
  onUnlockSlot: (slotIndex: number) => void;
  onPlantTree: (slotIndex: number, treeId: GardenTreeId) => void;
  onRecycleSapling: (treeId: GardenTreeId) => void;
  onWater: (slotIndex: number) => void;
  onFertilize: (slotIndex: number, fertilizerId: GardenFertilizerId, quantity?: number) => void;
  onNutrient: (slotIndex: number) => void;
  onHarvest: (slotIndex: number) => void;
  onBatch: (action: OrchardBatch) => void;
  onClear: (slotIndex: number) => void;
  onUpgradeTool: (toolId: GardenToolId) => void;
  onOpenShop: () => void;
  compensationCoins?: number;
  onClaimCompensation?: () => void;
}

const toolLevel = (pet: PetState, toolId: GardenToolId) => {
  if (toolId === 'watering_can') return pet.garden.tools.wateringCanLevel;
  if (toolId === 'shovel') return pet.garden.tools.shovelLevel;
  return pet.garden.tools.fertilizerBoxLevel;
};

const formatGardenCountdown = (milliseconds: number) => {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return hours > 0 ? `${hours}h ${String(minutes).padStart(2, '0')}m` : `${minutes}m`;
};

const getGardenCarePreviewText = (preview: GardenCarePreview, itemCount?: number) => {
  if (preview.blockedReason === 'minimum_remaining') return t('ui.garden.careMinimumRemaining');
  if (preview.blockedReason === 'round_limit') return t('ui.garden.careReductionLimitReached');
  if (preview.blockedReason === 'wrong_tree') return t('pet.garden.fertilizerOrdinaryOnly');
  if (preview.blockedReason === 'fertilized_round') return t('pet.garden.fertilizedRound');
  if (preview.blockedReason === 'daily_limit') return t('pet.garden.fertilizerDailyLimit');
  const time = formatGardenCareDuration(preview.actualReductionMs);
  return itemCount === undefined
    ? t('ui.garden.waterPreview', { time })
    : t('ui.garden.fertilizerPreview', { count: itemCount, quantity: preview.quantity, time });
};

type GardenActionDialog = { kind: 'plant' | 'manage' | 'unlock'; slotIndex: number } | { kind: 'tools' } | null;

export const GardenPage = ({ pet, registry, itemIconMap, onBack, backLabel = t('ui.garden.back'), embedded = false, onUnlockSlot, onPlantTree, onRecycleSapling, onWater, onFertilize, onNutrient, onHarvest, onBatch, onClear, onUpgradeTool, onOpenShop, compensationCoins = 0, onClaimCompensation }: GardenPageProps) => {
  const [actionDialog, setActionDialog] = useState<GardenActionDialog>(null);
  const [fertilizerQuantities, setFertilizerQuantities] = useState<Record<number, number>>({});
  const blockedReason = getGardenActionBlockedReason(pet, Date.now(), true), canAct = !blockedReason;
  const manageBlockedReason = getGardenActionBlockedReason(pet), canManage = !manageBlockedReason;
  const now = pet.timePause ? pet.lastUpdatedAt : Date.now();
  const effectiveDateKey = getEffectiveDailyDateKey(pet, now);
  const view = getGardenView(pet, now);
  const environment = getGardenEnvironmentEffects(pet, now);
  const currentWeather = weatherDisplay(environment.weather, now);
  const season = getSeasonInfo(now);
  const WeatherIcon = currentWeather.Icon;
  const normalFertilizerCount = pet.inventory[gardenFertilizerItemIds.normal] ?? 0;
  const heartFertilizerCount = pet.inventory[gardenFertilizerItemIds.heart] ?? 0;
  const nutrientCount = pet.inventory[gardenNutrientItemId] ?? 0;
  const plantSlot = actionDialog?.kind === 'plant' ? view.garden.slots[actionDialog.slotIndex] : undefined;
  const unlockCost = actionDialog?.kind === 'unlock' ? gardenSlotUnlockCosts[actionDialog.slotIndex] : 0;
  const plotView = actionDialog?.kind === 'manage' ? view.slotViews[actionDialog.slotIndex] : undefined;
  const plot = plotView?.slot;
  const state = plot?.state;
  const wateredToday = plot?.lastWateredDateKey === effectiveDateKey;
  const fertilizedRound = Boolean(plot?.fertilizerType);
  const boostedRound = plot?.hasNutrientBoost;
  const ordinaryTree = plot?.treeId && isOrdinaryGardenTree(plot.treeId);
  const fertilizerQuantity = !plot || ordinaryTree ? 1 : Math.min(fertilizerQuantities[plot.slotIndex] ?? 1, Math.max(1, normalFertilizerCount, heartFertilizerCount));
  const clearCost = getGardenClearCost(pet.garden.tools, plot?.treeId);
  const waterPreview = plot && getGardenCarePreview(view.pet, plot, 'water', now);
  const normalFertilizerPreview = plot && getGardenCarePreview(view.pet, plot, 'normal', now, Math.min(fertilizerQuantity, normalFertilizerCount));
  const heartFertilizerPreview = plot && getGardenCarePreview(view.pet, plot, 'heart', now, Math.min(fertilizerQuantity, heartFertilizerCount));

  return (
    <section className={`garden-page${embedded ? ' garden-page--embedded' : ''}`} aria-label={t('ui.garden.aria')}>
      {!embedded && <header className="garden-page__header">
        <button type="button" className="icon-button" onClick={onBack} aria-label={backLabel} title={backLabel}>
          <ArrowLeft size={22} aria-hidden="true" />
        </button>
        <div className="garden-page__heading">
          <div className="garden-page__title-row">
            <h2>{t('ui.garden.title')}</h2>
            <strong>{t('ui.garden.lifetimeHarvest', { count: pet.garden.lifetimeHarvestCount })}</strong>
          </div>
        </div>
      </header>}

      <section className={`garden-board v2-card scene-${environment.season}`}>
        <div className="orchard-toolbar">
          <div><h3>溪畔果园</h3><small>已开放 {view.garden.slots.filter(slot => slot.unlocked).length}/5 · {t('ui.garden.lifetimeHarvest', { count: pet.garden.lifetimeHarvestCount })}</small></div>
          <div className="orchard-tools">
            <button type="button" className="secondary-button" aria-label={t('ui.garden.toolsButton')} onClick={() => setActionDialog({ kind: 'tools' })}><Wrench size={16} />工具</button>
            <HelpButton {...orchardHelp} />
          </div>
        </div>
        {blockedReason && <p className="garden-practice-hint" role="status">{blockedReason}</p>}
        {!blockedReason && manageBlockedReason && <p className="garden-practice-hint">解锁、清树、回收与工具升级需伙伴空闲。</p>}
        <OrchardScene view={view} icons={itemIconMap} day={effectiveDateKey} season={season.id} onSelect={slot => setActionDialog({ kind: !slot.unlocked ? 'unlock' : slot.treeId ? 'manage' : 'plant', slotIndex: slot.slotIndex })} />
        <div className="garden-board-environment" aria-label={t('ui.garden.environmentAria')}><strong><WeatherIcon size={17} />{currentWeather.label} · {season.label}</strong><p>{t(`ui.garden.weatherEffects.${environment.weather}`)} · {t(`ui.garden.seasonEffects.${environment.season}`)}</p></div>
        <OrchardQuickActions pet={view.pet} now={now} canAct={canAct} onBatch={onBatch} onOpenShop={onOpenShop} />
        {onClaimCompensation && compensationCoins > 0 && (
          <button type="button" className="secondary-button garden-board-gift" disabled={!canManage} onClick={onClaimCompensation}>
            <img src={giftBoxIcon} alt="" aria-hidden="true" />
            {t('ui.garden.compensationGiftLabel', { coins: compensationCoins })}
          </button>
        )}
        {actionDialog?.kind === 'unlock' && <CommunityDetailDialog eyebrow="扩建果园" title={`开放第 ${actionDialog.slotIndex + 1} 个树位`} onClose={() => setActionDialog(null)}>
          <p>解锁后可任选树苗栽种。现有 {pet.coins} 金币。</p>
          {manageBlockedReason && <p>{manageBlockedReason}</p>}
          <button type="button" className="primary-button" disabled={!canManage || pet.coins < unlockCost} onClick={() => { onUnlockSlot(actionDialog.slotIndex); setActionDialog(null); }}>{t('ui.garden.unlockSlot', { coins: unlockCost })}</button>
        </CommunityDetailDialog>}
        {plot?.treeId && <DialogShell className="garden-action-modal garden-manage-modal" labelId={`garden-manage-title-${plot.slotIndex}`} onClose={() => setActionDialog(null)}>
                <header className="dialog-header">
                  <div className="dialog-title-group">
                    <span className="dialog-title-icon" aria-hidden="true"><Wrench size={22} /></span>
                    <div><h2 id={`garden-manage-title-${plot.slotIndex}`}>{L('管理树木', 'Manage tree')}</h2><p>{t('ui.garden.slotTitle', { slot: plot.slotIndex + 1 })} · {t(`ui.garden.trees.${plot.treeId}.name`)}</p></div>
                  </div>
                  <button type="button" className="icon-button" onClick={() => setActionDialog(null)} aria-label={t('ui.garden.closeDialog')}><X size={20} aria-hidden="true" /></button>
                </header>
                <div className="garden-plot-care-actions">
                      <HelpButton {...orchardHelp} />
                      {blockedReason && <p className="garden-manage-status" role="status">{blockedReason}</p>}
                      <p className="garden-manage-status">已收获 {plot.harvestsUsed}/{plot.maxHarvests} 次 · {state === 'growing' ? t('ui.garden.remaining', { time: formatGardenCountdown(plotView?.remainingMs ?? 0) }) : state === 'withered' ? '树木已枯萎，清理后可重新种植' : '果实已经成熟啦'}</p>
                      {state === 'growing' && waterPreview && normalFertilizerPreview && heartFertilizerPreview && <>
                        <progress max={100} value={plotView?.progressPercent} aria-label="果树生长进度" />
                        <button type="button" className="garden-choice" disabled={!canAct || wateredToday || waterPreview.actualReductionMs <= 0} onClick={() => onWater(plot.slotIndex)}><Droplets size={18} /><span><strong>{t('ui.garden.actions.water')}</strong><small>{wateredToday ? L('今天已浇水', 'Watered today') : getGardenCarePreviewText(waterPreview)}</small></span></button>
                        {ordinaryTree ? <>
                          <button type="button" className="garden-choice" disabled={!canAct || fertilizedRound || normalFertilizerCount <= 0 || normalFertilizerPreview.actualReductionMs <= 0} onClick={() => onFertilize(plot.slotIndex, 'normal')}><Flower2 size={18} /><span><strong>{t('ui.garden.actions.normalFertilizer')}</strong><small>{fertilizedRound ? L('本轮已施肥', 'Fertilized this round') : getGardenCarePreviewText(normalFertilizerPreview, normalFertilizerCount)}</small></span></button>
                          <button type="button" className="garden-choice" disabled={!canAct || fertilizedRound || heartFertilizerCount <= 0 || heartFertilizerPreview.actualReductionMs <= 0} onClick={() => onFertilize(plot.slotIndex, 'heart')}><Sparkles size={18} /><span><strong>{t('ui.garden.actions.heartFertilizer')}</strong><small>{fertilizedRound ? L('本轮已施肥', 'Fertilized this round') : getGardenCarePreviewText(heartFertilizerPreview, heartFertilizerCount)}</small><small>{L('下次保底多 1 件普通产物', 'One guaranteed extra common item')}</small></span></button>
                        </> : <>
                          {normalFertilizerPreview.blockedReason === 'daily_limit' && heartFertilizerPreview.blockedReason === 'daily_limit' && <small>今日施肥加速已达上限</small>}
                          <div className="garden-fertilizer-quantity" role="group" aria-label={L('施肥份数', 'Fertilizer quantity')}><span>{L('施肥份数', 'Fertilizer quantity')}</span><QuantityStepper value={fertilizerQuantity} max={Math.max(1, normalFertilizerCount, heartFertilizerCount)} disabled={!canAct || Math.max(normalFertilizerCount, heartFertilizerCount) <= 0 || Math.max(normalFertilizerPreview.actualReductionMs, heartFertilizerPreview.actualReductionMs) <= 0} onChange={(quantity) => setFertilizerQuantities((current) => ({ ...current, [plot.slotIndex]: quantity }))} /></div>
                          <button type="button" className="garden-choice" disabled={!canAct || normalFertilizerCount <= 0 || normalFertilizerPreview.actualReductionMs <= 0} onClick={() => onFertilize(plot.slotIndex, 'normal', fertilizerQuantity)}><Flower2 size={18} /><span><strong>{t('ui.garden.actions.normalFertilizer')}</strong><small>{getGardenCarePreviewText(normalFertilizerPreview, normalFertilizerCount)}</small></span></button>
                          <button type="button" className="garden-choice" disabled={!canAct || heartFertilizerCount <= 0 || heartFertilizerPreview.actualReductionMs <= 0} onClick={() => onFertilize(plot.slotIndex, 'heart', fertilizerQuantity)}><Sparkles size={18} /><span><strong>{t('ui.garden.actions.heartFertilizer')}</strong><small>{getGardenCarePreviewText(heartFertilizerPreview, heartFertilizerCount)}</small></span></button>
                          <button type="button" className="garden-choice" disabled={!canAct || boostedRound || nutrientCount <= 0} onClick={() => onNutrient(plot.slotIndex)}><Sparkles size={18} /><span><strong>{t('ui.garden.actions.nutrient')}</strong><small>{boostedRound ? L('本轮已使用', 'Used this round') : t('ui.garden.itemOwned', { count: nutrientCount })}</small><small>{plot.treeId === 'money_tree' ? L('本次金币 +25%', '+25% base coins this harvest') : '本次额外苹果 ×1'}</small></span></button>
                        </>}
                      </>}
                      {state === 'ready' && <>
                        <div className="orchard-loot">{plot.pendingDrops.map(drop => {
                          const icon = orchardDropIcon(drop, itemIconMap);
                          const name = drop.itemId ? registry.get(drop.itemId)?.name ?? t('pet.item.unknown.name') : L('金币', 'Coins');
                          return <span key={drop.itemId ?? 'coins'}>{icon && <img alt="" src={icon} />}{name} ×{formatCompactNumber(drop.amount)}</span>;
                        })}</div>
                        <button type="button" className="primary-button garden-harvest-button" disabled={!canAct} onClick={() => { setActionDialog(null); onHarvest(plot.slotIndex); }}>{t('ui.garden.actions.harvest')} · {getProductionHeartReward(gardenTreeDefinitions[plot.treeId].harvestCooldownMs / 3600000)} 心心</button>
                      </>}
                      <button type="button" className="danger-button" disabled={!canManage || pet.coins < clearCost} onClick={() => { setActionDialog(null); onClear(plot.slotIndex); }}>{t(state === 'withered' ? 'ui.garden.actions.clear' : 'ui.garden.actions.remove', { coins: clearCost })}</button>
                </div>
              </DialogShell>}
      </section>

      {actionDialog && (actionDialog.kind === 'plant' || actionDialog.kind === 'tools') && (
        <DialogShell className="garden-action-modal" labelId="garden-action-title" onClose={() => setActionDialog(null)}>
          <header className="dialog-header">
            <div className="dialog-title-group">
              <span className="dialog-title-icon" aria-hidden="true">{actionDialog.kind === 'plant' ? <Sprout size={22} /> : <Wrench size={22} />}</span>
              <div>
                <h2 id="garden-action-title">{actionDialog.kind === 'plant' ? t('ui.garden.plantDialogTitle') : t('ui.garden.toolsDialogTitle')}</h2>
                {actionDialog.kind === 'plant' && <p>{t('ui.garden.slotTitle', { slot: actionDialog.slotIndex + 1 })}</p>}
              </div>
            </div>
            <button type="button" className="icon-button" onClick={() => setActionDialog(null)} aria-label={t('ui.garden.closeDialog')} title={t('ui.garden.closeDialog')}>
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          {blockedReason && <p className="garden-practice-hint" role="status">{blockedReason}</p>}
          {actionDialog.kind === 'plant' ? (
            <>
              <div className="garden-dialog-list">
                {gardenTreeIds.map((treeId) => {
                  const saplingItemId = gardenTreeSaplingItemIds[treeId];
                  const count = pet.inventory[saplingItemId] ?? 0;
                  const icon = itemIconMap[saplingItemId];
                  const recycleCoins = getGardenSaplingRecycleCoins(treeId);
                  const definition = gardenTreeDefinitions[treeId];
                  return (
                    <article className="garden-dialog-item" key={treeId}>
                      <span className="garden-dialog-item__icon">{icon ? <img src={icon} alt="" aria-hidden="true" /> : <Leaf size={24} aria-hidden="true" />}</span>
                      <div>
                        <strong>{t(`ui.garden.trees.${treeId}.name`)}</strong>
                        <small>{count > 0 ? t('ui.garden.saplingOwned', { count }) : t('ui.garden.needSapling', { coins: gardenTreeDefinitions[treeId].price })}</small>
                        <small>{L(`基础等待 ${definition.growDurationMs / 3600000}h，之后每 ${definition.harvestCooldownMs / 3600000}h 收获，共 ${definition.maxHarvests} 轮`, `Base growth ${definition.growDurationMs / 3600000}h, then every ${definition.harvestCooldownMs / 3600000}h, ${definition.maxHarvests} harvests`)}</small>
                        <small>{isOrdinaryGardenTree(treeId) ? L(`每轮基础 ${definition.baseDropCount} 件`, `${definition.baseDropCount} base items per harvest`) : treeId === 'golden_apple_tree' ? L('每轮固定 2 金苹果＋1 苹果', '2 golden apples + 1 apple per harvest') : L('成熟后收获金币', 'Harvest coins when ready')}</small>
                      </div>
                      <div className="garden-dialog-item__actions">
                        <button
                          type="button"
                          className="primary-button"
                          disabled={!canAct || !saplingCapacity(pet, treeId) || !plantSlot?.unlocked || plantSlot.state !== 'empty'}
                          onClick={() => {
                            onPlantTree(actionDialog.slotIndex, treeId);
                            setActionDialog(null);
                          }}
                        >
                          {count && !saplingCapacity(pet, treeId) ? '已达上限' : t('ui.garden.plantAction')}
                        </button>
                        {recycleCoins > 0 && (
                          <button type="button" className="secondary-button" disabled={!canManage || count <= 0} onClick={() => onRecycleSapling(treeId)}>
                            <Recycle size={16} aria-hidden="true" />
                            {t('ui.garden.recycleSapling', { coins: recycleCoins })}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              <button type="button" className="secondary-button garden-dialog-shop" onClick={() => { setActionDialog(null); onOpenShop(); }}>
                <ShoppingBag size={17} aria-hidden="true" />
                {t('ui.garden.buySaplings')}
              </button>
            </>
          ) : (
            <div className="garden-dialog-list">
              {gardenToolIds.map((toolId) => {
                const level = toolLevel(pet, toolId);
                const cost = getGardenToolUpgradeCost(pet.garden.tools, toolId);
                return (
                  <article className="garden-dialog-item" key={toolId}>
                    <span className="garden-dialog-item__icon"><Pickaxe size={24} aria-hidden="true" /></span>
                    <div>
                      <strong>{t(`ui.garden.tools.${toolId}.name`)}</strong>
                      <small>{toolId === 'watering_can' ? L(`浇水基础减时 ${getGardenWaterReductionPercent(pet.garden.tools)}%`, `Base watering reduction ${getGardenWaterReductionPercent(pet.garden.tools)}%`) : toolId === 'shovel' ? L(`清理费：普通树 ${getGardenClearCost(pet.garden.tools, 'fruit_tree')}／高级树 ${getGardenClearCost(pet.garden.tools, 'money_tree')}`, `Clearing: ordinary ${getGardenClearCost(pet.garden.tools, 'fruit_tree')} / advanced ${getGardenClearCost(pet.garden.tools, 'money_tree')}`) : L(`施肥减时：普通 ${getGardenFertilizerReductionPercent(pet.garden.tools, 'normal')}%／爱心 ${getGardenFertilizerReductionPercent(pet.garden.tools, 'heart')}%`, `Fertilizer reduction: normal ${getGardenFertilizerReductionPercent(pet.garden.tools, 'normal')}% / heart ${getGardenFertilizerReductionPercent(pet.garden.tools, 'heart')}%`)}</small>
                      <small>{cost > 0 ? t('ui.garden.toolUpgrade', { level: level + 1, coins: cost }) : t('ui.garden.maxTool')}</small>
                    </div>
                    <button type="button" className="primary-button" disabled={!canManage || cost <= 0 || pet.coins < cost} onClick={() => onUpgradeTool(toolId)}>
                      {cost > 0 ? t('ui.garden.upgradeTool') : t('ui.garden.maxTool')}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </DialogShell>
      )}
    </section>
  );
};
