import {shallowRef,ref,type Ref} from 'vue'
import {invoke} from '@tauri-apps/api/core'
import type {TrustVisual} from './trust-visual'
import {sendTrustRequest,createTrustTaps,createTrustDrag,type TrustGroup} from './trust-gestures'

export type TrustRelation=TrustVisual&{
 enabled:boolean;paused:boolean;epoch:number;revision:number;variant?:string;quietAtMs?:number;bottomAtMs?:number
}
type TrustIntent={epoch:number;id:string;kind:string;expiresAtMs:number}
export type TrustReply={available:boolean;clockReview?:boolean;relationship:TrustRelation;options:unknown;intent?:TrustIntent|null;retreat?:{id:number;episodeId:number;groupId:number}|null;care?:{id:number;kind:'feed'|'play'}|null;memoryTopic?:'rest'|'play'}
export function usePetTrust(native:boolean,panel:Ref<boolean>,active:()=>boolean){
 const snapshot=shallowRef<TrustReply>(),retreat=shallowRef<{id:number;episodeId:number;groupId:number;started:number;epoch:number}>()
 const intent=shallowRef<{id:string;kind:string;started:number;epoch:number}>()
 const touch=shallowRef<{started:number;delayMs:number}>()
 const unavailable=ref(false),memoryNudge=shallowRef<{topic:"rest"|"play";until:number}>()
 const groups=createTrustTaps(),drag=createTrustDrag()
 let phaseTimer=0, roomVersion=0, tapTimer=0, touchTimer=0, epoch=-1, revision=-1, serial=0,accepted=0
 let seenRetreat=0,seenIntent='',seenFeedback=0,shownRetreat=0,eventId=0
 function nextEvent(){eventId=Math.max(Date.now(),eventId+1);return eventId}
 function clearTimers(){window.clearTimeout(phaseTimer);phaseTimer=0;window.clearTimeout(tapTimer);window.clearTimeout(touchTimer);groups.reset();drag.reset();touch.value=undefined;retreat.value=undefined;intent.value=undefined}
 function clear(){
  roomVersion++;clearTimers()
  if(native&&!panel.value&&snapshot.value?.relationship.enabled){void request({action:'suspend'})}
 }
 function apply(raw:TrustReply){
  const model=raw?.relationship
  if(!model||typeof model.enabled!=='boolean'||!Number.isSafeInteger(model.epoch)||!Number.isSafeInteger(model.revision))return
  if(model.epoch<epoch||model.epoch===epoch&&model.revision<revision)return
  if(epoch!==model.epoch){clearTimers();seenRetreat=0;seenIntent='';seenFeedback=0;shownRetreat=0;eventId=0}
  epoch=model.epoch;revision=model.revision;snapshot.value=raw
  // A startle lasts 1.2s, far less than the heartbeat. Refresh from Rust once it ends.
  if(model.phase==='startled'&&!model.paused&&!raw.clockReview){
   if(!phaseTimer)phaseTimer=window.setTimeout(()=>{phaseTimer=0;void status()},1210)
  }else{window.clearTimeout(phaseTimer);phaseTimer=0}
  if(!model.enabled||model.paused||!(raw.options as {memory?:boolean}|undefined)?.memory)memoryNudge.value=undefined
  if(!model.enabled||model.paused)retreat.value=undefined
  if(!panel.value&&model.enabled&&!model.paused&&active()&&raw.retreat&&raw.retreat.id!==seenRetreat){
   window.clearTimeout(touchTimer);touch.value=undefined;intent.value=undefined
   seenRetreat=raw.retreat.id;retreat.value={...raw.retreat,started:performance.now(),epoch}
  }
  const feedback=typeof model.bottomAtMs==='number'?model.bottomAtMs:model.quietAtMs
  if(active()&&!panel.value&&model.enabled&&!model.paused&&typeof feedback==='number'&&feedback>seenFeedback&&Date.now()-feedback>=0&&Date.now()-feedback<2800){
   seenFeedback=feedback
   const kind=model.bottomAtMs===feedback?'bottom':model.variant??'glance'
   intent.value={kind,id:'local-'+feedback,started:performance.now(),epoch}
  }
  const pending=raw.intent
  if(!panel.value&&active()&&pending&&pending.epoch===epoch&&pending.id!==seenIntent&&Date.now()<pending.expiresAtMs&&pending.expiresAtMs-Date.now()<=5000){
   seenIntent=pending.id;intent.value={id:pending.id,kind:pending.kind,started:performance.now(),epoch}
  }
 }
 async function request(req:Record<string,unknown>){
  if(!native)return
  const version=roomVersion,seq=++serial
  try{
   const value=await sendTrustRequest(req,request=>invoke<TrustReply>('trust_exchange',{request}),
    ()=>version===roomVersion&&(req.epoch===undefined||req.epoch===epoch))
   if(!value)return
   if(version!==roomVersion||seq<accepted)return
   accepted=seq;unavailable.value=false;apply(value);return value
  }catch(e){
   if(version!==roomVersion||seq<accepted)return
   if(e==='Timeout'&&req.action!=='status'){void status();return}
   unavailable.value=true;clearTimers()
  }
 }
 function status(){return request({action:'status'})}
 function pauseAttendance(keepAttendance=false){
  window.clearTimeout(touchTimer)
  touch.value=undefined;retreat.value=undefined;intent.value=undefined;memoryNudge.value=undefined
  if(native&&!panel.value&&epoch>=0&&(snapshot.value?.relationship.enabled||(snapshot.value?.options as {decision?:boolean}|undefined)?.decision))void request({action:'attendanceInterrupted',keep_attendance:keepAttendance})
 }
 function pulse(eligible:boolean,quiet:boolean,busy:boolean){
  if(!native||panel.value||epoch<0)return
  if(snapshot.value?.relationship.enabled||(snapshot.value?.options as {decision?:boolean}|undefined)?.decision){
   void request({action:'pulse',epoch,eligible,quiet,busy})
  }
 }
 function sendTap(g?:TrustGroup){
  if(g&&active()&&snapshot.value?.relationship.enabled&&!snapshot.value.relationship.paused){
   void request({action:'touch',epoch,event_id:nextEvent(),count:g.count,peak:g.peak,span_ms:g.spanMs,observed_retreat:g.observedRetreat,group_started_at:g.startedAt===undefined?undefined:Math.round(Date.now()-(performance.now()-g.startedAt))})
  }
 }
 function tap(isTrusted:boolean,delay:number,response:()=>void){
  if(!native||panel.value||!isTrusted||!active()||!snapshot.value?.relationship.enabled||snapshot.value.relationship.paused||unavailable.value)return false
  const now=performance.now()
  sendTap(groups.press(now,shownRetreat||undefined))
  window.clearTimeout(tapTimer);tapTimer=window.setTimeout(()=>sendTap(groups.complete(performance.now())),2050)
  window.clearTimeout(touchTimer)
  touch.value={started:now,delayMs:delay}
  touchTimer=window.setTimeout(()=>{
   if(!active()||performance.now()-now>delay+160){touch.value=undefined;return}
   response()
   touchTimer=window.setTimeout(()=>{touch.value=undefined},840)
  },delay)
  return true
 }
 function begin(e:PointerEvent,width:number){
  if(native&&!panel.value&&e.isTrusted&&e.button===0&&snapshot.value?.relationship.enabled&&!snapshot.value.relationship.paused)drag.begin(e.screenX,e.screenY,performance.now(),width)
 }
 function move(e:PointerEvent){if(e.isTrusted&&e.buttons===1)drag.move(e.screenX,e.screenY,performance.now())}
 function end(e:PointerEvent,dragged:boolean){
  if(e.type==='pointerup'&&e.isTrusted&&dragged&&drag.finish()){
   void request({action:'drag',epoch,event_id:nextEvent(),reversals:3})
  }else drag.reset()
 }
 async function startCare(kind:'feed'|'play'){
  if(!active()||!snapshot.value?.relationship.enabled||snapshot.value.relationship.paused)return
  const value=await request({action:'careStart',epoch,kind});return value?.care??undefined
 }
 function receipt(kind:'retreat'|'intent'|'bottom'|'care',id:number|string){
  if(kind==='care'){void request({action:'careShown',epoch,id});return}
  if(!active())return
  if(kind==='retreat'&&typeof id==='number'){shownRetreat=id;void request({action:'retreatShown',epoch,id})}
  else if(kind==='intent')void request({action:'intentShown',epoch,id}).then(r=>{
   if(active()&&(r?.memoryTopic==='rest'||r?.memoryTopic==='play')){
    const msg={topic:r.memoryTopic,until:Date.now()+3000} as const
    memoryNudge.value=msg
    window.setTimeout(()=>{if(memoryNudge.value===msg)memoryNudge.value=undefined},3000)
   }
  })
  else void request({action:'bottomShown',epoch})
 }
 return {snapshot,retreat,intent,touch,unavailable,status,pulse,tap,begin,move,end,clear,receipt,startCare,pauseAttendance,memoryNudge}
}
