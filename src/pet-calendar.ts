export type HolidayCategory = 'solar' | 'lunar' | 'western'
export type LunarDate = { month:number;day:number;leap:boolean }
export type CalendarHoliday = { id:string;label:string;category:HolidayCategory }

const MIN_LUNAR_YEAR=1901, MAX_LUNAR_YEAR=2099
function formatCivil(date:Date):string { return date.toISOString().slice(0,10) }
function fromCivil(key:string):Date {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key)) throw new RangeError('Invalid civil date')
  const date=new Date(key+'T12:00:00Z')
  if(!Number.isFinite(+date)||formatCivil(date)!==key) throw new RangeError('Invalid civil date')
  return date
}
export function civilToday(now=new Date(),timeZone?:string):string {
  const parts=new Intl.DateTimeFormat('en-CA-u-ca-gregory-nu-latn',{year:'numeric',month:'2-digit',day:'2-digit',timeZone}).formatToParts(now)
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type)?.value).join('-')
}
export function addCivilDays(key:string,offset:number):string {
  const date=fromCivil(key)
  date.setUTCDate(date.getUTCDate()+offset)
  return formatCivil(date)
}
export function shiftCivilMonth(key:string,offset:number):string {
  const date=fromCivil(key), day=date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth()+offset)
  const following=new Date(date)
  following.setUTCMonth(following.getUTCMonth()+1,0)
  date.setUTCDate(Math.min(day,following.getUTCDate()))
  return formatCivil(date)
}

let lunarFmt:Intl.DateTimeFormat | null | undefined
export function lunarDate(key:string):LunarDate|null {
  const date=fromCivil(key), year=date.getUTCFullYear()
  if(year<MIN_LUNAR_YEAR||year>MAX_LUNAR_YEAR) return null
  if(lunarFmt===undefined){
    try{
      const fmt=new Intl.DateTimeFormat('en-u-ca-chinese-nu-latn',{calendar:'chinese',numberingSystem:'latn',timeZone:'UTC',year:'numeric',month:'numeric',day:'numeric'})
      lunarFmt=fmt.resolvedOptions().calendar==='chinese'?fmt:null
    }catch{ lunarFmt=null }
  }
  const parts=lunarFmt?.formatToParts(date)
  const month=parts?.find(p=>p.type==='month')?.value.match(/^(\d{1,2})(bis)?$/)
  const day=Number(parts?.find(p=>p.type==='day')?.value)
  if(!month||Number(month[1])<1||Number(month[1])>12||!Number.isInteger(day)||day<1||day>30) return null
  return {month:Number(month[1]),day,leap:!!month[2]}
}
const months=['正','二','三','四','五','六','七','八','九','十','冬','腊']
const digits=['一','二','三','四','五','六','七','八','九','十']
export function lunarLabel(value:LunarDate|null):string {
  if(!value) return ''
  const {month,day,leap}=value
  if(day===1) return (leap?'闰':'')+months[month-1]+'月'
  if(day===20) return '二十'
  if(day===30) return '三十'
  return (day<=10?'初':day<20?'十':'廿')+digits[(day-1)%10]
}
const solar:Record<string,[string,string]>={
  '01-01':['new-year','元旦'], '05-01':['labor','劳动节'], '06-01':['children','儿童节'], '10-01':['national','国庆节']
}
// Hong Kong Observatory Gregorian-Lunar Calendar Conversion Table: https://www.weather.gov.hk/en/gts/time/conversion.htm
// Only published dates reviewed for this catalog are listed; never guess a fixed day.
const qingmingDates=new Set(['2025-04-04','2026-04-05','2027-04-05'])
// December row, Winter Solstice: https://www.hko.gov.hk/en/gts/time/calendar/pdf/files/{2025,2026,2027}e.pdf
const winterSolsticeDates=new Set(['2025-12-21','2026-12-22','2027-12-22'])
const chinese:Record<string,[string,string]>={
  '1-1':['spring','春节'], '1-15':['lantern','元宵节'], '2-2':['longtaitou','龙抬头'],
  '5-5':['dragon-boat','端午节'], '7-7':['qixi','七夕'], '7-15':['ghost','中元节'],
  '8-15':['mid-autumn','中秋节'], '9-9':['double-ninth','重阳节'], '12-8':['laba','腊八节'],
}
const western:Record<string,[string,string]>={
  '02-14':['valentine','情人节'], '10-31':['halloween','万圣夜'],
  '12-24':['christmas-eve','平安夜'], '12-25':['christmas','圣诞节'],
}
function holidays(key:string,lunar:LunarDate|null,enabled?:ReadonlySet<HolidayCategory>):CalendarHoliday[] {
  const output:CalendarHoliday[]=[]
  function push(pair:[string,string]|undefined,category:HolidayCategory){
    if(pair&&(!enabled||enabled.has(category))) output.push({id:pair[0],label:pair[1],category})
  }
  push(solar[key.slice(5)],'solar')
  if(qingmingDates.has(key)) push(['qingming','清明'],'solar')
  if(winterSolsticeDates.has(key)) push(['winter-solstice','冬至'],'solar')
  if(lunar&&!lunar.leap){
    push(chinese[lunar.month+'-'+lunar.day],'lunar')
    if(lunar.month===12&&lunar.day>=29){
      const next=lunarDate(addCivilDays(key,1))
      if(next&&!next.leap&&next.month===1&&next.day===1) push(['spring-eve','除夕'],'lunar')
    }
  }
  push(western[key.slice(5)],'western')
  return output
}
export function calendarHolidays(key:string,enabled?:ReadonlySet<HolidayCategory>):CalendarHoliday[] {
  return holidays(key,lunarDate(key),enabled)
}
export function calendarMonth(key:string,enabled?:ReadonlySet<HolidayCategory>){
  const first=key.slice(0,7)+'-01'
  fromCivil(key)
  const weekday=(fromCivil(first).getUTCDay()+6)%7
  const start=addCivilDays(first,-weekday)
  const next=shiftCivilMonth(first,1)
  const count=Math.ceil((weekday+Math.round((+fromCivil(next)-+fromCivil(first))/86400000))/7)*7
  return Array.from({length:count},(_,i)=>{
    const date=addCivilDays(start,i), lunar=lunarDate(date)
    return {date,lunar,day:Number(date.slice(8)),inMonth:date.slice(0,7)===first.slice(0,7),holidays:holidays(date,lunar,enabled)}
  })
}
