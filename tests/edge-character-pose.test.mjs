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

test('two paws hook the outside screen edge before and while the head peeks',()=>{
 const first=peek(245),both=peek(650),gone=peek(2400)
 assert.ok(first.gripHigh>first.gripLow)
 assert.ok(both.gripHigh>.98&&both.gripLow>.98)
 assert.ok(both.headTilt>.22)
 assert.equal(gone.gripHigh,0);assert.equal(gone.gripLow,0)
 assert.equal(pose('peek',650,'right').gripHigh,both.gripHigh)
})

test('side and top use curled toe tips, not a second arm; transforms are balanced at every support',async()=>{
 const {drawWindowTopGrip,drawDockGrip}=await import('../src/edge-character-pose.ts')
 const {windowEdgeFrame}=await import('../src/window-edge-acting.ts')
 const moves=[],scales=[]
 let saved=0,drawn=0
 const ctx=new Proxy({
  canvas:{width:540,height:480},save:()=>saved++,restore:()=>saved--,
  translate:(x,y)=>moves.push([x,y]), scale:(x,y)=>scales.push([x,y]),
  createRadialGradient:()=>({addColorStop(){}}),fill:()=>drawn++
 },{get:(obj,k)=>obj[k]??(()=>{})})
 for(const side of ['left','right']){
  moves.length=scales.length=drawn=0
  drawDockGrip(ctx,pose('peek',740,side),side)
  assert.equal(saved,0)
  assert.deepEqual(moves[0],[side==='left'?182:186,0])
  assert.deepEqual(scales[0],[side==='left'?1:-1,1])
  assert.deepEqual(moves.slice(1),[[3,90],[3,165]])
  assert.ok(drawn>=2)
  moves.length=0
  drawDockGrip(ctx,{gripHigh:.3,gripLow:0},side)
  assert.ok(moves[1][0]<0,'the approaching paw must still be mostly behind the rim')
  moves.length=0
  drawDockGrip(ctx,pose('peek',740,side),side,undefined,.3)
  assert.equal(moves.length,0)
  drawWindowTopGrip(ctx,windowEdgeFrame({kind:'notice',side},210))
  assert.equal(moves.length,0)
  for(const y of [225,248,272])for(const t of [650,1400,2200]){
   moves.length=0
   drawWindowTopGrip(ctx,windowEdgeFrame({kind:'top',side,contact:{u:.5,v:y/320}},t))
   assert.deepEqual(moves,[[158,y],[202,y]])
   assert.equal(saved,0)
  }
 }
})
