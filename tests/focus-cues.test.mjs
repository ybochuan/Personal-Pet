import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {existsSync} from 'node:fs'
const path=new URL('../src/focus-cues.ts',import.meta.url)
const m=existsSync(path)?await import(path):{}
const enabled={enabled:true,focused:true,hidden:false,quiet:false,busy:false,editable:false}
const inert={isTrusted:true,repeat:false,isComposing:false,ctrlKey:false,shiftKey:false,altKey:false,metaKey:false}
function forbidden(){throw Error('did not need the typed key')}
const keyless=(flags={})=>Object.defineProperties({...inert,...flags},{key:{get:forbidden},code:{get:forbidden}})
test('no keyboard signal before opt-in, in editables, outside focus, when paused or during manual work',()=>{
 a.equal(typeof m.focusCue,'function')
 for(const field of Object.keys(enabled)){
   a.equal(m.focusCue(keyless(),{...enabled,[field]:!enabled[field]},400,0),null,field)
 }
 for(const flags of [{isComposing:true},{repeat:true},{isTrusted:false},{altKey:true},{metaKey:true}])
   a.equal(m.focusCue(keyless(flags),enabled,400,0),null)
})
test('ordinary activity uses neither key text nor key codes',()=>{
 a.equal(typeof m.focusCue,'function')
 a.equal(m.focusCue(keyless(),enabled,420,20),'typing')
 a.equal(m.focusCue(keyless(),enabled,120,20),null)
})
test('dedicated local chords use whitelisted action IDs only; system shortcuts pass through',()=>{
 a.equal(typeof m.focusCue,'function')
 for(const [code,want] of [['F7','copy'],['F8','paste'],['F9','thinking'],['KeyC',null],['KeyV',null],['F10',null]]){
 const e={...inert,ctrlKey:true,shiftKey:true,code,get key(){forbidden()}}
 a.equal(m.focusCue(e,enabled,410,20),want)
 }
 a.equal(m.focusCue(keyless({ctrlKey:true}),enabled,1100,0),null)
})
