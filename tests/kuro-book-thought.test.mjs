import test from 'node:test'
import assert from 'node:assert/strict'
import * as motion from '../src/kuro-motion.ts'
import {drawSceneProps,drawDemoEvent} from '../src/kuro-props.ts'
import {storyFrame,kuroStories} from '../src/kuro-stories.ts'

function pose(id,t){
 const {theatre,event}=storyFrame({cue:id})
 return motion.bookAndThoughtPose(theatre?.id,event,t)
}
function marks(id,t){
 const calls=[]
 const c=new Proxy({canvas:{width:360,height:320},globalAlpha:1,createLinearGradient(){return {addColorStop(){}}}},{
  get:(obj,k)=>obj[k]??((...args)=>calls.push([k,...args]))
 })
 ;(id==='thinking'?drawDemoEvent:drawSceneProps)(c,id,t)
 return calls
}

test('read: eyes find the line before the head dips; paws stay on both margins through the return',()=>{
 const read=t=>pose('read',t)
 assert.ok(read(.12).eyeGazeX<-.23 && read(.12).eyeGazeY>.25)
 assert.ok(Math.abs(read(.12).eyeGazeX)>Math.abs(motion.theatreFrame('read',.12).yaw))
 const left=read(.55)
 assert.ok(left.leftPawActive&&left.rightPawActive)
 assert.ok(left.leftPaw.x<144&&left.rightPaw.x>226)
 assert.ok(left.leftPaw.y<220&&left.rightPaw.y<220)
 for(const t of [1.25,1.6,2.5]){
  assert.deepEqual(read(t).leftPaw,left.leftPaw)
  assert.deepEqual(read(t).rightPaw,left.rightPaw)
 }
 assert.ok(read(1.22).eyeGazeX>0&&read(1.6).eyeGazeX<0)
 assert.ok(read(1.6).eyeGazeY>read(.55).eyeGazeY)
 assert.ok(motion.theatreFrame('read',1.45).blink>.3)
 const ink=t=>marks('read',t).find(c=>c[0]==='roundRect')
 assert.ok(ink(.6)[1]<169&&ink(1.15)[1]>182&&ink(1.8)[2]>ink(.6)[2])
})

test('turnPage: grip precedes lifting; drawn leaf meets the releasing and receiving paws',()=>{
 const page=t=>pose('turnPage',t)
 assert.ok(page(.13).eyeGazeX>.3&&!page(.13).rightPawActive)
 assert.equal(motion.sceneBeat('turnPage',.51).page,0)
 assert.ok(page(.48).rightPaw.x>=237 && page(.48).leftPaw.x<140)
 const corner=t=>marks('turnPage',t).find(c=>c[0]==='quadraticCurveTo').slice(-2)
 for(const t of [.56,.72,.86,.96,1.18,1.3,1.46,1.54]){
  const [x,y]=corner(t),{leftPaw,rightPaw}=page(t)
  const contact=t<1?rightPaw:leftPaw
  assert.ok(Math.hypot(contact.x-x,contact.y-y)<7,'paw misses visible edge at '+t)
  assert.ok(leftPaw.x<rightPaw.x-16,'paws crossed at '+t)
 }
 assert.ok(page(.96).eyeGazeX<0 && page(1.54).rightPaw.x>227)
 assert.deepEqual(corner(1.56),corner(2.48))
 assert.equal(motion.sceneBeat('turnPage',2.48).page,1)
})

test('thinking: prop dots stop, eyes close over the chin rest, then the bulb prompts a small double take',()=>{
 const think=t=>pose('thinking',t)
 assert.ok(think(.18).eyeGazeY<-.2&&!think(.18).rightPawActive)
 assert.ok(think(.92).rightPawActive && think(.92).rightPaw.y<185)
 assert.deepEqual(think(2.31),think(2.39))
 assert.deepEqual(marks('thinking',2.31),marks('thinking',2.39))
 assert.ok(motion.eventPose('thinking',2.31).blink>.7)
 assert.ok(think(2.61).eyeGazeX>.4 && think(2.61).eyeGazeY<-.45)
 assert.ok(motion.eventPose('thinking',2.75).stare>.3)
 assert.ok(motion.eventPose('thinking',2.75).mouth>0)
 assert.ok(!think(3.25).rightPawActive)
 assert.ok(motion.eventPose('thinking',3.25).headY>motion.eventPose('thinking',2.8).headY)
})

test('story cue and direct demo share the close-up with no anchor/scale overrides or leaks',()=>{
 for(const [story,id] of [['lanrag-research','read'],['bili-tutorial','turnPage'],['codex-working','thinking']]){
  const step=kuroStories.find(s=>s.id===story).steps.at(-1)
  assert.equal(step.cue,id)
  for(const hz of [12,30]){
   for(let i=0;i<hz*step.ms/1000;i++){
    const frame=pose(id,i/hz)
    if(!frame)continue
    for(const key of ['bodyShiftX','bodySquash','lieIntensity','bodyTilt'])assert.ok(!(key in frame))
    for(const key of ['eyeGazeX','eyeGazeY'])assert.ok(Math.abs(frame[key])<=1)
    for(const key of ['leftPaw','rightPaw'])if(frame[key])assert.ok(Number.isFinite(frame[key].x+frame[key].y))
   }
  }
  assert.equal(pose(id,0),undefined)
  assert.equal(pose(id,step.ms/1000),undefined)
 }
 for(const cue of ['type','eatFish','fish','browse','answer-ready','typing'])assert.equal(pose(cue,.74),undefined)
})
