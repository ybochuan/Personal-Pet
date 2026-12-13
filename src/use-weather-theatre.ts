import {onScopeDispose,shallowRef,watch,type Ref} from 'vue'
import {mapWmo,stepWeatherTheatre,type WeatherIntensity,type WeatherSceneId,type WeatherTheatreCache,type WmoCode} from './weather-theatre-state'
import {weatherSource} from './live-weather'
import type {LiveWeather} from './use-live-weather'

export type WeatherPerformance={id:WeatherSceneId;code:WmoCode;intensity:WeatherIntensity;origin:'preview'|'live';label:string;serial:number;duration:number;isDay?:boolean|null}
const durations:Partial<Record<WeatherSceneId,number>>={
 drizzle:3000,'light-rain':3600,rain:3400,'heavy-rain':4000,'rain-showers':3200,'violent-showers':3200,
 fog:3400,'rime-fog':3400,'freezing-drizzle':3500,'freezing-rain':3500,'forecast-rain':2600,'rain-clears':3400,
 thunder:4000,'severe-thunder':5000,hail:4100,snow:3800,'heavy-snow':4500,'snow-showers':4100,
}
export const specialWeatherPresets={
 sunset:{id:'sunset',code:0,label:'日落',intensity:'moderate'},
 'rain-clears':{id:'rain-clears',code:61,label:'雨停',intensity:'moderate'},
 breeze:{id:'wind',code:0,label:'微风',intensity:'moderate'},
 gust:{id:'wind',code:0,label:'阵风',intensity:'heavy'},
 hot:{id:'hot',code:0,label:'高温',intensity:'heavy'},
 uv:{id:'hot',code:0,label:'强紫外线',intensity:'light'},
 humid:{id:'humid',code:3,label:'闷热',intensity:'moderate'},
 cold:{id:'cold',code:3,label:'低温',intensity:'moderate'},
 'forecast-rain':{id:'forecast-rain',code:61,label:'预报可能下雨',intensity:'moderate'},
 'forecast-snow':{id:'forecast-snow',code:71,label:'预报可能下雪',intensity:'moderate'},
 'forecast-cold':{id:'forecast-cold',code:3,label:'预报可能降温',intensity:'moderate'},
} as const
function isSpecial(x:string):x is keyof typeof specialWeatherPresets{return Object.hasOwn(specialWeatherPresets,x)}
export function useWeatherTheatre(weather:LiveWeather,blocked:Readonly<Ref<boolean>>,busy:Readonly<Ref<boolean>>,liveOwner:boolean){
 const performance=shallowRef<WeatherPerformance>()
 let timer:ReturnType<typeof setTimeout>|undefined,cache:WeatherTheatreCache|null=null,serial=0
 function stop(){
  if(timer!==undefined)clearTimeout(timer)
  timer=undefined;performance.value=undefined
 }
 function play(input:Omit<WeatherPerformance,'serial'|'duration'>,freshFor=Infinity){
  if(freshFor<=0)return
  stop()
  const duration=durations[input.id]??3200
  const scene={...input,serial:++serial,duration}
  performance.value=scene
  timer=setTimeout(()=>{if(performance.value?.serial===scene.serial)stop()},Math.min(duration,freshFor))
 }
 function playCode(code:number|string,night=false){
  if(blocked.value)return
  if(typeof code==='string'){
    if(isSpecial(code)){
      const s=specialWeatherPresets[code]
      play({...s,origin:'preview',label:'剧场预览 · '+s.label})
    }
    return
  }
  const scene=mapWmo(code,!night)
  if(!scene)return
  play({...scene,isDay:!night,code:code as WmoCode,origin:'preview',label:'剧场预览 · '+scene.label})
 }
 watch(weather.place,()=>{if(performance.value?.origin==='live')stop()})
 watch(blocked,off=>{if(off)stop()})
 watch(busy,on=>{if(on)stop()})
 watch([weather.place,weather.report,weather.now,weather.forecastState,blocked,busy],()=>{
  if(!liveOwner)return
  const report=weather.report.value
  const source=weather.place.value?weatherSource(weather.place.value):null
  const {scene,cache:next}=stepWeatherTheatre({
   source,now:weather.now.value,current:report?.theatre?.current,forecast:report?.theatre?.forecast,
   canPlay:!blocked.value&&weather.forecastState.value==='success',
   busy:busy.value||!!performance.value,forecastEnabled:weather.noticeEnabled.value,
  },cache)
  cache=next
  if(weather.stale.value&&performance.value?.origin==='live')stop()
  if(scene) {
    const label=scene.kind==='forecast'&&report
     ?new Intl.DateTimeFormat('zh-CN',{timeZone:report.timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(scene.validAt)+' '+scene.label
     :scene.label
    play({...scene,origin:'live',label},scene.expiresAt-weather.now.value)
  }
 },{immediate:true})
 onScopeDispose(stop)
 return {performance,playCode,stop}
}