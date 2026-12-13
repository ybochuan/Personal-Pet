<script setup lang="ts">
import {globalKeycapScene} from "./global-key-display"
import {computed,onMounted,onUnmounted,ref,shallowRef,watch} from 'vue'
import {invoke,isTauri} from '@tauri-apps/api/core'
import {getCurrentWindow} from '@tauri-apps/api/window'
import {focusCue,type FocusCue} from './focus-cues'
import {practiceKey,type PracticeKey} from './practice-key'
import {foregroundScene,contextInterval,pendingForegroundFresh} from './foreground-scene'
import {createAmbientContextCue} from './ambient-context-cue'
import {usePetLayout} from './use-pet-layout'
import {parseWindowCue,windowDurationMs,type WindowCue} from './window-choreography'
import {canRotate,nextCue,petScale,effectiveInput} from './companion-layout'
import {listen,type UnlistenFn} from '@tauri-apps/api/event'
import {PawPrint,ArrowUpRight,MoonStar,VolumeX,Leaf,Globe,MousePointer2,Copy,ClipboardPaste,FileText,CheckCheck,TerminalSquare,RotateCcw,Settings2,X,GripHorizontal,Minus,Plus,Play,Pause,Check,ShieldCheck,Search,Download,Pencil,Save,Brain,LoaderCircle,TriangleAlert,Monitor} from 'lucide-vue-next'
import {events,eyePose,pointerInterval,stateAt,assessCatPulse,catPoseOr,type CatPointerSample,type Pose} from './runtime'
import {readPets,portrait,type LoadedPet} from './packs'
import {cat25Examples,type Cat25Example,type Cat25Preview} from './cat25-preview'
import KuroCanvas from './KuroCanvas.vue'
import LocalRoleCanvas from './LocalRoleCanvas.vue'
import LocalRoleCard from './LocalRoleCard.vue'
import {validateLocalRoleManifest,assertLocalRoleSheet,type LocalRolePack} from './local-role-pack'
import {classifyLocalRoleCue} from './local-role-motion'
import {bytesForLocalRole,canShowLocalRole,localRolePref,storedLocalRole} from './local-role-source'
import RolePackPicker from './RolePackPicker.vue'
import TodayLocalPanel from './TodayLocalPanel.vue'
import TrustPanel from './TrustPanel.vue'
import {usePetTrust} from './use-pet-trust'
import {trustSide,trustTouchDelay,type TrustVisual} from './trust-visual'
import trustPreviews from './trust-previews.json'
import {canvasFraction,decodeEdgeTick,type EdgeAction} from './window-edge-bridge'
import {windowEdgeDurationMs} from './window-edge-acting'
import CalendarWorkspace from './CalendarWorkspace.vue'
import SettingsNavigation from './SettingsNavigation.vue'
import {animateSettingsPanel} from './settings-motion'
import {DEFAULT_SETTINGS_SECTION,type SettingsSection} from './settings-navigation'
import WeatherTheatrePanel from './WeatherTheatrePanel.vue'
import {useLiveWeather} from './use-live-weather'
import {mousePropMs} from './ambient-pet-props'
import {globalMouseBeat,mouseBeat,type MouseBeat} from './mouse-choreography'
import {useWeatherTheatre} from './use-weather-theatre'
import {APP_PORTAL,decodeForegroundIcon} from './app-portal'
import {receiveSkin,type SkinChoice} from './role-pack'
import LocalReadPanel from './LocalReadPanel.vue'
import {previewStories as kuroStories,previewStoryGroups as storyGroups,storyFrame,type KuroStory,type StoryChoice} from './kuro-stories'
import {findOccasionFrame,quietOccasion,type OccasionScene,type OccasionPhase,type OccasionCue} from './occasion-scenes'
import {nextOccasion,markOccasionShown,occasionKey} from './occasion-schedule'
import OccasionPanel from './OccasionPanel.vue'
import {todayKey} from './today-tasks'
import {nextTaskReminder,markTaskReminder,taskScenesEnabled,taskScenePreference,type TaskReminderCue} from './occasion-task-live'
import {theatreCues,expressionIds,demoEventPlans,demoGroups,demoLabels,demoLines,type LocalDemoEvent,type DemoEventId,type TheatreCue} from './kuro-motion'
import {makeEvent} from '../integrations/mv3/event-v1.mjs'

const native=isTauri()
const settingsSection=ref<SettingsSection>(DEFAULT_SETTINGS_SECTION)
const passThrough=ref(false), passThroughBusy=ref(false), passThroughReady=ref(false), passThroughError=ref('')
let passThroughRead=0
async function setupPassThrough(){
  const request=++passThroughRead
  try{
    const enabled=await invoke<boolean>('mouse_passthrough_get')
    if(request!==passThroughRead||passThroughBusy.value)return
    passThrough.value=enabled===true
    passThroughReady.value=true
    passThroughError.value=''
  }catch{
    if(request===passThroughRead)passThroughError.value='暂时无法读取鼠标穿透状态，请从系统托盘操作。'
  }
}
async function togglePassThrough(){
  if(!passThroughReady.value||passThroughBusy.value)return
  ++passThroughRead;passThroughBusy.value=true;passThroughError.value=''
  try{
    passThrough.value=await invoke<boolean>('mouse_passthrough_set',{enabled:!passThrough.value})===true
  }catch{passThroughError.value='未能切换鼠标穿透，请从系统托盘检查。'}
  finally{passThroughBusy.value=false}
}
const liveWeather=useLiveWeather()
const weatherLayer=computed(()=>liveWeather.decision.value.layer)
const panel=ref(!native||getCurrentWindow().label==='settings'), hidden=ref(document.hidden), idleSupported=ref(false)
watch([panel,settingsSection],([open,section],_,onCleanup)=>{
  if(!open)return
  onCleanup(animateSettingsPanel(document.getElementById('settings-panel-'+section)))
},{flush:'post'})
const pets=ref<LoadedPet[]>([]), selected=ref(''), error=ref('')
const quiet=ref(false),eco=ref(false)
try {
  const prefs=JSON.parse(localStorage.getItem('lancompanion-v1')||'{}')
  quiet.value=prefs.quiet===true; eco.value=prefs.eco===true; selected.value=prefs.role
} catch { /* Private/offline contexts may disable persistence. */ }
watch([selected,quiet,eco],()=>{
  try {localStorage.setItem('lancompanion-v1',JSON.stringify({role:selected.value,quiet:quiet.value,eco:eco.value}))} catch {}
})
const pet=computed(()=>pets.value.find(p=>p.id===selected.value)??pets.value[0])
const localRole=shallowRef<LocalRolePack>(),localRoleSelected=ref(false)
const localRoleActive=computed(()=>canShowLocalRole(native,localRoleSelected.value,!!localRole.value,pet.value?.id))
const displayedRoleName=computed(()=>localRoleActive.value?(localRole.value?.manifest.name??'本机角色'):(pet.value?.name??''))
let localRoleEpoch=0,localTapTimer=0,localPreviewTimer=0
const localTap=ref(false),localTapSerial=ref(0)
const localPreview=ref<'greet'|'thinking'|'success'|'snow'>()
const localPreviews=[['greet','打招呼'],['thinking','思考'],['success','完成提醒'],['snow','飘雪']] as const
function previewLocalRole(cue:NonNullable<typeof localPreview.value>){
 if(!panel.value||!localRoleActive.value||quiet.value||hidden.value)return
 window.clearTimeout(localPreviewTimer)
 localPreview.value=cue;localTapSerial.value++
 localPreviewTimer=window.setTimeout(()=>{localPreview.value=undefined},3200)
}
try{localRoleSelected.value=storedLocalRole(localStorage.getItem(localRolePref))}catch{}
async function readLocalRole(){
 if(!native)return
 const id=++localRoleEpoch
 try{
  const manifest=validateLocalRoleManifest(await invoke<unknown>('local_role_manifest'))
  const bytes=bytesForLocalRole(await invoke<unknown>('local_role_sheet'))
  const image=await createImageBitmap(new Blob([bytes],{type:'image/webp'}))
  if(id!==localRoleEpoch){image.close();return}
  try{assertLocalRoleSheet(manifest,image.width,image.height)}catch(e){image.close();throw e}
  const previous=localRole.value
  localRole.value={manifest,image}
  if(previous&&'close' in previous.image)previous.image.close()
  if(localRoleActive.value&&dock.value)recallDock()
 }catch{
  if(id!==localRoleEpoch)return
  const previous=localRole.value
  localRole.value=undefined
  localRoleSelected.value=false
  if(previous&&'close' in previous.image)previous.image.close()
 }
}
function pickLocalRole(enabled:boolean){
 if(enabled&&!localRole.value)return
 if(enabled){clearScene();stopIdleRoam();if(dock.value)recallDock()}
 localRoleSelected.value=enabled
 if(!enabled){window.clearTimeout(localPreviewTimer);localPreview.value=undefined}
}
watch(localRoleSelected,value=>{
 try{localStorage.setItem(localRolePref,String(value))}catch{}
 if(value&&localRole.value&&dock.value)recallDock()
 preferences()
},{flush:'sync'})
const kuroSkin=shallowRef<SkinChoice>('black')
try{kuroSkin.value=receiveSkin(JSON.parse(localStorage.getItem('personal-pet:selected-skin')??'null'))}catch{}
watch(kuroSkin,value=>{try{localStorage.setItem('personal-pet:selected-skin',JSON.stringify(value))}catch{}},{flush:'sync'})
const portalIcon=shallowRef<HTMLCanvasElement|null|undefined>(undefined)
const windowMotion=shallowRef<{event:WindowCue;started:number}>()
const windowTucked=ref(false)
const windowEdges=ref(false),windowEdgesBusy=ref(false),windowEdgesError=ref('')
const windowEdgeCue=shallowRef<{event:EdgeAction;started:number}>()
let edgeListen:UnlistenFn|undefined, edgePollTimer=0, edgeSceneTimer=0, edgeRun=0
let parkedPerch:{event:EdgeAction;until:number}|undefined
let edgeNativeEpoch=-1
let tuckedOverride=false
let restoreInteractionListener:UnlistenFn|undefined
let coverFailsafe=0
function setWindowTucked(tucked:boolean){
  window.clearTimeout(coverFailsafe)
  if(tucked&&!tuckedOverride)coverFailsafe=window.setTimeout(()=>{
    setWindowTucked(false);if(!windowEdges.value&&canSampleContext())void setContext(false)
  },14000)
  if(tucked&&!tuckedOverride){
    leaveDock()
    if(!windowTucked.value&&contextPlaying.value){clearScene();update()}
    windowTucked.value=true
  }else if(!tucked){
    tuckedOverride=false;windowTucked.value=false
  }
}
function peekPetEdge(){
  if(dock.value&&!quiet.value&&!windowTucked.value)peekDock()
}
function playWindow(event:WindowCue){
  const ms=windowDurationMs(event)
  if(!ms||!Number.isFinite(ms))return false
  windowMotion.value={event,started:performance.now()}
  act('notice',ms)
  return true
}
const windowExamples=[
  {label:'打开浏览器',event:{window:'activate',cue:'site-changed',side:'right'}},
  {label:'窗边让路',event:{window:'move',cue:null,side:'left'}},
  {label:'拖大窗口',event:{window:'resize',cue:null,side:'right'}},
  {label:'缩小恢复',event:{window:'restore',cue:null,side:'right'}},
  {label:'收好道具',event:{window:'close',cue:'site-changed',side:'left'}},
] satisfies {label:string;event:WindowCue}[]
function previewWindow(event:WindowCue){
  if(quiet.value||hidden.value)return
  clearScene();lastInput=performance.now();playWindow(event)
}
let taskStorage:Pick<Storage,'getItem'|'setItem'>|undefined
try{taskStorage=window.localStorage}catch{/* In-memory tasks if storage is unavailable. */}
function playPortalPreview(){
  if(quiet.value||hidden.value)return
  clearScene();lastInput=performance.now()
  portalIcon.value=null;eventCue.value=APP_PORTAL.id;cueRun.value++
  act(APP_PORTAL.pose,APP_PORTAL.ms)
}
const target=ref<HTMLButtonElement>()
function trustFaceAllowed(){return !localRoleActive.value&&!hidden.value&&!windowTucked.value&&!weatherFullScreen.value&&!menu.value&&!dragging.value&&!grab.value&&!dock.value&&!occasionScene.value&&!theatre.value&&!demo.value&&!story.value&&!eventCue.value&&!weatherStage.performance.value&&!contextPlaying.value&&!keyPulse.value}
function trustAttendance(){return trustFaceAllowed()&&!windowMotion.value&&!windowEdgeCue.value}
function trustActive(){return trustAttendance()&&!quiet.value}
const trust=usePetTrust(native,panel,trustActive)
const trustShowcase=shallowRef<{key:keyof typeof trustPreviews;started:number;relationship:TrustVisual}>()
let trustPreviewTimer=0
function endTrustPreview(){
 window.clearTimeout(trustPreviewTimer)
 trustShowcase.value=undefined
}
watch([settingsSection,quiet,hidden],()=>endTrustPreview())
onUnmounted(endTrustPreview)
const trustTierScenes=[['wary','警惕 · 收肩'],['observing','观察 · 悬爪'],['accepted','接受 · 慢眨'],['close','亲近 · 递额头'],['attached','黏人 · 贴蹭']] as const
const trustRecoveryScenes=[['early','退避 · 收爪'],['middle','恢复中 · 偷看'],['late','恢复后 · 踩稳'],['repair','修复 · 探身'],['waiting','等待 · 放松']] as const
function previewTrust(key:keyof typeof trustPreviews){
 if(!panel.value||quiet.value||hidden.value)return
 clearScene();update()
 // These score-free frames are checked against TrustState::snapshot_at in Rust.
 const relationship={...trustPreviews[key],enabled:true} as TrustVisual
 trustShowcase.value={key,started:performance.now(),relationship}
 trustPreviewTimer=window.setTimeout(endTrustPreview,trustTouchDelay(relationship)+1600)
}

