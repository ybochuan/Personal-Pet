import {test} from 'node:test'
import assert from 'node:assert/strict'
import {edgeCharacterPose} from '../src/edge-character-pose.ts'

const peek=(t,side='left',reduced=false)=>edgeCharacterPose({phase:'peek',side},t,reduced)

test('hover lifts the ears before the eyes dart inward; the head follows last',()=>{
 const ear=peek(85),eyes=peek(210),turn=peek(435)
 assert.ok(ear&&ear.earTwitch>1)
 assert.equal(ear.eyeGazeX,0)
 assert.equal(ear.headYaw,0)
 assert.ok(eyes.eyeGazeX>.4)
 assert.equal(eyes.headYaw,0)
 assert.ok(turn.headYaw>.2&&turn.headTilt>0)
 assert.ok(turn.pupilScale>1&&turn.headOffsetY<0)
 assert.equal(turn.earTwitch,0)
 assert.ok(peek(900).eyeGazeX>0)
 assert.deepEqual(peek(900),peek(15000))
})

test('opposite edges mirror the visible face without changing the body or window',()=>{
 for(const t of [0,84,170,250,425,760,3000]){
  const left=peek(t),right=peek(t,'right')
  assert.ok(left&&right)
  for(const field of ['headYaw','headTilt','eyeGazeX'])assert.equal(left[field]+right[field],0)
  // The renderer applies opposite signs to the two ears already.
  for(const field of ['earTwitch','earFold','eyeGazeY','headPitch','headOffsetY','pupilScale']){
   assert.ok(Number.isFinite(left[field]))
   assert.equal(left[field],right[field])
  }
  for(const field of ['bodyShiftX','bodySquash','bodyTilt','leftPaw','rightPaw','scale','shiftX','blinkProgress']){
   assert.ok(!(field in left))
  }
 }
})

test('park, leave and reduced motion cannot leave a transient pose behind',()=>{
 const parked={phase:'parked',side:'left'}
 assert.equal(edgeCharacterPose(null,200),null)
 assert.equal(edgeCharacterPose(undefined,0),null)
 const quiet=edgeCharacterPose(parked,9000)
 assert.ok(quiet)
 assert.deepEqual(peek(0),quiet)
 assert.deepEqual(edgeCharacterPose(parked,74),quiet)
 for(const side of ['left','right']){
  assert.deepEqual(peek(85,side,true),peek(900,side))
  assert.deepEqual(peek(0,side,true),peek(5000,side,true))
 }
})
