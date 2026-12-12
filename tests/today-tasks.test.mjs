import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {openTasks,rankedTasks,dueValue,doneToday,canSnooze,reminderAt,taskStatus,TaskInputError} from '../src/today-tasks.ts'

const day='2026-12-12'
const now=new Date(2026,11,12,9,0).getTime()
const check={type:'check',enabled:true,muted:false}
const add=(title,date,time)=>({type:'add',title,date,time})
const complete=id=>({type:'complete',id})
const snooze=id=>({type:'snooze',id})

function memory(){
  let data=null
  return {
    getItem(key){assert.equal(key,'lancompanion-today-v1');return data},
    setItem(key,value){assert.equal(key,'lancompanion-today-v1');data=value}
  }
}

test('date-only is a calendar day, distinct from an explicit local midnight',()=>{
  assert.equal(dueValue(),undefined)
  assert.deepEqual(dueValue('2028-02-29'),{kind:'date',date:'2028-02-29'})
  assert.deepEqual(dueValue(day,'00:00'),{kind:'time',at:new Date(2026,11,12).getTime()})
  for(const [date,time] of [['2026-02-29'],['2026-04-31'],['2026-00-01'],['2026-13-12'],['','09:00'],[day,'24:00'],[day,'15:67'],[day,'9:00']])
    assert.throws(()=>dueValue(date,time),TaskInputError)
})

test('DST gap and repeated hour require choosing an unambiguous local time',()=>{
  // On Windows, deleting process.env.TZ alone leaves V8's last override active.
  const tz=process.env.TZ??Intl.DateTimeFormat().resolvedOptions().timeZone
  try{
    process.env.TZ='America/New_York'
    assert.equal(new Date(2026,2,8,2,15).getHours(),3)
    assert.throws(()=>dueValue('2026-03-08','02:15'),TaskInputError)
    assert.throws(()=>dueValue('2026-11-01','01:30'),TaskInputError)
    assert.deepEqual(dueValue('2026-11-01','02:15'),{kind:'time',at:Date.UTC(2026,10,1,7,15)})
  }finally{
    process.env.TZ=tz
  }
})

test('the first three sort by local day, timed before date-only, insertion ties, undated last',()=>{
  const store=openTasks()
  assert.deepEqual(rankedTasks(store.read()),[])
  for(const action of [add('未定'),add('同日无时间',day),add('  上午  ',day,'09:30'),add('上午二',day,'09:30'),add('前天','2026-12-10'),add('下周','2026-12-16')])store.apply(action,now)
  const state=store.read()
  assert.deepEqual(rankedTasks(state).map(t=>t.title),['前天','上午','上午二'])
  assert.deepEqual(rankedTasks(state,Infinity).map(t=>t.title),['前天','上午','上午二','同日无时间','下周','未定'])
  assert.equal(state.tasks[0].title,'未定')
  assert.match(taskStatus(state.tasks[1],now),/今天/)
  assert.doesNotMatch(taskStatus(state.tasks[1],now),/00:00|逾期/)
  assert.match(taskStatus(state.tasks[4],now),/逾期/)
})

test('bad titles cannot create empty or oversize records',()=>{
  const store=openTasks()
  for(const title of [' ','\n','喵'.repeat(121)])assert.throws(()=>store.apply(add(title),now),TaskInputError)
  assert.deepEqual(store.read().tasks,[])
})

test('date-only and undated tasks never trigger, even when many days overdue',()=>{
  const store=openTasks()
  store.apply(add('无时间',day),now)
  store.apply(add('无截止'),now)
  assert.equal(store.read().tasks.length,2)
  assert.equal(store.apply(check,now+7*86400000).remind,false)
  assert.equal(reminderAt(store.read().tasks[0]),undefined)
  assert.equal(canSnooze(store.read().tasks[0],now),false)
})

