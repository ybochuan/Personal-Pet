// Run with node --test weather-qa.test.mjs; no files written by the harness.
// Set LANCOMPANION_SOURCE & optional LANCOMPANION_OVERLAYS (path.delimiter separated).
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {matrix,A,B,key,min,place,sample,start} from './weather-cases.mjs'
import {fixture,sourceDigest} from './fixture-host.mjs'
const baseline=process.env.LANCOMPANION_BASELINE==='1'
const beta=(name,fn)=>test(name,{skip:baseline?'pre-theatre baseline (not beta6 evidence)':false},fn)
const at=(x,k)=>x?.props[k]
const code=x=>at(x.canvas(),'data-weather-code')
const origin=x=>at(x.canvas(),'data-weather-origin')
const playing=x=>code(x)!=null&&code(x)!==''
const allCodes=[0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,97,99]
const liveText=x=>x.text(x.find(n=>n.props['aria-label']==='真实天气'))
const byData=(x,k)=>x.find(n=>n.props['data-'+k]!=null)
const button=(x,label)=>x.find(n=>n.tag==='button'&&x.text(n).trim()===label)
const refresh=async(x,data)=>{x.answer(data);await x.click(button(x,'更新天气'))}
const choose=async(x,p,data)=>{
 const input=x.find(n=>n.props['aria-label']==='城市名')
 x.answer({results:[A,B]})
 input.value=p.name;input.dispatchEvent(new Event('input'))
 await x.flush()
 await x.invoke(input.parentNode,'onSubmit')
 x.answer(data)
 await x.click(button(x,p.name))
}
const preview=async(x,c)=>{
 const select=byData(x,'weather-preset')
 assert.ok(select,'missing Today select[data-weather-preset]')
 assert.equal(select.tag,'select')
 const index=select.options.findIndex(n=>String(n.value)===String(c))
 assert.ok(index>=0,'missing WMO option '+c)
 select.selectedIndex=index
 select.dispatchEvent(new Event('change'))
 await x.flush()
 await x.click(byData(x,'weather-play'))
 await x.tick(50)
 assert.equal(String(code(x)),String(c),'selected preset must reach KuroCanvas')
 assert.equal(origin(x),'preview')
 assert.match(x.text(),/剧场预览/)
}
async function mounted(t,options={}){
 const x=fixture(options)
 await x.start()
 t.after(async()=>{
  await x.dispose()
  assert.deepEqual(x.forbidden,[],'unapproved external capability')
  assert.equal(x.pending(),0,'timer or animation frame survived unmount')
  assert.deepEqual(x.errors,[],'unhandled Vue errors')
 })
 assert.ok(x.canvas(),'KuroCanvas not mounted: '+x.text().slice(0,120))
 return x
}
test('fixture preflight: current report still reaches strict four-class wardrobe, including forecast separation',()=>{
 const x=fixture(),live=x.read('src/live-weather.ts'),ward=x.read('src/weather-wardrobe.ts')
 const city=place(A)
 assert.deepEqual(matrix.map(m=>m.code),allCodes)
 for(const {code:c,condition} of matrix){
  const r=live.parseReport(sample(c,start-min,{forecast:73}),city,start)
  if(baseline&&c===97&&r===null) continue
  assert.equal(r?.current.condition,condition,'WMO '+c)
  const d=ward.stepWardrobe({source:live.weatherSource(city),outfit:'auto',forecastNotices:false},{...live.liveSample(r,start),now:start})
  assert.equal(d.basis,'observed','strict wardrobe rejected WMO '+c)
  assert.equal(d.layer.prop,condition==='rain'?'umbrella':null)
 }
 for (const bad of [null,undefined,true,'95',4,52,70,74,95.1,100,NaN])assert.equal(live.parseReport(sample(bad),city,start),null)
 assert.equal(live.parseReport(sample(61,start-60*min),city,start),null)
 assert.equal(live.parseReport(sample(61,start+1000),city,start),null)
})
test('fixture preflight: actual Today search & manual selection; stale delayed response cannot replace next city',async t=>{
 const x=await mounted(t)
 assert.equal(x.requests.length,0)
 await choose(x,A,sample(0))
 assert.match(liveText(x),/夹具甲城/);assert.match(liveText(x),/22°C/)
 const delayed=x.defer()
 await refresh(x,delayed.promise)
 await choose(x,B,sample(73,start-min,{temp:3}))
 assert.match(liveText(x),/夹具乙城/)
 delayed.resolve(sample(65,start,{temp:29}));await x.flush()
 assert.doesNotMatch(liveText(x),/甲城|29°C/)
 assert.match(liveText(x),/3°C/)
 assert.deepEqual(JSON.parse(x.store.get(key)),place(B))
 await x.click(button(x,'清除地区'));assert.equal(x.store.has(key),false)
 assert.doesNotMatch(liveText(x),/甲城|乙城|°C/)
 assert.equal(x.requests.length,5)
})
test('fixture preflight: same KuroRenderer and backing dimensions across 70 / 100 / 160 and original actions',async t=>{
 const x=await mounted(t,{dpr:2})
 for(const s of [70,100,160]){
  await x.scale(s)
  await x.click(x.find(n=>n.props['data-pose-demo']==='turnPage'))
  await x.tick(450)
  assert.equal(at(x.canvas(),'data-kuro-action'),'turnPage')
  assert.equal(x.canvas().width,720)
  assert.equal(x.canvas().height,640)
  assert.ok(x.frames.length>2)
  assert.equal(x.frames.at(-1).seat,226)
  await x.tick(5000)
  assert.ok(!at(x.canvas(),'data-kuro-action'))
 }
 t.diagnostic('loaded source digest: '+sourceDigest())
})
beta('all 29 raw observation and forecast codes reach the separate theatre data without being flattened',()=>{
 const live=fixture().read('src/live-weather.ts')
 for(const c of allCodes){
  const d=live.parseReport(sample(c,start-min,{forecast:c,day:false}),place(A),start)
  assert.equal(d?.theatre?.current.code,c,'current '+c)
  assert.equal(d.theatre.forecast?.code,c,'forecast '+c)
  assert.equal(d.theatre.current.isDay,false)
 }
})
beta('Theatre manual presets stay out of Today and cannot edit the selected city, weather facts or forecast',async t=>{
 const x=await mounted(t)
 await choose(x,A,sample(3,start-min,{forecast:61}))
 await x.tick(5300)
 const before=[x.requests.length,liveText(x),x.store.get(key)]
 const select=byData(x,'weather-preset')
 assert.ok(select,'missing Theatre weather controls')
 const today=byData(x,'today-panel')
 const theatre=x.find(n=>n.props.id==='settings-panel-theatre')
 assert.ok(theatre,'missing Theatre settings panel')
 assert.ok(!x.nodes(today).includes(select))
 assert.ok(x.nodes(theatre).includes(select))
 assert.ok(x.nodes(theatre).includes(byData(x,'weather-play')))
 assert.deepEqual(select.options.map(n=>String(n.value)).filter(k=>/^\d+$/.test(k)).map(Number).sort((a,b)=>a-b),allCodes)
 await preview(x,73)
 await preview(x,97)
 await x.tick(5300)
 assert.equal(playing(x),false)
 assert.deepEqual([x.requests.length,liveText(x),x.store.get(key)],before)
})
beta('no weather selection: preview only; reduced motion draws a static pose, not a continuing loop',async t=>{
 const x=await mounted(t,{reduced:true})
 for(const c of [51,73,97]){
  await preview(x,c)
  const after=x.frames.length
  assert.equal(x.rafCount(),0)
  await x.tick(650)
  assert.equal(x.frames.length,after,'reduced mode redrew moving scene '+c)
  assert.equal(x.requests.length,0)
  await x.tick(5200)
  assert.equal(playing(x),false)
 }
})

