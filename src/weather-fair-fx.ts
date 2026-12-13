// Fair-weather interludes for KuroCat's native 360 × 320 stage.
// t is a fraction of this single cue. No state, scene clock or weather selection lives here.
import {fabric,glaze} from './weather-material.ts'
import {paintPropMaterial} from './cat25-prop-material.ts'
type Ctx = CanvasRenderingContext2D
type Paint = string | CanvasGradient
const fairIds = new Set(['sunny','clear-night','passing-cloud','overcast','sunset','wind','hot','humid','cold','forecast-cold','uv','breeze'])
export function fairWeatherVariant(id:string,intensity?:string) {
  if(id==='hot'&&intensity==='light')return 'uv'
  if(id==='wind'&&intensity==='moderate')return 'breeze'
  return id
}
const pi = Math.PI
function ease(x:number) {
  x=Math.max(0,Math.min(1,x))
  return x*x*(3-2*x)
}
const ramp=(t:number,a:number,b:number)=>ease((t-a)/(b-a))
const pulse=(t:number,a:number,b:number,c:number,d:number)=>ramp(t,a,b)*(1-ramp(t,c,d))

// Contacts are shared by the native rig and the prop passes, including in a still preview.
function gust(t:number) {
  const u=Math.min(1,Math.max(0,(t-.16)/.44))
  const press=pulse(t,.56,.60,.63,.72)
  return {x:184+86*(1-(1-u)**1.55),y:84-175*u+326*u*u,angle:-.07+.35*Math.sin(2*pi*u)+.1*u,press}
}
function glass(t:number) {
  const push=ramp(t,.23,.36), lift=pulse(t,.41,.55,.68,.79)
  const swallow=pulse(t,.57,.60,.62,.67)
  const x=130-29*push+54*lift,y=214-47*lift-3*swallow,angle=-.23*lift
  // The handle is painted in cup space. Rotate its contact along with the lip.
  return {x,y,angle,push,lift,swallow,drank:ramp(t,.57,.67),
    gripX:x+23*Math.cos(angle)-15*Math.sin(angle),gripY:y+23*Math.sin(angle)+15*Math.cos(angle)}
}
const sunPatch=(t:number)=>76+13*ramp(t,.04,.38)
function fan(t:number) {
  const up=pulse(t,.16,.27,.72,.86)
  const wave=(1-Math.cos(4*pi*Math.max(0,Math.min(1,(t-.28)/.44))))/2
  return {x:144-7*up+3*wave,y:229-16*up-6*wave,angle:-1.1+.29*up+.49*wave,wave}
}
function jacket(t:number) {
  const lift=ramp(t,.24,.53)
  return {x:122-38*lift,y:195-43*lift-9*Math.sin(pi*lift)+4*ramp(t,.53,.6)}
}

