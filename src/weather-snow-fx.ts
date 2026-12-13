/** Pure normalized-time effects for the 360×320 KuroCat stage. No clock or retained particles. */
import {fabric,glaze} from './weather-material.ts'
import {paintPropMaterial} from './cat25-prop-material.ts'
import {drawNightAir} from './weather-fair-fx.ts'
type Ctx = CanvasRenderingContext2D
type Layer = 'back' | 'front'
const scenes = new Set(['light-snow','snow','heavy-snow','snow-grains','snow-showers',
  'forecast-snow','thunder','severe-thunder','hail'])
const tau=Math.PI*2
function ease(t:number,a:number,b:number) {
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
function hold(t:number,a:number,b:number,c:number,d:number) {
  return ease(t,a,b)*(1-ease(t,c,d))
}
const steps=[{x:127,y:249,at:.23},{x:185,y:252,at:.43}]
const push=(t:number)=>ease(t,.32,.53)
const pane=(t:number)=>126-28*ease(t,.35,.53)
function storm(t:number,severe:boolean){
  const s=t*(severe?5:4), peek=severe?3.25:2.4
  return {s,peek,duck:hold(s,.6,1.18,peek+.22,peek+.78), ear:ease(s,peek,peek+.26),
    face:ease(s,peek+.37,peek+.64), tuck:hold(s,.87,1.27,peek+.58,peek+.95)}
}

/** Spread over the native state immediately before drawScene; active paw targets are absolute. */
export function weatherSnowPose(id:string,t:number,intensity?:string) {
  if(!scenes.has(id))return undefined
  const heavy=intensity==='heavy'
  const p={bodyShiftX:0,bodyTilt:0,bodySquash:1,headTilt:0,headYaw:0,headPitch:0,headOffsetY:0,
    earFold:0,earTwitch:0,eyeGazeX:0,eyeGazeY:0,pupilScale:1,blinkProgress:0,yawnAmount:0,
    tailFlickX:0,tailFlickY:0,leftPawActive:false,rightPawActive:false,
    leftPaw:{x:164,y:235},rightPaw:{x:204,y:235}}
  const beat=(a:number,b:number,c:number,d:number)=>hold(t,a,b,c,d)
  const paw=(a:number,x:number,y:number)=>{
    p.leftPawActive=a>.025
    p.leftPaw={x:164+(x-164)*a,y:235+(y-235)*a}
  }
  switch(id) {
    case 'light-snow': {
      const watch=beat(.04,.15,.72,.92),reach=beat(.24,.42,.68,.82)
      p.eyeGazeX=-.9*watch
      p.eyeGazeY=(-.9+1.7*ease(t,.12,.44))*watch
      p.headYaw=-.67*beat(.07,.18,.75,.95)
      p.headPitch=(-.55+1.04*ease(t,.15,.47))*beat(.07,.18,.75,.95)
      p.headTilt=-.12*watch
      p.pupilScale+=.35*beat(.25,.39,.55,.66)
      p.blinkProgress=.86*beat(.58,.63,.65,.72)
      p.earTwitch=beat(.73,.76,.78,.82)-.55*beat(.81,.84,.85,.89)
      paw(reach,127,189)
      break
    }
    case 'snow':
    case 'snow-showers': {
      const walk=beat(.11,.26,.49,.64),turn=beat(.56,.69,.84,.97)
      const shift=-16*walk+21*beat(.49,.65,.85,.99)
      // Finish the opposite landing before lifting the next paw. Pin the
      // resting pad in stage coordinates instead of sliding with the chest.
      const shower=id==='snow-showers'
      const left=beat(.08,steps[0].at,.438,.60),right=beat(.28,steps[1].at,.61,shower?.82:.75)
      p.bodyShiftX=shift
      p.bodyTilt=-.052*left+.057*right
      p.headOffsetY=4*walk+6*turn
      p.eyeGazeX=-.95*beat(.53,.66,.81,.94)-.3*walk
      p.eyeGazeY=.76*beat(.03,.12,.84,.94)
      p.headYaw=-.86*turn-.21*walk
      p.headTilt=-.21*turn
      if(shower){
        const gust=beat(.48,.57,.72,.88)
        p.earFold=(heavy?.63:.28)*gust
        p.blinkProgress=(heavy?.86:.46)*beat(.55,.59,.63,.7)
        const search=beat(.64,.73,.78,.90)
        p.headTilt-=.13*search
        p.eyeGazeX+=.61*search
        p.earTwitch=-2*beat(.72,.78,.80,.89)
      }else p.earTwitch=1.8*beat(.57,.66,.72,.84)
      p.headPitch=.38*walk+.52*turn
      p.tailFlickX=17*turn
      p.tailFlickY=-22*beat(.62,.74,.81,.96)
      p.leftPawActive=left>.02||shift!==0
      p.rightPawActive=right>.02||shift!==0
      // The centre of the pad is seven rig units above the impression.
      const step=(i:number,rest:number,amount:number)=>({
        x:rest+(steps[i].x-rest)*amount,
        y:235+(steps[i].y-7-235)*amount-19*4*amount*(1-amount),
      })
      p.leftPaw=step(0,164,left)
      p.rightPaw=step(1,204,right)
      break
    }
    case 'heavy-snow': {
      const dig=beat(.01,.1,.29,.48),peek=beat(.29,.45,.74,.91)
      p.headOffsetY=20*dig-7*peek
      p.blinkProgress=.89*dig
      p.pupilScale+=.32*peek
      p.earTwitch=beat(.12,.15,.16,.22)-.68*beat(.17,.21,.22,.25)
      p.headTilt=-.15*beat(.23,.32,.41,.57)
      p.headYaw=-.34*peek
      p.eyeGazeX=-.51*beat(.26,.42,.71,.88)
      p.tailFlickX=-36*beat(.01,.1,.71,.88)
      p.tailFlickY=42*beat(.01,.1,.71,.88)
      paw(beat(.43,.56,.78,.91),125,207)
      const right=beat(.54,.67,.79,.94)
      p.rightPawActive=right>.025
      p.rightPaw={x:204+39*right,y:235-28*right}
      break
    }
    case 'snow-grains': {
      const sneeze=beat(.46,.515,.539,.64), recoil=beat(.53,.61,.63,.77)
      p.eyeGazeX=.86*beat(.12,.28,.43,.5)
      p.headYaw=.22*beat(.15,.22,.25,.34)
      p.blinkProgress=beat(.44,.49,.57,.68)
      p.headOffsetY=11*sneeze-5*recoil
      p.headPitch=.54*sneeze-.23*recoil
      p.headTilt=.15*sneeze
      p.earFold=.73*sneeze
      p.yawnAmount=.58*beat(.47,.51,.55,.615)
      p.tailFlickY=-17*beat(.51,.57,.59,.71)
      break
    }
    case 'forecast-snow': {
      const gaze=beat(.03,.14,.69,.88)
      p.eyeGazeX=-.8*gaze
      p.eyeGazeY=.9*gaze
      p.headPitch=.58*beat(.06,.17,.72,.91)
      p.headYaw=-.7*beat(.06,.17,.72,.91)
      p.headTilt=-.09*gaze
      paw(beat(.15,.32,.56,.74),122-push(t)*20,228)
      p.leftPaw.y-=13*(beat(.15,.21,.22,.32)+beat(.56,.63,.65,.74))
      break
    }
    case 'hail': {
      const watch=beat(.04,.15,.8,.96)
      p.eyeGazeX=-.96*watch
      p.headYaw=-.75*beat(.07,.18,.83,.99)
      p.headTilt=.1*watch
      p.eyeGazeY=.68*beat(.14,.23,.275,.38)-.19*beat(.38,.56,.73,.9)
      p.blinkProgress=beat(.235,.26,.27,.32)
      p.earFold=heavy?.51*beat(.13,.18,.24,.37):0
      p.earTwitch=1.9*beat(.33,.36,.39,.46)
      p.pupilScale+=(heavy?.34:.18)*watch
      paw(beat(.2,.35,.8,.96),pane(t),188+36*ease(t,.53,.64))
      break
    }
    default: {
      const {s,peek,duck,ear,face,tuck}=storm(t,id==='severe-thunder')
      const watch=hold(s,.22,.38,peek+.76,peek+1.04)
      p.eyeGazeX=-.85*watch
      p.eyeGazeY=-.58*watch
      p.earTwitch=hold(s,.3,.37,.43,.6)+hold(s,peek,peek+.1,peek+.16,peek+.29)
      p.earFold=.56*duck*(1-ear)
      p.headPitch=.35*duck-.23*hold(s,.32,.52,.54,.73)
      p.headOffsetY=25*duck
      p.headTilt=.12*ear*(1-face)
      p.headYaw=-.45*hold(s,.32,.53,peek+.86,peek+1.11)
      p.bodyShiftX=8*duck
      p.pupilScale=1+.38*watch
      p.blinkProgress=hold(s,.66,.8,peek-.08,peek+.18)
      p.tailFlickX=-40*tuck
      p.tailFlickY=15*tuck
    }
  }
  return p
}

function path(c:Ctx,points:number[],ink:string,width=1.6) {
  c.beginPath(); c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  c.strokeStyle=ink; c.lineWidth=width; c.stroke()
}
function finish(c:Ctx,fill:string|CanvasGradient,edge?:string,width=1.5) {
  c.closePath(); c.fillStyle=fill; c.fill()
  if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke()}
}
function shape(c:Ctx,points:number[],fill:string|CanvasGradient,edge?:string,width=1.5) {
  c.beginPath(); c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  finish(c,fill,edge,width)
}
function oval(c:Ctx,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient) {
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);finish(c,fill)
}
function rect(c:Ctx,x:number,y:number,w:number,h:number,r:number,fill:string|CanvasGradient,edge?:string) {
  c.beginPath();c.roundRect(x,y,w,h,r);finish(c,fill,edge)
}
function fade(c:Ctx,t:number){
  c.globalAlpha*=Math.max(0,Math.min(1,t))
}

