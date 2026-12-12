/** Manual, local preview only. Calendar text is untrusted display data, never a command or a notification. */
export const MAX_ICS_BYTES = 512 * 1024
export type CalendarOptions = Readonly<{ nowMs: number; timeZone: string; limit?: number }>
export type CalendarEvent = Readonly<{
  title: string; allDay: boolean; startMs: number; endMs: number
  localDate: string; localTime: string | null
}>
export type CalendarPreview = Readonly<{
  events: readonly CalendarEvent[]; skipped: number; unsupportedRecurring: number
}>

const DAY = 86_400_000
class Invalid extends Error {}
function reject(): never { throw new Invalid('日历格式不受支持或超出读取限制。') }

export async function previewCalendarFile(file: File, options: CalendarOptions): Promise<CalendarPreview> {
  if (!file || !/\.ics$/i.test(file.name) || !Number.isInteger(file.size) ||
      file.size < 1 || file.size > MAX_ICS_BYTES) reject()
  let bytes: Uint8Array
  try { bytes = new Uint8Array(await file.arrayBuffer()) }
  catch { throw new Invalid('无法读取所选日历。') }
  if (bytes.byteLength !== file.size) reject()
  return previewCalendar(bytes, options)
}

// Unfold on bytes: an exporter may have split even a multibyte UTF-8 character.
function lines(input: Uint8Array): string[] {
  if (!(input instanceof Uint8Array) || !input.length || input.length > MAX_ICS_BYTES) reject()
  const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true})
  const out: string[] = [], buf = new Uint8Array(4096)
  let used = 0, physical = 0
  function flush() {
    if (!used) return
    let line: string
    try { line = decoder.decode(buf.subarray(0, used)) } catch { reject() }
    if (/[\u007f-\u009f\ufeff]/.test(line)) reject()
    out.push(line)
    used = 0
  }
  const bom = input[0] === 239 && input[1] === 187 && input[2] === 191
  for (let i = bom ? 3 : 0; i < input.length; ++i) {
    const c = input[i]
    if (c === 13 && input[++i] !== 10) reject()
    if (c === 13 || c === 10) {
      if (++physical > 16_384) reject()
      if (input[i + 1] === 32 || input[i + 1] === 9) {
        if (!used) reject()
        ++i
      } else flush()
    } else {
      if ((c < 32 && c !== 9) || used === buf.length) reject()
      buf[used++] = c
    }
  }
  flush()
  return out
}

type Field = { params: string; value: string }
type Entry = { fields: Map<string, Field>; invalid: boolean; repeating: boolean; cancelled: boolean }
const wanted = new Set(['UID', 'RECURRENCE-ID', 'SEQUENCE', 'DTSTAMP', 'LAST-MODIFIED',
  'STATUS', 'SUMMARY', 'DTSTART', 'DTEND', 'DURATION'])
const repeating = new Set(['RRULE', 'RDATE', 'EXRULE', 'EXDATE'])

function parse(input: Uint8Array) {
  const stack: string[] = [], entries: Entry[] = []
  let event: Entry | undefined, method = '', version = '', calendarStart = 0, calendars = 0
  for (const line of lines(input)) {
    let colon = -1, quoted = false
    for (let i = 0; i < line.length; ++i) {
      if (line[i] === '"') quoted = !quoted
      if (!quoted && line[i] === ':') { colon = i; break }
    }
    if (colon < 1) reject()
    const head = line.slice(0, colon), value = line.slice(colon + 1)
    const name = head.split(';', 1)[0].toUpperCase(), params = head.slice(name.length)
    if (!/^[A-Z0-9-]{1,64}$/.test(name)) reject()
    if (name === 'BEGIN' || name === 'END') {
      const component = value.toUpperCase()
      if (params || !/^[A-Z0-9-]{1,64}$/.test(component)) reject()
      if (name === 'BEGIN') {
        if (stack.length >= 8 || (stack.length === 0) !== (component === 'VCALENDAR')) reject()
        if (component === 'VCALENDAR') {
          if (++calendars > 512) reject()
          calendarStart = entries.length
          method = ''; version = ''
        }
        if (component === 'VEVENT') {
          if (stack.length !== 1 || entries.length >= 512) reject()
          event = {fields: new Map(), invalid: false, repeating: false, cancelled: false}
        }
        stack.push(component)
      } else {
        if (stack.pop() !== component) reject()
        if (component === 'VEVENT' && event) { entries.push(event); event = undefined }
        if (!stack.length && method === 'CANCEL') {
          // METHOD is scoped to this VCALENDAR, and can follow the VEVENTs.
          for (let j = calendarStart; j < entries.length; ++j) entries[j].cancelled = true
        }
      }
      continue
    }
    if (!stack.length) reject()
    if (stack.length === 1 && name === 'VERSION') {
      if (version || params || value !== '2.0') reject()
      version = value
    } else if (stack.length === 1 && name === 'METHOD') {
      if (method || params || !/^(REQUEST|PUBLISH|CANCEL)$/i.test(value)) reject()
      method = value.toUpperCase()
    } else if (event && stack.length === 2) {
      if (repeating.has(name)) event.repeating = true
      if (!wanted.has(name)) continue // no alarms, URLs, attachments, attendees, descriptions or commands
      if (event.fields.has(name)) {
        if (['UID','RECURRENCE-ID','STATUS','SEQUENCE','DTSTAMP','LAST-MODIFIED'].includes(name)) reject()
        event.invalid = true
      } else event.fields.set(name, {params, value})
    }
  }
  if (!calendars || stack.length) reject()
  return entries
}

