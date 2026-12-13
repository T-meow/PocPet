import { TrackButton, useTracker } from '../tasks/TaskTracking';
import { taskItemRoute, weeklyKey } from '../tasks/taskProgress';
import { useState } from 'react';
import { CalendarDays, Gift, Heart } from 'lucide-react';
import { itemIcons } from '../../assets';
import { CommunityBoardNote } from './CommunityBoardNote';
import { projectIds } from '../../core/expeditionData';
import { communityProjects, communityGiftPool, getCommunityGiftItems, type ProjectTheme } from '../../core/communityProjectData';
import { getProjectTheme, getProjectThemes } from '../../core/communityThemes';
import { getGatheringSeason } from '../../core/gatheringSeasons';
import { getEffectiveDailyDateKey } from '../../core/gameClock';
import { getCommunityActivityBoard, getProjectThemeReason } from '../../core/communityActivities';
import { startCommunityProject, contributeCommunityProject, finishCommunityProject, claimCommunityProjectReward, getProjectReason, getProjectRunId, getProjectContributionReason, getProjectRewardReason } from '../../core/communityProjectActions';
import { getInventoryItem } from '../../core/items';
import type { ProjectId } from '../../core/expeditionTypes';
import type { Inventory, ItemId } from '../../core/petTypes';
import type { CommunityPanelProps } from './types';
import type { WaterId } from '../../core/communityTypes';
import { CommunityDetailDialog } from './CommunityDetailDialog';
import { CommunityMemory } from './CommunityMemories';
import '../../styles/community-activities.css';

type Props = CommunityPanelProps & { actorId: string; actorName: string; onFishing: (water?: WaterId) => void; onFarm?: (place: 'field' | 'coop' | 'barn') => void };
const steps = ['准备物资', '准备料理', '布置并举办'];
const itemName = (id: string) => getInventoryItem(id as ItemId)?.name ?? id;
const inventoryText = (items: Inventory) => Object.entries(items).map(([id, n]) => `${itemName(id)} ×${n}`).join('、');

const noteArt = { riverside: 'dish_carrot_rice', exhibition: 'pond_crucian', observatory: 'observatory_part' } as const;

const WeeklyRules = ({ pet }: Pick<Props, 'pet'>) => <details className="community-activity-rules">
  <summary>每周委托与开放条件</summary>
  <p>每周一 05:00 从已开放的活动中轮换一次。接取后跨周保留，不占每日委托或收购名额。</p>
  {projectIds.map(id => <div key={id}><h4>{communityProjects[id].name}</h4>
    {getProjectThemes(id).map(theme => <p key={theme.id}>{theme.name}：{getProjectThemeReason(pet, id, theme.id) || '已开放'}</p>)}
  </div>)}
</details>;

export const CommunityActivities = (props: Props) => {
  const { pet, itemIconMap } = props;
  const tracker = useTracker();
  const [selected, setSelected] = useState<ProjectId | 'rules' | undefined>(() => projectIds.find(id => weeklyKey(pet, id) === tracker.focus?.key));
  const board = getCommunityActivityBoard(pet);
  const projects = pet.community.expedition.projects;
  const previous = projectIds.filter(id => id !== board.project && (projects[id].theme || projects[id].reward));
  const pinned = board.project ? [board.project, ...previous] : previous;
  const close = () => setSelected(undefined);
  return <>
    {!board.project && <CommunityBoardNote label="每周委托 · 未开放" summary="查看开放条件" tone="peach" art={<CalendarDays size={28} />} onClick={() => setSelected('rules')} />}
    {pinned.map(id => {
      const project = projects[id], item = noteArt[id];
      const ready = project.theme && project.stage === 2 && !getProjectContributionReason(pet, id);
      const status = project.reward ? '待领奖' : project.theme ? project.stage === 2 ? ready ? '可举办' : '待举办' : `筹备 ${project.stage}/3` : board.accepted ? '已完成' : '待接取';
      return <CommunityBoardNote key={id} tone="peach" label={`每周委托 · ${status}`} summary={communityProjects[id].name}
        art={<img src={itemIconMap?.[item] ?? itemIcons[item]} alt="" />}
        active={Boolean(project.theme || project.reward)} ready={Boolean(project.reward || ready)}
        onClick={() => setSelected(id)} />;
    })}
    {selected === 'rules' ? <CommunityDetailDialog title="每周委托" eyebrow="邻里公告板" onClose={close}>
      <p>完成解锁条件后，邻居会在这里留下第一份委托。</p><WeeklyRules pet={pet} />
    </CommunityDetailDialog> : selected && <ActivityDetails key={selected} {...props} id={selected} onClose={close} />}
  </>;
};

