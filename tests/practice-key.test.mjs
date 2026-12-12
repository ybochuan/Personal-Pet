import {test} from 'node:test'
import assert from 'node:assert/strict'
import {practiceKey} from '../src/practice-key.ts'
const e=(key,more={})=>({key,code:'',isTrusted:true,isComposing:false,repeat:false,metaKey:false,ctrlKey:false,altKey:false,...more})
test('physical key position and layout-resolved label remain independent',()=>{
 assert.deepEqual(practiceKey(e('q',{code:'KeyA'}),true),{cap:'A',badge:'q'})
 assert.deepEqual(practiceKey(e('A'),true),{cap:'A',badge:'A'})
 assert.deepEqual(practiceKey(e('7'),true),{cap:'7',badge:'7'})
 assert.deepEqual(practiceKey(e('!',{code:'Digit1'}),true),{cap:'1',badge:'!'})
 assert.deepEqual(practiceKey(e('Enter'),true),{cap:'↵',badge:'Enter'})
})
test('block everything outside explicit practice focus, composing, repeats and modifier chords',()=>{
 assert.equal(practiceKey(e('a'),false),null)
 for(const event of [e('a',{ctrlKey:true}),e('a',{metaKey:true}),e('a',{altKey:true}),e('a',{isTrusted:false}),e('a',{repeat:true}),e('a',{isComposing:true}),e('中'),e('Tab'),e('Escape'),e('Dead')])assert.equal(practiceKey(event,true),null)
})