const careScene=shallowRef<{kind:'feed'|'play';id:number}>()
async function playTrustCare(value:unknown){
 if(value!=='feed'&&value!=='play'||!trustActive()||quiet.value)return
 const care=await trust.startCare(value)
 if(!care||!trustActive()||quiet.value)return
 const cue=theatreCues.find(x=>x.id===(care.kind==='feed'?'eatFish':'pounce'))
 if(cue){demonstrate(cue);careScene.value=care}
}
let trustPulseTimer=0
function updateTrust(){void trust.status();if(panel.value)send('trust-changed')}
const contactSide=ref(1)
function trustPointerDown(e:PointerEvent){
 const box=target.value?.getBoundingClientRect()
 if(box&&e.isPrimary&&e.button===0&&trustActive()&&!trustShowcase.value)
  contactSide.value=trustSide(e.clientX,box.left,box.width,contactSide.value)
 trust.begin(e,(box?.width??0)*.55)
 begin(e)
}
function trustPointerMove(e:PointerEvent){trust.move(e);travel(e)}
function trustPointerEnd(e:PointerEvent){trust.end(e,dragging.value);end(e)}
function trustHeart(){trust.pulse(typeof lastNativeIdle==='number'&&lastNativeIdle<300000,quiet.value,!trustAttendance())}
const {scale,offset,dragging,grab,cancelGrab,menu,begin,travel,end,resetPosition,ignoreClick,dock,dockShift,topLift,peekDock,leaveDock,recallDock,walkOutDock,dockExit,finishDockExit,idleRoam,playIdleRoam,stopIdleRoam}=usePetLayout(native,panel.value,target,error,()=>!localRoleActive.value)
const autoplay=ref(false),autoRunning=ref(false),partnerBusy=ref(false)
try{autoplay.value=localStorage.getItem('personal-pet:autoplay')==='true'}catch{}
watch(autoplay,value=>{try{localStorage.setItem('personal-pet:autoplay',String(value))}catch{}},{flush:'sync'})
const keyboard=ref(false),keyPulse=ref(false),nativeKeySerial=ref(0)
const keyboardPrivacy=ref(false),privacyPending=ref(false)
try{keyboardPrivacy.value=localStorage.getItem('personal-pet:mask-keycaps')==='true'}catch{}
function clearLiveKey(){practiceTap.value=undefined}
async function toggleKeyPrivacy(){
 if(privacyPending.value)return
 privacyPending.value=true
 const wanted=!keyboardPrivacy.value
 if(wanted){keyboardPrivacy.value=true;clearLiveKey()}
 try{
  keyboardPrivacy.value=native?await invoke<boolean>('keyboard_privacy_set',{enabled:wanted})===true:wanted
  if(keyboardPrivacy.value!==wanted){
   keyboardPrivacy.value=true
   keyboardWarning.value='隐私开关未同步；桌宠继续遮住键帽。'
  }
 }catch{
  keyboardPrivacy.value=true
  keyboardWarning.value='隐私设置未同步；桌宠继续遮住键帽。'
 }finally{
  try{localStorage.setItem('personal-pet:mask-keycaps',String(keyboardPrivacy.value))}catch{}
  clearLiveKey();privacyPending.value=false
 }
}
watch(keyboardPrivacy,clearLiveKey,{flush:'sync'})
const practiceTap=shallowRef<PracticeKey>()
const keyboardPending=ref(false),keyboardWarning=ref('')
const globalMouse=ref(false),mousePending=ref(false),mouseWarning=ref('')
const pointer=shallowRef<MouseBeat>()
let mouseTimer:ReturnType<typeof setTimeout>|undefined
function clearMouse(){
 if(mouseTimer!==undefined)clearTimeout(mouseTimer)
 mouseTimer=undefined
 pointer.value=undefined
}
function hideMouseWhenIdle(){
 mouseTimer=undefined
 const p=pointer.value
 if(!p||p.buttons)return
 const remaining=p.at+mousePropMs-performance.now()
 if(remaining>0)mouseTimer=setTimeout(hideMouseWhenIdle,remaining)
 else clearMouse()
}
function setMouseBeat(sample:MouseBeat){
 pointer.value=sample
 if(!sample.buttons&&mouseTimer===undefined)mouseTimer=setTimeout(hideMouseWhenIdle,mousePropMs)
}
function noteGlobalMouse(raw:unknown,t:number){
 if(!globalMouse.value||raw===null||raw===undefined)return
 if(hidden.value||quiet.value||dragging.value||grab.value||dock.value||windowTucked.value||
   weatherFullScreen.value||windowEdgeCue.value||windowMotion.value||cueBusy()||weatherStage.performance.value||!target.value){
  clearMouse();return
 }
 const next=globalMouseBeat(pointer.value,raw,t)
 if(next){
  lastInput=t
  if(pose.value==='sleep'||pose.value==='drowsy')act('wake',610)
  setMouseBeat(next)
 }
}
function noteMouse(e:PointerEvent){
 if(native&&!panel.value)return
 if(e.pointerType!=='mouse'||hidden.value||quiet.value||dragging.value||dock.value||windowTucked.value||windowMotion.value||!target.value)return
 const prev=pointer.value
 const releasing=e.type==='pointerup'
 if(releasing&&!prev)return
 if(!releasing&&e.target instanceof Element){
   if(panel.value&&!e.target.closest('.stage')||e.target.closest('.tools,[data-pet-menu]'))return
 }
 const now=performance.now()
 const buttons=e.buttons&3
 if(prev&&prev.buttons===buttons&&e.type==='pointermove'&&now-prev.at<(eco.value?48:15))return
 const b=target.value.getBoundingClientRect()
 const x=Number.isFinite(e.clientX)?2*(e.clientX-b.x)/Math.max(1,b.width)-1:0
 const y=Number.isFinite(e.clientY)?2*(e.clientY-b.y)/Math.max(1,b.height)-1:0
 setMouseBeat(mouseBeat(prev,x,y,buttons,now))
}
function leaveWindow(e:PointerEvent){
 if(e.pointerType==='mouse'&&!e.relatedTarget&&pointer.value?.buttons)clearMouse()
}
watch([hidden,quiet,dragging],([h,q,d])=>{if(h||q||d)clearMouse()})
let keyboardMouseListen:UnlistenFn|undefined
let keyPollTimer=0,keyPollEpoch=0,lastPulse=-Infinity,lastShortcut=-Infinity,lastNativeIdle:number|null=null
const ambientContext=createAmbientContextCue()
let ambientPollAt=0
const room=native?new BroadcastChannel('lancompanion-ui-v11'):null
let receiving=false,rotateTimer=0,showIndex=-1
function send(type:string,value?:unknown){
 if(!receiving)room?.postMessage({type,value})
}
function preferences(){
 send('prefs',{scale:scale.value,quiet:quiet.value,eco:eco.value,skin:kuroSkin.value,auto:autoplay.value,keyboard:keyboard.value,keyPrivacy:keyboardPrivacy.value,localRole:localRoleSelected.value})
}
function resize(n:number){scale.value=petScale(n)}
function toggleAuto(){menu.value=false;autoplay.value=!autoplay.value}
function rightClick(){if(dock.value){recallDock();return}if(!panel.value)menu.value=!menu.value}
function clickPet(e:MouseEvent){
 if(ignoreClick(e))return
 if(dock.value){lastInput=performance.now();update();walkOutDock();return}
 if(localRoleActive.value){
  if(quiet.value)return
  const waking=pose.value==='sleep'||pose.value==='drowsy'
  lastInput=performance.now()
  if(waking){act('wake',1400);return}
  localTapSerial.value++;localTap.value=true
  window.clearTimeout(localTapTimer)
  localTapTimer=window.setTimeout(()=>{localTap.value=false},1250)
  return
 }
 const relationship=trust.snapshot.value?.relationship
 const ordinary=pet.value?.id==='inkcat'&&!quiet.value&&
  !['sleep','drowsy','wake','hunt'].includes(pose.value)
 if(trust.tap(e.isTrusted,trustTouchDelay(relationship),ordinary||relationship?.phase!=='calm'?()=>{lastInput=performance.now()}:tap)){clearMouse();return}
 tap()
}
const pose=ref<Pose>('idle'), demo=ref(false), gaze=ref({x:0,y:0})
const line=ref(''), suggest=ref(false), draft=ref(''), active=ref('')
const labels={idle:'陪伴中',drowsy:'打瞌睡',sleep:'呼呼大睡',wake:'睡醒啦',notice:'好奇',recoil:'躲一下',focus:'专注中',pet:'开心贴贴',hunt:'捕猎预备',pounce:'小爪出击',type:'敲敲键盘',stretch:'伸个懒腰',wink:'眨一下眼',groom:'洗洗脸'}
const theatre=ref<TheatreCue>();
const expressions=theatreCues.filter(q=>expressionIds.some(id=>id===q.id));const stagedActions=theatreCues.filter(q=>!expressionIds.some(id=>id===q.id))
const cueRun=ref(0);const eventCue=ref<DemoEventId>()
const occasionScene=shallowRef<OccasionScene>();const occasionTouchedAt=ref<number>();const previewOccasionPhase=ref<OccasionPhase>('day');let occasionTimer=0;let liveOccasionTimer=0;let occasionRun=0
let liveTaskCue:TaskReminderCue|undefined
let failedOccasionKey='',failedTaskKey=''
let localTaskAction:{id:string;expires:number}|undefined
const story=ref<KuroStory>();const storyBeat=ref("");const storyQuestion=ref(false);const storyReply=ref("");let storyTimer=0
const quietPoses:Pose[]=['wink','groom','stretch']
const icons=[Globe,MousePointer2,Copy,ClipboardPaste,FileText,CheckCheck,TerminalSquare]
const localIcons={search:Search,download:Download,typing:Pencil,save:Save,thinking:Brain,'app-switch':Monitor,'task.running':LoaderCircle,'task.failed':TriangleAlert}
function demoLabel(id:DemoEventId){if(id==="click")return "点击链接";return events.find(e=>e.event===id)?.label??demoLabels[id as LocalDemoEvent]}
function demoIcon(id:DemoEventId){const i=events.findIndex(e=>e.event===id);return i>=0?icons[i]:localIcons[id as LocalDemoEvent]}
function chooseDemo(id:DemoEventId){
 if(panel.value)send('scene',id)
 const old=events.find(e=>e.event===id);if(old){simulate(old);return}
 clearScene();lastInput=performance.now()
 if(quiet.value){update();return}
 active.value=id;eventCue.value=id;cueRun.value++
 line.value=demoLines[id as LocalDemoEvent]
 const plan=demoEventPlans[id];act(plan.pose,plan.ms)
}
const weatherFullScreen=ref(!!document.fullscreenElement)
const updateWeatherFullScreen=()=>{weatherFullScreen.value=!!document.fullscreenElement;if(weatherFullScreen.value&&occasionScene.value){clearScene();update()}}
const weatherStage=useWeatherTheatre(
 liveWeather,
 computed(()=>quiet.value||hidden.value||weatherFullScreen.value||pet.value?.id!=='inkcat'),
 computed(()=>!!windowMotion.value||!!windowEdgeCue.value||!!occasionScene.value||!!grab.value||!!theatre.value||!!eventCue.value||demo.value||dragging.value||menu.value||partnerBusy.value||pose.value==='sleep'||pose.value==='type'),
 !native||!panel.value,
)
const localCue=computed(()=>localPreview.value??classifyLocalRoleCue({
 pose:localTap.value?'pet':pose.value,
 eventId:localTap.value?'tap':eventCue.value??occasionScene.value?.id??theatre.value?.id,
 weatherCode:weatherStage.performance.value?.code,
}))
function playWeather(code:number|string,night:boolean){
 if(quiet.value||hidden.value||pet.value?.id!=='inkcat')return
 clearScene();lastInput=performance.now();act('idle',1)
 weatherStage.playCode(code,night)
}
const sprite=computed(()=>portrait(pet.value,pose.value,gaze.value.x,gaze.value.y))
const desktopText=computed(()=>native?(idleSupported.value?'系统空闲计时':'窗口内计时'):'仅本页计时')
const bubble=computed(()=>{
  if (quiet.value || pose.value==='sleep'||autoRunning.value||menu.value) return ''
  if(weatherStage.performance.value)return weatherStage.performance.value.label
  if(line.value)return line.value
  if(trust.memoryNudge.value&&trustActive())return trust.memoryNudge.value.topic==='rest'?'要不要歇一小会儿？':'要不要陪我玩一会儿？'
  if(pose.value==='wake')return '回来啦！'
  if(pose.value==='drowsy')return '眼皮有点重了……'
  if(pose.value==='recoil')return '哎呀，太近啦。'
  if(pose.value==='notice')return '我在看你呢。'
  return ''
})
let haveSample=false
let lastInput=performance.now(),demoStart=0,expires=0,lastSample=-Infinity
let tick=0,networkPoll=0,epoch=0,gesture:Pose='idle',near=false
let ambientDue=performance.now()+18000, ambientIndex=0, lastHunt=-Infinity
let pointerHistory:CatPointerSample[]=[]
let unlisten:UnlistenFn|undefined
function neutral() {gaze.value={x:0,y:0};near=false;pointerHistory=[]}
function canRoam(){
  return native&&!panel.value&&!document.hidden&&!localRoleActive.value&&pet.value?.id==='inkcat'&&kuroSkin.value==='black'&&
    !hidden.value&&!quiet.value&&!eco.value&&!windowTucked.value&&!weatherFullScreen.value&&!dock.value&&
    !autoplay.value&&!autoRunning.value&&!contextPlaying.value&&!windowMotion.value&&!windowEdgeCue.value&&
    !keyPulse.value&&!pointer.value&&!trust.intent.value&&!trust.retreat.value&&!trust.touch.value&&
    !weatherStage.performance.value&&!cueBusy()&&!near&&gesture==='idle'&&
    performance.now()-lastInput<180000
}
const cat25Preview=shallowRef<Cat25Preview>()
let cat25Timer=0,cat25Direction:1|-1=1
function previewCat25(example:Cat25Example){
 if(!panel.value||quiet.value||hidden.value||kuroSkin.value!=='black')return
 clearScene();lastInput=performance.now()
 cat25Direction=cat25Direction===1?-1:1
 const preview={mode:example.mode,started:performance.now(),duration:example.ms,direction:cat25Direction}
 cat25Preview.value=preview
 cat25Timer=window.setTimeout(()=>{if(cat25Preview.value===preview)cat25Preview.value=undefined},example.ms+50)
}
watch(kuroSkin,()=>{window.clearTimeout(cat25Timer);cat25Preview.value=undefined})
function clearScene(){ window.clearTimeout(cat25Timer);cat25Preview.value=undefined;endTrustPreview();careScene.value=undefined;stopEdgeScene();if(occasionScene.value?.source==='preview'&&native&&panel.value)send('occasion-preview-stop');occasionScene.value=undefined;occasionTouchedAt.value=undefined;clearTimeout(occasionTimer);weatherStage.stop();if(native&&panel.value&&story.value)send('story-preview-stop');windowMotion.value=undefined;contextPlaying.value=false;keyPulse.value=false;practiceTap.value=undefined;autoRunning.value=false;theatre.value=undefined;eventCue.value=undefined;portalIcon.value=undefined;clearTimeout(storyTimer);story.value=undefined;storyBeat.value="";storyQuestion.value=false;storyReply.value="";
  line.value='';suggest.value=false;draft.value='';active.value=''
  gesture='idle';expires=0;demo.value=false;ambientDue=performance.now()+18000;neutral()
}
function update(){
  if(hidden.value)return
  clearTimeout(tick)
  const t=performance.now()
  if(demo.value&&t-demoStart>=7000) {clearScene();lastInput=t}
  if(expires && t>=expires) {
    expires=0;gesture='idle';line.value='';windowMotion.value=undefined;contextPlaying.value=false;keyPulse.value=false;practiceTap.value=undefined;autoRunning.value=false;theatre.value=undefined;eventCue.value=undefined;portalIcon.value=undefined;neutral()
    if(!suggest.value&&!draft.value)active.value=''
  }
  const idle=t-lastInput
  const ambient=!autoplay.value&&!story.value&&!demo.value&&!quiet.value&&!eco.value&&!active.value&&!near&&gesture==='idle'&&idle<180000&&!!pet.value?.actions.groom
  if(ambient && t>=ambientDue) {
    const index=ambientIndex++
    if(index%2===0&&canRoam()&&playIdleRoam(canRoam)){
      ambientDue=t+24000
    }else{
      gesture=quietPoses[index%quietPoses.length]
      expires=t+1100;ambientDue=t+24000
    }
  }
  pose.value=stateAt(idle,demo.value?t-demoStart:null,gesture)
  if (pose.value==='drowsy'||pose.value==='sleep'){neutral();draft.value='';suggest.value=false;active.value=''}
  const next=demo.value?demoStart+([2000,5000,7000].find(n=>t-demoStart<n)??7000)
    :expires||Math.min(lastInput+(idle<180000?180000:idle<480000?480000:86400000),ambient?ambientDue:Infinity)
  if (pose.value!=='sleep'||demo.value)tick=window.setTimeout(update,Math.max(1,next-t+1))
}
function act(action:Pose,ms:number){
  gesture=action;expires=performance.now()+ms;update()
}
function activity(){
  stopIdleRoam()
  if(hidden.value||demo.value)return
  haveSample=true
  const waking=['drowsy','sleep'].includes(pose.value)
  lastInput=performance.now()
  if(waking)act('wake',1400)
}
function quick(){
  const stop=demo.value
  if(panel.value)send('demo',!stop)
  clearScene();lastInput=performance.now()
  if(!stop){demoStart=lastInput;demo.value=true}
  update()
}
function tap(){
 if(occasionScene.value){
  if(touchOccasion()&&native&&panel.value)send('occasion-touch',occasionScene.value.id)
  return
 }
  const sleeping=['sleep','drowsy','wake'].includes(pose.value)
  const hunting=pose.value==='hunt'
  clearScene();lastInput=performance.now()
  act(sleeping?'wake':quiet.value?'idle':hunting?catPoseOr(pet.value?.actions,'pounce','notice'):catPoseOr(pet.value?.actions,'pet','notice'),1450)
}
function demonstrate(cue:TheatreCue,automatic=false){
  if(quiet.value||hidden.value)return
  if(!automatic){clearScene();lastInput=performance.now()}
  autoRunning.value=automatic
  theatre.value=cue;cueRun.value++
  showIndex=theatreCues.findIndex(q=>q.id===cue.id)
  if(automatic||panel.value)send(automatic?'automatic':'cue',cue.id)
  const action=cue.id==='doze'?'notice':catPoseOr(pet.value?.actions,cue.id as Pose,'notice')
  act(action,cue.ms)
}
function switchPet(id:string){clearScene();selected.value=id;lastInput=performance.now();update()}
function toggleQuiet(){quiet.value=!quiet.value;clearScene();lastInput=performance.now();update()}
function move(e:PointerEvent){
  noteMouse(e)
  if(native&&!panel.value&&!globalMouse.value)return
  activity()
  const t=performance.now()
  const blocked=dragging.value||!!dock.value||windowTucked.value||!!windowMotion.value||menu.value||hidden.value||quiet.value||demo.value||!!theatre.value||!!story.value||!!active.value||['wake','sleep','pet','hunt','pounce','type','stretch','wink','groom'].includes(pose.value)||!target.value
  if(e.pointerType==='touch'||t-lastSample<pointerInterval(near,eco.value,blocked))return
  lastSample=t
  const r=target.value!.getBoundingClientRect()
  const p=eyePose(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2,r.width*.87)
  near=p.action!=='idle'
  if (!near){pointerHistory=[];return}
  gaze.value={x:p.x,y:p.y}
  if(!eco.value&&pet.value?.actions.hunt){
    pointerHistory.push({x:e.clientX,y:e.clientY,t})
    if(pointerHistory.length>3)pointerHistory.shift()
    if(pointerHistory.length===3&&t-lastHunt>=4600&&assessCatPulse(pointerHistory[0],pointerHistory[1],pointerHistory[2],Math.hypot(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2))){
      lastHunt=t;pointerHistory=[];act('hunt',2100);return
    }
  }
  act(p.action,p.action==='recoil'?650:1200)
}
function simulate(row:typeof events[number]){
  const frame=makeEvent(row.source,row.event,row.category,row.event==='task.finished'?'success':undefined)
  clearScene();lastInput=performance.now()
  if(quiet.value){update();return}
  active.value=frame.event
  if(frame.event!=='click')line.value=pet.value.say[frame.event]?.[0]??row.line
  suggest.value=frame.event==='paste'
  eventCue.value=row.event; cueRun.value++
  const plan=demoEventPlans[row.event]; act(plan.pose,plan.ms)
}
function playOccasion(cue:OccasionCue, source:OccasionScene['source']){
 if(quiet.value||hidden.value||windowTucked.value||weatherFullScreen.value||dock.value)return false
 const frame=findOccasionFrame(cue.id,0,cue.phase,window.matchMedia('(prefers-reduced-motion: reduce)').matches)
 if(!frame||!Number.isFinite(frame.ms)||frame.ms<=0)return false
 clearScene()
 const scene={...cue,source,started:performance.now()} satisfies OccasionScene
 occasionScene.value=scene;cueRun.value++
 const title=kuroStories.find(x=>x.id===cue.id)?.title
 line.value=quietOccasion(cue.id)?'':title??''
 act('notice',frame.ms+180)
 occasionTimer=window.setTimeout(()=>{if(occasionScene.value===scene){clearScene();update()}},frame.ms+100)
 return true
}
watch([quiet,hidden,windowTucked],([q,h,tucked])=>{
 if(q||h||tucked){localTaskAction=undefined;if(occasionScene.value){clearScene();if(!h)update()}}
},{flush:'sync'})
function acknowledgeOccasion(scene:OccasionScene){
 if(scene.source==='preview'||scene!==occasionScene.value||quiet.value||hidden.value||windowTucked.value||weatherFullScreen.value)return
 try{
  if(scene.source==='live'&&!markOccasionShown(taskStorage,scene))failedOccasionKey=scene.key
  else if(taskStorage&&liveTaskCue?.key===scene.key)markTaskReminder(taskStorage,liveTaskCue,Date.now())
 }catch{clearScene();update()}
}
function checkLiveOccasions(){
 if(!native||panel.value||!pet.value||pet.value.id!=='inkcat'||!taskStorage)return
 if(hidden.value||quiet.value||weatherFullScreen.value||windowTucked.value||dock.value||cueBusy()||weatherStage.performance.value||keyPulse.value||contextPlaying.value||autoRunning.value)return
 try{
  let pendingTask:TaskReminderCue|undefined
  try{pendingTask=nextTaskReminder(taskStorage,Date.now())}catch{/* A damaged task store must not hide holiday or anniversary reminders. */}
  const task=pendingTask?.key===failedTaskKey?undefined:pendingTask
  if(task&&task.id!=='todo-soon'&&playOccasion(task,'task')){liveTaskCue=task;return}
  if(localTaskAction){
   const {id,expires}=localTaskAction;localTaskAction=undefined
   if(taskScenesEnabled(taskStorage)&&performance.now()<expires&&playOccasion({id,phase:'day',key:'task-change-'+(++occasionRun)},'task'))return
  }
  const due=nextOccasion(taskStorage,new Date(),{main:true})
  if(due&&due.key!==failedOccasionKey&&playOccasion(due,'live'))return
  if(task&&playOccasion(task,'task'))liveTaskCue=task
 }catch{/* Unreadable local reminders do not trigger anything. */}
}
function playLocalTaskAction(kind:unknown){
 const id=kind==='add'?'todo-created':kind==='complete'?'todo-done':kind==='snooze'?'todo-snoozed':undefined
 if(!id||quiet.value||hidden.value||windowTucked.value||weatherFullScreen.value)return
 localTaskAction={id,expires:performance.now()+25_000};checkLiveOccasions()
}
function onOccasionStorage(e:StorageEvent){
 if(!native||panel.value||![todayKey,occasionKey,taskScenePreference].includes(e.key??''))return
 if(occasionScene.value?.source==='task'&&!taskScenesEnabled(taskStorage)){clearScene();update()}
 checkLiveOccasions()
}
function touchOccasion(matching?:string){
 const scene=occasionScene.value
 if(!scene||matching&&matching!==scene.id||scene.phase!=='day'||occasionTouchedAt.value!==undefined)return false
 const now=performance.now(),age=now-scene.started
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
 if(scene.id==='anniversary-birthday'&&(reduced||age>=3050&&age<=5740)
  ||scene.id==='anniversary-memorial'&&!reduced&&age>=3700&&age<=5000){
  occasionTouchedAt.value=now;return true
 }
 return false
}
function receiveOccasionPreview(v:unknown){
 if(!v||typeof v!=='object')return
 const o=v as Partial<OccasionCue>
 if(typeof o.id!=='string'||!['day','7d','3d','1d'].includes(o.phase??'')||!kuroStories.some(i=>i.id===o.id))return
 playOccasion({id:o.id,phase:o.phase as OccasionPhase,key:'preview-'+(++occasionRun)},'preview')
}
function playStory(item:KuroStory){
 if(findOccasionFrame(item.id,0,item.group==='待办'?'day':previewOccasionPhase.value,false)){
  const phase=item.group==='待办'?'day':previewOccasionPhase.value
  if(playOccasion({id:item.id,phase,key:'preview-'+(++occasionRun)},'preview')&&native&&panel.value)send('occasion-preview',{id:item.id,phase})
  return
 }
 if(quiet.value)return
 clearScene();lastInput=performance.now();story.value=item
 if(native&&panel.value)send('story-preview',item.id)
 const pace=window.matchMedia('(prefers-reduced-motion: reduce)').matches?.58:1
 const step=(i:number)=>{
  if(story.value?.id!==item.id||quiet.value||hidden.value)return
  const row=item.steps[i]
  if(!row){
   if(native&&!panel.value){clearScene();update();return}
   storyQuestion.value=true;storyBeat.value='等你回答';line.value='';theatre.value=undefined;eventCue.value=undefined;portalIcon.value=undefined;act('idle',1);return
  }
  const next=storyFrame(row)
  eventCue.value=next.event;theatre.value=next.theatre;cueRun.value++;storyBeat.value=row.caption;line.value=row.caption
  const duration=Math.round(next.ms*pace)
  act(next.pose,duration+280)
  storyTimer=window.setTimeout(()=>step(i+1),duration)
 }
 step(0)
}
function replyStory(choice:StoryChoice){
 if(!storyQuestion.value)return
 const reply=choice.reply;clearScene();lastInput=performance.now()
 if(choice.id==='quiet'){storyReply.value=reply;update();return}
 const soft=['relax','break','verify','later'].includes(choice.id)
 const face=expressions.find(x=>x.id===(soft?'slowBlink':'curious'))!
 theatre.value=face;cueRun.value++;act('notice',face.ms)
 storyTimer=window.setTimeout(()=>{if(!quiet.value&&!hidden.value)storyReply.value=reply},soft?550:710)
}
function onLocalReading(cue:DemoEventId){clearScene();lastInput=performance.now();eventCue.value=cue;cueRun.value++;act(demoEventPlans[cue].pose,2000)}
function prepare(kind:string){
  eventCue.value=undefined
  draft.value=kind==='要点'?'请把以下材料整理成三个要点，并标出对应依据。':'请列出材料里的待办、负责人和截止时间，缺失项标为待确认。'
  line.value='草稿好了，等你决定怎么用。';suggest.value=false;act('focus',2800)
}
async function nativeCommand(action:string) {
  menu.value=false
  try {await invoke('window_control',{action})}catch {error.value='窗口操作未完成，请从托盘恢复。'}
}
async function setPanel(open:boolean){
  if(!native)return
  if(!open)send('busy',false)
  await nativeCommand(open?'open':'close')
}
function dismiss(e:PointerEvent){
 if(menu.value&&!(e.target as Element).closest('[data-pet-menu]'))menu.value=false
}
function escape(e:KeyboardEvent){
 if(e.code==='Escape'&&grab.value&&!editableTarget(e)){end();cancelGrab();e.preventDefault();return}
 if(!(menu.value||native&&panel.value)||editableTarget(e)||e.code!=='Escape')return
 if(menu.value)menu.value=false
 else if(native&&panel.value)void setPanel(false)
}
function editableTarget(e:KeyboardEvent){
  return e.composedPath().some(node=>node instanceof Element&&!!node.closest('input,select,textarea,[contenteditable],[role="textbox"],[role="searchbox"],[data-private]'))
}
function cueBusy(){
  return !!(demo.value||menu.value||dragging.value||grab.value||windowEdgeCue.value||active.value||story.value||occasionScene.value||partnerBusy.value
    ||theatre.value&&!autoRunning.value||eventCue.value&&!keyPulse.value&&!contextPlaying.value)
}
function playKeyCue(cue:FocusCue, fromNative=false, renderedKey?:PracticeKey) {
  if(!keyboard.value||quiet.value||hidden.value||cueBusy())return
  stopAutomatic()
  if(contextPlaying.value)clearScene()
  if(!keyPulse.value)neutral()
  lastInput=performance.now();keyPulse.value=true
  practiceTap.value=renderedKey
  if(cue==='typing'||renderedKey)nativeKeySerial.value=(nativeKeySerial.value+1)%1024
  if(fromNative&&cue==='copy')line.value='按下了复制快捷键。'
  if(fromNative&&cue==='paste')line.value='按下了粘贴快捷键。'
  if(eventCue.value!==cue||!fromNative)cueRun.value++
  eventCue.value=cue
  act(demoEventPlans[cue].pose,cue==='typing'?780:demoEventPlans[cue].ms)
}
async function toggleKeyboard(){
  if(!native){keyboard.value=!keyboard.value;return}
  if(!panel.value||keyboardPending.value)return
  keyboardPending.value=true;keyboardWarning.value=''
  const wanted=!keyboard.value
  try{
    if(wanted){
      const nativeMasked=await invoke<boolean>('keyboard_privacy_set',{enabled:keyboardPrivacy.value})
      if(nativeMasked!==keyboardPrivacy.value)throw Error('keycap privacy did not synchronize')
    }
    keyboard.value=await invoke<boolean>('keyboard_activity_set',{enabled:wanted})===true
    if(wanted&&!keyboard.value)keyboardWarning.value='无法启用全局键盘互动，请保持 Personal Pet 可见后重试。'
  }catch{keyboard.value=false;keyboardWarning.value='无法更新键盘互动。'}
  finally{keyboardPending.value=false}
}
async function toggleGlobalMouse(){
  if(!native||!panel.value||mousePending.value)return
  mousePending.value=true;mouseWarning.value=''
  const wanted=!globalMouse.value
  try{
    globalMouse.value=await invoke<boolean>('mouse_activity_set',{enabled:wanted})===true
    if(wanted&&!globalMouse.value)mouseWarning.value='无法开启全局鼠标互动，请让桌宠保持可见。'
  }catch{mouseWarning.value='暂时无法同步鼠标开关。'}
  finally{mousePending.value=false}
}
let inputFlagsEpoch=0
function acceptInputFlags(value:unknown){
  if(!Array.isArray(value)||value.length!==2||value.some(v=>typeof v!=='boolean'))return
  ++inputFlagsEpoch
  const displayStatus=!quiet.value&&(panel.value||!hidden.value)
  keyboard.value=value[0]===true&&displayStatus
  globalMouse.value=value[1]===true&&displayStatus
}
async function refreshInputFlags(){
  const id=++inputFlagsEpoch
  try{
    const flags=await Promise.all([invoke<boolean>('keyboard_activity_enabled'),invoke<boolean>('mouse_activity_enabled')])
    if(id===inputFlagsEpoch)acceptInputFlags(flags)
  }catch{/* Keep last confirmed state until the next read. */}
}
async function globalKeyboardPoll(id:number){
  if(id!==keyPollEpoch||!native||panel.value||hidden.value||quiet.value||(!keyboard.value&&!globalMouse.value))return
  try{
    const [result,mouse]=await Promise.all([
      keyboard.value?invoke<unknown>('keyboard_visual_take').catch(()=>null):null,
      globalMouse.value?invoke<unknown>('mouse_visual_take').catch(()=>null):null,
    ])
    if(id!==keyPollEpoch||hidden.value||quiet.value)return
    const t=performance.now()
    if(globalMouse.value)noteGlobalMouse(mouse,t)
    if(keyboard.value&&Array.isArray(result)&&result.length===3){
      const [count,shortcut,keycap]=result
      const key=globalKeycapScene(keycap,keyboardPrivacy.value)
      if(!keyboardPrivacy.value&&(shortcut==='copy'||shortcut==='paste')){
        if(!cueBusy()){lastShortcut=t;playKeyCue(shortcut,true,key)}
      }else if(key){
        playKeyCue('typing',true,key)
      }else if(!practiceTap.value&&typeof count==='number'&&Number.isInteger(count)&&count>0&&count<=8&&t-lastShortcut>=850){
        playKeyCue('typing',true)
      }
    }
  }catch{/* Unsupported/background-revoked platform remains non-interactive. */}
  if(id===keyPollEpoch&&!hidden.value&&!quiet.value&&(keyboard.value||globalMouse.value))keyPollTimer=window.setTimeout(()=>globalKeyboardPoll(id),eco.value?250:85)
}
function refreshGlobalKeyboardPoll(){
  clearTimeout(keyPollTimer);keyPollEpoch++
  if(native&&!panel.value&&(keyboard.value||globalMouse.value)&&!quiet.value&&!hidden.value)void globalKeyboardPoll(keyPollEpoch)
}
function stopPractice(){
 if(!practiceTap.value)return
 clearScene();update()
}
function rehearseKey(e:KeyboardEvent){
 if(!panel.value||hidden.value||quiet.value)return
 const key=practiceKey(e,e.currentTarget===document.activeElement&&e.target===e.currentTarget)
 if(!key)return
 e.preventDefault();e.stopPropagation()
 stopAutomatic()
 if(!keyPulse.value||eventCue.value!=='typing')clearScene()
 practiceTap.value=keyboardPrivacy.value?globalKeycapScene('*',true):key;keyPulse.value=true
 nativeKeySerial.value=(nativeKeySerial.value+1)%1024
 eventCue.value='typing';lastInput=performance.now();act('type',620)
}
function focusedKey(e:KeyboardEvent){
  if(native||(e.target as Element|null)?.closest?.('[data-key-practice]'))return
  const t=performance.now()
  const cue=focusCue(e,{enabled:keyboard.value,focused:document.hasFocus(),hidden:hidden.value,quiet:quiet.value,busy:cueBusy(),editable:editableTarget(e)},t,lastPulse)
  if(!cue)return
  lastPulse=t
  playKeyCue(cue)
  send('key-cue',cue)
}
const contextEnabled=ref(false),contextPending=ref(false),contextPlaying=ref(false)
const contextWarning=ref('')
const iconGrant=ref<[boolean,boolean]>([false,false]), iconPending=ref(false)
let iconListen:UnlistenFn|undefined
function acceptIcons(raw:unknown){
  const next:[boolean,boolean]=Array.isArray(raw)&&raw.length===2?[raw[0]===true,raw[1]===true]:[false,false]
  if(next[0]===iconGrant.value[0]&&next[1]===iconGrant.value[1])return
  iconGrant.value=next
  contextVersion++
  if(pendingForeground?.icon!==undefined)pendingForeground=undefined
  if(contextPlaying.value&&portalIcon.value!==undefined){clearScene();update()}
}
async function setIcon(index:0|1){
  if(!native||!panel.value||!contextEnabled.value||quiet.value||hidden.value||iconPending.value)return
  const desired:[boolean,boolean]=[...iconGrant.value]
  desired[index]=!desired[index]
  if(!desired[index])acceptIcons(desired)
  iconPending.value=true
  try{acceptIcons(await invoke('foreground_icons_set',{wechat:desired[0],codex:desired[1]}))}
  catch{acceptIcons([false,false]);contextWarning.value='图标授权未确认，请重新打开设置。'}
  finally{iconPending.value=false}
}
let contextListen:UnlistenFn|undefined,contextVersion=0,contextDue=0
type PendingForeground={seen:number;cue?:unknown;icon?:HTMLCanvasElement|null;window?:WindowCue}
let pendingForeground:PendingForeground|undefined
function acceptContext(enabled:boolean){
  if(enabled===contextEnabled.value)return
  contextVersion++
  pendingForeground=undefined
  contextDue=performance.now()+1750
  contextEnabled.value=enabled
  if(!enabled){if(!windowEdges.value)setWindowTucked(false);acceptIcons([false,false])}
  if(!enabled&&contextPlaying.value){clearScene();update()}
}
async function setContext(enabled:boolean){
  if(!native||enabled&&(!panel.value||quiet.value||hidden.value))return
  if(!enabled)acceptContext(false)
  contextPending.value=true;contextWarning.value=''
  try{
    const granted=await invoke<boolean>('context_set',{enabled})
    if(enabled&&(!granted||quiet.value||hidden.value)){
      if(granted)await invoke('context_set',{enabled:false})
      else contextWarning.value='请在前台设置窗口中重试。'
      acceptContext(false)
    }else acceptContext(granted)
  }catch{
    acceptContext(false);contextWarning.value='状态未同步，请退出 Personal Pet 后重试。'
  }finally{contextPending.value=false}
}
watch(quiet,on=>{if(on&&native&&panel.value)void setContext(false)},{flush:'sync'})
function stopEdgeScene(){
 window.clearTimeout(edgeSceneTimer);windowEdgeCue.value=undefined;parkedPerch=undefined
}
function edgeBlocked(event?:EdgeAction){
 const rest=event?.kind!=='top'&&event?.kind!=='notice'&&(pose.value==='sleep'||pose.value==='drowsy')
 return hidden.value||quiet.value||windowTucked.value||rest||!!dock.value||dragging.value||!!grab.value||!!menu.value||
  !!(occasionScene.value||story.value||theatre.value||demo.value||eventCue.value||weatherStage.performance.value||keyPulse.value||partnerBusy.value)
}
function playEdgeScene(event:EdgeAction,preview=false){
 if(!preview&&edgeBlocked(event)||quiet.value||hidden.value)return false
 const span=windowEdgeDurationMs(event)
 if(!span)return false
 window.clearTimeout(edgeSceneTimer)
 const scene={event,started:performance.now()}
 windowEdgeCue.value=scene
 if(!preview&&(event.kind==='top'||event.kind==='notice'&&(pose.value==='sleep'||pose.value==='drowsy'))){lastInput=scene.started;update()}
 if(event.kind==='top'&&!preview)return true
 edgeSceneTimer=window.setTimeout(()=>{
  if(windowEdgeCue.value!==scene)return
  windowEdgeCue.value=undefined
  const queued=parkedPerch;parkedPerch=undefined
  if(queued&&queued.until>performance.now())playEdgeScene(queued.event)
 },(event.kind==='top'?5200:span)+40)
 return true
}
function acceptWindowEdges(enabled:boolean){
 if(enabled===windowEdges.value)return
 edgeRun++;edgeNativeEpoch=-1;window.clearTimeout(edgePollTimer)
 windowEdges.value=enabled
 if(!enabled){stopEdgeScene();setWindowTucked(false)}
 else if(!panel.value)void pollWindowEdges(edgeRun)
}
async function setWindowEdges(on:boolean){
 if(!native||on&&(!panel.value||quiet.value||hidden.value)||windowEdgesBusy.value)return
 if(!on)acceptWindowEdges(false)
 windowEdgesBusy.value=true;windowEdgesError.value=''
 try{
  const granted=await invoke<boolean>('window_edges_set',{on})===true
  acceptWindowEdges(granted)
  if(on&&!granted)windowEdgesError.value='未能开启，请让桌宠保持可见，并在此窗口重试。'
 }catch{acceptWindowEdges(false);windowEdgesError.value='窗口互动状态未同步，请重新打开设置。'}
 finally{windowEdgesBusy.value=false}
}
async function pollWindowEdges(run:number){
 if(run!==edgeRun||!native||panel.value||!windowEdges.value||hidden.value||quiet.value)return
 let hot=false
 try{
  // When parked or dragging, the artwork is translated; do not call this window-relative contact source.
  const art=target.value?.querySelector('canvas.kuro-art')
  const canvas=art&&!dock.value&&!dragging.value?canvasFraction(art.getBoundingClientRect(),window.innerWidth,window.innerHeight):undefined
  const packet=decodeEdgeTick(await invoke<unknown>('window_edges_take',{canvas:canvas??[0,0,0,0]}))
  if(run!==edgeRun||!windowEdges.value||hidden.value||quiet.value)return
  if(packet&&packet.epoch>=edgeNativeEpoch){
   if(packet.epoch!==edgeNativeEpoch){edgeNativeEpoch=packet.epoch;stopEdgeScene()}
   hot=packet.hot
   const event=packet.event
   if(event?.kind==='fullscreen'){stopEdgeScene();setWindowTucked(true)}
   else if(event?.kind==='clear'){stopEdgeScene();setWindowTucked(false)}
   else if(event?.kind==='top'){
    parkedPerch=undefined
    const current=windowEdgeCue.value?.event
    if(current?.kind!=='top'||Math.abs((current.contact?.v??0)-(event.contact?.v??0))>.008){
     if(!edgeBlocked(event))playEdgeScene(event)
    }
   }else if(event&&(event.kind==='yield'||event.kind==='perch'||event.kind==='release'||event.kind==='notice')){
    if(event.kind==='release'){
     parkedPerch=undefined
     const before=windowEdgeCue.value
     if(before?.event.kind==='perch'&&!playEdgeScene({...event,contact:before.event.contact,fromAgeMs:performance.now()-before.started}))stopEdgeScene()
    }else if(event.kind==='perch'&&windowEdgeCue.value?.event.kind==='yield'){
     parkedPerch={event,until:performance.now()+1250}
    }else if(event.kind==='perch'&&edgeBlocked()){
     parkedPerch={event,until:performance.now()+800}
    }else if(!edgeBlocked(event)){
     if(contextPlaying.value||autoRunning.value){clearScene();update()}
     playEdgeScene(event)
    }
   }
  }else if(!packet&&windowEdgeCue.value?.event.kind==='top')stopEdgeScene()
  if(parkedPerch&&!windowEdgeCue.value){
   if(parkedPerch.until<=performance.now())parkedPerch=undefined
   else if(!edgeBlocked()){const pending=parkedPerch;parkedPerch=undefined;playEdgeScene(pending.event)}
  }
 }catch{if(run===edgeRun){stopEdgeScene();setWindowTucked(false)}}
 if(run===edgeRun&&windowEdges.value&&!hidden.value&&!quiet.value)edgePollTimer=window.setTimeout(()=>void pollWindowEdges(run),hot&&!eco.value?75:240)
}
function previewEdge(kind:'yield'|'perch'|'top'){
 clearScene();update()
 if(kind==='top'){lastInput=performance.now();update()}
 playEdgeScene({kind,side:'right',contact:kind==='top'?{u:184/360,v:.76}:{u:.71,v:.64},strength:'soft'},true)
}
watch([quiet,hidden,dragging,dock],([q,h,drag,parked])=>{
 if(q||h||drag||parked)stopEdgeScene()
},{flush:'sync'})
watch([quiet,hidden],([q,h])=>{
 if(!native||panel.value||!windowEdges.value)return
 edgeRun++;edgeNativeEpoch=-1;window.clearTimeout(edgePollTimer)
 if(q||h)void invoke('window_edges_suspend').catch(()=>{})
 else void pollWindowEdges(edgeRun)
},{flush:'sync'})
watch(pose,value=>{if(value==='sleep'||value==='drowsy')stopEdgeScene()},{flush:'sync'})
watch(dragging,active=>{if(active){clearScene();clearMouse();clearLiveKey();lastInput=performance.now()}},{flush:"sync"})
watch([hidden,quiet,windowTucked],([h,q,w])=>{if(h||q||w){end();cancelGrab();finishDockExit()}},{flush:'sync'})

