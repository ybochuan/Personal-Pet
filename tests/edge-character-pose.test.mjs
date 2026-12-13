import {test} from 'node:test'
import assert from 'node:assert/strict'
import {edgeCharacterPose,dockReveal} from '../src/edge-character-pose.ts'

const pose=(phase,ms,side='left',reduced=false,from=null)=>edgeCharacterPose({phase,side},ms,reduced,from)
const peek=ms=>pose('peek',ms)
const park=ms=>pose('parked',ms)

test('the ears notice first, then the eyes and finally a deliberate lean and withdrawal',()=>{
 const ear=peek(85),eyes=peek(210),turn=peek(650)
 assert.ok(ear.earTwitch>2)
 assert.equal(ear.eyeGazeX,0)
 assert.equal(ear.headYaw,0)
 assert.ok(eyes.eyeGazeX>.4)
 assert.equal(eyes.bodyShiftX,0)
 assert.ok(turn.headYaw>.2&&turn.headTilt>0&&turn.headOffsetY<0)
 assert.ok(turn.bodyShiftX>29)
 assert.ok(peek(1680).bodyShiftX>peek(1990).bodyShiftX)
 assert.equal(peek(2400).bodyShiftX,0)
})

test('a parked cat blinks occasionally, leans out twice and comes back without hovering',()=>{
 assert.equal(park(0).bodyShiftX,0)
 assert.ok(park(2200).blinkProgress>.85)
 assert.ok(park(4800).bodyShiftX>29)
 assert.equal(park(6700).bodyShiftX,0)
 let visits=0,blinks=0,open=false,shut=false
 for(let t=0;t<23500;t+=40){
  const p=park(t)
  if(p.bodyShiftX>20&&!open)visits++
  if(p.blinkProgress>.7&&!shut)blinks++
  open=p.bodyShiftX>20;shut=p.blinkProgress>.7
  assert.ok(p.bodyShiftX>=0&&p.bodyShiftX<=35)
 }
 assert.equal(visits,2)
 assert.ok(blinks>=4&&blinks<=8)
})

test('right and left mirror the same head only, never a bracing paw or a zoom',()=>{
 for(const phase of ['parked','peek'])for(const t of [0,84,210,510,760,2000,2200,4900,5900]){
  const left=pose(phase,t),right=pose(phase,t,'right')
  for(const k of ['headYaw','headTilt','eyeGazeX','bodyShiftX'])assert.equal(left[k]+right[k],0)
  for(const k of ['earTwitch','earFold','eyeGazeY','headPitch','headOffsetY','pupilScale','blinkProgress']){
   assert.ok(Number.isFinite(left[k]));assert.equal(left[k],right[k])
  }
  for(const k of ['bodySquash','bodyTilt','leftPaw','rightPaw','scale','shiftX'])assert.ok(!(k in left))
 }
})

test('phase handoff keeps the current pose, while reduced motion has no transient or blink',()=>{
 assert.equal(edgeCharacterPose(null,200),null)
 assert.equal(edgeCharacterPose(undefined,0),null)
 const from=peek(750)
 assert.deepEqual(pose('parked',0,'left',false,from),from)
 assert.ok(pose('parked',175,'left',false,from).bodyShiftX>5)
 assert.equal(pose('parked',500,'left',false,from).bodyShiftX,0)
 for(const phase of ['peek','parked']){
  const frozen=pose(phase,0,'right',true)
  assert.equal(frozen.blinkProgress,0)
  for(const t of [NaN,Infinity,70,2100,4800,14560])assert.deepEqual(pose(phase,t,'right',true,from),frozen)
 }
})

test('screen-edge contact grows from a narrow shoulder into a supported peek, then retracts',()=>{
 const home=dockReveal(park(0))
 const lean=dockReveal(park(4800))
 assert.ok(home.shoulder>=38 && home.shoulder<=51)
 assert.ok(lean.shoulder>=58 && lean.shoulder<=77)
 assert.ok(lean.bridge>home.bridge)
 assert.deepEqual(dockReveal(park(6700)),home)
 assert.deepEqual(dockReveal(pose('parked',4800,'right')),lean)
})
