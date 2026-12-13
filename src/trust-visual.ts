// Kuro's regular live pass only. All clocks come from the caller; no timer,
// global renderer clock, native window, stored score or input history here.
type Rig = Record<string,number|boolean|{x:number;y:number}>
export type TrustVisual = {
  enabled:boolean
  paused?:boolean
  phase?:'calm'|'startled'|'early'|'middle'|'late'|'repair'|'waiting'
  tier?:'wary'|'observing'|'accepted'|'close'|'attached'
  progress?:number
  signals?:{
    earFold?:number; pupilScale?:number; tailSpeed?:number
    orientation?:number; rhythm?:number; delayMs?:number
  }
}
type Started = {started:number}
export type TrustRenderOptions = {
  now:number; dt:number; direction?:number; catWidth?:number
  blocked?:boolean; reduced?:boolean
  intent?:(Started & {kind:string;id?:string})|null
  retreat?:Started|null
  touch?:(Started & {delayMs?:number})|null
}

const num=(n:unknown,fallback=0)=>typeof n==='number'&&Number.isFinite(n)?n:fallback
const clamp=(n:number,min=0,max=1)=>Math.min(max,Math.max(min,n))
function ease(n:number){const x=clamp(n);return x*x*(3-2*x)}
// Keep the last side for center taps. No global pointer subscription.
export function trustSide(x:number,left:number,width:number,last:number){
  const offset=x-left-width/2
  return width>0 && Math.abs(offset)>width*.06 ? (offset<0?-1:1) : last
}

// Supported motion owns the spine, feet and timing, even during a scare.
export function trustFace(base:Rig,s:TrustVisual|undefined,dir:number,weight:number){
  const sig=s?.signals, w=.42*clamp(num(weight))
  if(!s?.enabled||s.paused||!sig||!w)return base
  const gaze=num(base.eyeGazeX), ear=num(base.earFold), pupil=num(base.pupilScale,1)
  return {...base,
    eyeGazeX:clamp(gaze+(dir*num(sig.orientation)-gaze)*w,-1,1),
    earFold:clamp(ear+(num(sig.earFold,ear)-ear)*w),
    pupilScale:clamp(pupil+(num(sig.pupilScale,pupil)-pupil)*w,.8,1.55)}
}

const delays={wary:1050,observing:700,accepted:380,close:220,attached:140}
const stages={calm:1,startled:0,early:1.8,middle:1.5,late:1.25,repair:1.25,waiting:1}

// Reduced motion reads from one still frame. Tucked chin, inquisitive cant,
// neutral, lifted chin, relaxed cheek. Never move the seat or simulate a tap.
// Values are neck height, head roll, shoulder angle, tail tip and sideways gaze.
const resting={
  wary:[2.1,-.13,-.024,-5,.10],
  observing:[1.1,.15,-.012,-2,.26],
  accepted:[0,0,0,0,0],
  close:[-2.7,-.07,.022,3,.14],
  attached:[-1.6,.21,.046,6,.23],
} as const

// Native delay already includes its phase multiplier. Only use the table
// when a snapshot does not carry a delay. Jitter is an explicit sample.
export function trustTouchDelay(s?:TrustVisual|null,jitter=1):number {
  if(!s?.enabled || s.paused || s.phase==='startled')return 0
  const phase=s.phase??'calm'
  const factor=phase==='repair'?1.25-.25*clamp(num(s.progress)):stages[phase]
  const nominal=delays[s.tier??'accepted']*factor
  return clamp(Math.round(num(s.signals?.delayMs,nominal)*clamp(num(jitter,1),.9,1.1)),80,1200)
}

// Age starts at a completed touch. A missing/expired gesture cannot arm a
// reaction. The owner consumes "ready" once and cancels it on preemption.
export function trustTouchAt(ageMs:number,delayMs:number) {
  if(!Number.isFinite(ageMs)||!Number.isFinite(delayMs)||ageMs<0||ageMs>1200)
    return {confirm:0,bridge:0,ready:false}
  const delay=clamp(delayMs,0,1200)
  return {
    confirm:1-ease(ageMs/145),
    bridge:delay>800&&ageMs>=500?1-ease((ageMs-500)/180):0,
    ready:ageMs>=delay,
  }
}

