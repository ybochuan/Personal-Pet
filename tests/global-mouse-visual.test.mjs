import test from 'node:test'
import assert from 'node:assert/strict'
import {globalMouseBeat,animateMouse} from '../src/mouse-choreography.ts'

test('global input accepts direction buckets and renders even a sub-poll button tap',()=>{
 const m=globalMouseBeat(undefined,[8,-4,0,1,0],1000)
 assert.equal(m.x,1);assert.equal(m.y,-.5);assert.equal(m.buttons,0)
 assert.equal(m.left.down,1000);assert.equal(m.left.up,1000)
 const paint=animateMouse(m,1080,.03,false,{x:200,y:244},{x:165,y:233},{x:0,y:0})
 assert.ok(paint.mousePressLeft>0)
 assert.equal(m.perch,undefined)
})
test('global input does not accept raw desktop coordinates or unknown categories',()=>{
 for(const bad of [null,[900,400,0,1,0],[1,2,4,0,0],[1,2,0,8,0],[1,2,0,0,42],{x:100}])
  assert.equal(globalMouseBeat(undefined,bad,1000),undefined)
})
test('right click and up/down scrolling get separate physical cues',()=>{
 const right=globalMouseBeat(undefined,[1,2,0,2,0],200)
 const up=globalMouseBeat(undefined,[1,2,0,0,1],200)
 const down=globalMouseBeat(undefined,[1,2,0,0,-1],200)
 const measure=m=>animateMouse(m,320,.03,false,{x:200,y:244},{x:165,y:233},{x:0,y:0})
 assert.ok(measure(right).mousePressRight>0)
 assert.ok(measure(up).headNod<0)
 assert.ok(measure(down).headNod>0)
})

test('mouse and keycap controls have independent command and polling gates',async()=>{
 const {readFileSync}=await import('node:fs')
 const ui=readFileSync(new URL('../src/App.vue',import.meta.url),'utf8')
 assert.match(ui,/@click="toggleGlobalMouse"/)
 assert.match(ui,/globalMouse\.value\s*\?\s*invoke<unknown>\('mouse_visual_take'\)/)
 assert.match(ui,/keyboard\.value\s*\?\s*invoke<unknown>\('keyboard_visual_take'\)/)
 assert.match(ui,/watch\(globalMouse/)
})
