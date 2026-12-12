import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {drawWeatherRain as draw, weatherRainPose as pose} from '../src/weather-rain-fx.ts'

const ids=['fog','rime-fog','drizzle','light-rain','rain','heavy-rain','rain-showers','violent-showers','freezing-drizzle','freezing-rain','forecast-rain','rain-clears']

test('other theatre lanes are untouched; every owned cue ends back on the idle rig',()=>{
 a.equal(draw(null,'snow',.3,360,320,'back'),false)
 for(const id of ids) {
  for(const t of [0,1]){
   const p=pose(id,t)
   a.equal(Math.abs(p.bodyShiftX),0,id)
   a.equal(p.headOffsetY,0,id)
   a.equal(p.leftPawActive,false,id)
   a.equal(p.rightPawActive,false,id)
  }
  for(let i=0;i<=100;i++){
   const p=pose(id,i/100)
   a.ok(!('bodySquash' in p || 'lieIntensity' in p))
   for(const v of [p.leftPaw,p.rightPaw]){
    a.ok(v.y<=236 && v.y>105 && v.x>80 && v.x<275, id)
   }
  }
 }
})

test('drizzle catches one drop at 0.9 s, shakes twice, then retreats',()=>{
 const p=t=>pose('drizzle',t)
 a.deepEqual(p(.3).leftPaw,{x:120,y:204})
 a.equal(p(.3).bodyShiftX,0)
 let peaks=0
 for(let i=31;i<=53;i++){
  const y=j=>p(j/100).leftPaw.y
  if(y(i)<203 && y(i)<y(i-1)&&y(i)<=y(i+1)) peaks++
 }
 a.equal(peaks,2)
 a.ok(p(.7).bodyShiftX>4)
})

test('one boot lands in the puddle; frozen ground slides just that paw on a counterbalanced rig',()=>{
 let strikes=0
 for(let i=1;i<=99;i++){
  const onWater=j=>{const v=pose('rain',j/100).leftPaw;return v.x<=135&&v.y>=234.9}
  if(onWater(i)&&!onWater(i-1))strikes++
 }
 a.equal(strikes,1)
 for(const id of ['freezing-drizzle','freezing-rain']){
  const before=pose(id,.45),after=pose(id,.53)
  a.ok(after.leftPaw.x<before.leftPaw.x-10)
  a.deepEqual(after.rightPaw,before.rightPaw)
  a.ok(after.tailFlickX>0 && after.headOffsetY>before.headOffsetY)
 }
})
test('shower gap precedes the peek and violent recovery is faster',()=>{
 for(const id of ['rain-showers','violent-showers']){
  a.ok(Math.abs(pose(id,.24).bodyShiftX)<3)
  a.ok(pose(id,.48).bodyShiftX< -10)
  a.ok(pose(id,.7).bodyShiftX>0)
 }
 a.ok(pose('violent-showers',.57).bodyShiftX>pose('rain-showers',.57).bodyShiftX)
})

test('ordinary fog does not warm paws; forecast waits to touch the prop before sliding it',()=>{
 a.equal(pose('fog',.68).rightPawActive,false)
 a.ok(pose('rime-fog',.68).rightPawActive)
 a.ok(pose('forecast-rain',.28).leftPaw.x>pose('forecast-rain',.63).leftPaw.x+15)
})
