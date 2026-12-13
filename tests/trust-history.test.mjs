import test from 'node:test'
import assert from 'node:assert/strict'
import {historyLine,trustTiers} from '../src/trust-history.ts'

test('all eleven trust reasons have text and only a real downgrade changes the wording',()=>{
 const tiers=Object.keys(trustTiers)
 assert.deepEqual(tiers,['wary','observing','accepted','close','attached'])
 const row={from:'close',to:'close'}
 const fallback=historyLine({...row,reason:'old'})
 for(const reason of ['quiet_contact','gentle_touch','feed','play','repair_feed','stable_three','sudden_motion','forced_contact','rapid_poke','severe_scare','neglect']){
  const normal=historyLine({...row,reason})
  assert.notEqual(normal,fallback)
  if(['sudden_motion','forced_contact','rapid_poke','severe_scare','neglect'].includes(reason)){
   const lower=historyLine({...row,reason,to:'wary'})
   assert.notEqual(normal,lower.split(' · ')[0])
   assert.match(lower,/亲近 → 警惕$/)
  }
 }
 assert.equal(historyLine({...row,reason:'constructor'}),fallback)
})
test('bonuses are on one line, no scores or audit fields',()=>{
 const line=historyLine({from:'accepted',to:'close',reason:'feed',bonuses:['stable_three','repair_feed'],deltaCenti:200})
 assert.match(line,/三天/);assert.match(line,/进食/);assert.match(line,/接受 → 亲近$/)
 assert.doesNotMatch(line,/200|\n/)
})
