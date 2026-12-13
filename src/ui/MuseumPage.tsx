import { useTaskReturn } from './tasks/TaskTracking';
import { useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Lock, Landmark, BookOpen, Palette, Sparkles, Trophy } from 'lucide-react';
import { currencyIcon } from '../assets';
import { museumImages } from '../museumAssets';
import { changeMuseumAppearance, getMuseumAppearance, getMuseumCompleteReason, getMuseumExhibits, getMuseumHallReason, getMuseumOpenHalls, isClassicEndgameComplete } from '../core/pet';
import { getMasteredThemes } from '../core/museumState';
import { getMuseumStageCost, museumExhibits, museumHalls, museumQuests, museumQuestIds, museumRegions, museumStageNames, museumStarRequirements, museumThemeIds, type MuseumRegion } from '../core/museumData';
import type { MuseumAppearance } from '../core/museumTypes';
import { DialogScope } from './DialogShell';
import { MuseumHall } from './museum/MuseumHall';
import { MuseumCuration } from './museum/MuseumCuration';
import { MuseumQuests } from './museum/MuseumQuests';
import { MuseumAlbum } from './museum/MuseumAlbum';
import { MuseumScene, MuseumTrophy, type MuseumProps } from './museum/MuseumShared';
import { formatInteger } from './numberFormat';
import { HelpButton } from './help/HelpButton';
import '../styles/museum.css';

interface Props extends MuseumProps {
  onBack: () => void;
  backLabel?: string;
  onLegacy: () => void;
  onCookDish: (id: string, missing: number) => void;
  onKitchen: () => void;
}
type MuseumTab = 'halls' | 'quests' | 'curation' | 'album' | 'trophy';
const tabs: { id: MuseumTab; name: string; icon: typeof Landmark }[] = [
  { id: 'halls', name: '展厅', icon: Landmark }, { id: 'quests', name: '委托', icon: BookOpen },
  { id: 'curation', name: '策展', icon: Sparkles }, { id: 'album', name: '纪念册', icon: Palette }, { id: 'trophy', name: '装扮', icon: Trophy },
];

