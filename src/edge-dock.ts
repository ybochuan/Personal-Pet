import {savedPosition, type Point} from './companion-layout.ts'

// Physical pixels, including negative origins. Only shiftX is in WebView CSS pixels.
export type EdgeRect={x:number,y:number,w:number,h:number}
export type EdgeMonitor={bounds:EdgeRect,work:EdgeRect,dpi:number,autoHide?:{left:boolean;right:boolean;top:boolean;bottom:boolean}|null}
export type EdgeDock={
  side:'left'|'right'
  phase:'parked'|'peek'
  screen:Point
  row:number
}
type DockLayout={at:Point,shiftX:number}

const right=(r:EdgeRect)=>r.x+r.w
const bottom=(r:EdgeRect)=>r.y+r.h
const inside=(r:EdgeRect,b:EdgeRect)=>
  r.x>=b.x && r.y>=b.y && right(r)<=right(b) && bottom(r)<=bottom(b)
const valid=(r:EdgeRect)=>[r.x,r.y,r.w,r.h].every(Number.isSafeInteger) && r.w>0 && r.h>0
const usable=({bounds,work,dpi}:EdgeMonitor)=>
  Number.isFinite(dpi) && dpi>0 && valid(bounds) && valid(work) && inside(work,bounds)

// Mirror geometry::layout (before native work-area clamping). Never move a
// transparent window off screen: park the artwork *inside* a reachable window.
export function edgeBox([x,y]:Point,dpi:number,scale:number):EdgeRect{
  const ratio=Math.min(160,Math.max(70,scale))/100
  return {x,y,w:Math.round(Math.max(188,32+200*ratio)*dpi),h:Math.round((86+162*ratio)*dpi)}
}

// The centered pet square begins 64.5 CSS px below the window top.
// Spend 64 px of that padding without moving the native window off-screen.
const topHeadroom=(dpi:number)=>Math.round(64*dpi)

// Only for a live manual drag, never restore. An out-of-bounds top left point
// otherwise makes compact_layout jump to the center of the primary display.
export function clampEdgeDrag(point:Point,monitors:readonly EdgeMonitor[],scale:number):Point{
  const [x,y]=point
  let nearest:EdgeMonitor|undefined, distance=Infinity
  for(const monitor of monitors){
    if(!usable(monitor))continue
    const b=monitor.work, artY=y+topHeadroom(monitor.dpi)
    const d=Math.hypot(Math.max(b.x-x,x-right(b)+1,0),Math.max(b.y-artY,artY-bottom(b)+1,0))
    if(d<distance){nearest=monitor;distance=d}
  }
  if(!nearest)return point
  const {work,dpi}=nearest
  const {w,h}=edgeBox(point,dpi,scale)
  return [Math.max(work.x,Math.min(x,right(work)-w)),Math.max(work.y-topHeadroom(dpi),Math.min(y,bottom(work)-h))]
}

function exterior(side:EdgeDock['side'],box:EdgeRect,m:EdgeMonitor,monitors:readonly EdgeMonitor[]){
  if(m.autoHide===null||m.autoHide?.[side]===true)return false
  // An otherwise free side can still overlap a horizontal taskbar's reveal corner.
  if(m.autoHide?.top&&box.y===m.bounds.y || m.autoHide?.bottom&&bottom(box)===bottom(m.bounds))return false
  const left=side==='left'
  const edge=left?m.bounds.x:right(m.bounds)
  // Never tuck behind a vertical taskbar or into a shared seam. A partial
  // seam is safe only if the entire window clears the neighbouring display.
  if(edge!==(left?m.work.x:right(m.work)))return false
  return !monitors.some(({bounds:b})=>
    (left?right(b)===edge:b.x===edge) && b.y<bottom(box) && bottom(b)>box.y)
}

/** Call only after a real drag's pointerup, using the last settled native rect. */
export function dockOnDrop(box:EdgeRect,monitors:readonly EdgeMonitor[],blocked=false):EdgeDock|null{
  if(blocked || !valid(box))return null
  const m=monitors.find(m=>usable(m)&&inside(box,m.work))
  if(!m)return null
  const left=box.x-m.work.x, rightGap=right(m.work)-right(box)
  if(left===rightGap || Math.min(left,rightGap)>18*m.dpi)return null
  const side=left<rightGap?'left':'right'
  if(!exterior(side,box,m,monitors))return null
  return {side,phase:'parked',screen:[m.bounds.x,m.bounds.y],row:(box.y-m.work.y)/Math.max(1,m.work.h-box.h)}
}

/** A release can project only inside the monitor that contains the cat. */
export function flickLanding(start:Point,speedCss:number,monitors:readonly EdgeMonitor[],scale:number,dpi:number):
 {at:Point;dock:boolean}|null{
  if(!Number.isFinite(speedCss)||Math.abs(speedCss)<.86)return null
  const box=edgeBox(start,dpi,scale)
  const m=monitors.find(m=>usable(m)&&Math.abs(dpi-m.dpi)<.01&&inside(box,m.work))
  if(!m)return null
  const side=speedCss<0?'left':'right'
  const bound=side==='left'?m.work.x:right(m.work)-box.w
  const x=Math.max(m.work.x,Math.min(right(m.work)-box.w,Math.round(start[0]+Math.max(-2.4,Math.min(2.4,speedCss))*94*dpi)))
  return {at:[x,start[1]],dock:x===bound&&exterior(side,{...box,x},m,monitors)}
}

// Hover is transient, never persisted. Save a free position separately so a
// click or tray command can restore the pre-drag location via compact_layout.
export function readDock(raw:unknown):EdgeDock|null{
  if(!raw || typeof raw!=='object')return null
  const {side,screen,row}=raw as Partial<EdgeDock>
  const origin=savedPosition(screen)
  if(!origin || (side!=='left' && side!=='right') ||
     typeof row!=='number' || !Number.isFinite(row) || row<0 || row>1)return null
  return {side,phase:'parked',screen:origin,row}
}

export function dockIntent(dock:EdgeDock|null,intent:'peek'|'leave'|'return',blocked=false):EdgeDock|null{
  if(!dock || intent==='return')return null
  const phase=intent==='peek' && !blocked?'peek':'parked'
  return dock.phase===phase?dock:{...dock,phase}
}

/** Revalidate on monitor/DPI/size changes. Null = unclip and restore free position. */
export function dockLayout(dock:EdgeDock,monitors:readonly EdgeMonitor[],scale:number):DockLayout|null{
  const m=monitors.find(({bounds:b})=>b.x===dock.screen[0] && b.y===dock.screen[1])
  if(!m || !usable(m))return null
  const {work,dpi}=m, left=dock.side==='left'
  const box=edgeBox([0,0],dpi,scale)
  box.x=left?work.x:right(work)-box.w
  box.y=work.y+Math.round((work.h-box.h)*dock.row)
  if(!valid(box) || !inside(box,work) || !exterior(dock.side,box,m,monitors))return null

  // #pet is a centered 162px square at 100%. Its canvas draws the neutral
  // head at x=184/360, radius ≈46. Keep the click target stationary.
  const artUnit=162*Math.min(160,Math.max(70,scale))/100/360
  const inward=artUnit*2 // the masked face, not the button, owns the reveal
  const shiftX=(left?-1:1)*(box.w/dpi/2-inward)-(184-180)*artUnit
  return {at:[box.x,box.y],shiftX}
}