// Apply as a transient patch after stepPhysicsExtras, never as a second cat or a scaled sprite.
export function weatherFairPose(id:string,t:number,intensity?:string) {
  id=fairWeatherVariant(id,intensity)
  if(!fairIds.has(id))return undefined
  const hold=(a:number,b:number,c=.78,d=.97)=>pulse(t,a,b,c,d)
  const pose={
    headYaw:0, headPitch:0, headTilt:0, headOffsetY:0, bodyShiftX:0, bodyTilt:0,
    eyeGazeX:0, eyeGazeY:0, pupilScale:1, blinkProgress:0, earTwitch:0, earFold:0, yawnAmount:0,
    lieIntensity:0, tailFlickX:0, tailFlickY:0, tailTyping:0, tailTip:{x:275,y:196},
    leftPaw:{x:164,y:235}, rightPaw:{x:204,y:235}, leftPawActive:false, rightPawActive:false
  }
  function look(x:number,y:number,eyes:number,head:number) {
    pose.eyeGazeX=x*eyes;pose.eyeGazeY=y*eyes
    pose.headYaw=x*.78*head;pose.headPitch=y*.65*head
  }
  function paw(side:'left'|'right',x:number,y:number,reach:number) {
    if(reach<=0)return
    const pt=side==='left'?pose.leftPaw:pose.rightPaw
    pt.x+=(x-pt.x)*reach;pt.y+=(y-pt.y)*reach
    if(side==='left')pose.leftPawActive=true
    else pose.rightPawActive=true
  }
  switch(id){
    case 'sunny': {
      const settle=hold(.4,.61,.79,.99),reach=hold(.16,.28,.36,.47)
      const shade=intensity==='light'?hold(.14,.25,.32,.46):0
      pose.pupilScale-=.29*hold(.05,.17,.77,.96)*(1-shade)
      pose.earTwitch=1.6*hold(.32,.35,.37,.45)
      look(-.87,.77,hold(.09,.15,.38,.55),hold(.12,.22,.41,.59))
      const tap=hold(.27,.316,.346,.4)
      paw('left',sunPatch(t)+36,235-24*hold(.16,.23,.25,.32)+5*tap,reach)
      pose.headTilt=-.12*tap
      // Native lie > .5 paints a sleep badge and lowers the seat. Settle the shoulders instead.
      pose.headOffsetY=9*hold(.36,.47,.5,.62)+30*settle
      pose.bodyTilt=-.1*settle;pose.headTilt-=.31*settle
      pose.tailFlickX=-13*settle
      pose.blinkProgress=.84*settle+.29*hold(.29,.32,.35,.4)
      pose.tailFlickY=24*hold(.52,.56,.79,.83)*Math.sin(4*pi*(t-.52)/.31)
      break
    }
    case 'clear-night': {
      const gaze=(v:number)=>-.84+.84*ramp(v,.29,.44)+.87*ramp(v,.43,.52)
      const eyes=hold(.05,.14),head=hold(.08,.19)
      look(gaze(t),-.88,eyes,head);pose.headYaw=.76*gaze(t-.035)*head
      const first=hold(.106,.20,.23,.38),second=hold(.43,.54,.60,.75)
      pose.headTilt=-.14*first+.18*second
      pose.headOffsetY=-5*head-4*second
      pose.pupilScale+=.24*eyes+.11*first+.15*second
      pose.blinkProgress=.72*hold(.65,.71,.73,.81)
      pose.tailTyping=hold(.38,.65,.8,.99);pose.tailTip={x:160,y:243}
      pose.earTwitch=-1.8*hold(.18,.24,.25,.33)+3*hold(.48,.53,.55,.62)
      break
    }
    case 'passing-cloud': {
      look(-.76,.75,hold(.18,.29,.57,.79),hold(.21,.34,.61,.84))
      paw('left',135,214,hold(.32,.41,.49,.61))
      pose.headTilt=-.14*hold(.37,.47,.62,.8)
      pose.pupilScale+=.23*hold(.4,.57,.73,.93)
      pose.earTwitch=-1.9*hold(.51,.56,.58,.66)
      break
    }
    case 'overcast': {
      const rest=hold(.07,.36,.79,.99)
      look(-.79,-.29,hold(.11,.25),hold(.14,.29))
      pose.headOffsetY=31*rest;pose.headTilt=-.14*rest;pose.bodyTilt=-.08*rest
      pose.tailTyping=hold(.25,.53,.79,.99);pose.tailTip={x:162,y:243}
      pose.blinkProgress=hold(.36,.48,.52,.64)
      pose.earTwitch=-3.7*hold(.53,.61,.66,.84)
      break
    }
    case 'sunset': {
      const down=hold(.29,.41,.65,.83),press=hold(.46,.61,.69,.8)
      look(.8,.78,hold(.25,.36),down)
      pose.headYaw-=.62*hold(.02,.13,.22,.36)
      pose.eyeGazeX-=.78*hold(0,.1,.2,.33)
      pose.headOffsetY=8*press;pose.bodyShiftX=7*down
      paw('right',257,204+23*press,hold(.32,.46,.69,.86))
      break
    }
    case 'breeze': {
      const air=hold(.08,.29)
      // The curl leads; the gaze, ears and tail follow the single leaf in order.
      const follow=(v:number)=>-.82+1.64*ramp(v,.19,.70)
      look(follow(t),-.38,hold(.09,.22),hold(.12,.3))
      pose.headYaw=.74*follow(t-.035)*air
      pose.earTwitch=2.3*air*Math.sin(13*t);pose.headTilt=.16*follow(t-.05)*air
      pose.tailFlickY=9*air*Math.sin(8*t)
      break
    }
    case 'wind': {
      const eyes=hold(.17,.29),head=hold(.2,.33),catchHat=hold(.405,.56,.75,.9)
      const h=gust(Math.max(.56,t))
      look(.94,-.92+1.77*ramp(t,.36,.59),eyes,head)
      pose.headOffsetY=4*catchHat+7*h.press-7*hold(.22,.35,.39,.53)
      pose.bodyShiftX=13*catchHat;pose.bodyTilt=.08*catchHat+.03*h.press
      paw('right',h.x-23*Math.cos(h.angle),h.y-23*Math.sin(h.angle)-3,catchHat)
      pose.earFold=.48*hold(.14,.25,.36,.54)+.24*h.press
      pose.blinkProgress=.8*hold(.17,.22,.25,.32)
      pose.earTwitch=-2.1*hold(.56,.6,.63,.72)
      pose.tailFlickY=-13*hold(.34,.5,.58,.75)
      break
    }
    case 'uv': {
      const drag=ramp(t,.26,.55)
      look(-.86,.65,hold(.04,.16),hold(.07,.19))
      paw('left',135-35*drag,231,hold(.11,.26,.6,.76))
      pose.bodyShiftX=-14*hold(.26,.55,.72,.91)
      pose.headOffsetY=18*hold(.49,.69,.81,.98)
      pose.blinkProgress=.51*hold(.08,.16,.3,.53)+.76*hold(.54,.68,.79,.96)
      pose.pupilScale-=.37*hold(.04,.14,.3,.55)
      break
    }
    case 'hot': {
      const cup=glass(t),reach=hold(.12,.23,.80,.89)
      look(-.85,.73,hold(.04,.14),hold(.07,.19))
      pose.bodyShiftX=-9*hold(.23,.36,.73,.9)
      const {swallow}=cup
      pose.headOffsetY=16*cup.lift-3*swallow;pose.blinkProgress=.85*hold(.51,.56,.66,.74)
      pose.earTwitch=2*swallow-1.1*hold(.67,.71,.73,.78)
      paw('left',cup.gripX,cup.gripY,reach)
      pose.yawnAmount=.27*hold(.54,.57,.66,.69)+.41*hold(.8,.83,.85,.9)
      break
    }
    case 'humid': {
      const rest=hold(.06,.25,.78,.98),f=fan(t)
      look(-.57,.4,hold(.03,.14),hold(.06,.18))
      pose.headOffsetY=22*rest;pose.blinkProgress=.5*rest+.36*f.wave
      pose.headTilt=-.14*rest+.11*f.wave;pose.earTwitch=2.7*f.wave
      paw('left',f.x,f.y,hold(.07,.16,.86,.95))
      break
    }
    case 'cold': {
      const tuck=hold(.29,.48,.75,.95)
      look(-.78,.36,hold(.03,.1),hold(.06,.16))
      pose.headOffsetY=7*tuck;pose.earFold=.22*tuck
      pose.blinkProgress=.77*hold(.37,.44,.53,.64)
      pose.earTwitch=1.75*hold(.09,.17,.28,.41)*Math.sin(42*t)
      paw('left',173,207,tuck);paw('right',194,207,hold(.33,.51,.76,.96))
      break
    }
    case 'forecast-cold': {
      const coat=jacket(t),reach=hold(.1,.24,.62,.82)
      look(-.93,.34-.38*ramp(t,.25,.53),hold(.04,.14),hold(.07,.18))
      pose.bodyShiftX=-14*hold(.15,.44,.63,.86);pose.bodyTilt=-.08*reach
      paw('left',coat.x+28,coat.y+23,reach)
      pose.headTilt=-.14*hold(.55,.67,.71,.89)
      break
    }
  }
  return pose
}

