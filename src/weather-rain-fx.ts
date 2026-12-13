// Weather theatre in the original KuroCat 360 × 320 rig. All time is cue progress.
// Draw back, then the one hideDesk renderer frame using weatherRainPose, then front.
import {canopyPanels,fabric,glaze} from './weather-material.ts'
import {paintPropMaterial} from './cat25-prop-material.ts'
import {drawNightAir} from './weather-fair-fx.ts'
type C = CanvasRenderingContext2D
type Pt = { x: number; y: number }
const scenes = new Set(['fog','rime-fog','drizzle','light-rain','rain','heavy-rain',
  'rain-showers','violent-showers','freezing-drizzle','freezing-rain','forecast-rain','rain-clears'])
const tau = Math.PI * 2
const weight = (intensity:string) => intensity==='light' ? .8 : intensity==='heavy' ? 1.2 : 1
const unit = (n: number) => Math.max(0, Math.min(1, n))
const phase = (t: number, a: number, b: number) => unit((t - a) / (b - a))
function ease(t: number, a: number, b: number) {
  const x = phase(t, a, b)
  return x*x*(3-2*x)
}
const pulse = (t: number, a: number, b: number, c: number, d: number) =>
  ease(t,a,b)*(1-ease(t,c,d))
const point = (x: number,y: number): Pt => ({x,y})
function between(a: Pt, b: Pt, f: number): Pt {
  return point(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f)
}
const bootHit = .36
const dripHit = .30
const rimRelease = .12
const rimDrops = [.50,.69,.83]
const tapHit = .57
const wipe = (t: number) => ease(t,.38,.55)
const frostRecoil=(t:number)=>pulse(t,.50,.552,.568,.658)
const rainReturn=(strong:boolean,k:number)=>strong?.49:k<1?.54:.51
const forecastGrip = (t: number) => point(151-33*ease(t,.30,.62),229-10*pulse(t,.30,.42,.50,.62))
const towelUp = (t: number) => pulse(t,.57,.68,.83,.94)
const towelAt = (t: number) => between(point(129,212),point(186+15*Math.sin((t-.68)*36),154),towelUp(t))
const coatShake = (t: number) => Math.sin((t-.34)*53)*pulse(t,.34,.39,.49,.55)
const skirtPuddle = (t: number) => pulse(t,.48,.72,.82,.98)
const retreat = (t: number) => pulse(t,.17,.35,.82,.98)
function umbrellaGrip(id: string, t: number) {
  if (id==='light-rain') {
    const raise = ease(t,.25,.37)
    return point(126-3*raise+22*skirtPuddle(t),227-30*raise)
  }
  const heavy = id==='heavy-rain'
  const lower = heavy ? ease(t,.13,.32) : ease(t,.27,.45)
  return point(123-11*lower+(heavy ? 13*retreat(t) : 0),197+31*lower)
}

