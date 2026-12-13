import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src-tauri/src/main.rs', import.meta.url), 'utf8')

// This checks Tauri menu registration, not Windows rendering or click delivery.
test('native tray keeps all six actions in three groups with a dedicated recovery entry', () => {
  const items = new Map(Array.from(source.matchAll(/let\s+(\w+)\s*=\s*(MenuItem|CheckMenuItem)::with_id\(\s*app,\s*"([^"]+)",\s*"([^"]+)"/g), ([, binding, kind, id, label]) => [binding, {kind, id, label}]))
  const separators = new Set(Array.from(source.matchAll(/let\s+(\w+)\s*=\s*PredefinedMenuItem::separator\(app\)/g), ([, binding]) => binding))
  const registered = source.match(/let menu\s*=\s*Menu::with_items\(\s*app,\s*&\[([^\]]+)\]/)
  assert.ok(registered, 'native tray menu must register its visible entries')
  const layout = Array.from(registered[1].matchAll(/&(\w+)/g), ([, binding]) => separators.has(binding) ? 'separator' : items.get(binding))
  assert.deepEqual(layout, [
    {kind: 'MenuItem', id: 'settings', label: '打开设置'},
    {kind: 'MenuItem', id: 'show', label: '显示桌宠'},
    {kind: 'MenuItem', id: 'hide', label: '隐藏桌宠'},
    'separator',
    {kind: 'MenuItem', id: 'restore-interaction', label: '显示并恢复互动'},
    {kind: 'CheckMenuItem', id: 'mouse-passthrough', label: '鼠标穿透'},
    'separator',
    {kind: 'MenuItem', id: 'exit', label: '退出 Personal Pet'},
  ])
})
