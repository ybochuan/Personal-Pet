import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8')
const app = read('App.vue')

test('each settings tab exposes a stable panel without remounting its contents', () => {
  for (const id of ['pet', 'today', 'theatre', 'privacy']) {
    const tag = app.match(new RegExp('<section[^>]*id="settings-panel-' + id + '"[^>]*>'))?.[0]
    assert.ok(tag, 'missing tab panel: ' + id)
    assert.ok(tag.includes('data-settings-panel="' + id + '"'), 'missing panel hook: ' + id)
    assert.ok(tag.includes("v-show=\"settingsSection==='" + id + "'\""), 'must not remount ' + id)
  }
})

test('settings owns its theme and top bar without changing desktop styles', () => {
  assert.match(app, /class="settings-header"/)
  assert.match(app, /<style src="\.\/settings-shell\.css"><\/style>/)
  const css = read('settings-shell.css')
  assert.match(css, /\.settings-shell\s*\{[^}]*#fbf7ef[^}]*#8a4b2a/i)
  assert.match(css, /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*\.settings-shell\s*\{[^}]*#202329[^}]*#f0b35c/i)
  assert.doesNotMatch(css, /#pet|\.compact|\.stage|@keyframes/)
})

test('the four settings labels remain visible alongside decorative icons', () => {
  const nav = read('SettingsNavigation.vue')
  for (const name of ['PawPrint', 'CalendarDays', 'Clapperboard', 'Shield']) assert.match(nav, new RegExp(name))
  assert.match(nav, /aria-hidden="true"/)
  assert.match(nav, /{{\s*item\.label\s*}}/)
})
