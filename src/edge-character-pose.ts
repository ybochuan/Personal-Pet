import type {EdgeDock} from './edge-dock.ts'

export type CharacterDock=Pick<EdgeDock,'side'|'phase'>

function ease(t:number,from:number,to:number){
  const v=Math.max(0,Math.min(1,(t-from)/(to-from)))
  return v*v*(3-2*v)
}

function headPose(dock:CharacterDock,ms:number,reduced:boolean){
  const inward=dock.side==='left'?1:-1
  const clock=Number.isFinite(ms)?Math.max(0,ms)%11600:0
  // Hover invites an immediate look. Staying over the button doesn't pin
  // the cat open: after a short hold it hides and waits before trying again.
  const t=reduced?(dock.phase==='peek'?820:0):clock-(dock.phase==='peek'?0:4050)
  const listen=ease(t,0,93)*(1-ease(t,1870,2280))
  const look=ease(t,117,247)*(1-ease(t,1760,2170))
  const lean=ease(t,228,650)*(1-ease(t,1510,2120))
  const settle=ease(t,650,900)
  const twitch=3.4*listen*(1-ease(t,99,218))-.68*ease(t,160,230)*(1-ease(t,230,322))
  const blink=(at:number)=>ease(clock,at-91,at)*(1-ease(clock,at+41,at+172))
  return {
    earFold:.24*(1-listen),earTwitch:twitch,
    eyeGazeX:inward*(.9*look-.28*lean),eyeGazeY:-.16*look,
    pupilScale:1+.25*look-.16*settle*lean,
    headYaw:inward*.35*lean,headTilt:inward*(.21-.07*settle)*lean,
    headPitch:-.16*lean,headOffsetY:(-4.2+1.4*settle)*lean,
    // Shift the head and shoulder together; the hit target and OS window stay still.
    bodyShiftX:inward*32*lean,
    blinkProgress:reduced?0:Math.max(blink(2200),blink(5250),blink(9540)),
  }
}

export function edgeCharacterPose(dock:CharacterDock|null|undefined,elapsedMs:number,reduced=false,
  from?:ReturnType<typeof headPose>|null){
  if(!dock)return null
  const next=headPose(dock,elapsedMs,reduced)
  if(!from||reduced||!Number.isFinite(elapsedMs))return next
  // Switching hover mid-peek should not teleport the face to the midline.
  if(elapsedMs<=0)return {...from}
  const blend=ease(elapsedMs,0,dock.phase==='peek'?(Math.abs(from.bodyShiftX)>2?540:65):365)
  if(blend<1)for(const k of Object.keys(next) as (keyof typeof next)[]){
    next[k]=from[k]+(next[k]-from[k])*blend
  }
  return next
}

export function dockReveal(pose:{bodyShiftX:number}){
  const lean=ease(Math.abs(pose.bodyShiftX),0,32)
  return {shoulder:49+12*lean,bridge:9+13*lean}
}

// Leave a continuous shoulder attached to the original silhouette on the
// outside of the cheek. Only the display edge crops the outer side. Keep the
// inner side rounded and never expose the belly or the other foreleg.
export function maskDockPeek(ctx:CanvasRenderingContext2D,head:{x:number;y:number}|undefined,
  pose:{headTilt:number;bodyShiftX:number},side:CharacterDock['side'],exitProgress=0):void{
  if(exitProgress>=.5)return
  const x=head?.x??184,y=head?.y??126
  const reveal=dockReveal(pose)
  const open=ease(exitProgress,.10,.47)
  const shoulder=reveal.shoulder+open*320,bridge=reveal.bridge+open*230
  const jaw=39+open*315, extent=67+open*340
  ctx.save()
  try{
    ctx.setTransform(ctx.canvas.width/360,0,0,ctx.canvas.height/320,0,0)
    ctx.translate(x,y)
    ctx.rotate(pose.headTilt)
    ctx.scale(side==='left'?1:-1,1)
    ctx.globalCompositeOperation='destination-in'
    ctx.beginPath()
    ctx.moveTo(-extent,-88-open*240)
    ctx.lineTo(extent,-88-open*240)
    ctx.lineTo(extent,4)
    ctx.bezierCurveTo(64+open*300,20,42+open*290,jaw-2,28+open*270,jaw)
    ctx.bezierCurveTo(22+open*260,jaw+1,bridge+6,jaw+5,bridge,jaw+12)
    ctx.bezierCurveTo(bridge-6,shoulder-4,-19,shoulder+5,-43-open*200,shoulder+9)
    ctx.lineTo(-extent,shoulder+2)
    ctx.closePath()
    ctx.fillStyle='#fff'
    ctx.fill()
    // Keep the small light outline only along the shoulder contour, not a
    // white cut line separating the head from the body.
    if(exitProgress>0)return
    ctx.globalCompositeOperation='destination-over'
    ctx.beginPath()
    ctx.moveTo(27,39)
    ctx.bezierCurveTo(22,40,bridge+6,44,bridge,51)
    ctx.bezierCurveTo(bridge-6,shoulder-4,-19,shoulder+5,-43-open*200,shoulder+9)
    ctx.lineWidth=1.65
    ctx.strokeStyle='#fff'
    ctx.stroke()
  }finally{ctx.restore()}
}