test('opt-in and quiet gate never consume the pending occurrence',()=>{
  const store=openTasks()
  store.apply(add('例会',day,'09:00'),now)
  assert.equal(store.apply(check,now-1).remind,false)
  for(const gate of [{enabled:false},{muted:true},{enabled:undefined},{muted:undefined}])
    assert.equal(store.apply({...check,...gate},now).remind,false)
  assert.equal(store.apply(check,now).remind,true)
  assert.equal(store.apply(check,now).remind,false)
})

test('one wake-up batch claims every due row, not just the first three, before a restart',()=>{
  const storage=memory()
  const first=openTasks(storage),second=openTasks(storage)
  for(let i=0;i<5;i++)first.apply(add('同名',day,'08:00'),now)
  first.apply(add('稍后',day,'10:00'),now)
  assert.equal(first.apply(check,now).remind,true)
  assert.equal(second.apply(check,now).remind,false)
  assert.equal(openTasks(storage).apply(check,now+3599999).remind,false)
  assert.equal(second.apply(check,now+3600000).remind,true)
  assert.equal(first.apply(check,now+3600000).remind,false)
  assert.equal(first.apply(check,now-3600000).remind,false)
  assert.equal(second.apply(check,now+86400000).remind,false)
})

test('snooze creates exactly one new reminder, retaining the actual deadline',()=>{
  const storage=memory(),store=openTasks(storage)
  const {state}=store.apply(add('到点',day,'09:00'),now)
  const {id}=state.tasks[0]
  assert.equal(canSnooze(state.tasks[0],now-1),false)
  store.apply(check,now)
  assert.equal(canSnooze(store.read().tasks[0],now),true)
  const delayed=store.apply(snooze(id),now).state.tasks[0]
  assert.equal(delayed.due.at,now)
  assert.equal(reminderAt(delayed),now+600000)
  assert.equal(canSnooze(delayed,now),false)
  assert.match(taskStatus(delayed,now),/09:10/)
  store.apply(snooze(id),now+1000)
  assert.equal(openTasks(storage).apply(check,now+599999).remind,false)
  assert.equal(openTasks(storage).apply(check,now+600000).remind,true)
  assert.equal(store.apply(check,now+600001).remind,false)
})

test('completion clears a snoozed occurrence and title; compact count follows local days',()=>{
  const storage=memory(),store=openTasks(storage)
  const {id}=store.apply(add('敏感标题',day,'09:00'),now).state.tasks[0]
  store.apply(check,now)
  store.apply(snooze(id),now)
  store.apply(complete(id),now+5)
  store.apply(complete(id),now+10)
  const {state,remind}=openTasks(storage).apply(check,now+600000)
  assert.equal(remind,false)
  assert.equal(state.tasks.length,0)
  assert.equal(JSON.stringify(state).includes('敏感标题'),false)
  assert.equal(doneToday(state,new Date(2026,11,12,23,59,59).getTime()),1)
  assert.equal(doneToday(state,new Date(2026,11,13).getTime()),0)
})

test('unreadable or incompatible local data is not replaced by an empty list',()=>{
  for(const raw of ['{','{}','{"version":2,"next":1,"tasks":[]}','{"version":1,"next":2,"tasks":[{"id":1,"title":"x","due":{"kind":"date","date":"2026-02-30"}}]}']){
    const storage=memory()
    storage.setItem('lancompanion-today-v1',raw)
    assert.throws(()=>openTasks(storage).apply(add('新'),now))
    assert.equal(storage.getItem('lancompanion-today-v1'),raw)
  }
})

test('no reminder on a failed ledger write, with one retry after recovery',()=>{
  const storage=memory(),store=openTasks(storage)
  store.apply(add('过期',day,'09:00'),now)
  const save=storage.setItem
  storage.setItem=()=>{throw Error('quota')}
  assert.throws(()=>store.apply(check,now))
  storage.setItem=save
  assert.equal(store.apply(check,now).remind,true)
  assert.equal(openTasks(storage).apply(check,now).remind,false)
})
