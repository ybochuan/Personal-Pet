import {test} from 'node:test'
import {strict as a} from 'node:assert'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const ui=read('src/App.vue'),main=read('src-tauri/src/main.rs')
test('native-only switch uses no persistent opt-in, and only one scheduler exists',()=>{
 a.match(ui,/v-if="native"[^>]*class="focus-controls context-controls"/)
 a.match(ui,/id="app-context"/)
 a.equal(ui.match(/['"]context_cue['"]/g)?.length,1)
 a.doesNotMatch(ui,/localStorage\.setItem\([^\n]*(appContext|contextEnabled)/i)
 a.match(main,/window\.label\(\)\s*!=\s*"settings"/)
 a.match(main,/window\.label\(\)\s*!=\s*"main"/)
})
test('no generic inventory, title, clipboard, key hooks or recorder in the foreground adapter',()=>{
 const s=read('src-tauri/src/foreground.rs')
 a.match(s,/GetForegroundWindow/)
 a.match(s,/PROCESS_QUERY_LIMITED_INFORMATION/)
 a.doesNotMatch(s,/PROCESS_ALL_ACCESS|GetWindowText|EnumWindows|Toolhelp32|EnumProcesses|CommandLine|Clipboard|ReadProcessMemory|SetWindowsHook|GetAsyncKeyState|print!|println!|dbg!|std::fs|tauri::|log::/)
})

test('settings restores opt-in without an event listener grant',()=>{
  a.match(ui,/if\(!panel\.value\)contextListen=await listen/)
  a.match(ui,/acceptContext\(await invoke<boolean>\('context_enabled'\)\)/)
  a.deepEqual(JSON.parse(read('src-tauri/capabilities/main.json')).windows,['main'])
})