function canSampleContext(){
  return native&&!panel.value&&contextEnabled.value&&!hidden.value&&!quiet.value
}
function canPlayContext(){
  return canSampleContext()&&!windowTucked.value&&!dock.value&&!keyPulse.value&&!weatherStage.performance.value&&!cueBusy()&&!contextPlaying.value&&!autoRunning.value&&pose.value==='idle'
}
watch(canSampleContext,ready=>{
  if(!ready){contextVersion++;pendingForeground=undefined;setWindowTucked(false)}
},{flush:'sync'})
watch([menu,dragging,partnerBusy],flags=>{
  if(contextPlaying.value&&flags.some(Boolean)){clearScene();update()}
},{flush:'sync'})
const canPlayWeatherNotice=computed(()=>native&&!panel.value&&!quiet.value&&!hidden.value&&!windowTucked.value&&!dock.value&&!cueBusy()&&!contextPlaying.value&&!autoRunning.value&&!keyPulse.value&&pose.value==='idle')
watch(canPlayWeatherNotice,safe=>{liveWeather.noticeEnabled.value=safe},{immediate:true,flush:'sync'})
watch(liveWeather.notice,next=>{
  if(!next)return
  const message=liveWeather.takeNotice()
  if(message&&canPlayWeatherNotice.value){line.value=message;act('notice',4200)}
})
function tryPlayForeground(now:number){
  const candidate=pendingForeground
  if(!candidate)return
  if(!pendingForegroundFresh(candidate.seen,now)){pendingForeground=undefined;return}
  if(!canPlayContext())return
  pendingForeground=undefined
  ambientContext.interrupt(now)
  if(candidate.icon!==undefined&&now-lastInput+APP_PORTAL.ms<180000){
    contextPlaying.value=true
    portalIcon.value=candidate.icon
    line.value='小猫捡到了一枚图标。'
    eventCue.value=APP_PORTAL.id;cueRun.value++
    ambientDue=Math.max(ambientDue,now+APP_PORTAL.ms+18000)
    act(APP_PORTAL.pose,APP_PORTAL.ms)
    return
  }
  if(candidate.window&&playWindow(candidate.window)){
    contextPlaying.value=true
    ambientDue=Math.max(ambientDue,now+windowDurationMs(candidate.window)+18000)
    return
  }
  const scene=foregroundScene(candidate.cue,demoEventPlans,{allowed:true,ageMs:0,idleMs:now-lastInput})
  if(!scene)return
  contextPlaying.value=true
  line.value=scene.line
  eventCue.value=scene.id;cueRun.value++
  ambientDue=Math.max(ambientDue,now+scene.ms+18000)
  act(scene.pose,scene.ms)
}
async function pollAmbientContext(){
  const t=performance.now()
  if(!canSampleContext()){ambientContext.reset();return}
  if(t<ambientPollAt)return
  ambientPollAt=t+contextInterval(eco.value)
  const version=contextVersion
  try{
    const current=await invoke<unknown>('context_current_cue')
    if(version!==contextVersion||!canSampleContext())return
    const now=performance.now()
    const cue=ambientContext.sample({now,idleMs:lastNativeIdle,cue:current,enabled:contextEnabled.value,
      hidden:hidden.value,quiet:quiet.value,busy:!canPlayContext()||!!pendingForeground,typing:keyPulse.value})
    const scene=foregroundScene(cue,demoEventPlans,{allowed:canPlayContext(),ageMs:0,idleMs:lastNativeIdle??Infinity})
    if(!scene)return
    if(typeof cue==='string'&&playWindow({window:'ambient',cue,side:null})){
      contextPlaying.value=true
      ambientDue=Math.max(ambientDue,now+21000)
      return
    }
    contextPlaying.value=true;eventCue.value=scene.id;cueRun.value++
    line.value='还在忙这个呀，我陪你一会儿。'
    ambientDue=Math.max(ambientDue,now+scene.ms+18000)
    act(scene.pose,scene.ms)
  }catch{ambientContext.reset()}
}
async function pollContext(){
  const now=performance.now()
  if(!canSampleContext())return
  if(now<contextDue){tryPlayForeground(now);return}
  const version=contextVersion
  contextDue=now+contextInterval(eco.value)
  try{
    let icon:HTMLCanvasElement|null|undefined
    if(iconGrant.value.some(Boolean)){
      let response:unknown=null
      try{response=await invoke<unknown>('foreground_icon')}catch{/* Optional icon path unavailable. */}
      const event=decodeForegroundIcon(response)
      if(event && iconGrant.value[event.app==='wechat'?0:1])icon=event.icon
    }
    const raw=await invoke<unknown>('context_cue')
    const event=parseWindowCue(raw)
    const cue=typeof raw==='string'?raw:raw&&typeof raw==='object'&&'cue' in raw?raw.cue:null
    const t=performance.now()
    if(version!==contextVersion||!canSampleContext())return
    if(t-now>=contextInterval(eco.value)){pendingForeground=undefined;return}
    if(event?.window==='fullscreen'){setWindowTucked(true);pendingForeground=undefined;return}
    if(event?.window==='clear'||cue==='context-clear'){
      setWindowTucked(false);pendingForeground=undefined
      if(contextPlaying.value){clearScene();update()}
      return
    }
    if(event)setWindowTucked(false)
    if(icon!==undefined)pendingForeground={seen:t,icon}
    else if(event&&windowDurationMs(event))pendingForeground={seen:t,cue,window:event}
    else if(foregroundScene(cue,demoEventPlans,{allowed:true,ageMs:0,idleMs:0}))pendingForeground={seen:t,cue}
    tryPlayForeground(t)
  }catch{await setContext(false)}
}
function endPulse(){if(keyPulse.value){clearScene();update()}}
watch(keyboard,enabled=>{
  if(native){refreshGlobalKeyboardPoll();if(!enabled){clearLiveKey();endPulse()}return}
  if(enabled)window.addEventListener('keydown',focusedKey,{passive:true})
  else{window.removeEventListener('keydown',focusedKey);endPulse();lastPulse=-Infinity}
})
watch(globalMouse,enabled=>{
  if(!enabled){clearMouse();pointerHistory=[];near=false;gaze.value={x:0,y:0}}
  if(native)refreshGlobalKeyboardPoll()
},{flush:'sync'})
watch([hidden,quiet],()=>{clearLiveKey();refreshGlobalKeyboardPoll()},{flush:'sync'})
watch(quiet,on=>{
  if(!on||!native)return
  const wasKeyboard=keyboard.value,wasMouse=globalMouse.value
  keyboard.value=false;globalMouse.value=false
  if(wasKeyboard)void invoke('keyboard_activity_set',{enabled:false}).catch(()=>{})
  if(wasMouse)void invoke('mouse_activity_set',{enabled:false}).catch(()=>{})
},{flush:'sync'})
// The compact window is the sole scheduler for the native pair. Never synthesize input.
const available=computed(()=>canRotate({
 enabled:autoplay.value,hidden:hidden.value,quiet:quiet.value,dragging:dragging.value,
 busy:!!(weatherStage.performance.value||menu.value||active.value||story.value||occasionScene.value||eventCue.value||theatre.value||demo.value||partnerBusy.value||pose.value!=='idle'),
 resting:pose.value==='sleep'||pose.value==='drowsy'
}))
function stopAutomatic(){
 if(autoRunning.value){clearScene();update()}
}
watch(available,ready=>{
 clearTimeout(rotateTimer)
 if(!ready||native&&panel.value)return
 rotateTimer=window.setTimeout(()=>{
  if(available.value)demonstrate(theatreCues[nextCue(showIndex,theatreCues.length)],true)
 },eco.value?10000:3200)
})
watch(autoplay,on=>{if(!on)stopAutomatic()})
watch([scale,kuroSkin,quiet,eco,autoplay,keyboard,keyboardPrivacy],preferences,{flush:'sync'})
watch([story,suggest,draft],()=>{
 if(panel.value)send('busy',!!(story.value||suggest.value||draft.value))
})
function attachRoom(){
 if(!room)return
 room.onmessage=({data})=>{
  if(!data||typeof data.type!=='string')return
  const v=data.value
  if(data.type==='ready'&&!panel.value){preferences();return}
  receiving=true
  try{
    if(data.type==='prefs'&&v){
      resize(v.scale);kuroSkin.value=receiveSkin(v.skin,kuroSkin.value)
      if(typeof v.localRole==='boolean')localRoleSelected.value=v.localRole
      eco.value=v.eco===true;autoplay.value=v.auto===true
      keyboardPrivacy.value=v.keyPrivacy===true
      if(quiet.value!==(v.quiet===true))toggleQuiet()
    }else if(native&&!panel.value&&data.type==='trust-care'){
      void playTrustCare(v)
    }else if(native&&!panel.value&&data.type==='trust-changed'){
      void trust.status()
    }else if(!panel.value&&data.type==='busy'){
      partnerBusy.value=v===true
      if(partnerBusy.value)stopAutomatic()
    }else if(native&&!panel.value&&data.type==='task-action'){
      playLocalTaskAction(v)
    }else if(native&&!panel.value&&data.type==='occasion-touch'&&occasionScene.value?.source==='preview'&&typeof v==='string'){
      touchOccasion(v)
    }else if(!panel.value&&data.type==='occasion-preview-stop'){
      if(occasionScene.value?.source==='preview'){clearScene();update()}
    }else if(!panel.value&&data.type==='occasion-preview'){
      if(!hidden.value&&!quiet.value)receiveOccasionPreview(v)
    }else if(!panel.value&&data.type==='story-preview-stop'){
      if(story.value){clearScene();update()}
    }else if(!hidden.value&&!quiet.value){
      if(!panel.value&&data.type==='story-preview'&&typeof v==='string'&&!windowTucked.value&&!dock.value){
        const item=kuroStories.find(x=>x.id===v)
        if(item)playStory(item)
      }else if(data.type==='key-cue'&&(v==='typing'||v==='copy'||v==='paste'||v==='thinking'))playKeyCue(v)
      else if(data.type==='automatic'&&panel.value&&available.value){
        const q=theatreCues.find(x=>x.id===v);if(q)demonstrate(q,true)
      }else if(!panel.value&&data.type==='cue'){
        const q=theatreCues.find(x=>x.id===v);if(q)demonstrate(q)
      }else if(!panel.value&&data.type==='scene'&&typeof v==='string'&&Object.hasOwn(demoEventPlans,v)){
        chooseDemo(v as DemoEventId)
        // Only the panel has an interactive suggestion, never block the desktop cat on it.
        suggest.value=false
      }else if(!panel.value&&data.type==='demo'&&demo.value!==v)quick()
    }
  }finally{receiving=false}
 }
 if(panel.value)send('ready')
}
function panelGone(){if(panel.value){send('busy',false);if(occasionScene.value?.source==='preview')send('occasion-preview-stop');if(story.value)send('story-preview-stop')}}
async function poll(id:number){
  if(hidden.value||!native||id!==epoch)return
  try {
    const ms=await invoke<number|null>('idle_ms')
    if(id!==epoch)return
    idleSupported.value=ms!==null
    lastNativeIdle=ms
    if(ms!==null&&!demo.value){
      const wake=['drowsy','sleep'].includes(pose.value)&&ms<180000
      lastInput=effectiveInput(performance.now(),ms,lastInput,haveSample)
      haveSample=true
      if(wake)act('wake',1400);else update()
    }
  }catch { idleSupported.value=false;lastNativeIdle=null }
  if(id===epoch&&native&&!panel.value&&!quiet.value){
    await refreshInputFlags()
  }
  if(id===epoch&&contextEnabled.value&&!panel.value){await pollContext();if(id===epoch)await pollAmbientContext()}
  if(id===epoch)networkPoll=window.setTimeout(()=>poll(id),eco.value?2500:1000)
}
function visibility(hide=document.hidden){
  epoch++;hidden.value=hide
  clearTimeout(tick);clearTimeout(networkPoll)
  if(hide){
    stopIdleRoam()
    ambientContext.reset();lastNativeIdle=null
    if(native&&!panel.value){++inputFlagsEpoch;keyboard.value=false;globalMouse.value=false}
    if(native&&!panel.value&&contextEnabled.value)void setContext(false)
    trust.clear();menu.value=false;end();clearScene();panelGone();return
  }
  if(native&&panel.value)void refreshInputFlags()
  lastInput=performance.now();lastSample=-Infinity;update();checkLiveOccasions();void poll(epoch)
}
function visibilityChanged(){visibility(document.hidden)}
watch([trustAttendance,()=>quiet.value],([present,silent],[was,muted])=>{
  if(was&&!present)trust.pauseAttendance()
  else if(present&&silent&&!muted)trust.pauseAttendance(true)
},{flush:"post"})
onMounted(async()=>{
  if(native)void readLocalRole()
  try {
    pets.value=await readPets()
    if (!pets.value.length)throw Error()
  }catch{error.value='没有可用的角色，请检查随包角色目录。';return}
  if(native&&!panel.value){
    unlisten=await listen<boolean>('companion-hidden',e=>visibility(e.payload))
    restoreInteractionListener=await listen<unknown>('companion-restore-interaction',()=>{
      recallDock();setWindowTucked(false);tuckedOverride=true
    })
  }
  if(native){
    try{edgeListen=await listen<boolean>('window-edges-enabled',e=>acceptWindowEdges(e.payload));acceptWindowEdges(await invoke<boolean>('window_edges_enabled')===true)}catch{acceptWindowEdges(false)}
    if(panel.value){
      void setupPassThrough()
      window.addEventListener('focus',setupPassThrough)
    }
    if(!panel.value)contextListen=await listen<boolean>('app-context-enabled',e=>acceptContext(e.payload))
    acceptContext(await invoke<boolean>('context_enabled'))
    try{
      keyboardMouseListen=await listen<[boolean,boolean]>('keyboard-mouse-enabled',e=>acceptInputFlags(e.payload))
      await refreshInputFlags()
      if(panel.value)window.addEventListener('focus',refreshInputFlags)
    }catch{keyboard.value=false;globalMouse.value=false}
    try{
      iconListen=await listen<unknown>('foreground-icons-enabled',e=>acceptIcons(e.payload))
      acceptIcons(await invoke<unknown>('foreground_icons_enabled'))
    }catch{acceptIcons([false,false])}
  }
  attachRoom()
  if(native){void trust.status();trustPulseTimer=window.setInterval(()=>{
    if(!panel.value)trustHeart()
    else if(!hidden.value)void trust.status()
  },30000)}
  if(native&&!panel.value){window.addEventListener('storage',onOccasionStorage);checkLiveOccasions();liveOccasionTimer=window.setInterval(checkLiveOccasions,15000)}
  window.addEventListener('pagehide',panelGone)
  window.addEventListener('pointerdown',dismiss,true)
  window.addEventListener('keydown',escape)
  visibilityChanged()
  window.addEventListener('pointermove',move,{passive:true})
  window.addEventListener('pointerdown',noteMouse,{passive:true})
  window.addEventListener('pointerup',noteMouse,{passive:true})
  window.addEventListener('pointercancel',clearMouse)
  window.addEventListener('blur',clearMouse)
  window.addEventListener('pointerout',leaveWindow,{passive:true})
  for(const event of ['pointerdown','keydown','wheel'])window.addEventListener(event,activity,{passive:true})
  document.addEventListener('visibilitychange',visibilityChanged)
 document.addEventListener('fullscreenchange',updateWeatherFullScreen)
})
onUnmounted(()=>{window.clearInterval(trustPulseTimer);trust.clear();edgeRun++;window.clearTimeout(edgePollTimer);stopEdgeScene();edgeListen?.();clearInterval(liveOccasionTimer);clearTimeout(occasionTimer);window.removeEventListener('storage',onOccasionStorage);
  localRoleEpoch++;window.clearTimeout(localTapTimer);window.clearTimeout(localPreviewTimer)
  if(localRole.value&&'close' in localRole.value.image)localRole.value.image.close()
  window.clearTimeout(coverFailsafe);++passThroughRead;window.removeEventListener('focus',setupPassThrough);clearLiveKey();visibility(true);unlisten?.();restoreInteractionListener?.();contextListen?.();keyboardMouseListen?.();window.removeEventListener('focus',refreshInputFlags);iconListen?.();window.removeEventListener('pointermove',move);window.removeEventListener('pointerdown',noteMouse);window.removeEventListener('pointerup',noteMouse)
  window.removeEventListener('pointercancel',clearMouse);window.removeEventListener('blur',clearMouse)
  window.removeEventListener('pointerout',leaveWindow);clearMouse()
  clearTimeout(rotateTimer);clearTimeout(keyPollTimer);keyPollEpoch++;room?.close()
  window.removeEventListener('pagehide',panelGone)
  window.removeEventListener('pointerdown',dismiss,true)
  window.removeEventListener('keydown',escape)
  window.removeEventListener('keydown',focusedKey)
  for(const event of ['pointerdown','keydown','wheel'])window.removeEventListener(event,activity)
  document.removeEventListener('visibilitychange',visibilityChanged)
 document.removeEventListener('fullscreenchange',updateWeatherFullScreen)
})
</script>

