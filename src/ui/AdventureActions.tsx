import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { AdventureActionPhase } from './adventureActionGate';
import type { ExplorationNavigation } from './useExplorationNavigation';

const ActionSlot = createContext<HTMLDivElement | null>(null);

// Each screen owns its controls, but they sit outside the single scrolling pane.
export const AdventureLayout = ({ screen, phase, children }: {
  screen: ExplorationNavigation['screen']; phase: AdventureActionPhase; children: ReactNode;
}) => {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  return <div className="exploration-app" data-screen={screen} data-action-phase={phase}>
    <ActionSlot.Provider value={slot}>{children}</ActionSlot.Provider>
    <div className="exploration-action-slot" ref={setSlot} />
  </div>;
};

export const AdventureActions = ({ children }: { children: ReactNode }) => {
  const slot = useContext(ActionSlot);
  return slot && createPortal(<div className="exploration-actions" role="group" aria-label="当前探险操作">{children}</div>, slot);
};
