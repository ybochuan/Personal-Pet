import test from 'node:test'
import assert from 'node:assert/strict'
import {FLICK_MS, LAND_MS, grabFrame, releaseFlick} from '../src/pet-grab.ts'

const trace=(xs,ys=[])=>xs.map((x,i)=>({x,y:ys[i]??0,at:i*16}))

test('one capture jump, even with surrounding jitter, is not a flick',()=>{
 for(const side of [-1,1]){
  for(const xs of [[0,1,80],[0,78,80],[0,2,79,80]]){
   assert.equal(releaseFlick(trace(xs.map(x=>x*side)),48),0)
  }
  const fast=trace([0,28,27,72].map(x=>x*side),[0,1,0,3])
  assert.equal(releaseFlick(fast,50),side*1.5)
 }
})

test('vertical bounce and late y-only events cannot renew horizontal intent',()=>{
 assert.equal(releaseFlick(trace([0,32,64],[0,48,0]),35),0)
 assert.equal(releaseFlick(trace([0,44,88,88,88,88],[0,0,0,1,0,1]),81),0)
})

test('a settled grip carries into takeoff and mirrors with the throw',()=>{
 const held=grabFrame('held',400,1,false)
 const reverse=grabFrame('held',400,-1,false)
 assert.deepEqual(reverse.rightPaw,{x:368-held.leftPaw.x,y:held.leftPaw.y})
 assert.deepEqual(reverse.leftPaw,{x:368-held.rightPaw.x,y:held.rightPaw.y})
 for(const side of [-1,1]){
  const grip=grabFrame('held',400,side,false)
  const takeoff=grabFrame('flick',0,side,false)
  for(const key of ['leftPaw','rightPaw','headOffsetY'])assert.deepEqual(takeoff[key],grip[key])
  assert.equal(grabFrame('flick',FLICK_MS,side,false),null)
 }
})

test('both paws stay planted as the head and ears absorb the landing',()=>{
 for(const side of [-1,1]){
  for(const age of [0,33,80,135,228,309,LAND_MS-1]){
   const pose=grabFrame('land',age,side,false)
   assert.deepEqual(pose.leftPaw,{x:164,y:235})
   assert.deepEqual(pose.rightPaw,{x:204,y:235})
   if(age>0&&age<310)assert.ok(pose.leftPawActive&&pose.rightPawActive)
  }
  const contact=grabFrame('land',80,side,false)
  assert.ok(contact.headOffsetY>0&&contact.earFold>0)
  assert.deepEqual(grabFrame('land',0,side,true),grabFrame('land',200,side,true))
 }
})
