import {test} from 'node:test'
import assert from 'node:assert/strict'
import {globalKeycapScene} from '../src/global-key-display.ts'
import {practiceKey} from '../src/practice-key.ts'
const local=(key,code)=>practiceKey({key,code,isTrusted:true,isComposing:false,repeat:false,ctrlKey:false,altKey:false,metaKey:false},true)
test('native key chooses the same physical cap as focused practice',()=>{
 for(const [raw,key,code] of [['A','a','KeyA'],['7','7','Digit7'],['Enter','Enter','Enter'],['Space',' ','Space'],['↑','ArrowUp','ArrowUp']])assert.equal(globalKeycapScene(raw,false)?.cap,local(key,code)?.cap)
 assert.deepEqual(globalKeycapScene('F12',false),{cap:'',badge:'F12'})
})
test('no actual cap reaches renderer while masked',()=>{
 for(const key of ['A','Enter','Ctrl+C','*'])assert.deepEqual(globalKeycapScene(key,true),{cap:'',badge:'*'})
 assert.equal(globalKeycapScene('password',false),undefined)
})
