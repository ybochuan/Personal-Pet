/** Secondary motion only: the director owns time, contacts, prop masks and gaze.
 * Pass the authored pose for this frame, not the result of the previous frame. */
export type Cat25SceneFamily = 'weather' | 'occasion' | 'task' | 'event'
type Depth = Readonly<{
  earTwitch:number; earFold:number; tailFlickX:number; tailFlickY:number; pupilScale:number
}>
const rest:Depth = Object.freeze({earTwitch:0,earFold:0,tailFlickX:0,tailFlickY:0,pupilScale:0})

// Peak of the first look, its breadth, ear turn, protective fold, horizontal tail
// sweep, vertical follow-through and pupil response. Positive Y settles downward.
type Accent = readonly [look:number, width:number, turn:number, fold:number, sweep:number, drop:number, pupil:number]
const accents = {
  bask:    [.30,.24, .19,.043,  4,  3,-.081],
  dusk:    [.32,.26,-.23,.012, -4, -3, .115],
  track:   [.26,.22, .38,.013,  6, -3, .062],
  shelter: [.29,.16,-.47,.073, -5,  4, .049],
  brace:   [.36,.12,-.81,.134, -8,  6, .114],
  gust:    [.29,.18, .61,.084,  9,  3,-.036],
  thaw:    [.46,.19, .36,.037,  5, -4,-.055],
  huddle:  [.35,.21,-.33,.079, -5,  5, .032],
  festive: [.34,.17, .54,.019,  8, -6, .076],
  fond:    [.35,.25,-.24,.042, -4, -4, .041],
  attend:  [.23,.15, .56,.022,  5, -4, .087],
  focus:   [.34,.22,-.23,.016, -3,  2, .044],
  present: [.49,.16, .46,.018,  7, -5, .079],
  concern: [.30,.18,-.29,.072, -4,  4, .052],
} as const satisfies Record<string,Accent>

function accent(family:Cat25SceneFamily,id:string):Accent|undefined {
  if(family==='weather'){
    switch(id){
      case 'sunny': case 'hot': case 'humid': return accents.bask
      case 'clear-night': case 'sunset': return accents.dusk
      case 'wind': return accents.gust
      case 'rain-clears': return accents.thaw
      case 'thunder': case 'severe-thunder': case 'hail': case 'violent-showers': case 'heavy-rain': return accents.brace
      case 'drizzle': case 'rain': case 'light-rain': case 'rain-showers': return accents.shelter
      case 'cold': case 'rime-fog': case 'heavy-snow': case 'freezing-drizzle': case 'freezing-rain': return accents.huddle
      case 'forecast-rain': case 'forecast-snow': case 'forecast-cold': return accents.attend
      default: return accents.track
    }
  }
  if(family==='task'||id.startsWith('todo-')){
    switch(id){
      case 'todo-done': return accents.present
      case 'todo-soon': case 'todo-due': return accents.attend
      case 'todo-overdue': case 'todo-failed': return accents.concern
      default: return accents.focus
    }
  }
  if(family==='occasion'){
    switch(id){
      case 'holiday-ghost': case 'holiday-qingming': case 'anniversary-memorial': case 'anniversary-quiet': return
      case 'holiday-qixi': case 'holiday-valentine': case 'holiday-mid-autumn': case 'holiday-winter-solstice':
      case 'anniversary-together': case 'anniversary-family': case 'anniversary-pet-home': return accents.fond
      default: return accents.festive
    }
  }
  switch(id){
    case 'task.failed': return accents.concern
    case 'app-switch': case 'task.finished': case 'answer-ready': case 'download': case 'save': return accents.present
    case 'site-changed': case 'messenger': case 'click': case 'file-opened': case 'explorer': return accents.attend
    default: return accents.focus
  }
}

// Compact smoothstep bell: zero velocity at both boundaries, no timer to cancel.
function beat(t:number,center:number,width:number){
  const u=Math.max(0,1-Math.abs(t-center)/width)
  return u*u*(3-2*u)
}

/** Numeric deltas, including pupilScale (neutral delta = 0, neutral pose = 1). */
export function cat25SceneDepth(family:Cat25SceneFamily,progress:number,reduced=false,id=''):Depth {
  if(reduced||!(progress>0&&progress<1)) return rest
  const a=accent(family,id)
  if(!a) return rest
  const [look,width,turn,fold,sweep,drop,pupil]=a
  const t=progress
  const attention=beat(t,look,width)
  const ears=beat(t,look+.045,width*.8)-.36*beat(t,look+.18,width*.77)
  const tuck=beat(t,look+.092,width*1.18)
  // The tip travels in an arc, not a line: load, lag, then counter-swing.
  const reach=beat(t,look+.15,.21)-.34*beat(t,look+.34,.15)
  const weight=beat(t,look+.23,.22)
  if(!(attention||ears||tuck||reach||weight))return rest
  return {earTwitch:turn*ears,earFold:fold*tuck,tailFlickX:sweep*reach,tailFlickY:drop*weight,pupilScale:pupil*attention}
}

/** Fade our contribution out as an authored reaction takes over that channel. */
export function applyCat25SceneDepth<T extends object>(
  pose:T,family:Cat25SceneFamily,progress:number,reduced=false,id='',
):T {
  const d=cat25SceneDepth(family,progress,reduced,id)
  if(d===rest)return pose
  const base=pose as Partial<Depth>
  const mix=(key:keyof Depth,span:number,center=0)=>{
    const value=base[key]??center
    return value+d[key]*Math.max(0,1-Math.abs(value-center)/span)
  }
  return {...pose,earTwitch:mix('earTwitch',2),earFold:mix('earFold',.65),
    tailFlickX:mix('tailFlickX',20),tailFlickY:mix('tailFlickY',16),
    pupilScale:mix('pupilScale',.35,1)}
}
