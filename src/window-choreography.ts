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
  blinkProgress:0,pupilScale:1,earFold:0,earTwitch:0,tailFlickX:0,lieIntensity:0,sleepiness:0,
  leftPaw:{x:164,y:235},rightPaw:{x:204,y:235},leftPawActive:false,rightPawActive:false}
}
export type WindowFrame={cat:ReturnType<typeof restingPose>;prop:Badge|null;stage:string}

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
 const dir=side==='right'?1:-1 // source of approach, not the direction of the sidestep
 const cat=restingPose()
 if(window==='fullscreen'){
  const tuck=ease(0,850)
  cat.sleepiness=.8*tuck;cat.lieIntensity=.74*tuck;cat.blinkProgress=tuck
  cat.earFold=.38*tuck;cat.headPitch=.23*tuck
  return {cat,prop:null,stage:'tuck'}
 }
 const near=dir<0?cat.leftPaw:cat.rightPaw
 const far=dir<0?cat.rightPaw:cat.leftPaw
 let stage:string,prop:Badge|null=null
 if(window==='move'||window==='resize'||window==='maximize'||window==='restore'){
  const glance=pulse(0,155,ms-500,ms-100)
  const back=pulse(115,535,ms-640,ms-85)
  const returning=pulse(ms-690,ms-490,ms-330,ms-80)
  const move=window==='move',resize=window==='resize',rise=window==='restore'
  stage=t<200?'notice':t>ms-640?'return':move?'sidestep':resize?'brace':rise?'peek':'duck'
  cat.eyeGazeX=dir*.91*glance
  cat.headYaw=dir*(.75*glance-.33*back)
  cat.headTilt=dir*(.15*glance-.32*back)
  cat.headPitch=(rise?-.45:resize ? .33:.18)*back
  cat.eyeGazeY=resize?-.36*glance+.82*ease(300,940)*glance:cat.headPitch
  cat.earFold=(rise ? .04:.39)*back
  cat.pupilScale+=.21*pulse(30,145,340,660)
  cat.headOffsetY=(rise?-12:move?5:resize?9:16)*back-4*returning
  cat.bodyTilt=-dir*.085*back
  cat.bodyShiftX=reduced?0:-dir*(move?21:resize?8:rise?5:13)*back
  cat.tailFlickX=reduced?0:dir*(15*back-19*returning)
  // Move both feet with the seat. On the way home the leading paw changes.
  near.x+=cat.bodyShiftX;far.x+=cat.bodyShiftX
  if(move){
   far.y-=14*pulse(110,265,330,474)+10*pulse(1320,1460,1500,1660)
   near.y-=12*pulse(355,495,590,754)+12*pulse(1100,1250,1290,1420)
   cat.headOffsetY-=.55*(470-near.y-far.y)
  }else if(resize){
   near.x+=dir*32*back
   near.y-=(52-34*ease(400,970))*back
  }
 }else{
  if(!isCategory(cue))return null
  const work=window==='ambient',close=window==='close'
  const look=pulse(0,work?465:165,ms-490,ms-50)
  const touch=work?pulse(500,1000,1870,2570):close?pulse(80,340,805,1200):pulse(350,665,869,1300)
  const turn=work?ease(780,1900):close?ease(260,990):ease(560,1000)
  const focus=badges[cue]
  const lift=work?5:close?-30:18
  const alpha=pulse(close?0:180,close?155:465,ms-600,ms-165)
  stage=close?'tidy':work?'watch':t<360?'glance':t<1020?'greet':'settle'
  cat.eyeGazeX=dir*(.92-.32*turn)*look
  cat.headYaw=dir*(.67-.28*turn)*look
  cat.headPitch=(focus.pitch+(close ? .27*turn:0))*look
  cat.eyeGazeY=cat.headPitch
  cat.headTilt=dir*focus.tilt*(1-1.5*turn)*look
  cat.headOffsetY=(work?6:close?10:-5)*touch
  cat.bodyShiftX=reduced?0:dir*(work?4:8)*touch
  cat.earTwitch=reduced?0:dir*(cue==='messenger'?3:1.5)*touch*Math.sin(t*.012)
  cat.blinkProgress=reduced?0:pulse(ms-600,ms-480,ms-436,ms-300)
  // Small prop at paw height. Reading is a left/right scan, messaging a listening tilt,
  // and code/assistant activity a thoughtful head turn, not a success notification.
  if(work){
   if(cue==='site-changed'||cue==='office-word')cat.eyeGazeX+=dir*.21*Math.sin(t*.006)*touch
   if(cue==='messenger')cat.headTilt+=dir*.19*touch
   if(cue==='typing'||cue==='thinking')cat.headTilt-=dir*.14*touch
   if(cue==='office-excel')cat.eyeGazeY+=.23*turn*look
  }
  const x=184+dir*(close?88-42*turn:98-12*touch)
  const y=221-lift*(close?turn:touch)
  prop={kind:cue,x,y,angle:dir*(close ? .5*turn:.13*(1-turn)),alpha,turn}
  near.x+=(x-dir*24-near.x)*touch
  near.y+=(y-4-near.y)*touch
 }
 cat.leftPawActive=cat.leftPaw.y!==235||cat.leftPaw.x!==164
 cat.rightPawActive=cat.rightPaw.y!==235||cat.rightPaw.x!==204
 return {cat,prop,stage}
}

