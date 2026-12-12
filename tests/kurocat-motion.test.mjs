import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {motion,spring} from '../src/kuro-motion.ts'
test('official canvas poses expose distinct bounded motion goals',()=>{
 a.equal(motion('sleep',0,0,0).sleep,1)
 a.ok(motion('drowsy',0,0,0).sleep<1)
 a.ok(motion('pounce',10,-10,.1).hunt>motion('pounce',10,-10,1).hunt)
 a.equal(motion('notice',10,-10,0).px,1)
 a.equal(motion('notice',10,-10,0).py,-1)
 a.ok(motion('stretch',0,0,.45).stretch>.99)
})
test('motion interpolates instead of jumping straight to a pose',()=>{
 let x=0,v=0
 ;[x,v]=spring(x,v,1,1/30,84,15)
 a.ok(x>0&&x<.15)
 for(let i=0;i<45;i++)[x,v]=spring(x,v,1,1/30,84,15)
 a.ok(Math.abs(1-x)<.01)
})

