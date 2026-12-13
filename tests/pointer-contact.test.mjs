import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mouseBeat,animateMouse} from '../src/mouse-choreography.ts'

const base={x:78,y:258},rest={x:164,y:235}
const frame=(s,t,reduced=false)=>animateMouse(s,t,1/30,reduced,base,rest,{x:0,y:0})

test('a short left tap reaches the shell before pushing down, then lifts and settles',()=>{
 const press=mouseBeat(undefined,0,0,1,0)
 const tap=mouseBeat(press,0,0,0,12)
 const travel=frame(tap,25),land=frame(tap,48),down=frame(tap,100)
 assert.ok(travel.leftPawActive&&travel.leftPaw.x>base.x+10)
 assert.equal(travel.mousePress,0)
 assert.ok(Math.abs(land.leftPaw.x-base.x)<4&&land.leftPaw.y<down.leftPaw.y)
 assert.equal(down.mousePressLeft,1)
 assert.equal(down.mousePressRight,0)
 assert.ok(down.leftPaw.x<base.x&&down.leftPaw.y>base.y-7)
 const lift=frame(tap,280),settle=frame(tap,460)
 assert.equal(lift.mousePressLeft,0)
 assert.ok(lift.leftPaw.y<settle.leftPaw.y-2&&lift.headNod<0)
 assert.equal(settle.headNod,0)
 // Even when down and up both happened between two eco frames.
 for(let phase=0;phase<1000/12;phase+=4){
  const samples=[0,1,2].map(i=>frame(tap,phase+i*1000/12))
  assert.ok(samples.some(f=>f.mousePressLeft===1&&f.mouseOpacity>.9))
 }
})

test('releasing one button does not bounce a paw off the other held button',()=>{
 const right=mouseBeat(undefined,0,0,2,0)
 const both=mouseBeat(right,0,0,3,100)
 const held=mouseBeat(both,0,0,2,500)
 const release=frame(held,610)
 assert.equal(release.mousePressRight,1)
 assert.equal(release.mousePressLeft,0)
 assert.deepEqual(release.leftPaw,frame(right,610).leftPaw)
})

test('the right-button flinch ends even if the button stays down and the cursor moves',()=>{
 const press=mouseBeat(undefined,.2,0,2,0)
 const shock=frame(press,85)
 assert.equal(shock.attention,'startled')
 assert.ok(shock.earTwitch>1&&shock.headNod<0)
 const moved=mouseBeat(press,-.42,.08,2,930)
 const calm=frame(moved,1000)
 assert.equal(calm.mousePressRight,1)
 assert.equal(calm.mousePressLeft,0)
 assert.equal(calm.attention,'watch')
 assert.equal(calm.headNod,0)
 assert.equal(calm.earTwitch,0)
 assert.equal(calm.pupilBoost,0)
 const up=mouseBeat(moved,-.42,.08,0,1080)
 assert.equal(frame(up,1140).attention,'watch')
 assert.equal(frame(mouseBeat(up,-.42,.08,2,1300),1385).attention,'startled')
})

test('a brief right tap has an eye response that outlasts the ear reflex',()=>{
 const tap=mouseBeat(mouseBeat(undefined,-.35,0,2,0),-.35,0,0,20)
 const first=frame(tap,85),follow=frame(tap,245)
 assert.ok(first.earTwitch<-.5&&first.pupilBoost>0)
 assert.equal(follow.earTwitch,0)
 assert.ok(follow.pupilBoost>0)
 assert.equal(frame(tap,475).pupilBoost,0)
})

test('a nearby pause perks the ear, opens the pupils and dips the nose once',()=>{
 const near=mouseBeat(undefined,.05,-.1,0,0)
 const ear=frame(near,675),eyes=frame(near,730),nose=frame(near,851)
 assert.ok(ear.earTwitch>.5)
 assert.equal(ear.headNod,0)
 assert.equal(ear.pupilBoost,0)
 assert.ok(eyes.pupilBoost>0)
 assert.equal(eyes.headNod,0)
 assert.ok(nose.headNod>3)
 const calm=frame(near,1090)
 assert.equal(calm.headNod,0)
 assert.equal(calm.pupilBoost,0)
 assert.equal(calm.earTwitch,0)
 assert.equal(frame(near,1450).mouseOpacity,0)
 assert.deepEqual(frame(near,1450).leftPaw,rest)
})

test('small jitters across the centre neither flip the listening ear nor repeat the dip',()=>{
 const near=mouseBeat(undefined,.05,0,0,0)
 const jitter=mouseBeat(near,-.04,0,0,664)
 assert.ok(frame(jitter,705).earTwitch>0)
 const nose=frame(jitter,851)
 const wait=mouseBeat(jitter,.07,0,0,1610)
 const watching=frame(wait,1800)
 assert.equal(watching.earTwitch,0)
 assert.ok(watching.headNod>0&&watching.headNod<nose.headNod)
 assert.equal(frame(wait,2150).headNod,watching.headNod)
})

test('reduced motion keeps only actual button contact, with no timed accents',()=>{
 for(const buttons of [0,1,2,3]){
  const beat=mouseBeat(undefined,.3,.3,buttons,0)
  for(const ms of [15,85,275,690,860]){
   const f=frame(beat,ms,true)
   assert.equal(f.mousePressLeft,buttons&1)
   assert.equal(f.mousePressRight,(buttons&2)>>1)
   assert.deepEqual([f.headNod,f.earTwitch,f.pupilBoost],[0,0,0])
  }
  const up=mouseBeat(beat,.3,.3,0,20)
  assert.equal(frame(up,24,true).mousePress,0)
  assert.deepEqual(frame(up,24,true).leftPaw,frame(up,319,true).leftPaw)
 }
})

test('a paw already on the shell responds immediately instead of reaching twice',()=>{
 const hover=mouseBeat(undefined,0,0,0,0)
 const tap=mouseBeat(mouseBeat(hover,0,0,1,420),0,0,0,420)
 assert.equal(frame(hover,420).leftPaw.x,base.x)
 assert.ok(frame(tap,470).mousePressLeft>.6)
})
