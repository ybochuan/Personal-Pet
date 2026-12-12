import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DEFAULT_WARDROBE,normalizeWeather,stepWardrobe} from '../src/weather-wardrobe.ts'
import {MINUTE as m,NOW as now,SOURCE as source,fakeProvider} from './fixtures/wardrobe-weather.mjs'

const enabled={source,outfit:'auto',forecastNotices:true}
const {observation,forecast}=fakeProvider(source,now)
const run=(input={},cache,settings=enabled)=>stepWardrobe(settings,{now,canNotify:true,...input},cache)
const plain={outfit:'plain',prop:null}

test('no implicit location or network: a selected provider and matching city are mandatory',()=>{
  assert.equal(DEFAULT_WARDROBE.source,null)
  assert.equal(DEFAULT_WARDROBE.forecastNotices,false)
  for(const selected of [null,{...source,cityId:''},{...source,provider:'https://invalid.test'},
    {...source,lat:9},{...source,cityId:'other'},{...source,provider:'other'}]){
    const step=run({observation:{...observation,temperatureC:1},forecast},undefined,{...enabled,source:selected})
    assert.deepEqual(step.layer,plain)
    assert.equal(step.forecastHint,null)
    assert.equal(step.cache?.observation??null,null)
    assert.equal(step.cache?.forecast??null,null)
  }
  assert.deepEqual(fakeProvider(null,now),{})
})

test('valid observations and forecasts retain separate time and source metadata',()=>{
  assert.deepEqual(normalizeWeather(observation,source,now),observation)
  assert.deepEqual(normalizeWeather(forecast,source,now),forecast)
  const {cache}=run({observation,forecast})
  assert.deepEqual(cache.observation,observation)
  assert.deepEqual(cache.forecast,forecast)
  assert.notEqual(cache.observation,observation)
  assert.notEqual(cache.forecast,forecast)
})

test('incomplete, untrusted, impossible or future-issued facts cannot produce actions',()=>{
  for(const raw of [null,[],{},true,'rain',{...observation,kind:'forecast'},{...observation,condition:'unknown'},
    {...observation,temperatureC:'21'},{...observation,temperatureC:NaN},{...observation,temperatureC:Infinity},
    {...observation,temperatureC:-101},{...observation,temperatureC:81},{...observation,cityId:'demo-city-b'},
    {...observation,provider:'other'},{...observation,observedAt:now+1},{...observation,observedAt:now-0.1},
    {...observation,expiresAt:'later'},{...observation,expiresAt:undefined},{...observation,expiresAt:now},
    {...observation,url:'https://invalid.test'},{...observation,issuedAt:now},{...forecast,observedAt:now},
    {...forecast,issuedAt:now+1},{...forecast,validAt:now},{...forecast,validAt:now+24*60*m},
    {...forecast,condition:undefined},{...forecast,issuedAt:undefined},{...forecast,temperatureC:null}]){
    assert.equal(normalizeWeather(raw,source,now),null,JSON.stringify(raw))
  }
  const crossed=run({observation:forecast,forecast:observation})
  assert.deepEqual(crossed.layer,plain)
  assert.equal(crossed.forecastHint,null)
  assert.equal(crossed.cache.observation,null)
  assert.equal(crossed.cache.forecast,null)
})

test('source expiry and independent hard age caps are enforced even if provider says valid forever',()=>{
  const far=now+2*24*60*m
  const obs={...observation,expiresAt:far}
  const fc={...forecast,expiresAt:far,validAt:now+12*60*m}
  assert.equal(normalizeWeather(obs,source,now).expiresAt,observation.observedAt+60*m)
  assert.equal(normalizeWeather(fc,source,now).expiresAt,forecast.issuedAt+360*m)
  assert.equal(normalizeWeather(obs,source,obs.observedAt+60*m),null)
  assert.equal(normalizeWeather(fc,source,fc.issuedAt+360*m),null)
  assert.equal(normalizeWeather(observation,source,observation.expiresAt),null)
  assert.equal(normalizeWeather(forecast,source,forecast.expiresAt),null)
  assert.equal(normalizeWeather({...forecast,expiresAt:far},source,forecast.validAt),null)
  assert.equal(run({forecast:{...fc,issuedAt:now-360*m}}).forecastHint,null)
})

