import { memo, useId, useState } from 'react';
import { Droplets, Flower2, LockKeyhole, Plus, Sparkles } from 'lucide-react';
import { currencyIcon, itemIcons } from '../assets';
import { isBuiltinItemId } from '../core/items';
import { formatGardenCareDuration, gardenSlotUnlockCosts, type getGardenView } from '../core/garden';
import type { GardenSlot, GardenTreeId, WeatherType } from '../core/petTypes';
import type { Season } from '../core/season';
import { t } from '../i18n';
import { useSceneSize } from './useSceneSize';
import { WeatherAir, WeatherSky, weatherDisplay } from './WeatherScene';
import '../styles/orchard.css';

type View = ReturnType<typeof getGardenView>;
type Icons = Partial<Record<string, string>>;
const meadow = {
  spring: ['#d4e790', '#82b078', '#f69399'],
  summer: ['#bddd88', '#62a87a', '#fff6ba'],
  autumn: ['#f4cd7e', '#c28449', '#fff4bc'],
  winter: ['#f5fcfa', '#74a39d', '#b7d2df'],
};

const OrchardLandscape = memo(({ season, weather, night, width, height }: {
  season: Season; weather: WeatherType; night: boolean; width: number; height: number;
}) => {
  const [grass, hill, flower] = meadow[season];
  const gid = 'meadow' + useId().replace(/:/g, '');
  const snow = season === 'winter';
  const w = width, h = height;
  const path = `M${w * .23} 96C${w * .51} 147 ${w * .12} ${h * .48} ${w * .45} ${h * .56}S${w * .65} ${h * .79} ${w * .56} ${h + 10}H${w * .39}C${w * .49} ${h * .85} ${w * .6} ${h * .69} ${w * .37} ${h * .61}S${w * .45} 145 ${w * .2} 96Z`;
  return <svg className="orchard-landscape" width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id={gid} x2="0" y2="1">
        <stop stopColor={snow ? '#b7d8e1' : hill} /><stop offset=".35" stopColor={grass} />
        <stop offset="1" stopColor={snow ? '#c4e1ea' : hill} />
      </linearGradient>
      <linearGradient id={gid + 'night'} x2="0" y2="1"><stop stopColor="#172553" stopOpacity=".1" /><stop offset=".24" stopColor="#2c4277" stopOpacity=".42" /><stop offset="1" stopColor="#263767" stopOpacity=".16" /></linearGradient>
    </defs>
    <WeatherSky width={width} height={110} weather={weather} night={night} />
    <path d={`M0 81q${width * .16} -68 ${width * .37} -15t${width * .34} -2T${width} 67V123H0Z`} fill="#8fb6b4" />
    <path d={`M0 78Q${width * .22} 115 ${width * .41} 76T${width} 89V136H0Z`} fill={hill} />
    {Array.from({ length: Math.ceil(w / 27) }, (_, i) => <g key={i} transform={`translate(${i * 27} 101) scale(${.46 + ((i * 17) % 7) * .06})`}>
      <path d="M0 2v-30" stroke="#82583b" strokeWidth="7" />
      <path d="M0-74L-17-43h7l-15 20h9l-12 14Q0-3 28-9L16-23h9L10-43h7Z" fill={night ? '#34596a' : '#397565'} />
      {snow && <path d="M0-74L-13-49Q0-53 13-49ZM-13-39L-21-27Q0-31 21-27L13-39Q0-33-13-39" fill="#f5fcff"/>}
    </g>)}
    <g transform={`translate(${width * .22} 98) scale(.84)`} stroke="#755644" strokeWidth="3" strokeLinejoin="round">
      <path d="M15-48v-23h12v33" fill="#b7815d" />
      <path d="M21-78q-9-6 4-14t0-14" fill="none" stroke="#fff" strokeWidth="6" opacity=".55" strokeLinecap="round" />
      <path d="M-40 0L-30-52H6L48-23V0Z" fill="#fff1cf" />
      <path d="M-53-22l20-35h50l32 35H16L-11-48-25-22Z" fill="#d46b4d" />
      <path d="M-21-2v-17q10-14 19 0v17" fill="#975d41" />
      <path d="M15-15h20v11H15Z" fill={night ? '#ffe585' : '#93cdd1'} />
      <circle cy="-33" cx="-12" r="5" fill={night ? '#ffca67' : '#725844'} />
      <path d="M25-16V-4M15-9h20" strokeWidth="2" />
      {snow && <path d="M-50-24l18-32h50l25 27" opacity=".95" fill="none" stroke="#efffff" strokeWidth="6" strokeLinecap="round" />}
    </g>
    <path d={`M0 97Q${w * .22} 93 ${w * .5} 98T${w} 95V${h}H0Z`} fill={`url(#${gid})`} />
    <path d={path} fill={snow ? '#fcf2da' : '#fce2ab'} stroke={snow ? '#bbd3d7' : '#d4b47c'} strokeWidth="2" />
    <g stroke="#957053" strokeWidth="2" fill="#f5d396">
      {[0, width * .34].map((x, i) => <rect key={i} x={x} y="102" width={width * (i ? .66 : .16)} height="6" rx="2" />)}
      {Array.from({ length: Math.ceil(width / 29) }, (_, i) => (i * 29 < width * .16 || i * 29 > width * .34) &&
        <path key={i} transform={`translate(${i * 29} 114)`} d="M-4 0v-16l4-4 4 4V0Z" />)}
    </g>
    {Array.from({ length: Math.ceil(width * height / 3800) }, (_, i) => <g key={i} transform={`translate(${((i + 1) * .618034 % 1) * w} ${124 + ((i + 1) * .414214 % 1) * (h - 124)})`}>
      {snow ? <ellipse rx="7" ry="2" fill="#fff" opacity=".8" /> : <path d="M0 0l-5-7M0 0l4-9" stroke={hill} strokeWidth="2.5" opacity=".54" strokeLinecap="round" />}
      {i % 3 === 0 && <><circle cy="-9" r="4.5" fill={i % 2 ? '#fffef2' : flower} /><circle cy="-9" r="2" fill="#efa749" /></>}
    </g>)}
    {night && <rect width={width} height={height} fill={`url(#${gid}night)`} />}
    {[0, 1].map(side => <g key={side} transform={`translate(${side * w} 0) scale(${side ? -1 : 1} 1)`}>
      {[0, 1, 2, 3].map(i => <g key={i} transform={`translate(${i * 18} ${h - 4 + i * 5}) scale(${1 - i * .1})`}>
        <circle r="26" fill="#386558" /><circle cy="-6" r="22" fill={night ? '#47796e' : '#6eab6c'} />
        {snow && <path d="M-22-8Q-16-43 14-25Q33-8 7-12Q2-1-22-8" fill="#f9fcff" />}
        <path d="M4-3q12-11 13 0Q11 2 4-3" fill="#a8d18b" /><circle cx="-4" cy="-7" r="4" fill="#ec8360" />
      </g>)}
    </g>)}
    {night && <g fill="#ffe785">{Array.from({ length: 9 }, (_, i) => <circle key={i} cx={w * (.34 + .08 * i)} cy="102" r="2.6" />)}</g>}
    <WeatherAir weather={weather} width={width} height={height} />
  </svg>;
});

