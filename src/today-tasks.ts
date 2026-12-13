export type Due = {kind:'date';date:string} | {kind:'time';at:number}
export type TodayTask = Readonly<{
  id:number; title:string; due?:Due
  snoozedUntil?:number; remindedFor?:number
}>
export type TaskList = Readonly<{
  version:1; next:number; tasks:readonly TodayTask[]
  done?:{date:string;count:number}
}>
export type TaskAction =
  | {type:'add';title:string;date?:string;time?:string}
  | {type:'complete'|'snooze';id:number}
  | {type:'check';enabled:boolean;muted:boolean;occurrences?:readonly {id:number;at:number}[]}
export type TodayStorage = Pick<Storage,'getItem'|'setItem'>
export const todayKey='lancompanion-today-v1'
export class TaskInputError extends Error {}

const pad=(n:number)=>String(n).padStart(2,'0')
function dayOf(at:number){
  const d=new Date(at)
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
}
function clock(at:number){
  const d=new Date(at)
  return pad(d.getHours())+':'+pad(d.getMinutes())
}
function validDay(day:string){
  if(typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day))return false
  const [y,m,d]=day.split('-').map(Number)
  // Use the Gregorian calendar only for validation. A date is never an alarm.
  return y>=1000&&m>=1&&m<=12&&d>=1&&d<=new Date(Date.UTC(y,m,0,12)).getUTCDate()
}
export function dueValue(date='',time=''):Due|undefined{
  if(!date&&!time)return
  if(!validDay(date))throw new TaskInputError('请选择有效日期，只有时间无法安排提醒。')
  if(!time)return {kind:'date',date}
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new TaskInputError('请检查时间。')
  const [year,month,day]=date.split('-').map(Number),[h,m]=time.split(':').map(Number)
  const local=new Date(year,month-1,day,h,m),at=local.getTime()
  const matches=(ms:number)=>dayOf(ms)===date&&clock(ms)===time
  if(!matches(at))throw new TaskInputError('当地没有这个时刻，请换一个时间。')
  const offset=new Date(at+86400000).getTimezoneOffset()-local.getTimezoneOffset()
  if(offset>0&&matches(at+offset*60000))throw new TaskInputError('这个时刻会出现两次，请换一个时间。')
  return {kind:'time',at}
}

const dueDay=(d:Due)=>d.kind==='date'?d.date:dayOf(d.at)
export function rankedTasks(state:TaskList,limit=3){
  return [...state.tasks].sort((a,b)=>{
    const x=a.due,y=b.due
    if(!x||!y)return Number(!!y)-Number(!!x)||a.id-b.id
    const day=dueDay(x).localeCompare(dueDay(y))
    if(day)return day
    if(x.kind!==y.kind)return x.kind==='time'?-1:1
    if(x.kind==='time'&&y.kind==='time'&&x.at!==y.at)return x.at-y.at
    return a.id-b.id
  }).slice(0,limit)
}

export function doneToday(state:TaskList,now:number){
  return state.done?.date===dayOf(now)?state.done.count:0
}
function occurrence(t:TodayTask){
  return t.due?.kind==='time'?(t.snoozedUntil??t.due.at):undefined
}
export function reminderAt(t:TodayTask){
  const at=occurrence(t)
  return at===t.remindedFor?undefined:at
}
export function canSnooze(t:TodayTask,now:number){
  const at=occurrence(t)
  return at!==undefined&&at<=now&&at===t.remindedFor
}
export function taskStatus(t:TodayTask,now:number){
  const d=t.due
  if(!d)return '未设截止时间'
  const today=dayOf(now),day=dueDay(d)
  const label=day===today?'今天':day
  if(d.kind==='date')return label+(day<today?' · 已逾期':' · 仅日期')
  let text=label+' '+clock(d.at)+(d.at<now?' · 已逾期':'')
  const at=reminderAt(t)
  if(at!==undefined&&at===t.snoozedUntil){
    text+=' · '+(dayOf(at)===today?'':dayOf(at)+' ')+clock(at)+' 再提醒'
  }
  return text
}

// Pure transitions. A notified occurrence and its task live in the same snapshot.
export function changeTasks(s:TaskList,action:TaskAction,now:number):TaskList{
  if(action.type==='add'){
    const title=action.title.trim()
    if(!title||title.length>120)throw new TaskInputError('请输入 1 至 120 个字符的待办。')
    const task={id:s.next,title,due:dueValue(action.date,action.time)}
    return {...s,next:s.next+1,tasks:[...s.tasks,task]}
  }
  if(action.type==='check'){
    if(action.enabled!==true||action.muted!==false)return s
    let changed=false
    const tasks=s.tasks.map(t=>{
      const at=reminderAt(t)
      if(at===undefined||at>now||action.occurrences&&!action.occurrences.some(o=>o.id===t.id&&o.at===at))return t
      changed=true
      return {...t,remindedFor:at}
    })
    return changed?{...s,tasks}:s
  }
  const target=s.tasks.find(t=>t.id===action.id)
  if(!target)return s
  if(action.type==='complete'){
    const done={date:dayOf(now),count:doneToday(s,now)+1}
    return {...s,done,tasks:s.tasks.filter(t=>t!==target)}
  }
  if(!canSnooze(target,now))return s
  return {...s,tasks:s.tasks.map(t=>t===target?{...t,snoozedUntil:now+600000}:t)}
}

const blank=():TaskList=>({version:1,next:1,tasks:[]})
const positive=(n:number)=>Number.isSafeInteger(n)&&n>0
const epoch=(n:number)=>Number.isSafeInteger(n)&&Math.abs(n)<=8640000000000000
function decode(raw:string|null):TaskList{
  if(raw===null)return blank()
  const s:TaskList=JSON.parse(raw)
  const ids=new Set<number>()
  const invalid=()=>{throw new Error('Unreadable task storage')}
  if(!s||s.version!==1||!positive(s.next)||!Array.isArray(s.tasks))invalid()
  if(s.done!==undefined&&(!s.done||!validDay(s.done.date)||!positive(s.done.count)))invalid()
  for(const t of s.tasks){
    if(!t||!positive(t.id)||ids.has(t.id)||t.id>=s.next||typeof t.title!=='string'||!t.title.trim()||t.title.length>120)invalid()
    ids.add(t.id)
    const due=t.due
    if(due!==undefined&&!(due?.kind==='date'&&validDay(due.date)||due?.kind==='time'&&epoch(due.at)))invalid()
    if(t.snoozedUntil!==undefined&&(due?.kind!=='time'||!epoch(t.snoozedUntil)||t.snoozedUntil<=due.at))invalid()
    if(t.remindedFor!==undefined&&(due?.kind!=='time'||!epoch(t.remindedFor)||t.remindedFor>occurrence(t)!))invalid()
  }
  return s
}

// One scheduler owns the key. Re-read before mutations so a restart or wake
// cannot replay an already claimed batch. Commit first, then emit one signal.
export function openTasks(storage?:TodayStorage){
  let memory=blank()
  const read=()=>storage?decode(storage.getItem(todayKey)):memory
  function apply(action:TaskAction,now:number){
    const before=read(),state=changeTasks(before,action,now)
    if(state!==before){
      if(storage)storage.setItem(todayKey,JSON.stringify(state))
      else memory=state
    }
    return {state,changed:state!==before,remind:action.type==='check'&&state!==before}
  }
  return {read,apply}
}
