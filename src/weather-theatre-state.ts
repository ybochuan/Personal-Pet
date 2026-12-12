// Open-Meteo's 29 WW rows: https://open-meteo.com/en/docs#wmo-weather-interpretation-codes-ww
// Intensity drives animation only. None of these model codes is an official warning.
const ww = {
 0: ['sunny','moderate','晴','clear'],
 1: ['sunny','light','大致晴朗','cloudy'],
 2: ['passing-cloud','moderate','局部多云','cloudy'],
 3: ['overcast','moderate','阴天','cloudy'],
 45:['fog','moderate','雾','cloudy'],
 48:['rime-fog','moderate','冻雾','cloudy'],
 51:['drizzle','light','轻微毛毛雨','rain'],
 53:['drizzle','moderate','毛毛雨','rain'],
 55:['drizzle','heavy','密集毛毛雨','rain'],
 56:['freezing-drizzle','light','轻微冻毛毛雨','rain'],
 57:['freezing-drizzle','heavy','密集冻毛毛雨','rain'],
 61:['light-rain','light','小雨','rain'],
 63:['rain','moderate','中雨','rain'],
 65:['heavy-rain','heavy','大雨','rain'],
 66:['freezing-rain','light','小冻雨','rain'],
 67:['freezing-rain','heavy','强冻雨','rain'],
 71:['light-snow','light','小雪','snow'],
 73:['snow','moderate','中雪','snow'],
 75:['heavy-snow','heavy','大雪','snow'],
 77:['snow-grains','light','雪粒','snow'],
 80:['rain-showers','light','小阵雨','rain'],
 81:['rain-showers','moderate','中阵雨','rain'],
 82:['violent-showers','heavy','强阵雨','rain'],
 85:['snow-showers','light','小阵雪','snow'],
 86:['snow-showers','heavy','强阵雪','snow'],
 95:['thunder','moderate','雷雨','rain'],
 96:['hail','light','雷雨伴小冰雹','rain'],
 97:['severe-thunder','heavy','强雷雨','rain'],
 99:['hail','heavy','雷雨伴强冰雹','rain'],
} as const

export type WmoCode=keyof typeof ww
export const WMO_CODES=Object.freeze(Object.keys(ww).map(Number) as WmoCode[])
type Row=typeof ww[WmoCode]
export type WeatherSceneId=Row[0]|'clear-night'|'wind'|'hot'|'humid'|'cold'|'forecast-rain'|
 'forecast-snow'|'forecast-cold'|'rain-clears'|'sunset'
export type WeatherIntensity=Row[1]
export type WeatherScene=Readonly<{id:WeatherSceneId;intensity:WeatherIntensity;label:string}>
const known=(v:unknown):v is WmoCode=>typeof v==='number'&&Object.hasOwn(ww,v)
const daylight=(v:unknown)=>v===true||v===1?true:v===false||v===0?false:null

/** Keep the existing wardrobe's four groups independent of scene or daylight. */
export function wmoCondition(code:unknown):Row[3]|null{
 return known(code)?ww[code][3]:null
}

export function mapWmo(code:unknown,isDay?:unknown):WeatherScene|null{
 if(!known(code))return null
 const [id,intensity,label]=ww[code]
 if(id==='sunny'){
  const day=daylight(isDay)
  if(day===null)return null
  if(!day)return {id:'clear-night',intensity,label:'晴夜'}
 }
 return {id,intensity,label}
}