// Snow particles drift in depth. Foreground gusts stay to either side of the face.
function flake(c:Ctx,x:number,y:number,r:number,angle:number,hero=false){
  c.save(); c.translate(x,y); c.rotate(angle)
  c.beginPath()
  for(let i=0;i<6;i++){
    const dx=-Math.sin(i*tau/6)*r,dy=Math.cos(i*tau/6)*r
    c.moveTo(0,0);c.lineTo(dx,dy)
    if(hero){
      c.moveTo(dx*.76-dy*.26,dy*.76+dx*.26)
      c.lineTo(dx*.53,dy*.53)
      c.lineTo(dx*.76+dy*.26,dy*.76-dx*.26)
    }
  }
  c.lineWidth=hero?4.3:3.15;c.strokeStyle=hero?'#5b91b8':'#5795b9cf';c.stroke()
  c.lineWidth=hero?2.3:1.35
  c.strokeStyle=hero?fabric(c,-r,-r,r,r,'#ffffff','#daffff','#88bfe8'):'#fdffff';c.stroke()
  if(hero)oval(c,0,0,r*.23,r*.23,glaze(c,0,0,r*.23,'#fff','#c7f4ff','#5892ba'))
  c.restore()
}
function snowfall(c:Ctx,t:number,layer:Layer,density:number,wind=0) {
  const front=layer==='front'
  const count=front?Math.ceil(density*.32):density
  for(let i=0;i<count;i++){
    const f=(i*.618+(front?.36:0))%1
    const v=(i*.317+t*(front?1.68:1.02)*(1+(i%5)*.11))%1
    const x=36+(f*290+v*wind+290)%290+9*Math.sin(t*9+i)
    const y=29+v*216
    const edge=front?ease(Math.abs(x-178),67,85):1
    if(!edge)continue
    c.save(); fade(c,(front?.94:.79)*hold(v,0,.1,.81,1)*edge)
    if(i%3===0)flake(c,x,y,(front?5:3.3)+(i%2),i+t*2)
    else{
      const r=front?2.7:1.25+(i%3)*.41
      oval(c,x,y,r+1,r+1,'#659dc0b5')
      oval(c,x,y-.4,r,r,'#f9fdff')
    }
    c.restore()
  }
}
function catchFlake(c:Ctx,t:number){
  const v=Math.min(1,t/.45),melt=ease(t,.58,.68)
  // The crystal condenses into a bead while the paw is still underneath.
  if(melt>0&&t<.76){
    const paw=weatherSnowPose('light-snow',t)!.leftPaw
    c.save();fade(c,melt*(1-ease(t,.7,.76)))
    oval(c,paw.x,paw.y-7,4.3,3.4,'#568ab5')
    oval(c,paw.x,paw.y-8,3.3,2.5,'#d1f4ff')
    oval(c,paw.x-1,paw.y-9,1,1,'white')
    c.restore()
  }
  if(melt===1)return
  const x=127+6*(1-v)+16*Math.sin(v*3*Math.PI)*(1-v)
  const y=36+143*v+5*melt
  c.save()
  fade(c,1-melt)
  flake(c,x,y,10.5-8*melt,v*2.45,true)
  c.restore()
}
function snowFloor(c:Ctx) {
  c.beginPath();c.moveTo(48,250)
  c.bezierCurveTo(75,226,114,239,146,233)
  c.bezierCurveTo(183,226,271,225,310,247)
  c.bezierCurveTo(316,264,230,267,197,265)
  c.bezierCurveTo(123,268,42,265,48,250)
  finish(c,fabric(c,176,231,176,266,'#e1f6ff','#f7fcff','#93bfde'),'#8bb8d4')
  oval(c,172,248,114,12,fabric(c,171,236,172,260,'#c6e7fb','#f9ffff','#e3f4ff'))
  paintPropMaterial(c,'powderSnow',58,236,228,24)
  oval(c,178,242,64,5,'#91bbd488')
}
function printSteps(c:Ctx,t:number,shower:boolean,heavy:boolean){
  for(const [i,step] of steps.entries()){
    const {x,y,at}=step
    if(t<=at)continue
    const press=ease(t,at,at+.026)
    const cover=shower?ease(t,.56+.07*i,(heavy?.71:.79)+.07*i):0
    c.save();c.translate(x,y)
    // A moving, hard snow edge covers the marks left to right; no alpha crossfade.
    c.beginPath();c.rect(-13+26*cover,-13,28,26);c.clip()
    c.rotate(i?.24:-.24)
    c.scale(.72+.28*press,.65+.35*press)
    for(const [px,py,rx,ry] of [[0,2,5.2,3.7],[-6,-1.6,1.95,2.25],[-2.4,-4.7,1.85,2.25],[2.4,-4.7,1.85,2.25],[6,-1.6,1.95,2.25]]){
      oval(c,px,py+.9,rx+.6,ry+.4,'#feffff')
      oval(c,px,py,rx,ry,'#639bbc')
      oval(c,px,py+.65,rx*.84,ry*.72,'#83b5d5')
    }
    c.restore()
    if(t<at+.095){
      const u=(t-at)/.095
      c.save();fade(c,1-u)
      for(let k=0;k<6;k++){
        const side=k%2?1:-1
        oval(c,x+side*(6+(k+4)*u*1.8),y-2-(5+k)*Math.sin(u*Math.PI),1.9,1.9,'#effcff')
      }
      c.restore()
    }
    if(cover>0){
      c.save();fade(c,cover)
      oval(c,x-11+11*cover,y,12*cover,6,'#f3fcff')
      c.restore()
    }
  }
}
function squall(c:Ctx,t:number,heavy:boolean){
  const gust=hold(t,.49,.56,.76,.88)
  if(!gust)return
  c.save();fade(c,gust)
  for(let i=0;i<(heavy?32:19);i++){
    const f=((t-.48)*(heavy?5.2:4.2)+i*.319)%1
    const x=38+256*f,y=216+i%6*7+5*Math.sin(7*f+i)
    c.save();fade(c,hold(f,0,.09,.87,1))
    c.beginPath();c.moveTo(x-16,y-4);c.quadraticCurveTo(x,y+3,x+13,y)
    c.lineWidth=i%3?1.8:3;c.strokeStyle='#effcff';c.stroke()
    oval(c,x+15,y,2.6,2.2,'#fff')
    c.restore()
  }
  c.restore()
}

