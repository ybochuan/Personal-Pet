import type {WindowFrame} from './window-choreography.ts'

export type WindowEdgeCue={
  kind:'yield'|'perch'|'release'|'notice'|'top'
  side:'left'|'right'
  contact?:{u:number;v:number}
  strength?:'soft'|'firm'
  /** For a cancelled perch, sample its last pose instead of assuming full extension. */
  fromAgeMs?:number
}

const lengths={yield:1120,perch:1450,release:300}
function ease(t:number,a:number,b:number){
  const x=Math.max(0,Math.min(1,(t-a)/(b-a)))
  return x*x*(3-2*x)
}

// Contact is relative to the artwork, not to the transparent window. Do not
// clamp an unreachable point to a line that isn't actually there.
function reachable({contact,side}:WindowEdgeCue){
  if(!contact||!Number.isFinite(contact.u)||!Number.isFinite(contact.v))return null
  const x=contact.u*360,y=contact.v*320
  const distance=(x-184)*(side==='left'?-1:1)
  return distance>=38&&distance<=90&&y>=172&&y<=235?{x,y}:null
}

export function windowEdgeDurationMs(cue:WindowEdgeCue){
  if(cue.kind==='notice')return 730
  if(cue.kind==='top')return cue.contact&&cue.contact.v>=225/320&&cue.contact.v<=272/320?Infinity:0
  if(cue.kind==='yield')return lengths.yield
  if(reachable(cue))return lengths[cue.kind]
  return cue.kind==='perch'?lengths.yield:0
}

