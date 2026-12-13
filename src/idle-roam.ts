import {edgeBox,type EdgeMonitor} from './edge-dock.ts'
import type {Point} from './companion-layout.ts'
import {cat25Locomotion,type Cat25Gait} from './cat25-gait.ts'

type Direction=1|-1
export type IdleRoamPlan={from:Point;to:Point;direction:Direction}
export type IdleRoamFrame={at:Point;stage:'turn'|'walk'|'stop'|'look'|'done';gait:Cat25Gait}
const turn=460, walk=1000, brake=440, look=1100
export const idleRoamMs=turn+walk+brake+look
const unit=(v:number)=>Math.max(0,Math.min(1,v))
const ease=(v:number)=>{const t=unit(v);return t*t*(3-2*t)}

export function planIdleRoam(from:Point,monitors:readonly EdgeMonitor[],scale:number,dpi:number,prefer:Direction):IdleRoamPlan|null{
  if(![...from,scale,dpi].every(Number.isFinite)||dpi<=0)return null
  const box=edgeBox(from,dpi,scale)
  for(const m of monitors){
    const {work,bounds}=m
    if(Math.abs(m.dpi-dpi)>.01||work.x<bounds.x||work.y<bounds.y||
      work.x+work.w>bounds.x+bounds.w||work.y+work.h>bounds.y+bounds.h)continue
    const right=work.x+work.w-box.w,bottom=work.y+work.h-box.h
    if(!(from[0]>=work.x&&from[0]<=right&&from[1]>=work.y&&from[1]<=bottom))continue
    const margin=Math.round(14*dpi),limit=Math.round(88*dpi*scale/100),minimum=Math.round(34*dpi*scale/100)
    for(const direction of [prefer,-prefer] as Direction[]){
      const room=direction===1?right-margin-from[0]:from[0]-work.x-margin
      const distance=Math.min(room,limit)
      if(distance>=minimum)return {from,to:[Math.round(from[0]+direction*distance),from[1]],direction}
    }
    return null
  }
  return null
}

export function idleRoamFrame(plan:IdleRoamPlan,elapsed:number):IdleRoamFrame{
  const t=Number.isFinite(elapsed)?Math.max(0,elapsed):0
  const d=plan.direction
  if(t<turn){
    const p=t/turn
    const gait=cat25Locomotion('turn',.46+.45*p,d===1?-1:1)
    return {at:plan.from,stage:'turn',gait:{...gait,weight:ease(p)*gait.weight}}
  }
  if(t<turn+walk+brake){
    const along=unit((t-turn)/(walk+brake)),progress=ease(along)
    const stopping=t>=turn+walk
    const finish=ease((t-turn-walk)/brake)
    return {at:[Math.round(plan.from[0]+(plan.to[0]-plan.from[0])*progress),plan.from[1]],
      stage:stopping?'stop':'walk',
      gait:{direction:d,phase:(.05+2*progress)%1,stride:ease(along/.16)*(1-finish),
        settle:finish,blink:0,gaze:d*.68*(1-finish),lean:d*.38*(1-finish),
        weight:1-finish}}
  }
  const p=(t-turn-walk-brake)/look
  return {at:plan.to,stage:p>=1?'done':'look',gait:cat25Locomotion('look',p,d)}
}