// Shadow, leaf, new growth, flowers.
const foliage: Record<GardenTreeId, string[]> = {
  fruit_tree: ['#42714e', '#76ae54', '#b1d965', '#ffeacc'],
  care_tree: ['#31665c', '#50a889', '#94d8ab', '#f2f5ff'],
  gift_tree: ['#934e63', '#dc7c89', '#ffb2af', '#fff8cb'],
  money_tree: ['#905529', '#d4913f', '#ffce59', '#fff3a6'],
  golden_apple_tree: ['#717139', '#99ae49', '#dddf62', '#ffec7b'],
};

export const orchardDropIcon = (drop: GardenSlot['pendingDrops'][number], icons: Icons) =>
  drop.kind === 'coins' ? currencyIcon : drop.itemId ? icons[drop.itemId] ?? (isBuiltinItemId(drop.itemId) ? itemIcons[drop.itemId] : undefined) : undefined;

const Tree = ({ slot, stage, icons }: { slot: GardenSlot; stage: number; icons: Icons }) => {
  if (!slot.treeId) return null;
  const [shadow, leaf, light, bloom] = foliage[slot.treeId];
  const bare = slot.state === 'withered', ripe = slot.state === 'ready';
  const scale = [.74, .72, .82, .92, 1][stage - 1];
  const positions = [[0, -101], [-39, -82], [38, -81], [0, -63], [-46, -49], [46, -48], [-19, -39], [19, -39]];
  return <g transform={`translate(90 136) scale(${scale})`} strokeLinejoin="round" strokeLinecap="round">
    <path d="M-24 0Q-8-10-10-37L-42-64-39-73-8-52-3-96 8-96 10-44 39-63 42-56 12-28Q10-6 26 0L7-2 1 3-9-1Z" fill="#ac7045" stroke="#714631" strokeWidth="4" />
    <path d="M-7-6Q-2-30-6-39L-29-59M3-17L4-25" fill="none" stroke="#edb078" strokeWidth="3" />
    {bare ? <path d="M-41-67L-45-89M-41-74L-58-82M3-90L-8-110M3-96L22-117M40-58L56-80M44-64L60-63" fill="none" stroke="#80573c" strokeWidth="6" />
    : stage === 1 ? <>
      <path d="M0-78Q-66-69-66-127Q-13-136 0-78M5-88Q9-139 65-133Q62-81 5-88" fill={leaf} stroke={shadow} strokeWidth="5" />
      <path d="M-50-115L0-80 48-120" fill="none" stroke={light} strokeWidth="6" />
      <path d="M-6-41Q-59-37-75-78Q-27-87-6-41M9-32Q12-85 70-75Q66-35 9-32" fill={light} stroke={shadow} strokeWidth="5" />
      <path d="M-57-68L-9-43M19-41L53-64" fill="none" stroke={leaf} strokeWidth="6" />
      <path d="M-56-118l18 5M25-111q9-10 21-10" stroke="#fffabe" strokeWidth="6" opacity=".8" fill="none" />
    </> : <>
      <path d="M0-127Q28-131 39-109C62-111 78-93 72-73Q91-51 65-37C54-23 33-24 21-34Q-3-18-22-33C-47-19-77-37-71-55Q-92-76-68-90Q-65-114-36-110Q-27-130 0-127Z" fill={shadow} stroke={shadow} strokeWidth="6" />
      <path d="M0-127Q28-131 39-109C62-111 78-93 72-73Q86-55 61-45Q47-36 35-48Q9-27-14-46Q-38-30-54-47Q-73-41-71-55Q-92-76-68-90Q-65-114-36-110Q-27-130 0-127Z" fill={leaf} />
      <path d="M-68-86Q-65-114-36-110Q-27-130 0-127Q28-131 39-109Q21-112 14-94Q-11-105-25-81Q-41-95-66-74Z" fill={light} />
      <path d="M15-78q7-15 22-9M-52-62q7-13 17-9M-19-111q5-6 14-6" fill="none" stroke={light} strokeWidth="6" />
      {[-58, 61, -18, 34, -34, 7].map((x, i) => <g key={x} transform={`translate(${x} ${[-83,-66,-51,-103,-96,-79][i]})`}>
        <path d="M0-7Q2-1 7 0Q1 1 0 7Q-2 1-7 0Q-2-1 0-7" fill={bloom} />
      </g>)}
      {ripe && slot.pendingDrops.slice(0, positions.length).map((drop, i) => {
        const [x, y] = positions[i], icon = orchardDropIcon(drop, icons);
        return <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="16" fill="#fff4c5" stroke="#de9d4a" strokeWidth="2" />
          {icon && <image href={icon} x="-16" y="-16" width="32" height="32" />}
        </g>;
      })}
    </>}
  </g>;
};

