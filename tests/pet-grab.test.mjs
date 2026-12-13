import test from 'node:test'
import assert from 'node:assert/strict'
import {releaseFlick,grabFrame} from '../src/pet-grab.ts'
import {flickLanding} from '../src/edge-dock.ts'
const screen={bounds:{x:0,y:0,w:1200,h:800},work:{x:0,y:0,w:1200,h:760},dpi:1,autoHide:{left:false,right:false,top:false,bottom:false}}
const stroke=[{x:0,y:2,at:0},{x:22,y:3,at:18},{x:53,y:9,at:38},{x:84,y:11,at:55}]
test('only an immediate, recent and directional stroke can fling',()=>{
 assert.ok(releaseFlick(stroke,68)>0)
 assert.ok(releaseFlick(stroke.map(s=>({...s,x:-s.x})),68)<0)
 for(const pts of [stroke.slice(0,2),stroke.map(s=>({...s,y:s.x})),stroke.map((s,i)=>({...s,x:i===2?-30:s.x})),stroke.map((s,i)=>({...s,at:i===2?18:s.at}))])assert.equal(releaseFlick(pts,68),0)
 assert.equal(releaseFlick(stroke,135),0)
})
test('fling stays on the release monitor and docks only at an exterior reachable edge',()=>{
 assert.deepEqual(flickLanding([920,240],2,[screen],100,1),{at:[968,240],dock:true})
 assert.deepEqual(flickLanding([920,240],2,[screen,{...screen,bounds:{x:1200,y:0,w:1000,h:800},work:{x:1200,y:0,w:1000,h:800}}],100,1),{at:[968,240],dock:false})
 assert.equal(flickLanding([920,240],2,[screen],100,1.5),null)
 assert.deepEqual(flickLanding([920,240],2,[{...screen,autoHide:null}],100,1),{at:[968,240],dock:false})
 assert.equal(flickLanding([1202,240],2,[screen],100,1),null)
})
test('held, airborne and landing poses read differently without resizing the cat',()=>{
 const a=grabFrame('held',140,1,false), b=grabFrame('flick',120,1,false), c=grabFrame('land',78,1,false)
 assert.ok(a.leftPawActive&&a.leftPaw.y<225)
 assert.ok(b.rightPaw.x>220 && b.rightPaw.y<a.rightPaw.y)
 assert.ok(c.rightPaw.y>=228)
 assert.ok(!('bodySquash' in a)&&!('bodySquash' in b)&&!('bodySquash' in c))
 assert.equal(grabFrame('land',999,1,false),null)
 assert.equal(grabFrame('flick',120,1,true),null)
})
