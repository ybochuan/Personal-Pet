<script setup lang="ts">
import {paintPropMaterial,preloadPropMaterials} from "./cat25-prop-material.ts"
import {computed,onMounted,onUnmounted,ref,watch} from 'vue'
import {resolveSkinChoice,type SkinChoice} from './role-pack'
import './vendor/kurocat/spec.js'
import './vendor/kurocat/renderer.js'
import black from './vendor/kurocat/black.kurocat?raw'
import shorthair from './vendor/kurocat/shorthair.kurocat?raw'
import {motion,spring,theatreFrame,sceneKind,fishMeal,linkBeat,demoEventPlans,eventPose,bookAndThoughtPose,browsePose,fishPose,type DemoEventId,type SceneCue,type TheatreCue} from './kuro-motion'
import type {Pose} from './runtime'
import {grabFrame,type PetGrab} from './pet-grab'
import {trustFace,trustRender,retreatBaseline,retreatBegin,retreatFrame,type RetreatTrace,type TrustVisual} from './trust-visual'
import {dailyGesture,dailyPropReaction,dailyStill,typingBeat} from './kuro-daily-gestures'
import {drawDemoEvent,drawSceneProps} from './kuro-props'
import {drawPetWardrobe,type PetWardrobe,type WardrobeAnchor} from './kuro-wardrobe'
import type {PracticeKey} from './practice-key'
import {deskVisibility} from './ambient-pet-props'
import {animateMouse,type MouseBeat} from './mouse-choreography'
import type {WeatherPerformance} from './use-weather-theatre'
import {drawWeatherFair,weatherFairPose} from './weather-fair-fx'
import {drawWeatherRain,weatherRainPose} from './weather-rain-fx'
import {drawWeatherSnow,weatherSnowPose} from './weather-snow-fx'
import {drawWindowProp,windowFrame,type WindowCue} from './window-choreography'
import {blendMotionLayer} from './motion-layer'
import {edgeCharacterPose,maskDockPeek,drawDockGrip,drawWindowTopGrip,type CharacterDock} from './edge-character-pose'
import {edgeWalkPose} from './edge-walk-pose'
import type {Cat25Preview} from './cat25-preview'
import type {IdleRoamFrame} from './idle-roam'
import {cat25Locomotion} from './cat25-gait'
import {frontContacts,paintCatContact} from './cat25-contact'
const paintContact=(ctx:CanvasRenderingContext2D,...pose:Parameters<typeof frontContacts>)=>paintCatContact(ctx,frontContacts(...pose))
import {drawCat25Side,type Cat25SidePose} from './cat25-side'
import {cat25LimbMaterial} from './cat25-limb-material'
import {applyCat25SceneDepth} from './cat25-scene-depth'
import {windowEdgeFrame} from './window-edge-acting'
import type {EdgeAction} from './window-edge-bridge'
import {APP_PORTAL,appPortalFrame,drawAppPortal} from './app-portal'
import {findOccasionFrame,type OccasionScene,type OccasionFrame} from './occasion-scenes'

type State = { [field:string]: number | boolean | {x:number;y:number} }
type Renderer = {
 MOUSE_BASE:{x:number;y:number}
 LEFT_PAW_REST:{x:number;y:number}
 createDefaultState():State
 drawScene(ctx:CanvasRenderingContext2D,skin:unknown,state:State,opts:object):WardrobeAnchor | undefined
 stepPhysicsExtras(state:State,skin:unknown,pose:string,dt:number):void
 triggerPracticeKey(state:State,skin:unknown,cap:string,badge:string):boolean
 triggerRhythmTap(state:State):void
 triggerNeutralKeyBadge(state:State,badge:string):void
 clearPracticeKey(state:State):void
 triggerMouseClick(state:State,skin:unknown,right:boolean):void
}
const props=defineProps<{pose:Pose;x:number;y:number;skin:SkinChoice;paused:boolean;quiet:boolean;eco:boolean;cue?:TheatreCue["id"];cueRun:number;eventCue?:DemoEventId;portalIcon?:CanvasImageSource|null;wardrobe?:PetWardrobe;weatherScene?:WeatherPerformance;windowCue?:{event:WindowCue;started:number};physicalEdgeCue?:{event:EdgeAction;started:number};showWindowLedge?:boolean;cat25Preview?:Cat25Preview;idleRoam?:IdleRoamFrame;dock?:CharacterDock|null;dockExit?:{progress:number;side:CharacterDock['side']};nativeTyping?:boolean;practiceKey?:PracticeKey;keyActive?:boolean;pointer?:MouseBeat;keySerial?:number;occasion?:OccasionScene;occasionTouchedAt?:number;grab?:PetGrab;trustSnapshot?:TrustVisual
 trustIntent?:{id:string;kind:string;started:number;epoch:number};trustRetreat?:{id:number;episodeId:number;groupId:number;started:number;epoch:number}
 trustTouch?:{started:number;delayMs:number};trustCare?:{kind:'feed'|'play';id:number};trustSide?:number;trustLedge?:boolean;trustBlocked?:boolean}>()
