import { TrackButton, useTracker } from '../tasks/TaskTracking';
import { taskItemRoute, museumVisitRoute } from '../tasks/taskProgress';
import { useState } from 'react';
import { Check, ChefHat, ChevronRight, Compass, Lock } from 'lucide-react';
import { acceptMuseumQuest } from '../../core/museum';
import { museumHalls, museumQuests, museumQuestIds, museumRegions, museumVisits, museumVisitIds, type MuseumQuestId, type MuseumRegion } from '../../core/museumData';
import { getMuseumPrerequisite } from '../../core/museumEvents';
import { getMuseumVisitReason, museumVisitStep } from '../../core/museumJourney';
import { recipeName, getRecipe } from '../../core/kitchenRecipes';
import type { RecipeId } from '../../core/companionActivityTypes';
import { museumExhibitImage, type MuseumProps } from './MuseumShared';

interface Props extends Pick<MuseumProps, 'pet' | 'icons' | 'update'> {
  region: MuseumRegion | '';
  onRegion: (region: MuseumRegion | '') => void;
  onHall: (region: MuseumRegion) => void;
}

const filters = { all: '全部进度', active: '进行中', available: '可接取', done: '已完成' };
export const MuseumQuests = (props: Props) => {
  const { pet, icons, update, region, onRegion, onHall } = props;
  const tracker = useTracker();
  const [filter, setFilter] = useState<keyof typeof filters>(() => {
    const saved = tracker.focus?.view?.filter ?? 'all';
    const target = museumQuestIds.find(id => 'museum:' + id === tracker.focus?.key);
    return saved === 'active' && target && pet.museum.quests[target]?.completedAt ? 'all' : saved;
  });
  tracker.view.current = { region, filter };
  const status = (id: MuseumQuestId) => pet.museum.quests[id]?.completedAt ? 'done' : pet.museum.quests[id] ? 'active'
    : pet.museum.halls[museumQuests[id].region].stage ? 'available' : 'locked';
  const quests = museumQuestIds.filter(id => (!region || museumQuests[id].region === region) && (filter === 'all' || status(id) === filter));
  const completed = museumQuestIds.filter(id => status(id) === 'done').length;
  return <section>
    <div className="museum-section-heading"><h2>地区委托</h2><span>已收藏 {completed} / {museumQuestIds.length}</span></div>
    <div className="museum-filters">
      <select aria-label="委托地区" value={region} onChange={e => onRegion(e.target.value as MuseumRegion | '')}>
        <option value="">全部地区</option>{museumRegions.map(r => <option key={r} value={r}>{museumHalls[r].name}</option>)}
      </select>
      <select aria-label="委托进度" value={filter} onChange={e => setFilter(e.target.value as keyof typeof filters)}>
        {Object.entries(filters).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </div>
    {!quests.length && <p>没有符合条件的委托。<button className="secondary-button" onClick={() => { setFilter('all'); onRegion(''); }}>查看全部</button></p>}
    <div className="museum-quest-grid">{quests.map(id => {
      const key = 'museum:' + id;
      const def = museumQuests[id], state = pet.museum.quests[id];
      const remaining = def.objectives.filter(g => (state?.progress[g.key] ?? 0) < g.amount);
      const gathering = remaining.find(g => g.key.startsWith('gather:') || g.key.startsWith('research:'));
      const recipes = remaining.filter(g => g.key.startsWith('cook:') && !getMuseumPrerequisite(pet, id, g.key));
      const visits = museumVisitIds.filter(v => museumVisits[v].quest === id && remaining.some(g => g.key === 'visit:' + v));
      return <article key={id} data-quest-key={key} data-tracked={tracker.pinned === key} className="museum-card museum-quest">
        <div className="museum-quest-heading"><img src={museumExhibitImage(def.exhibit, icons)} alt="委托收藏奖励" />
          <div><small>{museumHalls[def.region].name}</small><h3>{def.title}</h3>
            {state?.completedAt ? <span className="is-ready"><Check size={14} /> 已完成 · 展品永久收藏</span>
              : state && <small>进行中 · {def.objectives.length - remaining.length}/{def.objectives.length} 项</small>}
          </div>
        </div>
        {!state?.completedAt && <ul>{def.objectives.map(g => {
          const count = state?.progress[g.key] ?? 0;
          return <li key={g.key} className={count >= g.amount ? 'is-ready' : ''}><span>{g.label}</span><strong>{count >= g.amount && <Check size={15} />} {count}/{g.amount}</strong></li>;
        })}</ul>}
        {status(id) === 'locked' ? <button className="secondary-button" onClick={() => onHall(def.region)}><Lock size={16} />先建设{museumHalls[def.region].name}<ChevronRight size={16} /></button>
          : !state ? <button className="primary-button" disabled={Boolean(pet.timePause)} onClick={() => update(p => acceptMuseumQuest(p, id))}>接下这项委托</button>
          : !state.completedAt && <div className="museum-quest-actions">
            <TrackButton taskKey={key} />
            {gathering && <button className="secondary-button" onClick={() => tracker.travel(key, { page: 'adventure', request: { view: 'manual', region: def.region, node: 'gather', target: gathering.key.split(':').pop() } })}><Compass size={17} />去当地采集与研究</button>}
            {remaining.filter(g => /^(crop|animal):/.test(g.key)).map(g => {
              const target = taskItemRoute(pet, g.key.split(':')[1], g.amount);
              return target && <button key={g.key} className="secondary-button" onClick={() => tracker.travel(key, target)}>{g.key.startsWith('animal:') ? '去鸡舍' : '去菜地'}</button>;
            })}
            {remaining.some(g => g.key.startsWith('fish:')) && <button className="secondary-button" onClick={() => tracker.travel(key, { page: 'community', place: 'pond', water: 'forest_pool' })}>去钓鱼小屋</button>}
            {recipes.map(g => {
              const recipe = getRecipe(g.key.slice(5) as RecipeId);
              return recipe && <button className="secondary-button" key={g.key} onClick={() => tracker.travel(key, { page: 'kitchen', recipe: recipe.id, quantity: g.amount - (state.progress[g.key] ?? 0) })}><ChefHat size={17} />制作{recipeName(recipe)} ×{g.amount - (state.progress[g.key] ?? 0)}</button>;
            })}
            {id === 'station_dinner' && <button className="secondary-button" onClick={() => tracker.travel(key, { page: 'kitchen', quantity: 1 })}>准备三类夜餐</button>}
            {visits.map(v => {
              const reason = getMuseumVisitReason(pet, v), step = museumVisitStep(pet, v);
              return <div key={v}><button className="primary-button" disabled={Boolean(pet.timePause || reason)} onClick={() => tracker.travel(key, museumVisitRoute(v))}>
                {step ? '继续' : '去'}{museumVisits[v].title} · {step}/{museumVisits[v].steps.length}
              </button>{reason && <small>{reason}</small>}</div>;
            })}
          </div>}
      </article>;
    })}</div>
  </section>;
};
