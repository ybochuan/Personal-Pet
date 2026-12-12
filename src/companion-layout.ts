export type Point = [number,number]
export function petScale(value: unknown) {
  return typeof value==='number' && Number.isFinite(value)
    ? Math.max(70,Math.min(160,Math.round(value/10)*10)) : 100
}
export function savedPosition(input: unknown): Point|null {
  if(!Array.isArray(input)||input.length!==2||!input.every(v=>Number.isInteger(v)&&Math.abs(v)<1000000))return null
  return [input[0],input[1]]
}
export function canDrag(button:number,primary:boolean,dx:number,dy:number){
  return button===0 && primary && Math.hypot(dx,dy)>=6
}
export function dragTarget([x,y]:Point,dx:number,dy:number,dpi:number):Point {
  return [Math.round(x+dx*dpi),Math.round(y+dy*dpi)]
}
export function clampPreview(p:Point,max:Point):Point {
  const one=(v:number,m:number)=>m>0?Math.max(-m,Math.min(m,v)):0
  return [one(p[0],max[0]),one(p[1],max[1])]
}
export const nextCue=(current:number,count:number)=>(current+1)%count
export function canRotate(s:Record<'enabled'|'hidden'|'quiet'|'busy'|'resting'|'dragging',boolean>){
  return s.enabled&&!s.hidden&&!s.quiet&&!s.busy&&!s.resting&&!s.dragging
}

export function effectiveInput(now:number,idleMs:number,last:number,haveSample:boolean){
  const measured=now-Math.max(0,idleMs)
  return haveSample?Math.max(measured,last):measured
}