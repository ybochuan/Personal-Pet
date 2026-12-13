import test from 'node:test'
import assert from 'node:assert/strict'
import {mapWmo,WMO_CODES} from '../src/weather-theatre-state.ts'
import {drawWeatherFair,weatherFairPose} from '../src/weather-fair-fx.ts'
import {drawWeatherRain,weatherRainPose} from '../src/weather-rain-fx.ts'
import {drawWeatherSnow,weatherSnowPose} from '../src/weather-snow-fx.ts'

// Record visible paint, not a screenshot. A zero-alpha path is not a visible cue.
globalThis.Path2D=class {
 constructor(d){this.d=d}
 ellipse(...args){this.oval=args}
 rect(){}
}
function frame(code,t,day) {
 const {id,intensity}=typeof code==='number'?mapWmo(code,day??true):{id:code}
 const paints=[],stack=[],state={globalAlpha:.8}
 let path
 const ctx=new Proxy(state,{get(obj,k){
  if(k in obj)return obj[k]
  return (...args)=>{
   if(k==='save')stack.push({...obj})
   if(k==='restore'){for(const key in obj)delete obj[key];Object.assign(obj,stack.pop())}
   if(k==='createLinearGradient'||k==='createRadialGradient')return {colors:[],addColorStop(_,color){this.colors.push(color)}}
   if(k==='beginPath')path={}
   if(k==='ellipse')path.oval=args
   if(k==='moveTo')path.move=args
   if(k==='lineTo')path.end=args
   if((k==='fill'||k==='stroke')&&obj.globalAlpha>.01){
    const style=obj[k+'Style']
    paints.push({style:style.colors??style,...(args[0]??path)})
   }
  }
 }})
 for(const layer of ['back','front']){
  const owners=[drawWeatherFair,drawWeatherRain,drawWeatherSnow].filter(draw=>draw(ctx,id,t,360,320,layer,intensity,day))
  assert.equal(owners.length,1,id)
  assert.equal(stack.length,0);assert.deepEqual(state,{globalAlpha:.8})
 }
 return paints
}

test('explicit night changes clouds, mist and precipitation, never guesses daylight for forecasts',()=>{
 for(const code of WMO_CODES){
  const day=frame(code,.46,true)
  assert.deepEqual(frame(code,.46,null),day)
  assert.deepEqual(frame(code,.46),day)
  assert.notDeepEqual(frame(code,.46,false),day,'no night variation: '+code)
  assert.deepEqual(frame(code,1,false),[])
 }
 for(const id of ['forecast-rain','forecast-snow','forecast-cold'])assert.deepEqual(frame(id,.46,false),frame(id,.46,true))
})

test('sun patch stays warm through the nap, cloudy edge steals it; only a bright day narrows pupils',()=>{
 const patch=code=>frame(code,.72,true).some(({oval})=>oval?.[1]===245&&oval[2]>30)
 assert.equal(patch(0),true)
 assert.equal(patch(1),true)
 assert.equal(patch(2),false)
 assert.ok(weatherFairPose('sunny',.31).pupilScale<1)
 assert.ok(weatherFairPose('clear-night',.31).pupilScale>1)
 assert.ok(weatherFairPose('wind',.27,'heavy').blinkProgress>weatherFairPose('wind',.27,'moderate').blinkProgress)
 assert.ok(weatherFairPose('hot',.28,'light').blinkProgress>0)
})

test('drizzle, freezing rain and shower pauses retain distinct water cues at the reduced frame',()=>{
 const drops=code=>frame(code,.46).filter(({oval})=>oval&&oval[0]<135&&oval[1]>52&&oval[1]<225&&oval[2]<6).length
 for(const codes of [[51,53,55],[56,57],[66,67],[80,81,82]]){
  let prior=0
  for(const code of codes){
   const count=drops(code)
   assert.ok(count>prior,'missing water or intensity step for '+code)
   prior=count
  }
 }
 assert.equal(drops('forecast-rain'),0)
 assert.ok(weatherRainPose('rime-fog',.28).blinkProgress>0)
 assert.ok(weatherRainPose('freezing-rain',.53).pupilScale>1)
})

test('umbrella runoff leaves the moving rim, reaches the pool, then ripples from the same spot',()=>{
 const falling=frame(61,.55).find(({oval})=>oval&&oval[0]>74&&oval[0]<88&&oval[1]>70&&oval[1]<220&&oval[2]<2)
 assert.ok(falling)
 assert.ok(frame(61,.66).some(({oval})=>oval&&Math.abs(oval[0]-falling.oval[0])<3&&oval[1]===243&&oval[2]>4&&oval[2]<25))
 assert.ok(weatherRainPose('light-rain',.55).earTwitch!==0)
})

test('snow catches melt on the paw; a stronger snow shower covers prints earlier and folds ears',()=>{
 assert.ok(weatherSnowPose('light-snow',.46).pupilScale>1)
 assert.ok(weatherSnowPose('light-snow',.64).blinkProgress>0)
 const paw=weatherSnowPose('light-snow',.7).leftPaw
 assert.ok(frame(71,.7).some(({oval})=>oval&&oval[0]===paw.x&&oval[1]>paw.y-12&&oval[1]<paw.y))
 const cover=code=>frame(code,.68).find(({oval})=>oval&&oval[1]===249&&oval[0]>114&&oval[0]<=127&&oval[3]===6)
 assert.ok(cover(86).oval[2]>cover(85).oval[2])
 assert.ok(weatherSnowPose('snow-showers',.68,'heavy').earFold>weatherSnowPose('snow-showers',.68,'light').earFold)
})

test('only thunderstorms keep a cloud bolt at the reduced-motion peek, with a longer strong shelter',()=>{
 const bolt=code=>frame(code,.77).some(({style})=>style==='#ffdc79')
 assert.ok(bolt(95)&&bolt(97))
 for(const code of [61,65,80,81,82])assert.equal(bolt(code),false)
 assert.ok(weatherSnowPose('severe-thunder',3/5).headOffsetY>weatherSnowPose('thunder',3/4).headOffsetY)
 assert.ok(weatherSnowPose('hail',.18,'heavy').earFold>weatherSnowPose('hail',.18,'light').earFold)
})

test('rain curtains strengthen from umbrella to boots, pause for the peek and never reach a forecast',()=>{
 const streaks=(code,t)=>frame(code,t).filter(({move,end})=>move&&end&&move[1]>20&&end[1]-move[1]>=8&&end[0]<move[0]&&move[0]-end[0]<3).length
 assert.ok(streaks(61,.55)>0)
 assert.ok(streaks(63,.55)>streaks(61,.55))
 assert.ok(streaks(65,.75)>streaks(63,.55))
 assert.equal(streaks('forecast-rain',.55),0)
 for(const code of [80,81,82]){
  assert.ok(streaks(code,.15)>0)
  assert.equal(streaks(code,.46),0)
  assert.ok(streaks(code,.64)>0)
 }
})
