import type {DemoEventId,demoEventPlans} from './kuro-motion'

// Rust already requires two matching samples and consumes switches during its 30 s cooldown.
// Only these four animation IDs are meaningful here. A demo is not evidence of an app switch.
const origins={
 'site-changed':'浏览器','office-word':'Word','office-excel':'Excel','office-slides':'PowerPoint',messenger:'聊天应用',explorer:'资源管理器',thinking:'智能助手',typing:'编辑器',search:'知识库',
} as const satisfies Partial<Record<DemoEventId,string>>
type ForegroundId=keyof typeof origins
type WindowState={allowed:boolean;ageMs:number;idleMs:number}

// Exactly one transient pending scene; never store identities or history.
export const pendingForegroundTTL=6500
export function pendingForegroundFresh(seen:number,now:number){
 return now>=seen&&now-seen<pendingForegroundTTL
}
export const contextInterval=(eco:boolean)=>eco?4600:1800

/** A single-use decision. Never queue a rejected cue or extend the system idle clock. */
export function foregroundScene(cue:unknown,plans:Pick<typeof demoEventPlans,ForegroundId>,s:WindowState){
 if(!s.allowed||!(s.ageMs>=0&&s.ageMs<contextInterval(false)))return null
 if(typeof cue!=='string'||!Object.hasOwn(origins,cue))return null
 const id=cue as ForegroundId
 const {pose,ms}=plans[id]
 if(!(s.idleMs>=0&&s.idleMs+ms<180000))return null
 return {id,pose,ms,line:'前台 · '+origins[id]}
}