// A civil time is represented on a UTC-shaped number line. Never use the host default zone.
type Zone = (instant: number) => number
const utc: Zone = t => t
function zones(defaultName: string) {
  const cache = new Map<string, Zone>()
  function zone(name: string): Zone {
    if (name === 'UTC' || name === 'GMT') return utc
    if (typeof name !== 'string' || name.length > 96 || !/^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+){1,3}$/.test(name)) reject()
    const hit = cache.get(name)
    if (hit) return hit
    if (cache.size >= 16) reject()
    let fmt: Intl.DateTimeFormat
    try {
      fmt = new Intl.DateTimeFormat('en-CA', {timeZone: name, calendar: 'gregory', numberingSystem: 'latn',
        hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'})
    } catch { reject() }
    const local: Zone = t => {
      const p: Record<string,number> = {}
      for (const part of fmt.formatToParts(t)) if (part.type !== 'literal') p[part.type] = Number(part.value)
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
    }
    cache.set(name, local)
    return local
  }
  return {zone, display: zone(defaultName)}
}
type Zones = ReturnType<typeof zones>

function resolve(civil: number, zone: Zone): number {
  // Probe both sides of DST, then round-trip. Skip nonexistent times; use the first repeated time.
  let earliest = Infinity
  for (const probe of [civil - DAY * 1.5, civil, civil + DAY * 1.5]) {
    const candidate = civil - (zone(probe) - probe)
    if (zone(candidate) === civil) earliest = Math.min(earliest, candidate)
  }
  if (!Number.isFinite(earliest)) reject()
  return earliest
}

function date(f: Field | undefined, tz: Zones) {
  if (!f) reject()
  let kind = '', id = ''
  for (const p of f.params.split(';').slice(1)) {
    const m = /^(VALUE|TZID)=(?:"([^"]+)"|([^"]+))$/i.exec(p)
    if (!m) reject()
    const v = m[2] ?? m[3]
    if (m[1].toUpperCase() === 'VALUE' && !kind) kind = v.toUpperCase()
    else if (m[1].toUpperCase() === 'TZID' && !id) id = v
    else reject()
  }
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(f.value)
  if (!m) reject()
  const year = +m[1], month = +m[2], day = +m[3]
  const h = +(m[4] ?? 0), min = +(m[5] ?? 0), sec = +(m[6] ?? 0)
  const allDay = !m[4], suffix = m[7]?.toUpperCase()
  if (year < 1000 || year > 9998 || month < 1 || month > 12 || h > 23 || min > 59 || sec > 59 ||
      (kind && kind !== (allDay ? 'DATE' : 'DATE-TIME')) || (id && (allDay || suffix))) reject()
  const civil = Date.UTC(year, month - 1, day, h, min, sec)
  if (!day || new Date(civil).getUTCDate() !== day) reject()
  let zone = id ? tz.zone(id) : tz.display
  if (suffix === 'Z') zone = utc
  else if (suffix) {
    const hours = +suffix.slice(1, 3), minutes = +suffix.slice(-2)
    if (minutes > 59 || hours * 60 + minutes > 840) reject()
    const offset = (suffix[0] === '-' ? -1 : 1) * (hours * 60 + minutes) * 60_000
    zone = t => t + offset
  }
  const ms = resolve(civil, zone)
  return {civil, zone, ms, allDay, key: allDay ? 'D' + civil : 'T' + ms}
}

function duration(start: ReturnType<typeof date>, field: Field): number {
  const m = /^\+?P(?:(\d{1,4})W|(?:(\d{1,4})D)?(?:T(?:(\d{1,5})H)?(?:(\d{1,6})M)?(?:(\d{1,8})S)?)?)$/i.exec(field.value)
  if (field.params || !m || /T$/i.test(field.value) || (start.allDay && /T/i.test(field.value))) reject()
  const days = +(m[1] ?? 0) * 7 + +(m[2] ?? 0)
  const seconds = +(m[3] ?? 0) * 3600 + +(m[4] ?? 0) * 60 + +(m[5] ?? 0)
  if ((!days && !seconds) || days + seconds / 86400 > 3660) reject()
  return (days ? resolve(start.civil + days * DAY, start.zone) : start.ms) + seconds * 1000
}

