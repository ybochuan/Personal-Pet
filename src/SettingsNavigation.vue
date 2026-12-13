<script setup lang="ts">
import {nextTick,ref} from 'vue'
import {DEFAULT_SETTINGS_SECTION,settingsSections,settingsTabTarget} from './settings-navigation'
import type {SettingsOrientation,SettingsSection} from './settings-navigation'
import {PawPrint,CalendarDays,Clapperboard,Shield} from 'lucide-vue-next'

const icons={pet:PawPrint,today:CalendarDays,theatre:Clapperboard,privacy:Shield}

const section=defineModel<SettingsSection>({default:DEFAULT_SETTINGS_SECTION})
const {idPrefix='settings'}=defineProps<{idPrefix?:string}>()
const orientation:SettingsOrientation='horizontal'
const list=ref<HTMLElement|null>(null)
async function onKeyDown(event:KeyboardEvent, from:SettingsSection){
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey) return
  const target=settingsTabTarget(from,event.key,orientation)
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
      <component :is="icons[item.id]" aria-hidden="true"/>
      <span>{{item.label}}</span>
    </button>
  </div>
</template>

<style scoped>
.settings-navigation{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) minmax(0,1.45fr);gap:4px;min-inline-size:0;padding:4px;background:var(--settings-track);border:1px solid var(--line);border-radius:var(--settings-radius)}
.settings-navigation button{position:relative;min-inline-size:0;min-block-size:44px;padding:6px 4px;border:1px solid transparent;border-radius:8px;line-height:1.25;white-space:nowrap;color:var(--sub);font-size:13px}
.settings-navigation button:hover{color:var(--settings-text);background:var(--settings-hover)}
.settings-navigation button[aria-selected="true"]{color:var(--settings-action);background:var(--settings-surface);border-color:var(--line);font-weight:700;box-shadow:var(--settings-shadow)}
@media(max-width:490px){
  .settings-navigation button{flex-direction:column;gap:3px;font-size:12px}
  .settings-navigation button svg{width:15px;height:15px}
}
</style>