// Fine strokes echo the existing wardrobe. Keep all glows local to the prop.
function draw(c:Ctx,path:Path2D,fill?:Paint,line?:string,width=1.8) {
  if(fill){c.fillStyle=fill;c.fill(path)}
  if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke(path)}
}
function shape(c:Ctx,d:string,fill?:Paint,line?:string,width?:number) {
  draw(c,new Path2D(d),fill,line,width)
}
// Most fair-weather props draw a separate Path2D. Clip that geometry before
// submitting a local, closed material rectangle; no paint may escape the prop.
function surface(c:Ctx,d:string,fill:Paint,line:string,material:Parameters<typeof paintPropMaterial>[1],x:number,y:number,w:number,h:number,width=1.8) {
  const path=new Path2D(d)
  draw(c,path,fill)
  c.save();c.clip(path);c.beginPath();c.rect(x,y,w,h)
  paintPropMaterial(c,material,x,y,w,h)
  c.restore()
  draw(c,path,undefined,line,width)
}
function stroke(c:Ctx,d:string,color:string,width=1.7) {
  shape(c,d,undefined,color,width)
}
function oval(c:Ctx,x:number,y:number,rx:number,ry:number,fill:Paint,line?:string,width?:number) {
  const p=new Path2D()
  p.ellipse(x,y,rx,ry,0,0,2*pi)
  draw(c,p,fill,line,width)
}
function grad(c:Ctx,y:number,bottom:number,top:string,end:string) {
  const g=c.createLinearGradient(0,y,0,bottom)
  g.addColorStop(0,top);g.addColorStop(1,end)
  return g
}
function halo(c:Ctx,x:number,y:number,r:number,color:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  oval(c,x,y,r,r,g)
}
// A local backdrop behind the existing rig, never a filter on the cat or the window.
export function drawNightAir(c:Ctx) {
  c.save();c.translate(178,132);c.scale(1,.75)
  const air=c.createRadialGradient(0,0,0,0,0,173)
  air.addColorStop(0,'#354875ad');air.addColorStop(.52,'#40528472');air.addColorStop(1,'#485f9200')
  oval(c,0,0,173,173,air)
  c.restore()
}
function star(c:Ctx,x:number,y:number,size:number) {
  c.save();c.translate(x,y);c.scale(size,size)
  shape(c,'M0 -10 Q1 -1 8 0 Q1 1 0 10 Q-1 1 -8 0 Q-1 -1 0 -10Z',glaze(c,0,0,10,'#fff','#fff1ac','#eeb64e'),'#b87c40',1.2)
  c.restore()
}
function cloud(c:Ctx,x:number,y:number) {
  c.save();c.translate(x,y)
  surface(c,'M-26 10 C-43 10 -41 -12 -25 -10 C-18 -31 8 -29 14 -14 Q27 -16 29 -5 C44 -3 37 11 28 11Z',fabric(c,-9,-24,3,12,'#ffffff','#e8f8ff','#9fb6cb'),'#728b9c','cloud',-40,-27,79,39)
  stroke(c,'M-21 -9 Q-14 -24 1 -18','#ffffff',2.7)
  c.restore()
}
function sunlight(c:Ctx,t:number,front:boolean,passing:boolean,thinCloud:boolean,moonlit:boolean) {
  const slide=ramp(t,.04,.38)
  const cover=passing?ramp(t,.19,.64):thinCloud?.42*pulse(t,.14,.25,.32,.46):0
  const cx=sunPatch(t),edge=passing?185-142*cover:cx+45
  if(!front){
    if(moonlit){
      halo(c,87,89,65,'#5361a49e')
      shape(c,'M87 71 C63 74 64 105 87 105 Q99 105 104 93 C86 102 76 81 87 71Z',glaze(c,87,88,18,'#fffef8','#fff0bf','#eeaf63'),'#6e6686')
    }else{
      halo(c,87,89,68,'#ffce67b5')
      oval(c,87,89,17,17,glaze(c,87,89,17,'#fffada','#ffda7d','#eb8a35'),'#cd8942')
      for(let j=0;j<8;j++){
        c.save();c.translate(87,89);c.rotate(j*pi/4+.23*slide)
        stroke(c,'M0 -23 V-29','#e3a34f',2.6);c.restore()
      }
    }
    if(passing)cloud(c,185-97*cover,95)
    if(thinCloud){
      c.save();c.translate(49+82*ramp(t,.05,.5),105-7*cover);c.scale(.68,.68);cloud(c,0,0);c.restore()
    }
    c.save();c.globalAlpha*=1-cover
    shape(c,'M72 112 L98 115 L163 247 L76 247Z',moonlit?grad(c,113,247,'#dde8ff22','#adbcf08c'):grad(c,113,247,'#ffe58d11','#ffd37a54'))
    const clip=new Path2D();clip.rect(0,215,edge,75);c.clip(clip)
    oval(c,cx,247,49,12,moonlit?'#697da97a':'#fab35169')
    oval(c,cx,245,44,9,moonlit?'#deecff':'#ffe4a8',moonlit?'#8598c6':'#f3c37b',1.2)
    stroke(c,`M${cx-32} 244 q15 -5 36 -4`,'#fffbee',2.3)
    c.restore()
    if(passing)oval(c,112,249,61*cover,9,'#4a70942e')
  }else{
    c.save();c.globalAlpha*=1-cover
    for(let j=0;j<3;j++)oval(c,66+j*14+3*Math.sin(7*t+j),218-j*9-15*t,2.1,2.1,moonlit?'#cedbfc':'#ebac54')
    const tap=passing?0:pulse(t,.31,.35,.38,.48)
    if(tap)star(c,cx+25,236-11*tap,.91*tap)
    c.restore()
  }
}
function night(c:Ctx,t:number) {
  halo(c,178,66,84,'#49588570');halo(c,177,53,40,'#5361a49e')
  shape(c,'M181 35 C157 38 158 69 181 69 Q193 69 198 57 C180 66 170 45 181 35Z',glaze(c,181,52,18,'#fffef8','#fff0bf','#eeaf63'),'#6e6686')
  const drift=ramp(t,0,.79)
  for(const side of [-1,1]){
    const x=177+82*side+13*drift,y=71+side*7-11*drift
    const shine=side<0?pulse(t,.04,.17,.24,.38):pulse(t,.39,.49,.57,.73)
    halo(c,x,y,22,'#667cba85')
    star(c,x,y,.85+.52*shine)
  }
}
function windowSeat(c:Ctx,t:number,night:boolean) {
  const frame=new Path2D('M48 205 V125 A44 44 0 0 1 136 125 V205Z')
  draw(c,frame,night?grad(c,83,205,'#343e6e','#879bbb'):grad(c,83,205,'#95aaba','#e9f3f5'),'#607b8c',3)
  c.save();c.clip(frame)
  if(night){star(c,74,100,.5);star(c,109,106,.36);c.globalAlpha*=.76}
  cloud(c,89-13*t,135)
  shape(c,'M46 184 L67 163 L91 179 L120 156 L139 177 V206 H46Z','#94afb7')
  shape(c,'M46 186 Q83 173 108 189 L137 175 V206 H46Z','#718f9c')
  c.restore()
  c.save(); c.clip(frame)
  c.beginPath(); c.rect(48,81,88,124);paintPropMaterial(c,'glass',48,81,88,124)
  stroke(c,'M57 131 L76 97 M60 141 L75 114','#f1ffff78',2.4)
  c.restore()
  stroke(c,'M93 83 V204 M49 151 H136','#698498',4)
  stroke(c,'M42 206 H141','#577482',10)
  stroke(c,'M43 204 H140','#e7d3bd',5)
}
function evening(c:Ctx,t:number) {
  const set=ramp(t,.12,.7)
  const sky=new Path2D('M43 184 V126 A58 58 0 0 1 159 126 V184 Q101 197 43 184Z')
  draw(c,sky,grad(c,69,181,'#ac8cb6','#ffd096'))
  c.save();c.clip(sky)
  c.save();c.globalAlpha*=set;draw(c,sky,grad(c,69,181,'#465182','#ba93b9'))
  if(set>.3)star(c,101,100,.65*set)
  c.restore()
  const y=110+73*set
  halo(c,93,y,38,'#ffb346c7')
  oval(c,93,y,16,16,'#ffe6a1')
  shape(c,'M41 160 L61 147 L94 160 L121 136 L167 160 V197 H41Z','#8e7493')
  shape(c,'M41 163 H160 V196 H41Z',grad(c,163,195,'#786b93','#546683'))
  c.globalAlpha*=1-set
  stroke(c,'M76 168 H109 M84 174 H113 M74 181 H100','#ffcd8f',2.6)
  c.restore()
}

