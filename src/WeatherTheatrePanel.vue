<script setup lang="ts">
import {ref} from 'vue'
import {specialWeatherPresets} from './use-weather-theatre'
import {mapWmo,WMO_CODES} from './weather-theatre-state'
defineProps<{muted:boolean}>()
const emit=defineEmits<{play:[code:number|string,night:boolean]}>()
const chosen=ref<number|string>(0),night=ref(false)
</script>
<template>
 <section class="theatre" aria-label="天气剧场">
  <b>天气剧场</b>
  <p>离线预览，不改变当地天气。</p>
  <small class="alerts" data-weather-alert-unavailable>暂无可用预警数据</small>
  <div class="options">
   <label>天气 <select v-model.number="chosen" data-weather-preset><optgroup label="天气实况"><option v-for="code in WMO_CODES" :key="code" :value="code">{{mapWmo(code,true)?.label}}</option></optgroup><optgroup label="体感与转场"><option v-for="(item,key) in specialWeatherPresets" :key="key" :value="key">{{item.label}}</option></optgroup></select></label>
   <label v-if="typeof chosen==='number'"><input v-model="night" type="checkbox" /> 夜间</label>
   <button type="button" data-weather-play :disabled="muted" @click="emit('play',chosen,night)">播放</button>
  </div>
 </section>
</template>
<style scoped>
.theatre{border-top:1px solid var(--line,#e4e9e4);padding-top:10px;min-width:0}
.theatre p{margin-block:4px;color:var(--muted,#566c62)}
.alerts{display:block;margin:4px 0 8px;color:var(--muted,#566c62)}
.options{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.options label{display:inline-flex;gap:5px;align-items:center}
.options select{max-width:100%;font:inherit;color:inherit;background:var(--surface,#fff);border:1px solid var(--line,#dbe5de);padding:4px;border-radius:6px}
</style>