type Copy = {entry: Entry; seq: number; stamp: number; cancelled: boolean}
function index(entries: Entry[], tz: Zones) {
  const groups = new Map<string, Map<string, Copy>>()
  const unsafe = new Set<string>(), ranges = new Set<string>()
  let skipped = 0
  for (const entry of entries) {
    const fields = entry.fields, uid = fields.get('UID')?.value
    if (!uid || uid.length > 512 || uid !== uid.trim()) { ++skipped; continue }
    try {
      const rid = fields.get('RECURRENCE-ID')
      if (rid && /;RANGE=/i.test(rid.params)) { ranges.add(uid); continue }
      const key = rid ? date(rid, tz).key : ''
      const seqText = fields.get('SEQUENCE')?.value ?? '0'
      if (!/^\d{1,10}$/.test(seqText) || +seqText > 2147483647) reject()
      let stamp = -Infinity
      for (const k of ['LAST-MODIFIED', 'DTSTAMP']) {
        const f = fields.get(k)
        if (!f) continue
        if (!/Z$/i.test(f.value)) reject()
        stamp = Math.max(stamp, date(f, tz).ms)
      }
      const status = fields.get('STATUS')?.value.toUpperCase()
      if (status !== undefined && !['CONFIRMED','TENTATIVE','CANCELLED','CANCELED'].includes(status)) reject()
      const cancelled = entry.cancelled || status === 'CANCELLED' || status === 'CANCELED'
      const group = groups.get(uid) ?? new Map<string, Copy>()
      const old = group.get(key), seq = +seqText
      if (!old || seq > old.seq || (seq === old.seq &&
          (stamp > old.stamp || (stamp === old.stamp && (cancelled || !old.cancelled))))) {
        group.set(key, {entry, seq, stamp, cancelled})
      }
      groups.set(uid, group)
    } catch (e) {
      if (!(e instanceof Invalid)) throw e
      unsafe.add(uid) // ambiguous identity/revision: never revive a stale appointment
    }
  }
  for (const uid of unsafe) groups.delete(uid)
  for (const uid of ranges) groups.delete(uid)
  return {groups, skipped: skipped + new Set([...unsafe,...ranges]).size, unsupportedRecurring: ranges.size}
}

function label(f?: Field): string {
  const s = f?.value ?? ''
  if (s.length > 1024 || /;ENCODING=/i.test(f?.params ?? '')) reject()
  const text = s.replace(/\\([nN\\,;])/g, (_, c) => /[nN]/.test(c) ? ' ' : c)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, '').replace(/\s+/g, ' ').trim()
  return [...text].slice(0, 120).join('') || '未命名日程'
}

export function previewCalendar(bytes: Uint8Array, options: CalendarOptions): CalendarPreview {
  if (!options || !Number.isSafeInteger(options.nowMs) || Math.abs(options.nowMs) > 8.64e15) reject()
  const limit = options.limit ?? 3
  if (!Number.isSafeInteger(limit) || limit < 1) reject()
  const tz = zones(options.timeZone)
  const result = index(parse(bytes), tz)
  const events: CalendarEvent[] = []
  for (const group of result.groups.values()) {
    if (group.get('')?.cancelled) continue
    for (const [key, {entry, cancelled}] of group) {
      if (cancelled) continue
      if (entry.repeating) { ++result.skipped; ++result.unsupportedRecurring; continue }
      try {
        if (entry.invalid) reject()
        const fields = entry.fields
        const start = date(fields.get('DTSTART'), tz)
        if (!key && group.has(start.key)) continue
        if (key && key.startsWith('D') !== start.allDay) reject()
        const end = fields.get('DTEND'), span = fields.get('DURATION')
        if (end && span) reject()
        let endMs = start.ms
        if (end) {
          const d = date(end, tz)
          if (d.allDay !== start.allDay || d.ms <= start.ms) reject()
          endMs = d.ms
        } else if (span) endMs = duration(start, span)
        else if (start.allDay) endMs = resolve(start.civil + DAY, start.zone)
        if (start.ms < options.nowMs && endMs <= options.nowMs) continue
        const local = new Date(tz.display(start.ms)).toISOString()
        events.push({title: label(fields.get('SUMMARY')), allDay: start.allDay,
          startMs: start.ms, endMs, localDate: local.slice(0,10),
          localTime: start.allDay ? null : local.slice(11,16)})
      } catch (e) {
        if (!(e instanceof Invalid)) throw e
        ++result.skipped
      }
    }
  }
  events.sort((a,b) => a.startMs - b.startMs)
  return {events: events.slice(0, Math.min(8,limit)),
    skipped: result.skipped, unsupportedRecurring: result.unsupportedRecurring}
}
