import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Pin, PinOff, Undo2 } from 'lucide-react';
import type { PetState } from '../../core/petTypes';
import type { MuseumRegion } from '../../core/museumData';
import type { ProjectTheme } from '../../core/communityProjectData';
import type { ActivePage } from '../app/useAppNavigation';
import { taskProgress, type Destination } from './taskProgress';
import { getSaveStorage } from '../../platform/saveStorage';
import '../../styles/task-tracking.css';

type View = { region: MuseumRegion | ''; filter: 'all' | 'active' | 'available' | 'done' };
type Position = { key: string; board: number; detail: number; view?: View; offset?: number; previewTheme?: ProjectTheme };
type Routes = {
  open: (target: Destination) => void;
  show: (key: string) => void;
};
const preferenceKey = (id: string) =>
  'FrostForge/pocpet/saves/' + (import.meta.env.DEV ? 'development' : 'release') + '/tracking/' + id;
const readPin = (id: string) => {
  try { return getSaveStorage().getItem(preferenceKey(id)) ?? ''; } catch { return ''; }
};

export const useTaskTracking = (pet: PetState, page: ActivePage, routes: Routes) => {
  const owner = pet.saveMetadata.id;
  const [pin, setPin] = useState(() => ({ owner, key: readPin(owner) }));
  const [trip, setTrip] = useState<Position>();
  const [focus, setFocus] = useState<Position>();
  const view = useRef<View>({ region: '', filter: 'all' });
  const pinned = pin.owner === owner ? pin.key : '';
  const progress = taskProgress(pet, pinned);
  const select = (key: string) => {
    setPin({ owner, key });
    try {
      if (key) getSaveStorage().setItem(preferenceKey(owner), key);
      else getSaveStorage().removeItem(preferenceKey(owner));
    } catch { /* The pin remains usable for this session. */ }
  };
  useEffect(() => {
    if (owner !== pin.owner) {
      setPin({ owner, key: readPin(owner) });
      setTrip(undefined); setFocus(undefined);
    } else if (pinned && !progress) select('');
  }, [owner, pin.owner, pinned, Boolean(progress)]);
  useEffect(() => {
    if (page !== 'community' && page !== 'adventure' && page !== 'museum') {
      setTrip(undefined);
      setFocus(undefined);
    }
  }, [page]);
  const travel = (key: string, target: Destination, previewTheme?: ProjectTheme) => {
    const entry = Array.from(document.querySelectorAll<HTMLElement>('[data-quest-key]')).find(el => el.dataset.questKey === key);
    const origin = {
      key, previewTheme, board: document.querySelector('.community-dialog-content')?.scrollTop ?? 0,
      detail: document.querySelector('.community-detail-body')?.scrollTop ?? 0,
      view: entry ? view.current : undefined, offset: entry?.getBoundingClientRect().top,
    };
    setTrip(origin);
    setFocus(undefined);
    routes.open(target);
  };
  const show = (key: string) => {
    setFocus(trip?.key === key ? trip : { key, board: 0, detail: 0 });
    setTrip(undefined);
    routes.show(key);
  };
  const back = () => { if (trip) show(trip.key); };
  const current = trip ? taskProgress(pet, trip.key, trip.previewTheme) : progress;
  return { pinned, select, current, focus, view, trip, travel, show, back, clearFocus: () => setFocus(undefined) };
};

type Controller = ReturnType<typeof useTaskTracking>;
export const TaskContext = createContext<Controller | null>(null);
export const useTracker = () => useContext(TaskContext)!;

export const useTaskReturn = (kind: 'board' | 'museum') => {
  const { focus, clearFocus } = useTracker();
  const position = focus && (kind === 'museum') === focus.key.startsWith('museum:') ? focus : undefined;
  useEffect(() => {
    if (!position) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (kind === 'board') {
          const panel = document.querySelector('.community-dialog-content'), body = document.querySelector('.community-detail-body');
          if (panel) panel.scrollTop = position.board;
          if (body) body.scrollTop = position.detail;
        } else {
          const entry = Array.from(document.querySelectorAll<HTMLElement>('[data-quest-key]')).find(el => el.dataset.questKey === position.key);
          if (entry) {
            entry.scrollIntoView({ block: 'center' });
            if (position.offset !== undefined && position.offset < window.innerHeight - 40 && position.offset > -entry.offsetHeight + 40) window.scrollBy(0, entry.getBoundingClientRect().top - position.offset);
          }
        }
        clearFocus();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [position]);
  return position;
};

export const TrackButton = ({ taskKey }: { taskKey: string }) => {
  const { pinned, select } = useTracker();
  const active = pinned === taskKey;
  return <button type="button" className="task-pin" aria-pressed={active} onClick={() => select(active ? '' : taskKey)}>
    {active ? <PinOff size={16} /> : <Pin size={16} />}{active ? '取消追踪' : '追踪委托'}
  </button>;
};

export const TaskStrip = ({ home = false }: { home?: boolean }) => {
  const { current, trip, travel, show } = useTracker();
  if (!current && !trip) return null;
  const key = trip?.key ?? current!.key;
  const expiredPreview = !current && key.startsWith('preview:');
  const ready = !expiredPreview && (!current || current.ready);
  const next = home && current?.next;
  return <aside className={'task-strip' + (ready ? ' task-strip--ready' : '')} aria-label="委托追踪">
    <button type="button" className="task-strip-detail" onClick={() => show(key)}>
      {ready ? <CheckCircle2 size={18} /> : <Pin size={17} />}
      <span><b>{current?.title ?? (expiredPreview ? '本周邀请已更新' : '委托已完成')}</b>
        <small>{current?.detail ?? (expiredPreview ? '查看公告板' : '查看收藏')}</small></span>
    </button>
    <button type="button" className="task-strip-action" onClick={() => next ? travel(key, next) : show(key)}>
      {next ? <>{next.page === 'kitchen' ? '去制作' : next.page === 'adventure' ? '去探索' : next.water ? '去钓鱼' : '去收获'}<ArrowRight size={16} /></>
        : <><Undo2 size={16} />{trip ? '回委托' : '看委托'}</>}
    </button>
  </aside>;
};