<template>
<div v-if="error" role="alert">{{error}}</div>
<main v-if="pet" :data-local-role="localRoleActive?'active':undefined" :data-role="pet.id" :data-context="contextEnabled" :data-context-playing="contextPlaying" :data-state="pose" :data-keyboard="keyboard" :data-scale="scale" :data-autoplay="autoplay" :class="{native,compact:!panel,hidden,quiet,eco,dragging,docked:!!dock,dockWalking:!!dockExit,windowTucked,'settings-shell':panel}" :data-active-settings="panel?settingsSection:undefined" :style="{'--accent':pet.accent,'--size':scale/100,'--top-lift':topLift+'px'}">
  <header v-if="panel" class="settings-header">
    <div class="brand" @pointerdown="native&&$event.button===0&&nativeCommand('drag')"><PawPrint :size="20"/><b>Personal Pet</b></div>
    <span class="mode">{{native?'桌面设置':'离线预览'}} · {{desktopText}}</span>
    <button v-if="native" type="button" title="收起设置" aria-label="收起设置" @click="setPanel(false)"><X/></button>
  </header>
  <div v-if="!panel" class="tools" :class="{belowPet:topLift>=16}">
    <button title="拖动桌宠" @pointerdown="begin" @pointermove="travel" @pointerup="end" @lostpointercapture="end"><GripHorizontal/></button>
    <button title="设置与演示" @click="setPanel(true)"><Settings2/></button>
    <button title="缩小" data-size-down @click="resize(scale-10)" :disabled="scale<=70"><Minus/></button>
    <button title="放大" data-size-up @click="resize(scale+10)" :disabled="scale>=160"><Plus/></button>
    <button title="隐藏到托盘" @click="nativeCommand('hide')"><X/></button>
  </div>
  <div v-if="menu&&!panel" class="pet-menu" data-pet-menu role="group" aria-label="桌宠菜单" @contextmenu.prevent="menu=false">
    <button @click="setPanel(true)" data-open-settings title="设置与演示"><Settings2/>设置</button>
    <button @click="toggleAuto" :aria-pressed="autoplay" :disabled="quiet"><component :is="autoplay?Pause:Play"/>{{autoplay?'暂停':'轮播'}}</button>
    <button @click="resetPosition" title="回到屏幕中央"><RotateCcw/>居中</button>
    <button @click="nativeCommand('hide')" title="隐藏到托盘"><Minus/>隐藏</button>
  </div>
  <div class="layout" :class="{'settings-layout':panel}">
    <SettingsNavigation v-if="panel" v-model="settingsSection"/>
    <section class="scene" :class="{'settings-preview':panel}" aria-label="伙伴互动">
      <div v-if="panel" class="caption"><b>{{displayedRoleName}}</b><span role="status">{{theatre?.label??(eventCue?demoEventPlans[eventCue].label:labels[pose])}}</span></div>
      <div class="stage">
        <div v-if="panel" class="terrain" aria-hidden="true">
          <svg viewBox="0 0 530 244" preserveAspectRatio="none">
            <path d="M0 111Q65 59 145 117T313 126Q436 75 530 103V244H0Z" fill="currentColor" opacity=".09"/>
            <path d="M0 133C131 106 157 195 277 157S443 125 530 159V244H0Z" fill="currentColor" opacity=".1"/>
            <path d="M0 169Q105 142 222 179T530 151V244H0Z" fill="currentColor" opacity=".13"/>
          </svg>
          <i v-for="n in 5" :key="n">✦</i>
        </div>
        <div class="float" :class="{liftedPet:topLift>=16}" aria-live="polite" aria-atomic="true"><span v-if="bubble" :key="bubble" id="bubble" :data-tone="weatherStage.performance.value?'weather':line?'message':'soft'">{{bubble}}</span></div>
        <button id="pet" :aria-label="'轻触'+displayedRoleName" ref="target" :style="{translate:(offset[0]+dockShift)+'px '+offset[1]+'px'}" @pointerenter="peekPetEdge" @pointerleave="leaveDock" @pointerdown="trustPointerDown" @pointermove="trustPointerMove" @pointerup="trustPointerEnd" @pointercancel="trustPointerEnd" @lostpointercapture="trustPointerEnd" @click="clickPet" @contextmenu.prevent="rightClick">
          <span v-if="pet.id!=='inkcat'&&!dock&&windowEdgeCue?.event.kind!=='top'" class="shadow"></span>
          <LocalRoleCanvas v-if="localRoleActive&&localRole" :pack="localRole" :cue="localCue" :serial="localTapSerial+cueRun" :paused="hidden||windowTucked" :quiet="quiet" :eco="eco" @error="pickLocalRole(false)"/>
          <KuroCanvas v-else-if="pet.id==='inkcat'" :pose="pose" :x="gaze.x" :y="gaze.y" :skin="kuroSkin" @skin-fallback="kuroSkin='black'" :paused="hidden" :quiet="quiet" :eco="eco" :cue="theatre?.id" :cue-run="cueRun" :event-cue="eventCue" :portal-icon="portalIcon" :wardrobe="weatherLayer" :weather-scene="weatherStage.performance.value" :window-cue="windowMotion" :physical-edge-cue="windowEdgeCue" :show-window-ledge="panel" :dock="dock" :dock-exit="dockExit" :cat25-preview="cat25Preview" :idle-roam="idleRoam" :key-active="keyPulse" :pointer="pointer" :grab="grab" :trust-snapshot="trustShowcase?.relationship??trust.snapshot.value?.relationship" :trust-intent="trust.intent.value" :trust-retreat="trust.retreat.value" :trust-touch="trustShowcase?{started:trustShowcase.started,delayMs:trustTouchDelay(trustShowcase.relationship)}:trust.touch.value" :trust-care="careScene" :trust-side="trustShowcase?1:contactSide" :trust-ledge="!panel&&!quiet&&trustFaceAllowed()" :trust-blocked="quiet||(!trustShowcase&&!trustActive())" @trust-receipt="trust.receipt" :occasion="occasionScene" :occasion-touched-at="occasionTouchedAt" @occasion-shown="acknowledgeOccasion" :practice-key="practiceTap" :native-typing="keyPulse&&eventCue==='typing'" :key-serial="nativeKeySerial"/><img v-else draggable="false" :src="sprite" :alt="pet.name+' · '+labels[pose]">
          <span v-if="pose==='sleep'&&!quiet&&!dock&&windowEdgeCue?.event.kind!=='top'" class="zz" aria-label="呼噜">z <sup>z</sup> <sup>Z</sup></span>
        </button>
      </div>
      <div v-if="panel" class="tip">{{demo?'困倦 → 熟睡 → 苏醒':quiet?'安静陪伴，不弹气泡':native?'桌宠仍在原位，当前为设置预览':'按住拖动，轻点摸头'}}</div>
    </section>
    <aside v-if="panel" class="settings-content">
      <section v-show="settingsSection==='today'" role="tabpanel" id="settings-panel-today" data-settings-panel="today" aria-labelledby="settings-tab-today" tabindex="0">
        <div class="settings-group"><CalendarWorkspace/></div>
        <div class="settings-group"><OccasionPanel :storage="taskStorage" /></div>
        <div class="settings-group"><TodayLocalPanel :muted="quiet||hidden" :desktop="native" :task-storage="taskStorage" :live-weather="liveWeather" @task-action="native&&panel&&send('task-action',$event)" /></div>
      </section>
      <section v-show="settingsSection==='pet'" role="tabpanel" id="settings-panel-pet" data-settings-panel="pet" aria-labelledby="settings-tab-pet" tabindex="0">
      <h2>桌宠</h2>
      <div class="settings-group">
      <h3 class="settings-group-title">尺寸</h3>
      <div class="size-row" aria-label="桌宠大小">
        <b>桌宠大小</b><button data-size-down title="缩小" @click="resize(scale-10)" :disabled="scale<=70"><Minus/></button>
        <output aria-live="polite">{{scale}}%</output>
        <button data-size-up title="放大" @click="resize(scale+10)" :disabled="scale>=160"><Plus/></button>
        <button data-size-reset @click="resize(100)">重置</button>
        <button v-if="!native" data-center @click="resetPosition">居中</button>
      </div>
      </div>
      <div v-if="pet.id==='inkcat'" class="settings-group">
      <h3 class="settings-group-title">KuroCat 皮肤</h3>
      <div v-if="pet.id==='inkcat'" class="settings kuro-skins" aria-label="KuroCat 官方皮肤"><button data-skin="black" :aria-pressed="kuroSkin==='black'" @click="pickLocalRole(false);kuroSkin='black'">原版黑猫</button><button data-skin="shorthair" :aria-pressed="kuroSkin==='shorthair'" @click="pickLocalRole(false);kuroSkin='shorthair'">原版短毛</button></div>
      <RolePackPicker v-if="pet.id==='inkcat'" :active="kuroSkin" :suspended="hidden" @apply="pickLocalRole(false);kuroSkin=$event"/>
      </div>
      <LocalRoleCard v-if="native&&pet.id==='inkcat'" :available="!!localRole" :selected="localRoleSelected" :name="localRole?.manifest.name" @select="pickLocalRole(true)" @restore="pickLocalRole(false)"/>
      <div v-if="localRoleActive" class="settings-group">
        <h3 class="settings-group-title">本机角色动作预览</h3>
        <div class="actions">
          <button v-for="[id,label] in localPreviews" :key="id" type="button" :disabled="quiet" :data-local-role-preview="id" :aria-pressed="localPreview===id" @click="previewLocalRole(id)">{{label}}</button>
        </div>
      </div>
      <div class="settings-group">
      <h3 class="settings-group-title">桌面行为</h3>
      <div class="settings">
        <button id="quiet" :aria-pressed="quiet" @click="toggleQuiet"><VolumeX/>安静模式<i/></button>
        <button id="eco" :aria-pressed="eco" @click="eco=!eco"><Leaf/>低功耗<i/></button>
      </div>
      <div v-if="native" class="focus-controls">
        <button id="mouse-passthrough" type="button" role="switch" :aria-checked="passThrough" :disabled="!passThroughReady||passThroughBusy" @click="togglePassThrough">
          <span>鼠标穿透</span><small>{{passThrough?'已开启':'已关闭'}}</small>
        </button>
        <p>开启后可以点到小猫背后的窗口；要重新拖动小猫，请在此关闭，或从系统托盘恢复互动。</p>
        <p v-if="passThroughError" role="alert">{{passThroughError}}</p>
      </div>
      </div>
      </section>
      <section v-show="settingsSection==='privacy'" role="tabpanel" id="settings-panel-privacy" data-settings-panel="privacy" aria-labelledby="settings-tab-privacy" tabindex="0">
      <h2>联动与隐私</h2>
      <div class="settings-group focus-controls">
        <h3 class="settings-group-title">键盘与键帽</h3>
        <button id="focus-keys" :aria-pressed="keyboard" :disabled="keyboardPending||quiet&&!keyboard" @click="toggleKeyboard">
          <span>{{native?'全局键盘互动':'按键互动（窗口内预览）'}}</span><small>{{keyboardPending?'更新中':keyboard?'本次已开':'默认关闭'}}</small>
        </button>
        <p v-if="native">全局互动开启后，桌面小猫显示刚按下的实体键帽，不读取输入法文字、不拦截按键，也不保存记录。输入密码或分享屏幕前请打开隐私模式。</p>
        <button id="keycap-privacy" type="button" role="switch" :aria-checked="keyboardPrivacy" :disabled="privacyPending" @click="toggleKeyPrivacy">
          <span>键帽隐私模式</span><small>{{keyboardPrivacy?'只显示 *':'显示对应键帽'}}</small>
        </button>
        <button v-if="native" id="global-mouse" :aria-pressed="globalMouse" :disabled="mousePending||quiet&&!globalMouse" @click="toggleGlobalMouse">
          <span>全局鼠标互动</span><small>{{mousePending?'更新中':globalMouse?'本次已开':'默认关闭'}}</small>
        </button>
        <p v-if="native">独立控制移动、左右键和滚轮演出。关闭不影响键帽、拖猫或窗体互动，不保存鼠标轨迹。</p>
        <p v-if="mouseWarning" role="status">{{mouseWarning}}</p>
        <p v-if="!native&&keyboard">离线预览只响应这个窗口，普通按键只表现节奏。</p>
        <div class="key-practice" data-key-practice tabindex="0" role="group" aria-label="键帽对照试键区" @keydown="rehearseKey" @blur="stopPractice">
          <b>键帽对照 · 点这里试键</b>
          <small>这里是试键区；开启全局互动后，不用留在此处。隐私模式开启时只显示 *。</small>
        </div>
        <p v-if="keyboardWarning" role="status">{{keyboardWarning}}</p>
      </div>
      <div v-if="native" class="focus-controls context-controls">
        <div class="settings-group">
        <h3 class="settings-group-title">前台应用</h3>
        <button id="app-context" :aria-pressed="contextEnabled" :disabled="contextPending||quiet&&!contextEnabled" @click="setContext(!contextEnabled)">
          <span>前台应用联动</span><small>{{contextPending?'更新中':contextEnabled?'本次已开 · 停止':quiet?'安静中 · 已关闭':'默认关闭 · 开启'}}</small>
        </button>
        <p>只在本机识别前台应用：浏览器、Office、微信／QQ、资源管理器、Codex、编辑器和 LanRAG。不读取标题、网页或输入。安静、隐藏或退出后关闭，再显示时可手动开启。</p>
        <p v-if="contextWarning" role="status">{{contextWarning}}</p>
        <button id="window-edges" :aria-pressed="windowEdges" :disabled="windowEdgesBusy||quiet&&!windowEdges" @click="setWindowEdges(!windowEdges)">
          <span>窗口与屏幕互动</span><small>{{windowEdgesBusy?'正在更新':windowEdges?(quiet||hidden?'已开启 · 暂停':'已开启'):'已关闭'}}</small>
        </button>
        <p v-if="windowEdgesError" role="alert">{{windowEdgesError}}</p>
        <p>只看同屏前台窗口的可见边缘，不读标题、画面或内容。</p>
        <TrustPanel :snapshot="trust.snapshot.value" :can-control="native&&panel&&!hidden" @changed="updateTrust" @care="send('trust-care',$event)" />
        <p v-if="trust.unavailable.value" role="status">本机亲近度暂不可用；小猫仍可正常使用。</p>
        <div v-if="contextEnabled" aria-label="原图标联动">
          <button :aria-pressed="iconGrant[0]" :disabled="iconPending" @click="setIcon(0)">微信原图标</button>
          <button :aria-pressed="iconGrant[1]" :disabled="iconPending" @click="setIcon(1)">Codex 原图标</button>
          <p>两项独立授权，默认关闭。只读取已授权前台应用的窗口图标，不读取窗口内容。</p>
        </div>
      </div>
      </div>
      <div v-if="!hidden" class="settings-group"><LocalReadPanel :disabled="quiet" @react="onLocalReading"/></div>
      </section>
      <section v-show="settingsSection==='theatre'" role="tabpanel" id="settings-panel-theatre" data-settings-panel="theatre" aria-labelledby="settings-tab-theatre" tabindex="0">
      <h2>动作与剧场</h2>
      <div class="settings-group"><WeatherTheatrePanel :muted="quiet||hidden" @play="playWeather"/></div>
      <div class="settings-group">
      <button id="quick" @click="quick">
        <component :is="demo?RotateCcw:MoonStar"/>{{demo?'停止演示':'演示入睡'}}<span>7 秒</span>
      </button>
      <p class="hint">静置 3 分钟打盹，8 分钟入睡</p>
      <div v-if="pet.actions.hunt" class="showroom" aria-label="猫咪动作预览">
        <h3>窗口互动预演</h3>
        <details class="settings-group">
          <summary>亲近度动作预演（不改变关系）</summary>
          <button v-for="[state,label] in trustTierScenes" :key="state" type="button" :data-trust-preview="state" :aria-pressed="trustShowcase?.key===state" :disabled="quiet" @click="previewTrust(state)">{{label}}</button>
          <button v-for="[state,label] in trustRecoveryScenes" :key="state" type="button" :data-trust-preview="state" :aria-pressed="trustShowcase?.key===state" :disabled="quiet" @click="previewTrust(state)">{{label}}</button>
        </details>
        <div v-if="kuroSkin==='black'" aria-label="2.5D 动作预演">
          <button v-for="example in cat25Examples" :key="example.mode" type="button" :data-cat25-preview="example.mode"
            :aria-pressed="cat25Preview?.mode===example.mode" :disabled="quiet" @click="previewCat25(example)">{{example.label}}</button>
        </div>
        <button type="button" data-edge-preview="yield" :disabled="quiet" @click="previewEdge('yield')">窗边让位</button>
        <button type="button" data-edge-preview="perch" :disabled="quiet" @click="previewEdge('perch')">窗沿探头</button>
        <button type="button" data-edge-preview="top" :disabled="quiet" @click="previewEdge('top')">窗顶趴伏</button>
        <h3>动作小剧场<button id="autoplay" :aria-pressed="autoplay" :disabled="quiet&&!autoplay" @click="toggleAuto"><component :is="autoplay?Pause:Play"/>{{autoplay?'暂停轮播':'自动轮播'}}</button></h3>
        <button v-for="cue in stagedActions" :key="cue.id" :data-pose-demo="cue.id" :title="cue.hint" :disabled="quiet" :aria-pressed="theatre?.id===cue.id" @click="demonstrate(cue)">{{cue.label}}</button>
        <div class="facial-actions" aria-label="细节表情">
          <h4>细节表情</h4>
          <button v-for="cue in expressions" :key="cue.id" :data-pose-demo="cue.id" :title="cue.hint" :disabled="quiet" :aria-pressed="theatre?.id===cue.id" @click="demonstrate(cue)">{{cue.label}}</button>
        </div>
        <p class="theatre-hint" aria-live="polite">{{theatre?.hint??(autoplay?(quiet?'安静模式暂停轮播':'按顺序轮播，手动互动优先。'):"点动作可重播。拖动猫可移动，轻点可摸摸头。")}}</p>
      </div>
      </div>
  <section class="events settings-group">
    <h2>情景<span>{{native?'本机联动 · 不保存历史':'离线预演 · 不读取其他应用'}}</span></h2>
    <div class="scene-origin">
      <b>{{native?'实际触发':'本页互动'}}</b>
      <p>{{native&&idleSupported?'系统空闲与恢复':'本窗口空闲与恢复'}} · {{keyboard?'按键互动已开启':'按键互动已关闭'}}</p>
      <p v-if="native">{{contextEnabled?'前台联动已开启 · 仅本次':'前台联动已关闭'}}：浏览器播网页卡片，Office 按应用播翻页、表格或投影，聊天软件和资源管理器各有对应动作。切换到前台不代表真的有输入、浏览或检索。</p>
    </div>
    <details class="story-drawer">
      <summary>窗口动作预览 <span>不访问你正在使用的应用</span></summary>
      <div class="actions"><button v-for="example in windowExamples" :key="example.label" :data-window-preview="example.event.window" type="button" :disabled="quiet" @click="previewWindow(example.event)">{{example.label}}</button></div>
    </details>
    <button data-app-portal-preview :disabled="quiet" @click="playPortalPreview">黑洞捞图标 · 预演</button>
    <h3 class="preview-heading">手动预演 <small>点按钮播放，不跟踪网页、复制粘贴或任务进度</small></h3>
    <div class="demo-board">
      <section v-for="group in demoGroups" :key="group.id" class="demo-group" :data-demo-group="group.id" :aria-labelledby="'demo-'+group.id">
        <div class="demo-group-title"><h3 :id="'demo-'+group.id">{{group.label}}</h3><span>{{group.hint}}</span></div>
        <div class="actions">
          <button v-for="id in group.events" :key="id" :data-event="id" :title="demoEventPlans[id].label" :aria-pressed="active===id" :disabled="quiet" @click="chooseDemo(id)">
            <component :is="demoIcon(id)"/>{{demoLabel(id)}}
          </button>
        </div>
      </section>
    </div>
    <details class="story-drawer" id="kuro-stories">
      <summary>情景小剧场 <span>{{kuroStories.length}} 个手动预演</span></summary>
