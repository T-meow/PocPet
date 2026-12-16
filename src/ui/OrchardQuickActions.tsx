import { useState } from 'react';
import { Droplets, Flower2, ShoppingBasket } from 'lucide-react';
import { gardenFertilizerItemIds, gardenTreeIds, gardenTreeSaplingItemIds } from '../core/garden';
import { orchardTargets, saplingCapacity, type OrchardBatch } from '../core/orchardBatch';
import type { GardenTreeId, PetState } from '../core/petTypes';
import { t } from '../i18n';

export const OrchardQuickActions = ({ pet, now, canAct, onBatch, onOpenShop }: {
  pet: PetState; now: number; canAct: boolean; onBatch: (action: OrchardBatch) => void; onOpenShop: () => void;
}) => {
  const [selected, setSelected] = useState<GardenTreeId>();
  const treeId = selected ?? gardenTreeIds.find(id => saplingCapacity(pet, id) > 0) ?? 'fruit_tree';
  const water = orchardTargets(pet, { kind: 'water' }, now).length;
  const feed = orchardTargets(pet, { kind: 'fertilize' }, now).length;
  const harvest = orchardTargets(pet, { kind: 'harvest' }, now).length;
  const plant = orchardTargets(pet, { kind: 'plant', treeId }, now).length;
  const empty = pet.garden.slots.filter(slot => slot.unlocked && !slot.treeId).length;
  const stock = (id: GardenTreeId) => pet.inventory[gardenTreeSaplingItemIds[id]] ?? 0;
  return <section className="community-field-quick orchard-quick" aria-label="果园快捷操作">
    <div className="community-field-quick-heading"><strong>果园批量操作</strong><span>成熟 {harvest} 棵 · 空地 {empty} 块</span></div>
    <div className="community-field-quick-actions">
        <button type="button" className="secondary-button" disabled={!canAct || !water} onClick={() => onBatch({ kind: 'water' })}><Droplets size={19} /><span>一键浇水<small>{water} 棵</small></span></button>
        <button type="button" className="secondary-button" disabled={!canAct || !feed} onClick={() => onBatch({ kind: 'fertilize' })}><Flower2 size={19} /><span>普通树施肥<small>普通肥 ×{feed}</small></span></button>
        <button type="button" className="primary-button" disabled={!canAct || !harvest} onClick={() => onBatch({ kind: 'harvest' })}><ShoppingBasket size={19} /><span>一键收获<small>{harvest} 棵</small></span></button>
    </div>
    <p className="community-field-quick-note">按树位顺序照料，普通肥库存 {pet.inventory[gardenFertilizerItemIds.normal] ?? 0} 份。点树可单独照料、使用爱心肥或营养液。</p>
    {empty > 0 && <>
      <label className="community-field-seed-choice"><span>选择树苗</span>
        <select value={treeId} onChange={event => setSelected(event.target.value as GardenTreeId)}>
          {gardenTreeIds.map(id => <option key={id} value={id}>{t(`ui.garden.trees.${id}.name`)} · 库存 {stock(id)}</option>)}
        </select>
      </label>
      <div className="community-field-quick-actions">
        <button type="button" className="primary-button" disabled={!canAct || !plant} onClick={() => onBatch({ kind: 'plant', treeId })}>栽满空地 · 树苗 ×{plant}</button>
        <button type="button" className="text-button" onClick={onOpenShop}>补充树苗</button>
      </div>
      {!plant && <p className="community-field-quick-note">{stock(treeId) ? '金苹果树已达上限' : '这款树苗用完了'}</p>}
    </>}
  </section>;
};