// Paw targets are absolute, not spring goals. The same contacts position the props below.
export function weatherRainPose(id: string, t: number, intensity='moderate') {
  if (!scenes.has(id)) return undefined
  t = unit(t)
  const p = {
    bodyShiftX:0,bodyTilt:0,headYaw:0,headPitch:0,headOffsetY:0,headTilt:0,
    eyeGazeX:0,eyeGazeY:0,pupilScale:1,blinkProgress:0,earFold:0,earTwitch:0,
    tailFlickX:0,tailFlickY:0,leftPaw:point(164,235),rightPaw:point(204,235),
    leftPawActive:false,rightPawActive:false
  }
  const beat = (a:number,b:number,c:number,d:number) => pulse(t,a,b,c,d)
  // At each cue length, three percent gives about a tenth of a second of eye lead.
  const look = (x:number,y:number,a=.02,b=.13,c=.77,d=.94) => {
    const eyes=beat(a,b,c,d), head=beat(a+.03,b+.03,c+.03,d+.03)
    p.eyeGazeX+=x*eyes; p.eyeGazeY+=y*eyes
    p.headYaw+=x*head*.86; p.headPitch+=y*head*.74
  }
  const left = (target:Pt,f:number) => {
    p.leftPaw=between(point(164+p.bodyShiftX,235),target,f)
    p.leftPawActive=f>.001
  }
  const right = (target:Pt,f:number) => {
    p.rightPaw=between(point(204+p.bodyShiftX,235),target,f)
    p.rightPawActive=f>.001
  }
  switch (id) {
    case 'fog':
    case 'rime-fog': {
      const cold=id==='rime-fog', lean=beat(.09,.23,.52,.74)
      look(-.78,.36)
      p.bodyShiftX=-12*lean; p.bodyTilt=-.09*lean; p.headOffsetY=7*lean
      const flinch=cold?frostRecoil(t):0,warm=cold?beat(.56,.66,.80,.93):0
      const rub=3.6*Math.sin((t-.66)*Math.PI/.06)*beat(.66,.685,.788,.82)*warm
      // Watch the clearing as it follows the pad. Only the frozen pane bites back.
      p.eyeGazeX+=.32*beat(.27,.36,.38,.55)-.13*beat(.38,.55,.58,.71)
      left(between(point(147-45*wipe(t)+37*flinch,169-6*wipe(t)-14*flinch),point(177,190+rub),warm),
        beat(.27,.38,cold?.80:.57,cold?.93:.76))
      right(point(191,190-rub),warm)
      p.headTilt=-.11*lean+.13*warm+.16*flinch
      p.headOffsetY-=6*flinch
      p.blinkProgress=.48*beat(.17,.25,.28,.37)+Math.max(.86*flinch,.77*warm)
      p.earFold=.48*warm+.32*flinch
      p.pupilScale+=.22*beat(.4,.51,.57,.66)
      p.tailFlickY=-14*beat(.58,.73,.8,.98)
      break
    }
    case 'drizzle': {
      look(-.85,-.48,.01,.09,.11,.19)
      look(-.76,.70,.115,.21,.74,.93)
      const back=beat(.60,.72,.8,.96)
      const tremor=phase(t,.32,.52)
      p.bodyShiftX=12*back
      const flick=weight(intensity)*Math.sin(tau*2*tremor)
      left(point(120+4*flick,204-7*flick),
        beat(.13,.26,.53,.64))
      p.headTilt=-.17*beat(.18,.31,.51,.67)
      p.blinkProgress=.83*beat(.30,.33,.36,.40)
      p.earTwitch=4*beat(.33,.37,.52,.59)*Math.sin(t*48)
      p.tailFlickY=-17*beat(.65,.77,.85,.99)
      break
    }
    case 'light-rain': {
      look(-.74,.84,.02,.10,.21,.33)
      look(-.35,-.78,.22,.37,.43,.53)
      look(-.68,.61,.44,.57,.78,.94)
      const pass=skirtPuddle(t)
      p.bodyShiftX=22*pass
      p.bodyTilt=.085*pass; p.headTilt=.12*pass
      p.blinkProgress=.59*beat(.36,.39,.41,.46)
      p.earTwitch=2.3*beat(.49,.53,.55,.62)-1.6*beat(.68,.72,.74,.8)
      left(umbrellaGrip(id,t),beat(.12,.24,.85,.98))
      right(point(204+22*pass,235-16*beat(.46,.57,.59,.70)),beat(.43,.48,.69,.74))
      p.tailFlickX=-21*beat(.56,.73,.76,.89)+10*beat(.80,.89,.9,.99)
      p.tailFlickY=-15*beat(.62,.76,.83,.98)
      break
    }
    case 'rain': {
      look(-.58,.86)
      const step=beat(.13,.30,.69,.90)
      const lift=beat(.12,.24,.26,bootHit)
      const recover=beat(.63,.71,.76,.91)
      p.bodyShiftX=-9*step; p.bodyTilt=-.08*step
      left(point(124,235-29*lift-14*recover),step)
      p.headOffsetY=12*beat(bootHit,.43,.65,.81)
      p.headTilt=-.19*beat(.4,.53,.70,.88)
      p.blinkProgress=.80*beat(.36,.39,.41,.44)
      p.earTwitch=-2.2*beat(.38,.42,.44,.52)
      p.pupilScale+=.21*beat(.44,.51,.64,.77)
      p.tailFlickY=-22*beat(.35,.47,.60,.83)
      break
    }
    case 'heavy-rain': {
      const shake=coatShake(t), warm=towelUp(t)
      look(-.79,-.35,.01,.09,.17,.30)
      look(-.53,.68,.20,.32,.58,.74)
      p.bodyShiftX=13*retreat(t)
      p.bodyTilt=.10*shake; p.headTilt=.17*shake-.14*warm
      p.headOffsetY=6*retreat(t); p.earFold=.55*retreat(t)
      p.blinkProgress=.77*beat(.34,.40,.49,.56)+.96*warm
      const hold=beat(0,.05,.36,.52)
      left(umbrellaGrip(id,t),hold)
      if(t>=.52) {
        const towel=towelAt(t)
        left(point(towel.x-8,towel.y+11),beat(.52,.57,.91,.98))
      }
      p.tailFlickX=-16*beat(.35,.49,.54,.7)
      break
    }
    case 'rain-showers':
    case 'violent-showers': {
      const strong=id==='violent-showers'
      const restart=rainReturn(strong,weight(intensity))
      const peek=beat(.32,.46,.53,strong?.59:.65)
      const recoil=beat(.53,strong?.60:.67,.75,.94)
      look(-.92,-.37,.24,.36,.58,.85)
      p.bodyShiftX=-21*peek+9*weight(intensity)*recoil; p.bodyTilt=-.16*peek+.08*recoil
      p.headOffsetY=-4*peek+11*recoil
      p.headTilt=-.2*peek; p.blinkProgress=beat(.53,.57,.62,.69)
      p.earFold=.72*recoil; p.pupilScale+=.3*peek; p.tailFlickY=-17*beat(.57,.65,.71,.89)
      const test=beat(.335,.455,restart,restart+(strong?.065:.105))
      left(point(86,188),test)
      p.leftPaw.y-=12*beat(restart,restart+.032,restart+.05,restart+.115)
      p.eyeGazeY+=.93*beat(.32,.435,restart,restart+.09)
      p.earTwitch=-2.5*beat(restart,restart+.046,restart+.055,restart+.115)
      break
    }
    case 'freezing-drizzle':
    case 'freezing-rain': {
      look(-.77,.73)
      const thin=id==='freezing-drizzle'
      const slip=beat(.45,.53,thin?.55:.59,thin?.66:.73), brace=beat(.46,.55,.61,.76)
      const dry=beat(.64,.79,.84,.98)
      p.bodyShiftX=-6*beat(.34,.44,.60,.71)+14*dry
      left(point(134-(thin?15:24)*weight(intensity)*slip,235-13*beat(.62,.68,.73,.80)),beat(.30,.44,.62,.80))
      p.leftPaw.y-=16*beat(.30,.36,.37,.44)
      p.bodyTilt=(thin?-.06:-.11)*brace; p.headOffsetY=(thin?6:12)*brace
      p.headTilt=thin?.16*beat(.54,.62,.68,.81):-.13*brace
      p.pupilScale+=.41*slip
      p.blinkProgress=.66*beat(.61,.66,.69,.76)
      p.earFold=.6*brace; p.tailFlickX=28*beat(.46,.54,.64,.83)
      p.tailFlickY=-23*beat(.48,.56,.68,.88)
      break
    }
    case 'forecast-rain':
      look(-.68,.79)
      left(forecastGrip(t),beat(.11,.28,.64,.82))
      p.bodyTilt=-.12*beat(.29,.55,.61,.80)
      p.headOffsetY=8*beat(.61,.71,.74,.83)
      p.blinkProgress=.77*beat(.68,.72,.76,.83)
      break
    case 'rain-clears': {
      look(-.76,-.58,.01,.10,.13,.26)
      look(-.75,.63,.16,.32,.77,.93)
      left(umbrellaGrip(id,t),beat(0,.05,.43,.52))
      if(t>=.52)left(point(120,197),beat(.52,tapHit,.61,.74))
      p.eyeGazeY+=.28*beat(.58,.68,.72,.80)
      p.earTwitch=2*beat(tapHit,.61,.64,.71)
      p.blinkProgress=.81*beat(.695,.733,.75,.815)
      p.headTilt=-.15*beat(.4,.56,.63,.78)
      p.tailFlickY=-12*beat(.58,.73,.81,.96)
      break
    }
  }
  // An inactive paw must stay at its rest coordinates: the renderer also checks distance.
  if(!p.leftPawActive)p.leftPaw=point(164,235)
  if(!p.rightPawActive)p.rightPaw=point(204,235)
  return p
}

