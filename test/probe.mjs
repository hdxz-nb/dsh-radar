import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply, inject, rankPool, expandQuery } from '../index.js'

// Deterministic installed-plugin fixture so tests behave identically in CI and locally
const profileFixture = mkdtempSync(join(tmpdir(), 'dsh-radar-profile-'))
writeFileSync(join(profileFixture, 'cordis.patch.yml'), "- insert:\n    - id: dsh-context\n      name: dsh-context\n")
process.env.DSH_PROFILE_DIR = profileFixture

assert.deepEqual(inject, ['commands', 'tools', 'workingDirectory', 'agents', 'connection'])

let command
let tool
let disposed = false
let probeRoot = process.cwd()
let registeredRoute = null
let routeDisposed = false
const agent = { session: {} }
const ctx = {
  workingDirectory: { get: () => probeRoot },
  commands: { register: definition => { command = definition; return () => {} } },
  tools: { register: definition => { tool = definition; return () => {} } },
  agents: { get: id => (id === 'live-session' || !id ? agent : undefined) },
  connection: { fetch: { register: route => { registeredRoute = route; return () => { routeDisposed = true } } } },
  effect: callback => { const cleanup = callback(); return { dispose: () => { cleanup(); disposed = true } } }
}
apply(ctx)
assert.ok(command && command.name === 'radar')
assert.ok(tool && tool.name === 'radar_recommend')
assert.equal(registeredRoute && registeredRoute.path, '/api/dsh-radar/report')
assert.deepEqual(registeredRoute.methods, ['POST'])

// DSH's tool schema subset requires additionalProperties to be a boolean
function checkSchemaSubset(schema, path) {
  assert.equal(typeof schema, 'object')
  assert.ok(schema && !Array.isArray(schema), path + ' must be a schema object')
  if (Object.hasOwn(schema, 'additionalProperties')) assert.equal(typeof schema.additionalProperties, 'boolean', path + '.additionalProperties must be a boolean')
  if (schema.properties) for (const [key, child] of Object.entries(schema.properties)) checkSchemaSubset(child, path + '.properties.' + key)
  if (schema.items) checkSchemaSubset(schema.items, path + '.items')
  if (schema.oneOf) schema.oneOf.forEach((child, i) => checkSchemaSubset(child, path + '.oneOf[' + i + ']'))
}
checkSchemaSubset(tool.parameters, 'parameters')
checkSchemaSubset(tool.output.schema, 'output.schema')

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
const fixture = fileURLToPath(new URL('./fixtures/frontend/', import.meta.url))
const front = command.handler({ agent, rawInput: fixture, attachments: [], signal })
assert.equal(front.kind, 'success')
assert.match(front.text, /frontend/)
assert.match(front.text, /DeepSeek Design/)

// dedupe from profile patch
const previousProfile = process.env.DSH_PROFILE_DIR
process.env.DSH_PROFILE_DIR = fileURLToPath(new URL('./fixtures/profile/', import.meta.url))
const deduped = await tool.execute({ limit: 10, card: false }, { agent, signal })
assert.doesNotMatch(deduped.markdown, /dsh-context/)
if (previousProfile === undefined) delete process.env.DSH_PROFILE_DIR
else process.env.DSH_PROFILE_DIR = previousProfile

// command flags (command output defaults to readable plain text, not raw markdown)
const flagged = command.handler({ agent, rawInput: '--lang zh --compact --no-card', attachments: [], signal })
assert.equal(flagged.kind, 'success')
assert.match(flagged.text, /^技术栈:/)
assert.doesNotMatch(flagged.text, /\|---/)
const flaggedMd = command.handler({ agent, rawInput: '--lang zh --compact --no-card --format markdown', attachments: [], signal })
assert.equal(flaggedMd.kind, 'success')
assert.match(flaggedMd.text, /^栈:/)
assert.match(flagged.text, /1\. .+ — /)

// an existing file path must not override the workspace root
const repoDir = fileURLToPath(new URL('../', import.meta.url))
probeRoot = repoDir
const filePath = fileURLToPath(new URL('../package.json', import.meta.url))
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
const widened = await tool.execute({ limit: 10, includeUnverified: true, search: 'Aegis', card: false }, { agent, signal })
assert.ok(widened.recommendations.some(x => !safeNames.has(x.name)))
const strictSearch = await tool.execute({ limit: 10, search: 'Aegis', card: false }, { agent, signal })
assert.equal(strictSearch.recommendations.length, 0)

