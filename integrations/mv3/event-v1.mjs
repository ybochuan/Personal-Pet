// Shared by the offline harness and the verify-only MV3 worker. No I/O.
const scopes = new Map([
  ['browser', ['site-changed', 'click', 'copy', 'paste']],
  ['lanrag', ['file-opened', 'answer-ready']],
  ['script', ['file-opened', 'task.finished']],
  ['vscode', ['task.finished']],
])
const categories = ['code', 'docs', 'pdf', 'word', 'text', 'general']
const fields = ['v', 'source', 'event', 'category', 'at', 'outcome']

function validTime(at) {
  if (typeof at !== 'string' || !/^[0-9]{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(at)) return false
  const seconds = at.slice(0, 19)
  const d = new Date(seconds + 'Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 19) === seconds
}

export function validateEvent(msg) {
  if (!msg || typeof msg !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(msg))) return false
  for (const k of Reflect.ownKeys(msg)) {
    const desc = Object.getOwnPropertyDescriptor(msg, k)
    if (!fields.includes(k) || !desc.enumerable || !Object.hasOwn(desc, 'value')) return false
  }
  if (!fields.slice(0, 5).every(k => Object.hasOwn(msg, k))) return false
  return msg.v === 1 && scopes.get(msg.source)?.includes(msg.event) === true &&
    categories.includes(msg.category) && validTime(msg.at) &&
    (!Object.hasOwn(msg, 'outcome') || (msg.event === 'task.finished' && ['success', 'failed'].includes(msg.outcome)))
}

export function makeEvent(source, event, category, outcome) {
  const msg = { v: 1, source, event, category, at: new Date().toISOString() }
  if (outcome !== undefined) msg.outcome = outcome
  if (!validateEvent(msg)) throw new TypeError('Invalid v1 event')
  return Object.freeze(msg)
}

// One UTF-8 frame after removing the transport delimiter. Never echo rejected input.
// Counting member tokens before accepting a flat, primitive-only object prevents
// JSON.parse's last-key-wins behavior (including escaped duplicate keys).
export function parseFrame(text) {
  if (typeof text === 'string' && text.length <= 512 && !/[\r\n]/.test(text) &&
      new TextEncoder().encode(text).byteLength <= 512) {
    try {
      const msg = JSON.parse(text)
      if (validateEvent(msg) && text.match(/"(?:[^"\\]|\\.)*"\s*:/g)?.length === Object.keys(msg).length) return Object.freeze(msg)
    } catch { /* Invalid JSON. Reject without disclosing payloads. */ }
  }
  throw new TypeError('Invalid v1 frame')
}