// Front drift masks real Kuro geometry, first slipping away at one shoulder and
// then opening two independent pockets for the paws. Never scale the animal.
function drift(c:Ctx,t:number){
  const shoulder=ease(t,.245,.365),head=ease(t,.315,.465)
  const left=ease(t,.47,.58),right=ease(t,.58,.69),end=ease(t,.78,.96)
  const a=108+76*shoulder+14*head+34*left+25*end
  const b=109+85*head+14*right+43*end
  const d=109+91*head+32*right+24*end
  const edge=169+34*head+44*end
  c.save();fade(c,hold(t,0,.086,.84,.97))
  c.beginPath()
  c.moveTo(34,248)
  c.bezierCurveTo(51,221,62,edge-15,100,edge)
  c.bezierCurveTo(116,edge,119,a+3,149,a)
  c.bezierCurveTo(163,a+2,163,b,185,b)
  c.bezierCurveTo(201,b+1,199,d+4,216,d)
  c.bezierCurveTo(250,d+3,240,edge+7,268,edge)
  c.bezierCurveTo(312,edge-2,306,228,328,251)
  c.bezierCurveTo(314,275,49,276,34,248)
  const grad=c.createLinearGradient(0,188,0,268)
  grad.addColorStop(0,'#f4fbff');grad.addColorStop(.68,'#e4f5ff');grad.addColorStop(1,'#aed3ec')
  finish(c,grad,'#86b5d6',1.9)
  paintPropMaterial(c,'powderSnow',33,102,297,171)
  c.clip()
  path(c,[51,240,89,234,113,241],'#cee8f6',3)
  c.beginPath();c.moveTo(36,248);c.bezierCurveTo(117,278,180,232,294,251)
  c.strokeStyle='#f8fdff';c.lineWidth=3;c.stroke()
  for(const [x,y] of [[83,224],[96,211],[138,247],[249,235],[276,224],[267,211]]){
    oval(c,x,y,2.25,1.65,'#b4d6ec')
    oval(c,x+2,y-2,2,1.3,'#fff')
  }
  c.restore()
  // The powder moves only when a shoulder or paw parts the drift.
  for(const [x,y,at] of [[141,160,.31],[125,211,.535],[243,211,.645]]){
    const u=(t-at)/.12
    if(u<=0||u>=1)continue
    c.save();fade(c,1-u)
    for(let i=0;i<7;i++){
      oval(c,x+(x<180?-1:1)*(i+4)*u*3,y-18*Math.sin(u*Math.PI)+i*2,2+i%3,2+i%3,'#f6fcff')
    }
    c.restore()
  }
}
function grains(c:Ctx,t:number,front:boolean){
  const frost=fabric(c,52,41,206,211,'#e1f8ff','#faffff','#d7eeff')
  function grain(x:number,y:number,r:number){
    shape(c,[x-r,y-1,x-.2,y-r,x+r,y,x+.5,y+r,x-r,y+1],frost,'#6899bc',.85)
    // A small lower facet reads even on a bright desktop.
    if(r>1.8)shape(c,[x-r*.8,y,x+r*.65,y-.1,x+.5,y+r*.8],'#98bfde')
  }
  if(!front){
    for(let i=0;i<19;i++){
      const u=(t*3.1+i*.387+i*i*.0759)%1
      c.save();fade(c,hold(u,0,.08,.87,1))
      grain(53+(i*.613%1)*238+13*u,37+204*u,1.45+i%2*.6)
      c.restore()
    }
  }else if(t<.5){
    for(let i=0;i<3;i++) {
      const v=Math.min(1,t/(.34+i*.035))
      grain(218-i*5+13*(1-v),139+i*1.5-97*(1-v*v),3-i*.45)
    }
  }else{
    const u=(t-.5)/.22
    if(u>=1)return
    c.save();fade(c,1-ease(u,.42,1))
    for(let i=0;i<11;i++){
      const angle=-1.18+i*.21, speed=55+(i%4)*12
      const r=(1-(1-u)**2)*speed
      grain(216+Math.cos(angle)*r,138+Math.sin(angle)*r+38*u*u,1.55+i%3*.63)
    }
    c.restore()
  }
}

