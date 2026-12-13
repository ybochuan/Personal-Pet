import {edgeBox,type EdgeMonitor} from './edge-dock.ts'
import type {Point} from './companion-layout.ts'
import {cat25Locomotion,type Cat25Gait} from './cat25-gait.ts'

type Direction=1|-1
export type IdleRoamPlan={from:Point;to:Point;direction:Direction;artUnit:number}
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
      if(distance>=minimum)return {from,to:[Math.round(from[0]+direction*distance),from[1]],direction,
        artUnit:162*Math.min(160,Math.max(70,scale))/100*dpi/360}
    }
    return null
  }
  return null
}

export function idleRoamFrame(plan:IdleRoamPlan,elapsed:number,confirmedX?:number):IdleRoamFrame{
  const t=Number.isFinite(elapsed)?Math.max(0,elapsed):0
  const d=plan.direction
  const distance=Math.abs(plan.to[0]-plan.from[0])
  const artDistance=distance/plan.artUnit
  const cycles=Math.max(1,Math.ceil(artDistance/70))
  const groundStride=artDistance/cycles
  const atStart=.05
  if(t<turn){
    const p=t/turn,shift=ease(p/.53),rise=ease((p-.19)/.59)
    return {at:plan.from,stage:'turn',gait:{
      direction:d,phase:atStart,stride:0,settle:0,blink:0,
      gaze:d*.42*shift,lean:d*.34*shift,weight:ease((p-.23)/.77),
      bodyRise:rise,groundStride:groundStride*rise,
    }}
  }

  const along=unit((t-turn)/(walk+brake)),progress=ease(along)
  const x=Math.round(plan.from[0]+(plan.to[0]-plan.from[0])*progress)
  const measured=typeof confirmedX==='number'&&Number.isFinite(confirmedX)
    ?unit(d*(confirmedX-plan.from[0])/distance)
    :unit(d*(x-plan.from[0])/distance)
  const phase=measured>=1?atStart:(atStart+cycles*measured)%1
  const at:Point=[x,plan.from[1]]
  const finish=ease((t-turn-walk)/brake)
  const glanceAge=t-turn-walk-brake
  const waiting=glanceAge>=0&&measured<1
  const stage=t<turn+walk?'walk':glanceAge<0?'stop':glanceAge>=look?'done':'look'
  if(glanceAge<0||waiting){
    return {at,stage,gait:{direction:d,phase,stride:1,settle:0,blink:0,
      gaze:d*(.42-.13*finish),lean:d*(.34-.34*finish),weight:1,
      bodyRise:1,groundStride}}
  }

  // The final pair is down. Look from the standing pose before sitting, without
  // moving the desktop window back or starting another stride.
  const p=unit(glanceAge/look),lookPose=cat25Locomotion('look',p,d)
  const sit=ease((p-.56)/.44)
  return {at,stage,gait:{...lookPose,phase:atStart,groundStride:groundStride*(1-sit),
    gaze:d*.29*(1-ease(p/.23))+lookPose.gaze*.68,
    weight:1-sit,bodyRise:1-sit,settle:sit}}
}