type Source=Readonly<{provider:string;cityId:string}>
type Fact=Source & Readonly<{code:number;temperatureC:number;expiresAt:number}>
export type TheatreObservation=Fact & Readonly<{
 kind:'observation';observedAt:number;isDay?:boolean|number|null
 windKmh?:number|null;gustKmh?:number|null;humidity?:number|null;uvIndex?:number|null
}>
export type TheatreForecast=Fact & Readonly<{kind:'forecast';issuedAt:number;validAt:number}>
export type WeatherTheatreInput=Readonly<{
 source:Source|null;now:number;current?:TheatreObservation|null;forecast?:TheatreForecast|null
 canPlay?:boolean;busy?:boolean;forecastEnabled?:boolean
}>
export type WeatherTheatreEvent=WeatherScene & Readonly<{code:WmoCode;expiresAt:number}> & (
 Readonly<{kind:'observation';observedAt:number;isDay:boolean|null}> |
 Readonly<{kind:'forecast';validAt:number}>
)

type Baseline=Readonly<{
 id:WeatherSceneId;intensity:WeatherIntensity;code:WmoCode;isDay:boolean|null;temperatureC:number;expiresAt:number
 // Hold the wet scene identity during a possible short break between showers.
 drySince:number|null
}>
export type WeatherTheatreCache=Readonly<{
 source:Source;checkedAt:number;observation:Baseline|null;lastObservedAt:number
 lastIssuedAt:number;forecastId:WeatherSceneId|null;forecastValidAt:number
 lastPlayedAt:number|null;lastForecastAt:number|null
}>
export type WeatherTheatreDecision=Readonly<{scene:WeatherTheatreEvent|null;cache:WeatherTheatreCache|null}>

const minute=60_000,hour=60*minute
const stamp=(v:number)=>Number.isSafeInteger(v)&&v>0&&v<=8.64e15
const same=(a:Source,b:Source)=>a.provider===b.provider&&a.cityId===b.cityId
const inRange=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&v>=min&&v<=max
const accepted=(v:Fact,s:Source,now:number):v is Fact & {code:WmoCode}=>
 same(v,s)&&known(v.code)&&stamp(v.expiresAt)&&v.expiresAt>now&&inRange(v.temperatureC,-100,80)

// Thresholds are local staging choices, not warning criteria. Rain, snow and fog
// have their own choreography and never start a second, competing scene.
function observedScene(o:TheatreObservation):WeatherScene|null{
 const mapped=mapWmo(o.code,o.isDay)
 if(!mapped||o.code>3)return mapped
 if(inRange(o.gustKmh,50,500))return {id:'wind',label:'阵风',intensity:'heavy'}
 if(inRange(o.windKmh,35,500))return {id:'wind',label:'大风',intensity:'moderate'}
 if(o.temperatureC<=12)return {id:'cold',label:'低温',intensity:'moderate'}
 if(o.temperatureC>=32)return {id:'hot',label:'高温',intensity:'heavy'}
 if(o.temperatureC>=26&&inRange(o.humidity,75,100))return {id:'humid',label:'闷热',intensity:'moderate'}
 if(daylight(o.isDay)&&inRange(o.uvIndex,6,30))return {id:'hot',label:'紫外线强',intensity:'light'}
 return mapped
}

function forecastScene(f:TheatreForecast & {code:WmoCode},current:Baseline|null):WeatherScene|null{
 const future=ww[f.code][3],present=current&&ww[current.code][3]
 if(future==='rain'&&present!=='rain')return {id:'forecast-rain',label:'可能下雨',intensity:'light'}
 if(future==='snow'&&present!=='snow')return {id:'forecast-snow',label:'可能下雪',intensity:'light'}
 if(current&&current.temperatureC>12&&f.temperatureC<=12&&current.temperatureC-f.temperatureC>=5)
  return {id:'forecast-cold',label:'可能明显降温',intensity:'light'}
 return null
}

/** Pure one-shot reduction. Feed the selected source and UTC milliseconds on the
 * existing weather clock, even while blocked. Keep the cache, never queue the scene.
 * Format forecast.validAt in the report's time zone, not the device time zone. */
