import assert from 'node:assert/strict'
import test from 'node:test'
import {previewStories} from '../src/kuro-stories.ts'
import {festivalAFrame} from '../src/occasion-festivals-a.ts'
import {festivalBFrame} from '../src/occasion-festivals-b.ts'
import {anniversaryFrame} from '../src/occasion-anniversaries.ts'
import {taskFrame} from '../src/occasion-tasks.ts'

const stories=previewStories.map(s=>s.id).filter(id=>/^(holiday|anniversary|todo)-/.test(id))
const frame=(id,phase,t,still)=>festivalAFrame(id,t,phase,still)??festivalBFrame(id,t,phase,still)
 ??anniversaryFrame(id,t,phase,still)??taskFrame(id,t,phase,still)

// Record actual varnish draws, not just gradients allocated but never applied.
function lights(f){
 const applied=[],stack=[],state={globalAlpha:1,fillStyle:''}
 function gradient(...coords){
  assert.ok(coords.every(Number.isFinite))
  return {coords,stops:[],addColorStop(k,v){this.stops.push([k,v])}}
 }
 const ctx=new Proxy(state,{get(target,key){
  if(key in target)return target[key]
  if(key==='save')return ()=>stack.push({...target})
  if(key==='restore')return ()=>Object.assign(target,stack.pop())
  if(key==='createLinearGradient'||key==='createRadialGradient')return gradient
  if(key==='fill'||key==='stroke')return ()=>{
   const g=key==='fill'?target.fillStyle:target.strokeStyle
   if(g?.coords?.length===4){
    assert.ok(g.stops.length>=3)
    assert.ok(g.stops.every(([k],i)=>i===0||k>g.stops[i-1][0]))
    assert.ok(g.coords[0]!==g.coords[2]||g.coords[1]!==g.coords[3])
    applied.push([g.coords,g.stops])
   }
  }
  return ()=>{}
 }})
 for(const layer of ['behind','front'])f.paint(ctx,layer)
 assert.equal(stack.length,0)
 return applied
}

test('all 118 calendar, lead-in and task scenes light their props at their own held frame',()=>{
 let n=0
 const missing=[]
 for(const id of stories)for(const phase of id.startsWith('todo-')?['day']:['7d','3d','1d','day']){
  const f=frame(id,phase,0,true),a=lights(f)
  if(!a.length)missing.push(id+'/'+phase)
  assert.deepEqual(a,lights(frame(id,phase,f.ms,true)),id+'/'+phase)
  n++
 }
 assert.equal(n,118)
 assert.deepEqual(missing,[])
})

test('stationery, cast brass and curved ceramic receive different responses to light',()=>{
 const ramps=id=>lights(frame(id,'day',0,true)).map(([,stops])=>JSON.stringify(stops))
 const paper=ramps('todo-syncing')
 const metal=ramps('todo-due').filter(r=>!paper.includes(r))
 const ceramic=ramps('holiday-winter-solstice').filter(r=>!paper.includes(r)&&!metal.includes(r))
 assert.ok(paper.length&&metal.length&&ceramic.length)
})

test('quiet remembrance props do not acquire a timed or animated highlight; task exits are clean',()=>{
 const ghost=t=>lights(frame('holiday-ghost','day',t,false))
 assert.deepEqual(ghost(10),ghost(5500))
 for(const id of stories.filter(s=>s.startsWith('todo-'))){
  const f=frame(id,'day',0,false)
  assert.deepEqual(lights(f),[])
  assert.deepEqual(lights(frame(id,'day',f.ms,false)),[])
 }
})
