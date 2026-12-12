// Process ordinary activity, never user text. Exact codes are consulted only for the dedicated chord.
export type FocusCue='typing'|'copy'|'paste'|'thinking'
type Gate=Record<'enabled'|'focused'|'hidden'|'quiet'|'busy'|'editable',boolean>
type Activity=Pick<KeyboardEvent,'isTrusted'|'metaKey'|'altKey'|'ctrlKey'|'shiftKey'|'repeat'|'isComposing'|'code'>
export function focusCue(event:Activity,gate:Gate,now:number,last:number):FocusCue|null{
  if(!gate.enabled||!gate.focused||gate.hidden||gate.quiet||gate.busy||gate.editable)return null
  if(!event.isTrusted||event.isComposing||event.repeat||event.altKey||event.metaKey)return null
  if(event.ctrlKey&&event.shiftKey){
    switch(event.code){
      case 'F7': return 'copy'
      case 'F8': return 'paste'
      case 'F9': return 'thinking'
      default: return null
    }
  }
  if(event.ctrlKey||event.shiftKey||now-last<190)return null
  return 'typing'
}
