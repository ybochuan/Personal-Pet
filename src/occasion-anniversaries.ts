import { polygonRelief, relieve, type Relief } from './occasion-materials.ts'
type Phase='day'|'7d'|'3d'|'1d'
type Point={x:number;y:number}
type Ctx=CanvasRenderingContext2D
type Scene={
 pose:Readonly<Record<string,number|boolean|Point>>
 paint:(ctx:Ctx,layer:'behind'|'front')=>void
}
type Draw=(c:Ctx)=>void
const ink='#664941',cream='#fff6db',berry='#de6566',brass='#efb752',teal='#5e9b95',paper='#fffdf4'
const pt=(x:number,y:number)=>({x,y})
function ease(t:number,start:number,end:number){
 const u=Math.max(0,Math.min(1,(t-start)/(end-start)))
 return u*u*(3-2*u)
}
function finish(c:Ctx,fill:string,stroke:string,surface?:Relief){
 if(fill){c.fillStyle=fill;c.fill();if(surface)relieve(c,fill,surface)}
 if(stroke){c.strokeStyle=stroke;c.stroke()}
}
function oval(c:Ctx,x:number,y:number,rx:number,ry:number,color:string,edge='',angle=0,material:Relief[4]='round'){
 c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);finish(c,color,edge,[x-rx,y-ry,2*rx,2*ry,material])
}
function box(c:Ctx,x:number,y:number,w:number,h:number,r:number,color:string,edge=ink,material:Relief[4]='paper'){
 c.beginPath();c.roundRect(x,y,w,h,r);finish(c,color,edge,[x,y,w,h,material])
}
function shape(c:Ctx,color:string,xy:number[],edge=ink){
 c.beginPath();c.moveTo(xy[0],xy[1])
 for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1])
 if(color)c.closePath()
 finish(c,color,edge,color?polygonRelief(xy):undefined)
}
function light(c:Ctx,x:number,y:number,r:number){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,'#ffce6499');g.addColorStop(1,'#ffc14f00')
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function pawPrint(c:Ctx,x:number,y:number,color:string){
 oval(c,x,y+3,6,4.5,color)
 for(const offset of [-7,-2.5,2.5,7])oval(c,x+offset,y+(Math.abs(offset)>5?-2:-6),2.2,2.8,color)
}

