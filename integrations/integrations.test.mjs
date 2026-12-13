import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'

const here = fileURLToPath(new URL('.', import.meta.url))
const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
const run = (...args) => spawnSync(process.execPath, ['emit.mjs', ...args], { cwd: here, encoding: 'utf8' })
const base = { v: 1, source: 'browser', event: 'copy', category: 'docs', at: '2024-02-29T16:12:55Z' }
const contract = () => import('./mv3/event-v1.mjs')

test('CLI produces one JSON line, no transport, and no raw arguments in error text', () => {
  const result = run('lanrag', 'answer-ready', 'docs')
  assert.equal(result.status, 0)
  assert.equal(result.stderr, '')
  assert.equal(result.stdout.split('\n').length, 2)
  const msg = JSON.parse(result.stdout)
  assert.deepEqual(msg, { ...base, source: 'lanrag', event: 'answer-ready', at: msg.at })
  assert.equal(new Date(msg.at).toISOString(), msg.at)
  for (const args of [['lanrag', 'answer-ready', 'https://secret.test/'],
                      ['browser', 'copy', 'text', 'success'],
                      ['vscode', 'task.finished', 'code', 'failed', 'secret'], []]) {
    const rejected = run(...args)
    assert.equal(rejected.status, 2)
    assert.equal(rejected.stdout, '')
    assert.doesNotMatch(rejected.stderr, /secret/)
  }
})

test('all source/event combinations and task-only outcomes are enforced', async () => {
  const { validateEvent } = await contract()
  const allowed = {
    browser: ['site-changed', 'click', 'copy', 'paste'],
    lanrag: ['file-opened', 'answer-ready'],
    script: ['file-opened', 'task.finished'],
    vscode: ['task.finished'],
  }
  for (const [source, events] of Object.entries(allowed)) {
    for (const event of new Set(Object.values(allowed).flat())) {
      for (const outcome of [undefined, 'success', 'failed', 'unknown']) {
        const m = { ...base, source, event }
        if (outcome !== undefined) m.outcome = outcome
        const ok = events.includes(event) && (!outcome || (event === 'task.finished' && outcome !== 'unknown'))
        assert.equal(validateEvent(m), ok, JSON.stringify(m))
      }
    }
  }
})

test('strict shape: rejects new versions, arbitrary fields, untrusted object properties and invalid UTC dates', async () => {
  const { validateEvent } = await contract()
  for (const key of Object.keys(base)) {
    const m = { ...base }; delete m[key]; assert.equal(validateEvent(m), false)
  }
  for (const raw of [null, [], false, 'v1', ...[
    { v: '1' }, { v: 2 }, { v: true }, { event: 'constructor' }, { category: 'private' },
    { source: '__proto__' }, { source: ['browser'] }, { outcome: undefined },
    { url: 'private' }, { text: 'private' }, { command: 'unused' }, { [Symbol()]: 1 },
    ...['2026-02-29T00:00:00Z','2024-04-31T02:01:49Z','2024-03-02T24:00:00Z',
        '2024-03-02T14:59:57+08:00', 'now', '2026-01-01', base.at + '\n'].map(at => ({at})),
  ].map(patch => ({ ...base, ...patch }))]) assert.equal(validateEvent(raw), false)
  const withGetter = Object.defineProperty({ ...base }, 'source', { get: () => assert.fail('getter invoked') })
  assert.equal(validateEvent(withGetter), false)
  for (const category of ['code', 'docs', 'pdf', 'word', 'text', 'general'])
    assert.equal(validateEvent({ ...base, category, at: '2024-02-29T01:02:03.123456789Z' }), true)
})

test('a frame may have reordered keys, not multiline JSON, extra data, duplicates or oversized input', async () => {
  const { parseFrame } = await contract()
  const frame = JSON.stringify(base)
  assert.deepEqual(parseFrame(frame), base)
  assert.deepEqual(parseFrame('  ' + JSON.stringify({ source: base.source, ...base })), base)
  for (const raw of ['{', frame + frame, frame + '\n', ' '.repeat(512) + frame,
    '{"v":2,' + frame.slice(1), '{"\\u0076":2,' + frame.slice(1),
    '{"title":"private",' + frame.slice(1)]) assert.throws(() => parseFrame(raw))
})