const ActivityDetails = ({ id, onClose, ...props }: Props & { id: ProjectId; onClose: () => void }) => {
  const { pet, update, actorId, actorName } = props;
  const tracker = useTracker(), key = weeklyKey(pet, id);
  const p = pet.community.expedition.projects[id], data = communityProjects[id], board = getCommunityActivityBoard(pet);
  const availableThemes = getProjectThemes(id).filter(t => !t.season || t.season === getGatheringSeason(getEffectiveDailyDateKey(pet)) || t.id === p.theme);
  const [chosen, setChosen] = useState<ProjectTheme>(() => {
    const previous = tracker.focus?.key === key ? tracker.focus.previewTheme : undefined;
    if (previous && availableThemes.some(t => t.id === previous)) return previous;
    return availableThemes.find(t => !getProjectThemeReason(pet, id, t.id))?.id ?? availableThemes[0].id;
  });
  const [claimed, setClaimed] = useState(false);
  const theme = p.theme ?? chosen, definition = getProjectTheme(id, theme);
  const startReason = getProjectReason(pet, id, theme), contributionReason = getProjectContributionReason(pet, id);
  const runId = getProjectRunId(pet, id), reward = p.reward, rewardReason = getProjectRewardReason(pet, id);
  const sourceLinks = (item: string, missing: number) => {
    if (missing <= 0) return;
    const route = taskItemRoute(pet, item, missing);
    return <>
      {route && <button type="button" className="text-button" onClick={() => tracker.travel(key, route, p.theme ? undefined : theme)}>
        {route.page === 'kitchen' ? '去厨房制作' : route.page === 'adventure' ? '去探索采集' : route.water ? '去对应水域钓鱼' : route.place === 'coop' ? '去鸡舍' : '去菜地'}
      </button>}
      {(item === 'carrot' || item === 'egg') && <button className="text-button" onClick={props.onShop}>商店补充</button>}
    </>;
  };
  const items = (inventory: Inventory, delivered: boolean) => <ul className="community-activity-materials">{Object.entries(inventory).map(([item, n]) => <li key={item}><span>{itemName(item)} ×{n}<small>{delivered ? '已交付，不再扣除' : `持有 ${pet.inventory[item] ?? 0} · ${(pet.inventory[item] ?? 0) >= n ? '已备齐' : `还差 ${n - (pet.inventory[item] ?? 0)}`}`}</small></span>{!delivered && <span className="community-activity-sources">{sourceLinks(item, n - (pet.inventory[item] ?? 0))}</span>}</li>)}</ul>;
  const finished = board.project === id && board.accepted && !p.theme && !reward;
  return <CommunityDetailDialog title={data.name} eyebrow={reward ? '每周委托 · 邻居回礼' : p.theme ? p.invitationId === board.invitationId ? '每周委托 · 筹备中' : '每周委托 · 跨周继续' : finished || claimed ? '每周委托 · 已完成' : '每周委托 · 周一 05:00 更新'} onClose={onClose}>
    {(p.theme || reward) && <TrackButton taskKey={key} />}
    {reward || claimed || finished ? <>
      <CommunityMemory pet={pet} id={id} theme={reward?.theme ?? p.lastTheme} />
      {reward ? <section className="community-activity-reward"><h3><Gift size={20} />{communityGiftPool.find(entry => entry.kind === reward.gift)?.name}</h3><p>这一次和 {reward.actorName} 一起，邻居们送来了：</p><p><Heart size={17} /><b>{reward.hearts} 小心心</b>{reward.first && '（含首次纪念奖励）'}</p><p>{inventoryText(reward.items)}</p>{reward.first && <p>首次回忆已收藏 · 体力上限永久 +3</p>}<button className="primary-button" disabled={Boolean(rewardReason)} onClick={() => { update(current => claimCommunityProjectReward(current, id, reward.id)); setClaimed(true); }}>领取邻居回礼</button>{rewardReason && <p className="community-note">{rewardReason}</p>}</section> : <p className="community-note" role="status">邻居回礼已领取，回忆已经放进纪念册。</p>}
    </> : <>
      <p>{definition.description}</p>
      <div className="community-activity-themes" aria-label="活动主题">{availableThemes.map(t => <button className="secondary-button" key={t.id} aria-pressed={theme === t.id} disabled={Boolean(p.theme)} onClick={() => setChosen(t.id)}>{t.name}</button>)}</div>
      {!p.theme && <p className="community-note">{getProjectThemeReason(pet, id, theme) || '这个主题已经开放，可以准备。'}</p>}
      <ol className="community-activity-steps">{[definition.supplies, definition.meals, {}].map((stock, step) => <li key={step} data-done={Boolean(p.theme && p.stage > step)}><h4>{p.theme && p.stage > step ? '✓' : step + 1} · {steps[step]}</h4>{step < 2 ? items(stock, Boolean(p.theme && p.stage > step)) : <p>饱食 −4 · 体力 −4；伙伴空闲且物资交齐后，随时举办，无需计时。每个主题分别收藏 CG，首次体力奖励按活动计算。</p>}</li>)}</ol>
      <section className="community-activity-reward"><h4><Heart size={17} />每次 {data.hearts} 小心心＋一份邻居礼盒</h4>{!p.completed && <p>首次另有 {data.hearts} 小心心、体力上限 +3 与纪念 CG。</p>}<ul>{communityGiftPool.map(gift => <li key={gift.kind}>{gift.chance}% · {inventoryText(getCommunityGiftItems(id, gift.kind))}</li>)}</ul><small>每份礼盒都有回礼。举办时确定内容，仓库满时会留待领取。</small></section>
      {p.theme ? <><button className="primary-button" disabled={Boolean(contributionReason)} onClick={() => update(current => p.stage === 2 ? finishCommunityProject(current, id, runId, actorId, actorName) : contributeCommunityProject(current, id, runId, p.stage))}>{p.stage === 2 ? '邀请邻居，布置并举办' : `交付${p.stage === 0 ? '物资' : '料理'}`}</button>{contributionReason && <p className="community-note">{contributionReason}</p>}</> : <><button className="primary-button" disabled={Boolean(startReason) || !board.invitationId} onClick={() => update(current => startCommunityProject(current, id, theme, board.invitationId!))}>接下这份每周委托</button>{startReason && <p className="community-note">{startReason}</p>}</>}
      <p className="community-note">接下后主题固定，每阶段整份交付；进度跨周保留，不占每日委托额度。</p>
    </>}
    <WeeklyRules pet={pet} />
    <p className="community-event" role="status">{pet.recentEvent}</p>
  </CommunityDetailDialog>;
};
