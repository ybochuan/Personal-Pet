import {nextTick,onMounted,onUnmounted,ref,watch,type Ref} from 'vue'
import {invoke} from '@tauri-apps/api/core'
import {clampEdgeDrag,dockIntent,dockLayout,dockOnDrop,edgeBox,flickLanding,readDock,type EdgeDock,type EdgeMonitor} from './edge-dock'
import {FLICK_MS,LAND_MS,releaseFlick,type GrabSample,type PetGrab} from './pet-grab'
import {canDrag,clampPreview,dragTarget,petScale,savedPosition,type Point} from './companion-layout'
import {idleRoamFrame,planIdleRoam,type IdleRoamFrame} from './idle-roam'

/** Only the compact WebView owns native geometry. A separate settings preview never writes it. */
export function usePetLayout(native:boolean, panel:boolean, target:Ref<HTMLButtonElement|undefined>, error:Ref<string>,allowDock=()=>true){
  const compact=native&&!panel
  const scale=ref(100),offset=ref<Point>([0,0]),dragging=ref(false),menu=ref(false)
  const positionKey=native?'lancompanion-compact-position':'lancompanion-preview-position'
  const key='personal-pet:edge-dock'
  const dock=ref<EdgeDock|null>(null),dockShift=ref(0),topLift=ref(0)
  const dockExit=ref<{progress:number;side:EdgeDock['side']}>()
  let exitFrame=0
  const idleRoam=ref<IdleRoamFrame>()
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  let roamFrame=0, roamDirection:1|-1=1
  let at:Point|null=null,freeAt:Point|null=null,dpi=1,busy=false,disposed=false
  const grab=ref<PetGrab>();let flightFrame=0,landTimer=0
  let monitors:EdgeMonitor[]=[], monitorVersion=0, monitorTimer=0
  type Placement={point:Point|null;save:boolean;dropFrom?:Point;roam?:boolean}
  let pending:Placement|undefined
  let anchor:{id:number;x:number;y:number;start:Point;dpi:number;last?:Point;points:GrabSample[];onCat:boolean}|undefined
  let preventTap=false
  function write(key:string,value:unknown){
    try{localStorage.setItem(key,JSON.stringify(value))}catch{ /* Private preview still works in memory. */ }
  }
  try{
    scale.value=petScale(JSON.parse(localStorage.getItem('lancompanion-size')??'100'))
    if(compact||!native)at=savedPosition(JSON.parse(localStorage.getItem(positionKey)??'null'))
    if(!native&&at)offset.value=at
    if(compact){freeAt=at;dock.value=readDock(JSON.parse(localStorage.getItem(key)??'null'))}
  }catch{}
  function contain(){
    const el=target.value
    if(native||!el?.parentElement)return
    const stage=el.parentElement
    offset.value=clampPreview(offset.value,[
      Math.floor((stage.clientWidth-el.offsetWidth*1.23)/2)-4,
      Math.floor((stage.clientHeight-el.offsetHeight*1.1)/2)-33
    ])
  }
  function rememberFree(point:Point){
    freeAt=point;write(positionKey,point)
  }
  function stopIdleRoam(){
    if(!idleRoam.value)return
    if(roamFrame)window.cancelAnimationFrame(roamFrame)
    roamFrame=0;idleRoam.value=undefined
    if(pending?.roam)pending=undefined
    if(at&&!disposed)rememberFree(at)
  }
  function playIdleRoam(allowed:()=>boolean){
    if(!compact||disposed||!at||anchor||busy||grab.value||dock.value||idleRoam.value||reduced.matches||!allowed())return false
    const route=planIdleRoam(at,monitors,scale.value,dpi,roamDirection)
    if(!route)return false
    const plan=route
    roamDirection=plan.direction===1?-1:1
    const start=performance.now()
    let sent=at[0], lastMove=-Infinity
    idleRoam.value=idleRoamFrame(plan,0)
    function step(now:number){
      roamFrame=0
      if(!idleRoam.value)return
      if(disposed||anchor||grab.value||dock.value||reduced.matches||!allowed()){stopIdleRoam();return}
      const frame=idleRoamFrame(plan,now-start,at?.[0])
      if(frame.at[0]!==sent&&(now-lastMove>=40||frame.stage==='look'||frame.stage==='done')){
        sent=frame.at[0];lastMove=now;void place(frame.at,false,undefined,true)
      }
      if(frame.stage==='done'){
        // On a slow native dispatcher, save only after the final request was confirmed.
        if(!busy){stopIdleRoam();return}
      }
      idleRoam.value=frame
      roamFrame=window.requestAnimationFrame(step)
    }
    roamFrame=window.requestAnimationFrame(step)
    return true
  }
  function clearDock(){
    if(exitFrame)window.cancelAnimationFrame(exitFrame)
    exitFrame=0;dockExit.value=undefined;dock.value=null;dockShift.value=0;write(key,null)
    window.clearTimeout(monitorTimer);monitorTimer=0
  }
  function recallDock(){
    cancelGrab()
    if(!dock.value)return
    clearDock();void place(freeAt)
  }
  function finishDockExit(){
    if(!dockExit.value)return
    clearDock()
    if(at)rememberFree(at)
  }
  function walkOutDock(){
    if(!dock.value||dockExit.value)return
    if(!at){recallDock();return}
    const from=dockShift.value,side=dock.value.side,started=performance.now()
    dockExit.value={side,progress:0}
    if(!from||window.matchMedia('(prefers-reduced-motion: reduce)').matches){finishDockExit();return}
    function step(now:number){
      exitFrame=0
      if(disposed||!dockExit.value)return
      const progress=Math.max(0,Math.min(1,(now-started)/880))
      if(progress>=1){finishDockExit();return}
      // Walk the artwork inside its existing window on the same screen. No
      // Win32 reposition loop and no jump back to an old monitor or location.
      const travel=progress*progress*(3-2*progress)
      dockShift.value=from*(1-travel)
      dockExit.value={side,progress}
      exitFrame=window.requestAnimationFrame(step)
    }
    exitFrame=window.requestAnimationFrame(step)
  }
  function fitDock(move:boolean){
    if(!dock.value||dockExit.value)return
    const fit=dockLayout(dock.value,monitors,scale.value)
    if(!fit){recallDock();return}
    dockShift.value=fit.shiftX
    const display=monitors.find(m=>m.bounds.x===dock.value?.screen[0]&&m.bounds.y===dock.value?.screen[1])
    if(move&&(!at||at[0]!==fit.at[0]||at[1]!==fit.at[1]||display?.dpi!==dpi))void place(fit.at,false)
  }
  async function refreshMonitors(){
    const serial=++monitorVersion
    try{
      const next=await invoke<EdgeMonitor[]>('edge_dock_monitors')
      if(disposed||serial!==monitorVersion)return
      monitors=Array.isArray(next)?next:[]
    }catch{
      if(disposed||serial!==monitorVersion)return
      monitors=[]
    }
    if(dock.value)fitDock(true)
  }
  function scheduleTopologyCheck(){
    window.clearTimeout(monitorTimer)
    if(dock.value&&!disposed)monitorTimer=window.setTimeout(async()=>{
      await refreshMonitors()
      scheduleTopologyCheck()
    },3500)
  }
  function peekDock(){if(dockExit.value)return;dock.value=dockIntent(dock.value,'peek');fitDock(false)}
  function leaveDock(){if(dockExit.value)return;dock.value=dockIntent(dock.value,'leave');fitDock(false)}
  // Serialize moves. Docking is decided from the final native rectangle,
  // never from a requested point, an intermediate drag, or a cancelled release.
  async function place(point:Point|null,save=true,dropFrom?:Point,roam=false) {
    if(!compact)return
    pending={point,save,dropFrom,roam}
    if(busy)return
    busy=true
    try{
      while(pending&&!disposed){
        const job:Placement=pending;pending=undefined
        const [x,y,multiplier,lift=0]=await invoke<[number,number,number,number?]>('compact_layout',{scale:scale.value,at:job.point})
        if(disposed)break
        at=[x,y];dpi=multiplier;topLift.value=lift
        if(job.dropFrom&&!pending&&!anchor){
          const result=dockOnDrop(edgeBox(at,dpi,scale.value),monitors,!allowDock())
          if(result){
            rememberFree(job.dropFrom);dock.value=result;write(key,result);fitDock(true);scheduleTopologyCheck()
          }else rememberFree(at)
        }else if((job.save||job.roam&&!idleRoam.value)&&!pending)rememberFree(at)
      }
    }catch{
      stopIdleRoam()
      if(dock.value)clearDock()
      error.value='位置暂未恢复，可在菜单选择「回到屏幕中央」。'
    }
    finally{busy=false}
  }
  function cancelGrab(){
    const inFlight=grab.value?.phase==='flick'||landTimer!==0
    if(flightFrame)window.cancelAnimationFrame(flightFrame)
    if(landTimer)window.clearTimeout(landTimer)
    flightFrame=landTimer=0;grab.value=undefined
    if(inFlight&&at&&!disposed)void place(at,true)
  }
  function landed(direction:number){
    grab.value={phase:'land',started:performance.now(),direction}
    landTimer=window.setTimeout(()=>{landTimer=0;grab.value=undefined},LAND_MS)
  }
  function fling(from:Point,to:{at:Point;dock:boolean},direction:number,recall:Point){
    const started=performance.now()
    const rest=()=>{landed(direction);void place(to.at,true,to.dock?recall:undefined)}
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){rest();return}
    grab.value={phase:'flick',started,direction}
    function advance(now:number){
      flightFrame=0
      if(disposed||grab.value?.phase!=='flick')return
      if(now-started<FLICK_MS){
        const t=Math.max(0,(now-started)/FLICK_MS)
        const ease=1-(1-t)**2
        void place([Math.round(from[0]+(to.at[0]-from[0])*ease),from[1]],false)
        flightFrame=window.requestAnimationFrame(advance)
      }else{
        void place(to.at,false)
        grab.value={phase:'land',started:now,direction}
        const touchdown=now
        landTimer=window.setTimeout(()=>{
          landTimer=0
          if(grab.value?.started!==touchdown)return
          void place(to.at,true,to.dock?recall:undefined)
          grab.value=undefined
        },LAND_MS)
      }
    }
    flightFrame=window.requestAnimationFrame(advance)
  }
  function resetPosition(){
    stopIdleRoam()
    cancelGrab()
    menu.value=false
    if(compact){clearDock();void place(null);return}
    if(!native){offset.value=[0,0];write(positionKey,offset.value)}
  }
  function begin(e:PointerEvent){
    if(e.button!==0||!e.isPrimary||anchor||dock.value||native&&panel)return
    stopIdleRoam();cancelGrab();menu.value=false;preventTap=false
    const start=compact?at:offset.value
    if(!start)return
    anchor={id:e.pointerId,x:e.screenX,y:e.screenY,start,dpi:compact?dpi:1,points:[],onCat:allowDock()&&e.currentTarget===target.value}
    if(compact)void refreshMonitors()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  function travel(e:PointerEvent){
    if(!anchor||e.pointerId!==anchor.id)return
    const dx=e.screenX-anchor.x,dy=e.screenY-anchor.y
    if(!dragging.value&&!canDrag(0,e.isPrimary,dx,dy))return
    const now=performance.now()
    if(anchor.onCat){
      if(!dragging.value)grab.value={phase:'held',started:now,direction:dx<0?-1:1}
      const record=anchor.points
      if(!record.length||record.at(-1)!.x!==e.screenX||record.at(-1)!.y!==e.screenY){
        record.push({x:e.screenX,y:e.screenY,at:now})
        if(record.length>12)record.shift()
      }
    }
    dragging.value=true;preventTap=true
    const point=dragTarget(anchor.start,dx,dy,anchor.dpi)
    if(compact){anchor.last=clampEdgeDrag(point,monitors,scale.value);void place(anchor.last,false);return}
    offset.value=point;contain()
  }
  function end(e?:PointerEvent){
    if(!anchor||e&&anchor.id!==e.pointerId)return
    const released=anchor
    anchor=undefined
    const wasDragging=dragging.value
    dragging.value=false
    if(!wasDragging)return
    const held=grab.value
    grab.value=undefined
    const releasedNormally=e?.type==='pointerup'
    if(compact&&released.last){
      const start=released.last
      const last=Number.isFinite(e?.screenX)&&released.points.at(-1)
      const synchronized=last&&Math.hypot(e!.screenX-last.x,e!.screenY-last.y)<=20
      const speed=releasedNormally&&e?.isTrusted&&synchronized?releaseFlick(released.points,performance.now()):0
      const landing=speed?flickLanding(start,speed,monitors,scale.value,dpi):null
      if(landing&&landing.at[0]!==start[0]){
        fling(start,landing,speed,released.start)
        return
      }
      void place(start,true,releasedNormally?released.start:undefined)
    }else if(!compact)write(positionKey,offset.value)
    if(held&&releasedNormally&&!dock.value)landed(held.direction)
  }
  function ignoreClick(e:MouseEvent) {
    const skip=preventTap&&e.detail!==0
    preventTap=false
    return skip
  }
  watch(scale,n=>{
    stopIdleRoam()
    if(dockExit.value)finishDockExit()
    write('lancompanion-size',n)
    if(compact){
      if(dock.value){fitDock(false);const fit=dock.value&&dockLayout(dock.value,monitors,n);if(fit)void place(fit.at,false)}
      else void place(at)
    }
    if(!native)void nextTick(contain)
  })
  onMounted(async()=>{
    if(compact){
      if(dock.value){at=null;await refreshMonitors()}
      else {void place(at);void refreshMonitors()}
      if(dock.value)scheduleTopologyCheck()
      window.addEventListener('resize',refreshMonitors)
    }
    if(!native)window.addEventListener('resize',contain)
  })
  watch(target,()=>void nextTick(contain))
  onUnmounted(()=>{
    stopIdleRoam();disposed=true;cancelGrab();window.clearTimeout(monitorTimer);if(exitFrame)window.cancelAnimationFrame(exitFrame)
    window.removeEventListener('resize',contain);window.removeEventListener('resize',refreshMonitors)
  })
  return {scale,offset,dragging,grab,cancelGrab,menu,begin,travel,end,resetPosition,ignoreClick,dock,dockShift,topLift,peekDock,leaveDock,recallDock,walkOutDock,dockExit,finishDockExit,idleRoam,playIdleRoam,stopIdleRoam}
}
