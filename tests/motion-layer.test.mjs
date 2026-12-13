import assert from 'node:assert/strict'
import test from 'node:test'
import {blendMotionLayer} from '../src/motion-layer.ts'

test('entry and exit mix numeric body posture without moving the scripted paw contact',()=>{
 const base={headYaw:.7,pupilScale:1.2,bodyShiftX:0,leftPaw:{x:164,y:235},leftPawActive:false}
 const overlay={headYaw:-.5,pupilScale:1.6,bodyShiftX:-16,leftPaw:{x:103,y:225},leftPawActive:true}
 assert.equal(blendMotionLayer(base,overlay,0).headYaw,.7)
 const mix=blendMotionLayer(base,overlay,.5)
 assert.ok(Math.abs(mix.headYaw-.1)<1e-12)
 assert.equal(mix.bodyShiftX,-8)
 assert.deepEqual(mix.leftPaw,{x:103,y:225})
 assert.equal(mix.leftPawActive,true)
 assert.equal(base.headYaw,.7)
 assert.equal(blendMotionLayer(base,overlay,1).pupilScale,1.6)
})
test('unknown or non-finite weight cannot leak invalid numeric poses',()=>{
 assert.equal(blendMotionLayer({headYaw:.5},{headYaw:50},NaN).headYaw,.5)
 assert.equal(blendMotionLayer({headYaw:.5},{headYaw:-.5},2).headYaw,-.5)
 assert.equal(blendMotionLayer({headYaw:.5},{headYaw:Infinity},1).headYaw,.5)
})
