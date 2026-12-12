import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {existsSync} from 'node:fs'
import {demoEventPlans} from '../src/kuro-motion.ts'

const entry=new URL('../src/app-portal.ts',import.meta.url)
const api=existsSync(entry)?await import(entry):{}
const signal={app:'wechat',width:32,height:32,rgba:null}

test('only an explicit supported signal may use the neutral prop; an absent or malformed event is ignored',()=>{
 const decode=api.decodeForegroundIcon
 a.equal(typeof decode,'function')
 a.deepEqual(decode(signal),{app:'wechat',icon:null})
 a.deepEqual(decode({...signal,app:'codex'}),{app:'codex',icon:null})
 for(const value of [null,undefined,'wechat',{},[],{...signal,app:'browser'},
   {...signal,app:'__proto__'},{...signal,app:'wechat.exe'},{...signal,width:16},
   {...signal,height:'32'},{...signal,rgba:undefined},{...signal,rgba:'not pixels'},
   {...signal,rgba:[1,2,3,4]},{...signal,rgba:new Array(4096)}]){
  a.equal(decode(value),null)
 }
})
test('out-of-range or fractional channels cannot be silently clamped into a real icon',()=>{
 const decode=api.decodeForegroundIcon
 a.equal(typeof decode,'function')
 const rgba=Array(4096).fill(0)
 a.deepEqual(decode({...signal,rgba}),{app:'wechat',icon:null})
 rgba[3]=255
 for(const v of [256,-1,NaN,1.1,Infinity,'1',null]){
  rgba[4095]=v
  a.equal(decode({...signal,rgba}),null)
 }
})
test('the dedicated visual does not rewrite the manual window-switch animation',()=>{
 a.deepEqual(api.APP_PORTAL,{id:'app-switch',pose:'notice',ms:3420})
 a.equal(demoEventPlans['app-switch'].prop,'windows')
 a.equal(demoEventPlans['app-switch'].ms,2450)
})
test('peek, two distinct paw dips, lift, proud blink and neutral finish follow the preview',()=>{
 const frame=api.appPortalFrame
 a.equal(typeof frame,'function')
 a.deepEqual([0,.67,1.35,2.24].map(t=>frame(t).stage),['peek','fish','lift','proud'])
 a.ok(frame(.60).cat.headYaw<-.6)
 const first=frame(.86).cat, gap=frame(1.055).cat, second=frame(1.30).cat
 a.ok(first.leftPawActive&&first.leftPaw.y>245)
 a.equal(gap.leftPawActive,false)
 a.ok(second.leftPawActive&&second.leftPaw.x<first.leftPaw.x&&second.leftPaw.y>250)
 a.ok(frame(1.72).cat.leftPaw.y<235)
 a.ok(frame(2.54).cat.headOffsetY<0&&frame(2.87).cat.blinkProgress>.90)
 a.equal(frame(3.40).cat.leftPawActive,false)
 a.equal(frame(3.40).cat.pupilScale,1)
 for(const t of [-.01,NaN,Infinity,3.42,9])a.equal(frame(t),null)
})
test('the prop emerges from the portal, clears the opening and fades without leaving the canvas',()=>{
 const frame=api.appPortalFrame
 a.equal(typeof frame,'function')
 a.equal(frame(.88).icon.alpha,0)
 a.ok(frame(1.58).icon.y>220)
 a.ok(frame(2.05).icon.y<190)
 a.equal(frame(2.52).icon.alpha,1)
 a.equal(frame(3.2).icon.alpha,0)
 a.equal(frame(3.2).opening,0)
 for(let i=0;i<342;i++){
  const f=frame(i/100)
  a.ok(f.opening>=0&&f.opening<=1)
  a.ok(f.icon.x>35&&f.icon.x<120&&f.icon.y>150&&f.icon.y<275)
  a.ok(f.icon.alpha>=0&&f.icon.alpha<=1)
  a.ok(f.cat.leftPaw.x>=99&&f.cat.leftPaw.x<=164)
 }
})
test('reduced motion freezes one readable still with the icon and never revives expired playback',()=>{
 const frame=api.appPortalFrame
 a.equal(typeof frame,'function')
 a.deepEqual(frame(0,true),frame(3.2,true))
 a.equal(frame(0,true).stage,'reduced')
 a.equal(frame(0,true).icon.alpha,1)
 a.equal(frame(3.42,true),null)
})
