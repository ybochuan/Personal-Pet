import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as theatre from '../src/weather-theatre-state.ts'

// Independently transcribed from the 29 rows in Open-Meteo's WW table, not the lookup under test.
const ww=[
 [0,'sunny'],[1,'sunny'],[2,'passing-cloud'],[3,'overcast'],[45,'fog'],[48,'rime-fog'],
 [51,'drizzle','light'],[53,'drizzle','moderate'],[55,'drizzle','heavy'],
 [56,'freezing-drizzle','light'],[57,'freezing-drizzle','heavy'],
 [61,'light-rain','light'],[63,'rain','moderate'],[65,'heavy-rain','heavy'],
 [66,'freezing-rain','light'],[67,'freezing-rain','heavy'],
 [71,'light-snow','light'],[73,'snow','moderate'],[75,'heavy-snow','heavy'],[77,'snow-grains'],
 [80,'rain-showers','light'],[81,'rain-showers','moderate'],[82,'violent-showers','heavy'],
 [85,'snow-showers','light'],[86,'snow-showers','heavy'],
 [95,'thunder','moderate'],[96,'hail','light'],[97,'severe-thunder','heavy'],[99,'hail','heavy'],
]

test('all 29 current WW codes have a scene and distinguish intensity, including 97 without hail',()=>{
 assert.deepEqual(theatre.WMO_CODES,ww.map(r=>r[0]))
 for(const [code,id,intensity] of ww){
  const scene=theatre.mapWmo(code,true)
  assert.equal(scene.id,id,'WW '+code)
  if(intensity)assert.equal(scene.intensity,intensity,'WW '+code)
  assert.ok(scene.label.length>0)
  assert.doesNotMatch(scene.label,/预警/)
 }
})

test('uses observation daylight, never guesses sunshine, thunder or a warning',()=>{
 for(const code of [0,1]){
  for(const day of [0,false])assert.equal(theatre.mapWmo(code,day).id,'clear-night')
  for(const day of [1,true])assert.equal(theatre.mapWmo(code,day).id,'sunny')
  for(const day of [undefined,null,2,'0'])assert.equal(theatre.mapWmo(code,day),null)
 }
 assert.equal(theatre.mapWmo(3,false).id,'overcast')
 assert.equal(theatre.mapWmo(82,false).id,'violent-showers')
 for(const code of [null,undefined,true,'0','61',61.5,NaN,Infinity,12,98,999]){
  assert.equal(theatre.mapWmo(code,true),null)
 }
})

const now=Date.UTC(2026,11,12,1),m=60000,hour=60*m
const source=Object.freeze({provider:'open-meteo',cityId:'demo-a'})
const obs=(code,dt=0,opts={})=>({...source,kind:'observation',code,isDay:true,temperatureC:21,observedAt:now+dt,expiresAt:now+dt+hour,...opts})
const fc=(code,dt=0,opts={})=>({...source,kind:'forecast',code,temperatureC:20,issuedAt:now+dt,validAt:now+dt+2*hour,expiresAt:now+dt+hour,...opts})
const run=(dt,input,prev)=>theatre.stepWeatherTheatre({source,now:now+dt,canPlay:true,forecastEnabled:true,...input},prev?.cache)
const sample=(code,dt=0,prev,opts={})=>run(dt,{current:obs(code,dt,opts)},prev)

test('fresh WW observations reach the automatic stage without being reclassified as alerts',()=>{
 for(const [code,id] of ww){
  const result=sample(code)
  assert.equal(result.scene.id,id)
  assert.equal(result.scene.kind,'observation')
  assert.equal(result.scene.expiresAt,now+hour)
  assert.equal(result.scene.code,code)
  assert.ok(!('warning' in result.scene))
 }
})

test('only valid selected-source observations can open a current scene',()=>{
 for(const changed of [null,{...source,cityId:''},{...source,cityId:'demo-b'},{...source,provider:'other'}]){
  assert.equal(run(0,{source:changed,current:obs(61)}).scene,null)
 }
 for(const current of [null,fc(65),obs(98),obs('95'),obs(0,0,{isDay:null}),obs(61,1),
    obs(61,-hour,{expiresAt:now+hour}),obs(61,0,{expiresAt:now}),obs(61,0,{temperatureC:NaN}),
    obs(61,0,{temperatureC:90}),obs(61,0,{cityId:'demo-b'}),obs(61,0,{provider:'other'})]){
  assert.equal(run(0,{current}).scene,null)
 }
 assert.equal(run(0,{current:obs(61),now:NaN}).scene,null)
})