function hat(c:Ctx,x:number,y:number,angle:number,fold:number) {
  c.save();c.translate(x,y);c.rotate(angle)
  const brim=42-10*fold
  oval(c,0,2,brim,8,'#9b5a38','#835d43',1)
  oval(c,0,0,brim,8,fabric(c,-3,-8,0,8,'#fff5c7','#e6bc76','#b57a43'),'#835d43')
  stroke(c,`M${-brim+3} 0 Q0 10 ${brim-3} 0`,'#f8dc98',1.4)
  c.scale(1-.14*fold,1-.76*fold)
  surface(c,'M-26 -2 Q-23 -27 -5 -27 Q21 -30 27 -4 Q0 5 -26 -2Z',glaze(c,-2,-12,29,'#fff1ba','#edbf76','#aa6734'),'#835d43','knit',-26,-30,54,34)
  shape(c,'M-24 -10 Q-3 -5 24 -13 L26 -6 Q-3 2 -26 -4Z','#c77162','#984940',1.1)
  stroke(c,'M-15 -17 Q-10 -24 0 -23','#fff1c9',2.3)
  c.restore()
}
function scarf(c:Ctx,t:number,id:'cold'|'wind'|'breeze') {
  const wind=id!=='cold'
  const pose=weatherFairPose(id,t)!
  const tight=wind?0:pulse(t,.27,.5,.75,.94)
  const x=184+pose.bodyShiftX+pose.bodyTilt*36+pose.headYaw*7.5
  const y=126+pose.headOffsetY+pose.headPitch*4.8+39-4*tight
  c.save();c.translate(x,y)
  const wave=wind?Math.sin(22*t):0, air=id==='wind'?pulse(t,.05,.2,.52,.9):0
  c.save();c.translate(17,5);c.rotate(wind?-1-.46*air+.09*wave:.04+.33*tight)
  const len=wind?42+19*air:32-7*tight, bow=wind?6*Math.sin(22*t-1):4
  surface(c,`M-7 0 Q${bow-7} 17 ${wave*6-6} ${len} L${wave*6+10} ${len} Q${bow+9} 19 9 0Z`,fabric(c,-7,12,10,15,'#426986','#81b7c6','#335872'),'#375f71','knit',-14,0,31,len)
  for(let n=0;n<4;n++){
    const fx=wave*6-5+n*4.5
    stroke(c,`M${fx} ${len+1} l${wave*3} 4`,'#375f71',2)
  }
  stroke(c,`M${wave*6-5} ${len-6} h14`,'#a9dfdf',2.7)
  c.restore()
  c.scale(1-.09*tight,1+.17*tight)
  surface(c,'M-38 -6 Q-2 7 37 -8 Q41 -3 39 6 Q3 23 -37 9 Q-41 4 -38 -6Z',fabric(c,-11,-7,2,16,'#cff2e7','#83bbbe','#345d77'),'#375f71','knit',-42,-8,84,25)
  stroke(c,'M-34 1 Q-8 10 20 3','#d0f2e8',2)
  oval(c,20,6,7,6,glaze(c,20,6,7,'#d3ebe3','#87c2ca','#3c717e'),'#375f71')
  c.restore()
}
function windy(c:Ctx,t:number,front:boolean,id:'wind'|'breeze') {
  if(!front){
    for(let i=0;i<3;i++){
      const u=(t*1.45+i*.36)%1
      c.save();c.translate(25+233*u,105+28*i-11*u)
      c.globalAlpha*=.82*Math.sin(u*pi)
      stroke(c,'M0 6 Q23 -3 53 1 C77 4 71 -16 59 -8','#76a9b5',2.8)
      stroke(c,'M16 11 L43 8','#accdd0',2)
      c.restore()
    }
    // A leaf trails the leading curl; the second follows the hat only in a gust.
    for(let i=0;i<(id==='wind'?2:1);i++){
      const u=ramp(t,.04+i*.24,.85+i*.12)
      c.save();c.globalAlpha*=pulse(u,0,.1,.88,1)
      c.translate(38+270*u,95+68*i-12*u+17*Math.sin(3*pi*u+i))
      c.rotate(.55*Math.cos(3*pi*u+i)+(id==='wind'?u*2*pi:0))
      shape(c,'M-11 0 Q-4 -12 11 -2 Q5 9 -11 0Z',i?fabric(c,-2,-6,0,5,'#ffe69a','#e6b870','#ab6938'):fabric(c,-2,-6,0,5,'#d2ed9e','#a7ca82','#54825b'),i?'#9b7647':'#638568',1.45)
      stroke(c,'M-13 2 Q-8 0 4 -1',i?'#9b7647':'#638568',1.3)
      c.restore()
    }
    if(id==='wind')oval(c,273,246,40,7,'#6c606633')
  }else scarf(c,t,id)
  // Switch behind the rig in flight, above the ear. The paw lands over the brim.
  if(id==='wind'&&front===(t<.31)){
    const h=gust(t)
    hat(c,h.x,h.y,h.angle,.38*h.press)
  }
}
function chill(c:Ctx,t:number) {
  scarf(c,t,'cold')
  for(const start of [.14,.23]){
    const u=ramp(t,start,start+.4)
    if(u<=0||u>=1)continue
    c.save();c.translate(159-64*u,151-28*u)
    c.globalAlpha*=.86*Math.sin(pi*u)
    c.scale(.23+.67*u,.23+.67*u)
    shape(c,'M17 6 Q26 -2 14 -5 Q9 -18 -3 -11 Q-20 -17 -19 -4 Q-30 10 -12 12 Q-4 19 6 11Z','#e8f8ff','#9dbdd0')
    stroke(c,'M-15 -2 Q-17 -8 -9 -7','#fff',2.4);c.restore()
  }
}
function forecast(c:Ctx,t:number) {
  stroke(c,'M51 251 V114 Q51 102 63 102 H108 Q119 102 119 114 V251','#77645c',8)
  shape(c,'M52 251 V114 Q52 104 62 104 H108 Q118 104 118 114 V251Z',grad(c,104,251,'#e9cba5','#c09778'))
  surface(c,'M60 117 H109 V237 H60Z',fabric(c,60,129,109,131,'#bf8e6b','#e6bd95','#c1916f'),'#b38a6a','walnut',60,117,49,120)
  oval(c,105,180,5,5,glaze(c,105,180,5,'#fffbda','#efbb68','#975830'),'#8e6849')
  stroke(c,'M84 143 V161 Q84 165 90 162','#635a58',4)
  const coat=jacket(t)
  c.save();c.translate(coat.x,coat.y)
  c.rotate(.09*Math.sin(pi*ramp(t,.23,.53))-.05*Math.sin(2*pi*ramp(t,.54,.74)))
  stroke(c,'M0 10 C-11 6 -3 -6 0 -4 Q5 -4 4 2','#545779',2.4)
  surface(c,'M-12 9 L-24 15 L-33 43 L-20 49 L-15 31 L-17 64 Q0 69 18 64 L15 31 L21 47 L34 42 L23 15 L12 9Z',fabric(c,-18,13,21,56,'#aee6d6','#70b0a5','#366869'),'#395d60','fleece',-34,8,69,61,2.1)
  stroke(c,'M-18 21 L-20 31 M14 24 L22 41 M5 57 L12 57','#3866639e',2.9)
  shape(c,'M-13 9 Q-15 -2 0 3 Q16 0 12 9 L1 23Z','#ede5cf','#395d60')
  stroke(c,'M1 23 V65 M-13 43 L-6 49 M7 49 L13 43','#395d60',1.6)
  for(const y of [29,39,49])oval(c,-3,y,1.8,1.8,'#ffebaf')
  c.restore()
}