// category diversity caps
const categoryOf = name => catalog.find(x => x.name === name).category
const cat5 = defaultFive.recommendations.map(x => categoryOf(x.name))
assert.ok(cat5.every(cat => cat5.filter(c => c === cat).length <= 2))
const three = await tool.execute({ limit: 3, card: false }, { agent, signal })
assert.equal(new Set(three.recommendations.map(x => categoryOf(x.name))).size, 3)

// command flags and dynamic SVG height
const cmdFlags = command.handler({ agent, rawInput: '--limit 3 --experimental --unverified --no-card --lang zh --format markdown', attachments: [], signal })
assert.equal(cmdFlags.kind, 'success')
assert.equal(cmdFlags.text.split('\n').filter(l => /^\| \d+ \|/.test(l)).length, 3)
const cmdText = command.handler({ agent, rawInput: '--limit 3 --experimental --unverified --no-card --lang zh', attachments: [], signal })
assert.equal(cmdText.kind, 'success')
assert.equal(cmdText.text.split('\n').filter(l => /^\d+\. /.test(l)).length, 3)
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
assert.ok(py.stack.includes('python'))
assert.ok(py.stack.includes('data'))
assert.ok(py.stack.includes('test'))
assert.equal(py.recommendations[0].name, 'DSH Python Env')
const pyCard = await tool.execute({ limit: 5 }, { agent, signal })
assert.match(readFileSync(pyCard.cardPath, 'utf8'), /deps: fastapi, pandas/)
probeRoot = poetryRoot
const poetry = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.deepEqual(poetry.dependencies, ['fastapi', 'pandas'])
assert.ok(poetry.stack.includes('python') && poetry.stack.includes('data'))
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
assert.ok(rs.recommendations.slice(0, 3).some(x => ['Martty', 'DSH Bash Native', 'Olem'].includes(x.name)))
assert.notEqual(rs.recommendations[0].name, py.recommendations[0].name)
assert.notEqual(go.recommendations[0].name, py.recommendations[0].name)
probeRoot = repoDir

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
assert.match(cmdExplain.text, /信号: /)
const cmdExplainMd = command.handler({ agent, rawInput: '--lang zh --explain --no-card --format markdown', attachments: [], signal })
assert.match(cmdExplainMd.text, /匹配信号/)
const cmdCompact = command.handler({ agent, rawInput: '--lang zh --compact --no-card', attachments: [], signal })
assert.equal(cmdCompact.kind, 'success')
assert.ok(cmdCompact.text.split('\n').length < cmdExplain.text.split('\n').length)
assert.match(cmdCompact.text, /^1\. /m)
const repoDir2 = fileURLToPath(new URL('../', import.meta.url))
const pathText = command.handler({ agent, rawInput: repoDir2 + ' --format text --no-card', attachments: [], signal })
assert.equal(pathText.kind, 'success')
assert.match(pathText.text, /^Stack:/)

// SVG background scales with card height
const clientSource = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
assert.match(clientSource, /dsh-radar:prefs:v1/)
assert.match(clientSource, /dsh-radar-excluded-detail/)
assert.match(clientSource, /dsh-radar-compact-item/)
assert.match(clientSource, /dsh-radar-toast/)
const svgRectHeight = Number(/<rect width="640" height="(\d+)"/.exec(svg)[1])
assert.equal(svgRectHeight, height)

// catalog freshness metadata
assert.ok(catalog.filter(x => x.verified).every(x => /^\d{4}-\d{2}-\d{2}$/.test(x.verifiedAt)))

// v2: strong-evidence gating (doc-only mentions must not outrank real manifests)
probeRoot = stackRoot({ 'README.md': '# Demo\nUses React, Next.js, Vue, Kubernetes, FastAPI, Docker Compose.\n' })
const docOnly = await tool.execute({ limit: 10, card: false }, { agent, signal })
assert.ok(docOnly.recommendations.every(x => x.tier === 0))
assert.ok(docOnly.stack.includes('frontend'))
assert.ok(docOnly.recommendations.some(x => x.name === 'DSH Market'))

