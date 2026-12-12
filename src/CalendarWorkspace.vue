<script setup lang="ts">
import {computed,ref} from 'vue'
import {ChevronLeft,ChevronRight} from 'lucide-vue-next'
import {calendarMonth,civilToday,lunarLabel,shiftCivilMonth,type HolidayCategory} from './pet-calendar'
const today=ref(civilToday())
const selected=ref(today.value)
const shown=ref(today.value)
const categories: {id:HolidayCategory;label:string}[]=[
  {id:'solar',label:'公历节日'}, {id:'lunar',label:'农历节日'}, {id:'western',label:'西方节日'}
]
const enabled=ref<HolidayCategory[]>(categories.map(c=>c.id))
const days=computed(()=>calendarMonth(shown.value,new Set(enabled.value)))
const selection=computed(()=>days.value.find(day=>day.date===selected.value))
const title=computed(()=>shown.value.slice(0,4)+'年'+Number(shown.value.slice(5,7))+'月')
const weekdays=['一','二','三','四','五','六','日']
function navigate(step:number){
  shown.value=shiftCivilMonth(shown.value,step)
  selected.value=shown.value
}
function goToday(){
  today.value=civilToday()
  select(today.value)
}
function select(date:string){
  shown.value=date
  selected.value=date
}
</script>

<template>
  <section class="pet-calendar" aria-labelledby="pet-calendar-heading">
    <header class="pet-calendar__header">
      <div>
        <h2 id="pet-calendar-heading">日历</h2>
        <p>本地公历、农历与节日</p>
      </div>
      <div class="pet-calendar__controls">
        <button type="button" aria-label="上一月" @click="navigate(-1)"><ChevronLeft :size="16" aria-hidden="true" /></button>
        <span aria-live="polite">{{title}}</span>
        <button type="button" aria-label="下一月" @click="navigate(1)"><ChevronRight :size="16" aria-hidden="true" /></button>
        <button type="button" @click="goToday">今天</button>
      </div>
    </header>
    <fieldset class="pet-calendar__filters">
      <legend class="pet-calendar__sr">在日历上显示</legend>
      <label v-for="category in categories" :key="category.id"><input v-model="enabled" type="checkbox" :value="category.id" />{{category.label}}</label>
    </fieldset>
    <div class="pet-calendar__grid pet-calendar__week" aria-hidden="true">
      <span v-for="weekday in weekdays" :key="weekday">{{weekday}}</span>
    </div>
    <div class="pet-calendar__grid" role="group" :aria-label="title">
      <button
        v-for="day in days" :key="day.date" type="button"
        class="pet-calendar__day" :class="{'pet-calendar__day--adjacent':!day.inMonth}"
        :aria-pressed="day.date===selected" :aria-current="day.date===today?'date':undefined"
        :aria-label="[day.date,lunarLabel(day.lunar),...day.holidays.map(h=>h.label)].filter(Boolean).join('，')"
        @click="select(day.date)"
      >
        <span>{{day.day}}</span>
        <small>{{day.holidays[0]?.label||lunarLabel(day.lunar)}}</small>
        <b v-if="day.holidays.length>1" aria-hidden="true">+{{day.holidays.length-1}}</b>
      </button>
    </div>
    <div v-if="selection" class="pet-calendar__details" aria-live="polite">
      <strong>{{selection.date}}</strong>
      <span v-if="selection.lunar">农历{{lunarLabel({...selection.lunar,day:1})}}{{selection.lunar.day===1?'初一':lunarLabel(selection.lunar)}}</span>
      <ul v-if="selection.holidays.length">
        <li v-for="holiday in selection.holidays" :key="holiday.id">{{holiday.label}}</li>
      </ul>
      <span v-else>当天没有已选类别的节日</span>
    </div>
    <p class="pet-calendar__footnote">节日不代表放假或调休。清明仅标注已核对的 2025–2027 年；农历不可用时只显示公历。</p>
  </section>
</template>

<style scoped>
.pet-calendar { display:grid; gap:12px; min-width:0; }
.pet-calendar__header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px 12px; }
.pet-calendar__header h2 { margin:0; font-size:1rem; }
.pet-calendar__header p,.pet-calendar__footnote { margin:3px 0 0; opacity:.78; font-size:.82rem; }
.pet-calendar__controls,.pet-calendar__filters,.pet-calendar__details { display:flex; align-items:center; flex-wrap:wrap; gap:6px 10px; }
.pet-calendar__controls button { display:inline-flex; align-items:center; justify-content:center; min-width:30px; min-height:30px; }
.pet-calendar__filters { margin:0; padding:0; border:0; font-size:.83rem; }
.pet-calendar__filters label { display:inline-flex; align-items:center; gap:4px; }
.pet-calendar__grid { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:3px; }
.pet-calendar__week { text-align:center; font-size:.78rem; opacity:.8; }
.pet-calendar__day { display:grid; grid-template-columns:minmax(0,1fr); align-content:center; position:relative; min-height:44px; min-width:0; padding:2px; gap:1px; border:1px solid transparent; border-radius:7px; background:transparent; color:inherit; font:inherit; text-align:center; cursor:pointer; }
.pet-calendar__day small { width:100%; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; font-size:.66rem; opacity:.85; }
.pet-calendar__day b { position:absolute; top:1px; right:2px; font-size:.55rem; }
.pet-calendar__day--adjacent { opacity:.55; }
.pet-calendar__day:hover,.pet-calendar__day[aria-pressed=true] { background:color-mix(in srgb, currentColor 10%, transparent); }
.pet-calendar__day[aria-pressed=true] { border-color:currentColor; opacity:1; }
.pet-calendar__day[aria-current=date] > span { font-weight:700; text-decoration:underline; text-underline-offset:2px; }
.pet-calendar__day:focus-visible { outline:2px solid currentColor; outline-offset:1px; }
.pet-calendar__details { padding:8px 9px; border-radius:7px; background:color-mix(in srgb, currentColor 7%, transparent); font-size:.83rem; }
.pet-calendar__details ul { display:flex; flex-wrap:wrap; gap:4px 8px; padding:0; margin:0; list-style:none; }
.pet-calendar__sr { position:absolute; width:1px; height:1px; padding:0; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
</style>
