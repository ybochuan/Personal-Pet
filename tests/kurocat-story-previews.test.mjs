import {strict as a} from 'node:assert'
import {test} from 'node:test'
import * as stories from '../src/kuro-stories.ts'
import {demoEventPlans, theatreCues, eventPose} from '../src/kuro-motion.ts'

const previews=stories.previewStories??stories.kuroStories
const story=id=>{
 const item=previews.find(s=>s.id===id)
 a.ok(item,'Missing preview: '+id)
 return item
}
const beats=id=>story(id).steps.map(step=>step.cue)

test('Codex lets the thought finish, reacts to trouble and checks before celebrating',()=>{
 const think=story('codex-working').steps.find(row=>row.cue==='thinking')
 // The head rises as the idea replaces the three dots; 1.2s used to cut the cue off.
 a.ok(think.ms>2800&&eventPose('thinking',2.8).headY < -10)
 a.ok(beats('codex-stuck').includes('task.failed'))
 a.ok(!beats('codex-stuck').includes('task.finished'))
 a.equal(beats('codex-done').at(-1),'task.finished')
 a.ok(beats('codex-done').includes('answer-ready'))
})

test('the tutorial opens notes after watching; research returns to the source; rest leaves the desk',()=>{
 const tutorial=beats('bili-tutorial')
 a.ok(tutorial.includes('site-changed')&&tutorial.indexOf('turnPage')>tutorial.indexOf('site-changed'))
 const research=beats('lanrag-research')
 a.ok(research.includes('answer-ready')&&research.indexOf('read')>research.indexOf('answer-ready'))
 a.ok(beats('work-break').includes('stretch'))
})

test('each beat goes to one renderer for its full current duration, not a truncated timer',()=>{
 a.equal(typeof stories.storyFrame,'function')
 for(const s of previews){
  for(const row of s.steps){
   const f=stories.storyFrame(row)
   const action=theatreCues.find(c=>c.id===row.cue)
   if(action){
    a.equal(f.event,undefined)
    a.equal(f.theatre,action)
    a.equal(row.ms,action.ms)
   }else{
    a.equal(f.theatre,undefined)
    a.equal(f.event,row.cue)
    a.equal(f.pose,demoEventPlans[row.cue].pose)
    a.equal(row.ms,demoEventPlans[row.cue].ms)
   }
   a.ok(row.caption.trim()&&Array.from(row.caption).length<=15,s.id)
  }
 }
})

test('manual groups have distinct visible stories, each with a local response and a quiet exit',()=>{
 a.deepEqual(stories.previewStoryGroups,['Codex','B 站','工作与休息','节日','纪念日','待办'])
 a.equal(new Set(previews.map(s=>s.id)).size,previews.length)
 for(const group of stories.previewStoryGroups){
  const items=previews.filter(s=>s.group===group)
  a.ok(items.length>0)
  a.equal(new Set(items.map(s=>s.title)).size,items.length)
  a.equal(new Set(items.map(s=>beats(s.id).join('/'))).size,items.length,group)
 }
 for(const s of previews){
  a.ok(stories.previewStoryGroups.includes(s.group))
  a.ok(new Set(beats(s.id)).size>=2,s.id)
  a.ok(s.choices.some(c=>c.id==='quiet')&&s.choices.some(c=>c.id!=='quiet'))
  a.equal(new Set(s.choices.map(c=>c.id)).size,s.choices.length)
  for(const c of s.choices){
   a.deepEqual(Object.keys(c).sort(),['id','label','reply'])
   a.ok(c.label.trim()&&c.reply.trim())
  }
 }
})

test('every holiday in the calendar has a manual story; date-free extras stay out of the calendar',async()=>{
 const {calendarHolidays,addCivilDays}=await import('../src/pet-calendar.ts')
 const holidays=new Set()
 for(let day='2026-01-01';day<'2027-01-01';day=addCivilDays(day,1)){
  for(const h of calendarHolidays(day)) holidays.add(h.id)
 }
 a.ok(holidays.has('spring-eve')&&holidays.has('spring'))
 for(const id of holidays) a.equal(story('holiday-'+id).group,'节日')
 for(const id of ['children','winter-solstice']){
  a.equal(story('holiday-'+id).group,'节日')
  a.ok(!holidays.has(id))
 }
})

test('anniversaries are separate presets and remembrance has no celebration, names or dates',()=>{
 for(const id of ['birthday','together','family','pet-home','milestone','memorial','quiet']){
  const s=story('anniversary-'+id)
  a.equal(s.group,'纪念日')
  a.doesNotMatch(JSON.stringify(s),/\d{4}年|\d+岁|姓名|联系人/)
 }
 for(const id of ['holiday-qingming','holiday-ghost','anniversary-memorial','anniversary-quiet']){
  const s=story(id)
  a.ok(beats(id).every(c=>['read','turnPage','slowBlink'].includes(c)),id)
  a.doesNotMatch(JSON.stringify(s),/庆祝|欢呼|快乐|彩带|烟花|[！!]/)
  a.ok(s.choices.every(c=>['quiet','relax'].includes(c.id)))
 }
})

test('task previews never act on tasks; only confirmed completion earns a check',()=>{
 for(const name of ['created','soon','due','batch','overdue','snoozed','syncing','done','failed','changed']){
  const id='todo-'+name,s=story(id)
  a.equal(s.group,'待办')
  a.equal(beats(id).includes('task.finished'),name==='done',name)
  a.ok(!beats(id).includes('save'))
  for(const c of s.choices) a.doesNotMatch(c.label,/标记完成|确认完成|稍后提醒|重新同步|立即重试/)
  a.doesNotMatch(JSON.stringify(s),/已为你|已经帮你|已帮你|我会提醒|我会通知/)
 }
 a.ok(beats('todo-syncing').includes('task.running'))
 a.ok(beats('todo-failed').includes('task.failed'))
 a.ok(beats('todo-done').indexOf('task.finished')>0)
})
