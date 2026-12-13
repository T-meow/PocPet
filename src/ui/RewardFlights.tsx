import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type RefObject } from 'react';
import { Heart, PackageOpen, Sparkles, Ticket } from 'lucide-react';
import { currencyIcon, unknownItemIcon } from '../assets';
import type { ItemRegistry, PetState } from '../core/petTypes';
import { formatCompactNumber } from './numberFormat';
import '../styles/reward-flights.css';

type Point = { x: number; y: number };
export type RewardOrigin = Point & { at: number };
type Gain = { target: 'coins' | 'hearts' | 'tickets' | 'bag'; amount: number; itemId?: string };
type Flight = Gain & { style: CSSProperties };
type Dock = Point & { target: Gain['target'] };
type Burst = { id: number; flights: Flight[]; docks: Dock[] };

const center = (rect: DOMRect): Point => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

export const rewardOrigin = (event: MouseEvent<HTMLElement>): RewardOrigin => {
  const point = !event.detail && event.target instanceof Element
    ? center(event.target.getBoundingClientRect())
    : { x: event.clientX, y: event.clientY };
  return { ...point, at: Date.now() };
};

// Only show net gains. Full inventories, rejected transactions and spent ingredients
// must not produce a reward, even when the action itself succeeded.
const gainsSince = (before: PetState, after: PetState) => {
  const gains: Gain[] = [];
  const add = (target: Gain['target'], amount: number, itemId?: string) => {
    if (amount >= 1) gains.push({ target, amount: Math.trunc(amount), itemId });
  };
  add('coins', after.coins - before.coins);
  add('hearts', after.hearts - before.hearts);
  add('tickets', after.goldenAppleGacha.tickets - before.goldenAppleGacha.tickets);
  if (before.inventory !== after.inventory) {
    for (const id in after.inventory) add('bag', after.inventory[id] - (before.inventory[id] ?? 0), id);
  }
  // Leave room for the three currencies and combine excess items into one parcel.
  if (gains.length > 4) gains.splice(3, gains.length - 3, {
    target: 'bag', amount: gains.slice(3).reduce((sum, gain) => sum + gain.amount, 0),
  });
  return gains;
};

const locate = (target: Gain['target'], width: number, height: number) => {
  const element = document.querySelector(`[data-reward-target="${target}"]`);
  if (!element) return;
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const point = center(rect);
  if (point.x < 12 || point.x > width - 12 || point.y < 12 || point.y > height - 12) return;
  // A visible bounding box can still be underneath a modal.
  if (document.elementFromPoint && !element.contains(document.elementFromPoint(point.x, point.y))) return;
  return point;
};

const createBurst = (id: number, gains: Gain[], origin: RewardOrigin | null | undefined): Burst => {
  const width = document.documentElement.clientWidth, height = window.innerHeight;
  const start = origin && Date.now() - origin.at < 750 ? origin : { x: width / 2, y: height * .58 };
  const columns = Math.min(gains.length, Math.max(1, Math.floor((width - 12) / 88)));
  const half = columns * 44 + 6;
  const x = Math.max(half, Math.min(width - half, start.x));
  const rows = Math.ceil(gains.length / columns);
  const y = Math.max(45 + (rows - 1) * 42, Math.min(height - 36, start.y - 56));
  const targets = new Map<Gain['target'], Point>();
  const docks: Dock[] = [];
  const flights = gains.map((gain, index) => {
    const row = Math.floor(index / columns);
    const count = Math.min(columns, gains.length - row * columns);
    const left = x + (index % columns - (count - 1) / 2) * 88;
    const top = y - (rows - 1 - row) * 42;
    let destination = targets.get(gain.target) ?? locate(gain.target, width, height);
    if (!destination) {
      destination = { x: width - 36 - docks.length * 48, y: y < height / 2 ? height - 56 : 64 };
      docks.push({ target: gain.target, ...destination });
    }
    targets.set(gain.target, destination);
    const dx = destination.x - left, dy = destination.y - top;
    const style = {
      left, top, '--delay': `${index * 60}ms`, '--dx': `${dx}px`, '--dy': `${dy}px`,
      '--arc-x': `${dx * .45}px`, '--arc-y': `${Math.max(18 - top, dy * .45 - 54)}px`,
    } as CSSProperties;
    return { ...gain, style };
  });
  return { id, flights, docks };
};

interface Props {
  pet: PetState;
  origin: RefObject<RewardOrigin | undefined>;
  registry: ItemRegistry;
  showingReward: boolean;
}

export const RewardFlights = ({ pet, origin, registry, showingReward }: Props) => {
  const previous = useRef(pet);
  const serial = useRef(0);
  const [burst, setBurst] = useState<Burst>();
  useEffect(() => {
    const before = previous.current;
    if (document.visibilityState !== 'visible' || before.createdAt !== pet.createdAt) {
      previous.current = pet;
      return;
    }
    // Keep one baseline across consecutive reward dialogs until the last confirmation.
    if (showingReward) {
      setBurst(undefined);
      return;
    }
    if (before === pet) return;
    previous.current = pet;
    const received = gainsSince(before, pet);
    if (received.length) setBurst(createBurst(++serial.current, received, origin.current));
  }, [pet, showingReward, origin]);

  useEffect(() => {
    if (!burst) return;
    const clear = () => setBurst(undefined);
    const timer = window.setTimeout(clear, 1600);
    window.addEventListener('resize', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, [burst]);

  if (!burst || showingReward) return null;
  const icon = (target: Gain['target'], itemId?: string) => {
    if (target === 'hearts') return <Heart size={21} fill="currentColor" />;
    if (target === 'tickets') return <Ticket size={22} />;
    if (target === 'coins') return <img src={currencyIcon} alt="" />;
    return itemId ? <img src={registry.get(itemId)?.imageUrl ?? unknownItemIcon} alt="" /> : <PackageOpen size={22} />;
  };
  return <div key={burst.id} className="reward-flights" aria-hidden="true">
    {burst.docks.map(({ x, y, target }) =>
      <span key={target} className={`reward-flight-dock reward-flight--${target}`} style={{ left: x, top: y }}>{icon(target)}</span>)}
    {burst.flights.map(({ target, amount, itemId, style }, index) =>
      <div key={index} className={`reward-flight reward-flight--${target}`} style={style}>
        <strong>+{formatCompactNumber(amount)}</strong>
        <span className="reward-flight-icon">{icon(target, itemId)}</span>
        <Sparkles className="reward-flight-glint" size={26} />
      </div>)}
  </div>;
};
