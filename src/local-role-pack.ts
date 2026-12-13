// Local packs are data, never code: the app supplies the decoded image separately.
const cues = ['idle','notice','greet','sleep','wake','thinking','success','snow','rain','tap','context'] as const
type Cue = typeof cues[number]
type Clip = Readonly<{start:number; count:number; fps:number; loop:boolean}>
type Clips = Readonly<{idle:Clip} & Partial<Record<Cue,Clip>>>
export type LocalRoleManifest = Readonly<{
  version:1; name?:string
  frameWidth:number; frameHeight:number; columns:number; rows:number
  anchorX:number; anchorY:number; clips:Clips
}>
export type LocalRolePack = Readonly<{manifest:LocalRoleManifest; image:HTMLImageElement|ImageBitmap}>

function fields(value:unknown, allowed:readonly string[]): asserts value is Record<string,unknown> {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).some(key => !allowed.includes(key))) {
    throw new Error('角色清单包含不支持的字段或格式。')
  }
}

function integer(value:unknown, min:number, max:number):number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max)
    throw new Error('角色图集尺寸、锚点或帧动画参数超出范围。')
  return value
}

export function validateLocalRoleManifest(input:unknown):LocalRoleManifest {
  fields(input,['version','name','frameWidth','frameHeight','columns','rows','anchorX','anchorY','clips'])
  if (input.version !== 1) throw new Error('角色清单版本不支持。')
  const name = input.name
  if (name !== undefined && (typeof name !== 'string' || !name.trim() ||
      Array.from(name).length > 64 || /[\p{Cc}\p{Cf}]/u.test(name)))
    throw new Error('角色名称无效。')
  const frameWidth = integer(input.frameWidth,1,4096)
  const frameHeight = integer(input.frameHeight,1,4096)
  const columns = integer(input.columns,1,Math.floor(4096/frameWidth))
  const rows = integer(input.rows,1,Math.min(Math.floor(4096/frameHeight),Math.floor(4096/columns)))
  const anchorX = integer(input.anchorX,0,frameWidth)
  const anchorY = integer(input.anchorY,0,frameHeight)
  const frames = columns * rows
  fields(input.clips,cues)
  const clips:Partial<Record<Cue,Clip>> = {}
  for (const key of cues) {
    if (!Object.hasOwn(input.clips,key)) continue
    const clip = input.clips[key]
    fields(clip,['start','count','fps','loop'])
    const start = integer(clip.start,0,frames-1)
    const count = integer(clip.count,1,frames-start)
    const fps = integer(clip.fps,1,30)
    if (typeof clip.loop !== 'boolean') throw new Error('角色动画缺少循环设置。')
    clips[key] = Object.freeze({start,count,fps,loop:clip.loop})
  }
  if (!clips.idle) throw new Error('角色清单缺少待机动作。')
  return Object.freeze({
    version:1,...(name ? {name:name.trim()} : {}),frameWidth,frameHeight,columns,rows,anchorX,anchorY,
    clips:Object.freeze({...clips,idle:clips.idle}),
  })
}

export function assertLocalRoleSheet(manifest:LocalRoleManifest,width:number,height:number) {
  if (width !== manifest.frameWidth*manifest.columns || height !== manifest.frameHeight*manifest.rows)
    throw new Error('角色图片与清单中的图集尺寸不一致。')
}

export function localRoleFrame(manifest:LocalRoleManifest,cue:string,elapsedMs:number) {
  const clip = Object.hasOwn(manifest.clips,cue) ? manifest.clips[cue as Cue]! : manifest.clips.idle
  const step = Math.floor(Math.max(0,elapsedMs)*clip.fps/1000)
  const index = clip.start + (clip.loop ? step%clip.count : Math.min(step,clip.count-1))
  return {
    x: (index%manifest.columns)*manifest.frameWidth,
    y: Math.floor(index/manifest.columns)*manifest.frameHeight,
    ended: !clip.loop && step >= clip.count,
  }
}

export const localRoleStage = {size:162, footX:81, footY:142} as const
export function localRoleLayout(manifest:LocalRoleManifest) {
  const {size,footX,footY} = localRoleStage
  const {frameWidth:w,frameHeight:h,anchorX,anchorY} = manifest
  // Reserve the full tilt (3 degrees), translation (2%) and scale (1.02)
  // once per sheet. A cue must never resize the stage or move the foot pivot.
  const pad = Math.max(w,h)*.08
  const ratio = Math.min(
    (footX-2)/(Math.max(anchorX,w-anchorX)*1.02+pad),
    (footY-2)/(anchorY*1.02+pad),
    (size-footY-2)/((h-anchorY)*1.02+pad),
  )
  return {x:footX-anchorX*ratio,y:footY-anchorY*ratio,width:w*ratio,height:h*ratio}
}