/** now and started are monotonic milliseconds; dt is seconds. The host has
 * already advanced tailPhase by 3*dt: retain just the returned phase, not
 * the transient expression/pose, for the next draw. direction>0 = user right. */
export function trustRender(base:Rig,s:TrustVisual|null|undefined,o:TrustRenderOptions):Rig {
  if(!s||o.blocked||!Number.isFinite(o.now))return base
  const {intent,retreat,touch}=o
  const neutral=s.enabled===false && s.paused===false && intent?.kind==='neutral'
  if(!s.enabled && !neutral)return base
  const sig=s.enabled?s.signals:undefined
  const dir=num(o.direction,1)<0?-1:1
  const width=clamp(num(o.catWidth,92),1,120)
  const out={...base}
  const still=!!(s.paused||o.reduced)
  const orientation=clamp(num(sig?.orientation),-1,1)
  const yaw=num(base.headYaw)
  out.earFold=clamp(num(sig?.earFold,num(base.earFold)))
  out.pupilScale=clamp(num(sig?.pupilScale,num(base.pupilScale,1)),.8,1.55)
  out.headYaw=clamp(yaw*(1-.8*Math.abs(orientation))+.8*dir*orientation,-1,1)
  const phase=s.phase??'calm',tier=s.tier??'accepted'
  const recovering=phase==='repair'||phase==='waiting'
  const p=clamp(num(s.progress))
  // Repair starts at the exact late silhouette. Waiting only gates progress;
  // it must not raise a paw again or reverse the recovery already earned.
  const released=phase==='calm'?1:recovering?ease(p):0
  const guarded=phase==='startled'?1.18:phase==='early'?1:phase==='middle'?.68:.26*(1-released)
  const tilt=phase==='startled'?-.23:phase==='early'?-.19:phase==='middle'?-.14:.08*(1-released)
  if(s.enabled){
    const calm=tier==='wary'?.13:tier==='observing'?-.10:tier==='close'?-.04:tier==='attached'?-.07:0
    const posture=phase==='startled'?.36:phase==='early'?.31:phase==='middle'?.21:.11*(1-released)+calm*released
    out.headPitch=clamp(num(base.headPitch)+posture,-.6,.65)
  }
  if(still){
    if(neutral)return base
    const [neck,roll,shoulder,tail,gaze]=resting[tier]??resting.accepted
    out.headOffsetY=clamp(num(base.headOffsetY)+9*guarded+neck*released,-15,15)
    out.headTilt=clamp(num(base.headTilt)+dir*(tilt+roll*released),-.5,.5)
    out.bodyTilt=clamp(num(base.bodyTilt)+dir*(-.105*guarded+shoulder*released),-.2,.2)
    out.tailFlickX=clamp(num(base.tailFlickX)+dir*(-13*guarded+tail*released),-25,25)
    out.eyeGazeX=clamp(num(base.eyeGazeX)+dir*(-.24*guarded+gaze*released),-1,1)
    return out
  }

  out.tailPhase=num(base.tailPhase)+3*clamp(num(o.dt),0,.1)*(clamp(num(sig?.tailSpeed,1),.08,1.12)-1)
  const turn=(amount:number)=>{
    out.headYaw=clamp(num(out.headYaw)+dir*amount,-1,1)
    out.eyeGazeX=clamp(num(base.eyeGazeX)+dir*amount*1.4,-1,1)
  }
  const twitch=(n:number)=>{out.earTwitch=clamp(num(base.earTwitch)+n*dir,-3,3)}
  const blink=(n:number)=>{out.blinkProgress=clamp(Math.max(num(base.blinkProgress),n))}
  const shift=(fraction:number)=>{
    const x=num(base.bodyShiftX)
    if(Math.abs(x)<=12)out.bodyShiftX=clamp(x+dir*clamp(fraction,-.07,.07)*width,-12,12)
  }
  const age=(event:Started)=>o.now-num(event.started,Infinity)
  if(s.enabled&&retreat){
    // Only a live command plays the startle, never a restored snapshot.
    const t=age(retreat)
    if(t>=0 && t<1200){
      const recoil=ease(t/80)*(1-ease((t-390)/520))
      shift(-.063*recoil)
      turn(-.45*recoil)
      out.earFold=clamp(num(out.earFold)+.24*recoil)
      out.pupilScale=clamp(num(out.pupilScale)+.12*recoil,1,1.55)
      return out
    }
  }
  if(s.enabled&&phase!=='calm'&&phase!=='startled'){
    // A side glance returns before the chest opens. Hand orientation back
    // to the native channels by the end, never turn it into a full approach.
    const peek=recovering?.17*ease((p-.2)/.5)*(1-ease((p-.8)/.2)):0
    const weight=phase==='early'?.045:phase==='middle'?.031:.015*(1-released)
    const gaze=phase==='early'?-.28:phase==='middle'?-.12:.07*(1-released)+peek
    shift(-weight);turn(gaze)
    out.headTilt=clamp(num(base.headTilt)+dir*tilt,-.5,.5)
    out.headOffsetY=clamp(num(base.headOffsetY)+9*guarded,-15,15)
    out.bodyTilt=clamp(num(base.bodyTilt)-dir*.105*guarded,-.2,.2)
    out.earFold=clamp(num(out.earFold)+.31*guarded)
    out.tailFlickX=clamp(num(base.tailFlickX)-dir*13*guarded,-25,25)
    if(guarded>.29){
      if(dir>0){out.rightPawActive=true;out.rightPaw={x:204-10*guarded,y:235-28*guarded}}
      else {out.leftPawActive=true;out.leftPaw={x:164+10*guarded,y:235-28*guarded}}
    }
    if(phase==='middle')twitch(.85)
  }
  if(s.enabled&&touch&&phase!=='startled'){
    const delay=touch.delayMs??trustTouchDelay(s), ms=age(touch)
    const tap=trustTouchAt(ms,delay)
    if(tap.confirm||tap.bridge){
      twitch(2.6*tap.confirm+1.9*tap.bridge)
      return out
    }
    const t=ms-delay
    if(recovering&&t>=0&&t<820){
      // Gaze first. Contact remains user-led even late in repair.
      const beat=ease(t/240)*(1-ease((t-430)/390))
      const open=ease((p-.18)/.25)
      const glance=ease(t/95)*(1-ease((t-320)/430))
      turn((.05+.26*p)*beat)
      out.eyeGazeX=clamp(num(out.eyeGazeX)+dir*.3*glance,-1,1)
      // A brief, open-eyed inspection before the slower relaxed blink.
      // Waiting at the same progress must preserve exactly the same gesture.
      const curious=tier==='wary'||tier==='observing'?0:ease((p-.54)/.1)*(1-ease((p-.66)/.09))
      out.headTilt=clamp(num(out.headTilt)+dir*(.16*open+.21*curious)*beat,-.5,.5)
      out.headOffsetY=clamp(num(out.headOffsetY)-5*open*beat,-15,15)
      if(p>=.4&&tier!=='wary')blink((.68-.58*curious)*beat)
      if(p>=.6&&tier!=='wary'&&tier!=='observing')shift(.036*beat)
      if(p>=.8&&(tier==='close'||tier==='attached')){
        out.petHead=.20*beat
        out.headTilt=clamp(num(out.headTilt)+dir*.12*beat,-.5,.5)
      }
      return out
    }
    if(phase==='calm'&&t>=0&&t<820){
      const beat=(show:number,hold:number,leave:number)=>ease(t/show)*(1-ease((t-hold)/(leave-hold)))
      const near=(x:number,y:number)=>{
        if(dir>0){out.rightPawActive=true;out.rightPaw={x:204+x,y}}
        else {out.leftPawActive=true;out.leftPaw={x:164-x,y}}
      }
      const reach=beat(245,460,790)
      if(tier==='wary'){
        shift(-.059*reach);turn(.18*reach)
        out.headOffsetY=clamp(num(base.headOffsetY)+6*reach,-15,15)
        out.headPitch=clamp(num(out.headPitch)+.13*reach,-.6,.65)
      }else if(tier==='observing'){
        // A hovering paw, not a step towards the user.
        const aim=beat(180,400,700)
        if(aim>.04)near(-5*aim,235-21*aim)
        turn(.24*aim);out.headTilt=dir*.26*aim;twitch(1.3*beat(95,140,410))
      }else if(tier==='accepted'){
        turn(.13*reach);blink(.95*beat(220,370,650))
      }else if(tier==='close'){
        shift(.035*reach);turn(.19*reach)
        out.headPitch=clamp(num(out.headPitch)-.30*reach,-.6,.65)
        out.petHead=.26*reach
        blink(.7*beat(270,430,690))
      }else{
        const cheek=beat(260,565,810)
        shift(.062*cheek);turn(.28*cheek)
        out.headTilt=dir*.37*cheek;out.petHead=.55*cheek
        out.headPitch=clamp(num(out.headPitch)-.16*cheek,-.6,.65)
        blink(.96*beat(240,540,790))
      }
      return out
    }
  }
  if(!intent||(!neutral&&s.phase&&s.phase!=='calm'))return out
  const kind=intent.kind
  const daily=['paw','yawn','chase','knead','blink','belly'].includes(kind)
  const t=age(intent)*(daily?clamp(num(sig?.rhythm,1),.48,1.45):1)
  const end=kind==='bottom'?2800:kind==='approach'||kind==='lean'?1320:
    kind==='probe'||kind==='neutral'?900:960
  if(t<0||t>=end)return neutral?base:out
  const beat=(up:number,hold:number,end:number)=>ease(t/up)*(1-ease((t-hold)/(end-hold)))
  const look=beat(260,560,960)
  const slow=beat(465,575,860)
  switch(kind){
    case 'bottom':
      if(s.tier==='wary'){
        const relax=beat(300,2300,2800)
        out.earFold=Math.min(num(out.earFold),.65-.05*relax)
        twitch(.9*beat(150,280,540))
        const glance=ease((t-135)/240)*(1-ease((t-690)/490))
        turn(.19*glance)
        out.headOffsetY=clamp(num(base.headOffsetY)-3*glance,-15,15)
      }
      break
    case 'glance': case 'blink': case 'tilt':
      twitch(1.9*beat(140,260,600))
      turn((kind==='glance'?.13:.35)*look)
      if(kind!=='glance')blink(slow)
      if(kind==='tilt')out.headTilt=clamp(num(base.headTilt)+dir*.22*look,-.5,.5)
      break
    case 'neutral': case 'probe': case 'approach': case 'lean': {
      if(!neutral && (kind==='neutral'||s.tier==='wary'||s.tier==='observing'))break
      const probe=kind==='probe'||kind==='neutral'
      if(!probe&&s.tier!=='close'&&s.tier!=='attached')break
      const reach=probe?beat(260,520,900):beat(420,720,1320)
      shift((probe?.03:kind==='lean'?.063:.046)*reach)
      turn(.29*reach)
      if(!probe){
        // Stable per granted action, independent of frame rate and the decision RNG.
        const sideways=((intent.id??'').slice(-1).charCodeAt(0)&1)===1
        const sniff=beat(170,240,450)
        out.eyeGazeX=clamp(num(out.eyeGazeX)+dir*.24*sniff,-1,1)
        out.headTilt=clamp(num(base.headTilt)+dir*(sideways?.32:.08)*reach,-.5,.5)
        out.headPitch=clamp(num(out.headPitch)-(sideways?.07:.28)*reach+.16*sniff,-.6,.65)
        out.tailFlickX=clamp(num(base.tailFlickX)+dir*9*reach,-25,25)
        blink(sideways?slow*.88:beat(690,810,1120)*.6)
      }
      if(kind==='lean')out.petHead=clamp(num(base.petHead)+.34*reach)
      break
    }
    case 'paw':
      out.leftPawActive=look>.05
      out.leftPaw={x:164+13*look,y:235-72*look}
      out.headPitch=.28*look
      blink(.68*slow)
      break
    case 'yawn':
      out.yawnAmount=.9*look
      out.headPitch=-.26*look
      blink(.94*slow)
      break
    case 'chase':
      if(num(o.direction)!==0)turn(.65*look)
      break
    case 'knead': {
      const press=.5+.5*Math.cos(t/67)
      out.leftPawActive=out.rightPawActive=look>.05
      out.leftPaw={x:164,y:235+8*press*look}
      out.rightPaw={x:204,y:235+8*(1-press)*look}
      break
    }
    case 'belly':
      // The seated rig supports a partial roll, not a different body sprite.
      out.bodyTilt=.15*dir*look
      out.headTilt=-.33*dir*look
      blink(slow)
      break
  }
  return out
}

