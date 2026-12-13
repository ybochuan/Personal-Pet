import { test } from 'node:test'
import assert from 'node:assert/strict'
import {decodeEdgeTick} from '../src/window-edge-bridge.ts'
import {windowEdgeFrame} from '../src/window-edge-acting.ts'
test('recognition without a real contact only moves gaze and ears',()=>{
 const cue=decodeEdgeTick({epoch:1,hot:true,event:{kind:'notice',side:'left'}})?.event
 assert.equal(cue?.kind,'notice')
 const frame=windowEdgeFrame(cue,300)
 assert.ok(frame.cat.eyeGazeX<-.4)
 assert.equal(frame.cat.leftPawActive,false)
 assert.equal(frame.cat.bodyShiftX,0)
})
test('both paws stay on the real top edge while the cat settles and blinks',()=>{
 const cue=decodeEdgeTick({epoch:1,hot:true,event:{kind:'top',side:'right',contact:{u:.5,v:.76}}})?.event
 assert.equal(cue?.kind,'top')
 for(const t of [560,1700,6900,29000]){
   const {cat,rigOffsetY}=windowEdgeFrame(cue,t)
   assert.ok(cat.lieIntensity>.43)
   assert.equal(cat.leftPaw.y+rigOffsetY,.76*320)
   assert.equal(cat.rightPaw.y+rigOffsetY,.76*320)
   assert.ok(cat.leftPawActive&&cat.rightPawActive)
 }
 assert.ok(windowEdgeFrame(cue,2490).cat.blinkProgress>.4)
 assert.equal(decodeEdgeTick({epoch:1,hot:true,event:{kind:'top',side:'right'}}),undefined)
})

test('a lower support point moves the entire cat down, not just the paws stretching',()=>{
 const atop=v=>windowEdgeFrame({kind:'top',side:'right',contact:{u:.5,v}},650)
 const upper=atop(225/320),lower=atop(272/320)
 assert.equal(lower.rigOffsetY-upper.rigOffsetY,47)
 assert.equal(lower.cat.leftPaw.y,upper.cat.leftPaw.y)
 assert.equal(lower.cat.rightPaw.y,upper.cat.rightPaw.y)
 assert.equal(upper.cat.leftPaw.y+upper.rigOffsetY,225)
 assert.equal(lower.cat.rightPaw.y+lower.rigOffsetY,272)
})