test('forecast-only warning never dresses the pet, including on reaching its prediction time',()=>{
  for(const [change,expected] of [[{},'rain-soon'],[{condition:'cloudy',temperatureC:9},'cold-soon'],
    [{condition:'clear',temperatureC:30},'hot-soon']]){
    const fc={...forecast,...change,expiresAt:now+180*m}
    const first=run({forecast:fc})
    assert.deepEqual(first.layer,plain)
    assert.equal(first.basis,'default')
    assert.equal(first.forecastHint.kind,expected)
    assert.equal(first.forecastHint.validAt,forecast.validAt)
    const due=run({now:forecast.validAt,forecast:fc},first.cache)
    assert.deepEqual(due.layer,plain)
    assert.equal(due.forecastHint,null)
    assert.equal(due.cache.forecast,null)
  }
})

test('observed rain opens an independent umbrella; a fresh dry reading closes it',()=>{
  const snapshot=run({observation:{...observation,temperatureC:8,condition:'rain'},forecast})
  assert.deepEqual(snapshot.layer,{outfit:'scarf',prop:'umbrella'})
  assert.equal(snapshot.basis,'observed')
  assert.equal(snapshot.forecastHint,null)
  const dry=run({observation:{...observation,observedAt:now,temperatureC:8}},snapshot.cache)
  assert.deepEqual(dry.layer,{outfit:'scarf',prop:null})
  assert.equal(Object.hasOwn(dry.layer,'palette'),false)
})

test('hysteresis resists temperature chatter and releases at both thresholds',()=>{
  const temperatures=[13,12,12.1,14.9,15,27.9,28,27.9,25.1,25,2,36,4]
  const actual=[]
  let cache
  for(const [i,temperatureC] of temperatures.entries()){
    const t=now+i*m
    const result=run({now:t,observation:{...observation,observedAt:t,expiresAt:t+10*m,temperatureC}},cache)
    cache=result.cache
    actual.push(result.layer.outfit)
  }
  assert.deepEqual(actual,['plain','scarf','scarf','scarf','plain','plain','sunhat','sunhat','sunhat','plain','scarf','sunhat','scarf'])
})

test('cache refuses older and same-time replacements, expires without extending lifetime on read',()=>{
  const wet={...observation,condition:'rain',temperatureC:9}
  const first=run({observation:wet,forecast})
  for(const incoming of [undefined,{},observation,{...observation,observedAt:now-6*m}]){
    const cached=run({now:now+m,observation:incoming,forecast:{...forecast,issuedAt:now-20*m}},first.cache)
    assert.deepEqual(cached.layer,first.layer)
    assert.equal(cached.forecastHint,null)
    assert.equal(cached.cache.observation.expiresAt,wet.expiresAt)
    assert.equal(cached.cache.forecast.issuedAt,forecast.issuedAt)
  }
  const stale=run({now:wet.expiresAt},first.cache)
  assert.deepEqual(stale.layer,plain)
  assert.equal(stale.cache.observation,null)
  assert.equal(stale.forecastHint,null)
  assert.ok(stale.cache.forecast)
  const old=run({now:forecast.expiresAt},stale.cache)
  assert.equal(old.cache.forecast,null)
  assert.equal(old.forecastHint,null)
})

test('quiet, missing opt-in and hidden gates suppress alerts with no delayed replay',()=>{
  for(const [settings,gate] of [[enabled,false],[enabled,undefined],[{...enabled,forecastNotices:false},true]]){
    const initial=run({forecast,canNotify:gate},undefined,settings)
    assert.equal(initial.forecastHint,null)
    assert.equal(run({now:now+m,forecast},initial.cache).forecastHint,null)
  }
  const first=run({forecast})
  assert.equal(first.forecastHint.kind,'rain-soon')
  const next=run({now:now+5*m,forecast:fakeProvider(source,now+5*m).forecast},first.cache)
  assert.equal(next.forecastHint,null)
  const later=run({now:now+120*m,forecast:fakeProvider(source,now+120*m).forecast},next.cache)
  assert.equal(later.forecastHint.kind,'rain-soon')
})

test('city or provider change, disabled source and clock rollback discard cached conditions',()=>{
  const first=run({observation:{...observation,temperatureC:9,condition:'rain'},forecast})
  for(const selected of [null,{...source,cityId:'other'},{...source,provider:'other'}]){
    const changed=run({},first.cache,{...enabled,source:selected})
    assert.deepEqual(changed.layer,plain)
    assert.equal(changed.cache?.forecast??null,null)
    assert.equal(changed.forecastHint,null)
  }
  for(const t of [now-1,NaN,Infinity,0]){
    const step=run({now:t},first.cache)
    assert.deepEqual(step.layer,plain)
    assert.equal(step.forecastHint,null)
  }
})