export type RetreatKey = {
  epoch:number; episodeId:number|string; retreatId:number|string; groupId:number|string
}
type EvidencePose = {bodyShiftX:number; earFold:number}
export type RetreatInput = RetreatKey & EvidencePose & {
  now:number; visible:boolean; unobscured:boolean; painted:boolean
}
export type RetreatTrace = {
  key:RetreatKey; started:number; direction:number; catWidth:number
  baseline:EvidencePose|null; last:number|null; first:number|null; frames:number
}

const validPose=(p:EvidencePose)=>Number.isFinite(p.bodyShiftX)&&Number.isFinite(p.earFold)&&p.earFold>=0&&p.earFold<=1
const validId=(id:string|number)=>typeof id==='string'?id.length>0:Number.isSafeInteger(id)&&id>=0

// Only an adjacent unobstructed draw can establish the pose the user saw.
export function retreatBaseline(pose:(EvidencePose & {at:number})|undefined,now:number){
  return pose&&now>=pose.at&&now-pose.at<=100?pose:undefined
}

// Begin once per accepted, unexpired retreat. A baseline must be the prior
// actual unobstructed draw; omit it rather than borrowing another action.
export function retreatBegin(request:RetreatKey & Started & {direction?:number;catWidth?:number},
  before?:EvidencePose|null):RetreatTrace|null {
  const {epoch,episodeId,retreatId,groupId,started,catWidth=92,direction=1}=request
  if(![epoch,episodeId,retreatId,groupId].every(validId)||!Number.isFinite(started)||
     !Number.isFinite(catWidth)||catWidth<=0||!Number.isFinite(direction)||before&&!validPose(before))return null
  return {key:{epoch,episodeId,retreatId,groupId},started,catWidth,direction:direction<0?-1:1,
    baseline:before?{bodyShiftX:before.bodyShiftX,earFold:before.earFold}:null,
    first:null,last:null,frames:0}
}