// Coordinates are paw *centres* (r ≈ 7), never the shoulder. Let the actual
// selected skin show through at the rim rather than painting substitute paws.
function stage(leftPaw:Point,rightPaw:Point,face:Record<string,number>,front:Draw,behind?:Draw):Scene{
 return {
  pose:{leftPaw,rightPaw,leftPawActive:true,rightPawActive:true,bodySquash:1,bodyTilt:0,bodyShiftX:0,
   headPitch:.33,headTilt:0,headYaw:0,headOffsetY:0,eyeGazeX:0,eyeGazeY:.76,earFold:.05,
   blinkProgress:0,tailFlickY:0,tailFlickX:0,yawnAmount:0,...face},
  paint(c,layer){
   c.save();c.lineWidth=2;c.lineJoin='round';c.lineCap='round'
   if(layer==='behind')behind?.(c)
   else front(c)
   c.restore()
  }
 }
}
// Cut a narrow slot through a foreground prop when a real limb rests over it.
function overRim(c:Ctx,p:Point,shoulderX:number){
 c.beginPath();c.rect(0,0,360,320)
 c.moveTo(p.x-6,p.y);c.arc(p.x,p.y,6,Math.PI,0,true)
 c.lineTo(shoulderX+7,177);c.lineTo(shoulderX-7,177);c.closePath();c.clip('evenodd')
}
const birthdayMs=6200
function birthday(t:number,tap?:number):Scene{
 const push=ease(t,180,1150),fix=ease(t,1710,2370)
 const touch=ease(t,1200,1680)-ease(t,2460,3050)
 // Look up just before the paws finish offering the tray. Wait for a real tap.
 const look=ease(t,2420,2780),offer=ease(t,2540,3050),settle=ease(t,5740,6200)
 const y=199+10*push+10*offer,angle=.38*(1-fix)
 // The host accepts taps through 5740 ms. Fit the reply into the remaining
 // scene time even for the last tap, without changing the native timeout.
 const reply=tap===undefined?0:tap*1000/Math.max(460,Math.min(1000,birthdayMs-t+tap))
 const bow=ease(reply,0,180)-ease(reply,360,650)
 const puff=ease(reply,90,180)-ease(reply,345,470)
 const lean=ease(reply,140,265),out=ease(reply,265,410)
 const pleased=ease(reply,410,545)-ease(reply,680,960)
 const tilt=.09*pleased,headOffsetY=-5*offer+15*bow+3*settle
 const hand=pt(238-touch*(42-16*Math.sin(angle)),y+29-43*touch)
 return stage(pt(130,y+29),hand,{
  headTilt:-.11*(1-fix)+tilt,headYaw:.32*(ease(t,1050,1290)-ease(t,2490,2830))-.24*bow,
  eyeGazeX:.4*touch+.22*bow,eyeGazeY:.84-1.02*look+.96*bow+.22*settle,
  headPitch:.34-.47*offer+.54*bow+.12*settle,headOffsetY,
  blinkProgress:Math.min(1,.27*puff+1.12*pleased),pupilScale:1+.12*look*(1-settle),
  yawnAmount:.14*puff,tailFlickY:-9*offer+9*settle-6*pleased
 },c=>{
  // The renderer hides fully closed eyes. Draw two happy crescents in their
  // place only after the wick has gone dark; leave the resting face untouched.
  if(pleased>.9){
   c.save();c.translate(184-5*bow,126+headOffsetY);c.rotate(tilt)
   c.globalAlpha*=ease(pleased,.9,1);c.lineWidth=2.6
   for(const x of [-17,17]){
    oval(c,x*1.35,13,5.5,2.8,'#ee918483')
    c.beginPath();c.moveTo(x-8,6);c.quadraticCurveTo(x,-3,x+8,6);finish(c,'','#b28b73')
   }
   c.beginPath();c.moveTo(-5,11);c.quadraticCurveTo(0,17,5,11);finish(c,'','#d67f70')
   c.restore()
  }
  if(puff>0){
   c.save();c.globalAlpha*=puff
   c.beginPath();c.moveTo(178,164);c.quadraticCurveTo(179,171,188,174)
   c.moveTo(174,167);c.quadraticCurveTo(174,174,179,177)
   finish(c,'','#b8d7dd');c.restore()
  }
  if(touch>0){
   c.save();c.globalAlpha*=touch
   c.beginPath();c.arc(hand.x,hand.y,7,1.5,4.95);finish(c,'','#d9ceb29c')
   c.restore()
  }
  c.translate(184,y)
  oval(c,0,37,59,11,'#8dbeb7',ink)
  oval(c,0,33,59,10,'#dff6ed',ink,0,'ceramic')
  oval(c,2,32,44,6,'#59392a54')
  box(c,-40,0,80,34,9,'#e7a469',ink,'crust')
  box(c,-39,17,78,8,3,'#ffd6be','')
  c.beginPath();c.moveTo(-40,1)
  c.bezierCurveTo(-40,-12,40,-12,40,1)
  for(const x of [40,24,8,-8,-24])c.bezierCurveTo(x,18,x-13,18,x-16,6)
  c.closePath();finish(c,cream,ink,[-40,-8,80,24,'round'])
  oval(c,0,-4,30,3,'#fffefa98')
  for(const x of [-25,25]){
   oval(c,x,-5,7,8,berry,ink);oval(c,x-2,-8,2,2,paper)
   oval(c,x+4,-13,5,2.5,teal,ink,-.4)
  }
  c.save();c.rotate(angle)
  box(c,-5,-23,10,24,3,'#99d4cd',ink,'wax')
  for(const d of [-15,-7])shape(c,'',[-3,d,3,d-4],paper)
  shape(c,'',[0,-23,0,-27])
  if(out<1){
   c.translate(0,-27);c.rotate(lean*.99+.07*Math.sin(t/144));c.scale(1-out,1-out)
   light(c,0,-8,25)
   c.beginPath();c.moveTo(1,-18);c.bezierCurveTo(2,-12,14,0,0,0);c.bezierCurveTo(-11,0,-4,-12,1,-18)
   finish(c,'#ffaf41','#bd6138');oval(c,0,-5,2.7,4,cream)
  }else if(reply<795){
   const drift=ease(reply,410,795)
   c.globalAlpha*=1-drift;c.translate(0,-27-12*drift)
   c.beginPath();c.moveTo(0,0);c.bezierCurveTo(14,-6,-3,-9,9,-17);finish(c,'','#a3a09c')
  }
  c.restore()
 })
}

