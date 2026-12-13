import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planIdleRoam, idleRoamFrame, idleRoamMs } from '../src/idle-roam.ts'

import { cat25Step } from '../src/cat25-gait.ts'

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


test('stance cancels confirmed screen travel at different distances, DPI and pet sizes',()=>{
  for(const [dpi,scale,pixels] of [[1,70,24],[1,100,88],[1.5,100,93],[2,160,260]]){
    for(const direction of [-1,1]){
      const artUnit=162*scale/100*dpi/360
      const p={from:[0,0],to:[direction*pixels,0],direction,artUnit}
      let loaded=0
      for(let x=1;x<pixels-1;x++){
        const a=idleRoamFrame(p,1200,direction*x).gait
        const b=idleRoamFrame(p,1200,direction*(x+1)).gait
        for(const offset of [0,.5]){
          const aa=cat25Step(a.phase+offset,a.stride,a.groundStride)
          const bb=cat25Step(b.phase+offset,b.stride,b.groundStride)
          if(aa.lift!==0||bb.lift!==0||aa.cycle!==bb.cycle)continue
          loaded++
          assert.ok(Math.abs(1-(bb.x-aa.x)*.63*artUnit)<1e-6)
        }
      }
      assert.ok(loaded>pixels*.65)
    }
  }
})
test('takeoff and braking do not flip or jump to the seated pose at the phase boundary',()=>{
  const p={from:[0,0],to:[88,0],direction:1,artUnit:162/360}
  const frames=Array.from({length:idleRoamMs+1},(_,ms)=>idleRoamFrame(p,ms))
  const start=frames.findIndex(f=>f.stage==='walk')
  const stop=frames.findIndex(f=>f.stage==='look')
  assert.equal(frames[start-1].gait.direction,1)
  assert.equal(frames[start].gait.bodyRise,1)
  assert.ok(Math.abs(frames[start].gait.weight-frames[start-1].gait.weight)<.001)
  assert.ok(Math.abs(frames[stop].gait.weight-frames[stop-1].gait.weight)<.001)
  assert.equal(frames[stop].gait.phase,.05)
  assert.equal(frames[stop].gait.stride,0)
  assert.equal(frames[stop].gait.bodyRise,1)
  assert.equal(frames.at(-1).gait.weight,0)
})