// Forecast cue: a pair of knitted mittens, deliberately no live snow or change of dress.
function mittens(c:Ctx,t:number){
  const x=110-20*push(t)
  c.save(); c.translate(x,237)
  oval(c,0,8,35,5,'#293b542a')
  c.beginPath();c.moveTo(-24,-3);c.bezierCurveTo(-41,-25,34,-34,32,-3)
  c.strokeStyle='#ad4d57';c.lineWidth=1.8;c.stroke()
  for(const side of [-1,1]){
    c.save();c.translate(side*11,0);c.rotate(side*(.58+.23*push(t)))
    c.beginPath();c.moveTo(-9,3)
    c.lineTo(-9,-10);c.bezierCurveTo(-9,-25,9,-24,9,-10)
    c.lineTo(9,-7);c.bezierCurveTo(14,-14,19,-7,12,0)
    c.lineTo(8,4)
    finish(c,glaze(c,-1,-10,14,'#ffb691',side<0?'#ce5654':'#f27867','#942f46'),'#873e48')
    paintPropMaterial(c,'knit',-10,-23,29,28)
    path(c,[-6,-8,-3,-5,0,-8,3,-5,6,-8],'#fff3ce',1.8)
    rect(c,-11,1,22,8,3,fabric(c,-9,1,8,9,'#fff6d2','#ffe8be','#cb865d'),'#9c5552')
    paintPropMaterial(c,'fleece',-11,1,22,8)
    for(let i=-6;i<9;i+=4)path(c,[i,3,i,7],'#dca579',1)
    c.restore()
  }
  c.restore()
}
function rain(c:Ctx,t:number,x:number,y:number,w:number,h:number,n:number){
  for(let i=0;i<n;i++){
    const u=(i*.383+i*i*.0777+t*(4.7+(i%4)*.46))%1
    const px=x+(w-19)*(i*.627%1)+18*(1-u),py=y+(h-18)*u
    c.save();fade(c,hold(u,0,.13,.92,1))
    path(c,[px,py,px-3,py+10+(i%4)*2],i%2?'#8cbedac9':'#6b98c69e',i%2?1.55:2.05)
    c.restore()
  }
}
function thunderBack(c:Ctx,t:number,severe:boolean){
  const {s,peek}=storm(t,severe)
  rain(c,t,44,68,273,172,severe?48:36)
  // Single small, slow-edged flash confined to the left cloud. No audio or screen wash.
  const strength=hold(s,.09,.25,.4,.75)
  // Retain a quiet, static bolt after the pulse, including at the reduced-motion peek.
  c.save();fade(c,.76+.24*strength)
  if(strength>0){c.save();fade(c,strength);oval(c,90,83,21,25,'#ffd47455');c.restore()}
  shape(c,[91,60,79,87,88,84,78,107,104,74,94,78,102,60],'#ffdc79','#a97e4f')
  c.restore()
  c.beginPath();c.moveTo(63,71)
  c.bezierCurveTo(42,71,46,49,64,49)
  c.bezierCurveTo(68,29,91,26,99,41)
  c.bezierCurveTo(113,35,124,44,124,53)
  c.bezierCurveTo(142,51,143,72,128,72)
  finish(c,fabric(c,78,33,98,74,'#ccdae7',severe?'#78899f':'#93a8bd',severe?'#38435b':'#566782'),'#54657d')
  paintPropMaterial(c,'cloud',46,29,96,45)
  c.beginPath();c.moveTo(71,47);c.quadraticCurveTo(82,32,94,45)
  c.strokeStyle='#bfccdc';c.lineWidth=2.2;c.stroke()
  const open=hold(s,.56,.99,peek+.98,peek+1.52)
  c.save();fade(c,open)
  oval(c,193,252,102,9,'#44526440')
  c.beginPath();c.rect(90,140,201,113);c.clip()
  c.translate(0,111*(1-open))
  shape(c,[101,166,122,142,263,142,285,166,262,205,120,205],fabric(c,165,143,165,186,'#b97e51','#7b492e','#553427'),'#6b4b34')
  c.restore()
}
function box(c:Ctx,t:number,severe:boolean){
  const {s,peek,ear,face,tuck}=storm(t,severe)
  const open=hold(s,.56,.99,peek+.98,peek+1.52)
  if(!open)return
  const up=ease(s,.74,1.19)*(1-face)
  const x=257+26*tuck
  const l=170-(104-75*ear)*up,r=170-104*up
  const ink='#704932'
  c.save()
  c.beginPath();c.rect(85,59,206,196);c.clip()
  c.translate(0,111*(1-open))
  // The hinged front flap travels past the face; its left corner yields first.
  shape(c,[104,173,104,l,x-16,r,x-16,171],fabric(c,165,r,162,174,'#fcdb9f','#dea369','#ad7042'),ink,1.9)
  if(up>.12)paintPropMaterial(c,'paper',104,r,x-120,174-r)
  shape(c,[x-16,r,x+2,r+13,x+2,178,x-16,173],'#b98050',ink,1.8)
  path(c,[106,l+3,x-18,r+3],'#ffdca1',2.6)
  if(up>.08){
    c.save();fade(c,ease(up,.08,.38))
    path(c,[118,l+9,126,l+9,130,l+15],'#bc8054')
    path(c,[x-47,r+14,x-32,r+22],'#c08955')
    c.restore()
  }
  // Main box, tape, corrugation and stamped handling arrows.
  shape(c,[103,166,x-16,166,x-16,253,103,253],fabric(c,104,178,x-20,248,'#f3be83','#dda261','#b37947'),ink,2)
  paintPropMaterial(c,'paper',103,166,x-119,87)
  shape(c,[x-16,166,x+3,157,x+3,243,x-16,253],fabric(c,x-16,165,x+13,241,'#be824c','#aa6939','#854d33'),ink,2)
  shape(c,[104,181,x-19,181,x-23,189,104,194],'#723e2452')
  shape(c,[104,165,89,185,x-27,185,x-15,165],fabric(c,140,165,143,185,'#ffe2a8','#f0bf89','#cc8a55'),ink,1.8)
  paintPropMaterial(c,'paper',89,165,x-103,20)
  path(c,[93,183,x-29,183],'#ffdaa6',1.8)
  shape(c,[161,166,184,166,172,184,149,184],'#ffde9b')
  shape(c,[161,186,184,186,184,214,179,211,175,216,168,212,161,216],'#e9b97c')
  rect(c,116,207,28,29,3,'#f7dbad',ink)
  for(const xx of [125,135]){
    path(c,[xx,227,xx,215],ink,1.9)
    path(c,[xx-3,219,xx,215,xx+3,219],ink,1.9)
  }
  path(c,[121,230,139,230],ink,1.5)
  path(c,[x-53,235,x-30,235],'#ac7349',2.25)
  path(c,[x-53,240,x-41,240],'#ac7349',1.5)
  path(c,[108,248,x-20,248],'#c08355',1.2)
  c.restore()
}