export const OrchardScene = ({ view, icons, day, season, onSelect }: {
  view: View; icons: Icons; day: string; season: Season; onSelect: (slot: GardenSlot) => void;
}) => {
  const [selected, setSelected] = useState<number>();
  const { width, height, ref } = useSceneSize();
  const { weather, lastUpdatedAt } = view.pet;
  const sky = weatherDisplay(weather, lastUpdatedAt);
  const next = view.garden.slots.findIndex(slot => !slot.unlocked);
  return <div ref={ref} className={`orchard-scene${width < 500 ? ' orchard-compact' : ''}${width < 278 ? ' orchard-narrow' : ''}`} role="group" aria-label="果园五个树位">
    <OrchardLandscape season={season} weather={weather} night={sky.night} width={width} height={height} />
    {view.slotViews.map(({ slot, stage, progressPercent, remainingMs }) => {
      const { slotIndex: i, state, unlocked, treeId } = slot;
      const locked = !unlocked && i !== next;
      const name = treeId ? t(`ui.garden.trees.${treeId}.name`) : unlocked ? '空地' : locked ? '未开放' : '扩建';
      const status = locked ? '依次解锁' : !unlocked ? `${gardenSlotUnlockCosts[i]} 金币`
        : state === 'empty' ? '选择树苗' : state === 'withered' ? '等待清理' : state === 'ready' ? '可以收获' : formatGardenCareDuration(remainingMs);
      const watered = state === 'growing' && slot.lastWateredDateKey === day;
      return <button key={i} type="button" className="orchard-tree" disabled={locked} data-state={unlocked ? state : 'locked'}
        aria-pressed={selected === i} aria-haspopup="dialog" onClick={() => { setSelected(i); onSelect(slot); }}
        aria-label={`第 ${i + 1} 棵 · ${name} · ${status}${watered ? ' · 已浇水' : ''}`}>
        <span className="orchard-art">
          <svg viewBox="0 0 180 160" width="180" height="160" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
            <ellipse cx="90" cy="141" rx="78" ry="18" fill="#4e643d" opacity=".26" />
            <ellipse cx="90" cy="136" rx="71" ry="17" fill={unlocked ? '#b87950' : '#9fa96d'} stroke={unlocked ? '#855335' : '#758459'} strokeWidth="3" strokeDasharray={unlocked ? undefined : '7 5'} />
            <ellipse cx="90" cy="133" rx="65" ry="13" fill={unlocked ? watered ? '#845136' : '#d69d64' : '#c7cc96'} />
            <path d="M33 134l9 2m4-7h7m77 8l9-2m-20-5h7" stroke="#875730" strokeWidth="3" strokeLinecap="round" opacity=".6" />
            <Tree slot={slot} stage={stage} icons={icons} />
          </svg>
          {!treeId && <span className="orchard-sign">{unlocked ? <Plus /> : <LockKeyhole />}</span>}
          {state === 'growing' && <span className="orchard-tags">{watered && <Droplets />}{slot.fertilizerType && <Flower2 />}{slot.hasNutrientBoost && <Sparkles />}</span>}
        </span>
        <span className="orchard-label"><strong><span>{i + 1}</span>{name}</strong><small>{status}</small>
          {state === 'growing' && <span className="orchard-progress"><i style={{ width: `${progressPercent}%` }} /></span>}
        </span>
      </button>;
    })}
  </div>;
};