function ticket(c:Ctx,x:number,y:number,color:string){
 box(c,x-15,y-15,30,30,4,color)
 for(const d of [-9,-3,3,9])shape(c,'',[x+d,y+6,x+d+2,y+6],paper)
 oval(c,x,y-4,5,5,cream,ink)
}
function album(t:number):Scene{
 const peel=ease(t,1170,2250),pair=ease(t,2860,4170),inspect=ease(t,4250,5010)
 const lift=Math.sin(peel*Math.PI),pageX=241-54*peel
 const rightX=pageX+ease(t,2270,2780)*41-23*pair
 return stage(pt(184-53*ease(t,2440,2780)+23*pair,226),pt(rightX,225-18*lift-8*inspect),{
  eyeGazeX:.62*(1-2*peel)+.62*pair,headYaw:.23*(1-2*peel)+.23*pair,
  headTilt:.18*inspect,headOffsetY:5*inspect,blinkProgress:ease(t,5100,5280)-ease(t,5390,5610)
 },c=>{
  box(c,116,232,136,48,8,'#a66959',ink,'velvet')
  for(const x of [121,184])box(c,x,226,63,48,5,cream)
  shape(c,brass,[169,273,178,273,178,289,173,285,169,289])
  ticket(c,142+23*pair,249,'#88c4bc');ticket(c,226-23*pair,249,'#ee9880')
  shape(c,'#fffbefed',[185,226,pageX,226-17*lift,pageX,268-12*lift,185,272],'#bba88b')
  if(lift>.01)shape(c,'#e5cfac',[pageX,226-17*lift,pageX+8*lift,231-14*lift,pageX,268-12*lift])
  for(const y of [236,251,266])box(c,179,y,10,4,2,brass)
 })
}

function family(t:number):Scene{
 const open=ease(t,80,800),insert=ease(t,920,2120),close=ease(t,2160,2670)
 const press=ease(t,2690,3160),release=ease(t,3450,4000),offer=ease(t,4110,4930)
 const y=226+12*offer,cardY=y-34+37*insert
 const pawY=cardY-5-18*close+32*press-37*release+12*offer
 const hand=pt(214-30*close+51*release,pawY)
 return stage(pt(131,y+2),hand,{
  headPitch:.34+.2*(press-release)-.31*offer,eyeGazeY:.83*(1-offer),
  headTilt:-.09*open+.09*press,headOffsetY:5*(press-release)-4*offer
 },c=>{
  if(press>0&&release<1)overRim(c,hand,204)
  c.translate(184,y)
  shape(c,'#e29177',[-49,0,0,-32*open*(1-close),49,0,49,44,-49,44])
  // The paper physically slides into the pocket, not a fade or a scale.
  c.save();c.beginPath();c.rect(-49,-55,98,98);c.clip()
  box(c,-42,cardY-y,84,40,4,paper)
  pawPrint(c,-24,cardY-y+14,teal)
  for(const d of [11,20])shape(c,'',[-6,cardY-y+d,29,cardY-y+d],'#c3b69b')
  c.restore()
  box(c,-49,0,98,45,4,'#f3b592')
  shape(c,'#ffd6aa',[-48,43,0,13,48,43])
  shape(c,'#fbe6c6',[-49,0,0,29*close,49,0])
  if(release>.02){
   oval(c,0,18,12,12,berry,ink);pawPrint(c,0,18,cream)
  }
 },c=>{
  oval(c,184,y+46,56,6,'#67463928')
 })
}

