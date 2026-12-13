// Visual rehearsal only; desktop motion originates from its existing user actions.
export const cat25Examples=[
  {mode:'walk',label:'四足行走',ms:1450},
  {mode:'turn',label:'转身回望',ms:1220},
  {mode:'stop',label:'减速停步',ms:1320},
  {mode:'look',label:'左右张望',ms:1500},
] as const
export type Cat25Example=typeof cat25Examples[number]
export type Cat25Preview={mode:Cat25Example['mode'];started:number;duration:number;direction:1|-1}
