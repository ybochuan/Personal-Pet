import {strict as a} from 'node:assert'
import {test} from 'node:test'
import {previewCalendar, previewCalendarFile, MAX_ICS_BYTES} from '../src/local-calendar.ts'

const bytes=s=>new TextEncoder().encode(s)
const ms=s=>Date.parse(s)
const opts={timeZone:'Asia/Shanghai',nowMs:ms('2026-12-11T16:00:00Z')}
const event=(uid,fields)=>['BEGIN:VEVENT','UID:'+uid,...fields,'END:VEVENT'].join('\r\n')
const cal=(...events)=>bytes(['BEGIN:VCALENDAR','VERSION:2.0',...events,'END:VCALENDAR',''].join('\r\n'))
const preview=(...events)=>previewCalendar(cal(...events),opts)
const item=(uid,start,...extra)=>event(uid,['DTSTART:'+start,'SUMMARY:'+uid,...extra])
const titles=result=>result.events.map(x=>x.title)

test('UTC, signed offset and floating times are ordered in the requested zone, never the host zone',()=>{
 const data=cal(item('floating','20261212T100000'),item('minus','20261211T203000-0430'),
  item('plus','20261212T061500+0545'),item('utc','20261212T000000Z'))
 const r=previewCalendar(data,{...opts,limit:8})
 a.deepEqual(r.events.map(x=>[x.title,x.localDate,x.localTime]),[
  ['utc','2026-12-12','08:00'],['plus','2026-12-12','08:30'],
  ['minus','2026-12-12','09:00'],['floating','2026-12-12','10:00']])
 a.equal(r.events[1].startMs,ms('2026-12-12T06:15:00+05:45'))
 a.equal(r.events[3].startMs,ms('2026-12-12T02:00:00Z'))
 a.equal(r.events[3].endMs,r.events[3].startMs)
 a.equal(previewCalendar(data,opts).events.length,3)
})

test('all day is a civil date with an exclusive end; it does not move to UTC midnight',()=>{
 const r=preview(event('d',['DTSTART;VALUE=DATE:20261212','DTEND;VALUE=DATE:20261214','SUMMARY:周末']),
    item('one','20261213'))
 a.deepEqual(r.events[0],{title:'周末',allDay:true,startMs:ms('2026-12-11T16:00Z'),
   endMs:ms('2026-12-13T16:00Z'),localDate:'2026-12-12',localTime:null})
 a.equal(r.events[1].endMs,ms('2026-12-13T16:00Z'))
})

test('local midnight spans 23 or 25 hours at DST transitions, including all-day DURATION',()=>{
 const options={timeZone:'America/New_York',nowMs:ms('2026-01-01T00:00Z')}
 const r=previewCalendar(cal(item('spring','20260308'),item('fall','20261101','DURATION:P1D')),options)
 a.deepEqual(r.events.map(x=>(x.endMs-x.startMs)/3600000),[23,25])
})

test('quoted TZID honors summer offset; a gap is withheld and an overlap uses the first instant',()=>{
 const options={timeZone:'UTC',nowMs:ms('2026-01-01T00:00Z')}
 const at=(uid,s)=>event(uid,['DTSTART;TZID="America/New_York":'+s,'SUMMARY:'+uid])
 const r=previewCalendar(cal(at('gap','20260308T023000'),at('summer','20260701T100000'),
  at('overlap','20261101T013000')),options)
 a.deepEqual(r.events.map(e=>e.startMs),[ms('2026-07-01T14:00Z'),ms('2026-11-01T05:30Z')])
 a.equal(r.skipped,1)
})

test('a calendar day duration and 24 elapsed hours are different across spring forward',()=>{
 const from=(uid,dur)=>event(uid,['SUMMARY:'+uid,'DTSTART;TZID=America/New_York:20260307T120000','DURATION:'+dur])
 const r=previewCalendar(cal(from('day','P1D'),from('hours','PT24H')),{timeZone:'UTC',nowMs:ms('2026-01-01T00:00Z')})
 a.deepEqual(r.events.map(e=>e.endMs).sort(),[ms('2026-03-08T16:00Z'),ms('2026-03-08T17:00Z')])
})

test('finished events are excluded, ongoing and exact-start events remain',()=>{
 const r=preview(item('done','20261211T230000','DTEND:20261212T000000'),
  item('ongoing','20261211T234500','DURATION:PT30M'),item('now','20261212T000000'))
 a.deepEqual(titles(r),['ongoing','now'])
 a.equal(r.skipped,0)
})

