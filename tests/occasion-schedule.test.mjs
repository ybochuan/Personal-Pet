import {strict as a} from 'node:assert'
import {test} from 'node:test'
import {todayKey} from '../src/today-tasks.ts'
import {previewStories} from '../src/kuro-stories.ts'
import {occasionKey, readOccasions, saveOccasions, scheduledOccasion, nextOccasion, markOccasionShown} from '../src/occasion-schedule.ts'

const live={main:true,timeZone:'Asia/Shanghai'}
const calendar={version:1,enabled:true,leadDays:[1,3,7],next:1,anniversaries:[]}
const birthday={id:1,title:'PRIVATE',scene:'anniversary-birthday',date:'1996-08-02',yearly:true,enabled:true,leadDays:[1]}
const personal=(...items)=>({...calendar,next:4,anniversaries:items})
function store(){
 const items=new Map([[todayKey,'unrelated']])
 return {items,getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v)}
}
function pick(state,date,seen=[]){
 const cue=scheduledOccasion(state,date,seen,live)
 return cue&&[cue.id,cue.phase]
}

test('live occasions require opt-in, main window and an idle visible stage; preview never claims a day',()=>{
 const s=store(), now=new Date('2026-06-19T04:00Z')
 a.equal(readOccasions(s).enabled,false)
 a.deepEqual(readOccasions(s).leadDays,[1])
 a.equal(nextOccasion(s,now,live),undefined)
 a.equal(s.items.size,1)
 saveOccasions(s,calendar)
 const before=new Map(s.items)
 for(const gate of [{main:false},{preview:true},{hidden:true},{quiet:true},{fullscreen:true},{busy:true}]){
  a.equal(nextOccasion(s,now,{...live,...gate}),undefined)
 }
 const cue=nextOccasion(s,now,live)
 a.equal(cue.id,'holiday-dragon-boat')
 a.deepEqual(s.items,before)
 a.equal(markOccasionShown(s,{...cue,key:'preview'}),false)
 a.deepEqual(s.items,before)
 a.equal(markOccasionShown(s,cue),true)
 a.equal(markOccasionShown(s,cue),false)
 for(let i=0;i<3;i++)a.equal(nextOccasion(s,new Date('2026-06-19T01:00Z'),live),undefined)
 a.equal(s.getItem(todayKey),'unrelated')
})

test('the four stages use local dates, distinct instance keys and no late catch-up',()=>{
 const s=store()
 saveOccasions(s,calendar)
 const keys=new Set()
 for(const [date,phase] of [['2026-06-12','7d'],['2026-06-16','3d'],['2026-06-18','1d'],['2026-06-19','day']]){
  const now=new Date(date+'T03:00Z')
  const cue=nextOccasion(s,now,live)
  a.equal(cue.id,'holiday-dragon-boat')
  a.equal(cue.phase,phase)
  a.deepEqual(nextOccasion(s,now,live),cue)
  keys.add(cue.key)
  a.ok(markOccasionShown(s,cue))
  a.equal(nextOccasion(s,now,live),undefined)
 }
 a.equal(keys.size,4)
 a.equal(nextOccasion(s,new Date('2026-06-20T03:00Z'),live),undefined)
 const paused=store()
 saveOccasions(paused,calendar)
 a.equal(nextOccasion(paused,new Date('2026-06-12T15:59Z'),{...live,fullscreen:true}),undefined)
 a.equal(nextOccasion(paused,new Date('2026-06-12T16:00Z'),live),undefined)
 a.equal(nextOccasion(paused,new Date('2026-06-16T15:59Z'),{...live,quiet:true}),undefined)
 a.equal(nextOccasion(paused,new Date('2026-06-16T16:00Z'),live),undefined)
 a.equal(nextOccasion(paused,new Date('2026-06-19T15:59Z'),{...live,quiet:true}),undefined)
 a.equal(nextOccasion(paused,new Date('2026-06-19T16:00Z'),live),undefined)
})

test('new year and daylight saving transitions follow civil midnight, not UTC or 24-hour offsets',()=>{
 const s=store()
 saveOccasions(s,calendar)
 const instant=new Date('2026-12-31T16:01Z')
 a.equal(nextOccasion(s,instant,live).phase,'day')
 a.equal(nextOccasion(s,instant,{...live,timeZone:'America/New_York'}).phase,'1d')
 const local={...live,timeZone:'America/New_York'}
 saveOccasions(s,personal({...birthday,date:'2025-03-10'}))
 a.equal(nextOccasion(s,new Date('2025-03-10T03:59Z'),local).phase,'1d')
 a.equal(nextOccasion(s,new Date('2025-03-10T04:00Z'),local).phase,'day')
 a.equal(nextOccasion(s,instant,{...live,timeZone:'no/such-zone'}),undefined)
})

