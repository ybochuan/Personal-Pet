import {addCivilDays,calendarHolidays,civilToday} from './pet-calendar.ts'
import {previewStories} from './kuro-stories.ts'
import type {TodayStorage} from './today-tasks.ts'

export const occasionKey='lancompanion-occasions-v1'
const shownKey='lancompanion-occasions-shown-v1'
export const anniversaryScenes=previewStories.filter(s=>s.group==='纪念日').map(({id,title})=>({id,title}))
const holidays=new Set(previewStories.filter(s=>s.group==='节日').map(s=>s.id))
export const leadOptions=[1,3,7] as const
type Lead=typeof leadOptions[number]
export type Anniversary={
 id:number;scene:string;title:string;date:string;enabled:boolean;yearly:boolean
 leadDays:Lead[];leapDay?:'skip'|'feb28'|'mar1'
}
export type OccasionSettings={version:1;enabled:boolean;leadDays:Lead[];next:number;anniversaries:Anniversary[]}
export type OccasionCue={id:string;phase:'day'|'1d'|'3d'|'7d';key:string}
export type OccasionGates={
 main:boolean;quiet?:boolean;fullscreen?:boolean;hidden?:boolean;busy?:boolean;preview?:boolean;timeZone?:string
}

export const quietAnniversary=(scene:string)=>scene==='anniversary-memorial'||scene==='anniversary-quiet'
const positive=(n:number)=>Number.isSafeInteger(n)&&n>0
function normalizeLeads(days:Lead[]){
 if(!Array.isArray(days)||days.some(d=>!leadOptions.includes(d)))throw new Error('预告日期无效。')
 return leadOptions.filter(d=>days.includes(d))
}
function normalize(s:OccasionSettings):OccasionSettings{
 if(s?.version!==1||typeof s.enabled!=='boolean'||!positive(s.next)||!Array.isArray(s.anniversaries))throw new Error('纪念日记录不可用。')
 const ids=new Set<number>()
 const anniversaries=s.anniversaries.map((item):Anniversary=>{
  const {id,scene,title,date,enabled,yearly}=item
  if(!positive(id)||id>=s.next||ids.has(id)||!anniversaryScenes.some(s=>s.id===scene)
   ||typeof title!=='string'||!title.trim()||title.length>60||typeof enabled!=='boolean'||typeof yearly!=='boolean'
   ||typeof date!=='string'||date<'1000-01-01'||addCivilDays(date,0)!==date)throw new Error('请检查纪念日类型、名称和日期。')
  ids.add(id)
  const leapDay=yearly&&date.endsWith('-02-29')?item.leapDay:undefined
  if(yearly&&date.endsWith('-02-29')&&(!leapDay||!['skip','feb28','mar1'].includes(leapDay)))throw new Error('请选择平年安排。')
  const leadDays=quietAnniversary(scene)?[]:normalizeLeads(item.leadDays)
  return {id,scene,title:title.trim(),date,enabled,yearly,leadDays,leapDay}
 })
 return {version:1,enabled:s.enabled,next:s.next,leadDays:normalizeLeads(s.leadDays),anniversaries}
}

export function readOccasions(storage:TodayStorage):OccasionSettings{
 const raw=storage.getItem(occasionKey)
 return raw===null?{version:1,enabled:false,leadDays:[1],next:1,anniversaries:[]}:normalize(JSON.parse(raw))
}
export function saveOccasions(storage:TodayStorage,value:OccasionSettings){
 const settings=normalize(value)
 storage.setItem(occasionKey,JSON.stringify(settings))
 return settings
}

function occurs(item:Anniversary,date:string){
 if(!item.enabled||date<item.date)return false
 if(!item.yearly)return date===item.date
 const monthDay=item.date.slice(5)
 if(monthDay!=='02-29'||addCivilDays(date.slice(0,4)+'-02-28',1).endsWith('02-29'))return date.endsWith(monthDay)
 return item.leapDay==='feb28'&&date.endsWith('02-28')||item.leapDay==='mar1'&&date.endsWith('03-01')
}
const blocked=(g:OccasionGates)=>g.main!==true||g.preview||g.quiet||g.hidden||g.fullscreen||g.busy
const holidayOn=(date:string)=>calendarHolidays(date).map(h=>'holiday-'+h.id).find(id=>holidays.has(id))

// Only the present civil day is eligible. No pending queue survives midnight, wake or an edit.
export function scheduledOccasion(settings:OccasionSettings,date:string,shown:readonly string[]=[],gates:OccasionGates={main:true}):OccasionCue|undefined{
 if(blocked(gates)||settings.enabled!==true)return
 const used=(slot:string)=>shown.some(key=>key.startsWith(date+'|'+slot+'|'))
 function cue(id:string,slot:string,occurrence=date,record=0,phase:OccasionCue['phase']='day'):OccasionCue{
  return {id,phase,key:[date,slot,id,record,occurrence,phase].join('|')}
 }
 const personal=settings.anniversaries.filter(a=>occurs(a,date))
 const quiet=personal.find(a=>quietAnniversary(a.scene))
 if(quiet)return used('private')?undefined:cue(quiet.scene,'private',date,quiet.id)
 if(personal.length&&!used('private'))return cue(personal[0].scene,'private',date,personal[0].id)
 const today=holidayOn(date)
 if(today&&!used('holiday'))return cue(today,'holiday')
 if(used('lead')||today==='holiday-spring-eve'||today==='holiday-qingming'||today==='holiday-ghost')return
 for(const days of leadOptions){
  const target=addCivilDays(date,days)
  const phase=`${days}d` as const
  const upcoming=settings.anniversaries.find(a=>!quietAnniversary(a.scene)&&a.leadDays.includes(days)&&occurs(a,target))
  if(upcoming&&!personal.length)return cue(upcoming.scene,'lead',target,upcoming.id,phase)
  if(!settings.leadDays.includes(days))continue
  const holiday=holidayOn(target)
  if(holiday)return cue(holiday,'lead',target,0,phase)
 }
}

// Settings and presentation history have different writers. A settings save cannot reset quota.
function readShown(storage:TodayStorage):string[]{
 const raw=storage.getItem(shownKey)
 const keys=raw===null?[]:JSON.parse(raw)
 if(!Array.isArray(keys)||keys.some(k=>typeof k!=='string'))throw new Error('Invalid occasion history')
 return keys
}
export function nextOccasion(storage:TodayStorage|undefined,now:Date,gates:OccasionGates):OccasionCue|undefined{
 if(!storage||blocked(gates))return
 try{
  const settings=readOccasions(storage)
  if(settings.enabled)return scheduledOccasion(settings,civilToday(now,gates.timeZone),readShown(storage),gates)
 }catch{ /* Unavailable clock or storage: stay quiet without changing data. */ }
}
// Acknowledge only after the main stage presents a frame. A manual preview has no schedule key.
export function markOccasionShown(storage:TodayStorage|undefined,cue:OccasionCue):boolean{
 if(!storage)return false
 try{
  const keys=readShown(storage)
  const expected=scheduledOccasion(readOccasions(storage),cue.key.slice(0,10),keys)
  if(!expected||expected.key!==cue.key||expected.id!==cue.id||expected.phase!==cue.phase)return false
  storage.setItem(shownKey,JSON.stringify([...keys.slice(-255),cue.key]))
  return true
 }catch{return false}
}
