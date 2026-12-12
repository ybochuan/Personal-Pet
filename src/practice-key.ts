type KeyTransition=Pick<KeyboardEvent,'key'|'code'|'isTrusted'|'isComposing'|'repeat'|'ctrlKey'|'altKey'|'metaKey'>
export type PracticeKey={cap:string;badge:string}
// Deliberate practice surface only. Never pass actual letters via the native or cross-window bridges.
export function practiceKey(e:KeyTransition,focused:boolean):PracticeKey|null {
 if(!focused||!e.isTrusted||e.isComposing||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return null
 if(/^[a-z0-9]$/i.test(e.key)){
  const physical=/^Key[A-Z]$/.test(e.code)?e.code.slice(3):/^Digit[0-9]$/.test(e.code)?e.code.slice(-1):null
  return {cap:physical??e.key.toUpperCase(),badge:e.key}
 }
 const controls:Record<string,PracticeKey>={
  ' ':{cap:'space',badge:'SPACE'},Enter:{cap:'↵',badge:'Enter'},Backspace:{cap:'⌫',badge:'Backspace'},
  ArrowLeft:{cap:'←',badge:'←'},ArrowRight:{cap:'→',badge:'→'},ArrowUp:{cap:'↑',badge:'↑'},ArrowDown:{cap:'↓',badge:'↓'},
 }
 if(Object.hasOwn(controls,e.key))return controls[e.key]
 const direct="-=[]\\;',./"
 if(e.key.length===1&&direct.includes(e.key))return {cap:e.key,badge:e.key}
 const shifted='!@#$%^&*()'
 if(e.key.length===1&&shifted.includes(e.key)&&/^Digit[0-9]$/.test(e.code))return {cap:e.code.slice(-1),badge:e.key}
 return null
}