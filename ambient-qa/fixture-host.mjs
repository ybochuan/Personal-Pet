// In-memory Vue fixture, not a real browser. Loads only local checked-out project files.
// The supplied source root is trusted application code; this is not a sandbox for untrusted JS.
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {resolve,join,dirname,relative,delimiter} from 'node:path'
import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {start} from './weather-cases.mjs'
const root=resolve(process.env.LANCOMPANION_SOURCE||fileURLToPath(new URL('../',import.meta.url)))
const roots=[...(process.env.LANCOMPANION_OVERLAYS||'').split(delimiter).filter(Boolean).map(p=>resolve(p)),root]
const from=createRequire(join(root,'package.json'))
const vue=from('vue'),ts=from('typescript'),{compileScript,parse}=from('vue/compiler-sfc')
const sources=new Map(),modules=new Map()
const input=name=>{
 const p=roots.map(x=>join(x,name)).find(existsSync)
 if(!p)throw Error('Missing local input '+name)
 const raw=readFileSync(p,'utf8')
 sources.set(name,raw)
 return raw
}
export const sourceDigest=()=>createHash('sha256').update(JSON.stringify([...sources].sort(([a],[b])=>a.localeCompare(b)))).digest('hex')
function roles(){
 const index=JSON.parse(input('public/characters/index.json'))
 const out={'index.json':index}
 for(const {id} of index){
  const pet=out[id+'/pet.json']=JSON.parse(input('public/characters/'+id+'/pet.json'))
  for(const file of new Set(Object.values(pet.actions))) out[id+'/'+file]=readFileSync(join(root,'public/characters',id,file),'base64')
 }
 return out
}
function code(name){
 if(modules.has(name))return modules.get(name)
 let source=input(name)
 if(name.endsWith('.vue')){
  const {descriptor,errors}=parse(source,{filename:name})
  assert.deepEqual(errors,[])
  source=compileScript(descriptor,{id:'data-v-qa',inlineTemplate:true}).content
 }
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 modules.set(name,output)
 return output
}
function load(env,blocked){
 const cache=new Map()
 function read(path){
  const name=path.replaceAll('\\','/')
  if(cache.has(name))return cache.get(name)
  if(name.endsWith('.json'))return JSON.parse(input(name))
  if(name.endsWith('?raw'))return input(name.slice(0,-4))
  const out={}
  cache.set(name,out)
  const local=id=>{
   if(id==='vue'||id==='lucide-vue-next'||id==='motion/mini')return from(id)
   if(id==='@tauri-apps/api/core')return {isTauri:()=>false,invoke:blocked('native invoke')}
   if(id==='@tauri-apps/api/window')return {getCurrentWindow:blocked('native window')}
   if(id==='@tauri-apps/api/event')return {listen:blocked('native listener')}
   assert.ok(id.startsWith('.'),'Unexpected runtime import: '+id)
   const path=relative(root,resolve(root,dirname(name),id))
   assert.ok(!path.startsWith('..'))
   return read(/\.(?:ts|vue|json|m?js)$|\?raw$/.test(path)?path:path+'.ts')
  }
  new Function('exports','require',...Object.keys(env),code(name)+'\n//# sourceURL='+name)(out,local,...Object.values(env))
  return out
 }
 return read
}
function clock(){
 let now=0,id=0
 const timers=new Map(),raf=new Map()
 const add=(fn,ms=0,repeat=false)=>{
  const delay=Math.max(1,Math.round(ms))
  const n=++id
  timers.set(n,{at:now+delay,delay,repeat,fn})
  return n
 }
 const clear=n=>timers.delete(n)
 const flush=async()=>{
  await new Promise(done=>setImmediate(done))
  await vue.nextTick()
 }
 const DateFixture=class extends Date{
  constructor(...args){super(...(args.length?args:[start+now]))}
  static now(){return start+now}
 }
 const tick=async(ms,{frames=true}={})=>{
  const end=now+ms
  let guard=0
  while(now<end){
   const step=Math.min(end,now+(frames?50:ms))
   const next=[...timers.values()].reduce((t,v)=>Math.min(t,v.at),step)
   now=next
   if(++guard>20000)throw Error('unbounded timer loop')
   for(const [n,t] of timers)if(t.at<=now){
    if(t.repeat)t.at+=t.delay;else timers.delete(n)
    t.fn()
    await vue.nextTick()
   }
   if(frames&&next===step)for(const [n,fn] of [...raf]){
    if(!raf.delete(n))continue
    fn(now)
    await vue.nextTick()
   }
  }
  await flush()
 }
 return {flush,tick,pending:()=>timers.size+raf.size,rafCount:()=>raf.size,
  intervals:()=>[...timers.values()].filter(x=>x.repeat).map(x=>x.delay),
  now:()=>now,primitives:{setTimeout:add,setInterval:(fn,ms)=>add(fn,ms,true),clearTimeout:clear,clearInterval:clear,
   requestAnimationFrame(fn){raf.set(++id,fn);return id},cancelAnimationFrame(n){raf.delete(n)},
   Date:DateFixture,performance:{now:()=>now}}}
}
const all=n=>[n,...n.children.flatMap(all)]
const text=n=>all(n).map(k=>k.tag==='#comment'?'':k.text).join('')
class Host extends EventTarget{
 props={};text='';children=[];parentNode=null;dataset={};style={};value='';tagName='';type='';width=0;height=0
 constructor(tag,value=''){super();this.tag=tag;this.tagName=tag.toUpperCase();this.text=value}
 get options(){return all(this).filter(n=>n.tag==='option')}
 get selectedIndex(){return this.options.findIndex(n=>n.selected)}
 set selectedIndex(i){this.options.forEach((n,j)=>n.selected=i===j);this.value=this.options[i]?.value??''}
 get parentElement(){return this.parentNode}
 getBoundingClientRect(){return {x:0,y:0,width:200,height:200}}
 getRootNode(){return document}
 getContext(){return this.ctx??=context(this)}
 getAttribute(k){return this.props[k]??null}
}
function remove(el){
 const old=el.parentNode?.children
 if(old?.includes(el))old.splice(old.indexOf(el),1)
 el.parentNode=null
}
const renderer=vue.createRenderer({
 createElement:tag=>new Host(tag),createText:t=>new Host('#text',t),createComment:t=>new Host('#comment',t),
 insert(el,parent,anchor){
  remove(el);el.parentNode=parent
  parent.children.splice(anchor?parent.children.indexOf(anchor):parent.children.length,0,el)
 },
 remove,parentNode:el=>el.parentNode,nextSibling:el=>el.parentNode?.children[el.parentNode.children.indexOf(el)+1],
 setText(el,t){el.text=t},setElementText(el,t){el.text=t;el.children=[]},
 patchProp(el,k,old,v){
  el.props[k]=v
  if(k==='type'||k==='disabled'||k==='checked')el[k]=v
  if(k==='value'){el._value=v;el.value=String(v??'')}
  if(k.startsWith('data-'))el.dataset[k.slice(5).replace(/-([a-z])/g,(_,a)=>a.toUpperCase())]=v
 },setScopeId(){}
})
// A recording context tracks transforms and post-cat effects, not pixels or occlusion.
function context(canvas){
 let matrix=[1,0,0,1,0,0],stack=[],inside=false
 const transform=(a,b,c,d,e,f)=>{
  const [aa,ab,ac,ad,ae,af]=matrix
  matrix=[aa*a+ac*b,ab*a+ad*b,aa*c+ac*d,ab*c+ad*d,aa*e+ac*f+ae,ab*e+ad*f+af]
 }
 const gradient=()=>({addColorStop(){}})
 const ctx={canvas,globalAlpha:1,trace:[],get depth(){return stack.length},get matrix(){return matrix.slice()},
  beforeCat(){inside=true;this.trace=[];this.soles=[]},afterCat(){inside=false},
  save(){stack.push(matrix)},restore(){assert.ok(stack.length,'canvas.restore without save');matrix=stack.pop()},
  scale:(x,y)=>transform(x,0,0,y,0,0),translate:(x,y)=>transform(1,0,0,1,x,y),
  rotate:t=>transform(Math.cos(t),Math.sin(t),-Math.sin(t),Math.cos(t),0,0),
  transform,setTransform:(...m)=>{matrix=m},resetTransform:()=>{matrix=[1,0,0,1,0,0]},
  createLinearGradient:gradient,createRadialGradient:gradient,measureText:s=>({width:s.length*8})}
 for(const k of 'arc arcTo beginPath bezierCurveTo clearRect clip closePath drawImage ellipse fill fillRect fillText lineTo moveTo quadraticCurveTo rect roundRect setLineDash stroke strokeRect translateText'.split(' ')){
  ctx[k]=(...args)=>{
   if(inside){
    // The original KuroRenderer draws the standard tucked hind paws as full ellipses:
    // local x = +/-26.5, y = 8.5 (or staggered); radii 8.5 and 5.5–6.25.
    // Transform their lowest point back to logical 360×320 coordinates.
    const [x,y,rx,ry]=args
    if(k==='ellipse'&&Math.abs(x)===26.5&&rx===8.5&&ry>=5.5&&ry<=6.25&&args[4]===0){
     const [a,b,c,d,e,f]=matrix
     ctx.soles.push({x:(a*x+c*y+e)*360/canvas.width,y:(b*x+d*y+f+Math.hypot(b*rx,d*ry))*320/canvas.height})
    }
    return
   }
   assert.ok(!args.some(v=>typeof v==='number'&&!Number.isFinite(v)),k+' non-finite drawing command')
   ctx.trace.push([k,...args.map(v=>typeof v==='number'?Math.round(v*10)/10:typeof v==='string'?v:'object')])
  }
 }
 return ctx
}
export function fixture({reduced=false,dpr=1}={}){
 const timer=clock(),store=new Map(),requests=[],queue=[],forbidden=[],errors=[],frames=[]
 const blocked=k=>()=>{forbidden.push(k);throw Error('Forbidden in fixture: '+k)}
 const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
 const navigator={geolocation:{getCurrentPosition:blocked('location'),watchPosition:blocked('watch location')}}
 const fetch=async(url,opts)=>{
  const u=new URL(url)
  if(!['https://geocoding-api.open-meteo.com/v1/search','https://api.open-meteo.com/v1/forecast'].includes(u.origin+u.pathname))blocked('other endpoint')()
  requests.push({url:u,opts})
  if(!queue.length)blocked('fetch not scripted')()
  const data=await queue.shift()
  return {ok:data!==null,json:async()=>data}
 }
 const media=Object.assign(new EventTarget(),{matches:reduced})
 const doc=Object.assign(new EventTarget(),{hidden:false,fullscreenElement:null,createElement:t=>new Host(t),hasFocus:()=>true})
 const memory=Object.assign(new EventTarget(),timer.primitives,{localStorage,fetch,navigator,document:doc,
  __ROLES__:roles(),devicePixelRatio:dpr,matchMedia:()=>media,
  Audio:class{constructor(){blocked('audio')()}},AudioContext:class{constructor(){blocked('Web Audio')()}},
  Notification:class{constructor(){blocked('OS notification')()}},WebSocket:class{constructor(){blocked('socket')()}},
  XMLHttpRequest:class{constructor(){blocked('request')()}},BroadcastChannel:class{constructor(){blocked('native broadcast')()}}})
 // Only Vue's DOM form directives read these globals; app globals are injected lexically.
 globalThis.Document=EventTarget;globalThis.ShadowRoot=class{};globalThis.document=doc
 const env={...memory,window:memory,globalThis:memory,Element:Host,HTMLSelectElement:Host,Path2D:class{ellipse(){}rect(){}},
  requestAnimationFrame:timer.primitives.requestAnimationFrame,cancelAnimationFrame:timer.primitives.cancelAnimationFrame}
 const read=load(env,blocked)
 const rootNode=new Host('root')
 const nodes=(start=rootNode)=>all(start),find=fn=>nodes().find(fn),canvas=()=>find(n=>n.tag==='canvas'&&n.props['data-kuro-skin']!=null)
 const invoke=async(el,method)=>{
  assert.ok(el,'missing element for '+method)
  assert.ok(!el.disabled,'disabled: '+text(el))
  assert.equal(typeof el.props[method],'function',method+' not found on '+el.tag)
  el.props[method]({target:el,currentTarget:el,preventDefault(){},stopPropagation(){}})
  await timer.flush()
 }
 const click=el=>invoke(el,'onClick')
 let app
 async function mount(){
  const src=read('src/App.vue').default
  const r=memory.KuroRenderer,draw=r.drawScene
  r.drawScene=function(ctx,skin,state,options){
   const f={t:timer.now(),w:ctx.canvas.width,h:ctx.canvas.height,baseline:r.HIND_FOOT_REST.y,
     transform:ctx.matrix,onscreen:ctx.canvas===canvas(),desk:!options?.hideDesk,showMouse:!options?.hideDesk&&!options?.hideMouse,showKeyboard:!options?.hideDesk&&!options?.hideKeyboard,squash:state.bodySquash,lie:state.lieIntensity||0,
     left:state.leftPawActive?{...state.leftPaw}:null,right:state.rightPawActive?{...state.rightPaw}:null,
     mouse:{dx:state.mouseOffsetX,dy:state.mouseOffsetY,left:state.mousePressLeft,right:state.mousePressRight,opacity:state.mouseOpacity??1},earFold:state.earFold,pupilScale:state.pupilScale,gaze:state.eyeGazeX,yaw:state.headYaw,ears:state.earTwitch,shift:state.bodyShiftX,headY:state.headOffsetY,blink:state.blinkProgress}
   ctx.beforeCat()
   const a=draw.call(this,ctx,skin,state,options)
   ctx.afterCat()
   f.commands=ctx.trace;f.soles=ctx.soles;f.seat=a?.seatY;frames.push(f)
   return a
  }
  app=renderer.createApp(src)
  app.config.errorHandler=(err,_v,info)=>errors.push(String(err?.stack??err)+' in '+info)
  app.mount(rootNode)
  await timer.flush()
  assert.deepEqual(errors,[])
 }
 return {read,requests,errors,forbidden,frames,store,...timer,click,invoke,find,nodes,canvas,text:(el=rootNode)=>text(el),
  start:mount,async dispose(){app?.unmount();await timer.flush()},
  async scale(s){
   await click(find(n=>n.props['data-size-reset']!=null))
   for(let i=0;i<Math.abs(s-100)/10;i++)await click(find(n=>n.props[s>100?'data-size-up':'data-size-down']!=null))
   assert.equal(+find(n=>n.tag==='main').props['data-scale'],s)
  },
  async active(ms){while(ms>0){memory.dispatchEvent(new Event("wheel"));await timer.tick(Math.min(ms,60000),{frames:false});ms-=60000}},async hide(hidden){doc.hidden=hidden;doc.dispatchEvent(new Event('visibilitychange'));await timer.flush()},
  async fullscreen(on){doc.fullscreenElement=on?new Host('div'):null;doc.dispatchEvent(new Event('fullscreenchange'));await timer.flush()},
  async pointer(type,x=100,y=100,buttons=0,pointerType="mouse"){memory.dispatchEvent(Object.assign(new Event(type),{pointerType,buttons,clientX:x,clientY:y}));await timer.flush()},
  async pointerDown(){memory.dispatchEvent(Object.assign(new Event("pointerdown"),{pointerType:"mouse"}));await timer.flush()},
  async reduced(on){media.matches=on;media.dispatchEvent(new Event('change'));await timer.flush()},
  answer(v){queue.push(v)},defer(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}}
 }
}


