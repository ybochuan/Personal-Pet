import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {appPortalFrame, drawAppPortal} from '../src/app-portal.ts'

const source=name=>readFileSync(new URL('../src/vendor/kurocat/'+name,import.meta.url),'utf8')
const window={}
for(const file of ['spec.js','renderer.js'])runInNewContext(source(file),{window,atob,TextEncoder})
const api=window.KuroRenderer
const skin=window.KuroSpec.resolveSkin(JSON.parse(source('black.kurocat')))
function capture(){
 const stops=[],inks=[],labels=[],images=[],stack=[]
 let anchor=[0,0]
 const gradient=(...bounds)=>{
  const g={bounds,colors:[],addColorStop(at,color){this.colors.push([at,color])}}
  stops.push(g)
  return g
 }
 const ctx=new Proxy({
  canvas:{width:360,height:320},globalAlpha:1,globalCompositeOperation:'source-over',
  createLinearGradient:gradient,createRadialGradient:gradient,
  save(){stack.push([anchor,this.globalAlpha,this.globalCompositeOperation])},
  restore(){[anchor,this.globalAlpha,this.globalCompositeOperation]=stack.pop()},
  translate(...p){anchor=p},
  measureText(label){return {width:label.length*5}},
  fillText(text,x,y){labels.push([text,...anchor,x,y])},
  drawImage(...args){images.push(args)},
  fill(){inks.push(this.fillStyle)}
 },{get:(o,k)=>k in o?o[k]:()=>{}})
 return {ctx,stops,inks,labels,images,stack}
}

test('2.5D desk materials stay within their original mouse/deck paths, including hidden states',()=>{
 const st={...api.createDefaultState(),cat25Coat:true,mouseOffsetX:4,mouseOffsetY:7,mousePressLeft:1}
 for(const [flags,expected] of [[{},['plastic','steel']],[{hideDesk:true},[]],[{hideMouse:true},['steel']],[{hideKeyboard:true},['plastic']]]){
  const trace=capture(),seen=[]
  api.drawScene(trace.ctx,skin,st,{...flags,paintPropMaterial:(ctx,key,...box)=>{
   assert.equal(ctx,trace.ctx);seen.push(key)
   assert.ok(box.length>=4&&box.every(Number.isFinite)&&box[2]>0&&box[3]>0)
  }})
  assert.deepEqual(seen,expected)
  assert.equal(trace.stack.length,0)
  if(!flags.hideDesk&&!flags.hideMouse){
   assert.ok(trace.inks.includes('#50CBB7'));assert.ok(!trace.inks.includes('#FFA35F'))
  }
 }
})
test('faceted keycaps reuse one bevel per row; the pressed key, badge and mask retain their anchors',()=>{
 const st={...api.createDefaultState(),cat25Coat:true}
 api.triggerPracticeKey(st,skin,'Q','q')
 const trace=capture()
 api.drawScene(trace.ctx,skin,st,{hideMouse:true})
 const legends=trace.labels.slice(0,api.KEYCAPS.length)
 assert.deepEqual(legends.map(k=>k[0]),Array.from(api.KEYCAPS,k=>k.legend))
 const [_,x,y]=legends.find(k=>k[0]==='Q')
 const cap=api.KEYCAPS.find(k=>k.legend==='Q')
 const center=api.screenQuadPoint(1-cap.xUnits-cap.widthUnits/2,1-(cap.row+.5)/5)
 assert.ok(Math.abs(x-center.x)<.001&&Math.abs(y-center.y-1.9)<.001)
 assert.deepEqual(trace.labels.at(-1),['q',st.floatingBadges[0].x,st.floatingBadges[0].y,0,.5])
 const bevels=trace.stops.filter(g=>g.bounds.length===4&&g.bounds[1]>240&&g.bounds[3]-g.bounds[1]<9&&g.colors.length>2)
 assert.equal(bevels.length,5)
 assert.ok(bevels.every(b=>trace.inks.filter(i=>i===b).length>=9))
 api.clearPracticeKey(st);api.triggerNeutralKeyBadge(st,'*')
 const masked=capture()
 api.drawScene(masked.ctx,skin,st,{hideDesk:true})
 assert.deepEqual(masked.labels.map(([label])=>label),['*'])
 assert.equal(masked.stack.length,0)
})
test('portal rim and icon have depth without moving the foreground app image, including reduced motion',()=>{
 const icon={}
 for(const still of [false,true]){
  const t=capture()
  const materials=[]
  drawAppPortal(t.ctx,appPortalFrame(1.95,still),icon,(_ctx,key)=>materials.push(key))
  assert.deepEqual(materials,['glass'])
  assert.deepEqual(t.images,[[icon,-26,-26,52,52]])
  assert.ok(t.stops.filter(g=>g.colors.length>=3).length>=3)
  assert.equal(t.stack.length,0)
  assert.equal(t.ctx.globalAlpha,1)
  assert.equal(t.ctx.globalCompositeOperation,'source-over')
 }
})
