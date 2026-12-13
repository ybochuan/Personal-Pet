type Contact={x:number;y:number;weight:number}
type Paw={x:number;y:number}
export type CatContact={x:number;y:number;width:number;depth:number;alpha:number;paws:Contact[]}
const unit=(v:number)=>Math.max(0,Math.min(1,v))

/** Coordinates are from the painted rig, not from the surrounding WebView. */
export function frontContacts(x:number,seatY:number,lie:number,gap:number,left?:Paw,right?:Paw):CatContact{
 const y=seatY+18-lie*8
 const foot=(dir:number,p?:Paw)=>p
  ? {x:p.x,y,weight:unit(1-Math.abs(y-(p.y+8))/11)*(1-lie*.8)}
  : {x:x+dir*gap,y,weight:1-lie*.91}
 return {x,y,width:45+19*lie,depth:5.6+1.7*lie,alpha:1,paws:[foot(-1,left),foot(1,right)]}
}

/** A diffuse torso shade plus tight occlusion only beneath loaded paws. */
export function paintCatContact(ctx:CanvasRenderingContext2D,ground:CatContact){
 const {x,y,width,depth,alpha,paws}=ground
 if(alpha<=0||!Number.isFinite(x+y+width+depth)||width<=0||depth<=0||typeof ctx.createRadialGradient!=='function')return
 function pool(px:number,py:number,rx:number,ry:number,a:number){
  if(a<=.004)return
  ctx.save()
  try{
   ctx.translate(px,py)
   ctx.scale(rx,ry)
   const shade=ctx.createRadialGradient(0,0,0,0,0,1)
   if(typeof shade?.addColorStop!=='function')return
   shade.addColorStop(0,`rgba(30,22,21,${a})`)
   shade.addColorStop(.56,`rgba(30,22,21,${a*.49})`)
   shade.addColorStop(1,'rgba(30,22,21,0)')
   ctx.fillStyle=shade
   ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill()
  }finally{ctx.restore()}
 }
 pool(x,y,width,depth,.26*alpha)
 for(const p of paws)pool(p.x,p.y,width*.23,depth*.55,.35*alpha*unit(p.weight))
}
