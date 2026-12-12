import {roleId,validRole,type Pet,type Pose} from './runtime'
declare global { interface Window { __ROLES__?: Record<string,unknown> } }
type Images = Record<string,string>
export type LoadedPet = Pet & {images:Images}
async function asset(path:string,isImage=false) {
  if (window.__ROLES__) {
    if (!Object.hasOwn(window.__ROLES__,path)) throw Error('角色资源缺失')
    return window.__ROLES__[path]
  }
  const r=await fetch('/characters/'+path)
  if(!r.ok) throw Error('读取失败')
  if(!isImage) return await r.json()
  const bytes = new Uint8Array(await r.arrayBuffer())
  if (bytes.length>2*1024*1024) throw Error('角色文件过大')
  let s=''
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(s)
}
export async function readPets() {
  const index=await asset('index.json')
  if (!Array.isArray(index)) throw Error('角色目录不正确')
  const out = await Promise.allSettled(index.map(async entry=>{
    if (!roleId(entry.id)) throw Error('角色名不合法')
    const pack=await asset(entry.id+'/pet.json')
    if(!validRole(pack,entry.id)) throw Error('角色包不合法')
    const images:Images={}
    await Promise.all([...new Set(Object.values(pack.actions))].map(async name=>{
      try {
        const data=await asset(entry.id+'/'+name,true)
        if(typeof data==='string')images[name]=data
      } catch { /* Missing optional action falls back to idle. */ }
    }))
    if(!images[pack.actions.idle]) throw Error('待机资源缺失')
    return {...pack,images}
  }))
  return out.flatMap(r=>r.status==='fulfilled'?[r.value]:[])
}
export function portrait(pet:LoadedPet, state:Pose, x=0,y=0) {
  const file=pet.actions[state]
  const name=file && pet.images[file]?file:pet.actions.idle
  const mime=name.endsWith('.svg')?'svg+xml':name.endsWith('.png')?'png':'webp'
  let data=pet.images[name]
  // SVG stays an inert image; never render untrusted markup into the document.
  if (mime==='svg+xml' && (x||y) && state!=='sleep') {
    const group='<g id="gaze"'
    let raw=atob(data).replace(group,group+' transform="translate('+x+' '+y+')"')
    if(pet.id==='inkcat') {
      const face='<g id="face-layers"'
      raw=raw.replace(face,face+' transform="translate('+(x*.5)+' '+(y*.35)+')"')
    }
    data=btoa(raw)
  }
  return 'data:image/'+mime+';base64,'+data
}
