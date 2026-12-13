import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import * as vue from 'vue'
import * as geometry from '../src/edge-dock.ts'
import * as layout from '../src/companion-layout.ts'

const screens=[{bounds:{x:0,y:0,w:1440,h:900},work:{x:0,y:0,w:1440,h:860},dpi:1}]
function harness(native=true,panel=false,reduced=false){
 let time=0,serial=0;const frames=new Map()
 const store=new Map([['lancompanion-compact-position','[440,280]']])
 const calls=[]
 let mounted,unmounted
 const src=readFileSync(new URL('../src/use-pet-layout.ts',import.meta.url),'utf8')
 const code=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const modules={
  vue:{...vue,onMounted:f=>{mounted=f},onUnmounted:f=>{unmounted=f}},
  '@tauri-apps/api/core':{invoke:async(cmd,args)=>{
   calls.push([cmd,args])
   if(cmd==='edge_dock_monitors')return screens
   if(cmd==='compact_layout'){const [x,y]=args.at??[440,280];return [x,y,1,Math.max(0,-y)]}
   throw Error(cmd)
  }},
  './edge-dock':geometry,'./companion-layout':layout,
 }
 const module={}
 new Function('require','exports','localStorage','window','performance',code)(id=>modules[id],module,{
  getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)
 },{addEventListener(){},removeEventListener(){},setTimeout(){return 0},clearTimeout(){},matchMedia(){return {matches:reduced}},requestAnimationFrame(fn){frames.set(++serial,fn);return serial},cancelAnimationFrame(id){frames.delete(id)}},{now:()=>time})
 const scope=vue.effectScope()
 const pet=scope.run(()=>module.usePetLayout(native,panel,vue.ref(),vue.ref('')))
 const tick=async()=>{for(let n=0;n<10;n++)await vue.nextTick()}
 const point=(type,x,y)=>({type,button:0,isPrimary:true,pointerId:7,screenX:x,screenY:y,currentTarget:{setPointerCapture(){}}})
 const raf=t=>{time=t;for(const [id,callback] of [...frames]){frames.delete(id);callback(t)}}
 return {pet,calls,store,tick,point,raf,start:async()=>{await mounted();await tick()},stop(){unmounted();scope.stop()}}
}
test('manual edge drop parks and tray recall returns pre-drag free position',async()=>{
 const h=harness(); await h.start()
 try{
  h.pet.begin(h.point('pointerdown',600,360))
  h.pet.travel(h.point('pointermove',100,360))
  h.pet.end(h.point('pointerup',100,360));await h.tick()
  assert.equal(h.pet.dock.value.side,'left')
  assert.ok(h.pet.dockShift.value<0)
  assert.equal(h.store.get('lancompanion-compact-position'),'[440,280]')
  const previous=h.pet.dockShift.value
  h.pet.peekDock();assert.equal(h.pet.dock.value.phase,'peek');assert.equal(h.pet.dockShift.value,previous)
  h.pet.leaveDock();assert.equal(h.pet.dockShift.value,previous)
  h.pet.recallDock();await h.tick()
  assert.equal(h.pet.dock.value,null)
  assert.deepEqual(h.calls.at(-1),['compact_layout',{scale:100,at:[440,280]}])
 }finally{h.stop()}
})
test('cancelled drags do not park, settings never query or move desktop geometry',async()=>{
 const h=harness();await h.start()
 try{
  h.pet.begin(h.point('pointerdown',600,360));h.pet.travel(h.point('pointermove',160,360))
  h.pet.end(h.point('pointercancel',160,360));await h.tick()
  assert.equal(h.pet.dock.value,null)
 }finally{h.stop()}
 const settings=harness(true,true);await settings.start()
 try{assert.deepEqual(settings.calls,[])}finally{settings.stop()}
})

test('click release walks inward from either side without moving the native window or jumping to old position',async()=>{
 for(const side of ['left','right']){
  const h=harness();await h.start()
  try{
   const projected=side==='left'?100:1800
   h.pet.begin(h.point('pointerdown',600,360));h.pet.travel(h.point('pointermove',projected,360))
   h.pet.end(h.point('pointerup',projected,360));await h.tick()
   assert.equal(h.pet.dock.value?.side,side)
   const origin=h.pet.dockShift.value,nativeCalls=h.calls.length
   h.pet.walkOutDock();assert.equal(h.pet.dockShift.value,origin)
   assert.equal(h.pet.dockExit.value.progress,0)
   h.raf(260);const first=h.pet.dockShift.value
   assert.ok(Math.abs(first)<Math.abs(origin)&&Math.abs(first)>0)
   h.pet.peekDock();h.pet.leaveDock();h.pet.walkOutDock();assert.equal(h.pet.dockShift.value,first)
   h.raf(650);assert.ok(Math.abs(h.pet.dockShift.value)<Math.abs(first))
   h.raf(879);assert.ok(Math.abs(h.pet.dockShift.value)<.05)
   h.raf(880);assert.equal(h.pet.dockShift.value,0)
   assert.equal(h.pet.dock.value,null);assert.equal(h.pet.dockExit.value,undefined)
   assert.equal(h.calls.length,nativeCalls)
   assert.deepEqual(JSON.parse(h.store.get('lancompanion-compact-position')),side==='left'?[0,280]:[1208,280])
  }finally{h.stop()}
 }
})
test('reduced motion and interruption finish safely in the current native window',async()=>{
 for(const reduced of [true,false]){
  const h=harness(true,false,reduced);await h.start()
  try{
   h.pet.begin(h.point('pointerdown',600,360));h.pet.travel(h.point('pointermove',100,360))
   h.pet.end(h.point('pointerup',100,360));await h.tick()
   const nativeCalls=h.calls.length
   h.pet.walkOutDock()
   if(!reduced){h.raf(280);h.pet.finishDockExit()}
   h.raf(890)
   assert.equal(h.pet.dock.value,null);assert.equal(h.pet.dockShift.value,0)
   assert.equal(h.calls.length,nativeCalls)
  }finally{h.stop()}
 }
})

test('top padding becomes a reversible visual lift and the drag stores its final position',async()=>{
 const h=harness();await h.start()
 try{
  h.pet.begin(h.point('pointerdown',610,370))
  h.pet.travel(h.point('pointermove',610,14))
  h.pet.end(h.point('pointerup',610,14));await h.tick()
  assert.equal(h.pet.topLift.value,64)
  assert.deepEqual(JSON.parse(h.store.get('lancompanion-compact-position')),[440,-64])
  assert.equal(h.pet.dock.value,null)
  h.pet.begin(h.point('pointerdown',610,14))
  h.pet.travel(h.point('pointermove',610,38))
  h.pet.end(h.point('pointerup',610,38));await h.tick()
  assert.equal(h.pet.topLift.value,40)
  h.pet.resetPosition();await h.tick()
  assert.equal(h.pet.topLift.value,0)
 }finally{h.stop()}
})
