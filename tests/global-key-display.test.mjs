import {test} from 'node:test'
import assert from 'node:assert/strict'
import {displayKey} from '../src/global-key-display.ts'

test('exact Windows key labels are shown as one transient key, not as text',()=>{
 for(const label of ['A','Z','1','9','Enter','Esc','Space','←','→','↑','↓','Ctrl+C','Ctrl+V','F12','Numpad 0','-','=']) {
  assert.equal(displayKey(label,false),label)
 }
 for(const wrong of ['hello','口令','a7','A\\nB','<script>','F99',null,11])assert.equal(displayKey(wrong,false),'')
})
test('privacy can only show an asterisk for any pulse, never an available label',()=>{
 for(const label of ['A','9','Enter','Ctrl+C','Ctrl+V','*']) assert.equal(displayKey(label,true),'*')
 for(const none of ['',null,undefined]) assert.equal(displayKey(none,true),'')
})