function crate(t:number):Scene{
 const open=ease(t,140,1000),dip=ease(t,1160,1990),peek=ease(t,3480,4410)
 const left=ease(t,2460,2830),right=ease(t,3070,3510)
 const nuzzle=ease(t,4500,5020)-ease(t,5580,6260)
 const rim=210-30*open,spread=24*open-16*dip
 const l=pt(146-spread+13*left,rim-4+60*(dip-left)+6*left)
 const r=pt(222+spread-15*right,rim-4+60*(dip-right)+6*right)
 return stage(l,r,{
  headOffsetY:86*dip-72*peek+5*nuzzle,headTilt:.13*nuzzle,headYaw:.65*nuzzle,
  bodyTilt:.12*nuzzle,eyeGazeX:.84*(ease(t,4160,4400)-ease(t,5700,6260)),
  eyeGazeY:.65-.5*peek,blinkProgress:ease(t,4780,5030)-ease(t,5500,5830),tailFlickX:-25*dip
 },c=>{
  for(const side of [-1,1]){
   const x=184+side*64
   shape(c,'#f9cd91',[x,rim,x+side*(52*open-30),rim+36*open-17,x+side*(52*open-32),rim+49*open-10,x,rim+14])
  }
  if(left>.8)overRim(c,l,164)
  if(right>.8)overRim(c,r,204)
  box(c,120,rim,128,278-rim,6,'#d49b61')
  box(c,125,rim+7,118,270-rim,3,'#edba7a','')
  box(c,117,rim,134,11,4,'#ffe1ae')
  shape(c,'#faedc8',[171,rim+11,195,rim+11,195,rim+33,189,rim+29,183,rim+33,176,rim+29,171,rim+33],'#bf8751')
  box(c,166,237,36,10,5,'#865737')
  c.save();c.translate(144,245);c.rotate(-.13);box(c,-14,-13,28,24,4,cream);pawPrint(c,0,-1,teal);c.restore()
  // A worn yarn toy on the lip; it rolls only after cheek contact.
  const x=236+6*nuzzle,y=rim-12
  shape(c,'',[x,y,x+11,y+19,x+1,y+31,x+15,y+36],'#9c504c')
  oval(c,x,y,12,12,berry,ink,0,'cotton')
  for(const dy of [-5,1,6])shape(c,'',[x-7,y+dy+2,x+6,y+dy-3],'#ffc5a4')
 },c=>box(c,114,rim-15,140,62,10,'#ad7249'))
}

function ledger(c:Ctx,spread:number){
 const x=181-54*spread
 box(c,x,226,243-x,53,5,teal)
 box(c,x+4,223,235-x,51,4,cream)
 if(spread>.5)for(const y of [238,248,258])shape(c,'',[x+10,y,171,y],'#bca98a')
 for(const y of [231,244,257])box(c,177,y,10,5,2,'#c08c54')
 box(c,195,230,35,35,5,paper,'#beac8f')
}
function milestone(t:number):Scene{
 const open=ease(t,110,1120),aim=ease(t,1240,2020)
 const press=ease(t,2250,2800),lift=ease(t,3230,3980),proud=ease(t,4010,4830)
 const x=231-19*aim+31*lift,y=213-16*aim+34*press-36*lift
 return stage(pt(180-49*open,222),pt(x,y-11),{
  eyeGazeX:.47*(1-proud),eyeGazeY:.8*(1-proud),headPitch:.3+.24*(press-lift)-.43*proud,
  headOffsetY:6*(press-lift)-6*proud,earFold:.15*(1-proud),tailFlickY:-14*proud
 },c=>{
  ledger(c,open)
  if(lift>.02){
   oval(c,212,247,15,15,'#f8d681','#bf8842')
   shape(c,'#fff9db',[212,234,216,242,225,244,218,250,220,259,212,254,204,259,206,250,199,244,208,242],'#ac7134')
  }
  box(c,x-7,y-8,14,19,4,'#9f514a')
  oval(c,x,y-8,11,7,berry,ink)
  box(c,x-16,y+7,32,11,3,brass)
  box(c,x-16,y+15,32,4,1,'#733e35')
 })
}

