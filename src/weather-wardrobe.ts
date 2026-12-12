// Pure decision layer. The caller supplies the selected city, time, and opt-in weather sample.
// No location lookup, timers, network, persistence, renderer or palette dependency.
export type WeatherSource=Readonly<{provider:string;cityId:string}>
type Common=WeatherSource & {temperatureC:number;condition:'clear'|'cloudy'|'rain'|'snow';expiresAt:number}
type Observation=Readonly<Common & {kind:'observation';observedAt:number}>
type Forecast=Readonly<Common & {kind:'forecast';issuedAt:number;validAt:number}>
export type WeatherFact=Observation|Forecast
export type WeatherSample={observation?:unknown;forecast?:unknown}
export type WeatherProvider=(source:WeatherSource,now:number)=>WeatherSample
type Outfit='plain'|'scarf'|'sunhat'
type Calendar={timeZone:string;hemisphere:'north'|'south'}
export type WardrobeSettings={
  source:WeatherSource|null
  outfit:'auto'|Outfit
  calendar?:Calendar
  forecastNotices:boolean
}
export const DEFAULT_WARDROBE:Readonly<WardrobeSettings>=Object.freeze({source:null,outfit:'auto',forecastNotices:false})
export type WeatherCache=Readonly<{
  source:WeatherSource;checkedAt:number
  observation:Observation|null;forecast:Forecast|null
  lastObservedAt:number;lastIssuedAt:number;lastNoticeAt:number|null
  thermal:Outfit
}>
export type WardrobeDecision={
  layer:{outfit:Outfit;prop:'umbrella'|null}
  basis:'fixed'|'observed'|'season'|'default'
  forecastHint:({kind:'rain-soon'|'cold-soon'|'hot-soon'} & Omit<Forecast,'kind'>)|null
  cache:WeatherCache|null
}

const hour=3_600_000
const stamp=(v:unknown):v is number=>typeof v==='number' && Number.isSafeInteger(v) && v>0 && v<=8.64e15
const record=(v:unknown):v is Record<string,unknown>=>!!v && typeof v==='object' && Object.getPrototypeOf(v)===Object.prototype
const chosen=(v:unknown):v is WeatherSource=>record(v) && Object.keys(v).length===2 &&
  typeof v.provider==='string' && /^[a-z][a-z0-9-]{0,31}$/.test(v.provider) &&
  typeof v.cityId==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v.cityId)
const same=(a:WeatherSource,b:WeatherSource)=>a.cityId===b.cityId && a.provider===b.provider
const commonFields=['kind','provider','cityId','temperatureC','condition','expiresAt']

// All times are UTC epoch milliseconds. Reading a cached fact never advances its source clock.
export function normalizeWeather(raw:unknown,source:WeatherSource|null,now:number):WeatherFact|null{
  if(!stamp(now)||!chosen(source)||!record(raw))return null
  const {kind,provider,cityId,condition,temperatureC,expiresAt,observedAt,issuedAt,validAt}=raw
  if(provider!==source.provider||cityId!==source.cityId||!stamp(expiresAt)||expiresAt<=now)return null
  if(typeof temperatureC!=='number'||!Number.isFinite(temperatureC)||temperatureC< -100||temperatureC>80)return null
  if(condition!=='clear'&&condition!=='cloudy'&&condition!=='rain'&&condition!=='snow')return null
  const fields=kind==='observation'?[...commonFields,'observedAt']:[...commonFields,'issuedAt','validAt']
  if(Object.keys(raw).length!==fields.length||!fields.every(k=>Object.hasOwn(raw,k)))return null
  if(kind==='observation' && stamp(observedAt) && observedAt<=now && now-observedAt<hour){
    return {kind,provider,cityId,temperatureC,condition,observedAt,expiresAt:Math.min(expiresAt,observedAt+hour)}
  }
  if(kind==='forecast' && stamp(issuedAt) && issuedAt<=now && now-issuedAt<6*hour &&
    stamp(validAt) && validAt>now && validAt-issuedAt<=24*hour){
    return {kind,provider,cityId,temperatureC,condition,issuedAt,validAt,expiresAt:Math.min(expiresAt,issuedAt+6*hour,validAt)}
  }
  return null
}

