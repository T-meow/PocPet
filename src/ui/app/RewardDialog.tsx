import { Heart, Ticket } from 'lucide-react';
import { getItemDefinition, createItemRegistry } from '../../core/pet';
import { currencyIcon, giftBoxIcon, resolveItemIcons } from '../../assets';
import { playAfterUnlock } from '../../core/audio';
import { DialogShell } from '../DialogShell';
import { formatCompactNumber } from '../numberFormat';
import { t } from '../../i18n';
import { type RewardPopupData } from './useRewardController';

type RewardPopup = RewardPopupData;
type RewardDisplayItem = { key: string; icon?: string; glyph?: 'heart' | 'ticket'; label: string; title?: string };

type Props = {
  activeRewardPopup: RewardPopup;
  itemRegistry: ReturnType<typeof createItemRegistry>;
  itemIconMap: ReturnType<typeof resolveItemIcons>;
  closeActiveReward: () => void;
};

export const RewardDialog = ({ activeRewardPopup, itemRegistry, itemIconMap, closeActiveReward }: Props) => {
  const renderRewardItems = (reward: RewardPopup) => {
    const rewardItems: RewardDisplayItem[] = [];

    if (reward.coins) {
      rewardItems.push({
        key: 'coins',
        icon: currencyIcon,
        label: t('ui.rewards.coins', { coins: formatCompactNumber(reward.coins) }),
        title: t('ui.rewards.coins', { coins: reward.coins }),
      });
    }

    if (reward.hearts) {
      rewardItems.push({
        key: 'hearts',
        glyph: 'heart',
        label: t('ui.rewards.hearts', { hearts: formatCompactNumber(reward.hearts) }),
        title: t('ui.rewards.hearts', { hearts: reward.hearts }),
      });
    }

    if (reward.gachaTickets) {
      rewardItems.push({
        key: 'gacha-tickets',
        glyph: 'ticket',
        label: t('ui.rewards.gachaTickets', { count: formatCompactNumber(reward.gachaTickets) }),
        title: t('ui.rewards.gachaTickets', { count: reward.gachaTickets }),
      });
    }

    reward.items.forEach((item, index) => {
      const displayItem = getItemDefinition(itemRegistry, item.itemId);
      rewardItems.push({
        key: `${item.itemId}:${index}`,
        icon: itemIconMap[item.itemId] ?? displayItem?.imageUrl,
        label: t('ui.rewards.item', { item: displayItem?.name ?? item.itemId, count: item.amount }),
      });
    });

    return rewardItems.map((item) => (
      <div className="reward-modal__item" key={item.key} title={item.title}>
        {item.icon
          ? <img src={item.icon} alt="" aria-hidden="true" />
          : item.glyph === 'ticket'
            ? <Ticket size={22} aria-hidden="true" />
            : <Heart size={22} aria-hidden="true" />}
        <span>{item.label}</span>
      </div>
    ));
  };
  return (
    <DialogShell className="reward-modal" labelId="reward-title" onClose={closeActiveReward} closeOnEscape={false}>
      <img key={activeRewardPopup.id} className="reward-modal__gift" src={giftBoxIcon} alt="" aria-hidden="true" />
      <div className="reward-modal__copy">
        <span>{t('ui.rewards.kicker')}</span>
        <h2 id="reward-title">{activeRewardPopup.title}</h2>
        <p>{activeRewardPopup.message}</p>
      </div>
      <div key={`items:${activeRewardPopup.id}`} className="reward-modal__items">{renderRewardItems(activeRewardPopup)}</div>
      <button
        type="button"
        className="primary-button"
        onClick={() => {
          playAfterUnlock('tap');
          closeActiveReward();
        }}
      >
        {t('ui.rewards.confirm')}
      </button>
    </DialogShell>
  );
};
