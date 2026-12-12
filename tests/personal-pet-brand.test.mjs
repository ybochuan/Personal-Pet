import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const read = name => readFileSync(new URL('../'+name, import.meta.url), 'utf8')
test('Personal Pet is the only visible brand, not a new profile or protocol', () => {
  const config = JSON.parse(read('src-tauri/tauri.conf.json'))
  assert.equal(config.productName, 'Personal Pet')
  assert.equal(config.app.windows[0].title, 'Personal Pet')
  assert.equal(config.identifier, 'app.lancompanion.beta3preview')
  assert.match(read('index.html'), /<title>Personal Pet<\/title>/)
  assert.match(read('src/App.vue'), /<b>Personal Pet<\/b>/)
  const rust = read('src-tauri/src/main.rs')
  for (const name of ['显示 Personal Pet', '退出 Personal Pet', 'Personal Pet · 设置与演示', '.tooltip("Personal Pet")']) assert.ok(rust.includes(name))
  for (const file of ['src/App.vue','src/TodayLocalPanel.vue','src-tauri/src/main.rs','src-tauri/tauri.conf.json','index.html','integrations/mv3/manifest.json','integrations/event-v1.schema.json']) {
    assert.doesNotMatch(read(file), /岚伴|LanCompanion|Personal Pet · Personal Pet/, file)
  }
  assert.equal(JSON.parse(read('package.json')).name, 'lancompanion')
})
test("Win32 metadata and source icon remain reproducible", () => {
  const config = JSON.parse(read("src-tauri/tauri.conf.json"))
  assert.equal(config.bundle.publisher,"Personal Pet")
  assert.ok(read("app-icon.svg").includes("Personal Pet"))
  assert.ok(JSON.parse(read("package.json")).scripts["predesktop:build"].includes("icons"))
})