// v2: expanded stack vocabulary (docker, kubernetes, database, docs, test, browser, security)
probeRoot = stackRoot({
  'Dockerfile': 'FROM node:22\n',
  'Chart.yaml': 'apiVersion: v2\n',
  'schema.sql': 'CREATE TABLE t (id int);\n',
  'package.json': JSON.stringify({ devDependencies: { playwright: '^1', vitest: '^2', helmet: '^7' } }),
  'docs/guide.md': '# Guide\n',
  'mkdocs.yml': 'site_name: Guide\n'
})
const infra = await tool.execute({ limit: 10, card: false }, { agent, signal })
for (const tag of ['docker', 'kubernetes', 'database', 'docs', 'test', 'browser', 'security']) {
  assert.ok(infra.stack.includes(tag), 'missing tag ' + tag)
}
assert.ok(infra.recommendations.some(x => x.name === 'DSH Docker Panel'))
assert.ok(infra.recommendations.some(x => x.name === 'DSH Ops'))
const categoryCounts = {}
for (const item of infra.recommendations) categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1
assert.ok(Object.values(categoryCounts).every(count => count <= 2), 'category cap exceeded')
const kube = await tool.execute({ limit: 5, search: 'Kube', card: false }, { agent, signal })
assert.ok(kube.recommendations.some(x => x.name === 'DSH Kube'))

// v2: installed exclusion and opt-in
const profileDir = mkdtempSync(join(tmpdir(), 'dsh-profile-'))
writeFileSync(join(profileDir, 'cordis.patch.yml'), '- id: dsh-docker\n  name: dsh-docker\n')
process.env.DSH_PROFILE_DIR = profileDir
probeRoot = stackRoot({ 'Dockerfile': 'FROM node:22\n' })
const withoutInstalled = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(!withoutInstalled.recommendations.some(x => x.name === 'DSH Docker Panel'))
assert.ok(withoutInstalled.excluded.installed.includes('DSH Docker Panel'))
const withInstalled = await tool.execute({ limit: 30, includeInstalled: true, card: false }, { agent, signal })
assert.ok(withInstalled.recommendations.some(x => x.name === 'DSH Docker Panel'))
if (previousProfile === undefined) delete process.env.DSH_PROFILE_DIR
else process.env.DSH_PROFILE_DIR = previousProfile

// v2: search, custom card path, cardPath visibility and score breakdown
const found = await tool.execute({ limit: 5, search: 'SQL', card: true }, { agent, signal })
assert.ok(found.recommendations.some(x => x.name === 'DSH SQL'))
assert.ok(found.excluded.search >= 50)
assert.ok(found.cardPath && existsSync(found.cardPath))
assert.match(found.markdown, /分享卡片|Card:/)
assert.ok(found.recommendations[0].scoreBreakdown)
assert.equal(typeof found.recommendations[0].scoreBreakdown.evidenceBonus, 'number')
const parsedV2 = JSON.parse(found.json)
assert.equal(parsedV2.version, '0.5.0')
assert.equal(parsedV2.query, 'SQL')
assert.equal(parsedV2.cardPath, found.cardPath)
const customDir = mkdtempSync(join(tmpdir(), 'dsh-card-'))
const customCard = join(customDir, 'nested', 'card.svg')
const custom = command.handler({ agent, rawInput: '--search "Docker Panel" --card-path "' + customCard + '"', attachments: [], signal })
assert.equal(custom.kind, 'success')
assert.ok(existsSync(customCard))
assert.match(readFileSync(customCard, 'utf8'), /<title>DSH Radar<\/title>/)
assert.match(custom.text, /分享卡片|Card:/)

// v2: symlink escape guard and malformed manifests
probeRoot = stackRoot({ 'requirements.txt': 'fastapi\n' })
const outside = join(mkdtempSync(join(tmpdir(), 'dsh-outside-')), 'package.json')
writeFileSync(outside, JSON.stringify({ dependencies: { react: '^18.0.0' } }))
  let symlinked = true
  try {
    symlinkSync(outside, join(probeRoot, 'package.json'))
  } catch (err) {
    if (process.platform !== 'win32' || err.code !== 'EPERM') throw err
    symlinked = false
  }
  if (symlinked) {
    const guarded = await tool.execute({ limit: 5, card: false }, { agent, signal })
    assert.equal(guarded.dependencies.includes('react'), false)
    assert.deepEqual(guarded.dependencies, ['fastapi'])
  }
