// One local palette, never a plugin: no asset paths, executable hooks or event rules.
export type BaseSkin = 'black'|'shorthair'
export type RolePack = Readonly<{
  formatVersion:1
  id:string
  name:string
  author:string
  license:'personal'|'CC0-1.0'|'CC-BY-4.0'|'MIT'
  base:BaseSkin
  palette:Readonly<Record<string,string>>
}>
export type SkinChoice = BaseSkin|RolePack
export type RolePreview = {ok:true;pack:RolePack}|{ok:false;message:string}

const fields=['formatVersion','id','name','author','license','base','palette']
const colors=['body','legs','paws','earOuter','earInner','tail','tailTip','belly','stripes','whiskers','nose','crease']
const cap=4096
const label=(v:unknown):v is string=>typeof v==='string' && /^[\p{L}\p{N}][\p{L}\p{N} _·-]{0,23}$/u.test(v)
const record=(v:unknown):v is Record<string,unknown>=>!!v && typeof v==='object' && Object.getPrototypeOf(v)===Object.prototype

function checkedPack(v:unknown):RolePack|undefined {
  if(!record(v) || Object.keys(v).length!==fields.length || !fields.every(k=>Object.hasOwn(v,k)))return
  const {formatVersion,id,name,author,license,base,palette}=v
  if(formatVersion!==1 || typeof id!=='string' || !/^local-[a-z][a-z0-9-]{0,25}$/.test(id))return
  if(!label(name) || !label(author) || (base!=='black' && base!=='shorthair'))return
  if(license!=='personal' && license!=='CC0-1.0' && license!=='CC-BY-4.0' && license!=='MIT')return
  if(!record(palette) || !Object.hasOwn(palette,'body'))return
  const safe:Record<string,string>={}
  for(const [part,hex] of Object.entries(palette)){
    if(!colors.includes(part) || typeof hex!=='string' || !/^#[a-f0-9]{6}$/i.test(hex))return
    safe[part]=hex
  }
  return Object.freeze({formatVersion,id,name,author,license,base,palette:Object.freeze(safe)})
}

async function readPack(files:ArrayLike<File>):Promise<RolePreview>{
  const file=files[0]
  if(files.length!==1 || !(file instanceof File) || file.webkitRelativePath ||
    !/^[\p{L}\p{N}_-]{1,48}\.json$/iu.test(file.name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(file.name) ||
    (file.type!=='' && file.type!=='application/json')){
    return {ok:false,message:'请选择一个本地 .json 配色文件，文件名只用文字、数字、短横线或下划线。'}
  }
  if(!file.size || file.size>cap)return {ok:false,message:'配色文件不能为空，也不能超过 4 KiB。'}
  try {
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.slice(0,cap).arrayBuffer())
    const pack=checkedPack(JSON.parse(text))
    // No permitted string contains a colon. Count separators to reject duplicate JSON keys.
    if(pack && text.split(':').length-1===fields.length+Object.keys(pack.palette).length)return {ok:true,pack}
    return {ok:false,message:'不支持这个配色包。请检查版本、来源声明和颜色，不要加入图片或脚本。'}
  }catch{return {ok:false,message:'未能读取配色。请检查文件是否为 UTF-8 JSON。'}}
}

// Closing, replacing or accepting a draft also invalidates any unfinished File read.
export function createRoleImport(){
  let revision=0
  let pending:RolePack|undefined
  function cancel(){revision++;pending=undefined}
  return {
    cancel,
    async preview(files:ArrayLike<File>){
      cancel()
      const token=revision
      const result=await readPack(files)
      if(token!==revision)return
      if(result.ok)pending=result.pack
      return result
    },
    accept(){const pack=pending;cancel();return pack}
  }
}

// The companion and settings windows exchange structured clones, not File handles or paths.
export function receiveSkin(value:unknown,current?:SkinChoice):SkinChoice {
  if(value==='black'||value==='shorthair')return value
  const pack=checkedPack(value)
  if(!pack)return 'black'
  if(typeof current==='object' && JSON.stringify(current)===JSON.stringify(pack))return current
  return pack
}

// Rebuild only on a selection change. Geometry and textures always come from a vendored original.
export function resolveSkinChoice<T>(value:unknown,bases:Record<BaseSkin,string>,resolve:(raw:unknown)=>T){
  const choice=receiveSkin(value)
  if(typeof choice==='object'){
    try {
      const raw=JSON.parse(bases[choice.base])
      raw.palette={...raw.palette,...choice.palette}
      return {id:choice.id,skin:resolve(raw)}
    }catch{ /* An optional palette cannot prevent the original from loading. */ }
  }
  const id=choice==='shorthair'?'shorthair':'black'
  const raw=JSON.parse(bases[id])
  // A Personal Pet accent, not a change to the vendored character or imported packs.
  if(id==='black')raw.palette={...raw.palette,paws:'#FFF8ED',hindPaw:'#FFF8ED'}
  return {id,skin:resolve(raw)}
}
