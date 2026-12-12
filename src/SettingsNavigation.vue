<script setup lang="ts">
import {nextTick,onMounted,onUnmounted,ref} from 'vue'
import {DEFAULT_SETTINGS_SECTION,settingsSections,settingsTabTarget} from './settings-navigation'
import type {SettingsOrientation,SettingsSection} from './settings-navigation'

const section=defineModel<SettingsSection>({default:DEFAULT_SETTINGS_SECTION})
const {idPrefix='settings'}=defineProps<{idPrefix?:string}>()
const orientation=ref<SettingsOrientation>('vertical')
const list=ref<HTMLElement|null>(null)
let narrow: MediaQueryList|undefined

function syncOrientation(){
  orientation.value=narrow?.matches?'horizontal':'vertical'
}
onMounted(()=>{
  narrow=window.matchMedia('(max-width: 880px)')
  syncOrientation()
  narrow.addEventListener('change',syncOrientation)
})
onUnmounted(()=>narrow?.removeEventListener('change',syncOrientation))

async function onKeyDown(event:KeyboardEvent, from:SettingsSection){
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey) return
  const target=settingsTabTarget(from,event.key,orientation.value)
  if(!target) return
  event.preventDefault()
  section.value=target
  await nextTick()
  list.value?.querySelector<HTMLButtonElement>('[data-settings-section="'+target+'"]')?.focus()
}
</script>

<template>
  <div ref="list" class="settings-navigation" role="tablist" aria-label="设置分类" :aria-orientation="orientation">
    <button v-for="item in settingsSections" :id="idPrefix+'-tab-'+item.id" :key="item.id"
      type="button" role="tab" :data-settings-section="item.id"
      :aria-selected="section===item.id" :aria-controls="idPrefix+'-panel-'+item.id"
      :tabindex="section===item.id ? 0 : -1"
      @click="section=item.id" @keydown="onKeyDown($event,item.id)">
      {{item.label}}
    </button>
  </div>
</template>

<style scoped>
.settings-navigation{display:grid;gap:4px;min-inline-size:0;align-content:start}
.settings-navigation button{display:block;appearance:none;inline-size:100%;min-inline-size:0;min-block-size:38px;padding:7px 10px;border:1px solid transparent;border-radius:9px;background:transparent;color:inherit;text-align:start;font-size:13px;line-height:1.35;cursor:pointer}
.settings-navigation button:hover{border-color:var(--line)}
.settings-navigation button[aria-selected="true"]{border-color:currentColor;color:var(--green);font-weight:700}
.settings-navigation button:focus-visible{outline:2px solid var(--green);outline-offset:2px}
@media(max-width:880px){
  .settings-navigation{grid-template-columns:repeat(3,minmax(0,1fr)) minmax(0,1.5fr)}
  .settings-navigation button{text-align:center;padding-inline:4px}
}
</style>