/** Small symbolic badge only. An authorized app icon uses the existing portal instead. */
export function drawWindowProp(c:CanvasRenderingContext2D,{prop}:WindowFrame){
 if(!prop||prop.alpha<=0)return
 const {kind,x,y,angle,turn}=prop
 const ink=badges[kind].color
 c.save()
 try{
  c.setTransform(c.canvas.width/360,0,0,c.canvas.height/320,0,0)
  c.translate(x,y);c.rotate(angle);c.globalAlpha*=prop.alpha
  c.strokeStyle=ink;c.lineWidth=2.5;c.lineCap='round';c.lineJoin='round'
  const box=(x:number,y:number,w:number,h:number,r:number,fill:string=ink)=>{
   c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill()
  }
  const line=(x:number,y:number,x2:number,y2:number)=>{
   c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()
  }
  box(-27,-21,54,42,9,'#f8fbff');c.stroke()
  switch(kind){
   case 'site-changed':
    box(-21,-15,42,8,3,'#c9e8ef');box(-21+20*turn,-15,22,8,3)
    box(-20,-3,14,16,3);line(0,0,18,0);line(0,9,13,9);break
   case 'office-word':
    for(let i=0;i<4;i++)line(-16,i*8-12,i===3?2:16,i*8-12)
    box(-20,-14+24*turn,5,5,2);break
   case 'office-excel':
    for(let i=0;i<9;i++)box(-20+i%3*14,-13+Math.floor(i/3)*10,12,8,1,i===Math.round(turn*8)?ink:'#b5d8ca')
    break
   case 'office-slides':
    box(-18,-13,36,6,2)
    for(let i=0;i<3;i++){const h=5+i*5*turn;box(i*12-17,13-h,9,h,2)}
    break
   case 'messenger':
    box(-19,-14,29,14,6,'#bce4ce');box(-10,1-4*turn,29,14,6)
    for(let i=0;i<3;i++)box(-4+7*i,6-4*turn,4,4,2,'white')
    break
   case 'explorer':
    box(-18,-12,17,8,2);box(-15,-5-8*turn,30,17,2,'#ffe4a1');box(-19,-2,38,15,4);break
   case 'search':
    c.beginPath();c.arc(-7+6*turn,-4,10,0,Math.PI*2);c.stroke();line(6*turn,3,11+6*turn,14);break
   case 'typing':
    for(const d of [-1,1]){line(d*10,-9,d*18,0);line(d*18,0,d*10,9)}
    line(-4,13,4,-13);break
   case 'thinking':
    for(let i=0;i<3;i++)box(i*12-15,-3-5*Math.sin(turn*Math.PI*2-i),6,6,3)
  }
 }finally{c.restore()}
}
