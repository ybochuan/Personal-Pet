import {cat25LimbMaterial} from './cat25-limb-material.ts'
import type {WindowFrame} from './window-choreography.ts'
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
    headYaw:inward*.35*lean,headTilt:inward*(.32-.065*settle)*lean,
    gripHigh:ease(t,144,246)*(1-ease(t,1800,2170)),
    gripLow:ease(t,264,420)*(1-ease(t,1570,1980)),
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
    // Put the reflected light just inside the shoulder. Its width follows
    // the reveal, never making a separate stroke across the face.
    ctx.globalCompositeOperation='source-atop'
    ctx.lineWidth=4
    ctx.strokeStyle='rgba(194,203,224,.18)'
    ctx.stroke()
    ctx.globalCompositeOperation='destination-over'
    ctx.lineWidth=1.65
    ctx.strokeStyle='#fff'
    ctx.stroke()
  }finally{ctx.restore()}
}

type FurColor={r:number;g:number;b:number;a:number}
type GripPalette={paws?:FurColor}
function fur(c:FurColor|undefined,fallback:string){
  return c?'rgba('+Math.round(c.r*255)+','+Math.round(c.g*255)+','+Math.round(c.b*255)+','+c.a+')':fallback
}

// The wrist is behind the edge. A single continuous cap with three rounded
// lobes rolls over it; only the two short creases separate the toes.
function curledTip(ctx:CanvasRenderingContext2D,palette:GripPalette|undefined,pressure:number,unified=false,depth=0){
  const base=fur(palette?.paws,'#fff8ed')
  const light=ctx.createRadialGradient(-3,-4,1,-2,-4,16)
  light.addColorStop(0,base)
  light.addColorStop(.48,base)
  const tint=palette?.paws
  light.addColorStop(1,tint?fur({...tint,r:tint.r*.77,g:tint.g*.75,b:tint.b*.77},base):'#c4baae')
  ctx.scale(.93+.07*pressure,1.08-.08*pressure)
  ctx.lineCap='round';ctx.lineJoin='round'
  ctx.beginPath()
  ctx.moveTo(-12.6,1)
  ctx.bezierCurveTo(-12.8,-7,-7,-10,0,-10)
  ctx.bezierCurveTo(7,-10,12.8,-6,12.6,1)
  ctx.bezierCurveTo(12.5,7.1,8.6,10.1,4.2,9)
  ctx.bezierCurveTo(1.8,11,-1.8,11,-4.2,9)
  ctx.bezierCurveTo(-8.6,10.1,-12.5,7.1,-12.6,1)
  ctx.closePath()
  ctx.fillStyle=unified?cat25LimbMaterial.sock(ctx,0,0,12.5,depth):light;ctx.fill()
  ctx.strokeStyle=unified?cat25LimbMaterial.edge:'#282329';ctx.lineWidth=1.45;ctx.stroke()
  ctx.beginPath()
  for(const s of [-1,1]){
    ctx.moveTo(s*4.2,8.7)
    ctx.quadraticCurveTo(s*5,6.4,s*3.45,4-.9*pressure)
  }
  ctx.strokeStyle='rgba(43,36,36,.72)';ctx.lineWidth=1.15;ctx.stroke()
  ctx.beginPath();ctx.moveTo(-8,-4);ctx.quadraticCurveTo(-5,-7.5,.7,-7.2)
  ctx.strokeStyle='rgba(255,255,255,.61)';ctx.lineWidth=1.5;ctx.stroke()
}

export function drawDockGrip(ctx:CanvasRenderingContext2D,pose:Pick<ReturnType<typeof headPose>,'gripHigh'|'gripLow'>,
  side:CharacterDock['side'],palette?:GripPalette,exitProgress=0,unified=false){
  const exit=1-ease(exitProgress,0,.23)
  if(exit<=0)return
  const d=side==='left'?1:-1
  // Keep the contact on the physical seam while the head moves past it.
  const seam=184-2*d-246*d*ease(exitProgress,0,1)
  ctx.save()
  try{
    ctx.setTransform(ctx.canvas.width/360,0,0,ctx.canvas.height/320,0,0)
    ctx.translate(seam,0);ctx.scale(d,1)
    for(const [y,amount] of [[90,pose.gripHigh],[165,pose.gripLow]]){
      const strength=amount*exit
      if(strength<.035)continue
      ctx.save()
      try{
        ctx.globalAlpha=ease(strength,0,.17)
        ctx.translate(-10.5+13.5*strength,y+(1-amount)*4)
        ctx.rotate(-Math.PI/2+(y===90?1:-1)*(.06+.21*(1-amount)))
        curledTip(ctx,palette,strength,unified,Number(y===165))
      }finally{ctx.restore()}
    }
  }finally{ctx.restore()}
}

// Frontmost layer over the real sill: both toe caps start on the seam, then
// the near toes settle just before the far ones. No duplicate forearm layer.
export function drawWindowTopGrip(ctx:CanvasRenderingContext2D,frame:WindowFrame,palette?:GripPalette,unified=false){
  if(!frame.stage.startsWith('top-'))return
  const cat=frame.cat
  for(const paw of [cat.leftPaw,cat.rightPaw]){
    const contact=paw===cat.leftPaw?ease(cat.lieIntensity,0,.51):ease(cat.lieIntensity,.09,.74)
    ctx.save()
    try{
      ctx.setTransform(ctx.canvas.width/360,0,0,ctx.canvas.height/320,0,0)
      ctx.translate(paw.x,paw.y+(frame.rigOffsetY??0))
      ctx.scale(.86+.14*contact,.73+.27*contact)
      curledTip(ctx,palette,Math.min(1,contact*(.75+.25*ease(cat.headOffsetY,0,13))),unified,Number(paw===cat.rightPaw))
    }finally{ctx.restore()}
  }
}
