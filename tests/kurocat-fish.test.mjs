import {test} from 'node:test'
import {strict as a} from 'node:assert'
import * as m from '../src/kuro-motion.ts'
test('fish is bitten at jaw contact, not before it, and chewed between bites',()=>{
 a.equal(typeof m.fishMeal,'function')
 for(const t of [.67,1.53,2.39]){
  const pre=m.fishMeal(t-.05),touch=m.fishMeal(t+.014),after=m.fishMeal(t+.16)
  a.equal(touch.bites,pre.bites+1)
  a.ok(touch.reach>.80)
  a.ok(after.chew>.03)
 }
 a.equal(m.fishMeal(3.05).bites,3)
 a.ok(m.fishMeal(3.05).reach<.1)
})
test('meal progressively exposes skeleton without scaling head or tail',()=>{
 a.equal(typeof m.biteHollows,'object')
 a.deepEqual(m.biteHollows.map(x=>x.x),[-9,1,13])
 a.ok(m.biteHollows.every(x=>x.r>=9))
})

