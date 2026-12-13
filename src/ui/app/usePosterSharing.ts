import { useRef, useState } from 'react';
import { defaultPetName, achievementDefinitions, type GachaResult, type YearReview } from '../../core/pet';
import { resolveItemIcons, resolvePetStatusImages } from '../../assets';
import { playSfx } from '../../core/audio';
import { type ActivePetMod } from '../../core/mod';
import { t } from '../../i18n';
import { createShareImageFileName, saveShareImage, type SaveImageFileResult } from '../../platform/saveImageFile';
import { createGachaPoster, createPetProfilePoster, createYearReviewPoster, getToyPosterQrCode, type GachaMachine } from '../../platform/sharePoster';
import type { usePetSession } from './usePetSession';
import { features } from '../../platform/edition';
import type { useNotices } from '../NoticeCenter';
import { isAlbumArtworkUnlocked } from '../albumData';

type PendingImageSave =
  | { kind: 'profile' }
  | { kind: 'year'; review: YearReview }
  | { kind: 'gacha'; machine: GachaMachine; results: GachaResult[] }
  | { kind: 'album'; fileName: string; imageUrl: string }
  | { kind: 'achievement'; cgId: string; fileName: string; imageUrl: string };

type SharingOptions = {
  petRef: ReturnType<typeof usePetSession>['petRef'];
  activeMod: ActivePetMod | null;
  setModMessage: (text: string) => void;
  petStatusImageMap: ReturnType<typeof resolvePetStatusImages>;
  itemIconMap: ReturnType<typeof resolveItemIcons>;
  notices: Pick<ReturnType<typeof useNotices>, 'notify'>;
};

