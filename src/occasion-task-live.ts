import {openTasks,reminderAt,type TodayStorage} from './today-tasks.ts'

export const taskScenePreference='lancompanion-task-scenes-v1'
const soonKey='lancompanion-task-scene-soon-v1'
const minute=60_000
type Occurrence={id:number;at:number}
export type TaskReminderCue={id:'todo-soon'|'todo-due'|'todo-overdue'|'todo-batch';phase:'day';key:string;occurrences:Occurrence[]}

export function taskScenesEnabled(storage?:TodayStorage){
 try{return storage?.getItem(taskScenePreference)==='1'}catch{return false}
}
function seenSoon(storage:TodayStorage){
 const value:unknown=JSON.parse(storage.getItem(soonKey)??'[]')
 return Array.isArray(value)?value.filter((x):x is string=>typeof x==='string').slice(-250):[]
}
const stamp=({id,at}:Occurrence)=>id+':'+at

export function nextTaskReminder(storage:TodayStorage,now:number):TaskReminderCue|undefined{
 if(!taskScenesEnabled(storage))return
 const occurrences=openTasks(storage).read().tasks.flatMap(t=>{
  const at=reminderAt(t)
  return at===undefined?[]:[{id:t.id,at}]
 })
 const elapsed=occurrences.filter(t=>t.at<=now)
 const ledger=elapsed.length?[]:seenSoon(storage)
 const soon=elapsed.length?[]:occurrences.filter(t=>t.at>now&&t.at<=now+10*minute&&!ledger.includes(stamp(t)))
 const selected=elapsed.length?elapsed:soon
 if(!selected.length)return
 const id=elapsed.length>1?'todo-batch':elapsed.length===0?'todo-soon':now-elapsed[0].at>5*minute?'todo-overdue':'todo-due'
 return {id,phase:'day',key:id+':'+selected.map(stamp).join(','),occurrences:selected}
}

export function markTaskReminder(storage:TodayStorage,cue:TaskReminderCue,now:number){
 if(!taskScenesEnabled(storage))return
 if(cue.id==='todo-soon'){
  storage.setItem(soonKey,JSON.stringify([...new Set([...seenSoon(storage),...cue.occurrences.map(stamp)])].slice(-250)))
 }else{
  openTasks(storage).apply({type:'check',enabled:true,muted:false,occurrences:cue.occurrences},now)
 }
}