// Standalone theatre reducer tests can be run before the UI is merged.
const source={provider:'open-meteo',cityId:String(A.id)}
function observe(c,ms=0,extras={}){
 const t=start+ms
 return {kind:'observation',...source,temperatureC:22,code:c,observedAt:t,expiresAt:t+60*min,isDay:true,...extras}
}
const forecast=(c,ms=0)=>({kind:'forecast',...source,temperatureC:22,code:c,issuedAt:start+ms,validAt:start+ms+45*min,expiresAt:start+ms+45*min})
function drive(){
 const api=fixture().read('src/weather-theatre-state.ts')
 let prior
 return (elapsed,c,extra={})=>{
  const d=api.stepWeatherTheatre({source,now:start+elapsed,current:c==null?null:observe(c,elapsed),canPlay:true,...extra},prior)
  prior=d.cache
  return d.scene
 }
}
beta('decision: 29 current samples produce 29 distinct id and intensity pairs; 97 is not hail, daytime is explicit',t=>{
 const s=fixture().read('src/weather-theatre-state.ts')
 assert.deepEqual(s.WMO_CODES,allCodes)
 const rows=matrix.map(m=>{
  const a=drive()(0,m.code)
  assert.equal(a.kind,'observation')
  assert.equal(a.code,m.code)
  return [m.code,a.id,a.intensity]
 })
 assert.equal(new Set(rows.map(([,id,k])=>id+':'+k)).size,29)
 assert.deepEqual(rows.filter(([c])=>c>=95),[[95,'thunder','moderate'],[96,'hail','light'],[97,'severe-thunder','heavy'],[99,'hail','heavy']])
 assert.equal(drive()(0,null,{current:observe(0,0,{isDay:false})})?.id,'clear-night')
 assert.equal(drive()(0,null,{current:observe(0,0,{isDay:null})}),null)
 t.diagnostic(JSON.stringify(rows))
})
beta('decision: deduplicate refresh and rollback; cooldown consumes intervening changes, only a fresh later transition can play',()=>{
 const go=drive()
 assert.equal(go(0,3)?.code,3)
 assert.equal(go(0,3),null)
 assert.equal(go(10*min-1,61),null)
 assert.equal(go(10*min,61),null)
 assert.equal(go(10*min+1,73)?.code,73)
 assert.equal(go(9*min,95),null)
 assert.equal(go(22*min,73),null)
 assert.equal(go(22*min+1,95)?.code,95)
 assert.equal(go(32*min+1,97)?.code,97)
 assert.equal(go(55*min,97),null)
})
beta('decision: dry interruption, confirmation, stale samples and city swap cannot manufacture rain clearing',()=>{
 const go=drive()
 assert.equal(go(0,63)?.code,63)
 assert.equal(go(12*min,0),null)
 assert.equal(go(18*min,63),null)
 assert.equal(go(20*min,0),null)
 assert.equal(go(35*min-1,0),null)
 assert.equal(go(35*min,0)?.id,'rain-clears')
 assert.equal(go(55*min,0),null)
 const cityB={...source,cityId:String(B.id)}
 const change=drive()
 change(0,63);change(15*min,0)
 assert.equal(change(30*min,0,{source:cityB}),null,'wrong-city sample accepted')
 assert.notEqual(change(31*min,null,{source:cityB,current:observe(0,31*min,cityB)})?.id,'rain-clears')
 const stale=drive()
 stale(0,63)
 assert.equal(stale(60*min,null,{current:observe(0,0)}),null)
 assert.notEqual(stale(61*min,0)?.id,'rain-clears')
})
beta('decision: forecasts do not impersonate live weather or warnings; hidden/busy events cannot replay',()=>{
 for(const state of [{canPlay:false},{busy:true}]){
  const go=drive()
  assert.equal(go(0,3,state),null)
  assert.equal(go(0,3),null)
  assert.equal(go(12*min,3),null)
  assert.equal(go(13*min,61)?.kind,'observation')
 }
 for(const [c,expected] of [[61,'forecast-rain'],[73,'forecast-snow'],[97,'forecast-rain']]){
  const go=drive()
  go(0,3)
  const event=go(15*min,3,{forecastEnabled:true,forecast:forecast(c,15*min)})
  assert.equal(event.kind,'forecast')
  assert.equal(event.id,expected)
  assert.match(event.label,/可能/)
  assert.doesNotMatch(event.label,/警|实况/)
  assert.equal(go(35*min,3,{forecastEnabled:true,forecast:forecast(c,35*min)}),null)
  assert.equal(go(36*min,c)?.kind,'observation')
 }
})