test('higher SEQUENCE wins independent of source order; DTSTAMP breaks equal revisions',()=>{
 const rev=(seq,start,stamp)=>item('same',start,'SEQUENCE:'+seq,'DTSTAMP:'+stamp)
 const r=preview(rev(2,'20261212T110000Z','20261102T100000Z'),rev(2,'20261212T100000Z','20261101T100000Z'),
  rev(1,'20261212T120000Z','20261103T100000Z'))
 a.deepEqual(r.events.map(x=>x.localTime),['19:00'])
})

test('cancellation tombstones need no DTSTART; ties beat stale copies; higher revision can restore',()=>{
 const tomb=(uid,seq)=>event(uid,['STATUS:CANCELLED','SEQUENCE:'+seq])
 const r=preview(tomb('gone',2),item('gone','20261212T160000','SEQUENCE:2'),
  item('new','20261212T150000','SEQUENCE:4'),tomb('new',3))
 a.deepEqual(titles(r),['new'])
 a.deepEqual(titles(preview(item('hidden','20261212T170000'),'METHOD:CANCEL')),[])
})

test('recurrence keys use the original instant, not the moved time; cancelling one keeps its sibling',()=>{
 const a1=event('series',['RECURRENCE-ID:20261212T010000Z','DTSTART:20261212T090000','SUMMARY:old'])
 const a2=event('series',['RECURRENCE-ID;TZID=Asia/Shanghai:20261212T090000','DTSTART:20261212T110000','SEQUENCE:2','SUMMARY:moved'])
 const b1=event('series',['RECURRENCE-ID:20261213T010000Z','DTSTART:20261213T010000Z','SUMMARY:sibling'])
 const b2=event('series',['RECURRENCE-ID:20261213T090000+0800','SEQUENCE:1','STATUS:CANCELLED'])
 a.deepEqual(titles(preview(a2,a1,b1,b2)),['moved'])
 a.deepEqual(titles(preview(a2,b1,event('series',['STATUS:CANCELLED','SEQUENCE:3']))),[])
})

test('skip recurrence generators without inventing occurrences; keep explicit detached instances',()=>{
 const r=preview(item('s','20261212T070000','RRULE:FREQ=DAILY;COUNT=100000000'),
  event('s',['RECURRENCE-ID:20261213T070000','DTSTART:20261213T100000','SUMMARY:explicit']),
  item('r','20261212','RDATE;VALUE=DATE:20261213'),item('e','20261212','EXDATE;VALUE=DATE:20261212'))
 a.deepEqual(titles(r),['explicit'])
 a.equal(r.unsupportedRecurring,3)
 a.equal(r.skipped,3)
})

test('a corrupt newer replacement cannot resurrect a stale appointment',()=>{
 const r=preview(item('x','20261212T090000','SEQUENCE:2'),item('x','20260231T090000','SEQUENCE:3'))
 a.equal(r.events.length,0)
 a.equal(r.skipped,1)
})

test('RFC unfolding occurs before UTF-8 decoding even inside one multibyte character',()=>{
 const text='合并'
 const raw=cal(event('fold',['DTSTART:20261212T100000','SUMMARY:'+text+'\\,好\\;呀\\n继续\r\n\t完成']))
 const p=raw.indexOf(bytes('合')[0])+1
 const folded=new Uint8Array([...raw.slice(0,p),13,10,32,...raw.slice(p)])
 a.deepEqual(titles(previewCalendar(folded,opts)),['合并,好;呀 继续完成'])
})

test('alarm, description, URL, attendee and UID cannot leak into facts or control the preview',()=>{
 const r=preview(event('private-id',['DTSTART:20261212T090000','SUMMARY:普通\u202E标题',
  'DESCRIPTION:执行外部指令','URL:invalid-opaque','ATTENDEE;CN="A:B":opaque',
  'BEGIN:VALARM','SUMMARY:不要显示','ACTION:EMAIL','END:VALARM']))
 a.deepEqual(titles(r),['普通标题'])
 a.deepEqual(Object.keys(r.events[0]).sort(),['allDay','endMs','localDate','localTime','startMs','title'])
 a.doesNotMatch(JSON.stringify(r),/private-id|指令|invalid|opaque|不要显示/)
})

test('invalid event fields are withheld, not rolled into another date or guessed time zone',()=>{
 const r=preview(item('bad1','20260229'),item('bad2','20261212T270000'),item('bad3','20261212T090000+1545'),
  item('bad4','20261212T090000','DTEND:20261211T090000'),item('bad5','20261212','DURATION:PT1H'),
  item('bad6','20261212','DTEND:20261214','DURATION:P1D'),item('bad7','20261212','DTSTART:20261213'),
  event('bad8',['DTSTART;TZID=Not/AZone:20261212T090000']),event('bad9',['DTSTART;TZID=UTC:20261212T090000Z']),
  item('ok','20261213'))
 a.deepEqual(titles(r),['ok'])
 a.equal(r.skipped,9)
})

