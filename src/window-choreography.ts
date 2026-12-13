import {paintPropMaterial} from './cat25-prop-material.ts'
import type {foregroundScene} from './foreground-scene'

type Category=NonNullable<ReturnType<typeof foregroundScene>>['id']
type Side='left'|'right'|null
const lengths={activate:1750,move:1800,resize:1650,maximize:1850,restore:1550,
 fullscreen:Infinity,clear:0,ambient:3100,close:1550} as const
export type WindowCue={window:keyof typeof lengths;side:Side;cue:string|null}

// Reactions depict the category only. No typing simulation, reads, or inferred task outcome.
const badges={
 'site-changed':{color:'#417e98',pitch:.35,tilt:.12},
 'office-word':{color:'#5275af',pitch:.54,tilt:.04},
 'office-excel':{color:'#44826b',pitch:.47,tilt:.07},
 'office-slides':{color:'#b96e40',pitch:.26,tilt:-.08},
 messenger:{color:'#41875d',pitch:.16,tilt:.22},
 explorer:{color:'#a77e37',pitch:.42,tilt:.14},
 typing:{color:'#5964a2',pitch:.29,tilt:-.13},
 thinking:{color:'#8962a4',pitch:.13,tilt:-.24},
 search:{color:'#467d7e',pitch:.39,tilt:.17},
} as const satisfies Record<Category,{color:string;pitch:number;tilt:number}>

function isCategory(cue:unknown):cue is Category{
 return typeof cue==='string'&&Object.hasOwn(badges,cue)
}

/** Native events never imply a close. Losing focus just cancels the current cue. */
export function parseWindowCue(value:unknown):WindowCue|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const {window,side,cue}=value as WindowCue
 const category=cue==='context-clear'&&(window==='fullscreen'||window==='clear')?null:cue
 if(Object.keys(value).some(k=>k!=='window'&&k!=='side'&&k!=='cue')||
    typeof window!=='string'||!Object.hasOwn(lengths,window)||window==='ambient'||window==='close'||
    (side!==null&&side!=='left'&&side!=='right')||(category!==null&&!isCategory(category)))return null
 return {window,side,cue:category}
}

export function windowDurationMs({window,side,cue}:WindowCue):number{
 switch(window){
  case 'activate':case 'ambient':case 'close':return isCategory(cue)?lengths[window]:0
  case 'move':case 'resize':case 'maximize':case 'restore':return side?lengths[window]:0
  case 'fullscreen':return Infinity
  default:return 0
 }
}

type Badge={kind:Category;x:number;y:number;alpha:number;angle:number;turn:number}
function restingPose(){
 return {bodyShiftX:0,bodyTilt:0,headYaw:0,headPitch:0,headTilt:0,headOffsetY:0,eyeGazeX:0,eyeGazeY:0,
  blinkProgress:0,pupilScale:1,earFold:0,earTwitch:0,tailFlickX:0,tailFlickY:0,lieIntensity:0,sleepiness:0,
  leftPaw:{x:164,y:235},rightPaw:{x:204,y:235},leftPawActive:false,rightPawActive:false}
}
export type WindowFrame={cat:ReturnType<typeof restingPose>&{windowTop?:{x:number;y:number}};prop:Badge|null;stage:string;weight:number;rigOffsetY?:number}

