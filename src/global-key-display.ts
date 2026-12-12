const fixed = new Set([
 '*','Enter','Esc','Space','Backspace','Tab','Delete','Insert','Home','End','Page Up','Page Down',
 '←','→','↑','↓','Shift','Ctrl','Alt','Win','Caps Lock','Num Lock','Scroll Lock','Print Screen','Pause',
 'Ctrl+C','Ctrl+V','Numpad +','Numpad -','Numpad *','Numpad /','Numpad .','Numpad Enter',
 '-', '=', '[', ']', '\\', ';', "'", ',', '.', '/', '\x60'
])
export function displayKey(value:unknown, privateMode:boolean):string {
 if(typeof value!=='string'||!(fixed.has(value)||/^[A-Z0-9]$/.test(value)||/^F(?:[1-9]|1[0-9]|2[0-4])$/.test(value)||/^Numpad [0-9]$/.test(value)))return ''
 return privateMode?'*':value
}

// Desktop receipt and focused practice share the canvas renderer after normalization.
const legendByLabel:Record<string,string>={
 Space:'space',Enter:'↵',Backspace:'⌫',Esc:'ESC',Tab:'⇥',
 'Caps Lock':'⇪',Shift:'⇧',Ctrl:'⌃',Alt:'⌥',Win:'⌘',
 '←':'←','→':'→','↑':'↑','↓':'↓',
}
export function globalKeycapScene(value:unknown, privateMode:boolean):{cap:string;badge:string}|undefined {
 const badge=displayKey(value,privateMode)
 if(!badge)return undefined
 if(badge==='*')return {cap:'',badge}
 return {cap:legendByLabel[badge]??(badge.length===1?badge:''),badge}
}
