<script setup lang="ts">
import {onBeforeUnmount,ref} from 'vue'
import type {LiveWeather} from './use-live-weather'
const props=defineProps<{state:LiveWeather;muted:boolean}>()
const query=ref('')
const {place,report,located,results,stale,now,searchState,forecastState,locationState,supportsLocation}=props.state
const labels={clear:'晴',cloudy:'多云／阴',rain:'雨',snow:'雪'}
const localTime=(ms:number)=>new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:report.value?.timeZone??'UTC'}).format(ms)
function submit(){void props.state.search(query.value)}
onBeforeUnmount(()=>props.state.dismissPicker())
</script>

<template>
 <section class="live-weather" aria-label="真实天气">
  <div v-if="place" class="weather-head">
   <div><small>当地天气</small><p><strong>{{place.label}}</strong></p><small v-if="place.kind==='nearby'">粗略定位</small></div>
   <button type="button" class="weather-refresh" :disabled="forecastState==='loading'" @click="state.refresh(true)">更新天气</button>
  </div>
  <p v-else>选一个地区查看天气。未选地区前不自动查询。</p>
  <div v-if="report" class="weather-reading" aria-live="polite">
   <div class="current"><strong>{{Math.round(report.current.temperatureC)}}°C</strong><span class="condition">{{labels[report.current.condition]}}</span></div>
   <small>{{stale?'过期天气估算':'当前天气估算'}} · {{localTime(report.current.observedAt)}}</small>
   <small v-if="report.forecast && !stale && report.forecast.expiresAt>now">预报 · {{localTime(report.forecast.validAt)}} {{labels[report.forecast.condition]}} · {{Math.round(report.forecast.temperatureC)}}°C</small>
  </div>
  <p v-if="forecastState==='loading'" role="status">正在更新天气…</p>
  <p v-if="forecastState==='error'" role="status">{{report&&!stale?'刷新失败，暂显示上次估算':'暂时取不到天气，请重试。'}}</p>
  <details class="pick-area" :open="place?undefined:true">
   <summary>{{place?'更改地区':'选择地区'}}</summary>
   <form class="weather-actions" @submit.prevent="submit">
    <input v-model="query" aria-label="城市名" placeholder="输入城市名" maxlength="80" />
    <button type="submit" :disabled="query.trim().length<2 || searchState==='loading'">搜索</button>
   </form>
   <p v-if="searchState==='loading'" role="status">正在查找城市…</p>
   <p v-if="searchState==='empty'" role="status">没有匹配城市，可以换个名称。</p>
   <p v-if="searchState==='error'" role="status">城市搜索暂时不可用。</p>
   <ul v-if="results.length" class="weather-choices">
    <li v-for="item in results" :key="item.cityId"><button type="button" @click="state.choose(item)">{{item.label}}</button></li>
   </ul>
   <div class="weather-actions">
    <button type="button" :disabled="!supportsLocation || locationState==='loading'" @click="state.locate()">定位当前地区</button>
    <button v-if="place" type="button" @click="state.choose(null)">清除地区</button>
   </div>
   <p v-if="!supportsLocation"><small>当前窗口不提供系统定位，可以手选城市。</small></p>
   <p v-if="locationState==='loading'" role="status">正在等待系统定位…</p>
   <p v-if="locationState==='denied'" role="status">未获系统定位许可，仍可手选。</p>
   <p v-if="locationState==='error'" role="status">无法取得位置，请手选城市。</p>
   <div v-if="located">
    <p>已得到粗略地区。确认后才查询天气，不保存精确位置。</p>
    <div class="weather-actions">
     <button type="button" @click="state.choose(located)">使用定位地区</button>
     <button type="button" @click="state.cancelLocation()">取消</button>
    </div>
   </div>
   <small>数据：Open‑Meteo · 不会后台定位</small>
  </details>
 </section>
</template>

<style scoped>
.live-weather{display:grid;gap:8px;margin:0 0 10px;min-width:0}
.live-weather p{margin:0}
.weather-head,.weather-actions,.current{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
.weather-head{justify-content:space-between;align-items:flex-start}
.weather-head strong{font-size:14px}.weather-head small,.weather-reading small{color:var(--sub);display:block}
.current strong{font-size:27px;font-weight:650;line-height:1.12;letter-spacing:-.04em}
.current .condition{font-size:13px;padding:3px 9px;border-radius:20px;background:#eaf2ea;color:var(--green)}
.weather-reading{padding:10px 11px;background:#fffcf3;border:1px solid var(--line);border-radius:11px;display:grid;gap:4px}
.pick-area{border-top:1px solid var(--line);padding-block-start:4px}.pick-area summary{cursor:pointer;color:var(--green);font-size:12px;font-weight:600;padding:6px 0}
.pick-area[open] summary{margin-bottom:4px}.pick-area small{display:block;margin:2px 0}
.weather-actions button,.weather-refresh{font-size:12px;padding:5px 9px;background:#eef3ec;border-radius:7px}
.pick-area input{padding:5px 8px;border-radius:7px;border:1px solid #cbdad1;font:inherit;flex:1 1 123px;color:inherit;background:#fffefa}
.weather-actions{margin-block:4px}
.weather-choices{display:grid;gap:4px;list-style:none;padding:0;margin:0}
.weather-choices button{max-width:100%;overflow-wrap:anywhere}
</style>