/** Sample by elapsed milliseconds. No scene timer, desk resizing or mutation of the physics state. */
export function windowFrame(event:WindowCue,elapsedMs:number,reduced=false):WindowFrame|null{
 const ms=windowDurationMs(event)
 if(!Number.isFinite(elapsedMs)||elapsedMs<0||elapsedMs>=ms)return null
 const {window,side,cue}=event
 const t=reduced?(window==='fullscreen'?950:ms*.45):elapsedMs
 const ease=(a:number,b:number)=>{
  const x=Math.max(0,Math.min(1,(t-a)/(b-a)))
  return x*x*(3-2*x)
 }
 const pulse=(a:number,b:number,c:number,d:number)=>ease(a,b)*(1-ease(c,d))
 // Blend only numeric pose channels. Paw positions and prop opacity have their own curves.
 const weight=reduced?1:window==='fullscreen'?ease(0,140):pulse(0,125,ms-155,ms)
 const dir=side==='right'?1:-1 // source of approach, not the direction of the sidestep
 const cat=restingPose()
 if(window==='fullscreen'){
  const tuck=ease(0,850)
  cat.sleepiness=.8*tuck;cat.lieIntensity=.74*tuck;cat.blinkProgress=tuck
  cat.earFold=.38*tuck;cat.headPitch=.23*tuck
  return {cat,prop:null,stage:'tuck',weight}
 }
 const near=dir<0?cat.leftPaw:cat.rightPaw
 const far=dir<0?cat.rightPaw:cat.leftPaw
 let stage:string,prop:Badge|null=null
 if(window==='move'||window==='resize'||window==='maximize'||window==='restore'){
  const move=window==='move',resize=window==='resize',rise=window==='restore'
  const glance=pulse(0,155,ms-455,ms-105)
  const load=pulse(45,165,190,350)
  const back=pulse(205,move?655:560,ms-625,ms-170)
  const returning=pulse(ms-710,ms-485,ms-375,ms-140)
  stage=t<200?'notice':t>ms-640?'return':move?'sidestep':resize?'brace':rise?'peek':'duck'
  cat.eyeGazeX=dir*.91*glance
  cat.headYaw=dir*(.75*glance-.33*back)
  cat.headTilt=dir*(.15*glance-.32*back)
  cat.headPitch=(rise?-.45:resize ? .33:.18)*back+(rise ? .13:-.10)*load
  cat.eyeGazeY=resize?(-.36+.82*ease(400,940))*glance:cat.headPitch
  cat.earFold=(rise ? .04:.39)*back
  cat.pupilScale+=.21*pulse(30,145,340,660)
  cat.headOffsetY=(rise?-12:move?5:resize?9:16)*back+(rise?4:-3)*load-4*returning
  cat.bodyTilt=dir*(.043*load-.085*back)
  cat.bodyShiftX=reduced?0:dir*(3.4*load-(move?21:resize?8:rise?5:13)*back)
  cat.tailFlickX=reduced?0:dir*(15*back-19*returning)
  if(move&&!reduced){
   // Transfer only a lifted paw. The far paw leads out, the near paw leads home.
   far.y-=15*pulse(165,275,325,435)+11*pulse(1380,1490,1540,1660)
   near.y-=12*pulse(440,545,605,730)+13*pulse(1110,1220,1280,1380)
   far.x-=dir*21*pulse(210,390,1425,1615)
   near.x-=dir*21*pulse(485,680,1155,1335)
   cat.headOffsetY-=.48*(470-near.y-far.y)
  }else if(resize){
   // Set the wrist first, then trace a short vertical edge before releasing.
   near.y-=(47-31*ease(565,960))*pulse(170,485,1130,1460)
   near.x+=dir*27*pulse(235,535,1030,1385)
  }
 }else{
  if(!isCategory(cue))return null
  const work=window==='ambient',close=window==='close'
  const look=pulse(0,work?465:165,ms-490,ms-85)
  const load=work?pulse(175,415,540,805):close?pulse(25,125,160,320):pulse(90,260,330,485)
  const touch=work?pulse(510,940,2130,2610):close?pulse(155,425,1090,1380):pulse(310,605,1130,1470)
  // The prop responds only while in the paw. End with a short readable hold.
  const turn=work?ease(985,2010):close?ease(445,940):ease(630,1050)
  const arc=Math.sin(turn*Math.PI)
  const focus=badges[cue]
  const alpha=work?pulse(320,740,2300,2750):close?pulse(0,165,965,1210):pulse(185,460,1250,1550)
  stage=close?'tidy':work?'watch':t<360?'glance':t<1020?'greet':'settle'
  cat.eyeGazeX=dir*(.88-.28*turn)*look
  cat.headYaw=dir*(.67-.28*turn)*look
  cat.headPitch=(focus.pitch+(close ? .27*turn:0))*look
  cat.eyeGazeY=cat.headPitch
  cat.headTilt=dir*focus.tilt*(1-1.5*turn)*look
  cat.headOffsetY=(work?6:close?10:-5)*touch+3*load
  // Both shipped rigs carry the tail on the right. Counterbalance below the card.
  cat.tailFlickX=-dir*25*look
  cat.tailFlickY=26*look
  cat.bodyTilt=dir*(.044*touch-.03*load)
  cat.bodyShiftX=reduced?0:dir*((work?4:8)*touch-3*load)
  cat.earTwitch=reduced?0:dir*(cue==='messenger'?3:1.5)*touch*Math.sin(t*.012)
  cat.blinkProgress=reduced?0:pulse(ms-485,ms-390,ms-355,ms-230)
  // Category gestures drive both the near paw and the illustration on its card.
  let slide=0,lift=0
  switch(cue){
   case 'site-changed':slide=9*turn;lift=3*arc;break
   case 'office-word':slide=-6*turn;lift=11*arc;break
   case 'office-excel':slide=6*Math.min(1,2*turn);lift=-7*Math.max(0,2*turn-1);break
   case 'office-slides':slide=13*turn;lift=8*turn;break
   case 'messenger':lift=11*turn+4*arc;break
   case 'explorer':lift=8*arc;slide=-3*arc;break
   case 'typing':slide=5*arc;break
   case 'thinking':lift=4*arc;break
   case 'search':slide=6*Math.sin(turn*Math.PI*2);lift=6*arc;break
  }
  if(work){
   if(cue==='site-changed'||cue==='office-word')cat.eyeGazeX+=dir*.12*Math.sin(t*.006)*touch
   if(cue==='messenger')cat.headTilt+=dir*.19*touch
   if(cue==='typing'||cue==='thinking')cat.headTilt-=dir*.14*touch
   if(cue==='office-excel')cat.eyeGazeY+=.23*turn*look
  }
  const strength=work ? .6:1
  const x=184+dir*(close?104-45*turn:112-7*touch+strength*slide)
  const y=close?212+28*turn-6*arc:203-strength*(13*touch+lift)
  const angle=dir*(close ? .32*turn:.11*(1-turn)-.07*arc)
  prop={kind:cue,x,y,angle,alpha,turn}
  // Contact point is local to the rotating card, just outside the painted edge.
  near.x+=(x-dir*29*Math.cos(angle)-near.x)*touch
  near.y+=(y-dir*29*Math.sin(angle)-near.y)*touch-11*Math.sin(touch*Math.PI)
 }
 // An inactive Kuro paw follows the seat. Pin the supporting paw in rig space instead.
 cat.leftPawActive=cat.bodyShiftX!==0||cat.leftPaw.y!==235||cat.leftPaw.x!==164
 cat.rightPawActive=cat.bodyShiftX!==0||cat.rightPaw.y!==235||cat.rightPaw.x!==204
 return {cat,prop,stage,weight}
}

