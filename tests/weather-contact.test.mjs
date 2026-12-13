import {test} from 'node:test'
import assert from 'node:assert/strict'
import {weatherFairPose as fair} from '../src/weather-fair-fx.ts'
import {weatherRainPose as rain} from '../src/weather-rain-fx.ts'
import {weatherSnowPose as snow} from '../src/weather-snow-fx.ts'
import {mapWmo,WMO_CODES} from '../src/weather-theatre-state.ts'

test('one forepaw stays planted through both tracks and their recovery in powder',()=>{
 for(const id of ['snow','snow-showers']){
  for(let i=0;i<=200;i++){
   const {leftPaw:l,rightPaw:r}=snow(id,i/200)
   assert.ok(Math.max(l.y,r.y)>=235,id+' both paws airborne at '+i/200)
  }
  const left=snow(id,.23),right=snow(id,.43)
  assert.equal(left.leftPaw.x,127)
  assert.equal(right.rightPaw.x,185)
  assert.equal(left.rightPaw.x,204)
  assert.deepEqual(left.leftPaw,right.leftPaw)
  assert.ok(Math.abs(left.leftPaw.y+7-249)<1)
  assert.ok(Math.abs(right.rightPaw.y+7-252)<1)
 }
 assert.ok(snow('snow-showers',.72,'heavy').rightPawActive)
 assert.ok(snow('snow-showers',.73,'heavy').headTilt<snow('snow',.73).headTilt)
})

test('shower paw tests the gap only after the rain stops, beating the returning column back inside',()=>{
 for(const [id,k] of [['rain-showers','light'],['rain-showers','moderate'],['violent-showers','heavy']]){
  assert.equal(rain(id,.24,k).leftPawActive,false)
  const peek=rain(id,.46,k)
  assert.ok(peek.leftPaw.x<95&&peek.leftPaw.y<200)
  assert.ok(rain(id,.65,k).leftPaw.x>140)
 }
 assert.ok(rain('violent-showers',.54,'heavy').leftPaw.x>rain('rain-showers',.54,'light').leftPaw.x+25)
})

test('only frost makes the paw recoil then rub; thin ice and freezing rain have different slips',()=>{
 const cool=rain('rime-fog',.558),mild=rain('fog',.558)
 assert.ok(cool.leftPaw.x>mild.leftPaw.x+22&&cool.leftPaw.y<mild.leftPaw.y-8)
 assert.ok(cool.blinkProgress>.6&&mild.blinkProgress<.1)
 const warm=rain('rime-fog',.70),rub=rain('rime-fog',.76)
 assert.ok((warm.leftPaw.y-warm.rightPaw.y)*(rub.leftPaw.y-rub.rightPaw.y)<0)
 assert.ok(rain('fog',.55).eyeGazeX<rain('fog',.375).eyeGazeX)
 for(const k of ['light','heavy']){
  const thin=rain('freezing-drizzle',.53,k),sheet=rain('freezing-rain',.53,k)
  assert.ok(thin.leftPaw.x>sheet.leftPaw.x&&thin.headOffsetY<sheet.headOffsetY)
 }
})

test('gust presses the falling brim; ordinary wind turns the head after the passing leaf',()=>{
 const early=fair('wind',.56,'heavy'),pressed=fair('wind',.60,'heavy')
 assert.ok(early.rightPawActive&&early.rightPaw.x>240&&early.rightPaw.y<205)
 assert.ok(pressed.rightPaw.y>early.rightPaw.y+23)
 assert.ok(pressed.earFold>.12)
 assert.ok(fair('breeze',.23).eyeGazeX<0&&fair('breeze',.64).eyeGazeX>0)
 assert.ok(fair('breeze',.64).headYaw>0&&!fair('breeze',.64).rightPawActive)
})

test('the sun tap lands before the nap and moonlit twinkles get two separate head turns',()=>{
 const sun=fair('sunny',.325)
 assert.ok(sun.leftPaw.x<135&&sun.leftPaw.y>237)
 assert.ok(fair('sunny',.62).blinkProgress>.7)
 const a=fair('clear-night',.215),b=fair('clear-night',.55)
 assert.ok(a.headTilt<-.06&&b.headTilt>.06)
 assert.ok(a.eyeGazeX<0&&b.eyeGazeX>0)
 assert.ok(a.pupilScale>1&&b.pupilScale>1)
})

test('hot cup: wrist follows the rotated handle up, through a swallow and down to the mat',()=>{
 const sip=fair('hot',.56,'heavy'),swallow=fair('hot',.61,'heavy')
 assert.ok(sip.leftPaw.x>175&&sip.leftPaw.y<180)
 assert.ok(swallow.headOffsetY<sip.headOffsetY-1)
 assert.ok(swallow.leftPaw.y<sip.leftPaw.y-1)
 assert.ok(fair('hot',.80,'heavy').leftPaw.x<135)
 assert.ok(fair('hot',.85,'heavy').yawnAmount>.2)
})

test('29 WMO codes by day and night each have one finite fixed-scale rig and leave no transient state',()=>{
 for(const day of [true,false])for(const code of WMO_CODES){
  const {id,intensity}=mapWmo(code,day)
  const poses=t=>[fair,rain,snow].map(fn=>fn(id,t,intensity)).filter(Boolean)
  for(let n=0;n<=100;n++){
   const states=poses(n/100)
   assert.equal(states.length,1,id)
   const [p]=states
   assert.equal(p.bodySquash??1,1)
   assert.ok(!('scale' in p))
   assert.doesNotMatch(JSON.stringify(p),/null/)
   for(const paw of [p.leftPaw,p.rightPaw])assert.ok(paw.x>64&&paw.x<295&&paw.y>105&&paw.y<255,id)
  }
  assert.equal(JSON.stringify(poses(0)),JSON.stringify(poses(1)),id)
 }
})
