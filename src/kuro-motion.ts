import type {Pose} from './runtime'
function ease(n:number){
 const x=Math.min(1,Math.max(0,n))
 return x*x*(3-2*x)
}
function pulseAt(t:number,a:number,b:number,c:number,d:number){
 return ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)))
}

export function motion(pose:Pose,x:number,y:number,t:number) {
 let px=Math.max(-1,Math.min(1,x/3)), py=Math.max(-1,Math.min(1,y/3))
 let sleep=pose==='sleep'?1:pose==='drowsy'?.57:0
 const hunt=pose==='hunt'?.94:pose==='pounce'?Math.max(.24,1-t*1.8):0
 const pet=pose==='pet'?1:pose==='groom'?.65:0
 let blink=pose==='wink'?Math.max(0,1-Math.abs(t-.16)*6):pose==='groom'?.3:0
 const stretch=pose==='stretch'?Math.sin(Math.min(1,t/.9)*Math.PI):0
 // No synthetic glance while a real target is present. The renderer already owns breathing.
 if(pose==='idle'&&x===0&&y===0){
  const phase=t%16
  px=-.21*pulseAt(phase,3.8,4.35,4.95,5.82)+.16*pulseAt(phase,10.3,10.86,11.21,11.92)
  py=.07*Math.abs(px)
 }else if(pose==='drowsy'){
  const phase=t%6.4
  const nod=pulseAt(phase,.1,.68,.91,1.28)+pulseAt(phase,1.42,1.89,2.3,2.96)
  py=.29*nod
  blink=.93*nod
 }else if(pose==='wake'){
  // Both the short real wake (1.4 s) and the sleep preview end on the same neutral pose.
  sleep=.54*(1-ease(t/.42))
  blink=1-ease((t-.08)/.35)+.56*pulseAt(t,.6,.74,.79,1.02)
  py=-.44*pulseAt(t,.19,.48,.66,.96)+.1*pulseAt(t,.89,1.03,1.1,1.31)
 }
 return {px,py,sleep,hunt,pet,blink,stretch}
}
export function spring(v:number,velocity:number,goal:number,dt:number,k:number,d:number){
 for(let j=0;j<2;j++){velocity+=(k*(goal-v)-d*velocity)*dt/2; v+=velocity*dt/2}
 return [v,velocity] as const
}


