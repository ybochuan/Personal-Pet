// Isolated top-frame script. Explicit toolbar click arms this document only.
(() => {
  if (!['https://example.com', 'https://example.org'].includes(location.origin)) return
  const types = ['click', 'copy', 'paste']
  const last = new Map()
  let enabled = false

  function stop() {
    enabled = false
    for (const type of types) document.removeEventListener(type, signal, true)
    last.clear()
  }

  async function send(type) {
    try { await chrome.runtime.sendMessage(type) }
    catch { stop() } // extension removed/reloaded
  }

  function signal(e) {
    if (!enabled || !e.isTrusted || !types.includes(e.type) ||
        document.visibilityState !== 'visible' || !document.hasFocus()) return
    const sensitive = 'input[type=password], [autocomplete*=password], [autocomplete*=one-time-code], [autocomplete*=cc-], [data-private]'
    if (e.composedPath().some(node => node.matches?.(sensitive))) return
    const now = performance.now()
    if (now - (last.get(e.type) ?? -Infinity) < 750) return
    last.set(e.type, now)
    void send(e.type)
  }

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message !== 'toggle' || sender.id !== chrome.runtime.id || sender.tab) return
    if (enabled) stop()
    else {
      enabled = true
      for (const type of types) document.addEventListener(type, signal, {capture:true, passive:true})
      void send('site-changed')
    }
    respond(enabled)
  })
  window.addEventListener('pagehide', stop)
})()
