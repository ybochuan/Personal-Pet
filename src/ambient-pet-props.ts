const mousePropMs=1450
export {mousePropMs}
export function deskVisibility({blocked,typing,pointing,manualMouse}:{blocked:boolean;typing:boolean;pointing:boolean;manualMouse:boolean}){
 const hideKeyboard=blocked||!typing
 const hideMouse=blocked||!(pointing||manualMouse)
 return {hideKeyboard,hideMouse,hideDesk:hideKeyboard&&hideMouse}
}
export type RainMark={x:number;y:number;length:number;opacity:number}
export function steadyRainMarks(raining:boolean,t:number,still:boolean):RainMark[]{
 if(!raining)return []
 const time=still||!Number.isFinite(t)?0:Math.max(0,t)
 const x=[28,46,63,81,101,261,278,320,339]
 return x.map((px,i)=>({
  x:px,y:60+(i*29+time*(69+i*4))%164,length:7+i%5,opacity:.37+i%4*.075,
 }))
}