// undefined: manual preview; null: authorized event with generic prop.
const portalSelected=()=>props.eventCue===APP_PORTAL.id&&props.portalIcon!==undefined
let portalStart=performance.now(),edgeStart=portalStart
let lastExitStart:ReturnType<typeof edgeCharacterPose>=null
let lastDockPose:ReturnType<typeof edgeCharacterPose>=null,startDockPose:ReturnType<typeof edgeCharacterPose>=null
const node=ref<HTMLCanvasElement>()
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
const api=window as unknown as {KuroRenderer:Renderer;KuroSpec:{resolveSkin(data:unknown):unknown}}
const renderer=api.KuroRenderer
const drawCatFrame=(ctx:CanvasRenderingContext2D,skin:unknown,state:State,opts:object)=>
 renderer.drawScene(ctx,skin,state,{...opts,limbMaterial:cat25LimbMaterial})
const emit=defineEmits<{skinFallback:[];occasionShown:[OccasionScene];trustReceipt:[kind:'retreat'|'intent'|'bottom'|'care',id:number|string]}>()
let lastPainted: {at:number;bodyShiftX:number;earFold:number}|undefined
let recoilSide=1,recoilStart=-Infinity
let trustTrace:RetreatTrace|null=null,traceId=0,receiptIntent='',receiptCare=0
const selected=computed(()=>resolveSkinChoice(props.skin,{black,shorthair},api.KuroSpec.resolveSkin))
const cat25Enabled=computed(()=>selected.value.id==='black')
let state:State
let ctx:CanvasRenderingContext2D|null=null, frame=0, last=-1, elapsed=0, sceneTime=0, pattern=-1
let velocities: Record<string,number>={}
let catLayer:HTMLCanvasElement|null=null,catCtx:CanvasRenderingContext2D|null=null
let sideLayer:HTMLCanvasElement|null=null,sideCtx:CanvasRenderingContext2D|null=null
function paintCat25Side(main:CanvasRenderingContext2D,pose:Cat25SidePose,weight:number){
 const view=Math.max(0,Math.min(1,weight))
 if(view<.055)return
 const {width,height}=main.canvas
 if(!sideLayer){sideLayer=document.createElement('canvas');sideCtx=sideLayer.getContext('2d')}
 if(!sideCtx)return
 if(sideLayer.width!==width)sideLayer.width=width
 if(sideLayer.height!==height)sideLayer.height=height
 sideCtx.clearRect(0,0,width,height)
 drawCat25Side(sideCtx,{...pose,view})
 main.save()
 try{
  main.setTransform(1,0,0,1,0,0)
  // A turn is one projected model, not two translucent cats.
  main.clearRect(0,0,width,height)
  main.drawImage(sideLayer,0,0)
 }finally{main.restore()}
}
let weatherSerial=-1,weatherStarted=0
function weatherProgress(now:number,still:boolean){
 const scene=props.weatherScene
 if(!scene||props.quiet)return null
 if(scene.serial!==weatherSerial){weatherSerial=scene.serial;weatherStarted=now}
 const frames:Record<string,number>={'heavy-rain':.75,'light-rain':.55,'forecast-rain':.63,'rain-clears':.18,'thunder':.77,'severe-thunder':.77}
 return {scene,t:still?(frames[scene.id]??.46):Math.max(0,Math.min(1,(now-weatherStarted)/scene.duration))}
}
function weatherComposite(main:CanvasRenderingContext2D,w:NonNullable<ReturnType<typeof weatherProgress>>,skin:unknown,still:boolean){
 const width=main.canvas.width,height=main.canvas.height
 if(!catLayer){catLayer=document.createElement('canvas');catCtx=catLayer.getContext('2d')}
 if(!catCtx||!catLayer)return
 if(catLayer.width!==width)catLayer.width=width
 if(catLayer.height!==height)catLayer.height=height
 const {id,intensity,isDay}=w.scene
 const {t}=w
 const pose=weatherFairPose(id,t,intensity)??weatherRainPose(id,t,intensity)??weatherSnowPose(id,t,intensity)
 const options={kbTheme:'classicMilk',eyeTheme:'neonChartreuse',whiteOutline:true,eyeScale:1.14,hideDesk:true,paintContact}
 const built={...state,bodySquash:1,leftPawActive:false,rightPawActive:false,...pose,cat25Coat:cat25Enabled.value}
 drawCatFrame(catCtx,skin,cat25Enabled.value?applyCat25SceneDepth(built,'weather',t,still,id):built,options)
 main.save();main.setTransform(1,0,0,1,0,0);main.clearRect(0,0,width,height)
 const draw=(layer:'back'|'front')=>{
  if(drawWeatherFair(main,id,t,width,height,layer,intensity,isDay))return
  if(drawWeatherRain(main,id,t,width,height,layer,intensity,isDay))return
  drawWeatherSnow(main,id,t,width,height,layer,intensity,isDay)
 }
 draw('back');main.drawImage(catLayer,0,0);draw('front');main.restore()
}
let lastOccasion:OccasionScene|undefined
function occasionComposite(main:CanvasRenderingContext2D, move:OccasionFrame, skin:unknown,still:boolean){
 const width=main.canvas.width,height=main.canvas.height
 if(!catLayer){catLayer=document.createElement('canvas');catCtx=catLayer.getContext('2d')}
 if(!catCtx||!catLayer)return false
 if(catLayer.width!==width)catLayer.width=width
 if(catLayer.height!==height)catLayer.height=height
 const fixed={...renderer.createDefaultState(),headOffsetY:0,leftPawActive:false,rightPawActive:false,...move.pose,cat25Coat:cat25Enabled.value}
 const occasion=props.occasion
 const applied=cat25Enabled.value&&occasion?applyCat25SceneDepth(fixed,'occasion',(performance.now()-occasion.started)/move.ms,still,occasion.id):fixed
 drawCatFrame(catCtx,skin,applied,{kbTheme:'classicMilk',eyeTheme:'neonChartreuse',whiteOutline:true,eyeScale:1.14,hideDesk:true,paintContact})
 main.save()
 try{
  main.setTransform(1,0,0,1,0,0);main.clearRect(0,0,width,height)
  main.save()
  try { main.setTransform(width/360,0,0,height/320,0,0);move.paint(main,'behind') } finally { main.restore() }
  main.drawImage(catLayer,0,0)
  main.save()
  try { main.setTransform(width/360,0,0,height/320,0,0);move.paint(main,'front') } finally { main.restore() }
 }finally{main.restore()}
 return true
}
let mouseOffset={x:0,y:0}
let consumedKeySerial=props.keySerial
const val=(n:string)=>Number(state[n])||0
function clearStageMarkers(keepOccasion=false){
 const c=node.value
 if(!c)return
 for(const key of ['windowStage','grabStage','portalStage','linkStage','mouseStage','occasion'] as const)if(!keepOccasion||key!=='occasion')delete c.dataset[key]
}
function reset(){
 lastPainted=undefined;trustTrace=null
 if(typeof props.skin==='object'&&selected.value.id!==props.skin.id)emit('skinFallback')
 if(frame)cancelAnimationFrame(frame)
 frame=0;last=-1;elapsed=0;sceneTime=0;pattern=-1;velocities={};state=renderer.createDefaultState();mouseOffset={x:0,y:0}
 if(props.paused||props.quiet)portalStart=-Infinity
 if(props.paused&&node.value){
  ctx?.clearRect(0,0,node.value.width,node.value.height);clearStageMarkers()
 }
 if(!props.paused)draw(performance.now(),true)
}
function draw(now:number,first=false){
 if(!ctx||props.paused){trustTrace=null;frame=0;return}
 const still=reduced.matches||props.quiet
 const hz=props.eco||props.pose==='sleep'?12:30
 if(!first&&last>=0&&now-last<1000/hz-2){frame=requestAnimationFrame(drawFrame);return}
 const dt=last<0?1/30:Math.max(1/120,Math.min(.084,(now-last)/1000))
 const previousPaint=lastPainted
 lastPainted=undefined
 last=now; elapsed+=dt; sceneTime+=dt
 if(props.dock){
  trustTrace=null;clearStageMarkers()
  const exit=props.dockExit
  const base=edgeCharacterPose(props.dock,Math.max(0,now-edgeStart),still,startDockPose)
  if(!exit)lastExitStart=null
  else if(!lastExitStart)lastExitStart=lastDockPose??base
  const t=exit?.progress??0
  const travel=t*t*(3-2*t)
  // Horizontal head lead fades with the same distance curve as the host,
  // preserving forward movement even when clicked at maximum lean.
  const pose:State|null=exit&&lastExitStart?{
   ...blendMotionLayer(lastExitStart,{blinkProgress:0,earFold:0,pupilScale:1,...edgeWalkPose(exit.side,t)},Math.min(1,t/.26)),
   bodyShiftX:lastExitStart.bodyShiftX*(1-travel),
  }:base
  if(pose){
   if(!exit)lastDockPose=base
   const anchor=drawCatFrame(ctx,selected.value.skin,{...renderer.createDefaultState(),...pose,cat25Coat:cat25Enabled.value},
    {kbTheme:'classicMilk',eyeTheme:'neonChartreuse',whiteOutline:true,eyeScale:1.14,hideDesk:true})
   const maskPose=exit?{headTilt:Number(pose.headTilt),bodyShiftX:Number(pose.bodyShiftX)}:pose as NonNullable<typeof base>
   maskDockPeek(ctx,anchor?.headCenter,maskPose,props.dock.side,exit?.progress)
   const grip=exit?lastExitStart:base
   if(grip)drawDockGrip(ctx,grip,props.dock.side,(selected.value.skin as {palette?:Parameters<typeof drawDockGrip>[3]}).palette,exit?.progress,cat25Enabled.value)
   if(exit&&cat25Enabled.value){
    const side=cat25Locomotion('walk',t,exit.side==='left'?1:-1,still)
    const entered=Math.min(1,Math.max(0,(t-.18)/.16))
    const settle=Math.min(1,Math.max(0,(t-.81)/.18))
    paintCat25Side(ctx,{...side,returnToIdle:settle*settle*(3-2*settle),groundAlpha:entered},side.weight*entered)
   }
   if(node.value&&exit)node.value.dataset.edgeWalk=exit.progress<.3?'emerge':exit.progress<.84?'walk':'settle'
  }
  frame=still?0:requestAnimationFrame(drawFrame);return
 }
 if(node.value?.dataset.edgeWalk)delete node.value.dataset.edgeWalk
 const roam=props.idleRoam
 if(roam&&roam.stage!=='done'&&cat25Enabled.value&&!still&&!props.grab&&!props.occasion&&!props.weatherScene&&!props.cue&&!props.eventCue&&!props.windowCue&&!props.physicalEdgeCue&&!props.pointer&&!props.keyActive){
  trustTrace=null;clearStageMarkers()
  const face=trustFace({eyeGazeX:roam.gait.gaze},props.trustBlocked?undefined:props.trustSnapshot,props.trustSide??1,1)
  const gait={...roam.gait,gaze:Number(face.eyeGazeX)}
  drawCatFrame(ctx,selected.value.skin,{...renderer.createDefaultState(),...face,cat25Coat:true,headYaw:gait.gaze*.48,
   headTilt:gait.lean*.12,eyeGazeX:gait.gaze,blinkProgress:gait.blink,hideSleepMarks:true,
   headOffsetY:roam.stage==='turn'?5*(1-gait.weight)*Math.min(1,Math.abs(gait.lean)*4):0},
   {kbTheme:'classicMilk',eyeTheme:'neonChartreuse',whiteOutline:true,eyeScale:1.14,hideDesk:true,paintContact})
  const liftTail=Math.max(0,Math.min(1,((gait.bodyRise??1)-.45)/.55))
  paintCat25Side(ctx,{...gait,returnToIdle:1-liftTail*liftTail*(3-2*liftTail)},gait.weight)
  frame=requestAnimationFrame(drawFrame);return
 }
 const rehearsal=props.cat25Preview
 if(rehearsal&&cat25Enabled.value&&!props.quiet){
  const t=Math.min(1,Math.max(0,(now-rehearsal.started)/rehearsal.duration))
  if(t<1){
   trustTrace=null;clearStageMarkers()
   const pose=cat25Locomotion(rehearsal.mode,t,rehearsal.direction,still)
   const skin=selected.value.skin
   drawCatFrame(ctx,skin,{...renderer.createDefaultState(),cat25Coat:true,headYaw:pose.gaze*.48,
    headTilt:pose.lean*.12,eyeGazeX:pose.gaze,blinkProgress:pose.blink,hideSleepMarks:true},
    {kbTheme:'classicMilk',eyeTheme:'neonChartreuse',whiteOutline:true,eyeScale:1.14,hideDesk:true,paintContact})
   paintCat25Side(ctx,{...pose,returnToIdle:pose.settle},pose.weight)
   if(node.value)node.value.dataset.cat25Preview=rehearsal.mode
   frame=still?0:requestAnimationFrame(drawFrame);return
  }
 }
 if(node.value?.dataset.cat25Preview)delete node.value.dataset.cat25Preview
 const occasion=props.occasion
 if(occasion&&!props.grab&&!props.quiet){
  const age=now-occasion.started
  const special=findOccasionFrame(occasion.id,age,occasion.phase,still,props.occasionTouchedAt===undefined?undefined:Math.max(0,now-props.occasionTouchedAt))
  if(special&&age<=special.ms+120&&occasionComposite(ctx,special,selected.value.skin,still)){
   trustTrace=null;clearStageMarkers(true)
   if(node.value&&node.value.dataset.occasion!==occasion.id)node.value.dataset.occasion=occasion.id
   const hold=still||occasion.id==='holiday-ghost'
   if(lastOccasion!==occasion&&(hold||age>=160)){lastOccasion=occasion;emit('occasionShown',occasion)}
   if(!hold)frame=requestAnimationFrame(drawFrame);else frame=0
   return
  }
 }
 if(node.value?.dataset.occasion)delete node.value.dataset.occasion
 const t=elapsed
 const scene=sceneKind(props.cue)
 const stagedTime=still?(dailyStill(props.cue)??(scene?1.6:.46)):t
 const frozen=still&&!!props.cue
 // A static rehearsal may repaint on a preference change; it must not advance paw physics.
 if(frozen){state=renderer.createDefaultState();pattern=-1}
 const poseTime=frozen?stagedTime:sceneTime
 state.time=poseTime; state.tailPhase=frozen?stagedTime*3:val('tailPhase')+dt*(3+(props.pose==='hunt'?5:0))
 const m=motion(props.pose,props.x,props.y,still?.19:t)
 const portalMode=!props.grab&&portalSelected()
 const portal=portalMode&&!props.cue&&!props.quiet&&props.pose===APP_PORTAL.pose
  ?appPortalFrame(Math.max(0,now-portalStart)/1000,still):null
 const event=portalMode||props.grab?undefined:props.eventCue;const story=props.cue||event
 const useUpstreamTyping=event==='typing'
 const gesture=!event&&props.cue?dailyGesture(props.cue,stagedTime):undefined
 const q=event?eventPose(event,still?.95:t):gesture?.body??theatreFrame(props.cue,stagedTime)
 if(gesture){m.hunt=0;m.sleep=0;m.pet=0;m.stretch=0;m.blink=0}
 const canRenderEdge=!props.grab&&!story&&!portal&&!props.quiet&&!props.keyActive&&!props.weatherScene&&!props.dock
 const physicalEdge=props.physicalEdgeCue
 const windowPose=canRenderEdge&&physicalEdge?windowEdgeFrame(physicalEdge.event,now-physicalEdge.started,still)
   :canRenderEdge&&props.windowCue?windowFrame(props.windowCue.event,now-props.windowCue.started,still):null
 const pointer=(!props.grab&&!props.trustTouch&&!(props.trustRetreat&&now-props.trustRetreat.started<1200)&&!windowPose&&!story&&!portal&&!props.quiet&&!props.keyActive&&!props.weatherScene&&
   !['type','pounce','sleep','drowsy','wake','groom','stretch'].includes(props.pose))?props.pointer:undefined
 if(pointer){m.px=pointer.x;m.py=pointer.y}
 const targets={headYaw:story?q.yaw:m.px*.79,headPitch:m.py*.54+m.sleep*.35-m.stretch*.27+q.pitch,
   bodyTilt:m.px*.046,headTilt:m.px*.16+q.tilt,eyeGazeX:story?q.yaw:m.px*.86,eyeGazeY:m.py*.83,
   huntIntensity:Math.max(m.hunt,q.hunt),petHead:Math.max(m.pet,q.pet),petBody:props.pose==='groom'?.7:0,sleepiness:Math.max(m.sleep,q.sleep),bodyShiftX:q.shift,
   earFold:Math.max(m.pet*.71,m.sleep*.32,m.hunt*.38),bodySquash:1-m.hunt*.105+m.stretch*.15+Math.sin(poseTime*2.2)*.009,
   headOffsetY:m.sleep*6+(story?0:m.hunt*7)-m.stretch*9+q.headY}
 for(const [n,goal] of Object.entries(targets)){
  if(still||first&&props.pose==='idle'){state[n]=goal;continue}
  const [value,velocity]=spring(val(n),velocities[n]??0,goal,dt,n.startsWith('eye')?180:84,n.startsWith('eye')?21:15)
  state[n]=value;velocities[n]=velocity
 }
 const naturalBlink=still?0:Math.max(0,1-Math.abs(sceneTime%3.9-2.85)*11)
 state.blinkProgress=Math.max(m.blink,naturalBlink,q.blink)
 const skin=selected.value.skin
 const beat=props.cue==='type'?typingBeat(stagedTime):Math.floor(t*5.5)
 if(props.keyActive&&(props.nativeTyping||props.practiceKey)){
  if(consumedKeySerial!==props.keySerial){
   consumedKeySerial=props.keySerial
   const key=props.practiceKey
   if(!key)renderer.triggerRhythmTap(state)
   else if(!renderer.triggerPracticeKey(state,skin,key.cap,key.badge))renderer.triggerNeutralKeyBadge(state,key.badge)
  }
 }else if(props.pose==='type'&&beat>=0&&pattern!==beat){renderer.triggerRhythmTap(state);pattern=beat}
 if(props.pose==='pounce'&&!gesture&&pattern<0){renderer.triggerMouseClick(state,skin,false);pattern=0}
 renderer.stepPhysicsExtras(state,skin,props.pose==='type'?'typing':'idle',frozen?1/30:dt)
 if(story){
  state.lieIntensity=q.lie;state.earTwitch=q.ears;state.tailFlickX=q.tail*Math.sin(t*16)*27;state.tailFlickY=q.tail*Math.sin(t*16+.8)*20
  if((scene||event&&!useUpstreamTyping)&&q.paw===0){state.leftPawActive=false;state.leftPaw={x:164,y:235}}
  if(event&&!useUpstreamTyping&&q.paw>0){
   const side=event==='click'?renderer.MOUSE_BASE.x-164:event==='copy'?-34:event==='paste'?38:event==='download'||event==='save'?32:0
   const depth=event==='click'?renderer.MOUSE_BASE.y-246:event==='copy'?-44:-3
   state.leftPawActive=q.paw>.04
   state.leftPaw={x:164+side*q.paw,y:235+depth*q.paw}
  }
  if(scene&&q.paw>0){const reach=q.paw;state.leftPawActive=reach>.05;state.leftPaw={x:164+(props.cue==="fish"?45:props.cue==="turnPage"?39:-37)*reach,y:235-22*reach}}
  if(props.cue==='eatFish'){
   // The paw pads brace against the rim rather than drifting below the plate with the shoulders.
   const brace=Math.max(0,Math.min(1,q.lie/.25))
   state.leftPawActive=state.rightPawActive=brace>.05
   state.leftPaw={x:164-28*brace,y:235+11*brace}
   state.rightPaw={x:204+20*brace,y:235+11*brace}
  }
  if(props.cue==="groom"||props.cue==="pounce"||props.cue==="stretch"||props.cue==="yawn"){
   const a=Math.max(q.paw,q.both);state.leftPawActive=a>.05;state.rightPawActive=q.both>.05;state.leftPaw={x:164+(props.cue==="groom"?4:-27)*a,y:235-(props.cue==="groom"?72:27)*a+q.paw*Math.sin(t*15)*7};state.rightPaw={x:204+37*q.both,y:235-25*q.both}
  }
 }
 const meal=props.cue==='eatFish'?fishMeal(still?1.6:t):null
 const theatreMouth=meal?Math.max(.25*meal.opening,.26*meal.chew):q.mouth
 const weather=props.grab?undefined:weatherProgress(now,still)
 if(weather){trustTrace=null;clearStageMarkers();weatherComposite(ctx,weather,skin,still);if(!still)frame=requestAnimationFrame(drawFrame);else frame=0;return}
 const desk=deskVisibility({
  blocked:!!(props.grab||props.quiet||props.pose==='sleep'||scene||portal||(event&&!useUpstreamTyping&&!props.keyActive&&event!=='click')),
  typing:useUpstreamTyping||!!props.keyActive||props.cue==='type',pointing:!!pointer,manualMouse:event==='click',
 })
 // Override only this rendered pose, not the physics state used by typing or theatre.
 const liveMouse=pointer?animateMouse(pointer,now,dt,still,renderer.MOUSE_BASE,renderer.LEFT_PAW_REST,mouseOffset):undefined
 mouseOffset=liveMouse?{x:liveMouse.mouseOffsetX,y:liveMouse.mouseOffsetY}:{x:0,y:0}
 let rendered=state
 if(portal)rendered=blendMotionLayer(state,portal.cat,portal.weight)
 else if(windowPose)rendered=blendMotionLayer(state,windowPose.cat,windowPose.weight)
 else if(liveMouse){
   const {attention:_,headNod,earTwitch,pupilBoost,...mousePose}=liveMouse
   rendered={...state,...mousePose,headOffsetY:val('headOffsetY')+headNod,
     earTwitch:val('earTwitch')+earTwitch,pupilScale:Math.max(1,val('pupilScale'))+pupilBoost}
 }
 if(!portal&&!windowPose&&!liveMouse&&(theatreMouth>0||q.stare>0)){
   rendered={...rendered,...(theatreMouth>0?{yawnAmount:theatreMouth}:{}),...(q.stare>0?{pupilScale:1+q.stare*.67}:{})}
 }
 if(event==='click'&&!liveMouse&&linkBeat(still?1.4:t).stage==='activate')rendered={...rendered,mousePressLeft:Math.max(0,q.paw)}
 const closeup=portal||windowPose?undefined:props.cue==="browse"&&!event?browsePose(still?1.6:t):bookAndThoughtPose(props.cue,event,still?(event?0.95:1.6):t)
 if(closeup)rendered={...rendered,...closeup}
 const fishContact=portal||windowPose||event?undefined:fishPose(props.cue,stagedTime)
 if(fishContact)rendered={...rendered,...fishContact}
 if(gesture&&!portal&&!windowPose)rendered={...rendered,...gesture.rig}
 else if(scene&&!event&&!portal&&!windowPose&&cat25Enabled.value){
   const accents=dailyPropReaction(props.cue,stagedTime)
   if(accents)rendered={...rendered,...accents}
 }
 const appearanceBlocked=!!(props.grab||props.trustBlocked||story||portal||windowPose||liveMouse||props.dock||props.keyActive||props.quiet)
 const trustBefore=retreatBaseline(previousPaint,now)
 const reply=props.trustRetreat
 if(reply&&reply.started!==recoilStart){
  recoilStart=reply.started
  recoilSide=props.trustSide??1
 }
 const direction=reply&&now-reply.started<1200?recoilSide:props.trustSide??1
 if(appearanceBlocked||!reply)trustTrace=null
 else if(reply.id!==traceId){
  traceId=reply.id
  trustTrace=retreatBegin({epoch:reply.epoch,episodeId:reply.episodeId,retreatId:reply.id,groupId:reply.groupId,started:reply.started,direction,catWidth:92},trustBefore)
 }
 rendered=trustRender(rendered,props.trustSnapshot,{now,dt,direction,blocked:appearanceBlocked,reduced:still,intent:props.trustIntent,retreat:reply,touch:props.trustTouch})
 if(props.trustLedge&&physicalEdge?.event.kind==='top'&&windowPose?.cat.windowTop&&!still&&!story&&!portal&&!liveMouse&&!props.grab){
  rendered=trustFace(rendered,props.trustSnapshot,direction,windowPose.weight)
 }
 if(!appearanceBlocked&&typeof rendered.tailPhase==='number'&&props.trustSnapshot?.enabled)state.tailPhase=rendered.tailPhase
 const grabbed=props.grab&&!props.dock&&!props.quiet?grabFrame(props.grab.phase,now-props.grab.started,props.grab.direction,still):null
 if(grabbed)rendered={...rendered,...grabbed,cat25Airborne:props.grab?.phase==='flick'}
 if(node.value){
  const phase=grabbed?props.grab?.phase:undefined
  if(phase&&node.value.dataset.grabStage!==phase)node.value.dataset.grabStage=phase
  else if(!phase&&node.value.dataset.grabStage)delete node.value.dataset.grabStage
 }
 if(node.value){
  const wheel=pointer?.wheel
  const shown=liveMouse&&wheel&&now-wheel.at<355?(wheel.direction>0?'wheel-up':'wheel-down'):
    liveMouse&&liveMouse.mousePressRight>.04?'right-click':
    liveMouse&&liveMouse.mousePressLeft>.04?'left-click':liveMouse?'move':undefined
  if(shown&&node.value.dataset.mouseStage!==shown)node.value.dataset.mouseStage=shown
  else if(!shown&&node.value.dataset.mouseStage)delete node.value.dataset.mouseStage
 }
 if(cat25Enabled.value){
   rendered={...rendered,cat25Coat:true,cat25MouseReach:!!liveMouse}
   if(!windowPose&&!grabbed&&(event||portal)){
     const eventDuration=event?demoEventPlans[event].ms:APP_PORTAL.ms
     const cueStart=portal?portalStart:now-t*1000
     rendered=applyCat25SceneDepth(rendered,'event',(now-cueStart)/eventDuration,still,event??APP_PORTAL.id)
   }
 }
 const supportCtx=ctx
 const topOffset=(windowPose?.rigOffsetY??0)*supportCtx.canvas.height/320
 function drawAtSupport<T>(paint:()=>T){
   if(!topOffset)return paint()
   supportCtx.save()
   try{supportCtx.translate(0,topOffset);return paint()}finally{supportCtx.restore()}
 }
 if(topOffset)ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
 const anchor=topOffset?drawAtSupport(()=>drawCatFrame(supportCtx,skin,rendered,{kbTheme:'classicMilk',eyeTheme:'neonChartreuse',whiteOutline:true,eyeScale:1.14,paintPropMaterial,paintContact,...desk}))
  :drawCatFrame(ctx,skin,rendered,{kbTheme:'classicMilk',eyeTheme:'neonChartreuse',whiteOutline:true,eyeScale:1.14,paintPropMaterial,paintContact,...desk})
 if(anchor&&!appearanceBlocked&&!still&&!document.hidden){
  lastPainted={at:now,bodyShiftX:Number(rendered.bodyShiftX)||0,earFold:Number(rendered.earFold)||0}
 }else trustTrace=null
 if(reply&&trustTrace&&lastPainted){
  const step=retreatFrame(trustTrace,{epoch:reply.epoch,episodeId:reply.episodeId,retreatId:reply.id,groupId:reply.groupId,now,
   visible:!document.hidden,unobscured:!appearanceBlocked,painted:true,
   bodyShiftX:lastPainted.bodyShiftX,earFold:lastPainted.earFold})
  trustTrace=step.next
  if(step.receipt)emit('trustReceipt','retreat',reply.id)
 }
 const reaction=props.trustIntent
 if(reaction&&anchor&&!appearanceBlocked&&!still&&!document.hidden&&!props.trustTouch&&!props.trustSnapshot?.paused&&(!props.trustSnapshot?.enabled||props.trustSnapshot.phase==="calm")&&(!reply||now-reply.started>=1200)&&now-reaction.started>=120&&now-reaction.started<550&&reaction.id!==receiptIntent){
  receiptIntent=reaction.id
  if(reaction.kind==='bottom')emit('trustReceipt','bottom',reaction.id)
  else if(!reaction.id.startsWith('local-'))emit('trustReceipt','intent',reaction.id)
 }
 const care=props.trustCare
 if(care&&anchor&&!props.grab&&!document.hidden&&!still&&!windowPose&&!props.quiet&&care.id!==receiptCare&&(
  care.kind==='feed'&&props.cue==='eatFish'&&t>=2.99&&t<=3.6 ||
  care.kind==='play'&&props.cue==='pounce'&&t>=1.14&&t<=1.9)){
  receiptCare=care.id;emit('trustReceipt','care',care.id)
 }
 if(windowPose)drawWindowProp(ctx,windowPose)
 if(windowPose&&physicalEdge?.event.kind==='top')drawWindowTopGrip(ctx,windowPose,(selected.value.skin as {palette?:Parameters<typeof drawDockGrip>[3]}).palette,cat25Enabled.value)
 if(windowPose&&physicalEdge?.event.kind==='top'&&physicalEdge.event.contact&&props.showWindowLedge){
  const y=physicalEdge.event.contact.v*320
  ctx.save()
  ctx.setTransform(ctx.canvas.width/360,0,0,ctx.canvas.height/320,0,0)
  ctx.globalCompositeOperation='destination-over'
  ctx.fillStyle='#9d795b'
  ctx.fillRect(100,y,160,3)
  ctx.fillStyle='#d9c5b2'
  ctx.fillRect(100,y+3,160,23)
  ctx.restore()
 }
 if(node.value&&node.value.dataset.windowStage!==windowPose?.stage){
  if(windowPose)node.value.dataset.windowStage=windowPose.stage
  else delete node.value.dataset.windowStage
 }
 if(!windowPose?.cat.windowTop&&!scene&&!event&&!portal&&props.pose!=='sleep')drawAtSupport(()=>drawPetWardrobe(supportCtx,anchor,props.wardrobe,sceneTime,still))
 if(portal){
  drawAppPortal(ctx,portal,props.portalIcon??null,paintPropMaterial)
  if(node.value&&node.value.dataset.portalStage!==portal.stage)node.value.dataset.portalStage=portal.stage
 }else if(node.value?.dataset.portalStage)delete node.value.dataset.portalStage
 if(event&&!useUpstreamTyping)drawDemoEvent(ctx,event,still?(event==="click"?1.4:.95):t)
 if(event==="click"&&node.value)node.value.dataset.linkStage=linkBeat(still?1.4:t).stage;else if(node.value)delete node.value.dataset.linkStage
 if(!props.grab&&scene)drawSceneProps(ctx,props.cue as SceneCue,still?1.6:t)
 if(!still)frame=requestAnimationFrame(drawFrame);else frame=0
}
function drawFrame(now:number){draw(now)}
onMounted(()=>{
 const c=node.value!
 const scale=Math.max(1,Math.min(2,window.devicePixelRatio||1))
 c.width=Math.round(360*scale);c.height=Math.round(320*scale)
 ctx=c.getContext('2d');reset();reduced.addEventListener('change',reset)
 void preloadPropMaterials().then(ready=>{
  if(ready && node.value===c && ctx && !frame && !props.paused)draw(performance.now(),true)
 })
})
// Keep momentum across pose changes; only the new action timer is reset.
watch(()=>[props.pose,props.cueRun,props.eventCue,props.cue],()=>{
 portalStart=props.paused||props.quiet?-Infinity:performance.now()
 elapsed=0;pattern=-1;state.leftPawActive=false;state.rightPawActive=false;state.leftPaw={x:164,y:235};state.rightPaw={x:204,y:235};state.lieIntensity=0;state.earTwitch=0;state.tailFlickX=0;state.tailFlickY=0;if(!frame&&ctx&&!props.paused)draw(performance.now(),true)})