beta('app: fresh same-city transition plays once; update, equal-clock conflict, stale response or cooldown cannot retrigger',async t=>{
 const x=await mounted(t)
 await choose(x,A,sample(3,start-min,{forecast:61}))
 await x.tick(5500)
 await refresh(x,sample(3,start-min,{forecast:73}))
 await x.tick(100)
 assert.equal(playing(x),false,'forecast or same timestamp replayed')
 await x.active(11*min)
 await refresh(x,sample(61,start+10*min))
 await x.tick(100)
 assert.equal(origin(x),'live')
 assert.equal(+code(x),61)
 const run=at(x.canvas(),'data-kuro-run')
 await refresh(x,sample(65,start+10*min))
 await x.tick(50)
 assert.notEqual(+code(x),65,'same timestamp, different raw code was accepted')
 await x.tick(5300)
 await refresh(x,sample(61,start+10*min))
 await x.tick(100)
 assert.equal(playing(x),false)
 assert.equal(at(x.canvas(),'data-kuro-run'),run)
 await refresh(x,sample(73,start+11*min))
 assert.equal(playing(x),false,'10-minute cooldown not enforced')
 await x.active(11*min)
 await refresh(x,sample(73,start+21*min))
 assert.equal(playing(x),false,'silent same-state refresh replayed')
 await refresh(x,sample(97,start+22*min))
 await x.tick(100)
 assert.equal(+code(x),97)
 await preview(x,51)
 assert.ok(!at(x.canvas(),'data-kuro-event')&&!at(x.canvas(),'data-kuro-action'),'overlapping theatre')
 await x.tick(5200)
 assert.equal(playing(x),false)
})
beta('app: changing or clearing the selected city immediately invalidates prior live weather and in-flight requests',async t=>{
 const x=await mounted(t)
 await choose(x,A,sample(3))
 await x.active(11*min)
 await refresh(x,sample(95,start+10*min))
 await x.tick(100)
 assert.equal(+code(x),95)
 const stale=x.defer(),pending=x.defer()
 await refresh(x,stale.promise)
 await choose(x,B,pending.promise)
 await x.tick(100)
 assert.equal(playing(x),false,'old city continued while new one loads')
 assert.doesNotMatch(liveText(x),/甲城|22°C/)
 stale.resolve(sample(97,start+11*min));await x.flush()
 assert.equal(playing(x),false)
 pending.resolve(sample(73,start+11*min,{temp:1}));await x.flush()
 assert.match(liveText(x),/乙城/)
 assert.doesNotMatch(liveText(x).split('预报')[0],/雨停|雷雨|甲城|22°C/)
 await x.click(button(x,'清除地区'));await x.tick(100)
 assert.equal(playing(x),false)
 assert.equal(x.store.has(key),false)
})
for(const mode of ['quiet','hidden','fullscreen'])beta('app: '+mode+' consumes live transition and never catches up after resume',async t=>{
 const x=await mounted(t)
 await choose(x,A,sample(3))
 await x.active(11*min)
 const set=async on=>mode==='quiet'?x.click(x.find(n=>n.props.id==='quiet')):mode==='hidden'?x.hide(on):x.fullscreen(on)
 const late=x.defer()
 await refresh(x,late.promise)
 await set(true)
 late.resolve(sample(97,start+10*min))
 await x.flush();await x.tick(100)
 assert.equal(playing(x),false)
 await set(false);await x.tick(200)
 assert.equal(playing(x),false,'queued animation resumed')
 await refresh(x,sample(97,start+10*min));await x.tick(100)
 assert.equal(playing(x),false,'refresh replayed suppressed event')
})
beta('app: no fake alert, no sound, no independent refresh loop; manual scene supersedes a live cue and clears at quiet',async t=>{
 const x=await mounted(t)
 assert.match(x.text(),/暂无可用预警数据/)
 const intervals=x.intervals()
 assert.deepEqual(intervals,[30000])
 await choose(x,A,sample(3))
 await x.active(11*min)
 await refresh(x,sample(97,start+10*min));await x.tick(50)
 assert.equal(origin(x),'live')
 assert.equal(+code(x),97)
 assert.match(x.text(),/暂无可用预警数据/)
 assert.doesNotMatch(x.text(),/无预警|雷雨预警|发布预警/)
 await preview(x,73)
 assert.deepEqual(x.intervals(),intervals)
 await x.click(x.find(n=>n.props.id==='quiet'));await x.tick(100)
 assert.equal(playing(x),false)
 await x.click(x.find(n=>n.props.id==='quiet'));await x.tick(500)
 assert.equal(playing(x),false)
 assert.equal(x.requests.length,3)
 assert.deepEqual(x.forbidden,[])
})
beta('app: 29 Today presets use original black rig; common scale and foot contact survive hero sequences, with no extra scheduler',async t=>{
 const x=await mounted(t)
 const intervals=x.intervals()
 const stages=[]
 for(const scale of [100,70,160]){
  await x.scale(scale)
  await x.tick(100)
  const idle=x.frames.at(-1)
  assert.equal(idle.soles.length,2)
  const foot=f=>Math.max(...f.soles.map(p=>p.y))
  for(const c of scale===100?allCodes:[51,73,95,97]){
   x.frames.length=0
   const begin=x.now()
   await preview(x,c)
   while(playing(x)&&x.now()-begin<5300)await x.tick(100)
   const elapsed=x.now()-begin
   assert.ok(elapsed>=2000&&elapsed<=5150,c+' duration '+elapsed)
   assert.equal(playing(x),false,c+' not released')
   const frames=x.frames.filter(f=>!f.onscreen&&!f.desk)
   assert.ok(frames.length>=20,c+' did not animate the original desk-free Kuro rig')
   let drift=0
   for(const f of frames){
    assert.deepEqual([f.w,f.h],[idle.w,idle.h],c+' changed backing size')
    assert.deepEqual(f.transform,idle.transform,c+' transformed whole cat')
    assert.ok(Math.abs(f.squash-1)<.02,c+' applied global squash')
    assert.ok(f.soles.length>=1,c+' missing native paw drawing')
    drift=Math.max(drift,Math.abs(foot(f)-foot(idle)))
   }
   assert.ok(drift<=4.5,c+' sole drift '+drift)
   assert.deepEqual(x.intervals(),intervals)
   assert.equal(x.rafCount(),1)
   if(c===51)assert.ok(frames.some(f=>f.left?.y<215)&&frames.some(f=>f.shift>4),'drizzle reaches and withdraws')
   if(c===73)assert.ok(frames.findIndex(f=>f.left)>=0&&frames.findIndex(f=>f.right)>frames.findIndex(f=>f.left)&&frames.some(f=>f.yaw<-.5),'snow walks and turns')
   if(c===95||c===97)assert.ok(frames.some(f=>f.headY>10),'thunder crouch')
   await x.tick(250)
   assert.ok(x.frames.at(-1).onscreen&&!x.frames.at(-1).desk,'ordinary desk-free renderer not restored')
   stages.push([scale,c,elapsed,+drift.toFixed(2)])
  }
 }
 t.diagnostic('scale / WMO / duration ceiling(ms, 100 ms probe) / max logical contact drift: '+JSON.stringify(stages))
})



