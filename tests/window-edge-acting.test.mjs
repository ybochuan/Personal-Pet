import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blendMotionLayer} from '../src/motion-layer.ts'
import {windowEdgeFrame,windowEdgeDurationMs} from '../src/window-edge-acting.ts'
import {edgePawPose,edgeCharacterPose} from '../src/edge-character-pose.ts'

const right={kind:'perch',side:'right',contact:{u:252/360,v:195/320}}
const left={kind:'perch',side:'left',contact:{u:116/360,v:195/320}}
const drag={kind:'yield',side:'right',strength:'firm'}
const pawHome={x:204,y:235}
const support={x:164,y:235}

test('a drag draws the eyes before the near paw folds, then weight goes back and the head checks again',()=>{
 const at=t=>windowEdgeFrame(drag,t).cat
 assert.ok(at(90).eyeGazeX>.55)
 assert.deepEqual(at(90).rightPaw,pawHome)
 assert.ok(at(180).rightPaw.y<221&&at(180).rightPaw.x<204)
 assert.ok(Math.abs(at(180).bodyShiftX)<.5)
 const back=at(460)
 assert.ok(back.bodyShiftX<-10&&back.bodyTilt<0&&back.earFold>.2)
 assert.deepEqual(back.leftPaw,support)
 assert.ok(back.leftPawActive)
 assert.ok(windowEdgeFrame({...drag,strength:'soft'},460).cat.bodyShiftX>back.bodyShiftX)
 assert.ok(at(815).headYaw>back.headYaw&&at(815).headOffsetY<back.headOffsetY)
 assert.deepEqual(at(1100).rightPaw,pawHome)
})

test('the near pad reaches the supplied line, stays planted during the peek, then lifts off before resetting',()=>{
 const at=t=>windowEdgeFrame(right,t).cat
 assert.ok(at(122).eyeGazeX>.6)
 assert.deepEqual(at(122).rightPaw,pawHome)
 assert.ok(at(290).rightPaw.y<225&&at(290).rightPaw.x<225)
 for(const t of [555,705,990]){
  assert.ok(Math.abs(at(t).rightPaw.x-252)<1e-8)
  assert.equal(at(t).rightPaw.y,195)
  assert.deepEqual(at(t).leftPaw,support)
  assert.ok(at(t).leftPawActive&&at(t).rightPawActive)
 }
 assert.ok(at(705).headYaw>at(555).headYaw)
 assert.ok(at(1140).rightPaw.x<248&&at(1140).headYaw>.2)
 assert.deepEqual(at(1390).rightPaw,pawHome)
 assert.equal(at(1390).rightPawActive,false)
})

test('release starts where the old paw was, even if interrupted before contact, and never extends it further',()=>{
 for(const fromAgeMs of [120,275,420,712,1190,1340]){
  const release={...right,kind:'release',fromAgeMs}
  const current=windowEdgeFrame(right,fromAgeMs)
  assert.deepEqual(windowEdgeFrame(release,0).cat,current.cat)
  const min=Math.min(current.cat.rightPaw.x,204),max=Math.max(current.cat.rightPaw.x,204)
  for(let t=0;t<windowEdgeDurationMs(release);t+=15){
   const {cat}=windowEdgeFrame(release,t)
   assert.ok(cat.rightPaw.x>=min&&cat.rightPaw.x<=max)
  }
  const settled=windowEdgeFrame(release,260).cat
  assert.deepEqual(settled.rightPaw,pawHome)
  assert.equal(settled.rightPawActive,false)
  assert.equal(settled.leftPawActive,false)
 }
 assert.equal(windowEdgeFrame({...right,kind:'release'},0,true),null)
})

test('an unreachable or backwards contact yields without a false grab; release never invents a contact',()=>{
 for(const contact of [undefined,null,{u:NaN,v:.55},{u:.7,v:Infinity},{u:1.1,v:.6},{u:.7,v:-.3},
   {u:.7,v:.4},{u:.7,v:.84},{u:.9,v:.6},{u:.54,v:.6},left.contact]){
  const invalid={...right,contact}
  assert.deepEqual(windowEdgeFrame(invalid,490),windowEdgeFrame({kind:'yield',side:'right'},490))
  assert.equal(windowEdgeFrame({...invalid,kind:'release'},0),null)
 }
 for(const x of [222,274])for(const y of [172,235]){
  const frame=windowEdgeFrame({...right,contact:{u:x/360,v:y/320}},755)
  assert.deepEqual(frame.cat.rightPaw,{x,y})
 }
})

test('all supported turns mirror across the cat, compose without rescaling and expire in real time',()=>{
 for(const kind of ['yield','perch','release']){
  const cue={...right,kind}
  const duration=windowEdgeDurationMs(cue)
  for(const t of [-1,NaN,Infinity,duration])assert.equal(windowEdgeFrame(cue,t),null)
  for(let t=0;t<duration;t+=25){
   const frame=windowEdgeFrame(cue,t),mirror=windowEdgeFrame({...left,kind},t)
   const a=frame.cat,b=mirror.cat
   assert.ok(frame.weight>=0&&frame.weight<=1)
   assert.equal(frame.prop,null)
   for(const k of ['eyeGazeX','headYaw','bodyTilt','bodyShiftX','headTilt'])assert.equal(a[k]+b[k],0)
   assert.ok(Math.abs(a.rightPaw.x+b.leftPaw.x-368)<1e-8)
   assert.equal(a.rightPaw.y,b.leftPaw.y)
   assert.ok(Math.abs(a.bodyShiftX)<=18)
   const base={bodySquash:1,scale:.8}
   const pose=blendMotionLayer(base,a,frame.weight)
   assert.equal(pose.bodySquash,1)
   assert.equal(pose.scale,.8)
   assert.deepEqual(base,{bodySquash:1,scale:.8})
   assert.ok(Object.values(a).every(value=>typeof value!=='number'||Number.isFinite(value)))
  }
  const still=windowEdgeFrame(cue,0,true)
  if(kind!=='release')assert.ok(still&&still.cat.bodyShiftX===0)
  assert.deepEqual(still,windowEdgeFrame(cue,duration-1,true))
  assert.equal(windowEdgeFrame(cue,duration,true),null)
 }
})

test('only the visible paw braces on parking, then reaches after the ears on hover and settles once',()=>{
 assert.equal(edgePawPose(null,80),null)
 for(const side of ['left','right']){
  const parked={side,phase:'parked'},peek={side,phase:'peek'}
  const k=side==='left'?'rightPaw':'leftPaw'
  const other=side==='left'?'leftPaw':'rightPaw'
  const late=edgePawPose(parked,900)
  // A pad inside the 46-unit silhouette disappears on the solid black skin.
  assert.ok(late[k].y<204&&late[k+'Active']&&Math.abs(late[k].x-184)>47)
  assert.ok(!(other in late)&&!('bodyShiftX' in late))
  assert.deepEqual(edgePawPose(peek,80),late)
  assert.ok(edgeCharacterPose(peek,80).earTwitch>2.2)
  assert.ok(Math.abs(edgePawPose(peek,390)[k].x-184)>62)
  assert.deepEqual(edgePawPose(peek,800),edgePawPose(parked,0))
  for(const dock of [parked,peek]){
   assert.deepEqual(edgePawPose(dock,800),edgePawPose(dock,16000))
   assert.deepEqual(edgePawPose(dock,0,true),edgePawPose(dock,800))
  }
 }
})
