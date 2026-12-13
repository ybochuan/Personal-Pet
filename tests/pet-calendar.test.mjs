import {strict as a} from 'node:assert'
import {test} from 'node:test'
import {civilToday, addCivilDays, shiftCivilMonth, calendarMonth, lunarDate, calendarHolidays, lunarLabel} from '../src/pet-calendar.ts'

test('civil date arithmetic is calendar based and independent of DST',()=>{
 a.equal(civilToday(new Date('2026-12-31T16:30:00Z'),'Asia/Shanghai'),'2027-01-01')
 a.equal(addCivilDays('2025-03-09',1),'2025-03-10')
 a.equal(shiftCivilMonth('2024-01-31',1),'2024-02-29')
 a.equal(shiftCivilMonth('2026-01-03',-1),'2025-12-03')
 a.throws(()=>addCivilDays('2025-02-30',1),RangeError)
})
test('months contain full Monday-first rows and maintain neighboring dates',()=>{
 let days=calendarMonth('2026-12-13')
 a.equal(days[0].date,'2026-11-30')
 a.equal(days.at(-1).date,'2027-01-03')
 a.equal(days.filter(d=>d.inMonth).length,31)
 a.ok(days.length%7===0)
})
test('lunar date recognizes the leap month and does not duplicate festivals',()=>{
 a.deepEqual(lunarDate('2025-07-25'),{month:6,day:1,leap:true})
 a.equal(lunarLabel(lunarDate('2025-07-25')),'闰六月')
 a.deepEqual(calendarHolidays('2023-02-21').map(x=>x.id),['longtaitou'])
 a.ok(!calendarHolidays('2023-03-23').some(x=>x.id==='longtaitou'))
 a.equal(lunarDate('1899-12-31'),null)
})
test('both short and long final lunar months lead to Spring Festival eve',()=>{
 for(const d of ['2024-02-09','2025-01-28'])a.ok(calendarHolidays(d).some(x=>x.id==='spring-eve'))
 a.ok(calendarHolidays('2026-02-17').some(x=>x.id==='spring'))
 a.ok(calendarHolidays('2025-10-06').some(x=>x.id==='mid-autumn'))
})
test('same-day categories can coexist; filters cannot remove other categories',()=>{
 a.deepEqual(calendarHolidays('2024-02-14').map(x=>x.id),['valentine'])
 a.deepEqual(calendarHolidays('2025-10-01',new Set(['western'])),[])
 a.deepEqual(calendarHolidays('2026-12-25').map(x=>x.id),['christmas'])
 a.ok(calendarHolidays('2020-10-01').some(x=>x.id==='mid-autumn'))
 a.ok(calendarHolidays('2020-10-01').some(x=>x.id==='national'))
})


test('Qingming follows the published date, not a fixed April day',()=>{
 a.ok(calendarHolidays('2025-04-04').some(x=>x.id==='qingming'))
 a.ok(calendarHolidays('2026-04-05').some(x=>x.id==='qingming'))
 a.ok(calendarHolidays('2027-04-05').some(x=>x.id==='qingming'))
 a.ok(!calendarHolidays('2026-04-04').some(x=>x.id==='qingming'))
})

test('solar festival dates include Children’s Day and only verified winter solstices',()=>{
 const ids=date=>calendarHolidays(date,new Set(['solar'])).map(h=>h.id)
 a.deepEqual(ids('2026-06-01'),['children'])
 a.deepEqual(ids('2025-12-21'),['winter-solstice'])
 a.deepEqual(ids('2026-12-22'),['winter-solstice'])
 a.deepEqual(ids('2027-12-22'),['winter-solstice'])
 for(const day of ['2025-12-22','2026-12-21','2027-12-21','2028-12-21','2028-12-22','2028-04-05'])a.deepEqual(ids(day),[])
})