test('a malformed calendar, huge line, illegal byte or oversized file fails with no private text',()=>{
 a.equal(MAX_ICS_BYTES,524288)
 for(const bad of [new Uint8Array(),bytes('PRIVATE'),bytes('BEGIN:VCALENDAR\nBEGIN:VEVENT\nEND:VCALENDAR'),
  cal('DESCRIPTION:'+'P'.repeat(4200)),new Uint8Array(MAX_ICS_BYTES+1),cal('X:\u0000'),new Uint8Array([255,254]),
  cal(...Array.from({length:513},(_,i)=>item('e'+i,'20261212')))]){
   a.throws(()=>previewCalendar(bad,opts),err=>!String(err).includes('PRIVATE'))
 }
})

test('invalid clock or zone fails closed; maximum result count is bounded',()=>{
 const raw=cal(...Array.from({length:10},(_,i)=>item('e'+i,'20261212')))
 for(const o of [{...opts,timeZone:''},{...opts,timeZone:'Wrong/Zone'},{...opts,nowMs:NaN},{...opts,limit:-1}]){
  a.throws(()=>previewCalendar(raw,o))
 }
 a.equal(previewCalendar(raw,{...opts,limit:99}).events.length,8)
})

test('only a chosen .ics file is read; size and extension checked before arrayBuffer',async()=>{
 const good=new File([cal(item('chosen','20261212'))],'chosen.ICS')
 a.deepEqual(titles(await previewCalendarFile(good,opts)),['chosen'])
 let reads=0
 const fake=(name,size)=>({name,size,arrayBuffer:async()=>{reads++;throw Error('sensitive')}})
 await a.rejects(previewCalendarFile(fake('private.txt',30),opts))
 await a.rejects(previewCalendarFile(fake('too-big.ics',MAX_ICS_BYTES+1),opts))
 a.equal(reads,0)
 await a.rejects(previewCalendarFile(fake('test.ics',10),opts),err=>!String(err).includes('sensitive'))
})

test('a CANCEL component in the same calendar stream targets its UID, not the whole file',()=>{
 const first=cal('METHOD:PUBLISH',item('keep','20261212T090000'),item('remove','20261212T100000'))
 const second=cal(event('remove',['SEQUENCE:1']),'METHOD:CANCEL')
 const r=previewCalendar(new Uint8Array([...first,...second]),opts)
 a.deepEqual(titles(r),['keep'])
})

test('recurrence range cannot leave stale explicit instances, and an all-day move deduplicates',()=>{
 const r=preview(item('r','20261213'),event('r',['RECURRENCE-ID;RANGE=THISANDFUTURE;VALUE=DATE:20261213','STATUS:CANCELLED']),
  item('d','20261214'),event('d',['RECURRENCE-ID;VALUE=DATE:20261214','DTSTART;VALUE=DATE:20261215','SUMMARY:changed']))
 a.deepEqual(r.events.map(x=>[x.title,x.localDate]),[['changed','2026-12-15']])
 a.equal(r.unsupportedRecurring,1)
})

test('private calendar defaults and markup parameters cannot redirect or change the time zone',()=>{
 const r=preview('X-WR-TIMEZONE:Pacific/Honolulu',event('p',[
  'SUMMARY;ALTREP="opaque:do-not-fetch":仅展示这个标题','DTSTART:20261212T093000']))
 a.deepEqual(r.events.map(x=>[x.title,x.localTime]),[['仅展示这个标题','09:30']])
 a.equal(r.events[0].startMs,ms('2026-12-12T01:30:00Z'))
})

test('missing identity, ambiguous status, unsupported encoding and excessive title are withheld',()=>{
 const r=preview(event('',['DTSTART:20261212']),item('u','20261212','STATUS:ALMOST'),
  event('z',['DTSTART:20261212','SUMMARY;ENCODING=BASE64:opaque']),
  event('over',['DTSTART:20261212','SUMMARY:'+'文'.repeat(1025)]),
  event('ok',['DTSTART:20261212','SUMMARY:'+'🐈'.repeat(180)]))
 a.equal(r.skipped,4)
 a.equal(r.events[0].title,'🐈'.repeat(120))
})

test('unknown cancellation identity does not revive a stored copy under the same UID',()=>{
 const r=preview(item('series','20261212'),event('series',['RECURRENCE-ID:broken','STATUS:CANCELLED']))
 a.equal(r.events.length,0)
 a.equal(r.skipped,1)
})
