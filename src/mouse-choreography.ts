import {mousePropMs} from './ambient-pet-props.ts'

type Button = {down:number;up:number}
export type MouseBeat = {
  start:number; at:number; x:number; y:number; buttons:number
  left:Button; right:Button
  perch?:{at:number;x:number;y:number}
  wheel?:{at:number;direction:number}
}
type Point = {x:number;y:number}
const clamp=(n:number)=>Math.min(1,Math.max(0,n))
function ease(n:number){
  const v=clamp(n)
  return v*v*(3-2*v)
}
function pulse(t:number,start:number,peak:number,hold:number,end:number){
  return ease((t-start)/(peak-start))*(1-ease((t-hold)/(end-hold)))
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

// The host sends only quantized directions, held/pressed bits, and wheel direction.
export function globalMouseBeat(prev:MouseBeat|undefined,raw:unknown,now:number):MouseBeat|undefined{
  if(!Array.isArray(raw)||raw.length!==5||!Number.isFinite(now))return
  const [x,y,held,pressed,wheel]=raw
  const bounded=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max
  if(!bounded(x,-8,8)||!bounded(y,-8,8)||!bounded(held,0,3)||!bounded(pressed,0,3)||!bounded(wheel,-1,1))return
  const release=pressed&~held
  const contact=mouseBeat(prev,x/8,y/8,held|pressed,now)
  const sample=release?mouseBeat(contact,x/8,y/8,held,now):contact
  sample.perch=undefined // A far pointer is never treated as hovering over the cat.
  sample.wheel=wheel?{at:now,direction:wheel}:prev?.wheel&&now-prev.wheel.at<360?prev.wheel:undefined
  return sample
}

const hoverReach=(elapsed:number)=>ease((elapsed-28)/172)
function press(b:Button,start:number,now:number,still:boolean){
  if(!Number.isFinite(b.down))return {reach:0,depth:0,lift:0}
  if(still)return {reach:1,depth:Number(b.up===Infinity),lift:0}
  // Reach the shell first, then keep the key down for a full 12 fps frame.
  const travel=44*(1-hoverReach(b.down-start))
  const contact=b.down+travel
  const release=now-Math.max(b.up,contact+128)
  return {reach:travel?ease((now-b.down)/travel):1,depth:ease((now-contact)/36)*(1-ease(release/80)),
    lift:3.8*pulse(release,34,104,104,222)}
}

export function animateMouse(sample:MouseBeat,now:number,dt:number,still:boolean,
  base:Point,rest:Point,previous:Point){
  const age=sample.buttons?0:Math.max(0,now-sample.at)
  const l=press(sample.left,sample.start,now,still), r=press(sample.right,sample.start,now,still)
  const depth=Math.max(l.depth,r.depth)
  const wheel=sample.wheel ? sample.wheel.direction*pulse(now-sample.wheel.at,0,110,150,355) : 0
  const easeIn=hoverReach(now-sample.start)
  const reach=still?1:Math.max(easeIn,l.reach,r.reach)*(1-ease((age-(mousePropMs-580))/265))
  const fade=still?1:ease((now-sample.start)/95)*(1-ease((age-(mousePropMs-260))/260))
  // A little inertia without integrating position or changing canvas scale.
  const amount=still?1:1-Math.exp(-dt/.115)
  const x=previous.x+(sample.x*14-previous.x)*amount
  const y=previous.y+(sample.y*8-previous.y)*amount
  const tipX=base.x+x+3.9*(r.depth-l.depth)
  const lift=Math.max(l.lift,r.lift)*(1-depth)
  const tipY=base.y+y-11+6.5*depth-lift
  // The perch anchors one listening ear and one nose dip, even across jitter.
  const dwell=now-(sample.perch?.at??now)
  const sniff=!still&&!!sample.perch&&dwell>=620&&age<mousePropMs-380&&!depth
  const glance=sniff?ease((dwell-690)/92)*(1-ease((age-875)/195)):0
  const nose=glance*(1.6*ease((dwell-745)/111)+2.7*pulse(dwell,745,843,875,1000))
  const earBeat=sniff?pulse(dwell,620,705,730,830):0
  // A button can stay depressed through a drag. Only its down edge startles.
  const rightTime=now-sample.right.down
  const flinch=pulse(rightTime,22,82,119,315)
  const ears=1.6*pulse(rightTime,0,55,90,210)+1.3*earBeat
  const attention=age>=mousePropMs?'rest':(!still&&flinch>.02?'startled':(l.depth>.02?'tap':(sniff?'sniff':'watch')))
  const side=(sample.perch?.x??sample.x)<0?-1:1
  return {
    attention,
    headNod:still?0:(2.4*l.depth-.35*l.lift*(1-depth)-4.8*flinch+nose-3.3*wheel),
    earTwitch:still||!ears?0:side*ears,
    pupilBoost:still?0:.18*glance+.24*pulse(rightTime,44,118,195,380),
    mouseOffsetX:x,mouseOffsetY:y,mouseOpacity:fade,
    mousePress:depth,mousePressLeft:l.depth,mousePressRight:r.depth,
    leftPawActive:reach>.04,
    leftPaw:{x:rest.x+(tipX-rest.x)*reach,y:rest.y+(tipY-rest.y)*reach-8*Math.sin(Math.PI*reach)}
  }
}
