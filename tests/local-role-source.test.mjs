import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bytesForLocalRole, canShowLocalRole, storedLocalRole} from '../src/local-role-source.ts'

test('only an explicitly chosen, decoded local pack replaces the cat',()=>{
 assert.equal(canShowLocalRole(true,true,true,'inkcat'),true)
 assert.equal(canShowLocalRole(false,true,true,'inkcat'),false)
 assert.equal(canShowLocalRole(true,true,false,'inkcat'),false)
 assert.equal(canShowLocalRole(true,false,true,'inkcat'),false)
 assert.equal(canShowLocalRole(true,true,true,'custom'),false)
 assert.equal(storedLocalRole('true'),true)
 for(const bad of ['"true"','1','garbage',null])assert.equal(storedLocalRole(bad),false)
})
test('native IPC bytes accept only bounded binary or integer octets',()=>{
 const value=bytesForLocalRole(new Uint8Array([22,128,255]))
 assert.deepEqual([...new Uint8Array(value)],[22,128,255])
 assert.deepEqual([...new Uint8Array(bytesForLocalRole([0,7,255]))],[0,7,255])
 for(const input of ['abcd',[],[false],[256],[-1],[.5],new ArrayBuffer(16*1024*1024+1)])assert.throws(()=>bytesForLocalRole(input))
})
