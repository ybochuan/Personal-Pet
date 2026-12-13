import { paintPropMaterial } from './cat25-prop-material.ts'

// The current path is already filled. Keep its exact outline and the scene's
// grip masks. No second clock, broad screen filter or light outside the prop.
type Ctx=CanvasRenderingContext2D
type Cloth='paper'|'silk'|'wax'|'gold'|'cotton'|'velvet'|'wood'
type Finish=Cloth|'ceramic'|'round'|'glass'|'leaf'|'crust'
export type Relief=[x:number,y:number,w:number,h:number,kind?:Finish]
type Ramp=readonly (readonly [number,string])[]
const paper: Ramp=[[0,'#fffdf690'],[.09,'#fff4ce38'],[.5,'#fff1db00'],[.88,'#79432e18'],[.97,'#51332745'],[1,'#fff1c251']]
const round: Ramp=[[0,'#fff1c237'],[.23,'#fff7df66'],[.46,'#ffeda700'],[.82,'#5637404c'],[.95,'#3730475a'],[1,'#7d65542b']]
const gold: Ramp=[[0,'#6638004d'],[.13,'#fff4a82a'],[.28,'#fffbeac2'],[.4,'#fff3be2b'],[.66,'#aa541628'],[.79,'#6a2c177b'],[.92,'#ffef8c6e'],[1,'#93491450']]
const glaze: Ramp=[[0,'#42375438'],[.14,'#fff7df57'],[.22,'#fffef7ae'],[.32,'#fffffd36'],[.54,'#efedcb00'],[.84,'#21365065'],[1,'#a0dbea38']]
const leaf: Ramp=[[0,'#fff79e80'],[.28,'#ffffaa12'],[.52,'#21433849'],[.55,'#e0ff9a57'],[.79,'#233a271c'],[1,'#10332766']]
const glass: Ramp=[[0,'#fff8ef5e'],[.15,'#c0ffff13'],[.32,'#ffffff36'],[.53,'#56a4be00'],[.87,'#4a759e20'],[1,'#fff4ff50']]
const grain: Ramp=[[0,'#fff9d08c'],[.2,'#fff0c130'],[.64,'#b060260a'],[.88,'#892e2452'],[1,'#63281974']]
const ramps:Record<Finish,Ramp>={paper,round,gold,ceramic:glaze,glass,leaf,crust:grain,wood:grain,wax:round,cotton:round,silk:glaze,velvet:round}

export function relieve(c:Ctx,base:string,[x,y,w,h,kind='paper']:Relief){
 // Leave tiny marks, translucent glow, cast shadows and ink alone.
 if(w<4||h<3||w*h<64||!base||(kind!=='glass'&&(!base.startsWith('#')||base.length!==7)))return
 const metal=kind==='gold'||kind==='ceramic'||kind==='silk'
 const flat=kind==='paper'||kind==='crust'||kind==='leaf'||kind==='wood'
 const dx=metal?w:Math.min(w,h)*(flat?.16:.58)
 const dy=metal?Math.min(w,h)*.095:h
 const g=c.createLinearGradient(x+(w-dx)/2,y+(h-dy)/2,x+(w+dx)/2,y+(h+dy)/2)
 for(const [offset,color] of ramps[kind])g.addColorStop(offset,color)
 if(w*h>=290&&kind!=='round'&&kind!=='glass'&&kind!=='leaf'&&kind!=='ceramic'&&kind!=='crust'){
  paintPropMaterial(c,kind,x,y,w,h)
 }
 c.fillStyle=g;c.fill()
}

export function polygonRelief(points:number[],kind:Finish='paper'):Relief{
 let x=points[0],y=points[1],right=x,bottom=y
 for(let i=2;i<points.length;i+=2){
  x=Math.min(x,points[i]);right=Math.max(right,points[i])
  y=Math.min(y,points[i+1]);bottom=Math.max(bottom,points[i+1])
 }
 return [x,y,right-x,bottom-y,kind]
}
