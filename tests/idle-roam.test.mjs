import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planIdleRoam, idleRoamFrame, idleRoamMs } from '../src/idle-roam.ts'

const m = {bounds:{x:-1920,y:0,w:1920,h:1080},work:{x:-1920,y:0,w:1920,h:1020},dpi:1.5}
test('an edge turns the cat inward on its existing monitor, never into the seam or taskbar',()=>{
  const from=[-360,390]
  const p=planIdleRoam(from,[m],100,1.5,1)
  assert.ok(p && p.direction===-1 && p.to[0]<from[0] && p.to[1]===from[1])
  assert.equal(planIdleRoam([-360,900],[m],100,1.5,1),null)
  assert.equal(planIdleRoam(from,[m],100,1,1),null)
})
test('turn, walk, brake and look share a single path and stay at the final confirmed target',()=>{
  const p=planIdleRoam([-1000,430],[m],100,1.5,1)
  const frames=Array.from({length:idleRoamMs+1},(_,ms)=>idleRoamFrame(p,ms))
  assert.deepEqual([...new Set(frames.map(f=>f.stage))],['turn','walk','stop','look','done'])
  assert.deepEqual(frames[0].at,p.from)
  for(let i=1;i<frames.length;i++){
    assert.ok(frames[i].at[0]>=frames[i-1].at[0])
    assert.equal(frames[i].at[1],p.from[1])
  }
  for(const frame of frames.filter(f=>f.stage==='look'||f.stage==='done')){
    assert.deepEqual(frame.at,p.to)
    assert.equal(frame.gait.stride,0)
  }
  assert.deepEqual(idleRoamFrame(p,idleRoamMs+900).at,p.to)
})
