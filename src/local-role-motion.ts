// Model-free response layer. A single image or a user-authored clip can use
// the same stage clock. No subscriptions, timers, asset names or input data.
export type LocalRoleCue = 'idle'|'notice'|'greet'|'sleep'|'wake'|'thinking'|'success'|'snow'|'rain'|'tap'|'context'
type Beat = LocalRoleCue|'drowsy'
type AccentKind = 'glint'|'spark'|'curl'|'drop'|'flake'|'thought'|'sun'
type Accent = Readonly<{kind:AccentKind;x:number;y:number;opacity:number;progress:number}>
export type LocalRoleFrame = Readonly<{
  /** Translation fractions of image width/height; clockwise degrees around bottom center. */
  x:number; y:number; rotate:number; scale:number
  durationMs:number; loop:boolean; accent:Accent|null
}>

function weather(value?:string|number): LocalRoleCue|undefined {
  switch(value){
    case 71:case 73:case 75:case 77:case 85:case 86:
    case 'snow':case 'cold':case 'light-snow':case 'heavy-snow':case 'snow-showers':case 'snow-grains':return 'snow'
    case 51:case 53:case 55:case 56:case 57:case 61:case 63:case 65:case 66:case 67:
    case 80:case 81:case 82:case 95:case 96:case 97:case 99:
    case 'rain':case 'drizzle':case 'freezing-drizzle':case 'freezing-rain':case 'light-rain':case 'heavy-rain':
    case 'rain-showers':case 'violent-showers':case 'thunder':case 'severe-thunder':case 'hail':return 'rain'
  }
}

function semantic(value?:string): LocalRoleCue|undefined {
  switch(value){
    case 'pet':case 'tap':return 'tap'
    case 'wink':case 'greeting':case 'greet':case 'slowBlink':return 'greet'
    case 'sleep':case 'doze':case 'drowsy':case 'yawn':return 'sleep'
    case 'wake':case 'stretch':return 'wake'
    case 'task.finished':case 'task.done':case 'todo-done':case 'success':return 'success'
    case 'task.running':case 'thinking':case 'focus':case 'read':case 'search':case 'curious':return 'thinking'
    case 'task.failed':case 'todo-failed':case 'notice':case 'recoil':case 'ears':case 'surprise':
    case 'answer-ready':case 'click':case 'messenger':return 'notice'
    case 'type':case 'typing':case 'copy':case 'paste':case 'save':case 'app-switch':case 'download':
    case 'file-opened':case 'site-changed':case 'office-word':case 'office-excel':case 'office-slides':
    case 'context':case 'explorer':case 'browse':case 'turnPage':case 'look':return 'context'
    default:return weather(value)
  }
}

// Explicit rest/wake and direct contact win over ambient events. A task result
// wins over its fallback pose (e.g. task.finished arrives with "wink").
export function classifyLocalRoleCue({pose,eventId,weatherCode}:{
  pose?:string;eventId?:string;weatherCode?:number|string
}):LocalRoleCue{
  const state=semantic(pose)
  if(state==='sleep'||state==='wake'||state==='tap')return state
  return semantic(eventId)??state??weather(weatherCode)??'idle'
}

