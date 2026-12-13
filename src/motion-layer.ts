type RigValue=number|boolean|{x:number;y:number}
type Rig=Record<string,RigValue>

/** Fade only continuous rig coordinates. Authored paw contacts and active flags already have timing. */
export function blendMotionLayer(base:Rig,pose:Rig,weight:number):Rig{
 const t=Number.isFinite(weight)?Math.max(0,Math.min(1,weight)):0
 const result:Rig={...base}
 for(const [field,next] of Object.entries(pose)){
  if(typeof next!=='number'){result[field]=next;continue}
  if(!Number.isFinite(next))continue
  const previous=base[field]
  const start=typeof previous==='number'&&Number.isFinite(previous)?previous:(field==='pupilScale'?1:0)
  result[field]=t===1?next:start+(next-start)*t
 }
 return result
}
