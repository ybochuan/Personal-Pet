import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRoleImport,receiveSkin,resolveSkinChoice} from '../src/role-pack.ts'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const source=read('docs/role-packs/mist.json')
const valid=JSON.parse(source)
const file=(body=source,name='mist.json',type='application/json')=>new File([body],name,{type})
const preview=(...files)=>createRoleImport().preview(files)
const bases={black:read('src/vendor/kurocat/black.kurocat'),shorthair:read('src/vendor/kurocat/shorthair.kurocat')}
globalThis.window={}
await import('../src/vendor/kurocat/spec.js')
await import('../src/vendor/kurocat/renderer.js')
const spec=window.KuroSpec

test('local import only returns an approved choice after preview and one explicit acceptance',async()=>{
  const draft=createRoleImport()
  assert.equal(draft.accept(),undefined)
  const pending=draft.preview([file()])
  assert.equal(draft.accept(),undefined)
  assert.equal(await pending,undefined)
  const result=await draft.preview([file()])
  assert.ok(result.ok)
  assert.deepEqual(result.pack,valid)
  assert.ok(Object.isFrozen(result.pack) && Object.isFrozen(result.pack.palette))
  assert.deepEqual(draft.accept(),valid)
  assert.equal(draft.accept(),undefined)
  await draft.preview([file()])
  draft.cancel()
  assert.equal(draft.accept(),undefined)
})

test('a failed replacement and stale async reads cannot restore a previous preview',async()=>{
  const draft=createRoleImport()
  const old=draft.preview([file()])
  const bad=await draft.preview([file(read('docs/role-packs/rejected.json'))])
  assert.equal(bad.ok,false)
  assert.equal(await old,undefined)
  assert.equal(draft.accept(),undefined)
  await draft.preview([file()])
  const rejected=await draft.preview([file('broken')])
  assert.equal(rejected.ok,false)
  assert.equal(draft.accept(),undefined)
  const pending=draft.preview([file()])
  draft.cancel()
  assert.equal(await pending,undefined)
  assert.equal(draft.accept(),undefined)
})

test('requires a single local UTF-8 JSON File, rejects paths, wrong types and invalid bytes',async()=>{
  assert.equal((await preview(file(source,'雾青.json',''))).ok,true)
  for(const name of ['../escape.json','..\\escape.json','X:\\a.json','a.json.exe','a.svg','skin.zip',
    'https://invalid.test/x.json','x.json:stream','CON.json','a%2fb.json','a'.repeat(49)+'.json']){
    assert.equal((await preview(file(source,name))).ok,false,name)
  }
  const nested=file()
  Object.defineProperty(nested,'webkitRelativePath',{value:'dir/mist.json'})
  for(const files of [[],[nested],[file(),file()],[file(source,'mist.json','image/svg+xml')],
    [file(source,'mist.json','application/javascript')],[file('')],[file('{')],[file(Uint8Array.of(0xff,0xc0))]]){
    assert.equal((await preview(...files)).ok,false)
  }
})

test('4096 UTF-8 bytes are allowed; oversize is rejected before reading',async()=>{
  const exact=source+' '.repeat(4096-Buffer.byteLength(source))
  assert.ok((await preview(file(exact))).ok)
  let touched=false
  class Oversized extends File {
    slice(){ touched=true; return super.slice() }
    arrayBuffer(){ touched=true; return super.arrayBuffer() }
    text(){ touched=true; return super.text() }
  }
  const over=new Oversized([exact+' '],'over.json')
  assert.ok(exact.length+1<=4096)
  assert.equal((await preview(over)).ok,false)
  assert.equal(touched,false)
})

