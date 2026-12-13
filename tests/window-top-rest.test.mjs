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

test('a window peek keeps both paw pads planted and returns to the resting height',()=>{
 const at=t=>windowEdgeFrame({kind:'top',side:'right',contact:{u:.51,v:.76}},t)
 const rest=at(650),peek=at(1400),back=at(2240)
 assert.equal(peek.stage,'top-grip-peek')
 assert.ok(peek.cat.headOffsetY<rest.cat.headOffsetY-8)
 assert.deepEqual(peek.cat.leftPaw,rest.cat.leftPaw)
 assert.deepEqual(peek.cat.rightPaw,rest.cat.rightPaw)
 assert.equal(back.cat.headOffsetY,rest.cat.headOffsetY)
})

test('top support reads as a low chin, then eyes lead the mirrored look over the sill; no paw slides',()=>{
 const at=(t,side='right',still=false,u=.51)=>windowEdgeFrame({kind:'top',side,contact:{u,v:.76}},t,still)
 const low=at(650).cat,notice=at(818).cat,peek=at(1400).cat
 assert.ok(low.lieIntensity>.83&&low.headOffsetY>=12)
 assert.ok(notice.eyeGazeX>.22&&notice.headYaw===0)
 assert.ok(peek.headYaw>.18&&peek.headTilt>.045&&peek.eyeGazeY>.48)
 assert.ok(peek.pupilScale>1.03)
 for(const t of [650,870,1310,1650,2150,2480,3021,6304]){
  const r=at(t).cat,l=at(t,'left').cat
  for(const key of ['headYaw','headTilt','eyeGazeX'])assert.equal(l[key]+r[key],0)
  assert.deepEqual(r.leftPaw,low.leftPaw)
  assert.deepEqual(r.rightPaw,low.rightPaw)
  assert.deepEqual(at(t,'left',true),at(0,'left',true))
 }
 for(const u of [.4,.51,.62]){
  const c=at(1400,'right',false,u).cat
  assert.ok(Math.abs(c.bodyShiftX+184-u*360)<18)
  assert.equal(c.leftPaw.x,u*360-22);assert.equal(c.rightPaw.x,u*360+22)
 }
})
