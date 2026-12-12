import { makeEvent } from './event-v1.mjs'

const demos = new Map([['https://example.com', 'docs'], ['https://example.org', 'code']])
const labels = new Map([['site-changed', 'ON'], ['click', 'TAP'], ['copy', 'COPY'], ['paste', 'PST']])

chrome.action.onClicked.addListener(async tab => {
  if (!tab.active || tab.incognito !== false || !Number.isInteger(tab.id)) return
  try {
    const enabled = await chrome.tabs.sendMessage(tab.id, 'toggle', { frameId: 0 })
    if (!enabled) await chrome.action.setBadgeText({tabId: tab.id, text: ''})
  } catch { /* Unsupported site or tab already closed. No retry. */ }
})

chrome.runtime.onMessage.addListener((event, sender) => {
  const tab = sender.tab
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !tab?.active ||
      tab.incognito !== false || !Number.isInteger(tab.id) || !labels.has(event)) return
  const category = demos.get(sender.origin)
  if (!category) return
  const msg = makeEvent('browser', event, category)
  // Verification endpoint: the only output is an on-tab badge.
  void chrome.action.setBadgeText({tabId: tab.id, text: labels.get(msg.event)}).catch(() => {})
})