export function stepWeatherTheatre(input:WeatherTheatreInput,previous?:WeatherTheatreCache|null):WeatherTheatreDecision{
 const {source,now,current:o,forecast:f}=input
 if(!source||typeof source.provider!=='string'||!(/^[a-z][a-z0-9-]{0,31}$/).test(source.provider)||
    typeof source.cityId!=='string'||!(/^[a-zA-Z0-9_-]{1,64}$/).test(source.cityId))return {scene:null,cache:null}
 const old=previous&&same(source,previous.source)?previous:null
 if(!stamp(now)||old&&now<old.checkedAt)return {scene:null,cache:old}
 const prior=old?.observation&&old.observation.expiresAt>now?old.observation:null
 let observation=prior,lastObservedAt=old?.lastObservedAt??0,lastIssuedAt=old?.lastIssuedAt??0
 let lastPlayedAt=old?.lastPlayedAt??null,lastForecastAt=old?.lastForecastAt??null
 let forecastId=old?.forecastId??null,forecastValidAt=old?.forecastValidAt??0
 let scene:WeatherTheatreEvent|null=null

 if(o?.kind==='observation'&&accepted(o,source,now)&&stamp(o.observedAt)&&o.observedAt>lastObservedAt&&
    o.observedAt<=now&&now-o.observedAt<hour){
  const base=observedScene(o)
  if(base){
   const isDay=daylight(o.isDay),expiresAt=Math.min(o.expiresAt,o.observedAt+hour)
   const wet=ww[o.code][3]==='rain',dry=!wet&&ww[o.code][3]!=='snow'
   const wasWet=prior&&ww[prior.code][3]==='rain'
   let drySince:number|null=null
   const change=base.id!==prior?.id||
    (base.id!=='sunny'&&base.id!=='clear-night'&&base.intensity!==prior.intensity)
   let next:WeatherScene|null=change?base:null
   if(dry&&prior&&(wasWet||prior.drySince!==null)){
    drySince=prior.drySince??o.observedAt
    next=null
    if(o.observedAt-drySince>=15*minute){
     next={id:'rain-clears',intensity:'light',label:'雨停了'}
     drySince=null
    }
   }else if(prior?.isDay===true&&isDay===false&&o.code<=3){
    next={id:'sunset',intensity:'light',label:'日落'}
   }
   const identity=drySince!==null&&prior?prior:base
   observation={code:o.code,id:identity.id,intensity:identity.intensity,isDay,expiresAt,temperatureC:o.temperatureC,drySince}
   lastObservedAt=o.observedAt
   if(next)scene={...next,kind:'observation',code:o.code,observedAt:o.observedAt,expiresAt,isDay}
  }
 }

 // The retrieval clock of this provider is not an official publication time.
 if(f?.kind==='forecast'&&accepted(f,source,now)&&stamp(f.issuedAt)&&f.issuedAt>lastIssuedAt&&
    f.issuedAt<=now&&now-f.issuedAt<hour&&stamp(f.validAt)&&f.validAt>now&&f.validAt-f.issuedAt<=6*hour){
  const next=forecastScene(f,observation)
  if(!scene&&input.forecastEnabled===true&&next&&(forecastId!==next.id||forecastValidAt<=now)&&
     (lastForecastAt===null||now-lastForecastAt>=2*hour)){
   scene={...next,kind:'forecast',code:f.code,validAt:f.validAt,expiresAt:Math.min(f.expiresAt,f.validAt,f.issuedAt+hour)}
  }
  lastIssuedAt=f.issuedAt
  forecastId=next?.id??null
  forecastValidAt=f.validAt
 }

 // Consume observations and issues even when higher-priority activity wins.
 if(input.canPlay!==true||input.busy||lastPlayedAt!==null&&now-lastPlayedAt<10*minute)scene=null
 if(scene)lastPlayedAt=now
 if(scene?.kind==='forecast')lastForecastAt=now
 return {scene,cache:{source:{provider:source.provider,cityId:source.cityId},checkedAt:now,observation,
  lastObservedAt,lastIssuedAt,forecastId,forecastValidAt,lastPlayedAt,lastForecastAt}}
}