export const theatreCues=[
 {id:'pet',label:'摸摸头',hint:'压耳、眯眼，再抬头蹭回来',ms:2100},
 {id:'hunt',label:'蓄势捕猎',hint:'伏低身体，睁大眼睛，再盯住目标',ms:2400},
 {id:'pounce',label:'扑一下',hint:'先往后收，再伸爪前扑，最后收回',ms:1900},
 {id:'type',label:'敲键盘',hint:'探身低头，前爪连续敲键',ms:2200},
 {id:'wink',label:'眨眨眼',hint:'先歪头，再慢慢眨两次',ms:2000},
 {id:'groom',label:'洗洗脸',hint:'抬起一只前爪，在脸边擦两下',ms:2450},
 {id:'stretch',label:'伸懒腰',hint:'压低身体、双爪前伸，停一下再坐回去',ms:2500},
 {id:'look',label:'左右张望',hint:'先看左边，再扭头看右边',ms:2300},
 {id:'ears',label:'竖耳听听',hint:'转头找声源，耳尖抖两下',ms:2100},
 {id:'tail',label:'摇摇尾巴',hint:'坐着不动，尾巴左右甩三下',ms:2050},
 {id:'doze',label:'打个盹',hint:'点两下头再趴下闭眼，最后慢慢醒来',ms:4100},
 {id:'read',label:'看书',hint:'收起键盘，低头沿着书页慢慢读',ms:3250},
 {id:'turnPage',label:'翻书',hint:'抬爪碰到页角，把纸页从右翻到左',ms:3000},
 {id:'browse',label:'看网站',hint:'看一眼屏幕，网页分两次向下滚动',ms:3450},
 {id:'eatFish',label:'吃鱼',hint:'低头咬鱼、抬头嚼三次，鱼肉从原处逐口缺掉',ms:3600},
 {id:'catchFish',label:'捉鱼',hint:'盯住水面，扑爪溅起水花，再捞起小鱼',ms:3850},
 {id:'fish',label:'钓鱼',hint:'先耐心等鱼咬钩，再提竿把鱼钓上来',ms:4200},

 {id:'slowBlink',label:'慢眨打招呼',hint:'看到你后把眼睛缓缓合上，停一拍再睁开',ms:2100},
 {id:'yawn',label:'打哈欠',hint:'先眯眼低头，再张口伸爪，最后慢慢收回来',ms:2850},
 {id:'surprise',label:'吓一小跳',hint:'先睁圆眼往后缩，再小心探回来',ms:2050},
 {id:'curious',label:'歪头好奇',hint:'左右换边歪头，耳朵和视线跟着动',ms:2350},
] as const
export type TheatreCue=typeof theatreCues[number]
export const expressionIds=['slowBlink','yawn','surprise','curious'] as const
export function theatreFrame(id:TheatreCue['id']|undefined,t:number){
 const r={yaw:0,pitch:0,tilt:0,shift:0,headY:0,hunt:0,sleep:0,lie:0,blink:0,pet:0,paw:0,both:0,ears:0,tail:0,mouth:0,stare:0}
 const pulse=(a:number,b:number,c:number,d:number)=>pulseAt(t,a,b,c,d)
 switch(id){
  case 'pet':r.pet=pulse(0,.28,1.3,1.78);r.tilt=r.pet*-.32;r.headY=r.pet*8; r.yaw=r.pet*.4;break
  case 'hunt':r.hunt=pulse(0,.34,1.63,2.13);r.headY=r.hunt*16;r.shift=r.hunt*-8;r.yaw=r.hunt*.49;break
  case 'pounce':{const crouch=pulse(0,.18,.28,.45),reach=pulse(.29,.46,.58,1.28);r.hunt=Math.max(crouch,reach);r.shift=-13*crouch+25*reach;r.headY=13*crouch-14*reach;r.paw=reach;r.pitch=reach*-.3;break}
  case 'type':r.headY=pulse(0,.22,1.73,2.03)*10;r.pitch=r.headY*.047;break
  case 'wink':r.tilt=pulse(0,.24,1.21,1.64)*.3;r.blink=Math.max(pulse(.21,.31,.52,.64),pulse(.87,.96,1.13,1.23));break
  case 'groom':r.paw=pulse(0,.28,1.62,2.17);r.tilt=-.28*r.paw;r.headY=(4+4*Math.cos(t*13))*r.paw;r.blink=.72*r.paw;break
  case 'stretch':r.both=pulse(0,.44,1.41,2.09);r.lie=r.both*.64;r.headY=r.both*6;r.pitch=r.both*.26;break
  case 'look':r.yaw=-.94*pulse(0,.22,.43,.82)+.94*pulse(.49,.85,1.28,1.96);r.tilt=.2*r.yaw;break
  case 'ears':r.yaw=.76*pulse(0,.24,1.14,1.76);r.ears=8*pulse(.12,.31,.84,1.57)*Math.sin(t*25);r.tilt=.2*r.yaw;break
  case 'tail':r.tail=pulse(0,.2,1.45,1.81);r.yaw=.15*r.tail;break
  case 'doze':{
   const nod=pulse(.02,.24,.28,.46)+pulse(.49,.72,.82,1.09)
   const wake=pulse(2.79,3.18,3.29,3.75)
   r.sleep=pulse(.68,1.3,2.56,3.48)
   r.lie=r.sleep*.79
   r.headY=9*nod-8*wake
   r.pitch=.3*r.sleep+.17*nod-.25*wake
   r.blink=Math.max(r.sleep,.81*nod,.52*pulse(3.34,3.49,3.57,3.79))
   break
  }
  case 'read':{
   const book=pulse(.06,.38,2.67,3.04),{scan,row}=readingBeat(t)
   const word=pulse(.54,.66,.78,.96),nod=pulse(2.48,2.61,2.67,2.9)
   r.pitch=(.49+.13*row)*book
   r.headY=(12+5*row)*book+4*nod+2.5*word
   r.yaw=(scan-.5)*book
   r.tilt=.12*r.yaw-.09*word
   r.stare=.25*word
   r.blink=.47*pulse(1.32,1.41,1.45,1.58)+.35*nod
   r.ears=2.6*pulse(1.49,1.62,1.66,1.87)
   break
  }
  case 'turnPage':{
   const {page,curl,peel}=bookLeaf(t),book=pulse(.08,.34,2.39,2.78)
   const press=pulse(1.38,1.53,1.62,1.87),check=pulse(1.85,2.27,2.42,2.72)
   r.pitch=.56*book-.31*curl-.12*peel
   r.headY=14*book-9*curl+5*press-3*peel
   r.paw=pulse(.18,.51,1.53,1.77)*(1-.91*page)
   r.yaw=(.58*(1-2*page)+1.02*ease((t-1.83)/.52))*book
   r.tilt=.17*r.yaw
   r.stare=.4*curl+.17*peel+.21*check
   r.ears=2.7*pulse(1.51,1.65,1.7,1.91)
   r.blink=.47*pulse(1.55,1.64,1.68,1.8)
   break
  }
  case 'browse':{
   const {x,y,stroke}=browseBeat(t),screen=pulse(.06,.35,2.89,3.26)
   const found=pulse(2.34,2.57,2.69,2.97)
   r.pitch=(.32+.011*(y-236))*screen
   r.yaw=(x-184)*.009*screen
   r.headY=(8+.3*(y-236))*screen+4*found
   r.tilt=.12*r.yaw+.14*found
   r.paw=stroke
   r.stare=.35*found
   r.blink=.43*pulse(1.14,1.23,1.26,1.36)
   r.ears=2.3*pulse(2.2,2.37,2.41,2.57)
   break
  }
  case 'eatFish':{
   const m=fishMeal(t),plate=pulse(.08,.29,2.58,2.85)
   // Each hollow has a different height as well as a different x position.
   r.yaw=plate*(-.62+.49*m.second+.59*m.third)
   r.pitch=.45*plate+.36*m.reach-.52*m.swallow
   r.headY=10*plate+(45+2*m.second+3*m.third)*m.reach+6*m.chew-12*m.swallow+7*pulse(3,3.1,3.14,3.3)
   r.lie=.49*m.reach
   r.blink=.47*m.reach+.79*m.swallow
   r.ears=1.3*m.chew
   r.tail=.3*pulse(2.93,3.11,3.19,3.43)
   break
  }
  case 'catchFish':{
   const launch=pulse(.54,.9,1.18,1.72),lift=sceneBeat(id,t).lift
   const watch=pulse(0,.38,2.98,3.52)
   r.hunt=.83*watch*(1-lift)
   r.shift=6*pulse(.14,.42,.51,.75)-18*launch
   r.headY=9*r.hunt+12*launch-15*lift*watch+6*pulse(2,2.28,2.51,2.93)
   r.yaw=(-.11-.63*ease((t-.09)/.5)+.27*lift)*watch
   r.paw=Math.max(launch,lift*.66)*watch
   r.pitch=(.64-.31*lift)*watch
   r.blink=.7*pulse(.93,1.04,1.12,1.25)
   r.tail=.51*pulse(1.62,1.96,2.23,2.67)
   break
  }
  case 'fish':{
   const wait=pulse(0,.39,3.68,4.05),tug=lineFishing(t).dip
   const lift=sceneBeat(id,t).lift,heave=pulse(1.93,2.41,2.54,3.03)
   r.yaw=(-.65-.17*tug+.15*lift)*wait
   r.pitch=(.43-.56*lift)*wait+.26*tug
   r.headY=(8-13*lift)*wait+7*tug-12*heave
   r.shift=-5*tug+8*heave
   r.paw=(.93+.07*heave-.1*tug)*wait
   r.tilt=-.18*pulse(2.67,3.03,3.38,3.78)
   r.ears=3.5*Math.sin(t*18)*pulse(1.66,1.8,1.96,2.17)
   break
  }
  case 'slowBlink':r.blink=pulse(.19,.54,.98,1.46)*.96;r.tilt=-.13*pulse(.05,.43,1.04,1.62);r.headY=4*pulse(.17,.58,1.06,1.55)-3*pulse(1.36,1.55,1.64,1.92);break
  case 'yawn':r.blink=.89*pulse(.21,.60,1.54,2.27);r.mouth=.86*pulse(.43,.86,1.29,1.87);r.both=.67*pulse(.61,.91,1.46,2.14);r.headY=5*pulse(.13,.42,.58,.81)-13*pulse(.62,1.0,1.28,1.9);r.ears=2.9*Math.sin(t*16)*pulse(1.35,1.48,1.74,2.13);break
  case 'surprise':{const jump=pulse(.04,.23,.46,.76);r.stare=.94*jump;r.headY=-23*jump+9*pulse(.7,.91,1.31,1.77);r.tilt=-.15*pulse(.74,1.08,1.32,1.79);r.shift=-16*jump+5*pulse(.73,.90,1.15,1.52);r.ears=6*Math.sin(t*26)*jump;r.hunt=.52*jump;break}
  case 'curious':r.tilt=.38*pulse(.09,.31,.65,1.02)-.32*pulse(.94,1.26,1.58,2.01);r.yaw=.54*pulse(.12,.4,.70,1.11)-.46*pulse(1.04,1.34,1.62,2.04);r.ears=5*Math.sin(t*15)*pulse(.42,.56,1.52,1.87);r.tail=.46*pulse(.18,.47,1.68,2.04);break
 }
 return r
}