// Key times in ms. Positive lift means up; lift, zoom and drift are per mille.
// Hold a pose by repeating a key, never by pausing a renderer or the host clock.
type Key = readonly [ms:number,tilt:number,lift:number,zoom:number,drift:number]
type Track = Readonly<{
  keys:readonly Key[]
  loop?:boolean
  light?:readonly [kind:AccentKind,startMs:number,endMs:number]
}>
const rest:Key=[0,0,0,0,0]
const end=(ms:number): Key=>[ms,0,0,0,0]
const tracks:Record<Beat,Track>={
  idle:{loop:true,keys:[rest,[1900,.27,0,6,0],[3200,.07,0,1,0],[4070,-.14,0,2,0],end(5300)]},
  // A slight retreat, then a lean toward the cue.
  notice:{keys:[rest,[150,-.8,0,-6,-3],[410,2.25,2,12,5],[740,2.25,2,12,5],end(1410)],light:['glint',250,810]},
  // Greeting inclines, lifts, then briefly nods again; tap is a much shorter rebound.
  greet:{keys:[rest,[340,-2.8,0,-19,-4],[530,-2.8,0,-19,-4],[880,1,1,9,2],[1190,-.7,0,-7,0],end(1730)],light:['glint',520,1250]},
  tap:{keys:[rest,[145,1.6,0,-17,3],[345,-1.1,2,9,-1],[590,.32,0,-2,0],end(860)],light:['glint',90,490]},
  drowsy:{loop:true,keys:[rest,[660,1.6,0,-10,0],[925,.45,0,-2,0],[1740,2,0,-19,0],[2210,2,0,-19,0],end(3480)]},
  sleep:{loop:true,keys:[rest,[1700,-1.4,0,-15,0],[2890,-1.6,0,-18,0],end(4900)],light:['curl',1250,3500]},
  wake:{keys:[rest,[320,-1.1,0,-15,0],[840,.65,4,18,1],[1080,.65,4,18,1],[1510,-.35,0,-4,0],end(1920)],light:['sun',440,1480]},
  thinking:{keys:[rest,[570,-2.65,0,-3,-3],[1660,-2.65,0,-3,-3],[2150,.52,2,10,1],[2430,.52,2,10,1],end(2980)],light:['thought',420,2120]},
  // Compress, spring, land and settle. The light appears only after takeoff.
  success:{keys:[rest,[155,1,0,-20,0],[375,-1.8,18,12,2],[610,.2,0,-8,0],[800,-.25,0,5,0],end(1380)],light:['spark',235,1080]},
  snow:{keys:[rest,[450,-1.8,1,4,-5],[1410,-2.5,0,-11,-4],[1630,-.6,0,-18,-1],[1860,-1.6,0,-13,-2],end(2570)],light:['flake',110,2170]},
  // Flinch as the droplet passes, not while it is still overhead.
  rain:{keys:[rest,[310,1.5,0,7,2],[610,1.75,0,6,2],[800,-1.65,0,-17,-6],[1100,-1.2,0,-7,-4],end(1670)],light:['drop',120,920]},
  context:{keys:[rest,[345,-1.3,0,-4,-5],[640,-1.3,0,-4,-5],[1130,1.35,0,2,5],[1410,1.35,0,2,5],end(1920)]},
}

function accentAt(light:Track['light'],ms:number):Accent|null{
  if(!light||ms<=light[1]||ms>=light[2])return null
  const [kind,from,to]=light
  const p=(ms-from)/(to-from)
  let x=.8,y=.25-.12*p
  if(kind==='drop'){x=.86-.08*p;y=.08+.55*p*p}
  else if(kind==='flake'){x=.18+.055*Math.sin(p*2*Math.PI);y=.09+.42*p}
  else if(kind==='curl'){x=.78+.04*Math.sin(p*2*Math.PI);y=.31-.21*p}
  else if(kind==='thought'){x=.21;y=.19+.018*Math.cos(p*2*Math.PI)}
  else if(kind==='glint'){x=.8;y=.19}
  return {kind,x,y,progress:p,opacity:Math.min(1,p*6,(1-p)*5)*.93}
}

const still:LocalRoleFrame=Object.freeze({x:0,y:0,rotate:0,scale:1,accent:null,durationMs:0,loop:false})

/** Elapsed time is measured from this event's start, not system uptime.
 * Sampled directly, so even a long gap cannot enqueue effects or replay a one-shot. */