beta('app: manual 97 lasts the full 5 seconds when ordinary auto rotation is enabled',async t=>{
 const x=await mounted(t)
 await x.click(x.find(n=>n.props.id==='autoplay'))
 await preview(x,97)
 await x.tick(4150)
 assert.equal(+code(x),97,'ordinary auto rotation interrupted a manual forecast preview')
 assert.ok(!at(x.canvas(),'data-kuro-action'))
 await x.tick(1100)
 assert.equal(playing(x),false)
})
beta('app: a just-valid observation cannot stay on stage beyond its source expiry',async t=>{
 const x=await mounted(t)
 await choose(x,A,sample(97,start-60*min+1000))
 await x.tick(100)
 assert.equal(origin(x),'live')
 await x.tick(1100)
 assert.equal(playing(x),false,'only one second of observation validity remained')
})

beta('app: idle hides both desk props, mouse activity reveals only the mouse briefly',async t=>{
 const x=await mounted(t)
 await x.tick(100)
 const idle=x.frames.at(-1)
 assert.equal(idle.showMouse,false)
 assert.equal(idle.showKeyboard,false)
 await x.pointerDown()
 await x.tick(100)
 const active=x.frames.at(-1)
 assert.equal(active.showMouse,true)
 assert.equal(active.showKeyboard,false)
 assert.deepEqual([active.w,active.h],[idle.w,idle.h])
 await x.tick(1600)
 assert.equal(x.frames.at(-1).showMouse,false)
 assert.equal(x.frames.at(-1).showKeyboard,false)
})
