import test from 'node:test'
import assert from 'node:assert/strict'
import {createTrustTaps,createTrustDrag} from '../src/trust-gestures.ts'
test('one ordinary click is not conflated with rapid or unrelated events',()=>{
 const t=createTrustTaps()
 t.press(100);assert.equal(t.complete(2099),undefined)
 assert.deepEqual(t.complete(2100),{count:1,peak:1,spanMs:0})
 assert.equal(t.complete(9000),undefined)
})
test('continuous poking stops at one ten-second group until a genuine quiet gap',()=>{
 const t=createTrustTaps()
 for(let s=0;s<10000;s+=100)t.press(s)
 const g=t.complete(10000)
 assert.ok(g.peak>=5)
 for(let s=10100;s<13000;s+=100)assert.equal(t.press(s),undefined)
 assert.equal(t.complete(15000),undefined)
 t.press(16000);assert.equal(t.complete(18000).count,1)
})
test('one quick drag is not a scare, three large reversals in a second qualify',()=>{
 const t=createTrustDrag();t.begin(10,10,10,60)
 t.move(140,10,110);assert.equal(t.finish(),false)
 t.begin(10,10,0,60)
 for(const [i,x] of [70,5,68,4].entries())t.move(x,10,100+i*100)
 assert.equal(t.finish(),true)
})

test('only the first press binds the observed retreat and start time',()=>{
 const t=createTrustTaps()
 t.press(9900,42);t.press(10100,43);t.press(10300,43)
 assert.deepEqual(t.complete(12350),{count:3,peak:3,spanMs:400,observedRetreat:42,startedAt:9900})
})

test('Busy retries the same group, but timeouts and changed epochs never replay',async()=>{
 const {sendTrustRequest}=await import('../src/trust-gestures.ts')
 const event={event_id:42},calls=[]
 const send=async req=>{calls.push(req);if(calls.length<3)throw 'Busy';return true}
 assert.equal(await sendTrustRequest(event,send,()=>true),true)
 assert.deepEqual(calls,[event,event,event])
 let n=0
 await assert.rejects(sendTrustRequest(event,async()=>{n++;throw 'Timeout'},()=>true),e=>e==='Timeout')
 assert.equal(n,1)
 assert.equal(await sendTrustRequest(event,async()=>{n++;throw 'Busy'},()=>n<2),undefined)
 assert.equal(n,2)
})