function flower(c:Ctx,x:number,y:number,angle:number,bloom=1){
 c.save();c.translate(x,y);c.rotate(angle)
 shape(c,'',[0,3,0,-29],'#597b69')
 oval(c,6,-9,9,4,'#95b59a','#577960',-.53)
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4
  oval(c,8*Math.cos(a)*bloom,-30+8*Math.sin(a)*bloom,8,4.8,'#fffef9','#a8aea2',a)
 }
 oval(c,0,-30,5,5,'#ebc678','#96754f')
 c.restore()
}
function lantern(c:Ctx,x:number,y:number,lit:boolean){
 c.save();c.translate(x,y)
 if(lit)light(c,0,-26,54)
 oval(c,0,-46,11,12,'','#85654a')
 box(c,-16,-46,32,42,10,lit?'#ffe6aa':'#d5e1d8','#735940','glass')
 if(lit){
  oval(c,0,-22,10,16,'#ffd478')
  oval(c,0,-21,6,12,cream)
 }
 for(const side of [-1,1])shape(c,'',[side*13,-40,side*13,-6],'#92734e')
 box(c,-19,-48,38,7,3,'#bd925e',ink,'gold')
 box(c,-20,-7,40,8,3,'#bc8c56',ink,'gold')
 c.restore()
}
function memorial(t:number,tap?:number):Scene{
 const settle=ease(t,260,1430),pick=ease(t,1560,2220),place=ease(t,2340,3410),rest=ease(t,3530,4280)
 const nod=tap===undefined?0:ease(tap,0,300)-ease(tap,400,920)
 const x=136+23*place,y=253-29*(pick-place)+6*place
 const lampY=231+21*settle
 return stage(pt(174-38*pick+23*place-12*rest,lampY-19+20*pick-29*(pick-place)+6*place-19*rest),
  pt(222-13*rest,lampY-19+4*rest),{
   headYaw:-.24*(pick-rest),headPitch:.34+.24*nod,headOffsetY:5*rest+7*nod,
   blinkProgress:Math.max(nod,ease(t,3820,4350)-ease(t,4710,5380)),earFold:.2,
   eyeGazeX:-.49*(pick-rest),tailFlickY:23*settle,tailPhase:.2*t/1000
  },c=>{
   lantern(c,198,lampY,true)
   flower(c,x,y,-.52-.84*place)
  },c=>oval(c,172,256,67,10,'#8e79522e'))
}
function quiet(t:number):Scene{
 const settle=ease(t,240,1240),turn=ease(t,2150,3850),fold=Math.sin(turn*Math.PI)
 const relax=ease(t,4250,5350)
 return stage(pt(143,217+11*settle),pt(222-42*turn,218+10*settle-18*fold),{
  headPitch:.31+.08*relax,headTilt:-.08*relax,eyeGazeX:.39-.8*turn,headYaw:.19-.38*turn,
  blinkProgress:ease(t,4240,4690)-ease(t,4900,5520),tailFlickY:19+2*settle,tailPhase:t/5300
 },c=>{
  lantern(c,107,256,true)
  const y=220+10*settle
  box(c,129,y,110,42,6,'#6f9896')
  for(const x of [133,184]){
   box(c,x,y-2,51,39,3,cream)
   for(const dy of [9,16,23])shape(c,'',[x+9,y+dy,x+41,y+dy],'#cbbd9e')
  }
  shape(c,'#fffdf0',[184,y-2,230-90*turn,y-18*fold,230-90*turn,y+34-10*fold,184,y+36],'#c4b290')
  shape(c,teal,[181,y+28,188,y+28,188,y+48,184,y+44,181,y+48])
 })
}

