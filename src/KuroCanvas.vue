<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,watch} from 'vue'
import {resolveSkinChoice,type SkinChoice} from './role-pack'
import './vendor/kurocat/spec.js'
import './vendor/kurocat/renderer.js'
import black from './vendor/kurocat/black.kurocat?raw'
import shorthair from './vendor/kurocat/shorthair.kurocat?raw'
import {motion,spring,theatreFrame,sceneKind,fishMeal,linkBeat,demoEventPlans,eventPose,type DemoEventId,type SceneCue,type TheatreCue} from './kuro-motion'
import type {Pose} from './runtime'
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
import {edgeCharacterPose,type CharacterDock} from './edge-character-pose'
import {APP_PORTAL,appPortalFrame,drawAppPortal} from './app-portal'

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
const props=defineProps<{pose:Pose;x:number;y:number;skin:SkinChoice;paused:boolean;quiet:boolean;eco:boolean;cue?:TheatreCue["id"];cueRun:number;eventCue?:DemoEventId;portalIcon?:CanvasImageSource|null;wardrobe?:PetWardrobe;weatherScene?:WeatherPerformance;windowCue?:{event:WindowCue;started:number};dock?:CharacterDock|null;nativeTyping?:boolean;practiceKey?:PracticeKey;keyActive?:boolean;pointer?:MouseBeat;keySerial?:number}>()
// undefined: manual preview; null: authorized event with generic prop.
const portalSelected=()=>props.eventCue===APP_PORTAL.id&&props.portalIcon!==undefined
let portalStart=performance.now(),edgeStart=portalStart
const node=ref<HTMLCanvasElement>()
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
const api=window as unknown as {KuroRenderer:Renderer;KuroSpec:{resolveSkin(data:unknown):unknown}}
const renderer=api.KuroRenderer
const emit=defineEmits<{skinFallback:[]}>()
const selected=computed(()=>resolveSkinChoice(props.skin,{black,shorthair},api.KuroSpec.resolveSkin))
let state:State
let ctx:CanvasRenderingContext2D|null=null, frame=0, last=-1, elapsed=0, sceneTime=0, pattern=-1
let velocities: Record<string,number>={}
let catLayer:HTMLCanvasElement|null=null,catCtx:CanvasRenderingContext2D|null=null
let weatherSerial=-1,weatherStarted=0
function weatherProgress(now:number,still:boolean){
 const scene=props.weatherScene
 if(!scene||props.quiet)return null
 if(scene.serial!==weatherSerial){weatherSerial=scene.serial;weatherStarted=now}
 const frames:Record<string,number>={'heavy-rain':.75,'light-rain':.55,'forecast-rain':.63,'rain-clears':.18,'thunder':.77,'severe-thunder':.77}
 return {scene,t:still?(frames[scene.id]??.46):Math.max(0,Math.min(1,(now-weatherStarted)/scene.duration))}
}
function weatherComposite(main:CanvasRenderingContext2D,w:NonNullable<ReturnType<typeof weatherProgress>>,skin:unknown){
 const width=main.canvas.width,height=main.canvas.height
 if(!catLayer){catLayer=document.createElement('canvas');catCtx=catLayer.getContext('2d')}
 if(!catCtx||!catLayer)return
 if(catLayer.width!==width)catLayer.width=width
 if(catLayer.height!==height)catLayer.height=height
 const {id,intensity,isDay}=w.scene
 const {t}=w
 const pose=weatherFairPose(id,t,intensity)??weatherRainPose(id,t,intensity)??weatherSnowPose(id,t,intensity)
 const options={kbTheme:'classicMilk',eyeTheme:'neonChartreuse',whiteOutline:true,eyeScale:1.14,hideDesk:true}
 renderer.drawScene(catCtx,skin,{...state,bodySquash:1,leftPawActive:false,rightPawActive:false,...pose},options)
 main.save();main.setTransform(1,0,0,1,0,0);main.clearRect(0,0,width,height)
 const draw=(layer:'back'|'front')=>{
  if(drawWeatherFair(main,id,t,width,height,layer,intensity,isDay))return
  if(drawWeatherRain(main,id,t,width,height,layer,intensity,isDay))return
  drawWeatherSnow(main,id,t,width,height,layer,intensity,isDay)
 }
 draw('back');main.drawImage(catLayer,0,0);draw('front');main.restore()
}
let mouseOffset={x:0,y:0}
let consumedKeySerial=props.keySerial
const val=(n:string)=>Number(state[n])||0
function reset(){
 if(typeof props.skin==='object'&&selected.value.id!==props.skin.id)emit('skinFallback')
 if(frame)cancelAnimationFrame(frame)
 frame=0;last=-1;elapsed=0;sceneTime=0;pattern=-1;velocities={};state=renderer.createDefaultState();mouseOffset={x:0,y:0}
 if(props.paused||props.quiet)portalStart=-Infinity
 if(props.paused&&node.value?.dataset.portalStage){
  ctx?.clearRect(0,0,node.value.width,node.value.height);delete node.value.dataset.portalStage
 }
 if(!props.paused)draw(performance.now(),true)
}
function draw(now:number,first=false){
 if(!ctx||props.paused){frame=0;return}
 const still=reduced.matches||props.quiet
 const hz=props.eco||props.pose==='sleep'?12:30
 if(!first&&last>=0&&now-last<1000/hz-2){frame=requestAnimationFrame(drawFrame);return}
 const dt=last<0?1/30:Math.max(1/120,Math.min(.084,(now-last)/1000))
 last=now; elapsed+=dt; sceneTime+=dt
 const t=elapsed
 state.time=sceneTime; state.tailPhase=val('tailPhase')+dt*(3+(props.pose==='hunt'?5:0))
 const m=motion(props.pose,props.x,props.y,still?.19:t)
 const scene=sceneKind(props.cue)
 const portalMode=portalSelected()
 const portal=portalMode&&!props.cue&&!props.quiet&&props.pose===APP_PORTAL.pose
  ?appPortalFrame(Math.max(0,now-portalStart)/1000,still):null
 const event=portalMode?undefined:props.eventCue;const story=props.cue||event
 const useUpstreamTyping=event==='typing'
 const q=event?eventPose(event,still?.95:t):theatreFrame(props.cue,still?(scene?1.6:props.cue==='doze'?1.7:.46):t)
 const windowPose=props.windowCue&&!story&&!portal&&!props.quiet&&!props.keyActive&&!props.weatherScene
   ?windowFrame(props.windowCue.event,now-props.windowCue.started,still):null
 const pointer=(!windowPose&&!story&&!portal&&!props.quiet&&!props.keyActive&&!props.weatherScene&&
   !['type','pounce','sleep','drowsy','wake','groom','stretch'].includes(props.pose))?props.pointer:undefined
 if(pointer){m.px=pointer.x;m.py=pointer.y}
 const targets={headYaw:story?q.yaw:m.px*.79,headPitch:m.py*.54+m.sleep*.35-m.stretch*.27+q.pitch,
   bodyTilt:m.px*.046,headTilt:m.px*.16+q.tilt,eyeGazeX:story?q.yaw:m.px*.86,eyeGazeY:m.py*.83,
   huntIntensity:Math.max(m.hunt,q.hunt),petHead:Math.max(m.pet,q.pet),petBody:props.pose==='groom'?.7:0,sleepiness:Math.max(m.sleep,q.sleep),bodyShiftX:q.shift,
   earFold:Math.max(m.pet*.71,m.sleep*.32,m.hunt*.38),bodySquash:1-m.hunt*.105+m.stretch*.15+Math.sin(sceneTime*2.2)*.009,
   headOffsetY:m.sleep*6+(story?0:m.hunt*7)-m.stretch*9+q.headY}
 for(const [n,goal] of Object.entries(targets)){
  if(still||first&&props.pose==='idle'){state[n]=goal;continue}
  const [value,velocity]=spring(val(n),velocities[n]??0,goal,dt,n.startsWith('eye')?180:84,n.startsWith('eye')?21:15)
  state[n]=value;velocities[n]=velocity
 }
 const naturalBlink=still?0:Math.max(0,1-Math.abs(sceneTime%3.9-2.85)*11)
 state.blinkProgress=Math.max(m.blink,naturalBlink,q.blink)
 const skin=selected.value.skin
 const beat=Math.floor(t*5.5)
 if(props.keyActive&&(props.nativeTyping||props.practiceKey)){
  if(consumedKeySerial!==props.keySerial){
   consumedKeySerial=props.keySerial
   const key=props.practiceKey
   if(!key)renderer.triggerRhythmTap(state)
   else if(!renderer.triggerPracticeKey(state,skin,key.cap,key.badge))renderer.triggerNeutralKeyBadge(state,key.badge)
  }
 }else if(props.pose==='type'&&pattern!==beat){renderer.triggerRhythmTap(state);pattern=beat}
 if(props.pose==='pounce'&&pattern<0){renderer.triggerMouseClick(state,skin,false);pattern=0}
 renderer.stepPhysicsExtras(state,skin,props.pose==='type'?'typing':'idle',dt)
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
 const weather=weatherProgress(now,still)
 if(weather){weatherComposite(ctx,weather,skin);if(!still)frame=requestAnimationFrame(drawFrame);else frame=0;return}
 const desk=deskVisibility({
  blocked:!!(props.quiet||props.pose==='sleep'||scene||portal||(event&&!useUpstreamTyping&&!props.keyActive&&event!=='click')),
  typing:useUpstreamTyping||!!props.keyActive,pointing:!!pointer,manualMouse:event==='click',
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
 }else if(!story&&!props.quiet&&!props.keyActive&&!['sleep','drowsy','wake','type'].includes(props.pose)){
   const edgePose=edgeCharacterPose(props.dock,Math.max(0,now-edgeStart),still)
   if(edgePose)rendered={...state,...edgePose}
 }
 if(!portal&&!windowPose&&!liveMouse&&(theatreMouth>0||q.stare>0)){
   rendered={...rendered,...(theatreMouth>0?{yawnAmount:theatreMouth}:{}),...(q.stare>0?{pupilScale:1+q.stare*.67}:{})}
 }
 if(event==='click'&&!liveMouse&&linkBeat(still?1.4:t).stage==='activate')rendered={...rendered,mousePressLeft:Math.max(0,q.paw)}
 const anchor=renderer.drawScene(ctx,skin,rendered,{kbTheme:'classicMilk',eyeTheme:'neonChartreuse',whiteOutline:true,eyeScale:1.14,...desk})
 if(windowPose)drawWindowProp(ctx,windowPose)
 if(node.value){if(windowPose)node.value.dataset.windowStage=windowPose.stage;else delete node.value.dataset.windowStage}
 if(!scene&&!event&&!portal&&props.pose!=='sleep')drawPetWardrobe(ctx,anchor,props.wardrobe,sceneTime,still)
 if(portal){
  drawAppPortal(ctx,portal,props.portalIcon??null)
  if(node.value&&node.value.dataset.portalStage!==portal.stage)node.value.dataset.portalStage=portal.stage
 }else if(node.value?.dataset.portalStage)delete node.value.dataset.portalStage
 if(event&&!useUpstreamTyping)drawDemoEvent(ctx,event,still?(event==="click"?1.4:.95):t)
 if(event==="click"&&node.value)node.value.dataset.linkStage=linkBeat(still?1.4:t).stage;else if(node.value)delete node.value.dataset.linkStage
 if(scene)drawSceneProps(ctx,props.cue as SceneCue,still?1.6:t)
 if(!still)frame=requestAnimationFrame(drawFrame);else frame=0
}
function drawFrame(now:number){draw(now)}
onMounted(()=>{
 const c=node.value!
 const scale=Math.max(1,Math.min(2,window.devicePixelRatio||1))
 c.width=Math.round(360*scale);c.height=Math.round(320*scale)
 ctx=c.getContext('2d');reset();reduced.addEventListener('change',reset)
})
// Keep momentum across pose changes; only the new action timer is reset.
watch(()=>[props.pose,props.cueRun,props.eventCue,props.cue],()=>{
 portalStart=props.paused||props.quiet?-Infinity:performance.now()
 elapsed=0;pattern=-1;state.leftPawActive=false;state.rightPawActive=false;state.leftPaw={x:164,y:235};state.rightPaw={x:204,y:235};state.lieIntensity=0;state.earTwitch=0;state.tailFlickX=0;state.tailFlickY=0;if(!frame&&ctx&&!props.paused)draw(performance.now(),true)})
watch(()=>[props.skin,props.paused,props.quiet],reset)
watch(()=>[props.dock?.side,props.dock?.phase],()=>{
 edgeStart=performance.now()
 if(!frame&&ctx&&!props.paused)draw(edgeStart,true)
})
watch(()=>props.practiceKey,(key,previous)=>{if(previous&&!key&&state)renderer.clearPracticeKey(state)})
watch(()=>[props.wardrobe,props.keySerial,props.weatherScene?.serial,props.windowCue,props.pointer,props.keyActive,props.practiceKey],()=>{if(!frame&&ctx&&!props.paused)draw(performance.now(),true)})
onUnmounted(()=>{if(frame)cancelAnimationFrame(frame); reduced.removeEventListener('change',reset)})
</script>
<template><canvas ref="node" class="kuro-art" :data-kuro-skin="selected.id" :data-kuro-action="cue" :data-kuro-run="cueRun" :data-kuro-scene="sceneKind(cue)" :data-kuro-event="eventCue" :data-weather-code="paused||quiet?undefined:weatherScene?.code" :data-weather-origin="paused||quiet?undefined:weatherScene?.origin" :data-weather-stage="paused||quiet?undefined:weatherScene?.id" :data-kuro-prop="portalSelected()?'app-portal':eventCue?demoEventPlans[eventCue].prop:undefined" aria-hidden="true"></canvas></template>
<style scoped>
.kuro-art{display:block;width:100%;height:auto;position:absolute;left:0;bottom:0;pointer-events:none}
/* Only the user-selected pet scale may resize the canvas, never a cue. */
</style>

