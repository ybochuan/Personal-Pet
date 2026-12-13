import test from 'node:test'
import assert from 'node:assert/strict'
import {openTasks} from '../src/today-tasks.ts'
import {taskScenePreference,nextTaskReminder,markTaskReminder} from '../src/occasion-task-live.ts'

const start=new Date(2026,11,14,9,0).getTime(), minute=60_000
function fixture(){
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}
 const store=openTasks(storage)
 const add=(time,title='synthetic')=>store.apply({type:'add',title,date:'2026-12-14',time},start)
 return {storage,store,add,enable:()=>storage.setItem(taskScenePreference,'1')}
}
test('real desktop agenda is opt-in, and date-only tasks do not raise alerts',()=>{
 const f=fixture();f.add('09:08');f.add('')
 assert.equal(nextTaskReminder(f.storage,start),undefined)
 f.enable()
 assert.equal(nextTaskReminder(f.storage,start).id,'todo-soon')
 const onlyDate=fixture();onlyDate.enable();onlyDate.add('')
 assert.equal(nextTaskReminder(onlyDate.storage,start+1440*minute),undefined)
})
test('soon appears once after display, then due can fire; snooze creates a fresh occurrence without revealing the title',()=>{
 const f=fixture();f.enable();f.add('09:08','private synthetic title')
 const early=nextTaskReminder(f.storage,start)
 assert.equal(nextTaskReminder(f.storage,start).key,early.key)
 assert.equal(JSON.stringify(early).includes('private'),false)
 markTaskReminder(f.storage,early,start)
 assert.equal(nextTaskReminder(f.storage,start+minute),undefined)
 const due=nextTaskReminder(f.storage,start+8*minute)
 assert.equal(due.id,'todo-due')
 markTaskReminder(f.storage,due,start+8*minute)
 assert.equal(nextTaskReminder(f.storage,start+8*minute),undefined)
 f.store.apply({type:'snooze',id:1},start+8*minute)
 assert.equal(nextTaskReminder(f.storage,start+9*minute).id,'todo-soon')
})
test('batch is a single cue and does not consume another reminder added while it is painting',()=>{
 const f=fixture();f.enable();f.add('09:01');f.add('09:02')
 const now=start+9*minute
 const batch=nextTaskReminder(f.storage,now)
 assert.equal(batch.id,'todo-batch')
 f.add('09:01')
 markTaskReminder(f.storage,batch,now)
 const remaining=nextTaskReminder(f.storage,now)
 assert.equal(remaining.id,'todo-overdue')
 assert.deepEqual(remaining.occurrences.map(o=>o.id),[3])
})
test('disabling during rendering does not persist a delivery',()=>{
 const f=fixture();f.enable();f.add('09:01')
 const cue=nextTaskReminder(f.storage,start+minute)
 f.storage.setItem(taskScenePreference,'0')
 markTaskReminder(f.storage,cue,start+minute)
 f.enable()
 assert.equal(nextTaskReminder(f.storage,start+minute).key,cue.key)
})