test('equal, older, expired and clock-rollback readings cannot replace a newer observation or renew it',()=>{
 const first=run(0,{current:obs(61,0,{expiresAt:now+5*m})})
 for(const current of [obs(65),obs(97,-m),obs(73,3*m,{expiresAt:now+9*m})]){
  assert.equal(run(15*m,{current},first).scene,null)
 }
 const expired=run(15*m,{},first)
 assert.equal(run(16*m,{current:obs(63)},expired).scene,null)
 const reset=run(-m,{current:obs(65,-m)},first)
 assert.equal(reset.scene,null)
 assert.equal(run(15*m,{current:obs(65)},reset).scene,null)
})

test('same condition, including regular refresh or stable codes after the cooldown, never starts a new scene',()=>{
 const first=sample(61)
 const same=sample(61,30*m,first)
 assert.equal(same.scene,null)
 assert.equal(sample(61,60*m,same).scene,null)
 assert.equal(sample(1,30*m,sample(0)).scene,null)
 assert.equal(sample(65,30*m,first).scene.id,'heavy-rain')
})

test('a changed condition during the 10-minute cooldown is consumed, not queued',()=>{
 const first=sample(71)
 const within=sample(73,10*m-1,first)
 assert.equal(within.scene,null)
 assert.equal(sample(73,20*m,within).scene,null)
 assert.equal(sample(73,10*m,first).scene.id,'snow')
})

test('when manual, hidden or quiet takes priority neither clock ticks nor refresh can replay missed events',()=>{
 for(const gate of [{canPlay:false},{busy:true}]){
  const blocked=run(0,{current:obs(65),forecast:fc(73),...gate})
  assert.equal(blocked.scene,null)
  assert.equal(run(5*m,{current:obs(65),forecast:fc(73)},blocked).scene,null)
  assert.equal(run(30*m,{current:obs(65,30*m),forecast:fc(73,30*m)},blocked).scene,null)
 }
})

test('selects only one scene, preferring precipitation and fog over independent environmental effects',()=>{
 const gust={gustKmh:60,temperatureC:34,humidity:95}
 assert.equal(sample(65,0,null,gust).scene.id,'heavy-rain')
 assert.equal(sample(45,0,null,gust).scene.id,'fog')
 assert.equal(sample(3,0,null,{windKmh:39}).scene.id,'wind')
 assert.equal(sample(3,0,null,{gustKmh:55}).scene.id,'wind')
 assert.equal(sample(3,0,null,{temperatureC:35}).scene.id,'hot')
 assert.equal(sample(3,0,null,{temperatureC:28,humidity:80}).scene.id,'humid')
 assert.equal(sample(3,0,null,{temperatureC:9}).scene.id,'cold')
 assert.equal(sample(3,0,null,{windKmh:Infinity,humidity:114,temperatureC:29}).scene.id,'overcast')
})

test('sunset needs two fresh, same-source day then night samples; it is not the regular night scene',()=>{
 const day=sample(0)
 const sunset=sample(0,30*m,day,{isDay:false})
 assert.equal(sunset.scene.id,'sunset')
 assert.equal(sample(0,hour,sunset,{isDay:false}).scene,null)
 assert.equal(sample(0,hour,day,{isDay:0}).scene.id,'clear-night')
 assert.equal(sample(97,30*m,day,{isDay:false}).scene.id,'severe-thunder')
 const city={...source,cityId:'demo-b'}
 assert.equal(run(30*m,{source:city,current:obs(0,30*m,{...city,isDay:false})},day).scene.id,'clear-night')
})

test('rain clearing needs two distinct dry observations, not a quick gap, forecast, replay or timer',()=>{
 const wet=sample(65)
 const dry=sample(3,30*m,wet)
 assert.equal(dry.scene,null)
 assert.equal(run(50*m,{current:obs(3,30*m)},dry).scene,null)
 assert.equal(run(50*m,{forecast:fc(3,50*m)},dry).scene,null)
 assert.equal(sample(0,35*m,dry).scene,null)
 const clears=sample(0,60*m,dry)
 assert.equal(clears.scene.id,'rain-clears')
 assert.equal(clears.scene.kind,'observation')
 assert.equal(sample(0,90*m,clears).scene,null)
 assert.equal(sample(65,60*m,dry).scene,null)
 assert.equal(sample(73,60*m,dry).scene.id,'snow')
})

test('stale gaps, different cities and source clearing break rain continuity',()=>{
 const wet=sample(65),dry=sample(3,30*m,wet)
 assert.notEqual(sample(3,90*m,dry).scene?.id,'rain-clears')
 const city={...source,cityId:'demo-b'}
 const switched=run(60*m,{source:city,current:obs(3,60*m,city)},dry)
 assert.notEqual(switched.scene?.id,'rain-clears')
 assert.equal(run(60*m,{source:null},dry).cache,null)
})

