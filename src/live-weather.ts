import {wmoCondition as condition,type TheatreObservation,type TheatreForecast} from './weather-theatre-state.ts'
import type {WeatherFact,WeatherSample,WeatherSource} from './weather-wardrobe'

export type WeatherPlace = Readonly<{kind:'city'|'nearby';cityId:string;label:string;latitude:number;longitude:number}>
type Current = Extract<WeatherFact,{kind:'observation'}>
type Future = Extract<WeatherFact,{kind:'forecast'}>
export type WeatherReport = Readonly<{current:Current;forecast:Future|null;timeZone:string;theatre?:{current:TheatreObservation;forecast:TheatreForecast|null}}>
const hour=3_600_000
const finite=(s:unknown):s is number=>typeof s==='number'&&Number.isFinite(s)
const coords=(lat:unknown,lon:unknown):boolean=>finite(lat)&&Math.abs(lat)<=90&&finite(lon)&&Math.abs(lon)<=180
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{}
const clean=(s:unknown,n=80)=>typeof s==='string'?s.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,n):''
export const weatherSource=(p:WeatherPlace):WeatherSource=>({provider:'open-meteo',cityId:p.cityId})

export function coarseArea(latitude:number,longitude:number):WeatherPlace|null{
 if(!coords(latitude,longitude))return null
 const lat=Math.trunc(latitude*10)||0,lon=Math.trunc(longitude*10)||0
 return {kind:'nearby',cityId:'nearby-'+lat+'-'+lon,label:'定位地区',latitude:lat/10,longitude:lon/10}
}
export function readPlace(raw:unknown):WeatherPlace|null{
 const {kind,cityId,label,latitude,longitude}=obj(raw)
 if(!finite(latitude)||!finite(longitude)||!coords(latitude,longitude))return null
 if(kind==='nearby'){
  const area=coarseArea(latitude,longitude)
  return area&&area.latitude===latitude&&area.longitude===longitude&&area.cityId===cityId?area:null
 }
 if(kind==='city'&&typeof cityId==='string'&&/^\d{1,16}$/.test(cityId)&&clean(label,140)){
  return {kind,cityId,label:clean(label,140),latitude,longitude}
 }
 return null
}
export function searchURL(query:string):URL|null{
 const cleanQuery=clean(query)
 if(cleanQuery.length<2)return null
 const url=new URL('https://geocoding-api.open-meteo.com/v1/search')
 url.search=new URLSearchParams({name:cleanQuery,count:'8',language:'zh',format:'json'}).toString()
 return url
}
export function forecastURL(p:WeatherPlace):URL{
 const url=new URL('https://api.open-meteo.com/v1/forecast')
 url.search=new URLSearchParams({latitude:String(p.latitude),longitude:String(p.longitude),current:'temperature_2m,weather_code,is_day,wind_speed_10m,wind_gusts_10m,relative_humidity_2m,uv_index',
  hourly:'temperature_2m,weather_code',forecast_hours:'7',timeformat:'unixtime',timezone:'auto',temperature_unit:'celsius'}).toString()
 return url
}
export function parseSearch(raw:unknown):WeatherPlace[]{
 const values=obj(raw).results
 if(!Array.isArray(values))return []
 const picks=new Map<string,WeatherPlace>()
 for(const x of values.slice(0,20)){
  const {id,name,admin1,country,latitude,longitude}=obj(x)
  if(!Number.isSafeInteger(id)||!clean(name))continue
  const item=readPlace({kind:'city',cityId:String(id),label:[clean(name),clean(admin1),clean(country)].filter(Boolean).join(' · '),latitude,longitude})
  if(item&&!picks.has(item.cityId))picks.set(item.cityId,item)
 }
 return [...picks.values()].slice(0,8)
}
const temp=(t:unknown):t is number=>finite(t)&&t>=-100&&t<=80
const time=(t:unknown)=>Number.isSafeInteger(t)&&Number(t)>0?Number(t)*1000:NaN

export function parseReport(raw:unknown,p:WeatherPlace,receivedAt:number):WeatherReport|null{
 const root=obj(raw),current=obj(root.current),hourly=obj(root.hourly),source=weatherSource(p)
 const observedAt=time(current.time),temperatureC=current.temperature_2m,weather=condition(current.weather_code)
 if(!Number.isSafeInteger(receivedAt)||!finite(observedAt)||observedAt>receivedAt||receivedAt-observedAt>=hour||!temp(temperatureC)||!weather)return null
 const observation:Current={...source,kind:'observation',condition:weather,temperatureC,observedAt,expiresAt:observedAt+hour}
 const times=hourly.time,temps=hourly.temperature_2m,codes=hourly.weather_code
 const candidates:(Future & {code:number})[]=[]
 if(Array.isArray(times)&&Array.isArray(temps)&&Array.isArray(codes)){
  for(const [i,t] of times.slice(0,12).entries()){
   const validAt=time(t),c=condition(codes[i]),deg:unknown=temps[i]
   if(!finite(validAt)||validAt<=receivedAt||validAt-receivedAt>6*hour||!c||!temp(deg))continue
   // Open-Meteo does not expose issue time on this aggregate; use retrieval time
   // strictly as the wardrobe policy's local freshness clock, never a shown API issue time.
   candidates.push({...source,kind:'forecast',issuedAt:receivedAt,validAt,expiresAt:Math.min(validAt,receivedAt+hour),temperatureC:deg,condition:c,code:Number(codes[i])})
  }
 }
 candidates.sort((a,b)=>a.validAt-b.validAt)
 const chosenForecast=candidates.find(c=>((c.condition==='rain'||c.condition==='snow')&&c.condition!==weather)||(c.temperatureC<=12&&temperatureC>12)||(c.temperatureC>=28&&temperatureC<28))??candidates[0]??null
 const forecast=chosenForecast?(({code,...fact})=>fact)(chosenForecast):null
 const numeric=(input:unknown,min:number,max:number):number|null=>finite(input)&&input>=min&&input<=max?input:null
 const theatre={
  current:{...observation,code:Number(current.weather_code),isDay:current.is_day===0?false:current.is_day===1?true:null,
   windKmh:numeric(current.wind_speed_10m,0,500),gustKmh:numeric(current.wind_gusts_10m,0,500),
   humidity:numeric(current.relative_humidity_2m,0,100),uvIndex:numeric(current.uv_index,0,30)},
  forecast:chosenForecast,
 }
 const tz=clean(root.timezone,64)
 let timeZone='UTC'
 try{if(tz){new Intl.DateTimeFormat('en',{timeZone:tz});timeZone=tz}}catch{}
 return {current:observation,forecast,timeZone,theatre}
}
export function liveSample(report:WeatherReport|null,now:number):WeatherSample{
 if(!report)return {}
 return {observation:report.current.expiresAt>now?report.current:undefined,
         forecast:report.forecast&&report.forecast.expiresAt>now?report.forecast:undefined}
}

export function requestArea(geo:Pick<Geolocation,'getCurrentPosition'>):Promise<WeatherPlace|null>{
 return new Promise((resolve,reject)=>{
  geo.getCurrentPosition(({coords})=>resolve(coarseArea(coords.latitude,coords.longitude)),
   err=>reject(err),{enableHighAccuracy:false,maximumAge:0,timeout:8_000})
 })
}

