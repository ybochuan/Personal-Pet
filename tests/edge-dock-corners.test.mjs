import test from 'node:test'
import assert from 'node:assert/strict'
import {dockLayout,dockOnDrop,edgeBox,flickLanding} from '../src/edge-dock.ts'

test('an auto-hide bar on top or bottom excludes only that corner from side docking',()=>{
 const bounds={x:-1440,y:-120,w:1440,h:1080}
 const m={bounds,work:bounds,dpi:1.5}
 for(const [edge,y,inside] of [['top',-120,-119],['bottom',588,587]]){
  const bar={...m,autoHide:{top:false,bottom:false,left:false,right:false,[edge]:true}}
  for(const [x,side] of [[-1440,-1],[-348,1]]){
   const box=edgeBox([x,y],m.dpi,100)
   const saved=dockOnDrop(box,[m])
   assert.ok(saved)
   assert.equal(dockOnDrop(box,[bar]),null)
   assert.equal(dockLayout(saved,[bar],100),null)
   assert.ok(dockOnDrop({...box,y:inside},[bar]))
   const start=[x-side*50,y]
   assert.deepEqual(flickLanding(start,side,[bar],100,m.dpi),{at:[x,y],dock:false})
  }
 }
})
