import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import * as vue from 'vue'
import * as geometry from '../src/edge-dock.ts'
import * as layout from '../src/companion-layout.ts'

const screens=[{bounds:{x:0,y:0,w:1440,h:900},work:{x:0,y:0,w:1440,h:860},dpi:1}]
function harness(native=true,panel=false){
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
   if(cmd==='compact_layout')return [...(args.at??[440,280]),1]
   throw Error(cmd)
  }},
  './edge-dock':geometry,'./companion-layout':layout,
 }
 const module={}
 new Function('require','exports','localStorage','window',code)(id=>modules[id],module,{
  getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)
 },{addEventListener(){},removeEventListener(){},setTimeout(){return 0},clearTimeout(){}})
 const scope=vue.effectScope()
 const pet=scope.run(()=>module.usePetLayout(native,panel,vue.ref(),vue.ref('')))
 const tick=async()=>{for(let n=0;n<10;n++)await vue.nextTick()}
 const point=(type,x,y)=>({type,button:0,isPrimary:true,pointerId:7,screenX:x,screenY:y,currentTarget:{setPointerCapture(){}}})
 return {pet,calls,store,tick,point,start:async()=>{await mounted();await tick()},stop(){unmounted();scope.stop()}}
}
test('manual edge drop parks and click/tray recall returns pre-drag free position',async()=>{
 const h=harness(); await h.start()
 try{
  h.pet.begin(h.point('pointerdown',600,360))
  h.pet.travel(h.point('pointermove',100,360))
  h.pet.end(h.point('pointerup',100,360));await h.tick()
  assert.equal(h.pet.dock.value.side,'left')
  assert.ok(h.pet.dockShift.value<0)
  assert.equal(h.store.get('lancompanion-compact-position'),'[440,280]')
  const previous=h.pet.dockShift.value
  h.pet.peekDock();assert.ok(h.pet.dockShift.value>previous)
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