export type SceneCue='read'|'turnPage'|'browse'|'eatFish'|'catchFish'|'fish'
const sceneKinds={read:'book',turnPage:'book',browse:'screen',eatFish:'plate',catchFish:'pond',fish:'rod'} as const
export function sceneKind(id:string|undefined){
 return id&&Object.hasOwn(sceneKinds,id)?sceneKinds[id as SceneCue]:undefined
}
export function sceneBeat(id:SceneCue,t:number){
 const page=id==='turnPage'?ease((t-.52)/.98):0
 const scroll=id==='browse'?browseBeat(t).scroll:0
 const bites=id==='eatFish'?fishMeal(t).bites:0
 const splash=id==='catchFish'?ease((t-.87)/.25)*(1-ease((t-1.26)/.66)):0
 const lift=id==='fish'?ease((t-1.92)/.61):id==='catchFish'?ease((t-1.12)/.64):0
 return {page,scroll,bites,splash,lift}
}

export function readingBeat(t:number){
 // Short word fixations on the first line, then a faster sweep after the blink.
 const row=ease((t-1.34)/.27)
 const first=.26*ease((t-.41)/.24)+.47*ease((t-.76)/.22)+.27*ease((t-1.03)/.19)
 return {scan:first*(1-row)+ease((t-1.73)/.76),row}
}

