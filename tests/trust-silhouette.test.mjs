import test from 'node:test'
import assert from 'node:assert/strict'
import {trustRender} from '../src/trust-visual.ts'

const base=Object.freeze({
  bodyShiftX:0,bodyTilt:0,bodySquash:1,headTilt:0,headOffsetY:0,headPitch:0,
  headYaw:0,tailPhase:18,tailFlickX:0,eyeGazeX:0,earFold:0,pupilScale:1,
  blinkProgress:0,leftPawActive:false,rightPawActive:false,time:70,
})
// Keep native channels identical: these assertions are about the silhouette,
// not the score-to-channel table or how rapidly the clock happens to tick.
const pose=(tier,phase='calm',progress=0,options={})=>trustRender(base,
  {enabled:true,tier,phase,progress,signals:{orientation:.05,earFold:.3,tailSpeed:.72}},
  {now:350,dt:1/60,reduced:true,direction:1,...options})
const tiers=['wary','observing','accepted','close','attached']
const shape=['headPitch','headTilt','headOffsetY','bodyTilt','tailFlickX','headYaw','eyeGazeX','earFold','bodyShiftX']
const samePose=(a,b)=>{for(const key of shape)assert.ok(Math.abs(a[key]-b[key])<1e-6,key+': '+a[key]+' vs '+b[key])}

test('reduced motion has five legible silhouettes, no timed touch, recoil or shifting seat',()=>{
  const [w,o,a,c,h]=tiers.map(tier=>pose(tier))
  assert.ok(w.headOffsetY>o.headOffsetY && o.headOffsetY>a.headOffsetY)
  assert.ok(w.headTilt<0 && o.headTilt>0 && o.eyeGazeX>w.eyeGazeX)
  assert.equal(a.headTilt,0)
  assert.ok(c.headOffsetY<a.headOffsetY && h.headTilt>c.headTilt+.1)
  for(const tier of tiers){
    const resting=pose(tier)
    for(const now of [0,120,350,750,3500]){
      const p=pose(tier,'calm',0,{now,dt:.08,touch:{started:0,delayMs:100},
        retreat:{started:0},intent:{kind:'lean',started:0}})
      assert.deepEqual(p,resting)
      for(const key of ['time','bodyShiftX','bodySquash','tailPhase','leftPawActive','rightPawActive','blinkProgress'])
        assert.equal(p[key],base[key],key)
    }
  }
})

test('late defense releases into repair without another flinch, and waiting is not a posture reset',()=>{
  for(const reduced of [true,false])for(const direction of [1,-1])for(const tier of tiers){
    const read=(phase,p=0)=>pose(tier,phase,p,{reduced,direction})
    const [early,middle,late]=['early','middle','late'].map(phase=>read(phase))
    assert.ok(early.headOffsetY>middle.headOffsetY && middle.headOffsetY>late.headOffsetY)
    assert.ok(direction*early.bodyTilt<direction*middle.bodyTilt)
    samePose(late,read('repair',0))
    for(const p of [0,.2,.4,.6,.8,.99,1]){
      const repair=read('repair',p)
      samePose(repair,read('waiting',p))
      assert.equal(repair.leftPawActive||repair.rightPawActive,false)
      assert.ok(Math.abs(repair.bodyShiftX)<=Math.abs(late.bodyShiftX)+1e-6)
      assert.ok(!repair.petHead)
    }
    samePose(read('waiting',1),read('calm'))
  }
})

test('static silhouettes mirror about the seat and never overwrite a higher priority scene',()=>{
  for(const tier of tiers)for(const phase of ['calm','startled','early','middle','late','repair','waiting']){
    const left=pose(tier,phase,.45,{direction:-1})
    const right=pose(tier,phase,.45)
    for(const key of ['headTilt','bodyTilt','tailFlickX','eyeGazeX','headYaw'])
      assert.ok(Math.abs(left[key]+right[key])<1e-6,key)
    assert.equal(left.headOffsetY,right.headOffsetY)
    assert.equal(right.bodyShiftX,0)
    assert.equal(right.earFold,.3)
    assert.equal(pose(tier,phase,.45,{blocked:true}),base)
  }
})
