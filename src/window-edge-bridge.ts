// The native bridge sends no title, screen rectangle or identity.
export type EdgePoint={u:number;v:number}
export type EdgeAction={kind:'yield'|'perch'|'release'|'notice'|'top';side:'left'|'right';contact?:EdgePoint;strength?:'soft'|'firm';fromAgeMs?:number}
export type EdgeSignal=EdgeAction|{kind:'fullscreen'|'clear'}
export type EdgeTick={epoch:number;hot:boolean;event?:EdgeSignal}
const unit=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1
export function decodeEdgeTick(x:unknown):EdgeTick|undefined{
 if(!x||typeof x!=='object')return
 const {epoch,hot,event}=x as {epoch?:unknown;hot?:unknown;event?:unknown}
 if(typeof epoch!=='number'||!Number.isSafeInteger(epoch)||epoch<0||typeof hot!=='boolean')return
 if(event===undefined||event===null)return {epoch,hot}
 if(typeof event!=='object')return
 const {kind,side,contact,strength}=event as Record<string,unknown>
 if(kind==='fullscreen'||kind==='clear')return {epoch,hot,event:{kind}}
 if(kind!=='yield'&&kind!=='perch'&&kind!=='release'&&kind!=='notice'&&kind!=='top'||side!=='left'&&side!=='right')return
 let p:EdgePoint|undefined
 if(contact&&typeof contact==='object'){
  const {u,v}=contact as Record<string,unknown>;if(unit(u)&&unit(v))p={u,v}
 }
 if((kind==='perch'||kind==='top')&&!p)return
 if(kind==='top'&&p&&(p.u<.4||p.u>.62||p.v<225/320||p.v>272/320))return
 return {epoch,hot,event:{kind,side,contact:p,strength:strength==='firm'||strength==='strong'?'firm':'soft'}}
}
export function canvasFraction(rect:{left:number;top:number;right:number;bottom:number},width:number,height:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)return
 const a=[rect.left/width,rect.top/height,rect.right/width,rect.bottom/height]
 if(!a.every(unit)||a[2]-a[0]<.07||a[3]-a[1]<.1)return
 return a
}