const museumHelp = {
  title: '纪念馆',
  overview: <><p>完成四条共同梦想并获得钻石奖杯后，可以建设五地区展厅。第一阶段建好后即可接取当地委托；建设和委托共收藏 25 件展品。</p><p>委托记录接取后的行动，不限时、不清零；除夜餐交付外，成果都留在仓库。任意一馆正式开放后可以反复举办主题展。</p><p>首场展览解锁普通边框，{museumStarRequirements.prestigeFrame} 星解锁典藏边框，{museumStarRequirements.curatorTitle} 星获得“长伴策展家”称号。纪念外观永久保留，可以随时更换搭配。</p></>,
};
export const MuseumPage = (props: Props) => {
  const { pet, icons, portrait, update } = props;
  const focus = useTaskReturn('museum');
  const [tab, setTab] = useState<MuseumTab>(focus ? 'quests' : 'halls');
  const [hall, setHall] = useState<MuseumRegion>();
  const [questRegion, setQuestRegion] = useState<MuseumRegion | ''>(focus?.view?.region ?? '');
  const nav = useRef<HTMLElement>(null);
  const unlocked = isClassicEndgameComplete(pet), owned = getMuseumExhibits(pet.museum), opened = getMuseumOpenHalls(pet.museum);
  const appearance = getMuseumAppearance(pet), level = pet.classicEndgame.legacyLevel;
  const mastered = getMasteredThemes(pet.museum);
  const active = museumQuestIds.filter(id => pet.museum.quests[id] && !pet.museum.quests[id]?.completedAt);
  const dress = (changes: Partial<MuseumAppearance>) => update(p => changeMuseumAppearance(p, { ...p.museum.appearance, ...changes }));
  const go = (next: MuseumTab) => {
    setTab(next);
    window.requestAnimationFrame(() => {
      if (nav.current && nav.current.getBoundingClientRect().top < 1) nav.current.scrollIntoView();
    });
  };
  return <DialogScope><section className="museum-page" aria-labelledby="museum-title">
    <header className="museum-header">
      <button className="icon-button" aria-label={props.backLabel ?? '返回共同梦想'} onClick={props.onBack}><ArrowLeft /></button>
      <h1 id="museum-title">我们的纪念馆</h1><HelpButton {...museumHelp} />
    </header>
    <div className="museum-wallet">
      <span><img src={currencyIcon} alt="金币" />{formatInteger(pet.coins)}</span>
      <span><img src={icons.golden_apple} alt="金苹果" />{formatInteger(pet.inventory.golden_apple ?? 0)}</span>
      <span>策展 {formatInteger(pet.museum.stars)} 星</span>
    </div>
    {!unlocked ? <section className="museum-card"><Lock /><h2>共同梦想之后的故事</h2><p>完成四条共同梦想，获得钻石友谊奖杯后，来这里建设五地区纪念馆。</p>
      <button className="primary-button" onClick={props.onLegacy}>前往共同梦想</button></section> : <>
      <nav ref={nav} className="museum-tabs" aria-label="纪念馆导航">{tabs.map(({ id, name, icon: Icon }) =>
        <button key={id} type="button" aria-pressed={tab === id} onClick={() => go(id)}><Icon size={18} /><span>{name}</span></button>)}</nav>
      {tab === 'halls' && <>
        <div className="museum-overview">
          <MuseumScene icons={icons} portrait={portrait} exhibits={pet.museum.records[pet.museum.records.length - 1]?.exhibits ?? owned.slice(-3).map(item => item.id)} />
          <div><h2>馆藏总览</h2>
            <p>开放 {opened.length} / {museumRegions.length} 馆 · 收藏 {owned.length} / {museumExhibits.length} 件</p>
            <progress value={owned.length} max={museumExhibits.length} aria-label="展品收集进度" />
            <p>三星主题 {mastered.length} / {museumThemeIds.length} · 进行中委托 {active.length}</p>
            <button className="primary-button" onClick={() => go(opened.length ? 'curation' : 'quests')}>
              {opened.length ? pet.museum.draft ? '继续布展' : '本周策展' : '查看地区委托'}<ChevronRight size={17} />
            </button>
          </div>
        </div>
        <div className="museum-section-heading"><h2>五地区展厅</h2></div>
        <div className="museum-hall-grid">{museumRegions.map(region => {
          const progress = pet.museum.halls[region], def = museumHalls[region], reason = getMuseumHallReason(pet, region);
          const complete = progress.stage === 3, missing = getMuseumStageCost(region, progress.stage).coins - progress.invested;
          const quests = museumQuestIds.filter(id => museumQuests[id].region === region && pet.museum.quests[id]?.completedAt);
          const ready = !complete && !getMuseumCompleteReason(pet, region);
          return <button className={`museum-hall-card${reason ? ' is-locked' : ''}`} key={region} aria-haspopup="dialog" onClick={() => setHall(region)}>
            <img src={museumImages[def.scene]} alt="" />
            <span className="museum-hall-copy"><strong>{def.name}<ChevronRight size={18} /></strong>
              <span>{complete ? '正式开放' : reason || museumStageNames[progress.stage]} · 馆藏 {progress.stage + quests.length}/5</span>
              <small className={ready ? 'is-ready' : ''}>{complete ? `地区委托 ${quests.length}/2` : ready ? '物资齐备 · 可完工' : missing ? `本阶段还需 ${formatInteger(missing)} 金币` : getMuseumCompleteReason(pet, region)}</small>
            </span>
          </button>;
        })}</div>
      </>}
      {tab === 'quests' && <MuseumQuests {...props} region={questRegion} onRegion={setQuestRegion} onHall={setHall} />}
      {tab === 'curation' && <MuseumCuration {...props} onHalls={() => go('halls')} onAlbum={() => go('album')} onTrophy={() => go('trophy')} />}
      {tab === 'album' && <MuseumAlbum {...props} />}
      {tab === 'trophy' && <section className="museum-card"><MuseumTrophy pet={pet} /><button className="secondary-button" onClick={props.onLegacy}>继续提升共同纪念等级</button><div className="museum-appearance"><label>奖杯底座<select value={appearance.base} onChange={e => dress({ base: e.target.value as MuseumAppearance['base'] })}><option value="none">原始奖杯</option><option value="common" disabled={level < 1}>纪念底座 · Lv.1</option><option value="prestige" disabled={level < 20}>典藏底座 · Lv.20</option></select></label><label>纪念铭牌<select value={appearance.plate} onChange={e => dress({ plate: Number(e.target.value) as MuseumAppearance['plate'] })}>{[0, 3, 30, 50, 100].map(n => <option value={n} key={n} disabled={level < n}>{n ? `${n === 3 ? '共同纪念' : n === 30 ? '同行纪念人' : n === 50 ? '珍藏守望者' : '百阶同行'} · Lv.${n}` : '不显示铭牌'}</option>)}</select></label>{([['filigree', '花纹', 6], ['ribbon', '缎带', 9], ['crown', '冠饰', 12]] as const).map(([key, label, required]) => <label className="museum-check" key={key}><input type="checkbox" checked={appearance[key]} disabled={level < required} onChange={e => dress({ [key]: e.target.checked })} />{label} · Lv.{required}</label>)}<label>纪念册边框<select value={appearance.frame} onChange={e => dress({ frame: e.target.value as MuseumAppearance['frame'] })}><option value="none">不使用边框</option><option value="common" disabled={!pet.museum.hosted}>普通边框 · 首次举办</option><option value="prestige" disabled={pet.museum.stars < museumStarRequirements.prestigeFrame}>典藏边框 · {museumStarRequirements.prestigeFrame} 星</option></select></label><label>展示称号<select value={appearance.title} onChange={e => dress({ title: e.target.value as MuseumAppearance['title'] })}><option value="default">我们的纪念馆</option><option value="companion" disabled={level < 30}>同行纪念人 · Lv.30</option><option value="keeper" disabled={level < 50}>珍藏守望者 · Lv.50</option><option value="century" disabled={level < 100}>百阶同行 · Lv.100</option><option value="curator" disabled={pet.museum.stars < museumStarRequirements.curatorTitle}>长伴策展家 · {museumStarRequirements.curatorTitle} 星</option><option value="panorama" disabled={mastered.length < museumThemeIds.length}>全景策展人 · 三星主题 {mastered.length}/{museumThemeIds.length}</option></select></label></div></section>}
    </>}
    {hall && <MuseumHall {...props} region={hall} onClose={() => setHall(undefined)} onQuests={() => { setQuestRegion(hall); go('quests'); setHall(undefined); }} />}
  </section></DialogScope>;
};
