import test from 'node:test'
import assert from 'node:assert/strict'
import {dailyGesture,dailyStill,typingBeat} from '../src/kuro-daily-gestures.ts'

const type=t=>dailyGesture('type',t)
const hits=[.24,.41,.58,1.26,1.44,1.65]

test('typing: six alternating strokes lift, hit the existing rhythm pads, then release',()=>{
 for(const [i,t] of hits.entries()){
  const hand=i%2?'rightPaw':'leftPaw',other=i%2?'leftPaw':'rightPaw'
  const {rig}=type(t)
  assert.equal(typingBeat(t),i)
  assert.ok(type(t-.08).rig[hand].y<=221,'wind up '+i)
  assert.equal(rig[hand+'Active'],true)
  assert.deepEqual(rig[hand],{x:i%2?217:154,y:241})
  assert.ok(rig[other].y<=235,'only one paw presses at impact')
  assert.ok(type(t+.12).rig[hand].y<=229,'rebound '+i)
 }
 const still=type(dailyStill('type')).rig
 assert.equal(still.leftPaw.y,241)
 assert.ok(still.rightPaw.y<=235)
})

test('typing: eyes lead the next paw and look up before the neck, both paws rest between bursts',()=>{
 for(const [i,t] of hits.entries()){
  assert.ok(type(t-.065).rig.eyeGazeX*(i%2?1:-1)>.25)
  assert.ok(type(t+.065).rig.earTwitch*(i%2?1:-1)>.3)
 }
 const look=type(.86),check=type(1.01)
 assert.ok(look.rig.eyeGazeY<0&&look.body.pitch>.25)
 assert.ok(check.body.pitch<0&&check.body.headY<0)
 for(const t of [0,.85,1.04,1.88,2.18]){
  const {rig}=type(t)
  assert.equal(rig.leftPawActive,false);assert.equal(rig.rightPawActive,false)
  assert.deepEqual(rig.leftPaw,{x:164,y:235})
  assert.deepEqual(rig.rightPaw,{x:204,y:235})
 }
 assert.ok(type(1.93).rig.blinkProgress>.6)
})

test('typing: the same six presses survive 12 and 30 fps without moving the seat or changing scale',()=>{
 for(const fps of [12,30])for(const fraction of [0,.25,.5,.75]){
  const order=[]
  let last=''
  for(let i=0;i/fps<2.2;i++){
   const {rig,body}=type((i+fraction)/fps)
   assert.equal(body.shift,0);assert.equal(body.lie,0)
   assert.ok(!('bodySquash' in rig || 'bodyShiftX' in rig || 'keyGlow' in rig))
   const l=rig.leftPaw.y>=238,r=rig.rightPaw.y>=238
   assert.ok(!(l&&r))
   const side=l?'L':r?'R':''
   if(side&&side!==last)order.push(side)
   last=side
  }
  assert.equal(order.join(''),'LRLRLR',fps+' fps at '+fraction)
 }
 for(const id of ['read','turnPage','browse','eatFish','catchFish','fish','typing','idle'])
  assert.equal(dailyGesture(id,.58),undefined)
})
