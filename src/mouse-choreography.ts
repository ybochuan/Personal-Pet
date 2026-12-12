import {mousePropMs} from './ambient-pet-props.ts'

type Button = {down:number;up:number}
export type MouseBeat = {
  start:number; at:number; x:number; y:number; buttons:number
  left:Button; right:Button
  perch?:{at:number;x:number;y:number}
}
type Point = {x:number;y:number}
const clamp=(n:number)=>Math.min(1,Math.max(0,n))
function ease(n:number){
  const v=clamp(n)
  return v*v*(3-2*v)
}

// Only the newest local pointer pose is needed. Never forward a trajectory to
// another window, keep screen coordinates, or synthesize clicks.
export function mouseBeat(prev:MouseBeat|undefined,x:number,y:number,buttons:number,at:number):MouseBeat{
  const edge=(old:Button|undefined,mask:number):Button=>{
    const held=!!((prev?.buttons??0)&mask)
    if(!held&&(buttons&mask))return {down:at,up:Infinity}
    if(held&&!(buttons&mask)&&old)return {...old,up:at}
    return old??{down:-Infinity,up:-Infinity}
  }
  const inside=Math.abs(x)<=.78&&Math.abs(y)<=.72
  const old=prev?.perch
  const same=old&&at-(prev?.at??0)<mousePropMs&&Math.hypot(x-old.x,y-old.y)<=.14
  // A single anchor, not a pointer trajectory; resetting motion restarts the dwell.
  const perch=inside&&!(buttons&3)?(same?old:{at,x,y}):undefined
  return {start:prev?.start??at,at,x:Math.max(-1,Math.min(1,x)),y:Math.max(-1,Math.min(1,y)),
    buttons:buttons&3,left:edge(prev?.left,1),right:edge(prev?.right,2),perch}
}

function press(b:Button,now:number,still:boolean){
  if(!Number.isFinite(b.down))return {depth:0,lift:0}
  if(still)return {depth:Number(b.up===Infinity),lift:0}
  // Retain short taps long enough to read even on the 12 fps eco clock.
  const since=now-Math.max(b.up,b.down+134)
  return {depth:ease((now-b.down)/50)*(1-ease(since/93)),
    lift:since>0&&since<220?Math.sin(Math.PI*since/220)*2.45:0}
}

export function animateMouse(sample:MouseBeat,now:number,dt:number,still:boolean,
  base:Point,rest:Point,previous:Point){
  const age=sample.buttons?0:Math.max(0,now-sample.at)
  const l=press(sample.left,now,still), r=press(sample.right,now,still)
  const depth=Math.max(l.depth,r.depth)
  const easeIn=still?1:ease((now-sample.start-28)/172)
  const reach=still?1:Math.max(easeIn,depth)*(1-ease((age-(mousePropMs-580))/265))
  const fade=still?1:ease((now-sample.start)/95)*(1-ease((age-(mousePropMs-260))/260))
  // A little inertia without integrating position or changing canvas scale.
  const amount=still?1:1-Math.exp(-dt/.115)
  const x=previous.x+(sample.x*14-previous.x)*amount
  const y=previous.y+(sample.y*8-previous.y)*amount
  const tipX=base.x+x+3.9*(r.depth-l.depth)
  const tipY=base.y+y-11+6.5*depth-Math.max(l.lift,r.lift)
  const dwell=now-(sample.perch?.at??now)
  const sniff=!!sample.perch&&dwell>=620&&age<mousePropMs-380&&!depth
  const glance=sniff?ease((dwell-620)/95)*(1-ease((age-700)/370)):0
  const earBeat=sniff&&dwell<830?Math.sin(Math.PI*(dwell-620)/210):0
  const attention=age>=mousePropMs?'rest':(r.depth>.02?'startled':(l.depth>.02?'tap':(sniff?'sniff':'watch')))
  const side=sample.x<0?-1:1
  return {
    attention,
    headNod:still?0:(2.4*l.depth-4.8*r.depth+3.6*glance),
    earTwitch:still?0:side*(1.6*r.depth+1.3*earBeat),
    pupilBoost:still?0:.18*glance,
    mouseOffsetX:x,mouseOffsetY:y,mouseOpacity:fade,
    mousePress:depth,mousePressLeft:l.depth,mousePressRight:r.depth,
    leftPawActive:reach>.04,
    leftPaw:{x:rest.x+(tipX-rest.x)*reach,y:rest.y+(tipY-rest.y)*reach-8*Math.sin(Math.PI*reach)}
  }
}