// One physical page corner for the paper, the paw pads and the eye target.
export function bookLeaf(t:number){
 const {page}=sceneBeat('turnPage',t)
 const curl=page===1?0:Math.sin(page*Math.PI),peel=pulseAt(t,.52,.68,.73,.91)
 // The lower edge lags the lifted corner, then flutters once before lying flat.
 const trail=ease((t-.61)/.98),flutter=pulseAt(t,1.43,1.54,1.56,1.72)
 return {page,curl,peel,x:185+59*Math.cos(page*Math.PI),y:218+2*page-30*curl-6*peel,
  footX:185.5+60.5*Math.cos(trail*Math.PI),footY:256+2*trail-18*Math.sin(trail*Math.PI)-3*flutter}
}

// A scripted cursor in the little screen's own coordinates, not a system pointer.
export function browseBeat(t:number){
 const first=ease((t-.64)/.51),second=ease((t-1.66)/.54)
 const stroke=pulseAt(t,.35,.56,.82,1.12)+pulseAt(t,1.36,1.58,1.84,2.15)
 const x=150-45*ease((t-.15)/.39)+61*ease((t-1.16)/.39)-48*ease((t-2.27)/.41)
 const y=234+21*ease((t-.15)/.39)-20*first+21*ease((t-1.22)/.33)-19*second
 return {x,y,stroke,scroll:.47*first+.53*second}
}

export function browsePose(t:number){
 if(t<=0||t>=3.26)return
 const {x,y,stroke}=browseBeat(t),hold=pulseAt(t,.09,.36,2.81,3.2),look=pulseAt(t,0,.2,2.91,3.26)
 return {eyeGazeX:(x-184)*.0115*look,eyeGazeY:(.42+.015*(y-235))*look,
  leftPawActive:stroke>.02,leftPaw:{x:164+(x-164)*stroke,y:235-(35+.12*(260-y))*stroke},
  rightPawActive:hold>.02,rightPaw:{x:204+2*hold,y:235-15*hold}}
}

// Render-only overrides: never move the seat or feed a staged reach into typing physics.
export function bookAndThoughtPose(cue:TheatreCue['id']|undefined,event:DemoEventId|undefined,t:number){
 if(t<=0)return
 if(event==='thinking'){
  const look=pulseAt(t,0,.24,.96,1.28)-pulseAt(t,1.24,1.48,2,2.27)
  const idea=pulseAt(t,2.43,2.57,3.05,3.5),rest=pulseAt(t,.27,.71,2.51,3.01)
  const tap=pulseAt(t,1.02,1.21,1.29,1.52),pause=pulseAt(t,2.07,2.25,2.42,2.56)
  if(t>=3.65)return
  return {
   eyeGazeX:.61*look+.82*idea,eyeGazeY:-.46*Math.abs(look)-.7*idea,
   leftPawActive:false,leftPaw:{x:164,y:235},
   rightPawActive:rest>.02,rightPaw:{x:204-10*rest+4*look*rest,y:235-68*rest+8*tap+6*pause},
  }
 }
 if(event||cue!=='read'&&cue!=='turnPage')return
 const turning=cue==='turnPage',end=turning?2.76:3.03
 if(t>=end)return
 const left=pulseAt(t,.07,.34,end-.37,end),right=pulseAt(t,.15,.46,end-.46,end-.07)
 const hold={leftPawActive:left>.02,rightPawActive:right>.02}
 const watch=pulseAt(t,0,.2,end-.32,end)
 if(!turning){
  const {scan,row}=readingBeat(t+.11)
  return {...hold,eyeGazeX:1.5*(scan-.5)*watch,eyeGazeY:(.55+.24*row)*watch,
   leftPaw:{x:164-31*left,y:235-19*left},rightPaw:{x:204+33*right,y:235-21*right}}
 }
 const leaf=bookLeaf(t),target=bookLeaf(t+.09)
 // Sweep to the spine, then catch the falling edge with the opposite paw.
 const sweep=pulseAt(t,.16,.46,1.01,1.27),catchEdge=pulseAt(t,.98,1.13,1.65,1.93)
 const catchLift=pulseAt(t,.95,1.10,1.65,1.93)
 return {...hold,
  eyeGazeX:((target.x-185)/75+1.37*ease((t-1.79)/.46))*watch,eyeGazeY:(.67-.48*target.curl-.12*target.peel)*watch,
  leftPaw:{x:164-34*left+(leaf.x-126)*catchEdge,y:235-19*left+(leaf.y-220)*catchLift},
  rightPaw:{x:204+36*right+(leaf.x-244)*sweep,y:235-21*right+(leaf.y-218)*sweep},
 }
}



