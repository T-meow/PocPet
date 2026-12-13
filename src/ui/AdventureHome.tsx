import { useState } from 'react';
import { ArrowRight, Backpack, BookOpen, ClipboardList, Compass, Gift, Map, ShoppingBag } from 'lucide-react';
import type { ItemRegistry, PetState } from '../core/petTypes';
import { completedLandmark, landmarkId, landmarkNames, landmarkNodes, mainStoryProgress, nextLandmarks, regionNames } from '../core/landmarkProgress';
import { getAdventureRouteNode } from '../core/valleyQuests';
import { landmarkSummary } from '../core/landmarkData';
import { isAdventureMapUnlocked } from '../core/adventureState';
import { getEffectiveDailyDateKey } from '../core/gameClock';
import { AdventureHall, getAdventureHallVisitors, resolveAdventureCompanion, type AdventureCompanion } from './AdventureCompanions';
import { AdventureCompanionStatus, AdventureLandscape } from './AdventurePresentation';
import { AdventureCommissions } from './AdventureCommissions';
import { AdventureActions } from './AdventureActions';
import '../styles/adventure-commissions.css';

export const AdventureHome = ({ pet, actor, roster, registry, icons, update, primaryLabel, onPrimary, onMap, onJournal, onTasks, onSupplies, onStarter }: {
  pet: PetState; actor: AdventureCompanion; roster: readonly AdventureCompanion[]; primaryLabel: string;
  registry: ItemRegistry; icons: Record<string, string>; update: (fn: (pet: PetState) => PetState) => void;
  onPrimary: () => void; onMap: () => void; onJournal: () => void; onSupplies: () => void; onStarter: () => void;
  onTasks: () => void;
}) => {
  const [selectedId, setSelectedId] = useState<string>();
  const visitors = getAdventureHallVisitors(actor.id, roster, getEffectiveDailyDateKey(pet));
  const selectedTask = pet.adventure.commissions.find(task => task.actorId === selectedId);
  const selected = selectedId ? visitors.find(visitor => visitor.id === selectedId) ?? resolveAdventureCompanion(roster, selectedId, selectedTask?.actorName) : undefined;
  const story = mainStoryProgress(pet.adventure), next = nextLandmarks(pet.adventure)[0];
  const unlocked = isAdventureMapUnlocked(pet.adventure);
  const traveling = Boolean(pet.adventure.active);
  const pending = Boolean(pet.adventure.pending);
  const trip = pet.adventure.active;
  const recent = [
    ...[...pet.adventure.journal, ...(pet.adventure.pending ? [pet.adventure.pending] : [])].map(entry => ({
      at: entry.endedAt, region: entry.region === 'tutorial' ? 'valley' as const : entry.region, node: getAdventureRouteNode(entry.purpose),
    })),
  ].sort((a, b) => b.at - a.at)[0];
  const region = trip ? trip.region === 'tutorial' ? 'valley' : trip.region : recent?.region ?? next?.region ?? 'valley';
  const node = trip ? getAdventureRouteNode(trip.purpose) : recent?.node ?? next?.node ?? 'camp';
  const count = landmarkNodes.filter(id => completedLandmark(pet.adventure, region, id)).length;
  const nextTitle = !unlocked ? '新手踩点' : next ? landmarkNames[next.region][next.node] : '下一段旅途';
  const nextCaption = !unlocked ? '从第一步开始，熟悉行囊与探索。' : next ? landmarkSummary(landmarkId(next.region,next.node)).name : '五地的故事已经记下，再去看看新的发现。';
  return <div className="exploration-home-layout">
    <div className="exploration-home-main">
      <AdventureHall actor={actor} visitors={visitors} onSelect={setSelectedId} awayIds={pet.adventure.commissions.filter(task => task.status === 'active').map(task => task.actorId)} />
      <AdventureCommissions pet={pet} selected={selected} canStart={visitors.some(visitor => visitor.id === selectedId)} roster={roster} registry={registry} icons={icons} update={update} onSelect={setSelectedId} onClose={() => setSelectedId(undefined)} />
      <button className="exploration-starter campaign-home-entry" onClick={onTasks}><ClipboardList size={24} /><span><strong>去山上吃顿饭</strong><small>{pet.adventure.campaign.tasks[30] ? '聚餐结束了，翻翻一起准备的那些事' : Object.values(pet.adventure.campaign.tasks).some(record => record && !record.claimedAt) ? '有办妥的事，去收下伙伴的心意' : pet.adventure.campaign.startedAt ? `聚餐准备 ${Object.keys(pet.adventure.campaign.tasks).length} / 30 · 看看接下来做什么` : '邻居们想聚餐，来一起准备吧'}</small></span><ArrowRight size={20} /></button>
      {(!pet.adventure.starterClaimed || !pet.adventure.starterMealsClaimed) && <button className="exploration-starter" onClick={onStarter}><Gift size={22} /><span><strong>领取入门补给</strong><small>备好第一趟旅途的料理 ×4</small></span><ArrowRight size={20} /></button>}
    </div>
    <aside className="exploration-home-departure exploration-panel">
      <div className="exploration-section-heading"><strong>{pending ? '平安归来' : traveling ? '当前旅途' : '下一站'}</strong><span className="exploration-tag">{pending ? '待领取' : traveling ? '进行中' : '手动探索'}</span></div>
      <h3 className="exploration-destination-name">{pending ? '收好这趟的发现' : traveling ? '伙伴正在路上' : nextTitle}</h3>
      <p className="exploration-muted">{pending ? '把旅途的物资带回家，再开始新的故事。' : traveling ? '旅途进度已经保存，随时继续。' : nextCaption}</p>
      <AdventureLandscape region={region} node={node} label={`${!traveling && !pending && recent ? '最近探索 · ' : ''}${regionNames[region]}`} />
      <div className="exploration-chapter-progress"><div><span>{regionNames[region]}地标</span><strong>{count} / 8</strong></div><div className="exploration-progress-segments" role="progressbar" aria-label={`${regionNames[region]}地标进度`} aria-valuemin={0} aria-valuemax={8} aria-valuenow={count}>{landmarkNodes.map(id => <i key={id} className={completedLandmark(pet.adventure,region,id) ? 'is-complete' : ''} />)}</div><div><small>主线地标 {story.completed} / {story.total}</small><small>章节 {story.chapters} / 5</small></div></div>
      <AdventureCompanionStatus pet={pet} actor={actor} inlineStats />
      <div className="exploration-departure-actions"><p><Backpack size={18} />{pending ? '仓库装不下的物资会继续保留。' : '带上料理，出门前先整理行囊。'}</p><nav className="exploration-home-utilities" aria-label="旅途工具"><button type="button" onClick={onJournal}><BookOpen size={17} />旅行日志</button><button type="button" onClick={onSupplies}><ShoppingBag size={17} />补给商店</button></nav></div>
      <AdventureActions>
        <strong>{pending ? '收获待领取' : traveling ? '探险进行中' : `下一站 · ${nextTitle}`}</strong>
        {unlocked && <button className="secondary-button" onClick={onMap}><Map size={18} />地区地图</button>}
        <button className="primary-button" onClick={onPrimary}><Compass size={20} />{!pending && !traveling && unlocked && next ? '准备出发' : primaryLabel}<ArrowRight size={17} /></button>
      </AdventureActions>
    </aside>
  </div>;
};
