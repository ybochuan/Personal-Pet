import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { demoEventPlans } from '../src/kuro-motion.ts'
import { parseFrame as parseV1 } from '../integrations/adapters.mjs'
import { encodeStatus, encodeTaskResult, mapStatus } from '../integrations/local-status-v2.mjs'

const fixtures = readFileSync(new URL('../integrations/local-status-v2.ndjson', import.meta.url), 'utf8')
  .trim().split(/\r?\n/)
const answer = '{"v":2,"source":"lanrag","event":"answer.ready"}'
const failed = '{"v":2,"source":"script","event":"task.failed"}'
const done = '{"v":2,"source":"script","event":"task.finished"}'

test('v2: opt-in is explicit at both ends; disabling it drops even previously valid frames', () => {
  assert.equal(encodeStatus('lanrag', 'answer.ready', true), answer)
  assert.equal(mapStatus(answer, 'lanrag', true)?.cue, 'answer-ready')
  for (const enabled of [undefined, false, null, 1, 'true', {}, new Boolean(true)]) {
    assert.equal(encodeStatus('lanrag', 'answer.ready', enabled), null)
    assert.equal(encodeTaskResult('script', 0, enabled), null)
    assert.equal(mapStatus(answer, 'lanrag', enabled), null)
  }
})

test('v2: only the ten documented frames produce immutable, existing cues and fixed local copy', () => {
  const cues = {
    'answer.ready': 'answer-ready', 'task.finished': 'task.finished',
    'task.failed': 'task.failed', 'attention.required': 'app-switch',
  }
  assert.equal(new Set(fixtures).size, 10)
  for (const frame of fixtures) {
    const { source, event } = JSON.parse(frame)
    assert.ok(Buffer.byteLength(frame) <= 64)
    assert.equal(encodeStatus(source, event, true), frame)
    const notice = mapStatus(frame, source, true)
    assert.deepEqual(Object.keys(notice).sort(), ['cue', 'line'])
    assert.equal(notice.cue, cues[event])
    assert.ok(Object.hasOwn(demoEventPlans, notice.cue))
    assert.ok(Object.isFrozen(notice))
    assert.ok(typeof notice.line === 'string' && notice.line.length > 0 && notice.line.length <= 24)
    if (event === 'attention.required') assert.equal(notice.line, '请回原应用查看。')
    assert.throws(() => parseV1(frame))
  }
})

test('v2: unpaired sources, illegal combinations and unknown events cannot produce any notice', () => {
  for (const source of [undefined, 'browser', 'constructor', 'LanRAG', 'codex', 'script', 'vscode']) {
    assert.equal(mapStatus(answer, source, true), null)
    assert.equal(encodeStatus(source, 'answer.ready', true), null)
  }
  for (const [source, event] of [
    ['lanrag', 'task.failed'], ['lanrag', 'task.finished'], ['script', 'attention.required'],
    ['codex', 'answer-ready'], ['codex', 'task.running'], ['vscode', 'finished'],
    ['lanrag', 'answer.ready\n'], ['browser', 'attention.required'], ['script', 'task.run'],
  ]) {
    assert.equal(encodeStatus(source, event, true), null)
    assert.equal(mapStatus(JSON.stringify({ v: 2, source, event }), source, true), null)
  }
  assert.equal(mapStatus(failed, 'codex', true), null)
})

test('v2: only a known numeric task result maps to success or failure; never send the exit code', () => {
  assert.equal(encodeTaskResult('script', 0, true), done)
  for (const code of [1, -1, 42]) assert.equal(encodeTaskResult('script', code, true), failed)
  for (const code of [undefined, null, '', '0', false, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(encodeTaskResult('script', code, true), null)
  assert.equal(encodeTaskResult('lanrag', 0, true), null)
})

test('v2: no noncanonical frames, duplicate keys, content, arbitrary metadata or v1 downgrade', () => {
  const extra = ['title', 'path', 'text', 'url', 'token', 'document', 'command', 'at', 'id', 'category', 'outcome', 'optIn']
    .map(key => answer.slice(0, -1) + ',"' + key + '":"x"}')
  for (const frame of [
    ...extra, '', '{', answer + '\n', ' ' + answer, answer + answer, 'x'.repeat(100000),
    answer.replace('2', '1'), answer.replace('2', '"2"'), answer.replace('2', '2.0'),
    answer.replace('2', '3'), answer.replace('2', 'true'), answer.replace('answer.ready', 'answer-ready'),
    '{"v":1,' + answer.slice(1), '{"\\u0076":2,' + answer.slice(1),
    '{"source":"lanrag","event":"answer.ready","v":2}', '{"v":2,"source":"lanrag"}',
    '{"v":1,"source":"lanrag","event":"answer-ready","category":"docs","at":"2026-01-01T00:00:00Z"}',
  ]) assert.equal(mapStatus(frame, 'lanrag', true), null)
})

test('v2: foreign objects are neither inspected nor coerced into trusted strings', () => {
  const trap = new Proxy({}, { get() { assert.fail('read untrusted property') } })
  for (const value of [trap, null, ['lanrag'], new String('lanrag')]) {
    assert.equal(encodeStatus(value, 'answer.ready', true), null)
    assert.equal(encodeStatus('lanrag', value, true), null)
    assert.equal(mapStatus(value, 'lanrag', true), null)
    assert.equal(mapStatus(answer, value, true), null)
    assert.equal(encodeTaskResult('script', value, true), null)
  }
})