export const biteHollows=[{x:-9,y:-8,r:9.8},{x:1,y:-6,r:11.4},{x:13,y:-3,r:11.5}] as const
export function fishMeal(t:number){
 const contacts=[.67,1.53,2.39]
 let reach=0,chew=0,opening=0,crumb=0
 for(const hit of contacts){
  const d=t-hit
  reach=Math.max(reach,pulseAt(d,-.39,-.13,.04,.29))
  if(d>=0&&d<.44){
   chew=Math.max(chew,.75*pulseAt(d,.08,.15,.17,.24)+.58*pulseAt(d,.26,.33,.35,.43))
   crumb=Math.max(crumb,ease(d/.045)*(1-ease((d-.1)/.18)))
  }
  opening=Math.max(opening,pulseAt(d,-.19,-.09,0,.05))
 }
 const second=ease((t-1.05)/.26),third=ease((t-1.91)/.26)
 const swallow=pulseAt(t,2.81,2.97,3.1,3.39)
 return {bites:contacts.filter(hit=>t>=hit).length,reach,chew,opening,crumb,second,third,swallow}
}

// The fish stops under the paw before the plunge. Keep the impact on the water
// even as the paw lifts the catch, then lower it for a short swim away.
export function pondCatch(t:number){
 const {lift,splash}=sceneBeat('catchFish',t)
 const swim=ease((t-.08)/.61),release=ease((t-3.03)/.48),hold=lift*(1-release)
 const x=127+(1-swim)*(68+7*Math.sin(t*6))+5*hold-24*ease((t-3.52)/.32)
 const y=246+16*(1-swim)-40*hold+4*pulseAt(t,.88,.99,1.03,1.15)
 const reach=pulseAt(t,.52,.87,3.52,3.82)
 const cock=pulseAt(t,.53,.68,.7,.87)
 const paw={x:164+(x-164)*reach-34*cock,y:235+(y-244)*reach-45*cock}
 return {x,y,paw,reach,hold,splash}
}

// Rotate the silver fish about its mouth, not its centre. The line is slack
// until the bobber dips; the rod bends before the suspended fish breaks water.
export function lineFishing(t:number){
 const {lift}=sceneBeat('fish',t),dip=pulseAt(t,1.6,1.78,1.91,2.12)
 const pull=pulseAt(t,1.86,2.24,2.51,2.91),hold=pulseAt(t,.04,.39,3.85,4.2)
 const grip={x:164+(-12-8*dip+12*lift)*hold,y:235+(-22+10*dip-23*lift-9*pull)*hold}
 const sway=Math.sin((t-2.36)*7)*pulseAt(t,2.2,2.56,3.04,3.88)
 const tipX=90-12*lift-5*pull,tipY=166+9*dip-59*lift-14*pull
 const lureX=97-13*lift+7*sway,lureY=256+15*dip-107*lift+2*Math.sin(t*5)*(1-lift)
 const angle=lift*(1.13-.17*sway)
 const approach=1-ease((t-.49)/1.07)
 const x=lureX+.82*(23.5*Math.cos(angle)+2*Math.sin(angle))+84*approach
 const y=lureY-.82*(2*Math.cos(angle)-23.5*Math.sin(angle))+6*approach
 return {lift,dip,pull,hold,grip,tipX,tipY,lureX,lureY,angle,x,y}
}