probeRoot = stackRoot({ 'package.json': '{ invalid json', 'go.mod': 'require (\n  github.com/gin-gonic/gin v1.9.0\n)\n', 'Cargo.toml': '[dependencies]\nserde = "1"\n' })
const malformed = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(malformed.stack.includes('go') && malformed.stack.includes('rust'))

// v0.2.1: nested project fallback when the workspace root has no project signals
const parentDir = mkdtempSync(join(tmpdir(), 'dsh-parent-'))
mkdirSync(join(parentDir, 'my-app'), { recursive: true })
writeFileSync(join(parentDir, 'my-app', 'package.json'), JSON.stringify({ dependencies: { react: '^18.0.0' } }))
probeRoot = parentDir
const nested = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(nested.stack.includes('react'))
assert.ok(nested.stack.includes('node'))
assert.match(JSON.parse(nested.json).evidence.react.join(' '), /dep:react/)
const nestedCmd = command.handler({ agent, rawInput: '--lang zh --no-card', attachments: [], signal })
assert.match(nestedCmd.text, /项目目录: my-app/)

// v0.3.0: single-line UI payload, projectDir/scanRoot and client dock contract
const cmdUi = command.handler({ agent, rawInput: '--format ui --no-card --limit 3 --lang zh', attachments: [], signal })
assert.equal(cmdUi.kind, 'success')
assert.equal(cmdUi.text.includes('\n'), false)
const uiReport = JSON.parse(cmdUi.text)
assert.equal(uiReport.version, '0.5.0')
assert.equal(uiReport.recommendations.length, 3)
assert.equal(uiReport.projectDir, 'my-app')
assert.equal(typeof uiReport.scanRoot, 'string')

// v0.4.0 #1: exact Host fetch route serves the panel without command events in chat
const commandCallsBefore = command.handler
let chatCalls = 0
command.handler = invocation => { chatCalls += 1; return commandCallsBefore(invocation) }
const routeResponse = await registeredRoute.fetch(new Request('http://localhost/api/dsh-radar/report', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ sessionId: 'live-session', options: { limit: 2, language: 'zh', card: false } })
}))
assert.equal(routeResponse.status, 200)
assert.equal(chatCalls, 0)
const routePayload = await routeResponse.json()
assert.equal(routePayload.ok, true)
assert.equal(routePayload.value.language, 'zh')
assert.equal(routePayload.value.recommendations.length, 2)
assert.equal(routePayload.value.version, '0.5.0')
const deadSession = await registeredRoute.fetch(new Request('http://localhost/api/dsh-radar/report', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ sessionId: 'missing-session', options: {} })
}))
assert.equal(deadSession.status, 404)
assert.equal((await deadSession.json()).ok, false)
command.handler = commandCallsBefore

