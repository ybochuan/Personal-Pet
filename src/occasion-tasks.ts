import { relieve, type Relief } from './occasion-materials.ts'
// Storyboard samples only. The owner of the task decides which event really happened.
// No title, deadline, count, provider, clock or callback crosses this boundary.
type Point={x:number;y:number}
type Ctx=CanvasRenderingContext2D
type Pose=Readonly<Record<string,number|boolean|Point>>
type TaskFrame={ms:number;pose:Pose;paint:(ctx:Ctx,layer:'behind'|'front')=>void}
const timing={
 'todo-created':[2300,2050],'todo-soon':[2500,1560],'todo-due':[2450,1160],
 'todo-batch':[2400,1660],'todo-overdue':[2600,1790],'todo-snoozed':[2500,1790],
 'todo-syncing':[2400,1130],'todo-done':[3800,1960],'todo-failed':[2400,1310],
 'todo-changed':[2700,1250],
} as const
const ink='#3f425b',cream='#fff9ea',brass='#ffbf5a',aqua='#8fd5cc',blue='#96b9ec',rust='#cf6e60'
const tau=Math.PI*2
const pt=(x:number,y:number)=>({x,y})
const left=pt(164,235),right=pt(204,235)
function mix(a:Point,b:Point,k:number){return pt(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k)}
function shape(c:Ctx,color:string,border=true,surface?:Relief){
 c.fillStyle=color;c.fill();if(surface)relieve(c,color,surface)
 if(border){c.strokeStyle=ink;c.lineWidth=2.2;c.stroke()}
}
function box(c:Ctx,x:number,y:number,w:number,h:number,r:number,color:string,border=true,material:Relief[4]='paper'){
 c.beginPath();c.roundRect(x,y,w,h,r);shape(c,color,border,[x,y,w,h,material])
}
function dot(c:Ctx,x:number,y:number,r:number,color:string,border=false,material:Relief[4]='round'){
 c.beginPath();c.arc(x,y,r,0,tau);shape(c,color,border,[x-r,y-r,2*r,2*r,material])
}
function line(c:Ctx,x:number,y:number,X:number,Y:number,color=ink,w=2.8){
 c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=w;c.strokeStyle=color;c.stroke()
}
function sheet(c:Ctx,x:number,y:number,tab:string,ruled=true){
 box(c,x-39,y-23,80,51,7,'#44375a32',false)
 box(c,x-40,y-26,80,51,7,cream)
 line(c,x-33,y+21,x+32,y+21,'#a375513e',1.35)
 line(c,x-33,y+22.5,x+32,y+22.5,'#fff8e4cc',1.2)
 box(c,x-30,y-20,19,6,3,tab,false)
 if(ruled){
  line(c,x-28,y-3,x+22,y-3,'#7285a1',3.5)
  line(c,x-28,y+10,x+5,y+10,'#a9bacb',3.5)
 }
}
function stamp(c:Ctx,x:number,y:number){
 for(const [dx,dy,r] of [[0,3,4.8],[-6,-2,2.35],[0,-5,2.45],[6,-2,2.35]])dot(c,x+dx,y+dy,r,'#ca7660')
}
function pencil(c:Ctx,nib:Point,alpha:number){
 if(!alpha)return
 c.save();c.globalAlpha*=alpha
 c.translate(nib.x,nib.y)
 line(c,0,0,30,-45,ink,9)
 line(c,2,-3,30,-45,'#ffe1ab',5)
 line(c,6,-9,29,-44,brass,5)
 line(c,5,-10,27,-43,'#fff4c6cb',1.5)
 line(c,26,-39,24,-36,cream,5)
 dot(c,30,-45,2.7,rust)
 c.restore()
}
// Let the skin's actual forepaw cover the middle of the pen and the stamp.
// Clip only inside the distal limb, never paint an extra paw in a guessed fur colour.
function exposeGrip(c:Ctx,paw:Point){
 const a=Math.atan2(180-paw.y,204-paw.x),r=6
 const dx=r*Math.cos(a+Math.PI/2),dy=r*Math.sin(a+Math.PI/2)
 const reach=Math.min(36,Math.max(9,paw.y-205))
 const x=paw.x+reach*Math.cos(a),y=paw.y+reach*Math.sin(a)
 c.beginPath();c.moveTo(paw.x+dx,paw.y+dy)
 c.arc(paw.x,paw.y,r,a+Math.PI/2,a+Math.PI*1.5)
 c.lineTo(x-dx,y-dy);c.moveTo(x+dx,y+dy);c.lineTo(paw.x+dx,paw.y+dy)
 c.strokeStyle='#3f425b55';c.lineWidth=2.5;c.stroke()
 c.beginPath();c.rect(0,0,360,320);c.moveTo(paw.x+dx,paw.y+dy)
 c.arc(paw.x,paw.y,r,a+Math.PI/2,a+Math.PI*1.5)
 c.lineTo(x-dx,y-dy);c.lineTo(x+dx,y+dy);c.closePath()
 c.clip('evenodd')
}
function dial(c:Ctx,x:number,y:number,a:number,r:number){
 dot(c,x,y,r,brass,true,'gold');dot(c,x,y,r-4,cream)
 for(let i=0;i<4;i++)dot(c,x+(r-7)*Math.cos(i*tau/4),y+(r-7)*Math.sin(i*tau/4),1.4,ink)
 line(c,x,y,x-5,y+4,ink,3.5)
 line(c,x,y,x+(r-7)*Math.sin(a),y-(r-7)*Math.cos(a),rust,3)
 dot(c,x,y,2.5,ink)
}
function calendar(c:Ctx,x:number,y:number,tab:string){
 box(c,x-43,y-31,86,64,7,cream)
 box(c,x-43,y-31,86,14,5,tab)
 for(const dx of [-25,25])line(c,x+dx,y-36,x+dx,y-26,ink,5)
 for(let i=0;i<10;i++)box(c,x-32+i%5*14,y-9+Math.floor(i/5)*16,8,8,2,i===4?tab:'#c9d4df',false)
}
function arc(c:Ctx,x:number,y:number,r:number,a:number,b:number,color:string,w:number){
 c.beginPath();c.arc(x,y,r,a,b);c.strokeStyle=color;c.lineWidth=w;c.stroke()
}
function wristwatch(c:Ctx,paw:Point,advance:number){
 const x=paw.x,y=paw.y+9,a=-1.16+.82*advance
 box(c,x-10,y-32,20,64,6,'#527da6')
 box(c,x-26,y-4,7,9,3,brass)
 dot(c,x,y,23,blue,true,'ceramic');dot(c,x,y,19,cream,true)
 for(let i=0;i<12;i++)dot(c,x+15*Math.sin(i*tau/12),y-15*Math.cos(i*tau/12),i%3?.95:1.7,ink)
 // The remaining sector narrows, but never reaches twelve or starts the bell.
 arc(c,x,y,15,a-Math.PI/2,-Math.PI/2,brass,4)
 line(c,x,y,x+8,y+4,ink,3.7)
 line(c,x,y,x+14*Math.sin(a),y-14*Math.cos(a),rust,3.1)
 dot(c,x,y,2.8,ink)
}
const bellPivot=pt(270,155)
function bell(c:Ctx,swing:number,clapper:number,ring:number){
 c.save();c.translate(bellPivot.x,bellPivot.y);c.rotate(swing)
 dot(c,0,0,6,brass,true);dot(c,0,0,2.5,ink)
 c.save();c.translate(0,20);c.rotate(clapper)
 line(c,0,0,0,21);dot(c,0,22,6,rust,true);c.restore()
 c.beginPath();c.moveTo(-23,35);c.bezierCurveTo(-11,23,-25,5,0,5)
 c.bezierCurveTo(25,5,11,23,23,35);c.closePath();shape(c,brass,true,[-23,5,46,30,'gold'])
 line(c,-9,14,-11,23,cream,4)
 box(c,-25,31,50,8,4,'#ffdb89',true,'gold')
 c.restore()
 if(!ring)return
 c.save();c.globalAlpha*=ring
 for(const r of [39,48])arc(c,bellPivot.x,bellPivot.y+16,r+4*ring,-.26,.26,'#e29933',3.8)
 line(c,bellPivot.x-10,bellPivot.y-13,bellPivot.x-16,bellPivot.y-20,'#e29933',3.8)
 line(c,bellPivot.x+2,bellPivot.y-16,bellPivot.x+2,bellPivot.y-25,'#e29933',3.8)
 c.restore()
}

