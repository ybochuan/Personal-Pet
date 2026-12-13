import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'

const app = readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')
test('settings panel transition is post-render and cleans up on tab or window changes', () => {
  assert.match(app, /watch\(\[panel,settingsSection\],\(\[open,section\],_,onCleanup\)=>\{/)
  assert.match(app, /if\(!open\)return/)
  assert.match(app, /onCleanup\(animateSettingsPanel\(document\.getElementById\('settings-panel-'\+section\)\)\)/)
  assert.match(app, /flush:'post'/)
})
