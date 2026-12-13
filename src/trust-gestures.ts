// In-memory summaries from direct interactions with #pet only.
export type TrustGroup={count:number;peak:number;spanMs:number;observedRetreat?:number;startedAt?:number}
export function createTrustTaps(){
 let first=-1,last=-1,count=0,peak=0,stamps:number[]=[],exhausted=false,observed:number|undefined
 function reset(){observed=undefined;first=last=-1;count=peak=0;stamps=[];exhausted=false}
 function take(){
  if(!count)return
  const g={count,peak,spanMs:Math.round(last-first),...(observed===undefined?{}:{observedRetreat:observed,startedAt:first})}
  count=peak=0;stamps=[]
  return g
 }
 function press(now:number,observedRetreat?:number){
  if(!Number.isFinite(now)||now<0)return
  if(last>=0&&now<last)reset()
  let previous:TrustGroup|undefined
  if(last>=0&&now-last>=2000){previous=take();reset()}
  if(first<0){first=now;observed=observedRetreat}
  if(exhausted){last=now;return previous}
  if(now-first>=10000){const out=take();exhausted=true;last=now;return previous??out}
  last=now;count=Math.min(64,count+1)
  stamps=stamps.filter(t=>now-t<2000);if(stamps.length<8)stamps.push(now)
  peak=Math.max(peak,stamps.length)
  return previous
 }
 function complete(now:number){
  if(last>=0&&now-last>=2000){const out=take();reset();return out}
  if(count&&now-first>=10000){exhausted=true;return take()}
 }
 return {press,complete,reset}
}

export function createTrustDrag(){
 let previous:{x:number;y:number}|undefined,axis:'x'|'y'|undefined,direction=0,distance=0,started=-1,reversals=0,width=0
 function reset(){previous=undefined;axis=undefined;direction=0;distance=0;started=-1;reversals=0;width=0}
 function begin(x:number,y:number,now:number,bodyWidth:number){
  reset();if(![x,y,now,bodyWidth].every(Number.isFinite)||bodyWidth<16)return
  previous={x,y};started=now;width=bodyWidth
 }
 function move(x:number,y:number,now:number){
  if(!previous||reversals>=3||now-started>1000||![x,y,now].every(Number.isFinite))return
  const v={x:x-previous.x,y:y-previous.y};previous={x,y}
  if(!axis&&Math.max(Math.abs(v.x),Math.abs(v.y))>2)axis=Math.abs(v.x)>=Math.abs(v.y)?'x':'y'
  if(!axis||Math.abs(v[axis])<1)return
  const sign=Math.sign(v[axis])
  if(direction&&sign!==direction){
   if(distance>=width*.6)reversals++
   distance=0
  }
  distance+=Math.abs(v[axis]);direction=sign
 }
 function finish(){const qualified=reversals>=3;reset();return qualified}
 return {begin,move,finish,reset}
}


// Busy means the worker did not accept the request. A timeout is ambiguous.
export async function sendTrustRequest<T,R>(req:T,send:(req:T)=>Promise<R>,current:()=>boolean){
 for(const delay of [0,30,90,180]){
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay))
  if(!current())return
  try{return await send(req)}
  catch(e){if(e!=='Busy'||delay===180)throw e}
 }
}
