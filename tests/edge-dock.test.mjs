import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampEdgeDrag, dockIntent, dockLayout, dockOnDrop, edgeBox, readDock } from '../src/edge-dock.ts'

const screen=(x=0, y=0, w=1920, h=1080, dpi=1)=>({
  bounds:{x,y,w,h}, work:{x,y,w,h:h-40}, dpi
})
const main=screen()
const secondary=screen(-1600,-240,1600,1200,1.5)
const drop=(x,y=160,monitors=[main])=>dockOnDrop(edgeBox([x,y],1,100),monitors)

test('only an explicit eligible side drop creates a dock; blocked or vertical edges do not',()=>{
  assert.equal(drop(12).side,'left')
  assert.equal(drop(1688-12).side,'right')
  assert.equal(drop(48),null)
  assert.equal(drop(790,0),null)
  assert.equal(drop(790,792),null)
  assert.equal(dockOnDrop(edgeBox([0,120],1,100),[main],true),null)
  for (const event of ['peek','return','leave']) assert.equal(dockIntent(null,event),null)
})

test('overdrag at either outside edge clamps without a trip back to the primary center',()=>{
  const monitors=[main,secondary]
  assert.deepEqual(clampEdgeDrag([-1665,180],monitors,100),[-1600,180])
  assert.deepEqual(clampEdgeDrag([1980,1025],monitors,100),[1688,792])
  assert.deepEqual(clampEdgeDrag([-6,-90],monitors,100),[-348,-90])
  assert.deepEqual(clampEdgeDrag([347,185],monitors,100),[347,185])
  assert.deepEqual(clampEdgeDrag([347,185],[],100),[347,185])
})

test('a seam uses both physical monitors, even where a taskbar reduces one work area',()=>{
  const monitors=[main,secondary]
  assert.equal(drop(0,200,monitors),null)
  assert.equal(dockOnDrop(edgeBox([-348,100],1.5,100),monitors),null)
  const lower=screen(-1280,500,1280,720)
  assert.equal(drop(0,252,[lower,main]).side,'left')
  assert.equal(drop(0,253,[lower,main]),null)
  assert.equal(drop(0,791,[main,screen(-1000,0,1000,800)]),null)
  assert.equal(dockLayout(drop(0),monitors,100),null)
})

test('only exposed edges away from taskbars are eligible',()=>{
  const leftBar={...main,work:{x:60,y:0,w:1860,h:1080}}
  assert.equal(drop(60,180,[leftBar]),null)
  assert.equal(drop(1688,180,[leftBar]).side,'right')
  assert.equal(drop(1628,200,[{...main,work:{x:0,y:0,w:1860,h:1080}}]),null)
  assert.equal(drop(0,793),null)
  assert.equal(dockLayout(drop(0),[leftBar],100),null)
})

test('peek and leave move only the artwork; a click or tray return undocks',()=>{
  const dock=drop(1688)
  assert.equal(dock.phase,'parked')
  const peek=dockIntent(dock,'peek')
  assert.equal(peek.phase,'peek')
  assert.deepEqual(dockLayout(peek,[main],100).at,[1688,160])
  assert.deepEqual(dockIntent(peek,'leave'),dock)
  assert.deepEqual(dockIntent(dock,'peek',true),dock)
  assert.deepEqual(dockIntent(peek,'peek',true),dock)
  assert.equal(dockIntent(peek,'return',true),null)
  assert.equal(dockIntent(dock,'return'),null)
})

test('neutral head is clipped just beyond midline, not the transparent canvas padding',()=>{
  for (const dpi of [1,1.25,1.5,2]) for(const scale of [70,100,160]){
    const m=screen(0,0,1920,1080,dpi)
    const {w}=edgeBox([0,0],dpi,scale)
    const artWidth=162*scale/100
    for(const x of [0,m.work.w-w]){
      const dock=dockOnDrop(edgeBox([x,80],dpi,scale),[m])
      const center=w/dpi/2+artWidth*(184-180)/360
      const inward=({shiftX})=>x===0?center+shiftX:w/dpi-center-shiftX
      const depth=inward(dockLayout(dock,[m],scale))
      const peek=inward(dockLayout(dockIntent(dock,'peek'),[m],scale))
      assert.ok(depth>0 && depth<=artWidth*3/360)
      assert.equal(peek,depth,'the clickable canvas stays still; the face slides inside it')
    }
  }
})

test('saved docks follow current DPI and available height, not stale physical pixels',()=>{
  const dock=drop(1688,396)
  const changed=screen(0,0,1920,1080,1.5)
  changed.work.y=40
  const next=dockLayout(dock,[changed],160)
  assert.deepEqual(edgeBox([0,0],1.5,160),{x:0,y:0,w:528,h:518})
  assert.deepEqual(next.at,[1392,301])
  const m=screen(-1600,-240,1600,1200,1.5)
  const left=dockOnDrop(edgeBox([-1576,-240],1.5,100),[main,m])
  assert.deepEqual(dockLayout(left,[m,main],100).at,[-1600,-240])
  assert.equal(dockLayout(left,[main],100),null)
  assert.equal(dockLayout(left,[{...m,work:{x:-1600,y:-240,w:300,h:180}}],100),null)
})

test('malformed state or unavailable monitor data never leaves a hidden pet',()=>{
  const dock=drop(0)
  const saved=JSON.parse(JSON.stringify(dockIntent(dock,'peek')))
  assert.deepEqual(readDock(saved),dock)
  for(const invalid of [null,false,{},'bad',{...dock,side:'top'},{...dock,row:2},{...dock,row:NaN},
    {...dock,screen:[-1]},{...dock,screen:[0,0.5]}])assert.equal(readDock(invalid),null)
  assert.equal(dockLayout(dock,[],100),null)
  assert.equal(drop(0,0,[{...main,dpi:0}]),null)
  assert.equal(drop(0,0,[{...main,work:{...main.work,w:-1}}]),null)
})

test('top drag spends transparent headroom even on a high-DPI upper screen',()=>{
  const upper=screen(0,-1200,1920,1200,1.5)
  assert.deepEqual(clampEdgeDrag([400,-900], [main],100),[400,-64])
  assert.deepEqual(clampEdgeDrag([400,-1400],[main,upper],160),[400,-1296])
  assert.deepEqual(clampEdgeDrag([400,-70],[main,upper],100),[400,-64])
  assert.deepEqual(clampEdgeDrag([400,-60],[main,upper],100),[400,-60])
 })