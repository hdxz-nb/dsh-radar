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
const poetryRoot = stackRoot({
  'pyproject.toml': '[tool.poetry]\nname = "myapp"\n[tool.poetry.dependencies]\npython = "^3.10"\nfastapi = "^0.100"\npandas = {version = "^2.0", extras = ["excel"]}\n'
})
const pep621Root = stackRoot({
  'pyproject.toml': '[project]\nname = "demo"\ndependencies = [\n  "django>=4.0",\n  "scikit-learn~=1.4"\n]\n'
})
const setupRoot = stackRoot({
  'setup.py': 'from setuptools import setup\nsetup(name="x", install_requires=["Flask>=3.0", "pytest"])\n'
})
const goRoot = stackRoot({
  'go.mod': 'module example.com/app\ngo 1.22\nrequire (\n  github.com/gin-gonic/gin v1.9.0\n  github.com/spf13/cobra v1.8.0\n)\n',
  'main.go': 'package main\n'
})
const rsRoot = stackRoot({
  'Cargo.toml': '[package]\nname = "app"\n[dependencies.axum]\nversion = "0.7"\n[dependencies]\nratatui = "0.29"\nserde = { version = "1", features = ["derive"] }\n',
  'src/main.rs': 'fn main() {}\n'
})
const pkgRoot = stackRoot({
  'package.json': JSON.stringify({ optionalDependencies: { '@nestjs/core': '^10' }, devDependencies: { vitest: '^1' } })
})
probeRoot = pyRoot
const py = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.deepEqual(py.dependencies, ['fastapi', 'pandas', 'pytest'])
assert.match(py.markdown, /Detected dependencies: fastapi, pandas, pytest/)
assert.ok(py.stack.includes('python-web'))
assert.ok(py.stack.includes('data'))
assert.ok(py.stack.includes('test'))
assert.equal(py.recommendations[0].name, 'DSH Python Env')
const pyCard = await tool.execute({ limit: 5 }, { agent, signal })
assert.match(readFileSync(pyCard.cardPath, 'utf8'), /deps: fastapi, pandas/)
probeRoot = poetryRoot
const poetry = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.deepEqual(poetry.dependencies, ['fastapi', 'pandas'])
assert.ok(poetry.stack.includes('python-web') && poetry.stack.includes('data'))
probeRoot = pep621Root
const pep621 = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.deepEqual(pep621.dependencies, ['django', 'scikit-learn'])
assert.ok(pep621.stack.includes('data'))
probeRoot = setupRoot
const setup = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.deepEqual(setup.dependencies, ['flask', 'pytest'])
assert.ok(setup.stack.includes('test'))
probeRoot = goRoot
const go = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.deepEqual(go.dependencies, ['cobra', 'gin'])
assert.ok(go.stack.includes('go'))
assert.equal(go.recommendations[0].name, 'DSH OpenCode Go')
probeRoot = rsRoot
const rs = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.deepEqual(rs.dependencies, ['axum', 'ratatui', 'serde'])
assert.ok(rs.stack.includes('terminal'))
probeRoot = pkgRoot
const pkg = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.deepEqual(pkg.dependencies, ['@nestjs/core', 'vitest'])
assert.ok(pkg.stack.includes('test'))
assert.ok(rs.recommendations.slice(0, 3).some(x => ['Martty', 'DSH Bash Native'].includes(x.name)))
assert.notEqual(rs.recommendations[0].name, py.recommendations[0].name)
assert.notEqual(go.recommendations[0].name, py.recommendations[0].name)
probeRoot = process.cwd()

// explainability: tag evidence, match signals, verifiedAt, filter summary
probeRoot = pyRoot
const explained = await tool.execute({ limit: 5, language: 'zh', explain: true, card: false }, { agent, signal })
assert.match(explained.markdown, /匹配信号/)
assert.match(explained.markdown, /核验于 2026-12-26/)
assert.match(explained.markdown, /筛选明细/)
assert.ok(explained.evidence.python.some(x => x.includes('requirements.txt')))
assert.equal(explained.recommendations[0].name, 'DSH Python Env')
assert.ok(explained.recommendations[0].matchedTags.includes('python'))
assert.ok(explained.recommendations[0].matchedDeps.includes('fastapi'))
assert.ok(explained.recommendations[0].signals.includes('file:requirements.txt'))
assert.ok(explained.recommendations[0].verifiedAt)
assert.ok(explained.excluded.installed.length > 0)
assert.ok(explained.installCommands.length === 5)

// structured JSON output via tool and command
const asJson = await tool.execute({ limit: 2, explain: true, format: 'json', card: false }, { agent, signal })
assert.equal(asJson.format, 'json')
const parsed = JSON.parse(asJson.json)
assert.deepEqual(parsed.stack, asJson.stack)
assert.equal(parsed.recommendations.length, 2)
assert.ok(parsed.evidence.python)
assert.equal(parsed.installCommands.length, 2)
const cmdJson = command.handler({ agent, rawInput: '--limit 2 --format json --no-card', attachments: [], signal })
assert.equal(cmdJson.kind, 'success')
assert.equal(JSON.parse(cmdJson.text).recommendations.length, 2)
const cmdExplain = command.handler({ agent, rawInput: '--lang zh --explain --no-card', attachments: [], signal })
assert.equal(cmdExplain.kind, 'success')
assert.match(cmdExplain.text, /匹配信号/)
const repoDir2 = new URL('../', import.meta.url).pathname
const pathText = command.handler({ agent, rawInput: repoDir2 + ' --format text --no-card', attachments: [], signal })
assert.equal(pathText.kind, 'success')
assert.match(pathText.text, /^Stack:/)

// SVG background scales with card height
const svgRectHeight = Number(/<rect width="640" height="(\d+)"/.exec(svg)[1])
assert.equal(svgRectHeight, height)

// catalog freshness metadata
assert.ok(catalog.filter(x => x.verified).every(x => /^\d{4}-\d{2}-\d{2}$/.test(x.verifiedAt)))

ctx.effect(() => () => {}).dispose()
assert.equal(disposed, true)
console.log('probe ok: all checks passed')
