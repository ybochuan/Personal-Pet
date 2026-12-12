#!/usr/bin/env node
import { makeEvent } from './adapters.mjs'

const args = process.argv.slice(2)
try {
  if (args.length < 3 || args.length > 4) throw new TypeError()
  const event = makeEvent(...args)
  process.stdout.write(JSON.stringify(event) + '\n')
} catch {
  process.stderr.write('Usage: node emit.mjs SOURCE EVENT CATEGORY [success|failed]\n')
  process.exitCode = 2
}
