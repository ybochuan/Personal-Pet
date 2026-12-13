import type {EdgeDock} from './edge-dock.ts'

export type CharacterDock=Pick<EdgeDock,'side'|'phase'>

function ease(t:number,from:number,to:number){
  const v=Math.max(0,Math.min(1,(t-from)/(to-from)))
  return v*v*(3-2*v)
}

// Elapsed since the phase changed. Only override the face on this frame;
// the layout owns the slide, hit area and visible portion of the artwork.
export function edgeCharacterPose(dock:CharacterDock|null|undefined,elapsedMs:number,reduced=false){
  if(!dock)return null
  const inward=dock.side==='left'?1:-1
  const t=dock.phase==='parked'?0:reduced?680:elapsedMs
  const listen=ease(t,0,93)
  const look=ease(t,117,247)
  const lean=ease(t,228,431)
  const relax=ease(t,444,680)
  return {
    // The rig already mirrors earTwitch on the second ear.
    earFold:.24*(1-listen),earTwitch:3.4*listen*(1-ease(t,99,218))-.68*ease(t,160,230)*(1-ease(t,230,322)),
    eyeGazeX:inward*(.9*look-.28*lean),eyeGazeY:-.16*look,
    pupilScale:1+.25*look-.16*relax,
    headYaw:inward*.35*lean,headTilt:inward*(.21*lean-.07*relax),
    headPitch:-.16*lean,headOffsetY:-4.2*lean+1.4*relax,
  }
}

// Keep the visible paw outside the dark silhouette until the head comes out.
// The hidden paw and the layout's slide and hit area stay untouched.
type PawLayer=Record<string,boolean|{x:number;y:number}>
export function edgePawPose(dock:CharacterDock|null|undefined,elapsedMs:number,reduced=false):PawLayer|null{
  if(!dock)return null
  const t=reduced?680:elapsedMs
  const peek=dock.phase==='peek'
  const brace=peek?1-ease(t,412,670):ease(t,0,154)
  const stretch=peek?ease(t,165,370)*(1-ease(t,400,645)):0
  const inward=dock.side==='left'?1:-1
  const paw={x:184+inward*(20+33*brace+15*stretch),y:235-40*brace-9*stretch}
  return inward>0?{rightPaw:paw,rightPawActive:brace>0}:{leftPaw:paw,leftPawActive:brace>0}
}