export function sampleLocalRoleMotion(cue:string,elapsedMs:number,options?:{
  quiet?:boolean;paused?:boolean;reducedMotion?:boolean
}):LocalRoleFrame{
  if(options?.quiet||options?.paused||options?.reducedMotion)return still
  const name=cue==='idle'||cue==='drowsy'?cue:semantic(cue)
  if(!name)return still
  const {keys,light,loop=false}=tracks[name]
  const durationMs=keys[keys.length-1][0]
  const t=Number.isFinite(elapsedMs)?Math.max(elapsedMs,0):0
  const ms=loop?t%durationMs:t
  if(ms===0||ms>=durationMs)return {...still,durationMs,loop}
  let i=1
  while(keys[i][0]<ms)i++
  const a=keys[i-1],b=keys[i]
  const k=(ms-a[0])/(b[0]-a[0])
  const smooth=k*k*(3-2*k)
  const mix=(j:number)=>a[j]+smooth*(b[j]-a[j])
  return {x:mix(4)/1000,y:-mix(2)/1000,rotate:mix(1),scale:1+mix(3)/1000,durationMs,loop,accent:accentAt(light,ms)}
}

/** Paint at the top-left origin of the role rectangle, in its local units. */
export function drawLocalRoleAccent(c:CanvasRenderingContext2D,accent:Accent|null,width:number,height:number):void{
  if(!accent||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return
  const {kind,x,y,opacity,progress:p}=accent
  const size=Math.min(width,height)*.049
  c.save()
  try{
    c.translate(x*width,y*height)
    c.scale(size,size)
    c.globalAlpha*=opacity
    c.lineCap='round'
    c.lineJoin='round'
    c.lineWidth=.147
    c.strokeStyle='#73513c'
    c.fillStyle='#ffdc83'
    c.beginPath()
    if(kind==='flake'||kind==='sun'){
      const snow=kind==='flake'
      c.rotate((p-.5)*(snow?1.7:.6))
      c.strokeStyle=snow?'#47839f':'#c77a21'
      const n=snow?6:8
      for(let i=0;i<n;i++){
        c.moveTo(0,snow?0:.72);c.lineTo(0,1)
        if(snow){c.moveTo(-.22,.56);c.lineTo(0,.77);c.lineTo(.22,.56)}
        c.rotate(2*Math.PI/n)
      }
      c.stroke()
      c.beginPath()
      if(snow)c.fillStyle='#e3f8ff'
      c.arc(0,0,snow?.23:.48,0,Math.PI*2)
      c.fill();c.stroke()
    }else if(kind==='drop'){
      c.rotate(.15)
      c.fillStyle='#92cdea';c.strokeStyle='#3576a1'
      c.moveTo(0,-1)
      c.bezierCurveTo(-.16,-.46,-.65,.03,-.51,.48)
      c.bezierCurveTo(-.37,1,.37,1,.51,.48)
      c.bezierCurveTo(.65,.03,.16,-.46,0,-1)
      c.fill();c.stroke()
      c.beginPath();c.strokeStyle='#edfcff';c.moveTo(-.21,.26);c.lineTo(-.17,.41);c.stroke()
    }else if(kind==='curl'){
      c.strokeStyle='#7ca1b2'
      c.moveTo(-.58,.9);c.bezierCurveTo(.86,.7,-.7,-.2,.13,-.76)
      c.bezierCurveTo(.81,-1.2,.88,-.12,.34,-.36);c.stroke()
    }else if(kind==='thought'){
      for(let i=0;i<3;i++){
        c.beginPath();c.fillStyle=p*3>i?'#ffd789':'#fff5df'
        c.arc((i-1)*.73,0,.22,0,Math.PI*2);c.fill();c.stroke()
      }
    }else{
      const radius=(kind==='spark'?1.16:.88)*(.68+.32*Math.sin(p*Math.PI))
      c.scale(radius,radius)
      c.rotate((p-.5)*(kind==='spark'?1.1:.38))
      c.moveTo(0,-1.04)
      for(let i=0;i<4;i++){c.quadraticCurveTo(.16,-.16,1.04,0);c.rotate(Math.PI/2)}
      c.closePath();c.fill();c.stroke()
    }
  }finally{c.restore()}
}