test('real holiday dates only, one teaser per day, and no Spring Festival teaser over New Year’s Eve',()=>{
 a.deepEqual(pick(calendar,'2025-01-28'),['holiday-spring-eve','day'])
 a.deepEqual(pick(calendar,'2024-02-09'),['holiday-spring-eve','day'])
 a.deepEqual(pick(calendar,'2026-02-17'),['holiday-spring','day'])
 const eve=scheduledOccasion(calendar,'2026-02-16',[],live)
 a.equal(pick(calendar,'2026-02-16',[eve.key]),undefined)
 a.deepEqual(pick(calendar,'2026-12-21'),['holiday-winter-solstice','1d'])
 a.deepEqual(pick(calendar,'2026-12-22'),['holiday-winter-solstice','day'])
 const winter=scheduledOccasion(calendar,'2026-12-22',[],live)
 a.deepEqual(pick(calendar,'2026-12-22',[winter.key]),['holiday-christmas','3d'])
 const teaser=scheduledOccasion(calendar,'2026-12-21',[],live)
 a.equal(pick(calendar,'2026-12-21',[teaser.key]),undefined)
 a.equal(pick({...calendar,leadDays:[]},'2026-12-21'),undefined)
 a.equal(pick({...calendar,leadDays:[]},'2028-12-22'),undefined)
 a.equal(pick({...calendar,leadDays:[]},'2028-04-05'),undefined)
 a.deepEqual(pick(calendar,'2026-06-01'),['holiday-children','day'])
})

test('seven local scene IDs only, with no private title, original year or notes in cues',()=>{
 const presets=previewStories.filter(s=>s.group==='纪念日')
 a.equal(presets.length,7)
 for(const {id} of presets){
  const s=store()
  saveOccasions(s,personal({...birthday,scene:id,notes:'hidden'}))
  a.equal(s.getItem(occasionKey).includes('hidden'),false)
  const cue=nextOccasion(s,new Date('2026-08-02T04:00Z'),live)
  a.equal(cue.id,id)
  a.deepEqual(Object.keys(cue).sort(),['id','key','phase'])
  a.doesNotMatch(JSON.stringify(cue),/PRIVATE|1996|hidden/)
 }
 const s=store()
 for(const invalid of [{scene:'todo-done'},{date:'2026-02-29'},{title:' '},{id:'name'},{enabled:'yes'},{leadDays:[2]}]){
  a.throws(()=>saveOccasions(s,personal({...birthday,...invalid})))
 }
 a.throws(()=>saveOccasions(s,personal(birthday,birthday)))
 a.equal(s.getItem(occasionKey),null)
})

test('private events do not backdate, reschedule a one-off, or reappear when deleted or disabled',()=>{
 const s=store(),now=new Date('2026-08-02T04:00Z')
 for(const update of [{yearly:false},{date:'2027-08-02'},{enabled:false}]){
  saveOccasions(s,personal({...birthday,...update}))
  a.equal(nextOccasion(s,now,live),undefined)
 }
 saveOccasions(s,personal({...birthday,yearly:false,date:'2026-08-02'}))
 const original=nextOccasion(s,now,live)
 a.equal(original.id,birthday.scene)
 saveOccasions(s,personal({...birthday,date:'2026-08-03',leadDays:[]}))
 a.equal(nextOccasion(s,now,live),undefined)
 a.equal(markOccasionShown(s,original),false)
 const edited=nextOccasion(s,new Date('2026-08-03T04:00Z'),live)
 a.notEqual(edited.key,original.key)
 saveOccasions(s,personal())
 a.equal(nextOccasion(s,new Date('2026-08-03T04:00Z'),live),undefined)
})

test('February 29 never shifts unless the user selects a non-leap-year rule',()=>{
 const leap={...birthday,date:'2024-02-29',leadDays:[]}
 const s=store()
 a.throws(()=>saveOccasions(s,personal(leap)))
 for(const [rule,obs] of [['skip',null],['feb28','2025-02-28'],['mar1','2025-03-01']]){
  const state=personal({...leap,leapDay:rule})
  saveOccasions(s,state)
  for(const date of ['2025-02-28','2025-03-01'])a.equal(pick(state,date)?.[0]===birthday.scene,date===obs)
  a.deepEqual(pick(state,'2028-02-29'),[birthday.scene,'day'])
  a.notEqual(pick(state,'2028-02-28')?.[0],birthday.scene)
 }
})

test('private days win, with at most one private scene; quiet dates suppress every celebration',()=>{
 const first={...birthday,date:'2026-01-01'}
 const second={...first,id:2,scene:'anniversary-together'}
 const state=personal(first,second)
 const cue=scheduledOccasion(state,first.date,[],live)
 a.equal(cue.id,first.scene)
 a.notEqual(pick(state,first.date,[cue.key])?.[0],second.scene)
 for(const scene of ['anniversary-memorial','anniversary-quiet']){
  const quiet=personal(first,{...second,scene})
  const visible=scheduledOccasion(quiet,first.date,[],live)
  a.equal(visible.id,scene)
  a.equal(pick(quiet,first.date,[visible.key]),undefined)
  a.notEqual(pick(quiet,'2025-12-31')?.[0],scene)
 }
})

test('failed reads and damaged preferences or history do not trigger scenes or overwrite data',()=>{
 const now=new Date('2026-06-19T04:00Z')
 const s=store()
 s.setItem(occasionKey,'{')
 a.equal(nextOccasion(s,now,live),undefined)
 a.equal(s.getItem(occasionKey),'{')
 a.equal(nextOccasion(undefined,now,live),undefined)
 saveOccasions(s,calendar)
 const cue=nextOccasion(s,now,live)
 const unavailable={...s,setItem:()=>{throw new Error('unavailable')}}
 a.equal(markOccasionShown(unavailable,cue),false)
 a.equal(markOccasionShown(s,cue),true)
 const history=[...s.items.keys()].find(k=>k!==occasionKey&&k!==todayKey)
 s.setItem(history,'[')
 a.equal(nextOccasion(s,now,live),undefined)
 a.equal(s.getItem(history),'[')
})
