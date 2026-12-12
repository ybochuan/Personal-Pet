import {test} from 'node:test'
import assert from 'node:assert/strict'
import {coarseArea,searchURL,forecastURL,readPlace,parseSearch,parseReport,liveSample,requestArea} from '../src/live-weather.ts'

const now=Date.UTC(2026,11,12,13,30)
const city={kind:'city',cityId:'1795565',label:'深圳 · 广东',latitude:22.54,longitude:114.06}
test('one-shot location is immediately reduced to a coarse area and raw coordinates cannot be restored',()=>{
 const area=coarseArea(22.543897,-114.062493)
 assert.deepEqual(area,{kind:'nearby',cityId:'nearby-225--1140',label:'定位地区',latitude:22.5,longitude:-114})
 assert.deepEqual(readPlace(area),area)
 assert.equal(readPlace({...area,latitude:22.543897}),null)
 assert.equal(coarseArea(NaN,0),null)
})
test('only explicit query text is encoded and destinations are fixed',()=>{
 assert.equal(searchURL('  '),null)
 const s=searchURL('深圳 &x=1')
 assert.equal(s.origin,'https://geocoding-api.open-meteo.com')
 assert.equal(s.searchParams.get('name'),'深圳 &x=1')
 assert.equal(s.searchParams.get('x'),null)
 const f=forecastURL(city)
 assert.equal(f.origin,'https://api.open-meteo.com')
 assert.equal(f.searchParams.get('timeformat'),'unixtime')
 assert.equal(f.searchParams.get('latitude'),'22.54')
})
test('search ignores malformed choices and de-duplicates by provider city ID',()=>{
 const good={id:1795565,name:'深圳',admin1:'广东',latitude:22.54,longitude:114.06}
 assert.deepEqual(parseSearch({results:[good,{...good,latitude:90.1},good]}),[city])
})
function payload(currentCode=0){
 return {timezone:'Asia/Shanghai',current:{time:(now-10*60_000)/1000,temperature_2m:20,weather_code:currentCode},
  hourly:{time:[now-2_000,now+30*60_000,now+90*60_000].map(x=>x/1000),temperature_2m:[19,20,18],weather_code:[0,0,61]}}
}
test('preview rain chooses a future hour and cannot be confused with current weather',()=>{
 const report=parseReport(payload(),city,now)
 assert.equal(report.current.condition,'clear')
 assert.equal(report.timeZone,'Asia/Shanghai')
 assert.equal(report.forecast.condition,'rain')
 assert.equal(report.forecast.validAt,now+90*60_000)
 assert.equal(liveSample(report,now).observation.condition,'clear')
 assert.equal(liveSample(report,now+60*60_000).observation,undefined)
 assert.equal(parseReport(payload(999),city,now),null)
 assert.equal(parseReport({current:{...payload().current,time:(now+90*60_000)/1000}},city,now),null)
 assert.equal(parseReport(payload(96),city,now).current.condition,'rain')
})

test('one-shot system location returns only the coarse area and respects refusal',async()=>{
 const mock={getCurrentPosition(ok,_fail,options){
  assert.deepEqual(options,{enableHighAccuracy:false,maximumAge:0,timeout:8000})
  ok({coords:{latitude:22.543897,longitude:114.062493,accuracy:12}})
 }}
 assert.deepEqual(await requestArea(mock),coarseArea(22.543897,114.062493))
 await assert.rejects(requestArea({getCurrentPosition(_ok,fail){fail({code:1})}}),{code:1})
})


test('keeps original 97 severe thunder and daylight while legacy wardrobe receives no extra fields',()=>{
 const raw=payload(97)
 raw.current.is_day=0
 raw.current.wind_gusts_10m=54
 raw.current.relative_humidity_2m=82
 raw.current.uv_index=0
 const out=parseReport(raw,city,now)
 assert.equal(out.theatre.current.code,97)
 assert.equal(out.theatre.current.isDay,false)
 assert.equal(out.theatre.current.gustKmh,54)
 assert.equal(out.theatre.current.humidity,82)
 assert.equal(liveSample(out,now).observation.condition,'rain')
 assert.equal('code' in liveSample(out,now).observation,false)
 assert.equal('code' in liveSample(out,now).forecast,false)
})
test('snow forecast has its independent code and never changes current observations',()=>{
 const raw=payload()
 raw.hourly.weather_code=[0,0,85]
 const out=parseReport(raw,city,now)
 assert.equal(out.current.condition,'clear')
 assert.equal(out.theatre.forecast.code,85)
 assert.equal(out.forecast.condition,'snow')
})
