// Compiles and mounts the real Vue SFC in an in-memory renderer. Only the DOM,
// wall clock, timer and storage boundaries are fixtures; no packages are installed.
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import * as tasks from '../src/today-tasks.ts'

const from=createRequire(resolve(process.env.LANCOMPANION_SOURCE??'.','package.json'))
const vue=from('vue'),ts=from('typescript')
const {parse,compileScript,compileStyle}=from('vue/compiler-sfc')
const filename='TodayCard.vue'
const {descriptor,errors}=parse(readFileSync(new URL('../src/'+filename,import.meta.url),'utf8'),{filename})
assert.deepEqual(errors,[])
for(const style of descriptor.styles){
  assert.deepEqual(compileStyle({source:style.content,id:'data-v-today',scoped:true,filename}).errors,[])
}
const script=compileScript(descriptor,{id:'data-v-today',inlineTemplate:true})
const js=ts.transpileModule(script.content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
const output={}
new Function('exports','require',js.outputText)(output,name=>{
  if(name==='vue')return vue
  if(name==='./today-tasks')return tasks
  throw new Error('Unexpected runtime dependency: '+name)
})
const component=output.default
class Host extends EventTarget {
  tag;props={};children=[];text='';parentNode=null
  constructor(tag,text=''){super();this.tag=tag;this.text=text}
  getRootNode(){return document}
}
function remove(el){
  const list=el.parentNode?.children
  if(list)list.splice(list.indexOf(el),1)
  el.parentNode=null
}
const renderer=vue.createRenderer({
  createElement:tag=>new Host(tag),createText:t=>new Host('#text',t),createComment:()=>new Host('#comment'),
  insert(el,parent,anchor){
    remove(el);el.parentNode=parent
    parent.children.splice(anchor?parent.children.indexOf(anchor):parent.children.length,0,el)
  },
  remove,parentNode:el=>el.parentNode,nextSibling:el=>el.parentNode?.children[el.parentNode.children.indexOf(el)+1],
  setText(el,t){el.text=t},setElementText(el,t){el.text=t;el.children=[]},
  patchProp(el,key,old,value){el.props[key]=value;if(key==='type')el.type=value},
  setScopeId(){}
})
const all=el=>[el,...el.children.flatMap(all)]
const text=el=>all(el).map(n=>n.text).join('')
function memory(){
  let value=null
  return {getItem(){return value},setItem(_,v){value=v}}
}
const start=new Date(2026,11,12,9,0).getTime()
async function mount(t,options={},slots={}){
  const timers=new Map(),events=[]
  globalThis.Document=class extends EventTarget {}
  globalThis.ShadowRoot=class {}
  globalThis.document=Object.assign(new Document(),{hidden:false})
  globalThis.window=Object.assign(new EventTarget(),{
    clearTimeout:id=>timers.delete(id),setTimeout(fn,ms){timers.set(fn,ms);return fn}
  })
  let now=start,closed=false
  t.mock.method(Date,'now',()=>now)
  const props=vue.shallowReactive({...options,onRemind:(...args)=>events.push(args)})
  const root=new Host('root')
  const app=renderer.createApp({render:()=>vue.h(component,props,slots)})
  app.mount(root)
  const close=()=>{if(!closed){app.unmount();closed=true}}
  t.after(close)
  await vue.nextTick()
  const find=(tag,ok=()=>true)=>all(root).find(el=>el.tag===tag&&ok(el))
  return {
    root,events,props,timers,close,find,
    input(type,value){
      const el=find('input',n=>n.type===type)
      assert.ok(el,'missing input: '+type)
      el.value=value;el.dispatchEvent(new Event('input'))
    },
    async submit(){
      let stopped=false
      find('form').props.onSubmit({preventDefault(){stopped=true}})
      assert.ok(stopped);await vue.nextTick()
    },
    async click(label){
      const button=find('button',b=>text(b).includes(label))
      assert.ok(button,'missing button: '+label)
      button.props.onClick({});await vue.nextTick()
    },
    async wake(ms){
      now=start+ms
      window.dispatchEvent(new Event('focus'));await vue.nextTick()
    },
    async fireTimer(ms){
      assert.equal(timers.size,1)
      const [callback]=timers.keys()
      timers.delete(callback)
      now=start+ms;callback();await vue.nextTick()
    },
    async hide(hidden){
      document.hidden=hidden
      document.dispatchEvent(new Event('visibilitychange'));await vue.nextTick()
    }
  }
}

test('actual empty card mounts, renders supplied read-only context, creates and completes a date-only task',async t=>{
  const storage=memory()
  const m=await mount(t,{storage,weather:'深圳 · 晴',calendar:['10:00 周会','12:00 午餐']})
  assert.match(text(m.root),/暂无待办/)
  assert.match(text(m.root),/深圳 · 晴/)
  assert.match(text(m.root),/10:00 周会/)
  assert.equal(storage.getItem(),null)
  m.input('text','  <b>存档</b>  ');m.input('date','2026-12-12')
  await m.submit()
  assert.match(text(m.root),/<b>存档<\/b>/)
  assert.match(text(m.root),/仅日期/)
  assert.ok(!storage.getItem().includes('周会'))
  assert.equal(m.find('input',el=>el.type==='text').value,'')
  await m.click('完成')
  assert.match(text(m.root),/已完成 1 项/)
  assert.ok(!storage.getItem().includes('存档'))
  assert.deepEqual(m.events,[])
  m.close()
  assert.equal(m.timers.size,0)
})

test('short list expands; scoped read-only slots do not create local tasks',async t=>{
  const storage=memory(),store=tasks.openTasks(storage)
  for(const title of ['甲','乙','丙','丁'])store.apply({type:'add',title},start)
  const m=await mount(t,{storage},{weather:()=>vue.h('span','多云'),calendar:()=>vue.h('span','下午场')})
  assert.match(text(m.root),/多云/)
  assert.match(text(m.root),/下午场/)
  assert.doesNotMatch(text(m.root),/丁/)
  await m.click('全部')
  assert.match(text(m.root),/丁/)
  assert.equal(store.read().tasks.length,4)
})

test('opt-in reminder has zero payload; hidden, muted, repeated wake, restart and snooze respect the ledger',async t=>{
  const storage=memory()
  const m=await mount(t,{storage})
  m.input('text','仅本地机密标题');m.input('date','2026-12-12');m.input('time','09:00')
  await m.submit()
  assert.deepEqual(m.events,[])
  await m.hide(true)
  m.props.remindersEnabled=true
  await m.wake(0)
  assert.deepEqual(m.events,[])
  m.props.muted=true
  await vue.nextTick()
  await m.hide(false)
  assert.deepEqual(m.events,[])
  m.props.muted=false
  await vue.nextTick()
  assert.deepEqual(m.events,[[]])
  await m.wake(0)
  await m.click('10 分钟')
  assert.match(text(m.root),/09:10/)
  await m.wake(599999)
  assert.deepEqual(m.events,[[]])
  await m.wake(600000)
  assert.deepEqual(m.events,[[],[]])
  m.close()
  const reopened=await mount(t,{storage,remindersEnabled:true})
  await reopened.wake(3600000)
  assert.deepEqual(reopened.events,[])
  await reopened.click('完成')
  assert.match(text(reopened.root),/已完成 1 项/)
})

test('failure to persist the ledger never publishes a reminder and a retry is safe',async t=>{
  const storage=memory()
  tasks.openTasks(storage).apply({type:'add',title:'敏感',date:'2026-12-12',time:'08:00'},start)
  const save=storage.setItem
  storage.setItem=()=>{throw Error('敏感错误和地址')}
  const m=await mount(t,{storage,remindersEnabled:true})
  assert.deepEqual(m.events,[])
  assert.ok(m.find('div',n=>n.props.role==='alert'))
  assert.doesNotMatch(text(m.root),/敏感错误/)
  storage.setItem=save
  await m.click('重试')
  assert.deepEqual(m.events,[[]])
  await m.wake(1000)
  assert.deepEqual(m.events,[[]])
})

test('one timer reaches an exact deadline, pagehide pauses it and pageshow coalesces a sleep catch-up',async t=>{
  const storage=memory(),store=tasks.openTasks(storage)
  for(const time of ['09:01','09:02','09:03'])store.apply({type:'add',title:time,date:'2026-12-12',time},start)
  const m=await mount(t,{storage,remindersEnabled:true})
  await m.wake(32000)
  assert.deepEqual([...m.timers.values()],[28000])
  await m.fireTimer(60000)
  assert.deepEqual(m.events,[[]])
  window.dispatchEvent(new Event('pagehide'))
  assert.equal(m.timers.size,0)
  await m.wake(200000)
  assert.deepEqual(m.events,[[]])
  window.dispatchEvent(new Event('pageshow'))
  await vue.nextTick()
  assert.deepEqual(m.events,[[],[]])
  m.close()
  window.dispatchEvent(new Event('pageshow'))
  assert.equal(m.timers.size,0)
})

test('a failed add pauses polling, retains the draft and never fabricates a saved task',async t=>{
  const storage=memory(),save=storage.setItem
  const m=await mount(t,{storage})
  m.input('text','草稿保留')
  storage.setItem=()=>{throw Error('write denied')}
  await m.submit()
  assert.equal(m.timers.size,0)
  assert.equal(storage.getItem(),null)
  assert.equal(m.find('input',n=>n.type==='text').value,'草稿保留')
  storage.setItem=save
  await m.click('重试')
  await m.submit()
  assert.equal(tasks.openTasks(storage).read().tasks[0].title,'草稿保留')
})