// Render-only contact coordinates. The normal spring can otherwise put the jaw
// a frame behind the bite and the generic theatre reach misses the water.
export function fishPose(id:TheatreCue['id']|undefined,t:number):Record<string,number|boolean|{x:number;y:number}>|undefined{
 if(t<=0||!Number.isFinite(t))return
 if(id==='eatFish'&&t<3.6){
  const q=theatreFrame(id,t),m=fishMeal(t),brace=pulseAt(t,.16,.42,2.66,3.1)
  const look=pulseAt(t,0,.17,2.58,2.84)
  return {
   headYaw:q.yaw,headPitch:q.pitch,headOffsetY:q.headY,headTilt:0,
   eyeGazeX:(-.71+.56*ease((t-.95)/.26)+.69*ease((t-1.81)/.26))*look,eyeGazeY:.84*look,
   yawnAmount:.42*m.opening+.32*m.chew,petHead:.68*m.swallow,blinkProgress:q.blink,
   leftPawActive:brace>.02,rightPawActive:brace>.02,
   leftPaw:{x:164-31*brace,y:235+8*brace},rightPaw:{x:204+24*brace,y:235+8*brace},
  }
 }
 if(id==='catchFish'&&t<3.85){
  const p=pondCatch(t),watch=pulseAt(t,0,.17,3.53,3.83),brace=pulseAt(t,.4,.75,3.45,3.81)
  return {
   eyeGazeX:(p.x-184)/90*watch,eyeGazeY:(.86-.48*p.hold)*watch,
   leftPawActive:p.reach>.01,leftPaw:p.paw,
   rightPawActive:brace>.01,rightPaw:{x:204+16*brace,y:235-9*brace},
  }
 }
 if(id==='fish'&&t<4.2){
  const f=lineFishing(t),look=pulseAt(t,0,.2,3.8,4.17)
  return {
   eyeGazeX:-.89*look,eyeGazeY:(.8+.16*f.dip-.83*f.lift)*look,
   leftPawActive:f.hold>.01,leftPaw:f.grip,
   rightPawActive:f.hold>.01,rightPaw:{x:204+(f.grip.x+23-204)*f.hold,y:235+(f.grip.y+13-235)*f.hold},
  }
 }
}