watch(()=>[props.skin,props.paused,props.quiet],reset)
watch(()=>[props.dock?.side,props.dock?.phase],()=>{
 startDockPose=props.dock?lastDockPose:null
 if(!props.dock)lastDockPose=null
 edgeStart=performance.now()
 if(!frame&&ctx&&!props.paused)draw(edgeStart,true)
})
watch(()=>props.practiceKey,(key,previous)=>{if(previous&&!key&&state)renderer.clearPracticeKey(state)})
watch(()=>[props.wardrobe,props.keySerial,props.weatherScene?.serial,props.windowCue,props.cat25Preview,props.idleRoam,props.physicalEdgeCue,props.pointer,props.keyActive,props.practiceKey,props.occasion,props.occasionTouchedAt,props.grab,props.trustSnapshot,props.trustIntent,props.trustRetreat,props.trustTouch,props.trustBlocked,props.trustSide,props.trustLedge],()=>{if(!frame&&ctx&&!props.paused)draw(performance.now(),true)})
onUnmounted(()=>{if(frame)cancelAnimationFrame(frame); reduced.removeEventListener('change',reset)})
</script>
<template><canvas ref="node" class="kuro-art" :data-kuro-skin="selected.id" :data-idle-roam="idleRoam?.stage" :data-kuro-action="cue" :data-kuro-run="cueRun" :data-kuro-scene="sceneKind(cue)" :data-kuro-event="eventCue" :data-weather-code="paused||quiet?undefined:weatherScene?.code" :data-weather-origin="paused||quiet?undefined:weatherScene?.origin" :data-weather-stage="paused||quiet?undefined:weatherScene?.id" :data-kuro-prop="portalSelected()?'app-portal':eventCue?demoEventPlans[eventCue].prop:undefined" aria-hidden="true"></canvas></template>
<style scoped>
.kuro-art{display:block;width:100%;height:auto;position:absolute;left:0;bottom:0;pointer-events:none}
/* Only the user-selected pet scale may resize the canvas, never a cue. */
</style>

