import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {parse, compileStyle} from 'vue/compiler-sfc'

test('typing, portal and theatre share the idle canvas size and bottom anchor',()=>{
  const filename='KuroCanvas.vue'
  const {descriptor}=parse(readFileSync(new URL('../src/KuroCanvas.vue',import.meta.url),'utf8'),{filename})
  const geometry={}
  for(const style of descriptor.styles){
    const css=compileStyle({filename,source:style.content,id:'data-v-pet',scoped:false})
    assert.deepEqual(css.errors,[])
    css.rawResult.root.walkDecls(/^(width|height|left|bottom|inset|transform|scale|translate|zoom)$/,d=>{
      if(!d.parent.selector?.includes('.kuro-art'))return
      assert.equal(d.parent.selector,'.kuro-art','Scene-specific canvas geometry: '+d.parent.selector)
      geometry[d.prop]=d.value
    })
  }
  assert.deepEqual(geometry,{width:'100%',height:'auto',left:'0',bottom:'0'})
})
