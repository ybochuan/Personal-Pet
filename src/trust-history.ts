export const trustTiers:Record<string,string>={wary:'警惕',observing:'观察',accepted:'接受',close:'亲近',attached:'黏人'}
const order=Object.keys(trustTiers)
const reasons:Record<string,string>={
  quiet_contact:'安静地在你身边待了一会儿。',
  gentle_touch:'它接受了你的轻抚。',
  feed:'它吃完了你准备的食物。',
  play:'你们一起玩了一会儿。',
  stable_three:'你们已经平静地相处了三天。',
  repair_feed:'这是它受惊后第一次安心进食。',
  sudden_motion:'快速来回的移动让它一惊。',
  rapid_poke:'接连的轻戳让它有些紧张。',
  forced_contact:'它退开后，互动还在继续。',
  severe_scare:'几次退开后，它还是有些害怕。',
  neglect:'有一阵子没一起待着了。',
}
const lower:Record<string,string>={
  sudden_motion:'来回移动让它受了惊，它想留点距离。',
  rapid_poke:'接连的轻戳让它更谨慎了。',
  forced_contact:'它退开后又被碰到，想多留一点空间。',
  severe_scare:'几次退开后仍被碰到，它变得更警惕了。',
  neglect:'有段时间没见，它需要重新熟悉你。',
}
type Recent={reason:string;from:string;to:string;bonuses?:string[]}
export function historyLine({reason,from,to,bonuses=[]}:Recent):string{
  const before=order.indexOf(from),after=order.indexOf(to)
  const changed=before>=0&&after>=0&&before!==after
  const table=changed&&after<before&&Object.hasOwn(lower,reason)?lower:reasons
  const main=Object.hasOwn(table,reason)?table[reason]:'记录了一次相处变化。'
  const extra=bonuses.filter(id=>Object.hasOwn(reasons,id)).map(id=>reasons[id]).join('')
  return main+extra+(changed?' · '+trustTiers[from]+' → '+trustTiers[to]:'')
}