test('seasonal fallback uses an explicit zone and hemisphere only, never a system location',()=>{
  const january={timeZone:'UTC',hemisphere:'north'}
  const choose=(calendar,t=now)=>run({now:t},undefined,{...DEFAULT_WARDROBE,calendar})
  assert.equal(choose(january).layer.outfit,'scarf')
  assert.equal(choose({...january,hemisphere:'south'}).layer.outfit,'sunhat')
  assert.equal(choose(january,Date.UTC(2026,5,15)).layer.outfit,'sunhat')
  assert.deepEqual(choose(january,Date.UTC(2026,3,15)).layer,plain)
  const nearBoundary=Date.UTC(2026,10,30,20)
  assert.deepEqual(choose(january,nearBoundary).layer,plain)
  assert.equal(choose({...january,timeZone:'Etc/GMT-8'},nearBoundary).layer.outfit,'scarf')
  assert.deepEqual(choose({...january,timeZone:'not-a-zone'}).layer,plain)
  assert.deepEqual(choose({hemisphere:'north'}).layer,plain)
  const stale=run({observation:{...observation,condition:'rain',expiresAt:now},forecast:{...forecast,expiresAt:now}},
    undefined,{...enabled,calendar:january})
  assert.equal(stale.basis,'season')
  assert.deepEqual(stale.layer,{outfit:'scarf',prop:null})
  assert.equal(stale.forecastHint,null)
})

test('fixed outfit wins over live weather and seasonal fallback; forecast notices remain separate',()=>{
  const fixed={...enabled,outfit:'sunhat',calendar:{hemisphere:'north',timeZone:'UTC'}}
  const cold=run({observation:{...observation,temperatureC:4,condition:'rain'}},undefined,fixed)
  assert.equal(cold.basis,'fixed')
  assert.deepEqual(cold.layer,{outfit:'sunhat',prop:null})
  const warm=run({observation,forecast},undefined,fixed)
  assert.equal(warm.forecastHint.kind,'rain-soon')
  assert.deepEqual(warm.layer,cold.layer)
})

test('long offline intervals do not carry stale thermal hysteresis into new observations',()=>{
  const old=run({observation:{...observation,temperatureC:4,condition:'rain'}})
  const t=now+24*60*m
  const next=run({now:t,observation:{...observation,observedAt:t,expiresAt:t+30*m,temperatureC:13}},old.cache)
  assert.equal(next.basis,'observed')
  assert.deepEqual(next.layer,plain)
})

test('clock rollback cannot replay an alert or resurface an expired condition',()=>{
  const first=run({observation:{...observation,temperatureC:4},forecast})
  const reset=run({now:now-m,forecast},first.cache)
  assert.equal(reset.forecastHint,null)
  assert.deepEqual(reset.layer,plain)
  assert.equal(run({now:now+2*m,forecast},reset.cache).forecastHint,null)
})

test('an expired issue cannot be renewed by replaying it with only a later expiry',()=>{
  const first=run({observation:{...observation,condition:'rain'},forecast,canNotify:false})
  const t=now+46*m
  const expired=run({now:t},first.cache)
  const replay=run({now:t,observation:{...observation,condition:'rain',expiresAt:t+30*m},
    forecast:{...forecast,expiresAt:t+30*m}},expired.cache)
  assert.equal(replay.forecastHint,null)
  assert.equal(replay.cache.forecast,null)
  assert.equal(replay.cache.observation,null)
  assert.deepEqual(replay.layer,plain)
})

test('fresh observations take priority over the calendar; invalid forecasts do not discard them',()=>{
  const calendar={timeZone:'UTC',hemisphere:'north'}
  const fresh=run({observation:{...observation,condition:'rain'},forecast:{...forecast,expiresAt:now}},
    undefined,{...enabled,calendar})
  assert.equal(fresh.basis,'observed')
  assert.deepEqual(fresh.layer,{outfit:'plain',prop:'umbrella'})
  assert.equal(fresh.forecastHint,null)
  const expired=run({now:observation.expiresAt},fresh.cache,{...enabled,calendar})
  assert.equal(expired.basis,'season')
  assert.deepEqual(expired.layer,{outfit:'scarf',prop:null})
})
