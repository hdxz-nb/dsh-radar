import assert from 'node:assert/strict'
import { existsSync, readFileSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, inject } from '../index.js'

assert.deepEqual(inject, ['commands', 'tools', 'workingDirectory'])

let command
let tool
let disposed = false
const ctx = {
  workingDirectory: { get: () => process.cwd() },
  commands: { register: definition => { command = definition; return () => {} } },
  tools: { register: definition => { tool = definition; return () => {} } },
  effect: callback => { const cleanup = callback(); return { dispose: () => { cleanup(); disposed = true } } }
}
apply(ctx)
assert.ok(command && command.name === 'radar')
assert.ok(tool && tool.name === 'radar_recommend')

const agent = { session: {} }
const signal = new AbortController().signal

// default call
const value = await tool.execute({ limit: 5 }, { agent, signal })
assert.equal(value.recommendations.length, 5)
assert.equal(value.language, 'en')
assert.match(value.markdown, /Detected stack/)
assert.match(value.text, /dsh plugin add|Search in the DSH plugin panel/)
assert.ok(existsSync(value.cardPath))
assert.match(readFileSync(value.cardPath, 'utf8'), /<title>DSH Radar<\/title>/)

// Chinese output
const zh = await tool.execute({ language: 'zh', limit: 3, card: false }, { agent, signal })
assert.equal(zh.language, 'zh')
assert.equal(zh.cardPath, '')
assert.match(zh.markdown, /识别的技术栈/)
assert.equal(zh.recommendations.length, 3)

// compact mode
const compact = await tool.execute({ compact: true, limit: 2, card: false }, { agent, signal })
assert.match(compact.markdown, /^Stack:/)
assert.doesNotMatch(compact.markdown, /\| # \|/)

// frontend stack detection from fixture with nested src and real dependencies
const fixture = new URL('./fixtures/frontend/', import.meta.url).pathname
const front = command.handler({ agent, rawInput: fixture, attachments: [], signal })
assert.equal(front.kind, 'success')
assert.match(front.text, /frontend/)
assert.match(front.text, /DeepSeek Design/)

// dedupe from profile patch
const previousProfile = process.env.DSH_PROFILE_DIR
process.env.DSH_PROFILE_DIR = new URL('./fixtures/profile/', import.meta.url).pathname
const deduped = await tool.execute({ limit: 10, card: false }, { agent, signal })
assert.doesNotMatch(deduped.markdown, /dsh-context/)
if (previousProfile === undefined) delete process.env.DSH_PROFILE_DIR
else process.env.DSH_PROFILE_DIR = previousProfile

// command flags
const flagged = command.handler({ agent, rawInput: '--lang zh --compact --no-card', attachments: [], signal })
assert.equal(flagged.kind, 'success')
assert.match(flagged.text, /^栈:/)

// an existing file path must not override the workspace root
const repoDir = new URL('../', import.meta.url).pathname
const filePath = new URL('../package.json', import.meta.url).pathname
const withDir = command.handler({ agent, rawInput: repoDir + ' --no-card', attachments: [], signal })
const withFile = command.handler({ agent, rawInput: filePath + ' --no-card', attachments: [], signal })
assert.equal(withDir.kind, 'success')
assert.equal(withFile.kind, 'success')
assert.equal(withFile.text, withDir.text)
assert.match(withFile.text, /node/)

ctx.effect(() => () => {}).dispose()
assert.equal(disposed, true)
console.log('probe ok: all checks passed')
