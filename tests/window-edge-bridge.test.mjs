import assert from 'node:assert/strict'
import test from 'node:test'
import {canvasFraction,decodeEdgeTick} from '../src/window-edge-bridge.ts'
test('validates the local canvas fraction, not a foreign desktop position',()=>{
 assert.deepEqual(canvasFraction({left:120,top:40,right:300,bottom:220},400,250),[.3,.16,.75,.88])
 assert.equal(canvasFraction({left:-2,top:0,right:300,bottom:220},400,250),undefined)
 assert.equal(canvasFraction({left:1,top:1,right:2,bottom:2},400,250),undefined)
})
test('receipt is closed to known semantics and discards, rather than passing through, raw identifiers',()=>{
 assert.deepEqual(decodeEdgeTick({epoch:1,hot:true,event:{kind:'perch',side:'left',contact:{u:.23,v:.62},pid:999,title:'ignore'}}),
  {epoch:1,hot:true,event:{kind:'perch',side:'left',contact:{u:.23,v:.62},strength:'soft'}})
 assert.equal(decodeEdgeTick({epoch:1,hot:true,event:{kind:'perch',side:'left',contact:{u:1.5,v:.62}}}),undefined)
 assert.equal(decodeEdgeTick({epoch:1,hot:true,event:{kind:'foreground',side:'left'}}),undefined)
 assert.deepEqual(decodeEdgeTick({epoch:9,hot:false,event:{kind:'clear'}}),{epoch:9,hot:false,event:{kind:'clear'}})
})