export const usePosterSharing = ({ petRef, activeMod, setModMessage, petStatusImageMap, itemIconMap, notices }: SharingOptions) => {
  const [shareBusy, setShareBusy] = useState<'profile' | 'year' | 'gacha' | null>(null);
  const [yearCardSaveFeedback, setYearCardSaveFeedback] = useState('');
  const [gachaCardSaveFeedback, setGachaCardSaveFeedback] = useState('');
  const [pendingImageSave, setPendingImageSave] = useState<PendingImageSave | null>(null);
  const shareBusyRef = useRef(false);
  const pendingImageSaveRef = useRef<PendingImageSave | null>(null);
  const requestImageSave = (request: PendingImageSave) => {
    if (!features.shareCards && request.kind !== 'achievement') return;
    if (shareBusyRef.current || pendingImageSaveRef.current) return;
    if (request.kind === 'year') setYearCardSaveFeedback('');
    if (request.kind === 'gacha') setGachaCardSaveFeedback('');
    pendingImageSaveRef.current = request;
    setPendingImageSave(request);
  };

  const getPosterSavedMessage = (result: SaveImageFileResult) => {
    if (result === 'album') return t('ui.share.savedAlbum');
    if (result === 'saved') return t('ui.share.savedFile');
    if (result === 'downloaded') return t('ui.share.downloadStarted');
    return t('ui.share.saveCancelled');
  };

  const getSharePetName = () => features.shareCustomName
    ? petRef.current.name
    : activeMod?.manifest.defaultPetName ?? defaultPetName;

  const performSaveProfileCard = async () => {
    if (shareBusyRef.current) return;
    shareBusyRef.current = true;
    setShareBusy('profile');
    setModMessage(t('ui.share.cardGenerating'));
    try {
      const name = getSharePetName();
      const qrCodeDataUrl = await getToyPosterQrCode();
      const image = await createPetProfilePoster({
        pet: { ...petRef.current, name },
        petImageUrl: petStatusImageMap.content,
        qrCodeDataUrl,
      });
      const result = await saveShareImage(createShareImageFileName(`${name}-profile`), image);
      setModMessage(getPosterSavedMessage(result));
    } catch (error) {
      setModMessage(error instanceof Error ? error.message : t('ui.share.saveFailed'));
      playSfx('error');
    } finally {
      shareBusyRef.current = false;
      setShareBusy(null);
    }
  };

  const performSaveYearReviewCard = async (review: YearReview) => {
    if (shareBusyRef.current) return;
    shareBusyRef.current = true;
    setShareBusy('year');
    setModMessage(t('ui.share.cardGenerating'));
    setYearCardSaveFeedback('');
    try {
      const name = getSharePetName();
      const qrCodeDataUrl = await getToyPosterQrCode();
      const image = await createYearReviewPoster({
        petName: name,
        review,
        petImageUrl: petStatusImageMap.content,
        qrCodeDataUrl,
      });
      const result = await saveShareImage(createShareImageFileName(`${name}-${review.year}`).replace(/\.jpg$/, '.png'), image);
      const message = getPosterSavedMessage(result);
      setModMessage(message);
      setYearCardSaveFeedback(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : t('ui.share.saveFailed');
      setModMessage(message);
      setYearCardSaveFeedback(message);
      playSfx('error');
    } finally {
      shareBusyRef.current = false;
      setShareBusy(null);
    }
  };

  const performSaveGachaCard = async (machine: GachaMachine, results: readonly GachaResult[]) => {
    if (results.length === 0 || shareBusyRef.current) return;
    shareBusyRef.current = true;
    setShareBusy('gacha');
    setGachaCardSaveFeedback('');
    try {
      const qrCodeDataUrl = await getToyPosterQrCode();
      const image = await createGachaPoster({
        machine,
        results,
        itemIconMap,
        petImageUrl: petStatusImageMap.content,
        qrCodeDataUrl,
        createdAt: results[0]?.drawnAt,
      });
      const result = await saveShareImage(createShareImageFileName(`PocPet-gacha-${results.length}`), image);
      const message = getPosterSavedMessage(result);
      setModMessage(message);
      setGachaCardSaveFeedback(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : t('ui.share.saveFailed');
      setModMessage(message);
      setGachaCardSaveFeedback(message);
      playSfx('error');
    } finally {
      shareBusyRef.current = false;
      setShareBusy(null);
    }
  };

  const handleSaveProfileCard = () => requestImageSave({ kind: 'profile' });

  const handleSaveYearReviewCard = (review = petRef.current.latestYearReview) => {
    if (!review) return;
    requestImageSave({ kind: 'year', review: { ...review } });
  };

  const handleSaveGachaCard = (machine: GachaMachine, results: readonly GachaResult[]) => {
    if (results.length === 0) return;
    requestImageSave({ kind: 'gacha', machine, results: [...results] });
  };

  const handleCancelImageSave = () => {
    if (!pendingImageSaveRef.current) return;
    pendingImageSaveRef.current = null;
    setPendingImageSave(null);
  };

  const handleConfirmImageSave = () => {
    const request = pendingImageSaveRef.current;
    if (!request) return;
    pendingImageSaveRef.current = null;
    setPendingImageSave(null);
    if (request.kind === 'album' || request.kind === 'achievement') {
      if (request.kind === 'achievement' && !achievementDefinitions.some((entry) => entry.reward.cgId === request.cgId && isAlbumArtworkUnlocked(petRef.current, entry))) return;
      shareBusyRef.current = true;
      void saveShareImage(request.fileName, request.imageUrl).then((result) => notices.notify(getPosterSavedMessage(result), result === 'cancelled' ? 'info' : 'success')).catch((error) => notices.notify(error instanceof Error ? error.message : t('ui.share.saveFailed'), 'error')).finally(() => { shareBusyRef.current = false; });
      return;
    }
    if (request.kind === 'profile') {
      void performSaveProfileCard();
      return;
    }
    if (request.kind === 'year') {
      void performSaveYearReviewCard(request.review);
      return;
    }
    void performSaveGachaCard(request.machine, request.results);
  };

  return {
    pendingImageSave, requestImageSave, handleCancelImageSave, handleConfirmImageSave, shareBusy,
    getSharePetName, handleSaveProfileCard, handleSaveYearReviewCard, handleSaveGachaCard,
    yearCardSaveFeedback, gachaCardSaveFeedback, setGachaCardSaveFeedback,
  };
};