/** Call AFTER drawScene with final composited values and verified visibility.
 * Null clears the live token. A consumed/discarded token cannot be restarted
 * by a late frame. Neither measurements nor frame history enter the receipt. */
export function retreatFrame(prev:RetreatTrace|null,s:RetreatInput|null):
  {next:RetreatTrace|null;receipt:RetreatKey|null} {
  const stop={next:null,receipt:null}
  if(!prev||!s||s.visible!==true||s.unobscured!==true||s.painted!==true||!validPose(s))return stop
  const {key,baseline,started,last}=prev
  if(key.epoch!==s.epoch||key.episodeId!==s.episodeId||key.retreatId!==s.retreatId||key.groupId!==s.groupId)return stop
  const now=s.now
  if(!Number.isFinite(now)||now<started||now-started>=1200||
     (last!==null&&now<=last)||now-(last??started)>100)return stop
  const origin=baseline??{bodyShiftX:s.bodyShiftX,earFold:s.earFold}
  const moved=prev.direction*(origin.bodyShiftX-s.bodyShiftX)>=.04*prev.catWidth
  // .55 + .15 rounds one representable step above .70.
  const folded=s.earFold+Number.EPSILON>=origin.earFold+.15
  const first=moved||folded?prev.first??now:null
  const frames=first===null?0:prev.frames+1
  if(first!==null&&frames>=3&&now-first>=150)return {next:null,receipt:key}
  return {next:{...prev,baseline:origin,first,last:now,frames},receipt:null}
}