<label class="occasion-preview-phase">节日／纪念日预演阶段 <select v-model="previewOccasionPhase"><option value="day">当天</option><option value="7d">提前 7 天</option><option value="3d">提前 3 天</option><option value="1d">提前 1 天</option></select></label>
      <div v-if="story" class="story-note" aria-live="polite">
        <p v-if="!storyQuestion" role="status" class="story-beat">{{storyBeat}}</p>
        <template v-else>
          <h3>{{story.question}}</h3>
          <div class="story-choices"><button v-for="choice in story.choices" :key="choice.id" :data-story-choice="choice.id" @click="replyStory(choice)">{{choice.label}}</button></div>
        </template>
      </div>
      <p v-else-if="storyReply" class="story-note story-reply" aria-live="polite">{{storyReply}}</p>
      <p v-else class="story-safe">手动预演不创建真实提醒。节日、纪念日和本地待办的桌面实况在「今日」启用；同步中、同步失败和外部变更仅供预演。生日蜡烛亮起时可轻触小猫吹灭。</p>
      <div class="story-board">
        <details v-for="group in storyGroups" :key="group" class="story-group" :open="group==='Codex'">
          <summary>{{group}} <small>{{kuroStories.filter(s=>s.group===group).length}}</small></summary>
          <div class="story-group-actions">
            <button v-for="item in kuroStories.filter(s=>s.group===group)" :key="item.id" :data-story="item.id" :disabled="quiet" :aria-pressed="story?.id===item.id||occasionScene?.source==='preview'&&occasionScene.id===item.id" @click="playStory(item)">{{item.title}}</button>
          </div>
        </details>
      </div>
    </details>
    <div v-if="suggest" class="callout">准备一份提问草稿？
      <button id="prepare" @click="prepare('要点')">整理成要点<ArrowUpRight/></button>
      <button @click="prepare('待办')">提取待办</button>
    </div>
    <div v-else-if="draft" class="callout"><span><b>LanRAG 草稿 · 未发送</b>　{{draft}}</span><button @click="clearScene();update()">收起</button></div>
    <p v-else><ShieldCheck/>{{quiet?'安静模式已开启，关闭后可手动预演。':'预演不读取剪贴板、文件内容或浏览记录，不会发送数据。'}}</p>
  </section>
      </section>
    </aside>
  </div>
</main>
</template>

<style scoped>
.key-practice{display:grid;gap:4px;margin-block:8px;padding:9px 11px;border:1px dashed var(--line,#b4c9c2);border-radius:8px;color:inherit}
.key-practice:focus{outline:2px solid var(--accent,#578b7b);outline-offset:2px}
.key-practice small{opacity:.78}
.occasion-preview-phase{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;margin:.65rem 0;color:var(--ink)}
.occasion-preview-phase select{min-width:6.5rem;color:inherit;background:var(--card,var(--paper));border:1px solid var(--line);border-radius:.4rem;padding:.3rem}
.story-group{min-width:0;border:1px solid var(--line);border-radius:8px;align-self:start}
.story-group summary{padding:7px 9px;cursor:pointer}
.story-group summary small{opacity:.68;margin-inline-start:4px}
.story-group-actions{padding:2px 8px 5px}
@media(max-width:880px){
 .settings-layout .scene{min-height:220px}
}
@media(max-width:700px){
 .settings-layout .scene{height:245px;min-height:0}
 .settings-layout .stage{min-height:155px}
 .settings-layout .scene #pet{max-width:200px;max-height:200px}
}
</style>

<style src="./settings-shell.css"></style>
