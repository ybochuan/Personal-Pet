// Exercise the real SFC and sampler with a synthetic canvas and deterministic clock.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
import {validateLocalRoleManifest} from '../src/local-role-pack.ts'

const require = createRequire(import.meta.url)
const {compileScript,parse} = require('vue/compiler-sfc')
const {createRenderer,h,nextTick,shallowReactive} = require('vue')
const filename = fileURLToPath(new URL('../src/LocalRoleCanvas.vue',import.meta.url))
const {descriptor,errors} = parse(readFileSync(filename,'utf8'),{filename})
assert.deepEqual(errors,[])
const component = compileScript(descriptor,{id:'local-role',inlineTemplate:true})
const code = require('esbuild').buildSync({
  stdin:{contents:component.content,loader:'ts',resolveDir:dirname(filename)},
  format:'cjs',platform:'node',bundle:true,write:false,external:['vue'],
}).outputFiles[0].text

function stage(overrides={}) {
  const manifest = validateLocalRoleManifest({
    version:1, frameWidth:40, frameHeight:80, columns:2, rows:2, anchorX:20, anchorY:78,
    clips:{idle:{start:0,count:2,fps:4,loop:true},tap:{start:2,count:2,fps:8,loop:false}},
  })
  let now=0, id=0
  const pending=new Map(), frames=[], finished=[], faults=[], turns=[]
  const document=Object.assign(new EventTarget(),{hidden:false})
  const media=Object.assign(new EventTarget(),{matches:false})
  const schedule=(fn,ms)=>{pending.set(++id,{fn,ms});return id}
  const cancel=key=>pending.delete(key)
  const window={matchMedia:()=>media,devicePixelRatio:1.5,setTimeout:schedule,clearTimeout:cancel}
  const module={exports:{}}
  runInNewContext(code,{
    module,require,window,document,performance:{now:()=>now},setTimeout:schedule,clearTimeout:cancel,
  })
  const props=shallowReactive({
    pack:{manifest,image:{width:80,height:160}},cue:'tap',serial:1,
    onFinished:cue=>finished.push(cue),onError:()=>faults.push('error'),...overrides,
  })
  const noop=()=>{}
  const ctx=new Proxy({
    globalAlpha:1,
    drawImage:(_image,x,y,w,h)=>frames.push([x,y,w,h]),
    rotate:r=>turns.push(r),
  },{get:(o,k)=>o[k]??noop})
  const canvas={dataset:{},getContext:()=>ctx}
  ctx.canvas=canvas
  const app=createRenderer({
    createElement:()=>canvas,insert:noop,remove:noop,patchProp:noop,
    parentNode:noop,nextSibling:noop,setScopeId:noop,
  }).createApp({render:()=>h(module.exports.default,{...props})})
  app.mount({})
  return {
    document,media,frames,finished,faults,pending,turns,
    async update(changes) { Object.assign(props,changes); await nextTick() },
    tick(ms) {
      now+=ms
      const batch=[...pending.values()]
      pending.clear()
      for (const {fn} of batch) fn()
    },
    stop() { app.unmount(); assert.equal(pending.size,0) },
  }
}

test('an authored one-shot runs once, returns to idle, and can be replayed by serial',async()=>{
  const s=stage()
  assert.deepEqual(s.frames.at(-1),[0,80,40,80])
  s.tick(125)
  assert.deepEqual(s.frames.at(-1),[40,80,40,80])
  s.tick(125)
  assert.deepEqual(s.frames.at(-1),[0,0,40,80])
  s.tick(10000)
  assert.deepEqual(s.finished,['tap'])
  await s.update({serial:2})
  assert.deepEqual(s.frames.at(-1),[0,80,40,80])
  s.tick(10000)
  assert.deepEqual(s.finished,['tap','tap'])
  assert.deepEqual(s.faults,[])
  s.stop()
})

test('visibility, pause, quiet and motion preference stop the only timer and unmount releases listeners',async()=>{
  const s=stage({cue:'idle'})
  assert.equal(s.pending.size,1)
  for (const prop of ['paused','quiet','reducedMotion']) {
    await s.update({[prop]:true})
    assert.equal(s.pending.size,0)
    await s.update({[prop]:false})
    assert.equal(s.pending.size,1)
  }
  for (const [target,key,event] of [[s.media,'matches','change'],[s.document,'hidden','visibilitychange']]) {
    target[key]=true
    target.dispatchEvent(new Event(event))
    assert.equal(s.pending.size,0)
    target[key]=false
    target.dispatchEvent(new Event(event))
    assert.equal(s.pending.size,1)
  }
  s.stop()
  s.document.dispatchEvent(new Event('visibilitychange'))
  s.media.dispatchEvent(new Event('change'))
  assert.equal(s.pending.size,0)
})

test('missing motion uses the idle sheet plus a bounded response, not a blank frame',async()=>{
  const s=stage({cue:'greet',eco:true})
  assert.ok([...s.pending.values()][0].ms>=80)
  s.tick(350)
  assert.ok(s.turns.some(value=>Math.abs(value)>.01))
  assert.equal(s.frames.at(-1)[1],0)
  s.tick(3000)
  assert.deepEqual(s.finished,['greet'])
  assert.deepEqual(s.faults,[])
  s.stop()
})

test('a mismatched replacement sheet remains rejected after a visibility or preference change',async()=>{
  const s=stage()
  const manifest=validateLocalRoleManifest({
    version:1, frameWidth:20, frameHeight:30, columns:1, rows:1, anchorX:10, anchorY:30,
    clips:{idle:{start:0,count:1,fps:1,loop:true}},
  })
  await s.update({pack:{manifest,image:{width:19,height:30}}})
  assert.deepEqual(s.faults,['error'])
  const before=s.frames.length
  await s.update({quiet:true})
  await s.update({quiet:false})
  assert.equal(s.frames.length,before)
  assert.equal(s.pending.size,0)
  await s.update({pack:{manifest,image:{width:20,height:30}}})
  assert.deepEqual(s.frames.at(-1),[0,0,20,30])
  s.stop()
})
