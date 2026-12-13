import {festivalAFrame} from './occasion-festivals-a'
import {festivalBFrame} from './occasion-festivals-b'
import {anniversaryFrame} from './occasion-anniversaries'
import {taskFrame} from './occasion-tasks'

export type OccasionPhase = 'day'|'7d'|'3d'|'1d'
export type OccasionSource = 'preview'|'live'|'task'
export type OccasionCue = {id:string; phase:OccasionPhase; key:string}
export type OccasionScene = OccasionCue & {started:number; source:OccasionSource}
export type OccasionPose = Readonly<Record<string,number|boolean|{x:number;y:number}>>
export type OccasionFrame = {ms:number; pose:OccasionPose; paint:(ctx:CanvasRenderingContext2D,layer:'behind'|'front')=>void}

export function findOccasionFrame(id:string, elapsedMs:number, phase:OccasionPhase, reduced:boolean, interactionMs?:number):OccasionFrame|undefined {
  if (!Number.isFinite(elapsedMs)) return undefined
  const t=Math.max(0,elapsedMs)
  return festivalAFrame(id,t,phase,reduced)??festivalBFrame(id,t,phase,reduced)
    ??anniversaryFrame(id,t,phase,reduced,interactionMs)??taskFrame(id,t,phase,reduced)
}

export function quietOccasion(id:string) {
  return ['holiday-qingming','holiday-ghost','anniversary-memorial','anniversary-quiet'].includes(id)
}
