<script setup lang="ts">
import {onUnmounted,shallowRef,watch} from 'vue'
import KuroCanvas from './KuroCanvas.vue'
import {createRoleImport,type RolePack,type RolePreview,type SkinChoice} from './role-pack'

const props=defineProps<{active:SkinChoice;suspended:boolean}>()
const emit=defineEmits<{apply:[pack:RolePack]}>()
const draft=createRoleImport()
const result=shallowRef<RolePreview>()

function clear(){draft.cancel();result.value=undefined}
function toggle(e:Event){if(!(e.currentTarget as HTMLDetailsElement).open)clear()}
async function choose(e:Event){
  const input=e.currentTarget as HTMLInputElement
  const files=Array.from(input.files??[])
  input.value=''
  clear()
  if(props.suspended||!files.length)return
  const next=await draft.preview(files)
  if(next)result.value=next
}
function failed(){
  clear()
  result.value={ok:false,message:'无法预览此配色，已保留当前皮肤。'}
}
function apply(){
  if(props.suspended)return
  const pack=draft.accept()
  result.value=undefined
  if(pack)emit('apply',pack)
}
watch(()=>[props.active,props.suspended],clear)
onUnmounted(clear)
</script>

<template>
  <details class="role-pack" @toggle="toggle">
    <summary>本地配色 <span>{{typeof active==='object'?'已用 · '+active.name:'仅本次有效'}}</span></summary>
    <p v-if="typeof active==='object'">{{active.author}} · {{active.license==='personal'?'个人自用':active.license}}</p>
    <p>选择自制或获授权的 JSON 配色文件预览（最多 4 KiB）。只换颜色，不改动作。</p>
    <input type="file" data-role-file accept=".json,application/json" aria-label="选择本地 JSON 配色文件，最多 4 KiB" :disabled="suspended" @change="choose">
    <div v-if="result?.ok" data-role-preview class="preview">
      <div class="sample">
        <KuroCanvas pose="idle" :x="0" :y="0" :skin="result.pack" :paused="false" quiet eco :cue-run="0" @skin-fallback="failed"/>
      </div>
      <div>
        <strong>{{result.pack.name}}</strong>
        <p>{{result.pack.author}} · {{result.pack.license==='personal'?'个人自用':result.pack.license}}</p>
        <p>基于{{result.pack.base==='black'?'原版黑猫':'原版短毛'}} · 不保存</p>
      </div>
      <div class="buttons">
        <button type="button" data-role-apply :disabled="suspended" @click="apply">应用此配色</button>
        <button type="button" data-role-cancel @click="clear">取消</button>
      </div>
    </div>
    <p v-else-if="result" role="status">{{result.message}}</p>
  </details>
</template>

<style scoped>
.role-pack{margin:0 0 5px;border:1px solid var(--line);border-radius:11px;padding:0 10px;font-size:13px;overflow-wrap:anywhere}
summary{cursor:pointer;padding:8px 0;font-weight:600}
summary span,p{font-size:12px;font-weight:400;color:var(--sub)}
summary span{margin-left:6px}
input{display:block;width:100%;font:inherit;margin:8px 0}
.preview{display:grid;grid-template-columns:92px minmax(0,1fr);align-items:center;gap:6px;padding:5px 0 9px}
.sample{position:relative;aspect-ratio:9/8;border-radius:12px;background:#edf3ed}
.buttons{grid-column:1/-1;display:flex;gap:6px}
button{font-size:13px;padding:6px 10px}
button[data-role-apply]:not(:disabled){background:var(--green);color:white}
p[role=status]{margin:0 0 9px}
</style>
