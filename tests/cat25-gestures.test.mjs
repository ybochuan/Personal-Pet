import test from 'node:test'
import assert from 'node:assert/strict'
import {dailyGesture, dailyPropReaction, dailyStill} from '../src/kuro-daily-gestures.ts'
import {sceneKind, theatreCues} from '../src/kuro-motion.ts'

const rig=(id,t)=>dailyGesture(id,t).rig
test('paw leads the pounce; tail trails the lift, swings through on landing, then settles',()=>{
 const takeoff=rig('pounce',.53)
 assert.ok(takeoff.rightPaw.y<takeoff.leftPaw.y-5)
 assert.ok(rig('pounce',.67).tailFlickX< -6)
 assert.ok(rig('pounce',.98).tailFlickX>4)
 assert.ok(rig('pounce',.89).earFold>rig('pounce',1.35).earFold)
 assert.equal(rig('pounce',1.8).tailFlickX,0)
})

test('ear recoil follows the face wipe; eyes reopen before the ears rise on wake',()=>{
 const wipe=rig('groom',.77)
 assert.ok(wipe.leftPaw.y<175 && wipe.earFold>.2)
 assert.ok(rig('groom',.95).earTwitch>1)
 assert.ok(rig('doze',2).earFold>.25)
 assert.ok(rig('doze',3.8).blinkProgress<.1 && rig('doze',3.8).earTwitch>1)
 assert.ok(rig('look',.59).tailFlickX>2 && rig('look',1.39).tailFlickX< -2)
})

test('page crosses the spine, scrolling pulses twice, tail braces against rod; only secondary channels touched',()=>{
 const a=dailyPropReaction
 assert.ok(a('turnPage',.76).tailFlickX<0 && a('turnPage',1.44).tailFlickX>0)
 assert.ok(a('browse',.7).tailFlickX>2 && a('browse',1.7).tailFlickX< -2)
 assert.ok(a('catchFish',.7).earFold<a('catchFish',1.06).earFold)
 assert.ok(a('fish',1.83).tailFlickX>2 && a('fish',2.47).tailFlickX< -3)
 assert.ok(a('eatFish',3.09).tailFlickY< -5)
 assert.ok(a('read',1.28).tailFlickX<0 && a('read',1.73).tailFlickX>0)
 for(const id of ['typing','type','click','idle','toString',undefined]) assert.equal(a(id,1),undefined)
 assert.equal(a('read',NaN),undefined)
})

test('all 21 cue accents are clock-driven at 12/30 fps and release at both cuts without changing contact anchors',()=>{
 const props=new Set(['earFold','tailFlickX','tailFlickY'])
 for(const {id,ms} of theatreCues){
  const prop=!!sceneKind(id)
  const sample=t=>prop?dailyPropReaction(id,t):rig(id,t)
  const still=prop?1.6:dailyStill(id)
  assert.deepEqual(sample(still),sample(still))
  for(const t of [0,ms/1000]){
   const r=sample(t)
   for(const k of [...props,'earTwitch','eyeGazeX','eyeGazeY']) assert.ok(!r[k],id+' must release '+k)
  }
  for(const fps of [12,30]){
   let peak=0
   for(let i=0;i/fps<ms/1000;i++){
    const r=sample(i/fps)
    if(prop) assert.ok(Object.keys(r).every(k=>props.has(k)),id)
    const x=r.tailFlickX, y=r.tailFlickY
    assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&Math.max(Math.abs(x),Math.abs(y))<=26,id)
    assert.ok((r.earFold??0)>=0&&(r.earFold??0)<=1,id)
    peak=Math.max(peak,Math.abs(x),Math.abs(y))
   }
   assert.ok(peak>=3,id+' reads even on a slow clock')
  }
 }
})