const sea='#467891', milk='#f5ffff', dew='#9ce2f4', ink='#65526a'
function oval(c:C,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient,stroke?:string) {
  c.beginPath(); c.ellipse(x,y,rx,ry,0,0,tau)
  c.fillStyle=fill; c.fill()
  if(stroke){c.strokeStyle=stroke;c.stroke()}
}
function line(c:C,color:string,width:number,x:number,y:number,x2:number,y2:number) {
  c.beginPath(); c.moveTo(x,y); c.lineTo(x2,y2)
  c.strokeStyle=color; c.lineWidth=width; c.stroke()
}
function bead(c:C,x:number,y:number,r:number,falling=false) {
  c.lineWidth=1.15
  // Subpixel spray stays a single paint; resolved beads refract the sky.
  const water=r>2.7?glaze(c,x,y,r*1.27,'#ffffff','#9be4ed','#4e89b4'):dew
  if(falling){
    c.beginPath(); c.moveTo(x,y-1.8*r)
    c.bezierCurveTo(x-.2*r,y-r,x-1.1*r,y-.4*r,x-r,y+.2*r)
    c.bezierCurveTo(x-.85*r,y+1.4*r,x+.85*r,y+1.4*r,x+r,y+.2*r)
    c.quadraticCurveTo(x+r,y-.42*r,x,y-1.8*r)
    c.fillStyle=water; c.fill(); c.strokeStyle=sea; c.stroke()
  }else oval(c,x,y,r,r*.86,water,sea)
  oval(c,x-.31*r,y-.19*r,.29*r,.31*r,milk)
}
function pool(c:C,x:number,rx:number) {
  c.lineWidth=1.55
  oval(c,x,245,rx-1,10,'#33557237')
  oval(c,x,243,rx,10,fabric(c,x,233,x+3,253,'#c6ebfdbb','#6cabcf9e','#a2e8f9d6'),'#598ea6')
  paintPropMaterial(c,'puddle',x-rx,233,rx*2,20)
  line(c,'#f1ffff',2,x-rx*.83,241,x-rx*.52,241)
  line(c,'#edffff',1.65,x+rx*.33,247,x+rx*.68,247)
}
function ripple(c:C,x:number,y:number,u:number,r:number) {
  if(u<0 || u>=1)return
  c.save(); c.globalAlpha*=1-u*u
  const a=2+(r-2)*(1-(1-u)**2)
  c.lineWidth=1.5
  oval(c,x,y,a,a*.20,'transparent','#5689ab')
  c.beginPath(); c.ellipse(x,y-.5,a,a*.2,0,.2,2.6)
  c.strokeStyle=milk; c.stroke(); c.restore()
}
// Reuse the landing point of each parabolic flight as its own wave origin.
function splash(c:C,t:number,start:number,x:number,y:number,size:number,ground=243) {
  if(t<start || t>start+.37)return
  for(let i=0;i<6;i++){
    const sign=i%2?1:-1, pair=Math.floor(i/2)
    const dx=sign*(13+pair*9)*size
    const duration=.11+pair*.019+(ground-y)*.0006
    const u=(t-start)/duration
    if(u<=1) {
      const h=(18+pair*6)*size
      bead(c,x+dx*u,y+(ground-y)*u*u-4*h*u*(1-u),(3.1-pair*.44)*size)
    } else if(pair!==1)ripple(c,x+dx,ground,(t-start-duration)/.19,12*size)
  }
}
function falling(c:C,t:number,start:number,end:number,x:number,from:number,to:number,r:number) {
  if(t>=start && t<end)bead(c,x,from+(to-from)*phase(t,start,end)**2,r,true)
}
function curtain(c:C,t:number,count:number,edge:number,speed:number) {
  // A hard clip, not transparency alone, prevents slanted streaks entering the shelter.
  c.save(); c.beginPath();c.rect(22,26,edge-22,216);c.clip()
  for(let i=0;i<count;i++){
    const n=(i*37+13)%97
    // Use independent x, y and velocity sequences. Correlated offsets form diagonal bands.
    const u=(t*speed*(.9+((i*19+7)%31)/105)+((i*i*29+i*17+5)%101)/101)%1
    const x=31+(edge-24)*(n/97)-15*u,y=25+233*u
    const len=8+(n%8)+(speed>8?6:0)
    line(c,i%3?'rgba(53,123,171,.81)':'rgba(118,190,226,.95)',i%3?1.95:2.85,
      x,y,x-len*.085,y+len)
    if(i%7===0)bead(c,x-len*.085,y+len,2.55,true)
  }
  c.restore()
}
function eave(c:C,x:number,right:number) {
  c.beginPath();c.moveTo(x,52); c.lineTo(x+11,38)
  c.lineTo(right,38); c.lineTo(right-5,52); c.closePath()
  c.fillStyle=fabric(c,x,38,x+1,53,'#b7d0d3','#7997a2','#496573')
  c.strokeStyle='#455f71';c.lineWidth=2;c.fill();c.stroke()
  paintPropMaterial(c,'walnut',x,38,right-x,15)
  for(let u=x+22;u<right-5;u+=20)line(c,'#354c5c58',1.4,u,49,u+6,39)
  line(c,'#c5dce1',2,x+13,41,right-6,41)
  line(c,'#775f54',5,x+2,54,right-6,54)
  line(c,'#eac8a4',2,x+4,53,right-6,53)
}
function fog(c:C,t:number,cold:boolean,front:boolean) {
  if(!front){
    c.beginPath();c.roundRect(63,71,107,144,11)
    c.fillStyle=fabric(c,65,73,162,206,'#d8f8ff91','#92acbd52','#7b9cb99d'); c.strokeStyle='#8cabb7'
    c.lineWidth=3;c.fill();c.stroke()
    paintPropMaterial(c,cold?'frost':'rainGlass',63,71,107,144)
    c.save();c.clip()
    for(let i=0;i<3;i++){
      const x=86+i*18+16*Math.sin(5*t+i),y=121+27*i
      line(c,'#acc5cf8c',11,x-38,y+1,x+35,y+1)
      line(c,'#f3fcffcf',7,x-38,y,x+35,y)
    }
    c.restore()
    line(c,'#ecfaff',2.8,76,109,95,85)
    line(c,'#ecfaff',1.8,82,115,92,102)
    line(c,'#7799a4',6,57,216,177,216)
    return
  }
  const breath=ease(t,.16,.34), trail=wipe(cold?Math.min(t,.50):t)
  if(breath>0) {
    c.save(); c.globalAlpha*=breath
    // Remove only the mist layer, not pixels on the shared cat canvas.
    const clear=17*trail*(1-ease(t,.60,.83))
    if(clear>.05){
      c.translate(147,169);c.rotate(.132)
      c.beginPath();c.rect(-115,-120,200,210)
      c.roundRect(-45*trail-clear/2,-clear/2,45*trail+clear,clear,clear/2)
      c.clip('evenodd');c.rotate(-.132);c.translate(-147,-169)
    }
    const r=33*breath
    const g=c.createRadialGradient(124,166,0,124,166,r)
    g.addColorStop(0,'rgba(245,255,255,.94)')
    g.addColorStop(.69,'rgba(212,238,246,.86)')
    g.addColorStop(1,'rgba(171,209,230,0)')
    oval(c,124,166,r,r,g)
    c.restore()
  }
  if(!cold)return
  const shine=frostRecoil(t)
  if(shine>0){
    c.save();c.globalAlpha*=shine
    line(c,milk,2.2,114-8*shine,157,114+8*shine,157)
    line(c,milk,2.2,114,157-9*shine,114,157+9*shine)
    c.restore()
  }
  // A fern growing from the window corner, never a precipitation sprite.
  for(let i=0;i<3;i++){
    const a=-.45-i*.39, u=ease(t,.04+i*.04,.30+i*.04), length=[44,67,45][i]*u
    c.save();c.translate(70,206);c.rotate(a)
    line(c,'#699bbf',3,0,0,length,0);line(c,milk,1.8,0,0,length,0)
    for(let j=9;j<length-2;j+=10){
      const s=Math.min(length-j,9)
      for(const sign of [-1,1])line(c,'#e0fdff',2,j,0,j+s,sign*s*.9)
    }
    c.restore()
  }
}
function runoff(c:C,t:number,x:number,y:number,count:number,gutter=false) {
  for(let i=0;i<count;i++){
    const v=(t*(3+i*.13)+.32-.27*(i%2))%1
    const u=phase(v,.34,1)
    const dx=gutter?14+14*i:14*i
    bead(c,x-dx*(gutter?u:1),y+4+(239-y-4)*u*u,1.3+3*ease(v,0,.34),true)
    ripple(c,x-dx,243,v/.38,10)
  }
}
function drizzle(c:C,t:number,front:boolean,k:number) {
  if(!front) {
    eave(c,72,199); pool(c,105,38*k)
    runoff(c,t,104,54,k<1?1:k>1?3:2)
    ripple(c,120,243,(t-.04)/.18,20)
    return
  }
  for(const [fall,hit] of [[.17,dripHit],[.57,.72],[.79,.94]]) {
    if(t>=fall-.16 && t<fall)bead(c,120,57,(1.4+3.4*ease(t,fall-.16,fall))*k,true)
    falling(c,t,fall,hit,120,58,hit===dripHit?194:239,4.6*k)
    if(hit!==dripHit)ripple(c,120,243,(t-hit)/.15,24*k)
  }
  splash(c,t,dripHit,120,198,.65*k)
}
function ice(c:C,t:number,large:boolean,front:boolean,k:number) {
  if(front){
    falling(c,t,.04,.20,126,49,238,5*k)
    if(large)falling(c,t,.12,.26,112,74,238,4.6*k)
    return
  }
  // Fine rain remains visible beyond the first drops freezing at the paw.
  const count=(large?5:2)+(k>1?3:0)
  for(let i=0;i<count;i++){
    const u=(i*.397+t*(3.2+.27*(i%3)))%1
    const x=93+((i*23)%36)-8*u,y=42+195*u
    c.save();c.globalAlpha*=pulse(u,0,.08,.86,1)
    if(large)line(c,'#6597be',1.8,x+1,y-12,x,y)
    bead(c,x,y,large?3.4:2.6,true)
    c.restore()
  }
  const spread=ease(t,.2,.34)
  if(!spread)return
  const rx=spread*(large?46:29)*k, ry=spread*(large?11:8)*k
  c.save();c.translate(126,243)
  c.beginPath();c.moveTo(-rx,0);c.lineTo(-rx*.63,-ry*.8)
  c.lineTo(rx*.34,-ry);c.lineTo(rx*.87,-ry*.41);c.lineTo(rx,ry*.25)
  c.lineTo(rx*.43,ry);c.lineTo(-rx*.56,ry*.81);c.closePath()
  c.fillStyle=fabric(c,-rx*.5,-ry,-rx*.5,ry,'#f4ffffdb','#addcf7cb','#588bc4ef')
  c.strokeStyle='#5085ac';c.lineWidth=1.65;c.fill();c.stroke()
  if(rx>8)paintPropMaterial(c,'frost',-rx,-ry,rx*2,ry*2)
  c.clip()
  const glint=rx*(-1.5+3*ease(t,.26,.72))
  line(c,milk,5,glint-10,ry,glint+6,-ry);line(c,milk,2,glint-1,ry,glint+15,-ry)
  line(c,'#eaffff',2,-rx*.75,3,rx*.4,ry*.54)
  c.restore()
}
function boot(c:C,paw:Pt,side:number) {
  c.save();c.translate(paw.x,paw.y);c.scale(side,1)
  c.beginPath();c.moveTo(-8,-15);c.lineTo(8,-15);c.lineTo(8,-4)
  c.bezierCurveTo(15,-4,18,1,14,6);c.lineTo(-8,6);c.closePath()
  c.fillStyle=fabric(c,-6*side,-5,11*side,4,'#ffe596','#f2b942','#ce6c2f')
  c.strokeStyle='#855736';c.lineWidth=2;c.fill();c.stroke()
  paintPropMaterial(c,'wetNylon',-9,-16,27,23)
  line(c,'#ffefbc',1.75,9,-2,13,0)
  line(c,'#965333',3,-7,6,14,6);line(c,'#f48a40',5,-8,-15,8,-15)
  line(c,'#ffe9ab',1.8,4,-10,4,-5)
  c.restore()
}
function boots(c:C,t:number,front:boolean) {
  if(!front){
    curtain(c,t,36,304,6);pool(c,124,52)
    ripple(c,124,243,(t-bootHit)/.35,49)
    return
  }
  const p=weatherRainPose('rain',t)!
  boot(c,point(200+p.bodyShiftX,235),1)
  boot(c,p.leftPawActive?p.leftPaw:point(168,235),-1)
  for(const s of [-1,1])splash(c,t,bootHit,124+s*12,242,.88)
}