test('forecasts are opt-in future-only scenes, never current particles, clothing or warnings',()=>{
 for(const [code,id] of [[61,'forecast-rain'],[97,'forecast-rain'],[86,'forecast-snow']]){
  const forecast=fc(code)
  const next=run(0,{forecast})
  assert.equal(next.scene.id,id)
  assert.equal(next.scene.kind,'forecast')
  assert.equal(next.scene.validAt,forecast.validAt)
  assert.match(next.scene.label,/可能/)
  assert.doesNotMatch(next.scene.label,/预警|寒潮/)
  assert.ok(!('outfit' in next.scene))
  assert.equal(run(2*hour,{forecast},next).scene,null)
  assert.equal(run(0,{forecast,forecastEnabled:false}).scene,null)
 }
 for(const forecast of [obs(61),fc(88),fc(63,1),fc(63,-hour,{expiresAt:now+hour}),fc(73,0,{validAt:now}),
    fc(63,0,{validAt:now+6*hour+1}),fc(65,0,{cityId:'demo-b'}),fc(65,0,{expiresAt:now})]){
  assert.equal(run(0,{forecast}).scene,null)
 }
})

test('a cooling forecast uses a fresh comparison and does not make the cat cold now',()=>{
 const forecast=fc(3,30*m,{temperatureC:11})
 const first=sample(3)
 const result=run(30*m,{current:obs(3,30*m),forecast},first)
 assert.equal(result.scene.id,'forecast-cold')
 assert.equal(result.scene.kind,'forecast')
 assert.equal(run(30*m,{forecast}).scene,null)
 assert.equal(run(30*m,{forecast:fc(3,30*m,{temperatureC:20})},first).scene,null)
 assert.equal(run(30*m,{forecast},sample(0,0,null,{temperatureC:10})).scene,null)
})

test('forecast updates do not restart a forecast and cannot hide a change in current weather',()=>{
 const first=run(0,{forecast:fc(71)})
 for(const forecast of [fc(75,30*m),fc(65,-m),fc(65),fc(65,30*m)]){
  assert.equal(run(30*m,{forecast},first).scene,null)
 }
 assert.equal(run(2*hour,{forecast:fc(65,2*hour)},first).scene.id,'forecast-rain')
 const both=run(30*m,{current:obs(95,30*m),forecast:fc(75,30*m)},first)
 assert.equal(both.scene.id,'thunder')
 assert.equal(run(60*m,{current:obs(95,60*m),forecast:fc(61,60*m)},both).scene,null)
})

test('forecast issues consumed silently stay consumed; stale reports cannot become current weather',()=>{
 const first=run(0,{forecast:fc(61),canPlay:false})
 assert.equal(run(20*m,{forecast:fc(61)},first).scene,null)
 assert.equal(run(30*m,{forecast:fc(61,30*m)},first).scene,null)
 const current=run(30*m,{current:obs(61,30*m)},first)
 assert.equal(current.scene.id,'light-rain')
})

test('wardrobe keeps the original four condition classes, plus strong thunderstorms in rain',()=>{
 for(const [group,codes] of Object.entries({
  clear:[0],cloudy:[1,2,3,45,48],snow:[71,73,75,77,85,86],
  rain:[51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,97,99],
 })){
  for(const code of codes)assert.equal(theatre.wmoCondition(code),group)
 }
 for(const unknown of [null,undefined,'0',NaN,98])assert.equal(theatre.wmoCondition(unknown),null)
})

test('UV staging needs a daytime UV reading; high temperature is a different visual',()=>{
 assert.equal(sample(0).scene.id,'sunny')
 assert.equal(sample(0,0,null,{uvIndex:9,isDay:false}).scene.id,'clear-night')
 assert.equal(sample(0,0,null,{uvIndex:6}).scene.id,'hot')
 assert.equal(sample(0,0,null,{uvIndex:6}).scene.intensity,'light')
 assert.equal(sample(0,0,null,{temperatureC:34}).scene.intensity,'heavy')
})

test('a change of precipitation intensity matters even when the same scene is reused',()=>{
 for(const [light,heavy] of [[51,55],[56,57],[66,67],[85,86],[96,99]]){
  const second=sample(heavy,30*m,sample(light))
  assert.equal(second.scene?.intensity,'heavy','WW '+light+' → '+heavy)
  assert.equal(sample(heavy,hour,second).scene,null)
 }
})

test('a first forecast cannot outrank a new observation, and returning from quiet cannot resurrect a skipped transition',()=>{
 const first=run(0,{current:obs(0),forecast:fc(61)})
 assert.equal(first.scene.kind,'observation')
 assert.equal(run(30*m,{current:obs(0,30*m),forecast:fc(61,30*m)},first).scene,null)
 const dry=sample(0,30*m,sample(61))
 const clear=run(hour,{current:obs(0,hour),canPlay:false},dry)
 assert.equal(clear.scene,null)
 assert.equal(sample(0,90*m,clear).scene,null)
})
