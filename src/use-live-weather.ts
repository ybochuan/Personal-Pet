import {computed,onMounted,onScopeDispose,ref,shallowRef} from 'vue'
import {requestArea,forecastURL,liveSample,parseReport,parseSearch,readPlace,searchURL,weatherSource,type WeatherPlace,type WeatherReport} from './live-weather'
import {stepWardrobe,type WardrobeDecision,type WeatherCache} from './weather-wardrobe'

const key='lancompanion.weather-place.v1'
const refreshMs=30*60_000
type Dependencies={fetcher:typeof fetch;geo:Geolocation|null;store:Pick<Storage,'getItem'|'setItem'|'removeItem'>|null;now:()=>number}
function browserDependencies():Dependencies {
 let store:Storage|null=null,geo:Geolocation|null=null
 try{store=globalThis.localStorage??null}catch{}
 try{geo=globalThis.navigator?.geolocation??null}catch{}
 return {fetcher:globalThis.fetch.bind(globalThis),geo,store,now:Date.now}
}
export function useLiveWeather(deps:Dependencies=browserDependencies()){
 const place=shallowRef<WeatherPlace|null>(null),located=shallowRef<WeatherPlace|null>(null),results=shallowRef<WeatherPlace[]>([])
 const report=shallowRef<WeatherReport|null>(null),now=ref(deps.now()),nextFetch=ref(0)
 const searchState=ref<'idle'|'loading'|'empty'|'error'|'success'>('idle')
 const forecastState=ref<'idle'|'loading'|'error'|'success'>('idle')
 const locationState=ref<'idle'|'loading'|'denied'|'error'>('idle')
 const notice=ref<string|null>(null),noticeEnabled=ref(false)
 let weatherEpoch=0,searchEpoch=0,locationEpoch=0
 let refreshAbort:AbortController|null=null, searchAbort:AbortController|null=null
 let cache:WeatherCache|null=null
 const decision=shallowRef<WardrobeDecision>(stepWardrobe({source:null,outfit:'auto',forecastNotices:false},{now:now.value}))
 try{place.value=readPlace(JSON.parse(deps.store?.getItem(key)??'null'))}catch{}
 async function read(url:URL,abort:AbortController){
  const timeout=setTimeout(()=>abort.abort(),8_000)
  try{
   const response=await deps.fetcher(url,{signal:abort.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
   if(!response.ok)throw Error('network')
   return await response.json() as unknown
  }finally{clearTimeout(timeout)}
 }
 function updateClock(){
  now.value=deps.now()
  const source=place.value?weatherSource(place.value):null
  const result=stepWardrobe({source,outfit:'auto',forecastNotices:noticeEnabled.value},{...liveSample(report.value,now.value),now:now.value,canNotify:noticeEnabled.value},cache)
  decision.value=result;cache=result.cache
  if(result.forecastHint) {
   const hints={ 'rain-soon':'接下来可能下雨，出门记得带伞。','cold-soon':'接下来可能降温，出门多带一件。','hot-soon':'接下来可能变热，出门注意防晒。' }
   notice.value=hints[result.forecastHint.kind]
  }
 }
 async function refresh(force=false){
  const p=place.value,t=deps.now()
  if(!p||forecastState.value==='loading'||(!force&&t<nextFetch.value))return
  const epoch=++weatherEpoch, abort=new AbortController()
  refreshAbort=abort;forecastState.value='loading';nextFetch.value=t+refreshMs
  try{
   const body=await read(forecastURL(p),abort)
   if(epoch!==weatherEpoch)return
   const parsed=parseReport(body,p,deps.now())
   if(!parsed)throw Error('weather unavailable')
   // Keep the panel on the same observation as the wardrobe. Equal, unchanged
   // readings may still carry a fresh forecast; conflicting or older ones cannot.
   const prior=report.value?.current,current=parsed.current
   if(prior&&(current.observedAt<prior.observedAt||
      (current.observedAt===prior.observedAt&&
       (current.condition!==prior.condition||current.temperatureC!==prior.temperatureC||parsed.theatre?.current.code!==report.value?.theatre?.current.code)))){
    throw Error('inconsistent weather observation')
   }
   report.value=parsed;forecastState.value='success'
  }catch{
   if(epoch===weatherEpoch){forecastState.value='error';nextFetch.value=deps.now()+5*60_000}
  }finally{
   if(epoch===weatherEpoch){refreshAbort=null;updateClock()}
  }
 }
 function cancelSearch(){
  ++searchEpoch;searchAbort?.abort();searchAbort=null;results.value=[];searchState.value='idle'
 }
 function cancelLocation(){
  ++locationEpoch;located.value=null;locationState.value='idle'
 }
 async function choose(candidate:WeatherPlace|null,persist=true){
  const input=candidate===null?null:readPlace(candidate)
  if(candidate!==null&&!input)return
  ++weatherEpoch;refreshAbort?.abort();refreshAbort=null
  cancelSearch();cancelLocation()
  place.value=input;report.value=null;cache=null;notice.value=null;nextFetch.value=0;forecastState.value='idle';updateClock()
  try{
   if(persist){
    if(input)deps.store?.setItem(key,JSON.stringify(input))
    else deps.store?.removeItem(key)
   }
  }catch{}
  if(input)await refresh(true)
 }
 async function search(query:string){
  cancelLocation();cancelSearch()
  const url=searchURL(query)
  if(!url){searchState.value='empty';return}
  const epoch=searchEpoch,abort=new AbortController()
  searchAbort=abort;searchState.value='loading'
  try{
   const body=await read(url,abort)
   if(epoch!==searchEpoch)return
   results.value=parseSearch(body);searchState.value=results.value.length?'success':'empty'
  }catch{if(epoch===searchEpoch)searchState.value='error'}
  finally{if(epoch===searchEpoch)searchAbort=null}
 }
 async function locate(){
  cancelSearch();cancelLocation()
  if(!deps.geo){locationState.value='error';return}
  const epoch=locationEpoch;locationState.value='loading'
  try{
   const area=await requestArea(deps.geo)
   if(epoch!==locationEpoch)return
   located.value=area;locationState.value=area?'idle':'error'
  }catch(error){
   if(epoch===locationEpoch)locationState.value=(error as {code?:number}|null)?.code===1?'denied':'error'
  }
 }
 function dismissPicker(){cancelSearch();cancelLocation()}
 function takeNotice(){const message=notice.value;notice.value=null;return message}
 function tick(){updateClock();void refresh()}
 let timer:ReturnType<typeof setInterval>|undefined
 function onStorage(event:StorageEvent){
  if(event.storageArea!==deps.store || (event.key!==key && event.key!==null))return
  if(event.key===null || event.newValue===null){void choose(null,false);return}
  try{
   const fromPeer=readPlace(JSON.parse(event.newValue))
   if(fromPeer)void choose(fromPeer,false)
  }catch{}
 }
 onMounted(()=>{
  globalThis.addEventListener?.('storage',onStorage)
  tick();timer=setInterval(tick,30_000)
 })
 onScopeDispose(()=>{
  globalThis.removeEventListener?.('storage',onStorage)
  if(timer)clearInterval(timer)
  ++weatherEpoch;refreshAbort?.abort();dismissPicker()
 })
 const stale=computed(()=>!!report.value&&now.value>=report.value.current.expiresAt)
 return {place,report,located,results,stale,now,decision,notice,noticeEnabled,searchState,forecastState,locationState,
  supportsLocation:!!deps.geo,refresh,choose,search,locate,cancelLocation,dismissPicker,takeNotice}
}
export type LiveWeather=ReturnType<typeof useLiveWeather>

