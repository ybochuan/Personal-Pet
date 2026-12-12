// Offline, one-way status values only. No sender gets to supply display text or actions.
const taskSources = ['codex', 'vscode', 'script']
const routes = [
  [['lanrag'], 'answer.ready', 'answer-ready', '回答已就绪。'],
  [taskSources, 'task.finished', 'task.finished', '任务已完成。'],
  [taskSources, 'task.failed', 'task.failed', '任务失败，请查看原应用。'],
  [['lanrag', 'codex', 'vscode'], 'attention.required', 'app-switch', '请回原应用查看。'],
].flatMap(([sources, event, cue, line]) => {
  const notice = Object.freeze({ cue, line })
  return sources.map(source => ({
    source, event, notice, frame: JSON.stringify({ v: 2, source, event }),
  }))
})

// Opt-in is checked on every call, not stored or derived from the frame.
export function encodeStatus(source, event, enabled = false) {
  if (enabled !== true) return null
  return routes.find(r => r.source === source && r.event === event)?.frame ?? null
}

export function encodeTaskResult(source, exitCode, enabled = false) {
  if (!Number.isSafeInteger(exitCode)) return null
  return encodeStatus(source, exitCode === 0 ? 'task.finished' : 'task.failed', enabled)
}

// The caller supplies a separately authorized source, never one extracted from the input.
// Recognize only the exact ASCII frames above. No last-key-wins JSON parsing or input echo.
export function mapStatus(frame, pairedSource, enabled = false) {
  if (enabled !== true || typeof frame !== 'string' || frame.length > 64) return null
  return routes.find(r => r.source === pairedSource && r.frame === frame)?.notice ?? null
}
