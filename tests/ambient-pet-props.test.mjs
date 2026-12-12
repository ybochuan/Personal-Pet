import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deskVisibility,steadyRainMarks} from '../src/ambient-pet-props.ts'

test('desk hidden in idle and input props do not imply each other',()=>{
 const base={blocked:false,typing:false,pointing:false,manualMouse:false}
 assert.deepEqual(deskVisibility(base),{hideKeyboard:true,hideMouse:true,hideDesk:true})
 assert.deepEqual(deskVisibility({...base,typing:true}),{hideKeyboard:false,hideMouse:true,hideDesk:false})
 assert.deepEqual(deskVisibility({...base,pointing:true}),{hideKeyboard:true,hideMouse:false,hideDesk:false})
 assert.deepEqual(deskVisibility({...base,manualMouse:true}),{hideKeyboard:true,hideMouse:false,hideDesk:false})
 assert.deepEqual(deskVisibility({...base,typing:true,pointing:true,blocked:true}),{hideKeyboard:true,hideMouse:true,hideDesk:true})
})
test('active rain paints bounded rain marks, the absence of rain paints none',()=>{
 assert.deepEqual(steadyRainMarks(false,0,false),[])
 const wet=steadyRainMarks(true,0,false)
 assert.equal(wet.length,9)
 assert.ok(wet.every(q=>q.x>=0&&q.x<360&&q.y>=0&&q.y<240&&q.length>0&&q.length<18))
 assert.notDeepEqual(wet,steadyRainMarks(true,1,false))
 assert.deepEqual(steadyRainMarks(true,0,true),steadyRainMarks(true,1,true))
})