import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {demoEventPlans,eventPose,fishMeal,linkBeat,motion,sceneBeat,theatreCues,theatreFrame} from '../src/kuro-motion.ts'

test('idle glances leave tracked input alone; a drowsy nod gives way to rest and a two-stage wake',()=>{
 const idle=Array.from({length:240},(_,i)=>motion('idle',0,0,i/12).px)
 assert.ok(Math.min(...idle)<-.1&&Math.max(...idle)>.1)
 for(let i=0;i<240;i++){
  const tracked=motion('idle',1.5,-1.5,i/12)
  assert.equal(tracked.px,.5)
  assert.equal(tracked.py,-.5)
 }
 const nod=motion('drowsy',0,0,.77)
 assert.ok(nod.blink>.8&&nod.py>motion('drowsy',0,0,1.32).py)
 assert.equal(motion('sleep',0,0,4).sleep,1)
 assert.ok(motion('wake',0,0,.05).blink>.8&&motion('wake',0,0,.55).py<0)
 assert.deepEqual(motion('wake',0,0,1.4),motion('idle',0,0,0))
})

test('all cues enter and exit at rest and stay finite on both drawing clocks',()=>{
 for(const [id,ms,sample] of [
  ...theatreCues.map(c=>[c.id,c.ms,theatreFrame]),
  ...Object.entries(demoEventPlans).map(([id,p])=>[id,p.ms,eventPose]),
 ]){
  for(const t of [0,ms/1000])assert.ok(Object.values(sample(id,t)).every(x=>x===0),id+' at '+t)
  for(const hz of [12,30])for(let i=1;i<hz*ms/1000;i++){
   const f=sample(id,i/hz)
   assert.ok(Object.values(f).every(Number.isFinite),id)
   for(const key of ['paw','both','lie','sleep','blink','mouth','stare','hunt','tail','pet']){
    assert.ok(f[key]>=0&&f[key]<=1,id+' '+key)
   }
  }
 }
})

test('reading resets for the next line; turning tracks the corner; two gestures lead scrolling',()=>{
 const read=t=>theatreFrame('read',t)
 assert.ok(read(.42).yaw<0&&read(1.23).yaw>0&&read(1.66).yaw<0&&read(2.5).yaw>0)
 assert.ok(read(1.66).headY>read(.42).headY)
 const page=t=>theatreFrame('turnPage',t)
 assert.ok(page(.52).yaw>0&&page(.52).paw>.9)
 assert.ok(page(1.42).paw<.25&&page(1.42).yaw<0)
 for(const t of [.60,1.60]){
  assert.ok(theatreFrame('browse',t).paw>.6)
  assert.ok(sceneBeat('browse',t+.54).scroll>sceneBeat('browse',t).scroll)
 }
})

test('fish capture follows the pond to the left; line tug precedes rod lift and release',()=>{
 const catchAt=t=>theatreFrame('catchFish',t)
 assert.ok(catchAt(.46).hunt>.55&&catchAt(.46).paw<.1)
 assert.ok(catchAt(1).shift<0&&catchAt(1).paw>.9&&sceneBeat('catchFish',1).splash>0)
 assert.ok(catchAt(1.85).headY<0&&catchAt(1.85).hunt===0)
 const rod=t=>theatreFrame('fish',t)
 assert.equal(sceneBeat('fish',1.79).lift,0)
 assert.ok(rod(1.79).pitch>rod(1).pitch&&rod(1.79).paw>.75)
 assert.ok(rod(2.55).headY<rod(3.44).headY&&rod(3.44).paw>.7)
})

test('each bite has a different target, closes after contact and finishes with a swallow',()=>{
 const bites=[.67,1.53,2.39]
 const yaws=bites.map(t=>theatreFrame('eatFish',t).yaw)
 assert.ok(yaws[0]<yaws[1]&&yaws[1]<yaws[2])
 for(const hit of bites){
  assert.ok(fishMeal(hit-.06).opening>.6&&fishMeal(hit+.06).opening<.1)
  assert.equal(fishMeal(hit).chew,0)
  assert.ok(theatreFrame('eatFish',hit).lie<=.5,'do not trigger the sleeping Z overlay')
  assert.ok(fishMeal(hit+.16).chew>0)
 }
 const gulp=theatreFrame('eatFish',2.98)
 assert.ok(gulp.pitch<0&&gulp.blink>.5&&fishMeal(2.98).bites===3)
})

test('link target receives a second look; copy, paste and download react on their prop beats',()=>{
 assert.equal(linkBeat(1.35).stage,'destination')
 assert.ok(eventPose('click',1.35).yaw<-.2&&eventPose('click',1.35).paw===0)
 assert.ok(eventPose('copy',.33).headY>0&&eventPose('copy',.98).headY<0)
 assert.ok(eventPose('paste',.7).paw>.5&&eventPose('paste',1.2).headY>10)
 assert.ok(eventPose('download',1.93).yaw>eventPose('download',.65).yaw)
 assert.ok(eventPose('download',2.07).paw>.8&&eventPose('download',2.07).blink===0)
})

test('foreground reactions follow the actual page, rows, projection, bubbles and folder',()=>{
 assert.ok(eventPose('office-word',.29).yaw<eventPose('office-word',1).yaw)
 const grid=t=>eventPose('office-excel',t)
 assert.ok(grid(.37).yaw<0&&grid(.8).yaw<grid(1.19).yaw&&grid(1.68).yaw>0)
 assert.ok(grid(1.2).pitch>grid(.4).pitch)
 assert.ok(eventPose('office-slides',.22).pitch<0&&eventPose('office-slides',1.2).yaw>.2)
 assert.ok(eventPose('messenger',.73).pitch<0&&eventPose('messenger',.73).yaw>.25)
 assert.ok(eventPose('explorer',.46).paw>.25&&eventPose('explorer',1.6).pitch>0)
})

test('waiting follows progress without celebrating; thinking pauses before the lightbulb',()=>{
 const progress=t=>eventPose('task.running',t)
 assert.ok(progress(.68).yaw<0&&progress(3.15).yaw>0)
 assert.equal(progress(3.15).tail,0)
 assert.ok(eventPose('task.failed',.7).yaw>0&&eventPose('task.failed',1.7).tail===0)
 assert.ok(eventPose('thinking',2.31).blink>.5&&eventPose('thinking',2.82).yaw>0)
 assert.ok(eventPose('task.finished',.9).tail>0)
})