function dress(c:number,previous:Outfit):Outfit{
  if(c<=12 || previous==='scarf' && c<15)return 'scarf'
  if(c>=28 || previous==='sunhat' && c>25)return 'sunhat'
  return 'plain'
}

function seasonal(calendar:Calendar|undefined,now:number):Outfit|null {
  if(!stamp(now)||!calendar||typeof calendar.timeZone!=='string'||!calendar.timeZone||calendar.timeZone.length>64)return null
  if(calendar.hemisphere!=='north'&&calendar.hemisphere!=='south')return null
  try {
    const month=Number(new Intl.DateTimeFormat('en-US',{timeZone:calendar.timeZone,month:'numeric'}).format(now))
    const winter=month===12||month<=2,summer=month>=6&&month<=8
    if(!winter&&!summer)return 'plain'
    return winter===(calendar.hemisphere==='north')?'scarf':'sunhat'
  }catch{return null}
}

function warn(fc:Forecast,obs:Observation|null):WardrobeDecision['forecastHint']{
  if(fc.condition==='rain'&&obs?.condition!=='rain')return {...fc,kind:'rain-soon'}
  if(fc.temperatureC<=12&&(!obs||obs.temperatureC>12))return {...fc,kind:'cold-soon'}
  if(fc.temperatureC>=28&&(!obs||obs.temperatureC<28))return {...fc,kind:'hot-soon'}
  return null
}

export function stepWardrobe(settings:WardrobeSettings,input:WeatherSample & {now:number;canNotify?:boolean},
  previous?:WeatherCache|null):WardrobeDecision{
  const {now}=input,{source,outfit}=settings
  let cache:WeatherCache|null=null
  let forecastHint:WardrobeDecision['forecastHint']=null
  if(chosen(source)&&stamp(now)){
    const matching=previous&&same(source,previous.source)?previous:null
    const rollback=matching!==null&&matching.checkedAt>now
    const old=rollback?null:matching
    const incoming=normalizeWeather(input.observation,source,now)
    const prediction=normalizeWeather(input.forecast,source,now)
    const fresh=incoming?.kind==='observation' && incoming.observedAt>(old?.lastObservedAt??0)
    const updated=prediction?.kind==='forecast' && prediction.issuedAt>(old?.lastIssuedAt??0)
    const observation=fresh?incoming:old?.observation&&old.observation.expiresAt>now?old.observation:null
    const forecast=updated?prediction:old?.forecast&&old.forecast.expiresAt>now?old.forecast:null
    const priorOutfit=old?.observation&&old.observation.expiresAt>=now?old.thermal:'plain'
    const thermal=observation?dress(observation.temperatureC,priorOutfit):'plain'
    const last=old?.lastNoticeAt??null
    // An issue seen while quiet or hidden is consumed, never replayed on return.
    if(updated && !rollback && settings.forecastNotices===true && input.canNotify===true && (last===null||now-last>=2*hour)){
      forecastHint=warn(prediction,observation)
    }
    cache={
      source:{...source},checkedAt:now,observation,forecast,thermal,
      lastObservedAt:observation?.observedAt??old?.lastObservedAt??0,
      lastIssuedAt:forecast?.issuedAt??old?.lastIssuedAt??0,
      lastNoticeAt:forecastHint?now:last
    }
  }
  const result={cache,forecastHint}
  if(outfit==='plain'||outfit==='scarf'||outfit==='sunhat')return {...result,basis:'fixed',layer:{outfit,prop:null}}
  if(cache?.observation){
    const prop=cache.observation.condition==='rain'?'umbrella':null
    return {...result,basis:'observed',layer:{outfit:cache.thermal,prop}}
  }
  const fallback=seasonal(settings.calendar,now)
  return {...result,basis:fallback?'season':'default',layer:{outfit:fallback??'plain',prop:null}}
}