// Each faceted hailstone has a single descent, exactly two damped arcs and then rolls away.
function ice(c:Ctx,u:number,x:number,heavy:boolean){
  if(u<-.205||u>.29)return
  const arc=(v:number)=>4*v*(1-v)
  const lift=u<0?-789*u:u<.12?26*arc(u/.12):u<.2?10*arc((u-.12)/.08):0
  const dx=u<0?-66*u:88*u
  c.save();c.translate(x+dx,219-lift);fade(c,hold(u,-.205,-.17,.218,.29))
  c.rotate(u*14)
  if(heavy)c.scale(1.34,1.34)
  shape(c,[-5,-2,-1,-5,4,-3,5,2,1,5,-4,3],'#f4feff','#46789b',1.35)
  shape(c,[-4,2,1,0,4,-2,4,2,1,4],'#92c5e5')
  path(c,[-2,-2,0,-3],'white',1.2)
  c.restore()
  for(const hit of [0,.12,.2]){
    const v=(u-hit)/.042
    if(v<0||v>=1)continue
    c.save();fade(c,1-v)
    const cx=x+dx
    path(c,[cx-5,219,cx-9-4*v,213-3*v],'#4786a9',1.7)
    path(c,[cx+5,219,cx+8+5*v,213-3*v],'#4786a9',1.7)
    c.restore()
  }
}
function windowScene(c:Ctx,t:number,heavy:boolean,night:boolean){
  const frame='#506b80'
  rect(c,31,47,126,188,10,fabric(c,31,47,156,229,'#eff9ff','#a9cada','#6e9ab6'),frame)
  c.save()
  c.beginPath();c.roundRect(37,53,114,173,6);c.clip()
  const sky=c.createLinearGradient(0,50,0,224)
  sky.addColorStop(0,night?'#414e78':'#6895b2');sky.addColorStop(1,night?'#788ba7':'#bedcef')
  c.fillStyle=sky;c.fillRect(37,52,114,174)
  rain(c,t,42,53,103,163,17)
  for(const [time,x] of [[.24,62],[.345,110],[.57,73],[.785,94]])ice(c,t-time,x,heavy)
  if(heavy)for(const [time,x] of [[.18,107],[.32,47],[.49,120],[.71,51],[.89,113]])ice(c,t-time,x,heavy)
  // Only the exterior receives precipitation. The lens lies behind both sash and cat.
  const x=pane(t)
  c.beginPath();c.rect(x,54,62,170)
  c.fillStyle=fabric(c,x,54,x+62,224,'#f0ffff24','#b0dcef0a','#59738f3a');c.fill()
  paintPropMaterial(c,'rainGlass',x,54,62,170)
  path(c,[x+9,115,x+39,63],'#f0fcff73',3.4)
  path(c,[x+12,129,x+34,91],'#f0fcff73',1.9)
  path(c,[45,148,89,73],'#ebfaff40',4)
  path(c,[45,165,64,132],'#ebfaff40',2)
  c.restore()
  rect(c,93,49,6,176,2,'#d9eff6',frame)
  rect(c,x-4,51,8,174,2,'#deeff7',frame)
  rect(c,x-6,174,12,21,4,'#c88451','#7c512e')
  path(c,[x-2,177,x-2,188],'#f6dab2',2)
  rect(c,26,224,137,13,4,'#9b6850','#634332')
  rect(c,25,223,139,7,3,fabric(c,25,223,25,230,'#ffe3ab','#ecc598','#c98550'),'#755138')
  paintPropMaterial(c,'walnut',25,223,139,7)
  path(c,[34,225,143,225],'#ffedcd',1.3)
}

