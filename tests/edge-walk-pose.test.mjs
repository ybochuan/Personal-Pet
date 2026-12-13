import {test} from 'node:test'
import assert from 'node:assert/strict'
import {edgeWalkPose} from '../src/edge-walk-pose.ts'

const walk=t=>edgeWalkPose('left',t)

test('an inward glance leads the shoulders; weight and tail counter the lifted paw',()=>{
 const look=walk(.055),lead=walk(.16),follow=walk(.36)
 assert.ok(look.eyeGazeX>look.headYaw&&look.headYaw>look.bodyTilt)
 assert.deepEqual(look.rightPaw,{x:204,y:235})
 assert.ok(lead.headYaw>.35&&lead.bodyTilt>0&&lead.bodyTilt<follow.bodyTilt)
 assert.ok(lead.tailFlickX>0&&follow.tailFlickX<0)
 assert.ok(lead.headOffsetY<walk(.26).headOffsetY)
})

test('four short steps remain readable at 12 Hz; landed pads support the next stride',()=>{
 const steps=[]
 for(let frame=0;frame<11;frame++){
  const pose=walk(frame/(.85*12))
  const side=pose.rightPaw.y<228?'right':pose.leftPaw.y<228?'left':null
  if(side&&steps.at(-1)!==side)steps.push(side)
 }
 assert.deepEqual(steps,['right','left','right','left'])
 for(const t of [.26,.46,.65,.87]){
  assert.equal(walk(t).leftPaw.y,235)
  assert.equal(walk(t).rightPaw.y,235)
 }
 assert.ok(walk(.26).rightPaw.x>214)
 assert.ok(walk(.46).rightPaw.x<204)
 assert.ok(walk(.46).leftPaw.x>172)
 assert.ok(walk(.65).leftPaw.x<164)
})

test('opposite docks mirror each stride around the fixed seat, without resizing or floating',()=>{
 let last=walk(0)
 for(let i=0;i<=850;i++){
  const l=walk(i/850),r=edgeWalkPose('right',i/850)
  for(const k of ['headYaw','headTilt','bodyTilt','eyeGazeX','tailFlickX'])assert.equal(l[k]+r[k],0)
  for(const k of ['headPitch','headOffsetY','eyeGazeY','tailFlickY'])assert.equal(l[k],r[k])
  assert.equal(l.bodyShiftX,0)
  assert.equal(r.bodyShiftX,0)
  for(const k of ['scale','bodySquash','lieIntensity'])assert.ok(!(k in l))
  assert.equal(Math.max(l.leftPaw.y,l.rightPaw.y),235)
  assert.ok(l.rightPaw.x-l.leftPaw.x>=18)
  for(const [a,b] of [['leftPaw','rightPaw'],['rightPaw','leftPaw']]){
   assert.equal(l[a].x+r[b].x,368)
   assert.equal(l[a].y,r[b].y)
   assert.equal(l[a+'Active'],r[b+'Active'])
   if(l[a].y<235)assert.ok(l[a+'Active'])
   assert.ok(Math.hypot(l[a].x-last[a].x,l[a].y-last[a].y)<.5)
  }
  last=l
 }
})

test('the last step lands before the head settles; reduced motion skips all strides',()=>{
 for(const side of ['left','right']){
  const end=edgeWalkPose(side,1)
  assert.deepEqual(end.leftPaw,{x:164,y:235})
  assert.deepEqual(end.rightPaw,{x:204,y:235})
  assert.ok(!end.leftPawActive&&!end.rightPawActive)
  assert.ok(Math.abs(edgeWalkPose(side,.88).headYaw)>0)
  for(const [key,value] of Object.entries(end))if(typeof value==='number')assert.equal(value,0,key)
  for(const t of [-1,0,.15,.51,.88,1,2,NaN,Infinity])assert.deepEqual(edgeWalkPose(side,t,true),end)
  for(const t of [-1,1.1,NaN,Infinity])assert.deepEqual(edgeWalkPose(side,t),end)
 }
})