/** Small symbolic badge only. An authorized app icon uses the existing portal instead. */
export function drawWindowProp(c:CanvasRenderingContext2D,{prop,stage}:WindowFrame){
 if(!prop||prop.alpha<=0)return
 const {kind,x,y,angle}=prop
 const turn=stage==='tidy'?1-prop.turn:prop.turn
 const ink=badges[kind].color
 c.save()
 try{
  c.setTransform(c.canvas.width/360,0,0,c.canvas.height/320,0,0)
  c.translate(x,y);c.rotate(angle);c.globalAlpha*=prop.alpha
  if(x>184&&kind!=='typing'&&kind!=='office-slides')c.scale(-1,1)
  c.strokeStyle=ink;c.lineWidth=2.5;c.lineCap='round';c.lineJoin='round'
  const box=(x:number,y:number,w:number,h:number,r:number,fill:string=ink)=>{
   c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill()
  }
  const line=(x:number,y:number,x2:number,y2:number)=>{
   c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()
  }
  const rim=c.createLinearGradient?.(-22,-21,15,21)
  if(typeof rim?.addColorStop==='function'){
   c.save()
   c.shadowColor='rgba(22,32,40,.24)';c.shadowBlur=3*c.canvas.height/320;c.shadowOffsetY=2*c.canvas.height/320
   rim.addColorStop(0,'#ffffff');rim.addColorStop(.45,'#f7fafb');rim.addColorStop(1,'#c4d4df')
   c.beginPath();c.roundRect(-27,-21,54,42,9);c.fillStyle=rim;c.fill();c.restore()
   paintPropMaterial(c,kind==='office-word'||kind==='explorer'||kind==='messenger'?'paper':'glass',-27,-21,54,42)
  }else box(-27,-21,54,42,9,'#f8fbff')
  c.stroke()
  switch(kind){
   case 'site-changed':{
    // A tab slides across the header and draws a new page into view.
    box(-21,-15,42,7,3,'#c9e8ef');box(-20+20*turn,-15,20,7,3)
    c.beginPath();c.rect(-21,-5,42,20);c.clip()
    const edge=21-42*turn
    line(-18,-1,17,-1);line(-18,5,12,5);line(-18,11,6,11)
    box(edge,-5,42,20,0,'#f8fbff')
    box(edge+1,-3,14,16,3);line(edge+20,0,edge+39,0);line(edge+20,9,edge+34,9)
    break
   }
   case 'office-word':{
    // The turning leaf narrows to the spine, then lands over the opposite page.
    box(-21,-15,42,30,3,'#dce8fc')
    for(const d of [-1,1])for(let n=0;n<3;n++)line(5*d,n*8-8,(n===2?12:17)*d,n*8-8)
    const edge=21*Math.cos(turn*Math.PI),bow=8*Math.sin(turn*Math.PI)
    c.beginPath();c.moveTo(0,-13);c.quadraticCurveTo(edge*.5,-15-bow,edge,-14)
    c.lineTo(edge,14);c.quadraticCurveTo(edge*.5,12-bow,0,14);c.closePath()
    c.fillStyle='#ffffff';c.fill();c.stroke()
    if(Math.abs(edge)>8)for(let n=0;n<2;n++)line(edge*.22,n*8-7,edge*.77,n*8-7)
    break
   }
   case 'office-excel':{
    for(let i=0;i<9;i++)box(-20+i%3*14,-14+Math.floor(i/3)*10,12,8,1,'#b5d8ca')
    const col=-20+28*Math.min(1,2*turn),row=-14+20*Math.max(0,2*turn-1)
    box(col,row,12,8,1);c.stroke();box(col+10,row+6,5,5,1)
    break
   }
   case 'office-slides':{
    // Part the curtains from the centre to reveal a little projection screen.
    box(-18,-11,36,22,3,'#ffe2b9')
    c.beginPath();c.moveTo(-4,-7);c.lineTo(7,0);c.lineTo(-4,7);c.fillStyle=ink;c.fill()
    const w=21-17*turn
    for(const d of [-1,1]){
     const edge=d*(21-w)
     box(d===1?edge:-21,-14,w,28,2)
     box(edge+d*2-1,-13,2,26,1,'#ffcb86')
    }
    line(-21,-15,21,-15)
    break
   }
   case 'messenger':{
    // Lift the flap first. No actual message, sender, status or unread count.
    const flap=4-19*Math.min(1,turn*2)
    c.beginPath();c.moveTo(-19,-3);c.lineTo(0,flap);c.lineTo(19,-3)
    c.fillStyle='#bce4ce';c.fill();c.stroke()
    const top=-3-13*Math.max(0,(turn-.25)/.75)
    box(-14,top,28,13,5)
    for(let i=0;i<3;i++)box(-9+i*7,top+4,4,4,2,'white')
    box(-19,-3,38,18,3,'#d1eddd');c.stroke()
    line(-17,-2,0,8);line(0,8,17,-2)
    break
   }
   case 'explorer':
    box(-19,-12,17,8,2);box(-15,-5-10*turn,30,17,2,'#ffe4a1')
    line(-10,1-10*turn,7,1-10*turn);box(-19,-2,38,15,4);break
   case 'search':
    c.beginPath();c.arc(-10+10*turn,-4,10,0,Math.PI*2);c.stroke();line(-3+10*turn,3,8+10*turn,14);break
   case 'typing':
    for(const d of [-1,1]){
     const gap=d*(6+5*turn)
     line(gap,-9,gap+d*8,0);line(gap+d*8,0,gap,9)
    }
    line(-4*turn,13,4*turn,-13);break
   case 'thinking':
    for(let i=0;i<3;i++)box(i*12-15,-3-5*Math.sin(turn*Math.PI*2-i),6,6,3)
  }
 }finally{c.restore()}
}
