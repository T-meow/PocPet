import { companionFishingCount, companionFishingHearts, fishingIntervalMs, getFishingClicks } from '../../core/fishingRules';
import { fishingCatchHearts } from '../../core/activityHearts';
import type { HelpContent } from './HelpButton';
import type { quoteFishingRations } from '../../core/fishingRations';
import { formatInteger } from '../numberFormat';

export const fishingHelp: HelpContent = {
  title: '钓鱼',
  overview: <><h3>水域与配置</h3><p>钓鱼小屋建成后开放池塘；通关溪谷风声观景台后开放上游，通关林地、海岸各自全部 8 个地标后开放对应水域，无需再交建材。已有通关记录会自动补开水域。</p><p>水域、钓竿、鱼饵、附件、同行选择、钓鱼方式、挂机时长和配餐都会随存档记住；库存不足时会提示补充。</p>
    <h3>天气与鱼群</h3><p>雨天时青背鲤鱼、赤尾溪鲃、玻璃鳗和蓝鳍鲷的权重增加 100%。大雾时麦穗鱼、溪石斑、苔背鳊鱼和青花鲭鱼的权重增加 50%。流星雨时观赏鱼的权重增加 100%。天气和鱼饵倍率相乘，普通饵保底和金冠不变。</p><p>手动按抛竿时的天气确定整轮鱼获，挂机按每条鱼上钩的时刻计算。</p>
    <h3>手动钓鱼</h3><p>抛竿后等鱼上钩，再轻点收线。普通钓竿需 {getFishingClicks(false)} 次，柔韧竿需 {getFishingClicks(true)} 次；抄网可减少一次，浮漂能缩短等待。</p><p>独自钓鱼每轮使用 1 份鱼饵，获得 1 条鱼。抛竿扣钓竿及所选附件各 1 点耐久。</p>
    <h3>伙伴同行</h3><p>手动钓鱼可花 {companionFishingHearts} 小心心随机邀请另一位可用伙伴，本轮固定。自己提供 {companionFishingCount} 份所选鱼饵，一轮收线获得 {companionFishingCount} 条鱼；鱼种、大小、金冠和普通饵保底逐条结算。没有候选时由热心邻居帮忙。</p><p>邀请费和鱼饵在成功抛竿时一次扣除，体力、饱食、等待和钓具耐久仍按一轮计算。没有限时和脱钩，关闭窗口或读档保留同行伙伴及鱼获。主动收竿不退已用鱼饵、耐久和邀请费。</p>
    <h3>挂机钓鱼</h3><p>可安排 2、4、8 小时，每 {fishingIntervalMs / 60000} 分钟收获一条鱼。需要食物、鱼饵和足够的钓竿耐久，钓获时扣钓竿耐久，离线也会结算。伙伴同行仅用于手动钓鱼。</p><p>提前返回会先吃剩余食物，吃不完分给邻居；食物和补给费不退，未用鱼饵保留待领。</p><h3>鱼饵与金冠</h3><p>普通鱼饵适合收集料理鱼，溪流鱼饵更容易遇到珍稀鱼。超过鱼类手账中的长度门槛，可永久点亮金冠；烹饪或出售不会清除记录。</p><p>钓鱼小屋建成赠送一根普通钓竿，并开放柔韧竿购买；溪流上游开放后可购买溪流鱼饵。</p></>,
  details: <><p>手动和挂机每条鱼都额外给 {fishingCatchHearts} 颗小心心，随鱼获领取。满仓时剩余鱼获和对应心心保留，退回的鱼饵不发心心。</p><p>手动和挂机共用鱼池与金冠规则。累计钓获第 1、4、7……条使用普通鱼饵时，固定遇到当前水域的基础料理鱼。</p><p>其余钓获按当前水域鱼类权重抽取；溪流鱼饵将珍稀、史诗和传说鱼的权重提高到原来的 250%，再按总权重分配概率。</p><p>金冠独立判定，概率 10%。浮漂先将基础等待缩短 2 秒，再叠加装饰效果；抄网减少一次收线，最低两次。附件仅用于手动钓鱼。</p></>,
};
export const getFishingHelp = (food?: ReturnType<typeof quoteFishingRations>): HelpContent => food ? {
  ...fishingHelp,
  overview: <>{fishingHelp.overview}<h3>本次挂机配餐</h3><p>至少 {food.minimum} 份食物、{food.nutrition} 点基础饱食，最多 {food.maximum} 份。当前 {food.count} 份、{formatInteger(food.hunger)} 点基础饱食。</p></>,
} : fishingHelp;