function water(c:Ctx,t:number,front:boolean) {
  const cup=glass(t)
  if(!front){
    oval(c,98,246,55,13,'#5a91994f')
    stroke(c,'M61 245 Q80 252 113 249','#84b3ad',2.6)
    oval(c,130-29*cup.push,246,23,5,'#33596842')
    for(let j=0;j<2;j++){
      c.save();c.translate(77+j*17,144-9*Math.sin(6*t+j))
      stroke(c,'M0 0 C-14 14 9 18 -2 33','#e99256',3)
      c.restore()
    }
    return
  }
  c.save();c.translate(cup.x,cup.y);c.rotate(cup.angle)
  shape(c,'M16 7 Q33 2 30 15 Q29 23 17 23 V18 Q25 18 25 13 Q25 9 17 12Z','#ebfaf4','#517579')
  surface(c,'M-19 0 L-15 27 Q0 34 15 27 L19 0Z',fabric(c,-17,10,18,17,'#effff9','#b8dae2','#648696'),'#517579','glass',-19,0,38,32)
  const level=8+9*cup.drank
  shape(c,`M-14 ${level} Q0 ${level+5} 14 ${level} L12 24 Q0 29 -12 24Z`,fabric(c,-12,level,11,25,'#aae9f0','#75bbcd','#44839f'))
  oval(c,0,level,14,2.8,fabric(c,0,level-3,0,level+3,'#54a4bd','#96daea','#e9ffff'))
  oval(c,0,0,19,4,fabric(c,0,-4,0,4,'#6b919b','#bededc','#eefff3'),'#517579')
  stroke(c,'M-14 -2 Q-4 -5 8 -3','#ffffff',1.65)
  stroke(c,'M-13 6 L-11 19 M-8 3 L4 3','#fffff5',2.4)
  c.restore()
}
function mat(c:Ctx) {
    oval(c,170,251,91,15,'#579e985e')
    oval(c,170,246,92,16,fabric(c,164,230,171,262,'#c4f4eb','#95d7c5','#5fa598'),'#4f8f86',2.1)
    stroke(c,'M86 247 C102 264 237 263 253 247','#e7ffeb',2.1)
    stroke(c,'M102 242 L119 244 M115 248 L129 250 M218 247 L236 244','#5da99c')
}
function summer(c:Ctx,t:number,front:boolean) {
  if(!front)return mat(c)
  const f=fan(t)
  c.save();c.translate(f.x,f.y);c.rotate(f.angle)
  stroke(c,'M0 4 V-34','#815e3e',6);stroke(c,'M0 4 V-34','#c49860',3)
  surface(c,'M0 -18 C-20 -23 -32 -50 -19 -65 Q0 -81 19 -65 C32 -50 20 -23 0 -18Z',fabric(c,-19,-67,21,-26,'#fff5d1','#f0d498','#c0854a'),'#926f46','paper',-28,-75,56,58)
  for(let j=-2;j<=2;j++)stroke(c,`M0 -21 Q${j*8} -39 ${j*8} ${-70+Math.abs(j)*3}`,'#af8956',1.2)
  stroke(c,'M-21 -48 Q-1 -57 21 -48 M-18 -38 Q0 -45 18 -38','#fff0c3',1.4)
  stroke(c,'M-4 -17 H4 M-3 -13 H3','#4d958a',2.8)
  c.restore()
  if(f.wave>0){
    c.save();c.globalAlpha*=f.wave
    stroke(c,'M112 136 Q123 140 128 154 M115 124 Q127 126 134 140','#81bfc3',2.6)
    c.restore()
  }
}