export function taskFrame(id:string,elapsedMs:number,phase:'day'|'7d'|'3d'|'1d',reduced:boolean):TaskFrame|undefined{
 if(phase!=='day'||!Object.hasOwn(timing,id))return
 const [ms,key]=timing[id as keyof typeof timing]
 const t=reduced?key:Number.isFinite(elapsedMs)?elapsedMs:0
 const step=(start:number,end:number)=>{
  const u=Math.min(1,Math.max(0,(t-start)/(end-start)))
  return u*u*(3-2*u)
 }
 const beat=(a:number,b:number,h:number,d:number)=>step(a,b)*(1-step(h,d))
 const visible=beat(0,150,ms-215,ms)
 const grip=beat(120,350,ms-210,ms)
 let l=left,r=right,gaze=0,tilt=0,nod=0,tail=0,ears=0,blink=0,relief=0,lookUp=0
 let front:(c:Ctx)=>void
 switch(id){
  case 'todo-created':{
   const pull=step(350,600),first=step(600,930),next=step(950,1120),second=step(1120,1450)
   const press=beat(1510,1740,1820,1980)
   const x=143+37*pull,y=269-18*pull
   // The point lifts between lines. Both the nib and the ink consume the same distance.
   const nib=pt(153+34*first*(1-next)+23*second,247+13*next-14*(1-pull)-9*Math.sin(next*Math.PI)-17*step(1450,1570))
   l=pt(x-40,y-21)
   r=mix(pt(nib.x+13,nib.y-20),pt(205,234+11*press),step(1510,1690))
   gaze=(nib.x-184)/62;nod=6*press
   front=c=>{
    box(c,131,216,98,68,9,'#cca98c',true,'wood')
    sheet(c,x,y,brass,false)
    box(c,170,213,28,10,4,aqua)
    if(first)line(c,153,247,153+34*first,247,'#50658a',3.4)
    if(second)line(c,153,260,153+23*second,260,'#50658a',3.4)
    pencil(c,nib,beat(370,570,1450,1550))
    if(t>=1740)stamp(c,205,251)
   }
   break
  }
  case 'todo-soon':{
   const lift=beat(230,650,1960,2250),pull=step(840,1210),press=step(1210,1390)
   l=pt(164-42*lift,235-45*lift)
   const x=224-32*pull,y=265-16*pull+6*press
   r=mix(right,pt(x+25,y-28+9*press),beat(540,820,2020,2280))
   gaze=-.93+1.44*beat(500,720,1100,1360)
   tilt=-.17*lift;tail=18*beat(430,670,730,1040);nod=5*beat(1180,1390,1430,1650)
   front=c=>{
    c.save()
    exposeGrip(c,pose.rightPaw)
    sheet(c,x,y,blue,false)
    box(c,x-30,y-4,13,13,3,'#e4efff')
    line(c,x-8,y-2,x+26,y-2,'#7285a1',3.4)
    line(c,x-8,y+9,x+15,y+9,'#a9bacb',3.4)
    c.restore()
    wristwatch(c,pose.leftPaw,step(800,2020))
   }
   break
  }
  case 'todo-due':{
   const push=step(360,740),reach=beat(735,925,1300,1580),tap=beat(930,1060,1160,1280)
   const x=151+19*push,y=239+24*push
   l=pt(x-43,y-16)
   r=mix(mix(pt(x+43,y-16),pt(209,206),reach),pt(bellPivot.x-32,bellPivot.y+35),tap)
   // The paw holds the lip across a 12 fps frame. The clapper trails the shell.
   const age=Math.max(0,t-1100),decay=Math.exp(-age/430)*(1-step(1850,2080))
   const swing=-.63*Math.sin(age*Math.PI/200)*decay
   const clapper=.98*Math.sin(Math.max(0,age-45)*Math.PI/200)*decay
   const ring=beat(1100,1190,1250,1450)+.6*beat(1460,1520,1570,1760)
   gaze=.91*beat(610,820,1640,1960)-.35*(1-push);ears=2.1*beat(1110,1210,1290,1490)
   nod=4*push-10*beat(1110,1250,1350,1680);tilt=.12*reach;tail=-16*beat(1110,1300,1360,1620)
   front=c=>{
    sheet(c,x,y,brass)
    bell(c,swing,clapper,ring)
   }
   break
  }
  case 'todo-batch':{
   const align=step(350,880),draw=step(1080,1560)
   const spread=21-15*align,x=177+31*draw,y=245-20*draw
   l=pt(134-spread,235+9*align);r=pt(x+47+spread-6,y-8)
   gaze=-.55+.98*step(500,1030);tilt=.1*draw;nod=4*beat(690,890,940,1110)
   front=c=>{
    // The tabs mean "a stack", not a fabricated live task count.
    sheet(c,177-spread,263,blue)
    sheet(c,177,254,aqua)
    sheet(c,x+spread-6,y,brass)
    for(let i=0;i<3;i++)box(c,x+spread+6+i*6,y-20,4,7,2,ink,false)
   }
   break
  }
  case 'todo-overdue':{
   const turn=step(420,930),flat=step(1030,1420),push=step(1520,1860)
   const x=177+6*push,y=244+16*push,curl=21*(1-flat)
   l=pt(x-44,y+13-48*turn)
   r=pt(x+45-9*flat,y-21+35*flat)
   gaze=-.53+.98*step(850,1130);nod=8*beat(610,1230,1510,2110);blink=.7*beat(1860,1950,1990,2160)
   front=c=>{
    calendar(c,x,y,rust)
    if(turn<1){
     const h=47*(1-turn)
     box(c,x-41,y-16,82,h,3,'#fff0df')
     line(c,x-39,y-16+h,x+39,y-16+h,rust,3)
    }
    if(curl>1){
     c.beginPath();c.moveTo(x+41-curl,y+30);c.lineTo(x+41-curl,y+30-curl);c.lineTo(x+41,y+30-curl)
     c.closePath();shape(c,'#ffd3b7')
    }
   }
   break
  }
  case 'todo-snoozed':{
   const tuck=step(350,890),wind=step(1100,1650),a=-.85+2.28*wind
   l=pt(102+14*tuck,212+25*tuck)
   r=mix(pt(216,213),pt(234+27*Math.sin(a),248-27*Math.cos(a)),step(810,1080))
   gaze=-.42+1.07*step(720,990);nod=8*beat(1670,1840,1880,2100)
   front=c=>{
    calendar(c,154,248,blue)
    sheet(c,141+13*tuck,222+28*tuck,brass)
    box(c,110,253,88,30,6,'#a3c6ef')
    line(c,142,261,165,261,cream,4)
    const dx=234+23*Math.sin(a),dy=248-23*Math.cos(a)
    dot(c,dx,dy,5,brass,true)
    dial(c,234,248,a,21)
   }
   break
  }
  case 'todo-syncing':{
   const lift=step(350,730),y=263-18*lift
   // One quiet reading pass, not a bouncing loader or a progress promise.
   // The eyes lead each dot; the note stays level, even while looking up.
   const middle=step(860,1050),last=step(1340,1530),wait=step(1710,1970)
   const dots=[lift-middle,middle-last,last-wait]
   l=pt(138,y-10);r=pt(230,y-10)
   gaze=.38*(-lift+step(760,950)+step(1240,1430)-wait)
   lookUp=wait;nod=2*lift-5*wait;tilt=.09*wait
   front=c=>{
    sheet(c,184,y,blue,false)
    for(let i=0;i<dots.length;i++){
     const k=dots[i]
     c.save();c.globalAlpha*=.44+.56*k
     dot(c,168+i*16,y+5,3.6+1.4*k,'#52668a')
     c.restore()
    }
   }
   break
  }
  case 'todo-done':{
   const down=step(350,560),up=step(560,960),press=beat(1100,1430,1550,1840)
   const fold=step(2200,2530),file=step(2530,2970),wave=beat(2840,3060,3270,3510)
   const lift=beat(1550,1830,2120,2390),bounce=beat(2970,3050,3060,3220)
   const nib=pt(157+12*down+27*up,249+11*down-26*up-16*(1-step(200,350))-15*step(960,1120))
   const y=251+26*file-3*bounce
   l=pt(137+6*file,y-22)
   const paw=pt(204+20*lift+27*wave,y-30+23*press-15*lift-57*wave)
   r=mix(pt(nib.x+13,nib.y-20),paw,step(1060,1270))
   relief=beat(2980,3130,3300,3520)
   gaze=(nib.x-184)/64+.23*press-.18*wave
   nod=7*press-7*wave+10*relief;tail=13*wave;blink=.6*beat(1350,1430,1490,1600)
   front=c=>{
    box(c,127,258,106,49,7,'#507d80')
    box(c,135,264,90,34,5,'#365863')
    // One physical sheet: the pocket hides its lower edge, not the proof of completion.
    c.save();c.translate(180,y)
    sheet(c,0,0,aqua,false)
    if(down)line(c,-23,-2,-23+12*down,-2+11*down,'#14795c',5.2)
    if(up)line(c,-11,9,-11+27*up,9-26*up,'#14795c',5.2)
    if(t>=1430){
     arc(c,24,-3,12,0,tau,'#ca7660',2.1)
     stamp(c,24,-3)
    }
    if(fold)box(c,-39,24-12*fold,78,12*fold,4,'#d9e8de')
    c.restore()
    box(c,126,290-4*bounce,108,19+4*bounce,6,'#91d6c2')
    box(c,167,295-4*bounce,26,9,3,'#ffda89',true,'gold')
    pencil(c,nib,beat(130,300,980,1130))
    if(relief){
     c.save();c.globalAlpha*=relief
     const x=124-18*step(2980,3520)
     for(const offset of [0,8]){
      c.beginPath();c.moveTo(x+13,154+offset);c.quadraticCurveTo(x+1,156+offset,x-5,148+offset)
      c.strokeStyle='#85b5c3';c.lineWidth=2.8;c.stroke()
     }
     c.restore()
    }
   }
   break
  }
  case 'todo-failed':{
   const halt=step(350,560),part=step(560,850),gap=1+10*part
   l=pt(138,236);r=pt(241-11*halt+9*part,214+20*halt-8*part)
   gaze=.38-.62*step(620,1100);tilt=-.22*beat(590,1020,1580,2060);nod=4*halt
   front=c=>{
    sheet(c,184,248,'#bfada4',false)
    for(const d of [-1,1]){
     line(c,184+d*31,252,184+d*(gap+10),252)
     box(c,184+d*(gap+6)-6,245,12,14,4,'#c6bac1')
     if(d<0)for(const y of [249,255])line(c,184-gap,y,188-gap,y)
    }
    if(part>.8)line(c,187,241,181,263,rust,3.7)
   }
   break
  }
  case 'todo-changed':{
   const remove=step(350,930),replace=step(1530,2150)
   const old=pt(174-42*remove,247+7*remove+25*replace)
   const fresh=pt(241-13*remove-44*replace,261-24*remove+10*replace)
   l=mix(pt(old.x-38,old.y-23),pt(139,233),step(1620,2160));r=pt(fresh.x+31,fresh.y-25)
   gaze=-.65+1.22*step(840,1190)-.56*replace;tilt=.13*gaze;nod=4*replace
   front=c=>{
    if(replace<1){
     c.save();c.globalAlpha*=1-replace;sheet(c,old.x,old.y,'#a8b6c9')
     line(c,old.x-29,old.y+2,old.x+24,old.y+2,'#89848f',2)
     c.restore()
    }
    sheet(c,fresh.x,fresh.y,brass)
    box(c,fresh.x+10,fresh.y+7,18,6,3,blue,false)
   }
   break
  }
  default:return
 }
 const look=beat(0,120,ms-320,ms)
 const pose={
  bodySquash:1,bodyShiftX:0,bodyTilt:0,lieIntensity:0,
  leftPaw:mix(left,l,grip),rightPaw:mix(right,r,grip),leftPawActive:grip>0,rightPawActive:grip>0,
  eyeGazeX:gaze*look,eyeGazeY:(.74-.63*lookUp)*look,headYaw:gaze*.58*grip,headTilt:tilt*grip,headPitch:(.39-.32*lookUp)*grip-.35*relief,
  petHead:.72*relief,earFold:.32*relief,yawnAmount:.16*relief,
  headOffsetY:nod*grip,tailFlickX:tail,tailFlickY:id==='todo-due'?23*grip-tail*.35:-tail*.65,earTwitch:ears,blinkProgress:blink,
 }
 return {ms,pose,paint(c,layer){
  if(!visible)return
  c.save()
  try{
   c.globalAlpha*=visible;c.lineCap='round';c.lineJoin='round'
   if(layer==='front'){
    if(id==='todo-created'||id==='todo-done'&&t<2800||id==='todo-overdue')exposeGrip(c,pose.rightPaw)
    front(c)
   }
   else{
    c.beginPath();c.ellipse(183,278,92,10,0,0,tau);shape(c,'#32243920',false)
   }
  }finally{c.restore()}
 }}
}
