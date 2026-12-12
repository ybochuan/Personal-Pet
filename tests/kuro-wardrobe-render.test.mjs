import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {wardrobeLayers} from '../src/kuro-wardrobe.ts'
test('clear weather has no prop, cold and heat have exclusive wearables, actual rain layers an umbrella',()=>{
 a.deepEqual(wardrobeLayers(undefined),[])
 a.deepEqual(wardrobeLayers({outfit:'plain',prop:null}),[])
 a.deepEqual(wardrobeLayers({outfit:'scarf',prop:'umbrella'}),['umbrella','scarf'])
 a.deepEqual(wardrobeLayers({outfit:'sunhat',prop:null}),['sunhat'])
})
