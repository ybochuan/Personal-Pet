import {nextTick,onMounted,onUnmounted,ref,watch,type Ref} from 'vue'
import {invoke} from '@tauri-apps/api/core'
import {canDrag,clampPreview,dragTarget,petScale,savedPosition,type Point} from './companion-layout'

/** Only the compact WebView owns native geometry. A separate settings preview never writes it. */
export function usePetLayout(native:boolean, panel:boolean, target:Ref<HTMLButtonElement|undefined>, error:Ref<string>){
  const compact=native&&!panel
  const scale=ref(100),offset=ref<Point>([0,0]),dragging=ref(false),menu=ref(false)
  const positionKey=native?'lancompanion-compact-position':'lancompanion-preview-position'
  let at:Point|null=null, dpi=1, busy=false, disposed=false
  let pending:{point:Point|null,save:boolean}|undefined
  let anchor:{id:number,x:number,y:number,start:Point,dpi:number}|undefined
  let preventTap=false
  function write(key:string,value:unknown){
    try{localStorage.setItem(key,JSON.stringify(value))}catch{ /* Private preview still works in memory. */ }
  }
  try{
    scale.value=petScale(JSON.parse(localStorage.getItem('lancompanion-size')??'100'))
    if(compact||!native)at=savedPosition(JSON.parse(localStorage.getItem(positionKey)??'null'))
    if(!native&&at)offset.value=at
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
  // Serialize moves and replace intermediate positions; persist only the final placement.
  async function place(point:Point|null,save=true) {
    if(!compact)return
    pending={point,save}
    if(busy)return
    busy=true
    try{
      while(pending&&!disposed){
        const job:{point:Point|null,save:boolean}=pending;pending=undefined
        const [x,y,multiplier]=await invoke<[number,number,number]>('compact_layout',{scale:scale.value,at:job.point})
        at=[x,y];dpi=multiplier
        if(job.save||saveOnArrival){write(positionKey,at);saveOnArrival=false}
      }
    }catch{error.value='位置暂未恢复，可在菜单选择「回到屏幕中央」。'}
    finally{busy=false}
  }
  function resetPosition(){
    menu.value=false
    if(compact){void place(null);return}
    if(!native){offset.value=[0,0];write(positionKey,offset.value)}
  }
  function begin(e:PointerEvent){
    if(e.button!==0||!e.isPrimary||anchor||native&&panel)return
    menu.value=false;preventTap=false
    const start=compact?at:offset.value
    if(!start)return
    anchor={id:e.pointerId,x:e.screenX,y:e.screenY,start,dpi:compact?dpi:1}
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  function travel(e:PointerEvent){
    if(!anchor||e.pointerId!==anchor.id)return
    const dx=e.screenX-anchor.x,dy=e.screenY-anchor.y
    if(!dragging.value&&!canDrag(0,e.isPrimary,dx,dy))return
    dragging.value=true;preventTap=true
    const point=dragTarget(anchor.start,dx,dy,anchor.dpi)
    if(compact){void place(point,false);return}
    offset.value=point;contain()
  }
  function end(e?:PointerEvent){
    if(!anchor||e&&anchor.id!==e.pointerId)return
    if(dragging.value){
      if(compact){
        if(pending)pending.save=true
        else if(busy)saveOnArrival=true
        else if(at)write(positionKey,at)
      } else write(positionKey,offset.value)
    }
    dragging.value=false;anchor=undefined
  }
  function ignoreClick(e:MouseEvent) {
    const skip=preventTap&&e.detail!==0
    preventTap=false
    return skip
  }
  let saveOnArrival=false
  watch(scale,n=>{
    write('lancompanion-size',n)
    if(compact)void place(at)
    if(!native)void nextTick(contain)
  })
  onMounted(()=>{
    if(compact)void place(at)
    if(!native)window.addEventListener('resize',contain)
  })
  watch(target,()=>void nextTick(contain))
  onUnmounted(()=>{disposed=true;window.removeEventListener('resize',contain)})
  return {scale,offset,dragging,menu,begin,travel,end,resetPosition,ignoreClick}
}