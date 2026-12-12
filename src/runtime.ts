export type Pose = 'idle' | 'drowsy' | 'sleep' | 'wake' | 'notice' | 'recoil' | 'focus' | 'pet' | 'hunt' | 'pounce' | 'type' | 'stretch' | 'wink' | 'groom'
export interface Pet {
  id: string; name: string; accent: string
  actions: Partial<Record<Pose,string>> & {idle:string}
  say: Record<string,string[]>
}
export const events = [
  {event:'site-changed', source:'browser', category:'docs', label:'进入文档站', line:'新的一页，陪你一起读。'},
  {event:'click', source:'browser', category:'docs', label:'点击链接', line:'嗯？这里是重点吗？'},
  {event:'copy', source:'browser', category:'text', label:'复制片段', line:'记下重点，别忘了出处。'},
  {event:'paste', source:'browser', category:'text', label:'粘贴片段', line:'要不要准备一份提问草稿？'},
  {event:'file-opened', source:'lanrag', category:'pdf', label:'打开文件', line:'我在旁边安静地看着。'},
  {event:'answer-ready', source:'lanrag', category:'docs', label:'问答完成', line:'回答好了，记得核对引用。'},
  {event:'task.finished', source:'script', category:'general', label:'任务结束', line:'忙完啦，伸个懒腰吧。'}
] as const
export function stateAt(idle:number, demo:number|null=null, gesture:Pose='idle'):Pose {
  if (demo !== null) return demo<2000?'drowsy':demo<5000?'sleep':demo<7000?'wake':'idle'
  return idle>=480000?'sleep':idle>=180000?'drowsy':gesture
}
export function pointerInterval(near:boolean, eco:boolean, stopped:boolean) {
  return stopped ? Infinity : near ? eco?125:50 : 250
}
export function eyePose(dx:number,dy:number,range:number) {
  const d = Math.hypot(dx,dy)/range
  const action:Pose=d<.24?'recoil':d<1?'notice':'idle'
  const limit=(n:number)=>d>=1?0:Math.round(Math.max(-3,Math.min(3,n*5/range)))
  return {action,x:limit(dx),y:limit(dy)}
}
export type CatPointerSample = {x:number;y:number;t:number}
export function assessCatPulse(a:CatPointerSample,b:CatPointerSample,c:CatPointerSample,distance:number) {
  if (!Number.isFinite(distance) || distance > 122 || distance < 23) return false
  const t1=b.t-a.t,t2=c.t-b.t
  if(t1<32||t2<32||t1>180||t2>180)return false
  const x1=b.x-a.x,y1=b.y-a.y,x2=c.x-b.x,y2=c.y-b.y
  const m1=Math.hypot(x1,y1),m2=Math.hypot(x2,y2)
  return m1>=24 && m2>=24 && m1/t1>=.52 && m2/t2>=.52 && (x1*x2+y1*y2)/(m1*m2)<=-.45
}
export function catPoseOr(actions:Pet['actions']|undefined,preferred:Pose,fallback:Pose):Pose {
  return actions?.[preferred]?preferred:fallback
}
export const roleId = (id:unknown):id is string => typeof id==='string' && /^[a-zA-Z0-9_-]{1,48}$/.test(id)
export function validRole(input:unknown,id:string):input is Pet {
  const p=input as Partial<Pet> | undefined
  return !!p && roleId(id) && p.id === id && typeof p.name==='string' && /^#[a-f0-9]{6}$/i.test(p.accent??'')
    && !!p.actions?.idle && Object.values(p.actions).every(x=>typeof x==='string' && /^[a-zA-Z0-9_-]+\.(svg|png|webp)$/.test(x))
    && !!p.say && Object.values(p.say).every(lines=>Array.isArray(lines)&&lines.every(s=>typeof s==='string'))
}