/** Paint back → offscreen native KuroCat → front, all using the same elapsed fraction. */
export function drawWeatherSnow(ctx:CanvasRenderingContext2D,id:string,t:number,w:number,h:number,layer:Layer,intensity?:string,isDay?:boolean|null):boolean{
  if(!scenes.has(id))return false
  if(t>=1)return true
  ctx.save()
  try{
    ctx.scale(w/360,h/320)
    ctx.lineCap='round'
    ctx.lineJoin='round'
    fade(ctx,hold(t,0,.06,.89,1))
    const front=layer==='front'
    const heavy=intensity==='heavy'
    if(!front&&isDay===false&&id!=='forecast-snow')drawNightAir(ctx)
    switch(id){
      case 'light-snow':
        snowfall(ctx,t,layer,13)
        if(front)catchFlake(ctx,t)
        break
      case 'snow':
      case 'snow-showers':
        if(!front)snowFloor(ctx)
        if(id==='snow-showers')snowfall(ctx,t,layer,heavy?46:29,heavy?73:40)
        else snowfall(ctx,t,layer,29)
        if(front){
          printSteps(ctx,t,id==='snow-showers',heavy)
          if(id==='snow-showers')squall(ctx,t,heavy)
        }
        break
      case 'heavy-snow':
        if(front)drift(ctx,t)
        snowfall(ctx,t,layer,57,58)
        break
      case 'snow-grains':
        grains(ctx,t,front)
        break
      case 'forecast-snow':
        if(!front)mittens(ctx,t)
        break
      case 'hail':
        if(!front)windowScene(ctx,t,heavy,isDay===false)
        break
      default:
        if(front)box(ctx,t,id==='severe-thunder')
        else thunderBack(ctx,t,id==='severe-thunder')
    }
    return true
  }finally{
    ctx.restore()
  }
}