function canopy(c:C,id:string,t:number,open:number) {
  const grip=umbrellaGrip(id,t)
  // Open up and out in an arc, holding the fabric clear of the face.
  const center=grip.x-10+59*open*open, top=18+(grip.y-125)*(1-open)**3
  const radius=11+81*open, height=45+33*(1-open)**2
  const edge=top+height
  // Anchor at the left spoke, clear of the pupil even while opening.
  line(c,ink,3.7,center-44*open,edge-5,grip.x,grip.y)
  line(c,'#ffefe0d4',1.1,center-44*open-.6,edge-4,grip.x-.6,grip.y-2)
  c.beginPath();c.moveTo(grip.x,grip.y)
  c.bezierCurveTo(grip.x-3,grip.y+11,grip.x-14,grip.y+8,grip.x-13,grip.y)
  c.strokeStyle='#86596e';c.lineWidth=4;c.stroke()
  c.beginPath();c.moveTo(center-radius,edge)
  c.bezierCurveTo(center-radius*.89,top+height*.28,center-radius*.47,top,center,top)
  c.bezierCurveTo(center+radius*.47,top,center+radius*.89,top+height*.28,center+radius,edge)
  for(let j=0;j<4;j++){
    const x=center+radius*(1-j*.5)
    c.quadraticCurveTo(x-radius*.25,edge-2-10*open,x-radius*.5,edge)
  }
  const shade=fabric(c,center-radius*.52,top,center+radius*.48,edge,'#ffd3bc','#e78990','#9d4162')
  c.closePath();c.fillStyle=shade;c.strokeStyle=ink;c.lineWidth=2.3;c.fill();c.stroke()
  paintPropMaterial(c,'wetNylon',center-radius,top,radius*2,height)
  canopyPanels(c,center,top,radius,height)
  for(let s=-1;s<=1;s++){
    c.beginPath();c.moveTo(center,top+1)
    c.quadraticCurveTo(center+s*radius*.42,top+height*.24,center+s*radius*.5,edge-2)
    c.lineWidth=1.75;c.strokeStyle='#ffd6bc';c.stroke()
  }
  if(open<.45)line(c,ink,4,center-radius*.72,edge-26,center+radius*.72,edge-25)
  oval(c,center,top-2,3.7,3,ink)
  if(id==='light-rain'){
    for(let i=0;i<4;i++){
      const u=ease(t,.39+.024*i,.46+.024*i)
      if(!u)continue
      const s=(i-1)*.44
      bead(c,center+s*radius*u,top+u*(18+25*s*s),3*u)
    }
    for(const release of rimDrops){
      const u=phase(t,release-.11,release)
      if(u>0&&u<1)bead(c,center-radius*(.45+.55*u),top+(edge-top)*(.25+.75*u*u),3.9*ease(u,0,.5))
    }
  }
}
function forecast(c:C,t:number) {
  // The folded fabric lies near the ground. The paw moves it only after reaching the hook.
  const p=forecastGrip(t)
  c.save();c.translate(p.x,p.y);c.rotate(-.08)
  c.beginPath(); c.moveTo(-96,0);c.lineTo(-5,0)
  c.bezierCurveTo(7,0,6,-12,-3,-10)
  c.lineWidth=4;c.strokeStyle=ink;c.stroke()
  c.beginPath();c.moveTo(-91,0);c.quadraticCurveTo(-73,-10,-24,-10)
  c.lineTo(-28,-4);c.lineTo(-23,1);c.lineTo(-27,5);c.lineTo(-23,10)
  c.quadraticCurveTo(-70,10,-91,0);c.closePath()
  c.fillStyle=fabric(c,-55,-10,-55,10,'#ffd3bc','#e8878f','#974463')
  c.strokeStyle=ink;c.lineWidth=2;c.fill();c.stroke()
  paintPropMaterial(c,'nylon',-91,-11,69,22)
  line(c,'#ffd6ba',2,-85,0,-31,-5);line(c,'#bd5676',2,-86,0,-30,4)
  line(c,ink,6,-45,-8,-46,8)
  oval(c,-46,0,2,2,'#ffdd9c')
  c.restore()
}
function lightRain(c:C,t:number,front:boolean) {
  const open=ease(t,.25,.39)
  if(!front){
    c.save()
    // Rain may pass behind the closed parasol, never below its deployed canopy.
    const center=umbrellaGrip('light-rain',t).x-10+59*open*open
    c.beginPath();c.rect(0,0,360,320);c.rect(center-92*open,49,184*open,197);c.clip('evenodd')
    curtain(c,t,29,318,5);c.restore()
    pool(c,104,35); ripple(c,95,243,(t-.03)/.24,21)
  }else{
    canopy(c,'light-rain',t,open)
    // Lock the x at release: once airborne, a bead cannot follow the moving umbrella.
    for(const release of rimDrops){
      if(t<release)continue
      const x=umbrellaGrip('light-rain',release).x-43
      falling(c,t,release,release+.125,x,65,239,3.9)
      ripple(c,x,243,(t-release-.125)/.15,18)
    }
  }
}
function shelter(c:C,t:number,id:string,front:boolean,k:number) {
  const heavy=id==='heavy-rain', strong=id==='violent-showers'
  const edge=heavy?106:95
  const restart=rainReturn(strong,k)
  const strength=heavy?1:1-ease(t,.17,.26)+ease(t,restart,restart+.05)
  if(!front){
    if(strength>0){
      c.save();c.globalAlpha*=strength
      curtain(c,t,Math.round((strong?41:heavy?34:23)*k),edge,strong?11:9)
      c.restore()
    }
    line(c,'#77939c',7,258,53,258,237)
    line(c,'#a7c8c8',2,257,57,257,230)
    eave(c,edge,275)
    pool(c,74,43)
    // The rain column pauses while the cat peeks; water still runs off the roof.
    runoff(c,t,edge,54,strong?3:heavy||k===1?2:1,true)
    return
  }
  if(strength>0){
    c.save();c.globalAlpha*=strength
    for(const hit of [0,.13,.26,.39,.52,.65,.78,.91]){
      const u=(t-hit)/.13
      if(u<0||u>=1)continue
      for(let j=0;j<(strong?5:3);j++){
        const dist=((strong?22:14)+j*9)*k
        const h=(strong?15:8)+((j*13)%7)
        bead(c,edge-2-dist*u,53-4*h*u*(1-u)+(20+8*(j%3))*u*u,(strong?2.8:2.1)*k)
      }
    }
    c.restore()
  }
  if(!heavy)return
  // Fold and park the umbrella before shaking; only then bring the towel up.
  if(t<.51){
    c.save();c.globalAlpha*=1-ease(t,.37,.51)
    canopy(c,id,t,1-ease(t,.09,.28));c.restore()
  }
  for(let i=0;i<6;i++){
    const s=i%2?1:-1,u=(t-.37-.024*i)/.135
    if(u>=0&&u<1){
      c.save();c.globalAlpha*=1-u*u
      bead(c,197+s*(33+34*u),169+6*(i%3)-49*u+93*u*u,3.6-1.3*u)
      c.restore()
    }
  }
  if(t>.565){
    const p=towelAt(t)
    c.save();c.globalAlpha*=pulse(t,.565,.61,.87,.95)
    c.translate(p.x,p.y);c.rotate(-.23+.12*Math.sin(32*t))
    c.beginPath();c.roundRect(-22,-12,44,32,7)
    c.fillStyle=fabric(c,-12,-12,9,20,'#f4fff4','#c2e8d6','#76b1af')
    c.strokeStyle='#467878';c.lineWidth=2;c.fill();c.stroke()
    paintPropMaterial(c,'fleece',-22,-12,44,32)
    line(c,'#67959182',1.8,13,-8,16,6)
    line(c,'#82c5b8',3,-19,11,19,11);line(c,'#82c5b8',1.5,-16,15,17,15)
    line(c,'#f7fffd',2,-14,-6,8,-6);c.restore()
  }
}
function clears(c:C,t:number,front:boolean) {
  if(!front){
    pool(c,110,53)
    ripple(c,80,243,(t-.28)/.24,21)
    ripple(c,101,243,(t-.69)/.24,32)
    if(t>.22){
      c.save();c.globalAlpha*=ease(t,.22,.4);eave(c,120,202);c.restore()
    }
    return
  }
  if(t<.55){
    c.save();c.globalAlpha*=1-ease(t,.43,.55)
    canopy(c,'rain-clears',t,1-ease(t,.20,.43))
    c.restore()
  }
  if(t<rimRelease)bead(c,80,67,2+2.4*ease(t,.02,rimRelease),true)
  falling(c,t,rimRelease,.28,80,67,239,4.4)
  if(t>=.34&&t<.45)bead(c,120,57,4*ease(t,.34,.45),true)
  falling(c,t,.45,tapHit,120,57,187,4)
  if(t>=tapHit&&t<.69){
    const u=phase(t,tapHit,.69)
    bead(c,120-19*u,187-36*u+88*u*u,3.7)
  }
}