test('LanRAG, scripts and VS Code use typed signals only; unknown exit status is not failure', async () => {
  const { lanrag, scriptTask, watchVSCodeTasks } = await import('./adapters.mjs')
  const { validateEvent } = await contract()
  assert.equal(lanrag('file-opened', 'pdf').category, 'pdf')
  assert.throws(() => lanrag('copy', 'docs'))
  assert.throws(() => scriptTask('0'))
  assert.equal(scriptTask(0).outcome, 'success')
  assert.equal(scriptTask(1).outcome, 'failed')
  const out = []
  let onEnd
  const disposable = {dispose() { onEnd = null }}
  assert.equal(watchVSCodeTasks({ onDidEndTaskProcess(fn) { onEnd = fn; return disposable } },
    signal => out.push(signal)), disposable)
  for (const exitCode of [undefined, 0, 22]) onEnd({ exitCode, get execution() { assert.fail('read execution') } })
  assert.deepEqual(out.map(e => e.outcome), [undefined, 'success', 'failed'])
  assert.ok(out.every(e => e.source === 'vscode' && validateEvent(e)))
  disposable.dispose()
  assert.equal(onEnd, null)
})

test('all bundled JSON examples pass the runtime contract', async () => {
  const { parseFrame } = await contract()
  const samples = read('samples.ndjson').trim().split(/\r?\n/).map(parseFrame)
  assert.equal(new Set(samples.map(s => s.event)).size, 7)
  assert.equal(new Set(samples.map(s => s.source)).size, 4)
})

test('MV3 manifest is verify-only, fixed to two demo hosts, top frames, no global or private-window access', () => {
  const m = JSON.parse(read('mv3/manifest.json'))
  assert.equal(m.manifest_version, 3)
  assert.equal(m.incognito, 'not_allowed')
  assert.deepEqual(m.permissions ?? [], [])
  assert.deepEqual(m.host_permissions ?? [], [])
  assert.equal(m.content_scripts.length, 1)
  assert.deepEqual(m.content_scripts[0].matches, ['https://example.com/*', 'https://example.org/*'])
  assert.equal(m.content_scripts[0].all_frames, false)
  assert.doesNotMatch(read('mv3/page.js') + read('mv3/worker.mjs'),
      /clipboardData|getSelection|console\.|postMessage|fetch\(|sendNativeMessage|XMLHttpRequest|WebSocket|\.href|\.title|\.value\b/)
})

test('MV3 page listeners need opt-in and exclude synthetic, hidden and sensitive events, then stop', () => {
  const out = [], listeners = new Map()
  let onMessage, t = 10000
  const document = { visibilityState: 'visible', hasFocus: () => true,
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: type => listeners.delete(type) }
  const runtime = { id: 'demo', onMessage: { addListener: fn => { onMessage = fn }},
    sendMessage: async msg => { out.push(msg) } }
  const window = { addEventListener: () => {} }
  runInNewContext(read('mv3/page.js'), { document, chrome: {runtime}, window, location: {origin: 'https://example.com'},
    performance: {now: () => t} })
  assert.equal(listeners.size, 0)
  const toggle = () => onMessage('toggle', {id: 'demo'}, () => {})
  toggle()
  const event = { type: 'copy', isTrusted: true, composedPath: () => [], get clipboardData() { assert.fail('read clipboard') } }
  listeners.get('copy')(event)
  listeners.get('copy')(event)
  t += 5000
  listeners.get('copy')({ ...Object.create(event), isTrusted: false })
  listeners.get('paste')({ type: 'paste', isTrusted: true, composedPath: () => [{matches: () => true}] })
  document.visibilityState = 'hidden'
  listeners.get('click')({type: 'click', isTrusted: true, composedPath: () => []})
  assert.deepEqual(out, ['site-changed', 'copy'])
  toggle()
  assert.equal(listeners.size, 0)
})

test('MV3 badge worker checks exact origin, tab, frame, sender and event instead of trusting the page', async () => {
  const badges = []
  let onMessage
  globalThis.chrome = {
    action: {onClicked:{ addListener: () => {} }, setBadgeText: async value => { badges.push(value) }},
    runtime: { id: 'demo', onMessage: { addListener: fn => { onMessage = fn } } },
  }
  try {
    await import('./mv3/worker.mjs')
    const sender = {id:'demo', frameId:0, origin:'https://example.com', tab:{active:true, incognito:false, id:9}}
    for (const patch of [
      {origin:'https://example.com.invalid'}, {origin:'https://example.com:8443'}, {id:'other'}, {frameId:1},
      {tab:{...sender.tab, incognito:true}}, {tab:{...sender.tab, active:false}}, {tab:undefined}
    ]) onMessage('copy', { ...sender, ...patch })
    onMessage('answer-ready', sender)
    onMessage({type:'copy'}, sender)
    onMessage('copy', sender)
    assert.deepEqual(badges, [{tabId:9, text:'COPY'}])
  } finally { delete globalThis.chrome }
})
