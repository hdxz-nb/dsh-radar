import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { apply, inject } from '../index.js'

assert.deepEqual(inject, ['commands', 'tools', 'workingDirectory'])

let command
let tool
let disposed = false

const ctx = {
  workingDirectory: { get: () => process.cwd() },
  commands: { register: definition => { command = definition; return () => {} } },
  tools: { register: definition => { tool = definition; return () => {} } },
  effect: callback => {
    const cleanup = callback()
    return { dispose: () => { cleanup(); disposed = true } }
  }
}

apply(ctx)
assert.ok(command && command.name === 'radar')
assert.ok(tool && tool.name === 'radar_recommend')

const result = command.handler({
  agent: { session: {} },
  rawInput: '',
  attachments: [],
  signal: new AbortController().signal
})
assert.equal(result.kind, 'success')
assert.match(result.text, /Detected stack:/)
assert.match(result.text, /dsh-radar/)
assert.equal(tool.output.render({}, { markdown: 'x' })[0].text, 'x')

const value = await tool.execute({ limit: 3, includeExperimental: false }, {
  agent: { session: {} },
  signal: new AbortController().signal
})
assert.equal(value.recommendations.length, 3)
assert.ok(existsSync(value.cardPath))
assert.match(readFileSync(value.cardPath, 'utf8'), /^<svg /)

ctx.effect(() => () => {}).dispose()
assert.equal(disposed, true)
console.log('probe ok: stack=' + value.stack.join(',') + ' card=' + value.cardPath)