// v0.4.0 #2: monorepo workspace members are grouped with distinct stack recommendations
const monoRoot = stackRoot({
  'pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n  - 'packages/*'\n",
  'package.json': JSON.stringify({ name: 'mono-root', private: true }),
  'apps/web/package.json': JSON.stringify({ dependencies: { react: '^18.0.0', next: '^14.0.0' } }),
  'packages/api/requirements.txt': 'fastapi>=0.100\npytest\n',
  'packages/api/main.py': 'from fastapi import FastAPI\n'
})
probeRoot = monoRoot
const mono = await tool.execute({ limit: 5, language: 'zh', card: false }, { agent, signal })
const monoReport = JSON.parse(mono.json)
assert.equal(monoReport.groups.length, 2)
assert.deepEqual(monoReport.groups.map(g => g.dir).sort(), ['apps/web', 'packages/api'])
const webGroup = monoReport.groups.find(g => g.dir === 'apps/web')
const apiGroup = monoReport.groups.find(g => g.dir === 'packages/api')
assert.ok(webGroup.stack.includes('react') && webGroup.stack.includes('frontend'))
assert.ok(apiGroup.stack.includes('python') && apiGroup.stack.includes('test'))
assert.equal(webGroup.recommendations.length + apiGroup.recommendations.length, 5)
assert.notEqual(webGroup.recommendations[0].name, apiGroup.recommendations[0].name)
assert.match(mono.text, /项目: apps\/web/)
assert.match(mono.text, /项目: packages\/api/)
assert.match(mono.markdown, /## 项目: apps\/web/)
assert.match(clientSource, /api\/dsh-radar\/report/)
assert.match(clientSource, /dsh-radar-group/)
assert.doesNotMatch(clientSource, /remote\.commands\.execute/)
probeRoot = process.cwd()
const clientSrc = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
assert.match(clientSrc, /window\.__ModuleLoader__\.load/)
assert.match(clientSrc, /conversation\.composer\.dock/)
assert.match(clientSrc, /api\/dsh-radar\/report/)
assert.match(clientSrc, /h\('style', \{ 'data-dsh-radar': '1' \}, CSS\)/)
assert.match(clientSrc, /resolveUiLang/)
assert.match(clientSrc, /navigator\.language/)
assert.match(clientSrc, /downloadCard/)
assert.match(clientSrc, /action: 'card'/)
assert.match(clientSrc, /searchRef/)
assert.match(clientSrc, /dsh-radar-detail/)
assert.match(clientSrc, /dsh-radar-group-toggle/)
assert.match(clientSrc, /copyAll/)

// v0.5.0 #1: Chinese aliases, multi-word filters and fuzzy name matching
const zhAlias = await tool.execute({ limit: 5, search: '前端', card: false }, { agent, signal })
assert.ok(zhAlias.recommendations.length > 0)
assert.ok(JSON.parse(zhAlias.json).searchTerms.includes('frontend'))
assert.ok(zhAlias.recommendations.some(x => (catalog.find(c => c.name === x.name).stacks || []).some(t => ['frontend', 'react', 'vue', 'typescript'].includes(t))))
const fuzzy = await tool.execute({ limit: 10, search: 'Remoton', card: false }, { agent, signal })
assert.ok(fuzzy.recommendations.some(x => x.name === 'DSH Remotion'))

// v0.5.0 #2: exact Host route returns SVG for panel download without writing a file
const cardResponse = await registeredRoute.fetch(new Request('http://localhost/api/dsh-radar/report', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ sessionId: 'live-session', options: { limit: 2, language: 'zh' }, action: 'card' })
}))
assert.equal(cardResponse.status, 200)
const cardPayload = await cardResponse.json()
assert.equal(cardPayload.ok, true)
assert.match(cardPayload.svg, /<title>DSH Radar<\/title>/)
assert.match(cardPayload.svg, /v0\.5\.0/)

// v0.3.1: workspace glob aggregation and depth-2 nested project detection
const wsRoot = mkdtempSync(join(tmpdir(), 'dsh-ws-'))
mkdirSync(join(wsRoot, 'apps', 'web'), { recursive: true })
mkdirSync(join(wsRoot, 'packages', 'api'), { recursive: true })
writeFileSync(join(wsRoot, 'pnpm-workspace.yaml'), "packages:\n  - 'apps/*'\n  - 'packages/*'\n")
writeFileSync(join(wsRoot, 'apps', 'web', 'package.json'), JSON.stringify({ dependencies: { react: '^18.0.0' } }))
writeFileSync(join(wsRoot, 'packages', 'api', 'package.json'), JSON.stringify({ dependencies: { fastify: '^4.0.0' } }))
probeRoot = wsRoot
const ws = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(ws.dependencies.includes('react') && ws.dependencies.includes('fastify'))
assert.ok(ws.stack.includes('react'))
assert.equal(JSON.parse(ws.json).projectDir, '')

const deepRoot = mkdtempSync(join(tmpdir(), 'dsh-deep-'))
mkdirSync(join(deepRoot, 'services', 'api'), { recursive: true })
writeFileSync(join(deepRoot, 'services', 'api', 'requirements.txt'), 'fastapi\n')
probeRoot = deepRoot
const deep = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(deep.stack.includes('python') && deep.dependencies.includes('fastapi'))
assert.equal(JSON.parse(deep.json).projectDir, 'api')

// v0.5.1 #1: catalog kind separation — non-plugin entries become resources, never install commands
probeRoot = pyRoot
const pluginNames = new Set(catalog.filter(x => !x.kind || x.kind === 'plugin').map(x => x.name))
const resourceKinds = new Map(catalog.filter(x => x.kind === 'app' || x.kind === 'list').map(x => [x.name, x.kind]))
assert.ok(resourceKinds.size > 0)
assert.ok(catalog.every(x => ['plugin', 'app', 'list'].includes(x.kind)))
assert.ok(catalog.filter(x => x.kind !== 'plugin').every(x => !/dsh plugin add/.test(x.install) && !/dsh plugin add/.test(x.installEn || '')))
const kinded = await tool.execute({ limit: 5, language: 'zh', card: false }, { agent, signal })
assert.ok(kinded.recommendations.every(x => pluginNames.has(x.name)))
assert.ok(Array.isArray(kinded.resources) && kinded.resources.length > 0 && kinded.resources.length <= 6)
assert.ok(kinded.resources.every(x => resourceKinds.get(x.name) === x.kind && !/dsh plugin add/.test(x.install)))
assert.match(kinded.markdown, /## 相关项目/)
assert.match(kinded.text, /相关项目/)
assert.equal(JSON.parse(kinded.json).excluded.resources, resourceKinds.size)
assert.deepEqual(JSON.parse(kinded.json).resources, kinded.resources)
assert.ok(kinded.installCommands.every(cmd => cmd.startsWith('dsh plugin add ') || cmd.includes('在 DSH 插件面板搜索')))
const resourceSearch = await tool.execute({ limit: 5, search: 'Awesome', card: false }, { agent, signal })
assert.ok(resourceSearch.resources.some(x => x.kind === 'list'))
assert.match(clientSource, /dsh-radar-resources/)

// v0.5.1 #2: installed detection across patch JSON, package.json bundles and node_modules
const richProfile = mkdtempSync(join(tmpdir(), 'dsh-rich-profile-'))
writeFileSync(join(richProfile, 'cordis.patch.yml'), '- insert:\n    - id: dsh-context\n      name: dsh-context\n')
writeFileSync(join(richProfile, 'extra.cordis.patch.json'), JSON.stringify([{ id: 'dsh-docker' }]))
writeFileSync(join(richProfile, 'package.json'), JSON.stringify({ dsh: { profile: { bundles: ['dsh-python-env'] } } }))
mkdirSync(join(richProfile, 'node_modules', '@scope', 'dsh-git-panel'), { recursive: true })
mkdirSync(join(richProfile, 'node_modules', 'dsh-sql'), { recursive: true })
writeFileSync(join(richProfile, 'node_modules', '@scope', 'dsh-git-panel', 'package.json'), '{"name":"@scope/dsh-git-panel"}')
writeFileSync(join(richProfile, 'node_modules', 'dsh-sql', 'package.json'), '{"name":"dsh-sql"}')
process.env.DSH_PROFILE_DIR = richProfile
const rich = await tool.execute({ limit: 10, card: false }, { agent, signal })
for (const name of ['DSH Context', 'DSH Docker Panel', 'DSH Python Env', 'DSH Git Panel', 'DSH SQL']) {
  assert.ok(rich.excluded.installed.includes(name), 'missing installed exclusion: ' + name)
  assert.ok(!rich.recommendations.some(x => x.name === name), 'installed plugin recommended: ' + name)
}
const linkedProfile = join(tmpdir(), 'dsh-linked-profile-' + Date.now())
let linked = false
try {
  symlinkSync(richProfile, linkedProfile, process.platform === 'win32' ? 'junction' : 'dir')
  linked = true
} catch {
  linked = false
}
if (linked) {
  process.env.DSH_PROFILE_DIR = linkedProfile
  const viaLink = await tool.execute({ limit: 10, card: false }, { agent, signal })
  assert.deepEqual(viaLink.excluded.installed, rich.excluded.installed)
}
if (previousProfile === undefined) delete process.env.DSH_PROFILE_DIR
else process.env.DSH_PROFILE_DIR = previousProfile

// active profile marker and fallback profile scan (no DSH_PROFILE_DIR)
const homeKey = process.platform === 'win32' ? 'USERPROFILE' : 'HOME'
const prevHome = process.env[homeKey]
const markerHome = mkdtempSync(join(tmpdir(), 'dsh-marker-home-'))
mkdirSync(join(markerHome, '.dsh', 'profiles', 'desktop'), { recursive: true })
writeFileSync(join(markerHome, '.dsh', 'active-profile.json'), JSON.stringify({ profile: 'desktop' }))
writeFileSync(join(markerHome, '.dsh', 'profiles', 'desktop', 'cordis.patch.yml'), '- id: dsh-docker\n  name: dsh-docker\n')
delete process.env.DSH_PROFILE_DIR
process.env[homeKey] = markerHome
const viaMarker = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(viaMarker.excluded.installed.includes('DSH Docker Panel'))
const fallbackHome = mkdtempSync(join(tmpdir(), 'dsh-fallback-home-'))
mkdirSync(join(fallbackHome, '.dsh', 'profiles', 'desktop'), { recursive: true })
writeFileSync(join(fallbackHome, '.dsh', 'profiles', 'desktop', 'package.json'), JSON.stringify({ dependencies: { 'dsh-context': '0.100.1' } }))
process.env[homeKey] = fallbackHome
const viaFallback = await tool.execute({ limit: 5, card: false }, { agent, signal })
assert.ok(viaFallback.excluded.installed.includes('DSH Context'))
if (prevHome === undefined) delete process.env[homeKey]
else process.env[homeKey] = prevHome
process.env.DSH_PROFILE_DIR = profileFixture

// v0.6.0 #1/#2: diversity ranking, local dismissed penalty and external alias dictionary
const syntheticPool = [
  { id: 'a1', name: 'Alpha One', repo: 'https://github.com/alpha/one', stacks: ['all'], category: '工具', stars: 100, verified: true, install: 'dsh plugin add github:alpha/one' },
  { id: 'a2', name: 'Alpha Two', repo: 'https://github.com/alpha/two', stacks: ['all'], category: '工具', stars: 100, verified: true, install: 'dsh plugin add github:alpha/two' },
  { id: 'a3', name: 'Alpha Three', repo: 'https://github.com/alpha/three', stacks: ['all'], category: '工具', stars: 100, verified: true, install: 'dsh plugin add github:alpha/three' },
  { id: 'b1', name: 'Beta One', repo: 'https://github.com/beta/one', stacks: ['all'], category: '工具', stars: 100, verified: true, install: 'dsh plugin add github:beta/one' },
  { id: 'c1', name: 'Gamma One', repo: 'https://github.com/gamma/one', stacks: ['all'], category: '效率', stars: 100, verified: true, install: 'dsh plugin add github:gamma/one' }
]
const diverse = rankPool(syntheticPool, ['general'], [], {}, {}, new Set(), {})
assert.equal(diverse[0].item.id, 'a1')
assert.equal(diverse[1].item.id, 'c1')
assert.equal(diverse.find(e => e.item.id === 'a1').breakdown.diversityPenalty, 0)
assert.ok(diverse.find(e => e.item.id === 'a2').breakdown.diversityPenalty >= 6)
assert.ok(diverse.find(e => e.item.id === 'a3').breakdown.diversityPenalty > diverse.find(e => e.item.id === 'a2').breakdown.diversityPenalty)

const dismissedRanked = rankPool(syntheticPool, ['general'], [], {}, {}, new Set(), { dismissed: ['a1', 'a2'] })
assert.equal(dismissedRanked.find(e => e.item.id === 'a1').breakdown.dismissedPenalty, 12)
assert.equal(dismissedRanked[0].item.id, 'c1')

const baseFive = await tool.execute({ limit: 5, card: false }, { agent, signal })
const topId = baseFive.recommendations[0].id
const downweighted = await tool.execute({ limit: 5, card: false, dismissed: [topId] }, { agent, signal })
assert.equal(downweighted.recommendations.length, 5)
assert.equal(typeof downweighted.recommendations[0].scoreBreakdown.dismissedPenalty, 'number')
assert.equal(typeof downweighted.recommendations[0].scoreBreakdown.diversityPenalty, 'number')
const dismissedRoute = await registeredRoute.fetch(new Request('http://localhost/api/dsh-radar/report', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ sessionId: 'live-session', options: { limit: 3, card: false, dismissed: [topId] } })
}))
assert.equal(dismissedRoute.status, 200)
assert.equal((await dismissedRoute.json()).ok, true)
const dismissedCmd = command.handler({ agent, rawInput: '--dismissed ' + topId + ' --no-card --limit 3', attachments: [], signal })
assert.equal(dismissedCmd.kind, 'success')

const aliasDict = JSON.parse(readFileSync(new URL('../aliases.json', import.meta.url), 'utf8'))
assert.ok(Array.isArray(aliasDict['前端']) && aliasDict['前端'].includes('frontend'))
assert.ok(expandQuery('前端').flat().includes('frontend'))
assert.match(clientSrc, /dsh-radar:feedback:v1/)

ctx.effect(() => () => {}).dispose()
assert.equal(disposed, true)
console.log('probe ok: all checks passed')