/** Call back and front with a normal source-over context, separated by the existing Kuro render. */
export function drawWeatherFair(ctx:Ctx,id:string,t:number,w:number,h:number,layer:'back'|'front',intensity?:string,isDay?:boolean|null):boolean {
  id=fairWeatherVariant(id,intensity)
  if(!fairIds.has(id))return false
  const alpha=pulse(t,0,.095,.87,1)
  if(!alpha)return true
  const front=layer==='front'
  ctx.save()
  ctx.scale(w/360,h/320)
  ctx.globalAlpha*=alpha
  ctx.lineCap='round';ctx.lineJoin='round'
  const moonlit=isDay===false
  if(!front&&moonlit&&(id==='passing-cloud'||id==='overcast'||id==='wind'||id==='breeze'))drawNightAir(ctx)
  if(!front&&intensity==='light'&&id==='clear-night'){
    ctx.save();ctx.translate(84+22*t,113);ctx.scale(.65,.65);cloud(ctx,0,0);ctx.restore()
  }
  switch(id){
    case 'sunny':
    case 'passing-cloud': sunlight(ctx,t,front,id==='passing-cloud',id==='sunny'&&intensity==='light',moonlit);break
    case 'clear-night': if(!front)night(ctx,t);break
    case 'overcast': if(!front)windowSeat(ctx,t,moonlit);break
    case 'sunset':
      if(!front){
        evening(ctx,t)
        oval(ctx,265,246,45,7,'#74638840')
        hat(ctx,264,237,-.045,ramp(t,.46,.61))
      }
      break
    case 'breeze':
    case 'wind': windy(ctx,t,front,id);break
    case 'uv':
      if(!front){
        surface(ctx,'M60 130 L78 102 L143 102 L126 130Z',fabric(ctx,73,103,78,130,'#d3fae5','#8fc8b5','#4b988d'),'#4d817c','nylon',60,102,83,28)
        shape(ctx,'M60 130 L126 130 L126 135 L60 135Z','#52867b','#4d817c',1)
        stroke(ctx,'M75 126 V243','#548982',4)
        shape(ctx,'M61 131 L126 131 L179 243 L57 243Z',grad(ctx,131,242,'#79b6af12','#559b936e'))
        oval(ctx,274,103,16,16,glaze(ctx,274,103,16,'#fffada','#ffda7d','#eb8a35'),'#cb9457')
        ctx.save();ctx.translate(274,103)
        for(let j=0;j<8;j++){
          ctx.rotate(pi/4)
          stroke(ctx,'M0 -21 V-29','#dc874b',2.7)
        }
        ctx.restore()
        ctx.translate(-35*ramp(t,.26,.55),0);mat(ctx)
      }
      break
    case 'hot': water(ctx,t,front);break
    case 'humid': summer(ctx,t,front);break
    case 'cold': if(front)chill(ctx,t);break
    case 'forecast-cold': if(!front)forecast(ctx,t);break
  }
  ctx.restore()
  return true
}
