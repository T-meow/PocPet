import { useTaskTracking } from '../tasks/TaskTracking';
import type { WaterId } from '../../core/communityTypes';
import { useState } from 'react';
import { type PetState } from '../../core/pet';
import { type CommunityPlace, type CommunityTab } from '../CommunityPage';
import { type OutpostRequest } from '../outpostNavigation';
import type { useAppNavigation } from './useAppNavigation';
import type { RecipeId } from '../../core/companionActivityTypes';

type TaskOptions = Pick<ReturnType<typeof useAppNavigation>, 'activePage' | 'setActivePage'> & {
  pet: PetState;
  setCommunityTab: (tab: CommunityTab) => void;
  setCommunityPlace: (place: CommunityPlace | null) => void;
  setMuseumReturnPage: (page: 'home' | 'commonDreams') => void;
  handleOpenOutpost: (request: OutpostRequest) => void;
  openKitchenFromLink: (recipe?: RecipeId) => void;
  setQuantity: (amount: number) => void;
};

export const useTaskNavigation = ({
  pet, activePage, setActivePage, setCommunityTab, setCommunityPlace, setMuseumReturnPage,
  handleOpenOutpost, openKitchenFromLink, setQuantity,
}: TaskOptions) => {
  const [taskWater, setTaskWater] = useState<WaterId>();
  const [taskVisit, setTaskVisit] = useState(0);
  const tracker = useTaskTracking(pet, activePage, {
    open: target => {
      if (target.page === 'kitchen') {
        if (activePage === 'community') setCommunityPlace(null);
        openKitchenFromLink(target.recipe);
        setQuantity(Math.max(1, target.quantity));
      } else if (target.page === 'adventure') {
        handleOpenOutpost(target.request);
      } else {
        setTaskWater(target.water);
        setCommunityTab(target.water ? 'fishing' : 'village');
        setCommunityPlace(target.place);
        setActivePage('community');
      }
    },
    show: key => {
      setTaskVisit(n => n + 1);
      setTaskWater(undefined);
      if (key.startsWith('museum:')) {
        if (activePage === 'home') setMuseumReturnPage('home');
        setActivePage('museum');
      } else {
        setCommunityTab('village');
        setCommunityPlace('board');
        setActivePage('community');
      }
    },
  });
  return { taskWater, setTaskWater, taskVisit, tracker };
};