// The same little material develops through discovery, assembly and rehearsal.
// None of these reveal the finished cake, paired tickets, stamp or occupied box.
function paperHat(c:Ctx,x:number,y:number,angle:number){
 c.save();c.translate(x,y);c.rotate(angle)
 shape(c,'#f7b692',[-20,0,0,-43,20,0])
 shape(c,berry,[-13,-15,6,-29,10,-21,-18,-5],'')
 box(c,-22,-4,44,9,4,cream)
 oval(c,0,-43,6,6,brass,ink);c.restore()
}
// The night before homecoming: anchor one corner, unroll towards the free
// edge, run a paw back across the ridge, then look over the empty mat.
function layBlanket(t:number):Scene{
 const spread=ease(t,.17,.53),smooth=ease(t,.59,.8),release=ease(t,.82,.94)
 const check=ease(t,.8,.93),gaze=-.32+.43*ease(t,.04,.14)+.48*spread-.73*ease(t,.54,.76)
 const edge=184+62*spread,ridge=1-smooth
 const hand=pt(edge-4-45*smooth+32*release,229+16*smooth-18*release)
 return stage(pt(126,229),hand,{
  eyeGazeX:gaze,headYaw:.46*gaze,headTilt:.12*check,headOffsetY:5*(smooth-release),
  blinkProgress:ease(t,.81,.87)-ease(t,.88,.95)
 },c=>{
  if(smooth>0&&release<1)overRim(c,hand,204)
  box(c,122,233,edge-122,30,6,'#87bbb4')
  for(let x=132;x<edge-5;x+=13){
   shape(c,'',[x,235,x,262],cream)
   shape(c,'',[x,263,x-3,268],'#498780')
  }
  shape(c,'',[122,250,edge,250],'#498780')
  if(spread<1){
   const roll=8*(1-spread)
   box(c,edge-2*roll,232,2*roll,32,roll,'#aacfc6')
  }
  if(ridge>0&&spread>.5){
   c.save();c.globalAlpha*=ridge*ease(spread,.5,1)
   const x=hand.x-8
   shape(c,'',[x,236,x-6,248,x,260],'#498780')
   c.restore()
  }
 })
}
function preparation(kind:Kind,phase:Exclude<Phase,'day'>,t:number):Scene{
 const found=phase==='7d',ready=phase==='1d'
 const work=ease(t,.18,.69),raise=Math.sin(work*Math.PI),look=ease(t,.06,.34)
 const hush=kind==='memorial'||kind==='quiet'
 const left=pt(145,229),right=pt(228-14*work,224-10*raise)
 const face={eyeGazeX:.5-.7*look,headYaw:.23-.31*look,headTilt:-.09*work,headOffsetY:4*work,
  tailFlickY:hush?19:-5*raise,blinkProgress:ease(t,.71,.81)-ease(t,.82,.9)}
 switch(kind){
  case 'birthday':
   if(ready)return stage(pt(164,235),pt(204,235),{...face,eyeGazeY:-.9,headPitch:-.31},
    c=>paperHat(c,183+6*work,94+4*work,.18-.34*work))
   if(found)return stage(left,right,face,c=>{
    box(c,137,230,91,34,5,'#f7b692')
    for(const x of [144,163,182])shape(c,berry,[x,260,x+16,234,x+23,234,x+7,260],'')
    box(c,218-13*work,224,15,44,7,cream)
    oval(c,225-13*work,227,7,4,'#c39a75',ink)
   })
   return stage(pt(157,235),pt(208,227),face,c=>paperHat(c,184,254,.43-.42*work))
  case 'together':
   return stage(found?pt(169,233):left,pt(ready?216:196,found?230:218+13*work),face,c=>{
    if(!found){
     box(c,127,231,110,40,6,'#aa6b57')
     box(c,130,225,106,38,6,'#deaa84')
     shape(c,'',[144,226,144,262])
    }
    c.save();c.translate(ready?207:183,found?231:221+13*work);c.rotate(found?.25-.2*work:-.13+.12*work)
    shape(c,teal,[-7,0,7,0,7,48,0,41,-7,48]);oval(c,0,9,4,4,cream)
    c.restore()
   })
  case 'family':
   return stage(left,pt(215-(found?0:ready?20:5)*work,231-(found?4:ready?36:23)*work),face,c=>{
    if(ready)shape(c,cream,[134,231,184,212,234,231,234,269,134,269])
    box(c,132,230,102,37,5,ready?'#e5a687':cream)
    if(!ready)for(const x of [151,182]){
     oval(c,x,248,12,12,x===151?teal:brass,ink);pawPrint(c,x,248,paper)
    }
    const x=215-(found?0:ready?20:5)*work,y=248-(found?4:ready?36:23)*work
    oval(c,x,y,12,12,berry,ink);pawPrint(c,x,y,cream)
   })
  case 'pet-home':{
   if(ready)return layBlanket(t)
   const half=found?23:28+24*work
   return stage(pt(184-half,229),pt(184+half,229-6*raise),face,c=>{
    const y=233-(found?7:3)*raise
    box(c,180-half,y,8+2*half,30,6,'#87bbb4',ink,'cotton')
    for(const d of [-.7,-.35,0,.35,.7])shape(c,'',[184+d*half,y+2,184+d*half,y+29],cream)
    shape(c,'',[180-half,y+17,188+half,y+17],'#498780')
    if(found)oval(c,229,247,14,14,berry,ink)
   })
  }
  case 'milestone':
   return stage(found?pt(156,226):left,found?pt(193-13*work,232):right,face,c=>{
    if(found){
     box(c,154,231,60,38,5,teal);oval(c,193-13*work,249,12,11,brass,ink)
    }else{
     ledger(c,ready?1:work*.75)
     if(ready)shape(c,brass,[216-12*work,219,226-12*work,219,226-12*work,238,221-12*work,234,216-12*work,238])
    }
   })
  case 'memorial':
   return stage(pt(161,239+6*work),pt(218,230),face,c=>{
    if(ready)lantern(c,211,256,false)
    if(found){
     shape(c,'',[170,251,151-8*work,222],'#557f6d')
     oval(c,149-8*work,221,6,10,cream,'#658575',-.61)
     oval(c,160-5*work,231,9,4,'#95b59a','#557f6d',-.53)
    }else flower(c,169,247+6*work,-.38-.61*work)
   })
  case 'quiet':
   return stage(left,right,face,c=>{
    if(!found)box(c,138,234,96,30,6,'#527d7c')
    box(c,138,228,96,29,5,found?cream:'#93bab2')
    shape(c,teal,[156,230,166,230,166,265-7*work,161,260-7*work,156,265-7*work])
    if(ready)lantern(c,114,256,false)
   })
 }
}
const scenes={
 'anniversary-birthday':{ms:birthdayMs,draw:birthday},
 'anniversary-together':{ms:6400,draw:album},
 'anniversary-family':{ms:5600,draw:family},
 'anniversary-pet-home':{ms:6600,draw:crate},
 'anniversary-milestone':{ms:5800,draw:milestone},
 'anniversary-memorial':{ms:6000,draw:memorial},
 'anniversary-quiet':{ms:6000,draw:quiet}
}
type Kind=keyof typeof scenes extends `anniversary-${infer K}`?K:never
const preMs={'7d':2000,'3d':2600,'1d':2300}

// interactionMs is elapsed time since a deliberate tap, never the scene clock.
export function anniversaryFrame(id:string,elapsedMs:number,phase:Phase,reduced:boolean,interactionMs?:number):(Scene&{ms:number})|undefined{
 if(!Object.hasOwn(scenes,id))return
 const scene=scenes[id as keyof typeof scenes]
 const ms=phase==='day'?scene.ms:preMs[phase]
 const t=reduced?ms:Math.max(0,Math.min(ms,elapsedMs))
 const tapped=interactionMs!==undefined&&interactionMs>=0?(reduced?1000:interactionMs):undefined
 const frame=phase==='day'?scene.draw(t,tapped):preparation(id.slice('anniversary-'.length) as Kind,phase,t/ms)
 return {ms,...frame,pose:{time:t/1000,tailPhase:t/510,...frame.pose}}
}
