import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DEFAULT_SETTINGS_SECTION,settingsSections,settingsTabTarget} from '../src/settings-navigation.ts'

test('settings begins at the pet and presents exactly four named destinations',()=>{
  assert.equal(DEFAULT_SETTINGS_SECTION,'pet')
  assert.deepEqual(settingsSections.map(({id,label})=>[id,label]),[
    ['pet','桌宠'],['today','今日'],['theatre','剧场'],['privacy','联动与隐私'],
  ])
})

test('keyboard navigation follows the visual orientation and wraps',()=>{
  assert.equal(settingsTabTarget('pet','ArrowUp','vertical'),'privacy')
  assert.equal(settingsTabTarget('privacy','ArrowDown','vertical'),'pet')
  assert.equal(settingsTabTarget('pet','ArrowLeft','horizontal'),'privacy')
  assert.equal(settingsTabTarget('privacy','ArrowRight','horizontal'),'pet')
  assert.equal(settingsTabTarget('pet','ArrowRight','vertical'),undefined)
  assert.equal(settingsTabTarget('pet','ArrowDown','horizontal'),undefined)
})

test('Home and End reach the first and last destination; other keys remain native',()=>{
  assert.equal(settingsTabTarget('today','Home','horizontal'),'pet')
  assert.equal(settingsTabTarget('today','End','vertical'),'privacy')
  assert.equal(settingsTabTarget('today','Tab','vertical'),undefined)
  assert.equal(settingsTabTarget('today','Enter','vertical'),undefined)
})
