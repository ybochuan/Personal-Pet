import {nextTick,onMounted,onUnmounted,ref,watch,type Ref} from 'vue'
import {invoke} from '@tauri-apps/api/core'
import {clampEdgeDrag,dockIntent,dockLayout,dockOnDrop,edgeBox,readDock,type EdgeDock,type EdgeMonitor} from './edge-dock'
import {canDrag,clampPreview,dragTarget,petScale,savedPosition,type Point} from './companion-layout'

/** Only the compact WebView owns native geometry. A separate settings preview never writes it. */
export function usePetLayout(native:boolean, panel:boolean, target:Ref<HTMLButtonElement|undefined>, error:Ref<string>){
  const compact=native&&!panel
  const scale=ref(100),offset=ref<Point>([0,0]),dragging=ref(false),menu=ref(false)
  const positionKey=native?'lancompanion-compact-position':'lancompanion-preview-position'
  const key='personal-pet:edge-dock'
  const dock=ref<EdgeDock|null>(null),dockShift=ref(0)
  let at:Point|null=null,freeAt:Point|null=null,dpi=1,busy=false,disposed=false
  let monitors:EdgeMonitor[]=[], monitorVersion=0, monitorTimer=0
  type Placement={point:Point|null;save:boolean;dropFrom?:Point}
  let pending:Placement|undefined
  let anchor:{id:number;x:number;y:number;start:Point;dpi:number;last?:Point}|undefined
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
  function clearDock(){
    dock.value=null;dockShift.value=0;write(key,null)
    window.clearTimeout(monitorTimer);monitorTimer=0
  }
  function recallDock(){
    if(!dock.value)return
    clearDock();void place(freeAt)
  }
  function fitDock(move:boolean){
    if(!dock.value)return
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
  function peekDock(){dock.value=dockIntent(dock.value,'peek');fitDock(false)}
  function leaveDock(){dock.value=dockIntent(dock.value,'leave');fitDock(false)}
  // Serialize moves. Docking is decided from the final native rectangle,
  // never from a requested point, an intermediate drag, or a cancelled release.
  async function place(point:Point|null,save=true,dropFrom?:Point) {
    if(!compact)return
    pending={point,save,dropFrom}
    if(busy)return
    busy=true
    try{
      while(pending&&!disposed){
        const job:Placement=pending;pending=undefined
        const [x,y,multiplier]=await invoke<[number,number,number]>('compact_layout',{scale:scale.value,at:job.point})
        if(disposed)break
        at=[x,y];dpi=multiplier
        if(job.dropFrom&&!pending&&!anchor){
          const result=dockOnDrop(edgeBox(at,dpi,scale.value),monitors)
          if(result){
            rememberFree(job.dropFrom);dock.value=result;write(key,result);fitDock(true);scheduleTopologyCheck()
          }else rememberFree(at)
        }else if(job.save&&!pending)rememberFree(at)
      }
    }catch{
      if(dock.value)clearDock()
      error.value='位置暂未恢复，可在菜单选择「回到屏幕中央」。'
    }
    finally{busy=false}
  }
  function resetPosition(){
    menu.value=false
    if(compact){clearDock();void place(null);return}
    if(!native){offset.value=[0,0];write(positionKey,offset.value)}
  }
  function begin(e:PointerEvent){
    if(e.button!==0||!e.isPrimary||anchor||dock.value||native&&panel)return
    menu.value=false;preventTap=false
    const start=compact?at:offset.value
    if(!start)return
    anchor={id:e.pointerId,x:e.screenX,y:e.screenY,start,dpi:compact?dpi:1}
    if(compact)void refreshMonitors()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  function travel(e:PointerEvent){
    if(!anchor||e.pointerId!==anchor.id)return
    const dx=e.screenX-anchor.x,dy=e.screenY-anchor.y
    if(!dragging.value&&!canDrag(0,e.isPrimary,dx,dy))return
    dragging.value=true;preventTap=true
    const point=dragTarget(anchor.start,dx,dy,anchor.dpi)
    if(compact){anchor.last=clampEdgeDrag(point,monitors,scale.value);void place(anchor.last,false);return}
    offset.value=point;contain()
  }
  function end(e?:PointerEvent){
    if(!anchor||e&&anchor.id!==e.pointerId)return
    const released=anchor
    anchor=undefined
    if(dragging.value){
      if(compact){
        if(released.last)void place(released.last,true,e?.type==='pointerup'?released.start:undefined)
      } else write(positionKey,offset.value)
    }
    dragging.value=false
  }
  function ignoreClick(e:MouseEvent) {
    const skip=preventTap&&e.detail!==0
    preventTap=false
    return skip
  }
  watch(scale,n=>{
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
    disposed=true;window.clearTimeout(monitorTimer)
    window.removeEventListener('resize',contain);window.removeEventListener('resize',refreshMonitors)
  })
  return {scale,offset,dragging,menu,begin,travel,end,resetPosition,ignoreClick,dock,dockShift,peekDock,leaveDock,recallDock}
}