test('schema and wire validation reject arbitrary behavior, unknown keys, spoofing and non-colors',async()=>{
  const bad=[null,true,{},[],{...valid,formatVersion:2},{...valid,base:'../black.kurocat'},
    {...valid,base:'https://invalid.test/skin'},{...valid,base:'constructor'},
    {...valid,id:'inkcat'},{...valid,id:'black'},{...valid,id:'local-../new'},
    {...valid,name:'<script>x</script>'},{...valid,name:'a'.repeat(25)},
    {...valid,author:'https://invalid.test'},{...valid,author:' '},{...valid,license:undefined},{...valid,license:'unknown'},
    {...valid,palette:{}},{...valid,palette:[]},{...valid,palette:{body:'#beeeee',onclick:'x'}},
    {...valid,palette:{body:'#00000000'}},{...valid,palette:{body:['#012345']}},
    {...valid,palette:{body:'url(https://invalid.test)'}},{...valid,palette:{body:'data:image/svg+xml,<svg onload="x"/>'}},
    {...valid,marks:[]},{...valid,partTextures:{head:'data:image/png;base64,AQ=='}},
    {...valid,say:{copy:['hello']}},{...valid,rules:[]},{...valid,actions:{idle:'idle.svg'}},
    {...valid,script:'x'},{...valid,['__proto__']:{bad:true}},
    {...valid,palette:{body:'#F0D1BA',['__proto__']:{bad:true}}}]
  for(const item of bad){
    const rejected=await preview(file(JSON.stringify(item)))
    assert.equal(rejected.ok,false,JSON.stringify(item))
    assert.equal(Object.hasOwn(rejected,'pack'),false)
    assert.equal(receiveSkin(structuredClone(item)),'black')
  }
  assert.equal((await preview(file(source.replace('{','{"name":"fake",')))).ok,false)
  assert.equal((await preview(file(source.replace('"body":','"body":"#000000","body":')))).ok,false)
  assert.equal((await preview(file('<svg onload="x"/>'))).ok,false)
})

test('dual-window round trip keeps a stable selection and accepts only original skin IDs or checked palettes',()=>{
  assert.equal(receiveSkin('black'),'black')
  assert.equal(receiveSkin('shorthair'),'shorthair')
  assert.equal(receiveSkin('mist'),'black')
  const applied=receiveSkin(valid)
  assert.deepEqual(applied,valid)
  assert.equal(receiveSkin(structuredClone(applied),applied),applied)
  const changed=receiveSkin({...valid,palette:{body:'#112233'}},applied)
  assert.equal(changed.palette.body,'#112233')
  assert.equal(applied.palette.body,'#547D79')
  assert.equal(receiveSkin({...valid,events:['copy']},applied),'black')
})

test('built-ins preserve vendor geometry; imported colors never alter geometry, artwork or event rules',()=>{
  for(const base of ['black','shorthair']){
    const original=JSON.parse(bases[base])
    const expected=spec.resolveSkin(original)
    const builtIn=base==='black'?{...original,palette:{...original.palette,paws:'#FFF8ED',hindPaw:'#FFF8ED'}}:original
    assert.deepEqual(resolveSkinChoice(base,bases,raw=>raw),{id:base,skin:builtIn})
    const applied=resolveSkinChoice({...valid,base},bases,spec.resolveSkin)
    assert.equal(applied.id,'local-mist')
    assert.deepEqual(applied.skin.palette.body,spec.parseHexColor('#547D79'))
    assert.deepEqual(applied.skin.marks,expected.marks)
    assert.deepEqual(applied.skin.shape,expected.shape)
    assert.deepEqual(applied.skin.partTextures,expected.partTextures)
    assert.deepEqual(resolveSkinChoice(base,bases,spec.resolveSkin).skin.palette,spec.resolveSkin(builtIn).palette)
    const state=window.KuroRenderer.createDefaultState()
    window.KuroRenderer.stepPhysicsExtras(state,applied.skin,'typing',1/30)
    assert.ok(Number.isFinite(state.time))
  }
})

test('invalid optional skin or resolver failure falls back to the original black cat',()=>{
  const black=JSON.parse(bases.black)
  const fallback={id:'black',skin:{...black,palette:{...black.palette,paws:'#FFF8ED',hindPaw:'#FFF8ED'}}}
  assert.deepEqual(resolveSkinChoice({...valid,script:'x'},bases,raw=>raw),fallback)
  const failOptional=raw=>{
    if(raw.palette.body==='#547D79')throw Error('optional rejected')
    return raw
  }
  assert.deepEqual(resolveSkinChoice(valid,bases,failOptional),fallback)
})

test('only the built-in black cat paints the front and back paw tips ivory',()=>{
  const black=resolveSkinChoice('black',bases,spec.resolveSkin).skin
  const original=spec.resolveSkin(JSON.parse(bases.black))
  assert.deepEqual(black.palette.paws,spec.parseHexColor('#FFF8ED'))
  assert.deepEqual(black.palette.hindPaw,black.palette.paws)
  assert.deepEqual(black.palette.legs,original.palette.legs)
  assert.deepEqual(black.palette.body,original.palette.body)
  const custom=resolveSkinChoice({...valid,base:'black',palette:{body:'#1A1A1A',paws:'#CC88FF'}},bases,spec.resolveSkin).skin
  assert.deepEqual(custom.palette.paws,spec.parseHexColor('#CC88FF'))
})
