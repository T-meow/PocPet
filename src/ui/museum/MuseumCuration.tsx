import { useMemo, useRef, useState } from 'react';
import { Award, BookOpen, Check, ChefHat, ChevronRight, Star, X } from 'lucide-react';
import { beginMuseumCuration, cancelMuseumCuration, editMuseumCuration, getMuseumAvailableDishes, getMuseumCurationQuote, getMuseumEligibleThemes, getMuseumExhibits, getMuseumOpenHalls, hostMuseumCuration, museumGuestMessages } from '../../core/pet';
import { getMasteredThemes } from '../../core/museumState';
import { museumDishRegion, museumHalls, museumRegions, museumScales, museumThemes, museumThemeIds, museumTagNames, type MuseumScale, type MuseumTheme } from '../../core/museumData';
import { dishName, getDish, recipeCategoryNames } from '../../core/kitchenRecipes';
import { getNeighborIdentities } from '../../core/neighbors';
import { unknownItemIcon } from '../../assets';
import { DialogShell } from '../DialogShell';
import { formatInteger } from '../numberFormat';
import { MuseumScene, museumRecordScene, museumExhibitImage, type MuseumProps } from './MuseumShared';

interface Props extends MuseumProps {
  onKitchen: () => void;
  onCookDish: (id: string, missing: number) => void;
  onHalls: () => void;
  onAlbum: () => void;
  onTrophy: () => void;
}

const Themes = ({ pet, onBegin, onTrophy }: Pick<Props, 'pet' | 'onTrophy'> & { onBegin: (theme: MuseumTheme) => void }) => {
  const { museum } = pet;
  const [filter, setFilter] = useState('all');
  const owned = getMuseumExhibits(museum), dishes = getMuseumAvailableDishes(pet);
  const eligibilityKey = owned.map(e => e.id).join(',') + '|' + dishes.map(d => d.id).join(',') + '|' + getMuseumOpenHalls(museum).join(',');
  const eligible = useMemo(() => getMuseumEligibleThemes(pet), [eligibilityKey]);
  const mastered = getMasteredThemes(museum);
  const weekly = museum.board.themes;
  const themes = [...weekly, ...museumThemeIds.filter(id => !weekly.includes(id))].filter(id =>
    filter === 'all' || (filter === 'weekly' ? weekly.includes(id) : filter === 'ready' ? eligible.includes(id) : !mastered.includes(id)));
  return <>
    <div className="museum-mastery">
      <Award size={28} /><div><h2>全景策展人</h2><span>三星主题 {mastered.length} / {museumThemeIds.length}</span></div>
      {mastered.length === museumThemeIds.length ? <button className="secondary-button" onClick={onTrophy}>已解锁 · 去装扮</button>
        : <progress aria-label="三星主题收集进度" value={mastered.length} max={museumThemeIds.length} />}
    </div>
    <div className="museum-section-heading"><h2>展览主题</h2>
      <select aria-label="筛选展览主题" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">全部主题</option><option value="weekly">本周推荐</option><option value="ready">可筹备</option><option value="challenge">未满三星</option>
      </select>
    </div>
    <p className="museum-muted">{museum.board.week && museum.lastHostedWeek >= museum.board.week ? '本周纪念页已收藏' : '本周首场可收藏纪念页'} · 周一 05:00 更新推荐</p>
    {!themes.length && <p>当前没有符合条件的主题。<button className="secondary-button" onClick={() => setFilter('all')}>查看全部</button></p>}
    <div className="museum-theme-grid">{themes.map(id => {
      const available = eligible.includes(id), rating = museum.best[id]?.rating ?? 0;
      return <article className="museum-card museum-theme" key={id}>
        <div className="museum-theme-title"><h3>{museumThemes[id].name}</h3>
          <span aria-label={`最佳 ${rating} 星`}>{[1, 2, 3].map(n => <Star key={n} size={17} fill={rating >= n ? 'currentColor' : 'none'} />)}</span>
        </div>
        <small>{weekly.includes(id) ? '本周推荐 · ' : ''}{rating === 3 ? '三星纪念已收集' : rating ? `最佳 ${rating} 星` : '尚未举办'}</small>
        <ul>{museumThemes[id].goals.map(g => <li key={g}>{g}</li>)}</ul>
        <button className={weekly.includes(id) ? 'primary-button' : 'secondary-button'} disabled={Boolean(pet.timePause) || !available} onClick={() => onBegin(id)}>
          {available ? rating ? '沿用最佳方案' : '筹备展览' : '待收集展品或解锁料理'}
        </button>
      </article>;
    })}</div>
  </>;
};