export function drawWeatherRain(ctx:CanvasRenderingContext2D,id:string,t:number,w:number,h:number,layer:'back'|'front',intensity='moderate',isDay?:boolean|null):boolean {
  if(!scenes.has(id))return false
  t=unit(t)
  if(t>=1)return true
  const front=layer==='front', k=weight(intensity)
  ctx.save()
  try {
    ctx.scale(w/360,h/320);ctx.lineJoin='round';ctx.lineCap='round'
    ctx.globalAlpha*=pulse(t,0,.06,.93,1)
    if(!front&&isDay===false&&id!=='forecast-rain')drawNightAir(ctx)
    switch(id){
      case 'fog':case 'rime-fog':fog(ctx,t,id==='rime-fog',front);break
      case 'drizzle':drizzle(ctx,t,front,k);break
      case 'light-rain':lightRain(ctx,t,front);break
      case 'rain':boots(ctx,t,front);break
      case 'heavy-rain':case 'rain-showers':case 'violent-showers':shelter(ctx,t,id,front,k);break
      case 'freezing-drizzle':case 'freezing-rain':ice(ctx,t,id==='freezing-rain',front,k);break
      case 'forecast-rain':if(front)forecast(ctx,t);break
      case 'rain-clears':clears(ctx,t,front);break
    }
  } finally {
    ctx.restore()
  }
  return true
}
