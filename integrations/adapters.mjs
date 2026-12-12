// In-process callbacks only. Map a semantic application event to an inert signal.
import { makeEvent } from './mv3/event-v1.mjs'
export { makeEvent, parseFrame, validateEvent } from './mv3/event-v1.mjs'

export const lanrag = (event, category = 'docs') => makeEvent('lanrag', event, category)

function task(source, exitCode, category) {
  if (exitCode !== undefined && !Number.isSafeInteger(exitCode)) throw new TypeError('Invalid exit status')
  const outcome = exitCode === undefined ? undefined : exitCode === 0 ? 'success' : 'failed'
  return makeEvent(source, 'task.finished', category, outcome)
}

export const scriptTask = (exitCode, category = 'general') => task('script', exitCode, category)

// Call only after opt-in; register the returned Disposable with context.subscriptions.
export function watchVSCodeTasks(tasks, publish) {
  return tasks.onDidEndTaskProcess(({ exitCode }) => publish(task('vscode', exitCode, 'code')))
}