/** A finite, render-only layer. Pin the far paw in rig space while the chest shifts. */
export function windowEdgeFrame(cue:WindowEdgeCue,ageMs:number,reduced=false):WindowFrame|null{
  const duration=windowEdgeDurationMs(cue)
  if(!Number.isFinite(ageMs)||ageMs<0||ageMs>=duration)return null
  const dir=cue.side==='right'?1:-1
  if(cue.kind==='release'){
    if(reduced)return null
    const last=windowEdgeFrame({...cue,kind:'perch'},cue.fromAgeMs??740)
    if(!last)return null
    const paw=dir>0?last.cat.rightPaw:last.cat.leftPaw
    const home=ease(ageMs,0,208)
    const lift=Math.min(9,Math.abs(paw.x-184-dir*20)*.3)
    paw.x+=(184+dir*20-paw.x)*home
    paw.y+=(235-paw.y)*home-lift*4*home*(1-home)
    // The renderer blends numbers, not active flags. Let it redraw the seated
    // legs as soon as the paw is home and the shoulder is within a pixel.
    if(ageMs>=240)last.cat.leftPawActive=last.cat.rightPawActive=false
    return {cat:last.cat,prop:null,stage:'release',weight:last.weight*(1-ease(ageMs,52,duration))}
  }

  const point=cue.kind==='perch'?reachable(cue):null
  const t=reduced?(point?740:430):ageMs
  const pulse=(a:number,b:number,c:number,d:number)=>ease(t,a,b)*(1-ease(t,c,d))
  const cat:WindowFrame['cat']={
    bodyShiftX:0,bodyTilt:0,headYaw:0,headPitch:0,headTilt:0,headOffsetY:0,eyeGazeX:0,eyeGazeY:0,
    blinkProgress:0,pupilScale:1,earFold:0,earTwitch:0,tailFlickX:0,tailFlickY:0,lieIntensity:0,sleepiness:0,
    leftPaw:{x:164,y:235},rightPaw:{x:204,y:235},leftPawActive:false,rightPawActive:false,
  }
  const near=dir>0?cat.rightPaw:cat.leftPaw
  const look=pulse(0,110,duration-275,duration-65)
  let stage:string
  if(cue.kind==='top'&&cue.contact){
    const settle=reduced?1:ease(ageMs,30,490)
    const blinkAt=reduced?0:ageMs%5100
    const blink=ease(blinkAt,2390,2480)*(1-ease(blinkAt,2510,2730))
    const y=cue.contact.v*320,rigOffsetY=(y-248)*settle
    cat.lieIntensity=.76*settle
    cat.headPitch=.24*settle-.14*blink
    cat.headOffsetY=3*settle
    cat.eyeGazeY=.48*(1-settle)+.14
    cat.earTwitch=reduced?0:2.2*ease(ageMs,90,150)*(1-ease(ageMs,190,360))
    cat.blinkProgress=blink
    cat.tailFlickY=reduced?0:3*Math.sin(ageMs/530)*settle
    const x=cue.contact.u*360
    cat.leftPaw={x:164+(x-22-164)*settle,y:235+(y-235)*(reduced?1:ease(ageMs,62,352))-rigOffsetY}
    cat.rightPaw={x:204+(x+22-204)*settle,y:235+(y-235)*(reduced?1:ease(ageMs,122,424))-rigOffsetY}
    cat.leftPawActive=cat.rightPawActive=true
    return {cat,stage:settle<1?'top-settle':'top-rest',prop:null,rigOffsetY,weight:reduced?1:ease(ageMs,0,100)}
  }
  if(cue.kind==='notice'){
    const notice=pulse(0,140,440,730)
    cat.earTwitch=dir*4*pulse(5,95,180,400)
    cat.eyeGazeX=dir*.85*notice
    cat.headYaw=dir*.44*notice
    cat.headTilt=dir*.11*notice
    return {cat,stage:'notice',prop:null,weight:1}
  }
  if(!point){
    // Fold the wrist against the chest before leaning away. The small second
    // look goes towards the edge, without putting the paw back in its path.
    const tuck=pulse(92,235,730,985),back=pulse(190,435,560,865)
    const check=pulse(550,795,840,1030)
    const shift=cue.strength==='firm'?16:9
    stage=t<92?'notice':t<190?'tuck':t<550?'yield':t<865?'check':'return'
    near.x-=dir*12*tuck
    near.y-=32*tuck+5*pulse(115,219,250,380)
    cat.eyeGazeX=dir*(.95*look-.18*check)
    cat.eyeGazeY=.14*back-.19*check
    cat.pupilScale+=.24*pulse(14,118,330,725)
    cat.headYaw=dir*(.58*look-.28*back+.23*check)
    cat.headPitch=.24*back-.13*check
    cat.headTilt=dir*(-.21*back+.19*check)
    cat.headOffsetY=9*back-5*check
    cat.bodyShiftX=reduced?0:-dir*shift*back
    cat.bodyTilt=-dir*.112*back
    cat.earFold=.49*back
    cat.earTwitch=2.5*pulse(555,650,660,797)
    cat.tailFlickX=dir*(13*back-10*check)
  }else{
    // Lift before extending. Keep the pad fixed on the line through the head
    // turn, then unhook the wrist while the eyes still follow the contact.
    const curl=pulse(148,280,287,500)
    const reach=pulse(245,515,1030,1280)
    const lean=pulse(213,530,1100,1360)
    const peek=pulse(505,733,822,1080)
    const aim=(point.y-166)/96
    stage=t<148?'notice':t<515?'reach':t<1030?'perch':t<1280?'release':'return'
    near.x+=(point.x-near.x)*reach-dir*5*curl
    near.y+=(point.y-near.y)*reach-18*curl-9*pulse(1030,1120,1125,1280)
    cat.eyeGazeX=dir*(.91*look-.23*peek)
    cat.eyeGazeY=aim*look-(aim+.34)*peek
    cat.headYaw=dir*(.52*pulse(67,278,1130,1360)+.26*peek)
    cat.headPitch=aim*.55*lean-.34*peek
    cat.headTilt=dir*(.095*lean+.15*peek)
    cat.headOffsetY=3*curl-6*peek
    cat.bodyShiftX=reduced?0:dir*8*lean
    cat.bodyTilt=dir*.08*lean
    cat.earTwitch=2.4*pulse(425,525,545,665)
    cat.pupilScale+=.15*look
    cat.tailFlickX=-dir*13*lean
    cat.tailFlickY=12*lean
  }
  cat.leftPawActive=cat.bodyShiftX!==0||cat.leftPaw.x!==164||cat.leftPaw.y!==235
  cat.rightPawActive=cat.bodyShiftX!==0||cat.rightPaw.x!==204||cat.rightPaw.y!==235
  return {cat,stage,prop:null,weight:reduced?1:pulse(0,85,duration-125,duration)}
}