export type ForegroundDemoEvent='office-word'|'office-excel'|'office-slides'|'messenger'|'explorer'
export type LocalDemoEvent='search'|'download'|'typing'|'save'|'thinking'|'app-switch'|'task.running'|'task.failed'
export type DemoEventId=typeof import('./runtime').events[number]['event']|LocalDemoEvent|ForegroundDemoEvent
export const demoEventPlans={
 'site-changed':{prop:'tabs',label:'换页 → 偏头扫读',ms:2850,pose:'notice'},
 click:{prop:'web-link',label:'在网页点链接 → 等载入 → 打开目标页',ms:2750,pose:'notice'},
 copy:{prop:'sheets',label:'够一够 → 抬起一张副本',ms:2450,pose:'focus'},
 paste:{prop:'inbox',label:'放进收件盘 → 低头检查',ms:2900,pose:'focus'},
 'file-opened':{prop:'folder',label:'翻开文件夹 → 探头阅读',ms:3150,pose:'focus'},
 'answer-ready':{prop:'reply',label:'听到提醒 → 扭头看答案',ms:2750,pose:'notice'},
 'task.finished':{prop:'check',label:'挺身竖耳 → 弯眼庆祝',ms:2300,pose:'wink'},

 'office-word':{prop:'word-sheet',label:'Word',ms:2850,pose:'focus'},
 'office-excel':{prop:'excel-grid',label:'Excel',ms:2700,pose:'focus'},
 'office-slides':{prop:'slide-screen',label:'PowerPoint',ms:3000,pose:'notice'},
 messenger:{prop:'chat-bubbles',label:'聊天应用',ms:2600,pose:'notice'},
 explorer:{prop:'explorer-folder',label:'资源管理器',ms:3150,pose:'focus'},
 search:{prop:'results',label:'输入关键词 → 小猫扫一遍结果',ms:3100,pose:'focus'},
 download:{prop:'download',label:'接住下载 → 看进度走完',ms:3450,pose:'notice'},
 typing:{prop:'editor',label:'坐直 → 交替敲击两下',ms:2850,pose:'type'},
 save:{prop:'save',label:'折好纸页 → 确认保存',ms:2200,pose:'notice'},
 thinking:{prop:'think',label:'歪头想一想 → 停顿 → 想到办法',ms:3950,pose:'focus'},
 'app-switch':{prop:'windows',label:'目光从旧窗口移向新窗口',ms:2450,pose:'notice'},
 'task.running':{prop:'progress',label:'探身盯着进度条',ms:3950,pose:'focus'},
 'task.failed':{prop:'warning',label:'一愣后竖耳，等你决定下一步',ms:2850,pose:'recoil'},

} as const satisfies Record<DemoEventId,{prop:string;label:string;ms:number;pose:Pose}>
export function eventPose(id:DemoEventId,t:number){
 const r=theatreFrame(undefined,0)
 const p=(a:number,b:number,c:number,d:number)=>pulseAt(t,a,b,c,d)
 switch(id){
 case 'site-changed':r.yaw=-.83*p(.04,.40,1.8,2.5)+.38*p(1.10,1.42,1.86,2.49);r.pitch=.36*p(.48,.82,1.8,2.45);r.tilt=-.13*p(.10,.32,1.45,2.20);break
 case 'click':{
  const tap=p(.09,.32,.42,.85),read=p(1.11,1.38,2.04,2.46)
  r.paw=tap
  r.headY=17*tap+10*read
  r.pitch=.36*tap+.39*read
  r.shift=7*tap
  r.yaw=-.32*p(0,.29,.69,1.08)-.55*read+.35*p(1.48,1.91,2.11,2.44)
  r.tilt=-.14*p(.57,.79,1.04,1.35)
  break
 }
 case 'copy':{
  const reach=p(0,.29,.42,.8),lift=p(.34,.79,1.56,2.19)
  r.paw=lift
  r.yaw=-.63*reach-.29*lift
  r.pitch=.49*reach
  r.headY=11*reach-13*lift+4*p(1.67,1.97,2.04,2.27)
  r.tilt=.16*lift
  break
 }
 case 'paste':{
  const check=p(.58,.92,1.75,2.48)
  r.paw=p(0,.26,.69,1.01)
  r.pitch=.51*check
  r.headY=21*check-5*p(.09,.27,.39,.61)
  r.yaw=.47*p(.07,.31,1.72,2.44)
  r.tilt=.14*p(1.04,1.33,1.64,2.15)
  break
 }
 case 'file-opened':r.paw=p(.22,.51,.76,1.17);r.pitch=.67*p(.55,.92,2.20,2.78);r.headY=18*p(.55,1.15,2.2,2.78);r.yaw=.34*Math.sin(t*3)*p(.74,.96,2.26,2.77);break
 case 'answer-ready':r.yaw=.86*p(.28,.88,1.65,2.40);r.ears=6*Math.sin(t*21)*p(.18,.42,.70,1.18);r.headY=-11*p(.31,.68,1.17,1.76);r.tilt=.22*p(.57,.9,1.5,2.2);break
 case 'task.finished':r.headY=-21*p(.22,.48,.73,1.17);r.ears=5*Math.sin(t*22)*p(.38,.55,.81,1.1);r.blink=p(.64,.8,1.1,1.34);r.tail=.74*p(.30,.54,1.05,1.86);r.tilt=-.13*p(.48,.63,1.22,1.85);break

 case 'office-word':{
  const sheet=p(.01,.29,2.22,2.59),lift=p(.32,.79,1.53,2.18)
  r.paw=.72*p(.1,.34,.62,.94)
  r.yaw=-.47*sheet+.64*p(.59,1.21,1.32,1.79)
  r.pitch=.48*sheet-.24*lift
  r.headY=11*sheet-15*lift
  r.tilt=-.12*sheet
  break
 }
 case 'office-excel':{
  // Follow the highlighted column across the grid, then check the bottom cell.
  const grid=p(0,.31,1.98,2.52),column=ease((t-.37)/1.33)
  r.yaw=(-.57+1.08*column)*grid
  r.pitch=(.3+.31*column)*grid
  r.headY=8*grid+8*p(1.58,1.79,1.91,2.18)
  break
 }
 case 'office-slides':{
  const screen=p(.35,.73,2.27,2.66),chart=p(.55,1.38,1.94,2.48)
  r.pitch=-.29*p(.01,.19,.34,.62)+.45*screen-.22*chart
  r.headY=8*screen-12*chart
  r.yaw=.21*screen+.48*chart
  r.tilt=.16*p(1.2,1.53,1.83,2.39)
  break
 }
 case 'messenger':{
  const first=p(.04,.26,.62,1),second=p(.69,.99,1.67,2.23)
  r.yaw=.56*first+.77*second
  r.pitch=-.57*first-.21*second
  r.headY=-9*first+4*second
  r.tilt=.18*first-.1*second
  r.ears=4*Math.sin(t*22)*p(.09,.25,.42,.65)
  break
 }
 case 'explorer':{
  const folder=p(.02,.27,.5,.98),file=p(.5,.97,2.12,2.81)
  r.paw=.62*p(.1,.33,.6,.89)
  r.yaw=-.46*folder+.32*file
  r.pitch=.54*folder+.39*file
  r.headY=13*folder-5*file+14*p(1.23,1.65,2.04,2.64)
  r.tilt=.16*p(1.17,1.51,1.86,2.41)
  break
 }
 case 'search':{
  const results=p(.04,.31,2.32,2.8)
  const scan=p(.47,.92,1,1.24)+p(1.3,1.89,2.07,2.44)
  r.yaw=-.69*results+.72*scan
  r.pitch=.34*results+.22*p(.89,1.32,2.18,2.64)
  r.paw=.54*p(.11,.30,.65,.88)
  r.headY=6*results+7*p(1.04,1.26,2.12,2.61)
  break
 }
 case 'download':{
  const progress=ease((t-.44)/1.63),watch=p(.04,.38,2.57,3.13)
  const catchFile=p(1.56,2.07,2.17,2.57)
  r.yaw=(.17+.6*progress)*watch
  r.pitch=.31*watch+.21*catchFile
  r.headY=6*watch+10*catchFile
  r.paw=p(1.55,1.87,2.17,2.68)
  r.blink=p(2.28,2.48,2.65,2.9)
  break
 }
 case 'typing':r.paw=.82*Math.abs(Math.sin(t*11))*p(.06,.26,2.11,2.55);r.both=.62*Math.abs(Math.sin(t*11+2))*p(.08,.26,2.11,2.55);r.pitch=.35*p(.1,.32,2.2,2.55);break
 case 'save':{
  const fold=p(.08,.35,.61,.85),confirm=p(.68,.94,1.22,1.68)
  r.paw=p(.13,.32,.68,1.03)
  r.yaw=.41*p(.02,.31,1.38,1.88)
  r.pitch=.45*fold
  r.headY=9*fold-13*confirm
  r.blink=p(.86,.98,1.19,1.43)
  break
 }
 case 'thinking':{
  const idea=p(2.47,2.74,3.03,3.59),pause=p(2.03,2.26,2.41,2.56)
  r.tilt=.31*p(.09,.48,.95,1.35)-.28*p(1.2,1.52,2.12,2.49)
  r.yaw=.38*p(.2,.56,1.02,1.43)-.46*p(1.37,1.74,2.04,2.3)+.53*idea
  r.pitch=-.28*p(.31,.65,1.95,2.29)+.16*pause-.43*idea
  r.blink=.88*pause
  r.headY=4*pause-16*idea+6*p(3.02,3.24,3.29,3.61)
  r.stare=.55*p(2.48,2.68,2.89,3.28)
  r.mouth=.23*p(2.54,2.68,2.78,3.01)
  r.ears=5*p(2.49,2.68,2.75,2.93)-2*p(2.82,2.98,3.01,3.16)
  break
 }
 case 'app-switch':r.yaw=-.58*p(0,.2,.59,.95)+.89*p(.63,.94,1.54,2.16);r.shift=-6*p(.06,.26,.62,1.03)+13*p(.68,.98,1.58,2.16);break
 case 'task.running':{
  const wait=p(.14,.61,3.19,3.71)
  r.pitch=.4*wait
  r.headY=13*wait
  r.yaw=(-.56+Math.min(1.12,t*.32))*wait
  break
 }
 case 'task.failed':{
  const recoil=p(.12,.42,.78,1.3),check=p(1.26,1.55,2.13,2.51)
  r.yaw=.61*p(.04,.37,1.09,1.58)
  r.headY=-21*recoil+7*check
  r.tilt=-.26*p(.32,.57,1.34,1.96)
  r.ears=7*Math.sin(t*22)*p(.33,.55,1.06,1.59)
  break
 }

 }
 return r
}



