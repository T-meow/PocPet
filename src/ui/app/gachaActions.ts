import {
  claimGoldenAppleGachaStarterGift,
  drawGoldenAppleHeartGacha,
  drawGoldenAppleGacha,
  drawGoldenAppleOnlyGacha,
  exchangeHeartsForSpecialGachaTickets,
  type GachaPaymentMethod,
  type GoldenAppleGachaDrawOutcome,
  type GoldenAppleOnlyPaymentMethod,
  type SpecialGachaTicketExchangeOutcome,
} from '../../core/pet';
import type { usePetSession } from './usePetSession';

export const gachaActions = ({ petRef, saveAction, commitPet }:
  Pick<ReturnType<typeof usePetSession>, 'petRef' | 'saveAction' | 'commitPet'>) => {
  const handleGachaDraw = (payment: GachaPaymentMethod, count: 1 | 10): GoldenAppleGachaDrawOutcome => {
    const outcome = drawGoldenAppleGacha(petRef.current, payment, count, Date.now());
    if (outcome.error) return outcome;
    const settled = saveAction(commitPet(outcome.pet));
    return settled ? { ...outcome, pet: settled } : { pet: petRef.current, results: [], error: 'save_failed' };
  };

  const handleHeartGachaDraw = (count: 1 | 10): GoldenAppleGachaDrawOutcome => {
    const outcome = drawGoldenAppleHeartGacha(petRef.current, count, Date.now());
    if (outcome.error) return outcome;
    const settled = saveAction(commitPet(outcome.pet));
    return settled ? { ...outcome, pet: settled } : { pet: petRef.current, results: [], error: 'save_failed' };
  };

  const handleClaimGachaStarterGift = () => {
    const outcome = claimGoldenAppleGachaStarterGift(petRef.current);
    if (!outcome.claimed) return false;
    return Boolean(saveAction(commitPet(outcome.pet), 'action'));
  };

  const handleGoldenOnlyGachaDraw = (payment: GoldenAppleOnlyPaymentMethod, count: 1 | 10): GoldenAppleGachaDrawOutcome => {
    const outcome = drawGoldenAppleOnlyGacha(petRef.current, payment, count);
    if (outcome.error) return outcome;
    const settled = saveAction(commitPet(outcome.pet));
    return settled ? { ...outcome, pet: settled } : { pet: petRef.current, results: [], error: 'save_failed' };
  };

  const handleExchangeSpecialGachaTickets = (count: number): SpecialGachaTicketExchangeOutcome => {
    const outcome = exchangeHeartsForSpecialGachaTickets(petRef.current, count);
    if (outcome.error) return outcome;
    const settled = saveAction(commitPet(outcome.pet));
    return settled ? { ...outcome, pet: settled } : { pet: petRef.current, tickets: 0, error: 'save_failed' };
  };

  return { handleGachaDraw, handleHeartGachaDraw, handleClaimGachaStarterGift, handleGoldenOnlyGachaDraw, handleExchangeSpecialGachaTickets };
};
