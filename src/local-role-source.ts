const maxSheetBytes=16*1024*1024
export const localRolePref='personal-pet:local-role'

export const storedLocalRole=(value:string|null)=>value==='true'
export const canShowLocalRole=(native:boolean,selected:boolean,ready:boolean,id?:string)=>native&&selected&&ready&&id==='inkcat'

export function bytesForLocalRole(value:unknown):ArrayBuffer{
  if(value instanceof ArrayBuffer){
    if(value.byteLength>0&&value.byteLength<=maxSheetBytes)return value
  }else if(value instanceof Uint8Array){
    if(value.byteLength>0&&value.byteLength<=maxSheetBytes)return Uint8Array.from(value).buffer
  }else if(Array.isArray(value)&&value.length>0&&value.length<=maxSheetBytes&&
    value.every(n=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=255)){
    return Uint8Array.from(value).buffer
  }
  throw new Error('Invalid local image bytes')
}
