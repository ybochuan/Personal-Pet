import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {existsSync} from 'node:fs'
const entry=new URL('../src/companion-layout.ts',import.meta.url)
const ui=existsSync(entry)?await import(entry):{}
test('size limits and corrupted preferences do not collapse the pet',()=>{
 a.equal(typeof ui.petScale,'function')
 a.equal(ui.petScale(undefined),100); a.equal(ui.petScale('70'),100)
 a.equal(ui.petScale(56),70); a.equal(ui.petScale(241),160); a.equal(ui.petScale(128),130)
 a.equal(ui.savedPosition([-1810,52]).join('/'),'-1810/52')
 for(const p of [[1],[5,'hi'],[1,2,3],[-5.5,1],[1e25,3],null])a.equal(ui.savedPosition(p),null)
})
test('only a primary pointer crossing the 6px threshold moves the pet',()=>{
 a.equal(typeof ui.canDrag,'function')
 a.equal(ui.canDrag(0,true,3,4),false)
 a.equal(ui.canDrag(0,true,6,0),true)
 a.equal(ui.canDrag(1,true,22,0),false)
 a.equal(ui.canDrag(0,false,22,0),false)
 a.deepEqual(ui.dragTarget([500,0],4,10,1.5),[506,15])
})
test('preview travel never exceeds the scene; center is stable',()=>{
 a.equal(typeof ui.clampPreview,'function')
 a.deepEqual(ui.clampPreview([80,-50],[50,120]),[50,-50])
 a.deepEqual(ui.clampPreview([80,-50],[-1,-1]),[0,0])
})
test('theatre waits for manual work and resumes only after a fresh rest',()=>{
 a.equal(typeof ui.nextCue,'function')
 const order=Array.from({length:21},(_,i)=>i)
 a.deepEqual(order.map(i=>ui.nextCue(i,21)),[...order.slice(1),0])
 const ready={enabled:true,hidden:false,quiet:false,busy:false,resting:false,dragging:false}
 a.equal(ui.canRotate(ready),true)
 a.equal(ui.canRotate({...ready,enabled:false}),false)
 for(const k of ['hidden','quiet','busy','resting','dragging'])a.equal(ui.canRotate({...ready,[k]:true}),false)
})
test('a stale Windows idle sample cannot erase a more recent local interaction',()=>{
 a.equal(typeof ui.effectiveInput,'function')
 a.equal(ui.effectiveInput(1000,195000,0,false),-194000)
 a.equal(ui.effectiveInput(1000,195000,500,true),500)
 a.equal(ui.effectiveInput(1000,90,500,true),910)
})