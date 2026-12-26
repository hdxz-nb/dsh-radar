import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, inject } from '../index.js'

assert.deepEqual(inject, ['commands', 'tools', 'workingDirectory'])

let command
let tool
let disposed = false
let probeRoot = process.cwd()
const ctx = {
  workingDirectory: { get: () => probeRoot },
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

// default pool: verified + low risk only; explicit opt-in widens it
const catalog = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'))
const safeNames = new Set(catalog.filter(x => x.verified && x.risk === 'low').map(x => x.name))
const defaultFive = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(defaultFive.recommendations.every(x => safeNames.has(x.name)))
const widened = await tool.execute({ limit: 10, includeUnverified: true, card: false }, { agent, signal })
assert.ok(widened.recommendations.some(x => !safeNames.has(x.name)))

// category diversity caps
const categoryOf = name => catalog.find(x => x.name === name).category
const cat5 = defaultFive.recommendations.map(x => categoryOf(x.name))
assert.ok(cat5.every(cat => cat5.filter(c => c === cat).length <= 2))
const three = await tool.execute({ limit: 3, card: false }, { agent, signal })
assert.equal(new Set(three.recommendations.map(x => categoryOf(x.name))).size, 3)

// command flags and dynamic SVG height
const cmdFlags = command.handler({ agent, rawInput: '--limit 3 --experimental --unverified --no-card --lang zh', attachments: [], signal })
assert.equal(cmdFlags.kind, 'success')
assert.equal(cmdFlags.text.split('\n').filter(l => /^\| \d+ \|/.test(l)).length, 3)
const ten = await tool.execute({ limit: 10 }, { agent, signal })
const svg = readFileSync(ten.cardPath, 'utf8')
const height = Number(/height="(\d+)"/.exec(svg)[1])
assert.ok(height >= 150 + 10 * 42)
assert.match(svg, new RegExp('y="' + (height - 12) + '"'))

// dependency parsing drives distinct recommendations per stack
const stackRoot = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-stack-'))
  for (const [name, content] of Object.entries(files)) {
    const target = join(dir, name)
    const parent = target.slice(0, target.lastIndexOf('/'))
    if (parent !== dir) mkdirSync(parent, { recursive: true })
    writeFileSync(target, content)
  }
  return dir
}
const pyRoot = stackRoot({
  'requirements.txt': 'fastapi>=0.100\npandas==2.2\npytest\n',
  'app.py': 'print(1)\n'
})
const goRoot = stackRoot({
  'go.mod': 'module example.com/app\ngo 1.22\nrequire github.com/gin-gonic/gin v1.9.0\n',
  'main.go': 'package main\n'
})
const rsRoot = stackRoot({
  'Cargo.toml': '[package]\nname = "app"\n[dependencies]\nratatui = "0.29"\n',
  'src/main.rs': 'fn main() {}\n'
})
probeRoot = pyRoot
const py = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(py.stack.includes('python-web'))
assert.ok(py.stack.includes('data'))
assert.ok(py.stack.includes('test'))
assert.equal(py.recommendations[0].name, 'DSH Python Env')
probeRoot = goRoot
const go = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(go.stack.includes('go'))
assert.equal(go.recommendations[0].name, 'DSH OpenCode Go')
probeRoot = rsRoot
const rs = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(rs.stack.includes('terminal'))
assert.ok(rs.recommendations.slice(0, 3).some(x => ['Martty', 'DSH Bash Native'].includes(x.name)))
assert.notEqual(rs.recommendations[0].name, py.recommendations[0].name)
assert.notEqual(go.recommendations[0].name, py.recommendations[0].name)
probeRoot = process.cwd()

ctx.effect(() => () => {}).dispose()
assert.equal(disposed, true)
console.log('probe ok: all checks passed')
