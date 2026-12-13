import {test} from 'node:test'
import assert from 'node:assert/strict'
import {frontContacts,paintCatContact} from '../src/cat25-contact.ts'

test('seated ground lives at the paw plane rather than the bottom of the window',()=>{
 const f=frontContacts(184,226,0,19)
 assert.equal(f.y,244)
 assert.deepEqual(f.paws.map(p=>[p.x,p.y,p.weight]),[[165,244,1],[203,244,1]])
 const shifted=frontContacts(210,226,0,19)
 assert.equal(shifted.x-f.x,26)
 const lay=frontContacts(184,236,1,17)
 assert.ok(lay.y<251&&lay.width>f.width)
})

test('a paw in the air loses its own contact without pulling the ground down',()=>{
 const f=frontContacts(184,226,0,19,{x:115,y:180})
 assert.equal(f.paws[0].weight,0)
 assert.equal(f.paws[1].weight,1)
 assert.equal(f.y,244)
})

test('contact painter uses narrow gradients, and passes no paint when lifted away',()=>{
 const ops=[]
 const c={save(){},restore(){},translate(x,y){ops.push([x,y])},scale(){},beginPath(){},arc(){},fill(){},createRadialGradient(){return {addColorStop(){}}}}
 const frame=frontContacts(184,226,0,19)
 paintCatContact(c,frame)
 assert.deepEqual(ops,[[184,244],[165,244],[203,244]])
 ops.length=0
 paintCatContact(c,{...frame,alpha:0})
 assert.equal(ops.length,0)
})