export const demoGroups=[
 {id:'browser',label:'网页浏览',hint:'从换页、找资料到下载完成',events:['site-changed','click','search','download']},
 {id:'files',label:'文件与编辑',hint:'打开、输入、复制粘贴和保存',events:['file-opened','typing','copy','paste','save']},
 {id:'qa',label:'问答助手',hint:'区分正在想和收到答案',events:['thinking','answer-ready']},
 {id:'system',label:'窗口与任务',hint:'切换窗口、等待、完成和失败',events:['app-switch','task.running','task.finished','task.failed']},
] as const satisfies ReadonlyArray<{id:string;label:string;hint:string;events:readonly DemoEventId[]}>
export function linkBeat(t:number){
 return {stage:t<.34?'aim':t<.60?'activate':t<1.11?'loading':'destination',pointer:ease((t-.05)/.33),ripple:ease((t-.34)/.47)}
}


export const demoLabels={search:'搜索资料',download:'下载文件',typing:'输入编辑',save:'保存文档',thinking:'思考中','app-switch':'切换窗口','task.running':'任务进行中','task.failed':'任务失败'} as const
export const demoLines={search:'先看看搜索结果，再决定打开哪一条。',download:'看到进度走完啦。',typing:'噼啪两下，接着写。',save:'这份模拟文档已经保存。',thinking:'让我想一想……','app-switch':'视线跟到新窗口。','task.running':'还在进行，别急。','task.failed':'咦，任务卡住了。先看看提示。'} as const

