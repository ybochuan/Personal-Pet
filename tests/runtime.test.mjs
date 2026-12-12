import {test} from 'node:test'
import assert from 'node:assert/strict'
import {stateAt, eyePose, validRole, pointerInterval, events} from '../src/runtime.ts'
test('ordinary inactivity respects both thresholds and transitions back via wake', () => {
 assert.deepEqual([0,179999,180000,479999,480000].map(idle=>stateAt(idle)),['idle','idle','drowsy','drowsy','sleep'])
 assert.equal(stateAt(20, null, 'wake'),'wake')
 assert.equal(stateAt(480001, null, 'notice'),'sleep')
})
test('demo overrides both gaze and stale idle', () => {
 assert.deepEqual([0,1999,2000,4999,5000,6999,7000].map(t=>stateAt(900000,t,'recoil')),['drowsy','drowsy','sleep','sleep','wake','wake','idle'])
})
test('mouse moves are throttled beyond approach, absent while quiet or asleep',()=>{
 assert.ok(pointerInterval(false,false,false) > pointerInterval(true,false,false))
 assert.ok(pointerInterval(true,true,false) > pointerInterval(true,false,false))
 assert.equal(pointerInterval(true,false,true),Infinity)
 assert.equal(eyePose(2,2,160).action,'recoil')
 assert.equal(eyePose(97,12,160).action,'notice')
 assert.ok(eyePose(-92,10,160).x < 0)
 assert.equal(eyePose(320,0,160).x,0)
})
test('reject network and directory escapes in roles',()=>{
 const manifest={id:'mint',name:'薄荷',accent:'#67ac76',actions:{idle:'a.svg'},say:{copy:['好了']}}
 assert.equal(validRole(manifest,'mint'),true)
 for (const file of ['https://a.com/a.svg','../a.svg','a.svg?b','a.HTML','javascript:a'])
 assert.equal(validRole({...manifest,actions:{idle:file}},'mint'),false)
 assert.equal(validRole(manifest,'../mint'),false)
})
test('all explicit demo event IDs are distinct',()=>{
 assert.deepEqual(events.map(x=>x.event),['site-changed','click','copy','paste','file-opened','answer-ready','task.finished'])
})