type Panel = 'scale' | 'exhibits' | 'dishes';
const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id];

export const MuseumCuration = (props: Props) => {
  const { pet, icons, portrait, actorId, actorName, mods, update, onAlbum, onHalls, onTrophy, onCookDish } = props;
  const { museum } = pet, { draft } = museum;
  const [confirm, setConfirm] = useState<'host' | 'cancel'>();
  const [panel, setPanel] = useState<Panel>('exhibits');
  const [filter, setFilter] = useState(''), [category, setCategory] = useState(''), [region, setRegion] = useState('');
  const [stockOnly, setStockOnly] = useState(false);
  const [limit, setLimit] = useState(12);
  const [submitted, setSubmitted] = useState<number>();
  const start = useRef<HTMLElement>(null);
  const scrollToStart = () => window.requestAnimationFrame(() => {
    if (start.current && start.current.getBoundingClientRect().top < 0) start.current.scrollIntoView();
  });
  if (!getMuseumOpenHalls(museum).length) return <section className="museum-empty"><h2>第一场展览正在等你</h2>
    <p>任意一馆正式开放后，就能用三件展品和两种料理举办主题展。</p>
    <button className="primary-button" onClick={onHalls}>查看展厅建设</button></section>;

  const record = museum.records[museum.records.length - 1];
  if (!draft) return <section className="museum-curation" ref={start}>
    {record && record.id === submitted && <div className="museum-overview" role="status">
      <MuseumScene scene={museumRecordScene(record.exhibits)} exhibits={record.exhibits} portrait={portrait} icons={icons} framed={museum.appearance.frame} />
      <div><h2>{museumThemes[record.theme].name} · {record.rating} 星</h2><p>策展星 +{record.stars}{record.weekly && ' · 本周纪念页已收藏'}</p>
        <p>{record.guestName}：“{museumGuestMessages[record.message]}”</p><button className="secondary-button" onClick={onAlbum}><BookOpen size={17} />翻看纪念册</button></div>
    </div>}
    <Themes pet={pet} onTrophy={onTrophy} onBegin={theme => {
      setSubmitted(undefined); setFilter(''); setRegion(''); setCategory(''); setLimit(12); setStockOnly(false); setPanel('exhibits');
      update(p => beginMuseumCuration(p, theme)); scrollToStart();
    }} />
  </section>;

  const quote = getMuseumCurationQuote(pet), theme = museumThemes[draft.theme];
  const owned = getMuseumExhibits(museum);
  const change = (value: Parameters<typeof editMuseumCuration>[3]) => {
    update(p => editMuseumCuration(p, draft.id, draft.revision, value));
    setConfirm(undefined);
  };
  const labels: Record<Panel, string> = { exhibits: `展品 ${draft.exhibits.length}/3`, dishes: `料理 ${draft.dishes.length}/2`, scale: quote.cost.name };
  const visible = panel !== 'dishes' ? [] : getMuseumAvailableDishes(pet)
    .filter(d => (!category || d.recipe.category === category) && (!stockOnly || pet.inventory[d.id] >= quote.cost.portions) && dishName(d.id).includes(filter.trim()))
    .sort((a,b) => Number(pet.inventory[b.id] >= quote.cost.portions) - Number(pet.inventory[a.id] >= quote.cost.portions));
  const confirmAction = () => {
    if (confirm === 'host') {
      setSubmitted(draft.id);
      update(p => hostMuseumCuration(p, draft.id, draft.revision, actorId, actorName, getNeighborIdentities(mods, actorId)));
    } else update(p => cancelMuseumCuration(p, draft.id));
    setConfirm(undefined); scrollToStart();
  };
  const goTo = (next: Panel) => { setPanel(next); scrollToStart(); };
  const incomplete = draft.exhibits.length < 3 ? 'exhibits' : draft.dishes.length < 2 ? 'dishes' : undefined;
  return <section className="museum-curation" ref={start}>
    <div className="museum-section-heading"><h2>{theme.name}</h2><button className="secondary-button" disabled={Boolean(pet.timePause)} onClick={() => setConfirm('cancel')}>取消筹备</button></div>
    <div className="museum-studio">
      <aside className="museum-preview">
        <MuseumScene scene={draft.exhibits.length ? museumRecordScene(draft.exhibits) : 'museum-hall'} icons={icons} exhibits={draft.exhibits} portrait={portrait} />
        <ol className="museum-goals">{theme.goals.map((goal, i) => <li key={goal} className={quote.goals[i] ? 'is-ready' : ''}>
          {quote.goals[i] ? <Check size={17} aria-label="已达成" /> : <Star size={17} />}<span>{goal}</span>
        </li>)}</ol>
      </aside>
      <div className="museum-workbench">
        <nav className="museum-panel-switch" aria-label="布展步骤">{(['exhibits','dishes','scale'] as const).map(key =>
          <button key={key} aria-pressed={key === panel} onClick={() => setPanel(key)}>{labels[key]}</button>)}</nav>
        {panel === 'exhibits' && <>
          <div className="museum-selection">{draft.exhibits.map(id => {
            const name = owned.find(e => e.id === id)?.name ?? id;
            return <button key={id} aria-label={`移除${name}`} title="移出展柜" onClick={() => change({ exhibits: toggle(draft.exhibits,id) })}>{name}<X size={15} /></button>;
          })}</div>
          <select value={region} aria-label="展品地区" onChange={e => setRegion(e.target.value)}>
            <option value="">全部地区 · {owned.length} 件</option>{museumRegions.filter(r => owned.some(e => e.region === r)).map(r => <option key={r} value={r}>{museumHalls[r].name}</option>)}
          </select>
          <div className="museum-exhibit-grid">{owned.filter(e => !region || e.region === region).map(e => {
            const selected = draft.exhibits.includes(e.id);
            return <button key={e.id} className={`museum-exhibit${selected ? ' is-selected' : ''}`} aria-pressed={selected} disabled={!selected && draft.exhibits.length >= 3} onClick={() => change({ exhibits: toggle(draft.exhibits,e.id) })}>
              <img src={museumExhibitImage(e.id, icons)} alt="" /><strong>{e.name}</strong>
              <small>{museumHalls[e.region].name}{e.quest && ' · 委托'}</small><span>{e.tags.map(tag => museumTagNames[tag]).join(' · ')}</span>
            </button>;
          })}</div>
        </>}
        {panel === 'dishes' && <>
          <div className="museum-dish-selection">
            {draft.dishes.map(id => {
              const amount = pet.inventory[id] ?? 0, missing = Math.max(0, quote.cost.portions - amount);
              return <div key={id}>
                <img src={icons[id] ?? unknownItemIcon} alt="" />
                <div><strong>{dishName(id)}</strong><small>{missing ? `还差 ${missing} 份` : `已备齐 ${quote.cost.portions} 份`}</small></div>
                {missing > 0 && getDish(id) && <button className="secondary-button" onClick={() => onCookDish(id, missing)}><ChefHat size={16} />补做</button>}
                <button className="icon-button" title="移出菜单" aria-label={`移出${dishName(id)}`} onClick={() => change({ dishes: toggle(draft.dishes, id) })}><X size={17} /></button>
              </div>;
            })}
          </div>
          <div className="museum-filters">
            <input type="search" aria-label="查找料理" placeholder="料理名称" value={filter} onChange={e => { setFilter(e.target.value); setLimit(12); }} />
            <select aria-label="料理类别" value={category} onChange={e => { setCategory(e.target.value); setLimit(12); }}>
              <option value="">全部类别</option>{Object.entries(recipeCategoryNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </div>
          <label className="museum-stock"><input type="checkbox" checked={stockOnly} onChange={e => { setStockOnly(e.target.checked); setLimit(12); }} />只看库存充足 · 每种 {quote.cost.portions} 份</label>
          <div className="museum-exhibit-grid">{visible.slice(0, limit).map(d => {
            const selected = draft.dishes.includes(d.id), amount = pet.inventory[d.id] ?? 0, area = museumDishRegion(d.id);
            return <button key={d.id} className={`museum-exhibit${selected ? ' is-selected' : ''}`} aria-pressed={selected} disabled={!selected && draft.dishes.length >= 2} onClick={() => change({ dishes: toggle(draft.dishes, d.id) })}>
              <img src={icons[d.id] ?? unknownItemIcon} alt="" /><strong>{dishName(d.id)}</strong>
              <small>{recipeCategoryNames[d.recipe.category]}{area && ` · ${museumHalls[area].name}`}</small>
              <span className={amount >= quote.cost.portions ? 'is-ready' : ''}>库存 {formatInteger(amount)} / {quote.cost.portions}</span>
            </button>;
          })}</div>
          {visible.length > limit && <button className="secondary-button" onClick={() => setLimit(value => value + 12)}>更多料理 · 还有 {visible.length - limit} 种</button>}
          {!visible.length && <p>没有符合条件的料理。<button className="secondary-button" onClick={() => props.onKitchen()}>前往厨房</button></p>}
        </>}
        {panel === 'scale' && <div className="museum-scale-grid">{Object.entries(museumScales).map(([key, scale]) =>
          <button key={key} type="button" aria-pressed={draft.scale === key} className={draft.scale === key ? 'is-selected' : ''} onClick={() => change({ scale: key as MuseumScale })}>
            <strong>{scale.name} · 策展星 +{quote.rating * scale.coefficient}</strong>
            <span>{formatInteger(scale.coins)} 金币 · {scale.apples} 金苹果</span><small>每种料理 {scale.portions} 份 · 策展星 ×{scale.coefficient}</small>
          </button>)}</div>}
      </div>
    </div>
    <div className="museum-host">
      <div aria-live="polite"><strong>评分 {quote.rating}/3 · 策展星 +{quote.stars}</strong>
        <span>{formatInteger(quote.cost.coins)} 金币 · {quote.cost.apples} 金苹果</span>
        {quote.reason && <small>{quote.reason}</small>}
      </div>
      {incomplete && incomplete !== panel ? <button className="primary-button" onClick={() => goTo(incomplete)}>{incomplete === 'exhibits' ? '选展品' : '选料理'}<ChevronRight size={17} /></button>
        : !incomplete && panel !== 'dishes' && draft.dishes.some(id => (pet.inventory[id] ?? 0) < quote.cost.portions)
          ? <button className="primary-button" onClick={() => goTo('dishes')}>补齐料理</button>
          : <button className="primary-button" disabled={Boolean(quote.reason)} onClick={() => setConfirm('host')}>预览举办</button>}
    </div>
    {confirm && <DialogShell role="alertdialog" className="museum-dialog museum-confirm-dialog" labelId="museum-host-title" onClose={() => setConfirm(undefined)}>
      <header><h2 id="museum-host-title">{confirm === 'host' ? '举办' : '取消筹备'}「{theme.name}」</h2></header>
      <div className="museum-dialog-body">{confirm === 'host' ? <>
        <MuseumScene scene={museumRecordScene(draft.exhibits)} icons={icons} portrait={portrait} exhibits={draft.exhibits} framed={museum.appearance.frame} />
        <p>{quote.cost.name} · 评分 {quote.rating} 星 · 获得 {quote.stars} 策展星</p>
        <p>消耗 {formatInteger(quote.cost.coins)} 金币、{quote.cost.apples} 个金苹果，以及{draft.dishes.map(d => `${dishName(d)} ×${quote.cost.portions}`).join('、')}。</p>
        {quote.reason && <p role="status">{quote.reason}</p>}
      </> : <p>本场布置将清空，已收藏的展品、最佳方案和仓库物品不会受到影响。</p>}</div>
      <footer><button className="secondary-button" data-dialog-autofocus onClick={() => setConfirm(undefined)}>继续布置</button>
        <button className="primary-button" disabled={confirm === 'host' && Boolean(quote.reason)} onClick={confirmAction}>{confirm === 'host' ? '确认举办' : '确认取消'}</button></footer>
    </DialogShell>}
  </section>;
};
