import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'

const REPO_URL = 'https://github.com/hdxz-nb/dsh-radar'
const VERSION = '0.5.0'
const REPORT_ROUTE = '/api/dsh-radar/report'
const CATALOG = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'))
function loadAliases() {
  try {
    const value = JSON.parse(readFileSync(new URL('./aliases.json', import.meta.url), 'utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch { return {} }
}
const KNOWN_TAGS = new Set(CATALOG.flatMap(item => item.stacks || []).filter(tag => tag !== 'all'))
const DEFAULT_LIMIT = 5
const MAX_LIMIT = 10
const MAX_DEPTH = 2
const MAX_ENTRIES = 300
const SIGNAL_WEIGHT = { dep: 3, file: 2, dir: 2, ext: 1, doc: 0.5, os: 1, fallback: 0 }
const PRIORITY_NAMES = [
  'package.json', 'pnpm-lock.yaml', 'package-lock.json', 'yarn.lock', 'pnpm-workspace.yaml',
  'tsconfig.json', 'pyproject.toml', 'requirements.txt', 'pipfile', 'setup.py', 'go.mod',
  'cargo.toml', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'dockerfile', 'docker-compose.yml',
  'compose.yaml', '.github', '.env.example', 'agents.md', 'claude.md', 'readme.md',
  'security.md', 'pytest.ini', 'vitest.config.ts', 'jest.config.js', 'mkdocs.yml', '.git'
]

export const inject = ['commands', 'tools', 'workingDirectory', 'agents', 'connection']

function safeText(path, maxBytes) {
  try {
    const info = lstatSync(path)
    if (!info.isFile() || info.size > (maxBytes || 200000)) return ''
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

function safeProfileText(path, maxBytes) {
  try {
    const info = lstatSync(path)
    const file = info.isSymbolicLink() ? statSync(path) : info
    if (!file.isFile() || file.size > (maxBytes || 200000)) return ''
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

function boundedEntries(root) {
  try {
    const entries = readdirSync(root, { withFileTypes: true })
    const priority = name => {
      const index = PRIORITY_NAMES.indexOf(name.toLowerCase())
      return index === -1 ? PRIORITY_NAMES.length : index
    }
    entries.sort((a, b) => priority(a.name) - priority(b.name) || a.name.localeCompare(b.name))
    return entries.slice(0, MAX_ENTRIES)
  } catch {
    return []
  }
}

function signalWeight(signal) {
  const prefix = String(signal || '').split(':')[0]
  return SIGNAL_WEIGHT[prefix] || 0
}

function collectExtensions(root, maxDepth) {
  const counts = {}
  const visited = new Set()
  const walk = (dir, depth) => {
    if (depth > maxDepth || visited.has(dir)) return
    visited.add(dir)
    for (const entry of boundedEntries(dir)) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
      if (entry.isDirectory()) {
        if (depth < maxDepth) walk(join(dir, entry.name), depth + 1)
      } else if (entry.isFile()) {
        const match = /\.([a-z0-9]+)$/i.exec(entry.name)
        if (match) {
          const key = match[1].toLowerCase()
          counts[key] = (counts[key] || 0) + 1
        }
      }
    }
  }
  walk(root, 0)
  return counts
}

const DEPENDENCY_FILES = {
  node: ['package.json'],
  python: ['requirements.txt', 'pyproject.toml', 'Pipfile', 'setup.py'],
  go: ['go.mod'],
  rust: ['Cargo.toml']
}
const MAX_DEPENDENCIES = 12

function parsePackageDependencies(text) {
  try {
    const pkg = JSON.parse(text)
    return new Set([
      ...Object.keys(pkg.dependencies || {}),
      ...Object.keys(pkg.devDependencies || {}),
      ...Object.keys(pkg.peerDependencies || {}),
      ...Object.keys(pkg.optionalDependencies || {})
    ].map(name => name.toLowerCase()))
  } catch {
    return new Set()
  }
}

function parsePyDependencies(text) {
  const out = new Set()
  let section = ''
  let inDepList = false
  const add = name => {
    const clean = name.toLowerCase().replace(/_/g, '-')
    if (/^[a-z][a-z0-9_.-]*$/.test(clean) && clean !== 'python' && clean !== 'pip') out.add(clean)
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (/^\[/.test(line)) {
      section = line.toLowerCase()
      inDepList = false
      continue
    }
    const clean = line.replace(/#.*$/, '').trim()
    if (inDepList) {
      for (const match of clean.matchAll(/["']([a-z][a-z0-9_.-]*)/gi)) add(match[1])
      if (clean.includes(']')) inDepList = false
      continue
    }
    const list = /^(?:dependencies|optional-dependencies)\s*=\s*\[(.*)$/i.exec(clean)
    if (list) {
      for (const match of list[1].matchAll(/["']([a-z][a-z0-9_.-]*)/gi)) add(match[1])
      if (!list[1].includes(']')) inDepList = true
      continue
    }
    const depSection = /^\[(?:tool\.poetry\.(?:group\.[^.\]]+\.)?(?:dev-)?dependencies|project\.optional-dependencies(?:\.|$)|packages|dev-packages)\]/.test(section)
    if (depSection) {
      const assigned = /^(?:["']([a-z][a-z0-9_.-]*)["']|([a-z][a-z0-9_.-]*))\s*=/i.exec(clean)
      if (assigned) add(assigned[1] || assigned[2])
      continue
    }
    if (section === '') {
      const req = /^([a-z][a-z0-9_.-]*)\s*(?:[=<>!~;\[]|$)/i.exec(clean)
      if (req && !/^(?:https?|git\+)/i.test(clean)) {
        add(req[1])
        continue
      }
    }
    const setupList = /(?:install_requires|extras_require|setup_requires)\s*=\s*\[([^\]]*)\]/i.exec(clean)
    if (setupList) {
      for (const match of setupList[1].matchAll(/["']([a-z][a-z0-9_.-]*)/gi)) add(match[1])
    }
  }
  return out
}

function parseGoDependencies(text) {
  const out = new Set()
  let inRequire = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\/\/.*$/, '').trim()
    if (/^require\s*\(/.test(line)) { inRequire = true; continue }
    if (inRequire && line === ')') { inRequire = false; continue }
    const value = inRequire ? line : (/^require\s+/.test(line) ? line.replace(/^require\s+/, '') : '')
    const match = /^([a-z0-9_.-]+\.[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)+)/i.exec(value)
    if (match) {
      const parts = match[1].split('/')
      out.add(parts[parts.length - 1].toLowerCase())
    }
  }
  return out
}

function parseRustDependencies(text) {
  const out = new Set()
  let inSection = false
  let inlineTable = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    if (/^\[/.test(line)) {
      const named = /^\[(dependencies|dev-dependencies|build-dependencies)\.([a-z][a-z0-9_-]*)\]/i.exec(line)
      if (named) {
        out.add(named[2].toLowerCase())
        inSection = true
        inlineTable = true
      } else {
        inSection = /^\[(dependencies|dev-dependencies|build-dependencies)\]/i.test(line)
        inlineTable = false
      }
      continue
    }
    if (!inSection) continue
    const match = /^([a-z][a-z0-9_-]*)\s*=/i.exec(line)
    if (match && !(inlineTable && /^(?:version|path|git|branch|tag|rev|features|workspace|package|optional|default-features)$/i.test(match[1]))) {
      out.add(match[1].toLowerCase())
    }
  }
  return out
}

const DEPENDENCY_TAGS = {
  next: ['frontend', 'react'], nuxt: ['frontend', 'vue'], vite: ['frontend'], tailwindcss: ['frontend'],
  react: ['react'], 'react-dom': ['react'], preact: ['react'],
  vue: ['vue'], svelte: ['frontend'],
  typescript: ['typescript'], 'ts-node': ['typescript'], tsx: ['typescript'],
  express: ['node'], fastify: ['node'], koa: ['node'], '@nestjs/core': ['node'],
  fastapi: ['python'], django: ['python'],
  flask: ['python'], starlette: ['python'], uvicorn: ['python'],
  torch: ['data'], pytorch: ['data'], tensorflow: ['data'], transformers: ['data', 'agent'],
  pandas: ['data'], numpy: ['data'], scipy: ['data'], 'scikit-learn': ['data'], sklearn: ['data'],
  jupyter: ['data'], ipykernel: ['data'],
  pytest: ['test'], vitest: ['test'], jest: ['test'], mocha: ['test'],
  playwright: ['test', 'browser'], '@playwright/test': ['test', 'browser'],
  puppeteer: ['browser'], 'puppeteer-core': ['browser'], selenium: ['browser'],
  gin: ['go'], echo: ['go'], fiber: ['go'],
  cobra: ['go', 'terminal'], axum: ['rust'], 'actix-web': ['rust'], rocket: ['rust'],
  ratatui: ['terminal'], clap: ['terminal'], commander: ['terminal'], yargs: ['terminal'],
  inquirer: ['terminal'], chalk: ['terminal'],
  langchain: ['agent'], llamaindex: ['agent'], openai: ['agent'], anthropic: ['agent'],
  prisma: ['database'], 'drizzle-orm': ['database'], sqlalchemy: ['database', 'python'],
  pg: ['database'], mysql2: ['database'], mongodb: ['database'], mongoose: ['database'],
  sqlite3: ['database'], 'better-sqlite3': ['database'], psycopg: ['database'],
  helmet: ['security'], passport: ['security'], jsonwebtoken: ['security'],
  cryptography: ['security'], bcrypt: ['security'],
  kubernetes: ['kubernetes', 'devops'], '@kubernetes/client-node': ['kubernetes', 'devops'],
  terraform: ['devops', 'docker']
}

function readDependencies(root) {
  const out = new Set()
  const parsers = {
    node: parsePackageDependencies,
    python: parsePyDependencies,
    go: parseGoDependencies,
    rust: parseRustDependencies
  }
  for (const [kind, files] of Object.entries(DEPENDENCY_FILES)) {
    for (const name of files) {
      const text = safeText(join(root, name), 200000)
      if (!text) continue
      for (const dep of parsers[kind](text)) out.add(dep)
    }
  }
  // Monorepo workspace members: read declared globs (pnpm-workspace.yaml /
  // package.json workspaces) and fall back to conventional apps/* packages/*.
  for (const dir of workspaceDirs(root)) {
    for (const [kind, files] of Object.entries(DEPENDENCY_FILES)) {
      const text = files.map(name => safeText(join(dir, name), 100000)).find(Boolean)
      if (!text) continue
      const parser = { node: parsePackageDependencies, python: parsePyDependencies, go: parseGoDependencies, rust: parseRustDependencies }[kind]
      if (parser) for (const dep of parser(text)) out.add(dep)
    }
  }
  const deps = [...out]
  deps.sort((a, b) => {
    const ta = (DEPENDENCY_TAGS[a] || []).length > 0 ? 0 : 1
    const tb = (DEPENDENCY_TAGS[b] || []).length > 0 ? 0 : 1
    return ta - tb || a.localeCompare(b)
  })
  return deps.slice(0, MAX_DEPENDENCIES)
}

const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'target', 'vendor', 'coverage', '__pycache__', '.git', '.next', '.venv'])

function isProjectDir(name) {
  return !name.startsWith('.') && !SKIP_DIRS.has(name.toLowerCase())
}

function expandWorkspaceGlob(root, pattern, results) {
  const clean = String(pattern || '').trim().replace(/^\.\//, '').replace(/\/$/, '')
  if (!clean || clean.startsWith('!')) return
  const parts = clean.split('/')
  let current = [root]
  for (let i = 0; i < parts.length && results.size < 16; i++) {
    const part = parts[i]
    const next = []
    for (const dir of current) {
      let entries
      try { entries = readdirSync(dir, { withFileTypes: true }) } catch { continue }
      const matched = entries.filter(entry => entry.isDirectory() && isProjectDir(entry.name) &&
        (part === '*' || part === '**' || entry.name.toLowerCase() === part.toLowerCase()))
      for (const entry of matched) {
        const full = join(dir, entry.name)
        if (i === parts.length - 1) results.add(full)
        else if (part === '**' && i < parts.length - 2) next.push(full, join(full, entry.name))
        else next.push(full)
      }
    }
    current = next
  }
}

function workspaceGlobs(root) {
  const globs = []
  const yaml = safeText(join(root, 'pnpm-workspace.yaml'), 100000)
  for (const line of yaml.split(/\r?\n/)) {
    const match = line.match(/^\s*-\s+['"]?([^'"#\r\n]+)['"]?/)
    if (match) globs.push(match[1].trim())
  }
  const pkg = safeText(join(root, 'package.json'), 200000)
  if (pkg) {
    try {
      const parsed = JSON.parse(pkg)
      const list = Array.isArray(parsed.workspaces) ? parsed.workspaces
        : (parsed.workspaces && Array.isArray(parsed.workspaces.packages) ? parsed.workspaces.packages : [])
      for (const item of list) if (typeof item === 'string') globs.push(item)
    } catch {
      // Ignore malformed package.json; other signals still apply.
    }
  }
  return globs
}

function workspaceDirs(root) {
  const found = new Set()
  for (const glob of workspaceGlobs(root)) expandWorkspaceGlob(root, glob, found)
  if (!found.size) for (const pattern of ['apps/*', 'packages/*']) expandWorkspaceGlob(root, pattern, found)
  return [...found].slice(0, 16)
}

function hasWorkspaceConfig(root) {
  if (safeText(join(root, 'pnpm-workspace.yaml'), 100000)) return true
  if (safeText(join(root, 'lerna.json'), 100000)) return true
  if (safeText(join(root, 'nx.json'), 100000)) return true
  if (safeText(join(root, 'turbo.json'), 100000)) return true
  if (safeText(join(root, 'rush.json'), 100000)) return true
  const pkg = safeText(join(root, 'package.json'), 200000)
  if (pkg) {
    try {
      const parsed = JSON.parse(pkg)
      if (parsed.workspaces) return true
    } catch {
      // Ignore malformed package.json.
    }
  }
  return false
}

function tagStrength(tag, evidence) {
  return (evidence[tag] || []).reduce((sum, signal) => sum + signalWeight(signal), 0)
}

function strongStrength(tag, evidence) {
  return (evidence[tag] || []).reduce((sum, signal) => sum + (signal.startsWith('doc:') || signal.startsWith('os:') ? 0 : signalWeight(signal)), 0)
}

function detectStack(root, depList) {
  const tags = []
  const evidence = {}
  const add = (tag, signal) => {
    if (!KNOWN_TAGS.has(tag)) return
    if (!tags.includes(tag)) tags.push(tag)
    if (signal) {
      const list = evidence[tag] || (evidence[tag] = [])
      if (!list.includes(signal) && list.length < 6) list.push(signal)
    }
  }
  const entries = boundedEntries(root)
  const names = new Set(entries.map(entry => entry.name.toLowerCase()))
  const has = name => names.has(String(name).toLowerCase())
  const fileSignal = name => 'file:' + name
  const deps = new Set(depList || readDependencies(root))

  if (has('package.json')) add('node', fileSignal('package.json'))
  for (const name of ['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock']) {
    if (has(name)) add('node', fileSignal(name))
  }
  for (const name of ['pnpm-workspace.yaml', 'lerna.json', 'nx.json', 'turbo.json', 'rush.json']) {
    if (has(name)) add('monorepo', fileSignal(name))
  }
  if (has('tsconfig.json')) add('typescript', fileSignal('tsconfig.json'))
  for (const name of ['pyproject.toml', 'requirements.txt', 'pipfile', 'setup.py']) {
    if (has(name)) add('python', fileSignal(name))
  }
  if (has('go.mod')) add('go', fileSignal('go.mod'))
  if (has('cargo.toml')) add('rust', fileSignal('cargo.toml'))
  for (const name of ['pom.xml', 'build.gradle', 'build.gradle.kts']) {
    if (has(name)) add('java', fileSignal(name))
  }
  if (has('dockerfile')) { add('devops', fileSignal('Dockerfile')); add('docker', fileSignal('Dockerfile')) }
  for (const name of ['docker-compose.yml', 'compose.yaml']) {
    if (has(name)) { add('devops', fileSignal(name)); add('docker', fileSignal(name)) }
  }
  if (has('.dockerignore')) add('docker', fileSignal('.dockerignore'))
  if (has('.github') || has('.gitlab-ci.yml') || has('jenkinsfile')) add('devops', 'file:' + (has('.github') ? '.github' : has('.gitlab-ci.yml') ? '.gitlab-ci.yml' : 'Jenkinsfile'))
  if (has('k8s') || has('kube') || has('chart.yaml') || has('helm')) add('kubernetes', 'file:' + (has('k8s') ? 'k8s' : has('kube') ? 'kube' : has('chart.yaml') ? 'Chart.yaml' : 'helm'))
  if (has('.env.example')) add('security', fileSignal('.env.example'))
  if (has('security.md')) add('security', fileSignal('SECURITY.md'))
  if (has('pytest.ini') || has('tox.ini')) add('test', 'file:' + (has('pytest.ini') ? 'pytest.ini' : 'tox.ini'))
  for (const name of ['vitest.config.ts', 'vitest.config.js', 'jest.config.js', 'jest.config.ts']) {
    if (has(name)) add('test', fileSignal(name))
  }
  if (has('tests') || has('test') || has('__tests__')) add('test', 'dir:tests')
  if (has('migrations') || has('schema.sql') || has('prisma')) add('database', 'dir:schema')
  if (has('mkdocs.yml') || entries.some(entry => /^docusaurus\.config\./i.test(entry.name))) add('docs', 'file:docs-config')
  if (has('docs') || has('doc')) add('docs', 'dir:docs')
  if (has('agents.md')) add('agent', fileSignal('AGENTS.md'))
  if (has('claude.md')) add('agent', fileSignal('CLAUDE.md'))
  if (has('bin')) add('terminal', 'dir:bin')
  if (has('.git') || has('.gitignore') || has('.gitmodules')) add('git', 'file:git')
  const extensions = collectExtensions(root, MAX_DEPTH)
  const count = (...keys) => keys.reduce((sum, key) => sum + (extensions[key] || 0), 0)
  if (count('tsx', 'jsx', 'vue', 'svelte', 'html') > 0) add('frontend', 'ext:ui')
  if (count('vue') > 0) add('vue', 'ext:.vue')
  if (count('ts') > 3) add('typescript', 'ext:.ts')
  if (count('py') > 2) add('python', 'ext:.py')
  if (count('go') > 2) add('go', 'ext:.go')
  if (count('rs') > 2) add('rust', 'ext:.rs')
  if (count('java') > 2) add('java', 'ext:.java')
  if (count('ipynb') > 0) add('data', 'ext:.ipynb')
  if (count('test', 'spec') > 0) add('test', 'ext:test/spec')
  if (count('sql') > 0) add('database', 'ext:.sql')
  if (count('mdx') > 0) add('docs', 'ext:.mdx')
  if (count('sh') > 2) add('terminal', 'ext:.sh')
  if (count('ps1') > 0) add('windows', 'ext:.ps1')
  if (count('tf') > 0) add('devops', 'ext:.tf')

  for (const name of ['AGENTS.md', 'CLAUDE.md', 'README.md']) {
    const text = safeText(join(root, name), 20000).toLowerCase()
    if (!text) continue
    if (/\b(react|next\.js|vue|svelte|tailwind)\b/.test(text)) add('frontend', 'doc:' + name)
    if (/\b(fastapi|django|flask|pytorch)\b/.test(text)) add('python', 'doc:' + name)
    if (/\b(kubernetes|docker compose|github actions)\b/.test(text)) add('devops', 'doc:' + name)
    if (/\b(subagent|mcp server|agent preset)\b/.test(text)) add('agent', 'doc:' + name)
  }

  for (const dep of deps) {
    for (const tag of DEPENDENCY_TAGS[dep] || []) add(tag, 'dep:' + dep)
  }
  if (platform() === 'win32' && tags.length) add('windows', 'os:win32')
  const strengths = {}
  for (const tag of tags) strengths[tag] = tagStrength(tag, evidence)
  if (!tags.length) {
    tags.push('general')
    evidence.general = ['fallback:no-signals']
    strengths.general = 0
  } else {
    tags.sort((a, b) => strengths[b] - strengths[a] || a.localeCompare(b))
  }
  return { tags, evidence, strengths }
}

function normalizeInstalled(name) {
  return String(name || '').trim().toLowerCase().replace(/^@[^/]+\//, '')
}

const PATCH_MATCHER = /^\s*-\s+id:\s*['"]?([^\s'"#]+)['"]?\s*(?:\r?\n[ \t]*name:\s*['"]?([^'"#\r\n]+)['"]?)?/gm

function resolveProfileDir(dir) {
  try {
    return realpathSync(dir)
  } catch {
    return dir
  }
}

function isProfileFile(path) {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function activeProfileDirs() {
  const home = join(homedir(), '.dsh')
  const profilesHome = join(home, 'profiles')
  const dirs = []
  const add = dir => {
    if (!dir) return
    const resolved = resolveProfileDir(dir)
    if (resolved && !dirs.includes(resolved)) dirs.push(resolved)
  }
  if (process.env.DSH_PROFILE_DIR) add(process.env.DSH_PROFILE_DIR)
  let explicit = Boolean(process.env.DSH_PROFILE_DIR)
  for (const marker of ['active-profile.json', 'profile.json', 'profiles/active.json']) {
    const text = safeProfileText(join(home, marker), 20000)
    if (!text) continue
    try {
      const parsed = JSON.parse(text)
      const active = typeof parsed === 'string' ? parsed
        : (parsed && (parsed.profile || parsed.active || parsed.activeProfile || parsed.name))
      if (typeof active === 'string' && active && !active.includes('..')) {
        add(isAbsolute(active) ? active : join(profilesHome, active))
        explicit = true
      }
    } catch {
      // Ignore malformed profile markers.
    }
  }
  if (!explicit) {
    add(join(profilesHome, 'desktop'))
    try {
      for (const entry of readdirSync(profilesHome, { withFileTypes: true })) {
        if (!entry.isDirectory() && !entry.isSymbolicLink()) continue
        const dir = join(profilesHome, entry.name)
        if (isProfileFile(join(dir, 'cordis.patch.yml')) || isProfileFile(join(dir, 'package.json'))) add(dir)
      }
    } catch {
      // Ignore unreadable profiles directory.
    }
  }
  return dirs
}

function collectPatchNames(text, found) {
  PATCH_MATCHER.lastIndex = 0
  let match
  while ((match = PATCH_MATCHER.exec(text))) {
    if (match[1]) found.add(normalizeInstalled(match[1]))
    if (match[2]) found.add(normalizeInstalled(match[2]))
  }
}

function collectPatchJsonNames(value, found) {
  if (Array.isArray(value)) {
    for (const entry of value) collectPatchJsonNames(entry, found)
    return
  }
  if (!value || typeof value !== 'object') return
  if (value.id) found.add(normalizeInstalled(value.id))
  if (value.name) found.add(normalizeInstalled(value.name))
  for (const key of ['insert', 'entries', 'bundles', 'items']) {
    if (value[key]) collectPatchJsonNames(value[key], found)
  }
}

function collectNodeModuleNames(dir, found) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    if (!entry.name.startsWith('@')) {
      found.add(normalizeInstalled(entry.name))
      continue
    }
    let nested
    try {
      nested = readdirSync(join(dir, entry.name), { withFileTypes: true })
    } catch {
      continue
    }
    for (const sub of nested) {
      if (sub.name.startsWith('.')) continue
      found.add(normalizeInstalled(entry.name + '/' + sub.name))
    }
  }
}

function collectProfileNames(profileDir, found) {
  let files = []
  try {
    files = readdirSync(profileDir, { withFileTypes: true })
  } catch {
    return
  }
  collectPatchNames(safeProfileText(join(profileDir, 'cordis.patch.yml'), 1000000), found)
  for (const entry of files) {
    if (!entry.isFile() && !entry.isSymbolicLink()) continue
    if (/\.cordis\.patch\.ya?ml$/i.test(entry.name) && entry.name !== 'cordis.patch.yml') {
      collectPatchNames(safeProfileText(join(profileDir, entry.name), 1000000), found)
    } else if (/\.cordis\.patch\.json$/i.test(entry.name)) {
      try {
        collectPatchJsonNames(JSON.parse(safeProfileText(join(profileDir, entry.name), 1000000) || '[]'), found)
      } catch {
        // Ignore malformed profile patches.
      }
    }
  }
  try {
    const pkg = JSON.parse(safeProfileText(join(profileDir, 'package.json'), 500000) || '{}')
    const names = [
      ...Object.keys(pkg.dependencies || {}),
      ...Object.keys(pkg.devDependencies || {}),
      ...((pkg.dsh && pkg.dsh.profile && pkg.dsh.profile.bundles) || [])
    ]
    for (const name of names) found.add(normalizeInstalled(name))
  } catch {
    // Ignore malformed profile manifests.
  }
  collectNodeModuleNames(join(profileDir, 'node_modules'), found)
}

function installedNames() {
  const found = new Set()
  for (const profileDir of activeProfileDirs()) collectProfileNames(profileDir, found)
  collectNodeModuleNames(join(homedir(), '.dsh', 'profiles', 'node_modules'), found)
  return found
}

function isInstalledItem(item, installed) {
  const repoName = String(item.repo || '').split('/').pop().toLowerCase()
  return installed.has(normalizeInstalled(item.id)) || installed.has(normalizeInstalled(repoName)) || installed.has(normalizeInstalled(item.name))
}

export function score(item, tags, installed, deps, evidence, strengths, includeInstalled, dismissed) {
  const specificTags = (item.stacks || []).filter(tag => tag !== 'all')
  const matchedTags = specificTags.filter(tag => tags.includes(tag))
  const matchedDeps = (deps || []).filter(dep =>
    (DEPENDENCY_TAGS[dep] || []).some(tag => matchedTags.includes(tag))
  )
  const signals = []
  for (const tag of matchedTags) {
    for (const signal of (evidence && evidence[tag]) || []) {
      if (!signals.includes(signal)) signals.push(signal)
    }
  }
  const generic = (item.stacks || []).includes('all') ? 1 : 0
  const strongTags = matchedTags.filter(tag => strongStrength(tag, evidence) >= 1)
  const base = strongTags.length ? 8 + 12 / specificTags.length : generic * 0.5
  const evidenceBonus = strongTags.length
    ? Math.min(4, strongTags.reduce((sum, tag) => sum + Math.min(2, ((strengths && strengths[tag]) || 0) * 0.5), 0))
    : 0
  const popularity = Math.min(3, Math.log10(1 + (item.stars || 0)))
  const verifiedBonus = item.verified ? 1 : 0
  const riskPenalty = item.risk === 'unknown' ? 2 : 0
  const isInstalled = isInstalledItem(item, installed)
  const installedPenalty = isInstalled && !includeInstalled ? 100 : 0
  const dismissedPenalty = dismissed && dismissed.has(normalizeInstalled(item.id)) ? 12 : 0
  const value = base + evidenceBonus + popularity + verifiedBonus - riskPenalty - installedPenalty - dismissedPenalty
  return {
    tier: strongTags.length > 0 ? 1 : 0,
    value,
    matchedTags,
    strongTags,
    matchedDeps,
    signals,
    isInstalled,
    breakdown: {
      base: Number(base.toFixed(2)),
      evidenceBonus: Number(evidenceBonus.toFixed(2)),
      popularity: Number(popularity.toFixed(2)),
      verifiedBonus,
      riskPenalty,
      installedPenalty,
      dismissedPenalty
    }
  }
}

const SEARCH_ALIASES = {
  '前端': ['frontend', 'react', 'vue', 'typescript'],
  '网页': ['frontend', 'browser'], '界面': ['frontend'], 'ui': ['frontend'],
  '数据库': ['database', 'data'], '数据': ['data', 'database'], 'sql': ['database', 'data'], '存储': ['database', 'data'],
  '浏览器': ['browser'], '容器': ['docker', 'kubernetes'], 'docker': ['docker', 'devops'],
  'k8s': ['kubernetes'], 'kubernetes': ['kubernetes', 'devops'], '编排': ['kubernetes', 'docker'],
  '运维': ['devops', 'docker', 'kubernetes'], '监控': ['devops', 'data'], '日志': ['devops', 'data'],
  '测试': ['test'], '安全': ['security'], '漏洞': ['security'], '审计': ['security'],
  '终端': ['terminal'], '命令行': ['terminal'], 'shell': ['terminal'],
  '文档': ['docs'], '智能体': ['agent'], '人工智能': ['agent', 'data'], 'ai': ['agent', 'data'],
  'windows': ['windows', 'desktop'], '桌面': ['desktop', 'windows'], '窗口': ['windows', 'desktop'],
  'git': ['git'], '版本控制': ['git'], 'python': ['python'], 'py': ['python'],
  'node': ['node', 'typescript', 'frontend'], 'nodejs': ['node', 'typescript'],
  'javascript': ['node', 'frontend', 'typescript'], 'js': ['node', 'frontend'],
  'typescript': ['typescript', 'frontend', 'node'], 'ts': ['typescript', 'frontend'],
  'go': ['go'], 'golang': ['go'], 'rust': ['rust'], 'vue': ['vue', 'frontend'], 'react': ['react', 'frontend'],
  '性能': ['devops', 'data'], '调试': ['devops', 'terminal'], '效率': ['devops', 'terminal', 'docs']
}

const QUERY_ALIASES = { ...SEARCH_ALIASES, ...loadAliases() }

function hasDirectNameHit(token) {
  return CATALOG.some(item => String(item.name || '').toLowerCase().includes(token) || String(item.id || '').toLowerCase().includes(token))
}

export function expandQuery(query) {
  return String(query || '').toLowerCase().split(/\s+/).map(token => token.trim()).filter(Boolean).map(token => {
    const terms = new Set([token])
    if (!hasDirectNameHit(token)) for (const alias of QUERY_ALIASES[token] || []) terms.add(alias)
    return [...terms]
  })
}

function editDistance(a, b, max) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const curr = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (curr[j] < rowMin) rowMin = curr[j]
    }
    if (rowMin > max) return max + 1
    prev = curr
  }
  return prev[b.length]
}

function fuzzyContains(haystack, needle) {
  if (haystack.includes(needle)) return true
  if (needle.length < 5) return false
  const maxDist = needle.length >= 8 ? 2 : 1
  return haystack.split(/[^a-z0-9\u4e00-\u9fa5]+/i).some(word =>
    Math.abs(word.length - needle.length) <= maxDist && editDistance(word, needle, maxDist) <= maxDist
  )
}

function matchesQuery(item, query) {
  const groups = expandQuery(query)
  if (!groups.length) return true
  const shortFields = [item.id, item.name, item.category, item.repo, ...(item.stacks || [])]
    .map(value => String(value || '').toLowerCase())
  const longFields = [item.why, item.whyEn].map(value => String(value || '').toLowerCase())
  return groups.every(terms => terms.some(term =>
    shortFields.some(field => fuzzyContains(field, term)) || longFields.some(field => field.includes(term))
  ))
}

const PROJECT_MANIFESTS = new Set([
  'package.json', 'pyproject.toml', 'requirements.txt', 'pipfile', 'setup.py',
  'go.mod', 'cargo.toml', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'dockerfile', 'compose.yaml'
])
const MANIFEST_WEIGHT = {
  'package.json': 3, 'pyproject.toml': 3, 'go.mod': 3, 'cargo.toml': 3,
  'pom.xml': 3, 'build.gradle': 3, 'build.gradle.kts': 3,
  'requirements.txt': 2, 'pipfile': 2, 'setup.py': 2, 'dockerfile': 2, 'compose.yaml': 2
}

function findNestedProject(root) {
  try {
    if (hasWorkspaceConfig(root)) return null
    const queue = [{ dir: root, depth: 0 }]
    let best = null
    let visited = 0
    while (queue.length && visited < 40) {
      const current = queue.shift()
      let entries
      try { entries = readdirSync(current.dir, { withFileTypes: true }) } catch { continue }
      const dirs = entries.filter(entry => entry.isDirectory() && isProjectDir(entry.name))
        .sort((a, b) => a.name.localeCompare(b.name))
      for (const entry of dirs) {
        if (++visited > 40) break
        const dir = join(current.dir, entry.name)
        let childFiles
        try { childFiles = readdirSync(dir, { withFileTypes: true }) } catch { continue }
        const score = childFiles.reduce((sum, file) => {
          if (!file.isFile()) return sum
          return sum + (MANIFEST_WEIGHT[file.name.toLowerCase()] || (PROJECT_MANIFESTS.has(file.name.toLowerCase()) ? 1 : 0))
        }, 0)
        if (score >= 2 && (!best || score > best.score || (score === best.score && current.depth < best.depth))) {
          best = { dir, score, depth: current.depth + 1 }
        }
        if (current.depth + 1 < MAX_DEPTH) queue.push({ dir, depth: current.depth + 1 })
      }
    }
    return best ? best.dir : null
  } catch {
    // Unreadable root: stay with the original scan root.
  }
  return null
}

const GENERIC_META_CATEGORIES = new Set(['清单', '桌面', '市场', '发现', '预设', 'List', 'Desktop', 'Market', 'Discovery', 'Preset'])

function repoOwner(item) {
  const match = /^https?:\/\/[^/]+\/([^/]+)\//i.exec(String(item.repo || ''))
  return match ? match[1].toLowerCase() : ''
}

function normalizeDismissed(input) {
  if (!Array.isArray(input)) return new Set()
  return new Set(input.slice(0, 200).filter(value => typeof value === 'string').map(normalizeInstalled))
}

export function rankPool(pool, tags, deps, evidence, strengths, installed, opts) {
  const dismissed = normalizeDismissed(opts && opts.dismissed)
  const options = opts || {}
  const ranked = pool
    .map(item => ({ item, ...score(item, tags, installed, deps, evidence, strengths, options.includeInstalled, dismissed) }))
    .sort((a, b) => b.tier - a.tier || (b.value + b.breakdown.dismissedPenalty) - (a.value + a.breakdown.dismissedPenalty) || (b.item.stars || 0) - (a.item.stars || 0) || a.item.id.localeCompare(b.item.id))
  const usedCategories = new Map()
  const usedOwners = new Map()
  for (const entry of ranked) {
    const category = String(entry.item.category || '').toLowerCase()
    const owner = repoOwner(entry.item)
    const sameCategory = category ? (usedCategories.get(category) || 0) : 0
    const sameOwner = owner ? (usedOwners.get(owner) || 0) : 0
    const diversityPenalty = Math.min(10, sameCategory + sameOwner * 6)
    entry.value -= diversityPenalty
    entry.breakdown.diversityPenalty = diversityPenalty
    entry.diversity = { sameCategory, sameOwner }
    if (category) usedCategories.set(category, sameCategory + 1)
    if (owner) usedOwners.set(owner, sameOwner + 1)
  }
  return ranked.sort((a, b) => b.tier - a.tier || b.value - a.value || (b.item.stars || 0) - (a.item.stars || 0) || a.item.id.localeCompare(b.item.id))
}

export function pickFromRanked(ranked, count, opts) {
  const cap = count >= 4 ? 2 : 1
  const picked = []
  const used = new Map()
  for (const entry of ranked) {
    const cat = String(entry.item.category || '')
    const categoryCap = entry.tier === 0 && GENERIC_META_CATEGORIES.has(cat) ? 1 : cap
    if ((used.get(cat) || 0) >= categoryCap) continue
    picked.push(entry)
    used.set(cat, (used.get(cat) || 0) + 1)
    if (picked.length === count) break
  }
  for (const entry of ranked) {
    if (picked.length === count) break
    if (!picked.includes(entry)) picked.push(entry)
  }
  return picked
}

function readMemberDependencies(dir) {
  const out = new Set()
  for (const [kind, files] of Object.entries(DEPENDENCY_FILES)) {
    const text = files.map(name => safeText(join(dir, name), 100000)).find(Boolean)
    if (!text) continue
    const parser = { node: parsePackageDependencies, python: parsePyDependencies, go: parseGoDependencies, rust: parseRustDependencies }[kind]
    if (parser) for (const dep of parser(text)) out.add(dep)
  }
  const deps = [...out]
  deps.sort((a, b) => {
    const ta = (DEPENDENCY_TAGS[a] || []).length > 0 ? 0 : 1
    const tb = (DEPENDENCY_TAGS[b] || []).length > 0 ? 0 : 1
    return ta - tb || a.localeCompare(b)
  })
  return deps
}

function memberGroups(root, count, pool, installed, opts) {
  if (!hasWorkspaceConfig(root)) return null
  const dirs = workspaceDirs(root).filter(dir => {
    const deps = readMemberDependencies(dir)
    return detectStack(dir, deps).tags[0] !== 'general'
  }).slice(0, 6)
  if (dirs.length < 2) return null
  const rootDeps = readMemberDependencies(root)
  const groups = dirs.map(dir => {
    const ownDeps = readMemberDependencies(dir)
    const sharedDeps = rootDeps.filter(dep => !ownDeps.includes(dep))
    const deps = [...ownDeps, ...sharedDeps].slice(0, MAX_DEPENDENCIES)
    const detected = detectStack(dir, deps)
    return {
      dir: (dir.slice(root.length).replace(/^[\\/]+/, '') || basename(dir)).replace(/\\/g, '/'),
      absoluteDir: dir,
      tags: detected.tags,
      dependencies: deps,
      evidence: detected.evidence,
      strengths: detected.strengths,
      ranked: rankPool(pool, detected.tags, deps, detected.evidence, detected.strengths, installed, opts)
    }
  })
  const base = Math.floor(count / groups.length)
  const extra = count % groups.length
  const perGroup = groups.map((_, index) => count >= groups.length ? base + (index < extra ? 1 : 0) : (index < count ? 1 : 0))
  groups.forEach((group, index) => {
    group.picks = pickFromRanked(group.ranked, perGroup[index], opts)
  })
  const interleaved = []
  const maxPerGroup = Math.max(0, ...perGroup)
  for (let i = 0; i < maxPerGroup; i++) {
    for (const group of groups) {
      if (group.picks[i]) interleaved.push(group.picks[i])
    }
  }
  return { groups: groups.filter(group => group.picks.length > 0), ranked: interleaved }
}

function recommend(root, limit, options) {
  const opts = options || {}
  const language = resolveLanguage(opts.language)
  let scanRoot = root
  let deps = readDependencies(scanRoot)
  let detected = detectStack(scanRoot, deps)
  if (detected.tags.length === 1 && detected.tags[0] === 'general') {
    const nested = findNestedProject(root)
    if (nested) {
      const nestedDeps = readDependencies(nested)
      const nestedDetected = detectStack(nested, nestedDeps)
      if (nestedDetected.tags[0] !== 'general' || nestedDetected.tags.length > 1) {
        scanRoot = nested
        deps = nestedDeps
        detected = nestedDetected
      }
    }
  }
  const tags = detected.tags
  const evidence = detected.evidence
  const strengths = detected.strengths
  const installed = installedNames()
  const pluginCatalog = CATALOG.filter(item => !item.kind || item.kind === 'plugin')
  const resourceCatalog = CATALOG.filter(item => item.kind === 'app' || item.kind === 'list')
  const excluded = { installed: [], experimental: 0, unverified: 0, search: 0, resources: resourceCatalog.length }
  for (const item of pluginCatalog) {
    if (isInstalledItem(item, installed)) excluded.installed.push(item.name)
    if (item.risk === 'experimental') excluded.experimental += 1
    if (!item.verified || item.risk === 'unknown') excluded.unverified += 1
    if (!matchesQuery(item, opts.search)) excluded.search += 1
  }
  const pool = pluginCatalog.filter(item =>
    (opts.includeExperimental || item.risk !== 'experimental') &&
    (opts.includeUnverified || (item.verified && item.risk !== 'unknown')) &&
    (opts.includeInstalled || !isInstalledItem(item, installed)) &&
    matchesQuery(item, opts.search)
  )
  const resources = resourceCatalog
    .filter(item =>
      (opts.includeExperimental || item.risk !== 'experimental') &&
      (opts.includeUnverified || (item.verified && item.risk !== 'unknown')) &&
      matchesQuery(item, opts.search)
    )
    .map(item => {
      const matchedTags = (item.stacks || []).filter(tag => tag !== 'all' && tags.includes(tag))
      const strongTags = matchedTags.filter(tag => strongStrength(tag, evidence) >= 1)
      return {
        item,
        value: strongTags.length * 2 + matchedTags.length + Math.min(3, Math.log10(1 + (item.stars || 0)))
      }
    })
    .sort((a, b) => b.value - a.value || (b.item.stars || 0) - (a.item.stars || 0) || a.item.id.localeCompare(b.item.id))
    .slice(0, 6)
    .map(({ item }) => ({
      id: item.id,
      name: item.name,
      repo: item.repo,
      why: reasonFor(item, language),
      install: installFor(item, language),
      kind: item.kind,
      stars: item.stars || 0,
      verified: Boolean(item.verified)
    }))
  const count = Math.max(1, Math.min(opts.limit || DEFAULT_LIMIT, MAX_LIMIT))
  const grouped = memberGroups(scanRoot, count, pool, installed, opts)
  const ranked = grouped ? pickFromRanked(grouped.ranked, count, opts) : pickFromRanked(rankPool(pool, tags, deps, evidence, strengths, installed, opts), count, opts)
  const groupViews = grouped ? grouped.groups.map(group => ({
    dir: group.dir,
    stack: group.tags,
    dependencies: group.dependencies,
    recommendations: group.picks.map(entry => ({
      id: entry.item.id,
      name: entry.item.name,
      repo: entry.item.repo,
      why: reasonFor(entry.item, resolveLanguage(opts.language)),
      install: installFor(entry.item, resolveLanguage(opts.language)),
      source: sourceFor(entry.item, resolveLanguage(opts.language)),
      category: String(entry.item.category || ''),
      risk: String(entry.item.risk || 'unknown'),
      stars: entry.item.stars || 0,
      verified: Boolean(entry.item.verified),
      matchedTags: entry.matchedTags,
      matchedDeps: entry.matchedDeps,
      signals: entry.signals,
      score: Number(entry.value.toFixed(2)),
      tier: entry.tier
    }))
  })) : []
  return { tags, deps, evidence, strengths, excluded, ranked, items: ranked.map(entry => entry.item), resources, scanRoot, groups: groupViews }
}

function resolveLanguage(language) {
  if (language === 'zh' || language === 'en') return language
  const env = (process.env.LANG || process.env.LC_ALL || '').toLowerCase()
  return env.includes('zh') ? 'zh' : 'en'
}

function reasonFor(item, language) {
  return language === 'en' ? (item.whyEn || item.why) : item.why
}

function installFor(item, language) {
  return language === 'en' ? (item.installEn || item.install) : item.install
}

function sourceFor(item, language) {
  return language === 'en' ? (item.sourceEn || item.source) : item.source
}

function escapeCell(value) {
  return String(value == null ? '' : value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function label(language, zh, en) {
  return language === 'en' ? en : zh
}

function excludedLine(excluded, language) {
  if (!excluded) return ''
  const parts = []
  if (excluded.search) {
    parts.push(label(language, '关键词排除 ' + excluded.search + ' 个', excluded.search + ' outside search'))
  }
  if (excluded.installed && excluded.installed.length) {
    parts.push(label(language, '已安装跳过 ' + excluded.installed.length + ' 个', 'skipped ' + excluded.installed.length + ' installed'))
  }
  if (excluded.unverified) {
    parts.push(label(language, '默认池排除 ' + excluded.unverified + ' 个未核验/未知风险', 'excluded ' + excluded.unverified + ' unverified/unknown-risk'))
  }
  if (excluded.experimental) {
    parts.push(label(language, '实验性 ' + excluded.experimental + ' 个', excluded.experimental + ' experimental'))
  }
  if (excluded.resources) {
    parts.push(label(language, '相关项目 ' + excluded.resources + ' 个', excluded.resources + ' related projects'))
  }
  return parts.length ? label(language, '筛选明细', 'Filter') + ': ' + parts.join(' · ') : ''
}

function signalLine(entry, language) {
  const bits = []
  if (entry.matchedTags && entry.matchedTags.length) bits.push(entry.matchedTags.join(', '))
  if (entry.matchedDeps && entry.matchedDeps.length) {
    bits.push(label(language, '依赖', 'deps') + ':' + entry.matchedDeps.join(','))
  }
  if (entry.signals && entry.signals.length) bits.push(entry.signals.join(' '))
  if (entry.isInstalled) bits.push(label(language, '已安装', 'installed'))
  return bits.join(' · ') || label(language, '通用推荐', 'general')
}

function resourcesSection(resources, language) {
  if (!resources || !resources.length) return ''
  const lines = ['', '## ' + label(language, '相关项目', 'Related projects'), '']
  for (const item of resources) {
    const kind = item.kind === 'app' ? label(language, '应用', 'App') : label(language, '清单', 'List')
    lines.push('- [' + escapeCell(item.name) + '](' + item.repo + ') · ' + kind + (item.stars ? ' · ★ ' + item.stars : '') + ' — ' + escapeCell(item.why) + ' · ' + escapeCell(item.install))
  }
  return lines.join('\n')
}

function renderMarkdown(tags, items, language, compact, deps, options) {
  const opts = options || {}
  const excluded = opts.excluded
  const filterLine = excludedLine(excluded, language)
  const depLine = (deps && deps.length)
    ? label(language, '识别的依赖', 'Detected dependencies') + ': ' + deps.join(', ')
    : ''
  const groups = opts.groups && opts.groups.length >= 2 ? opts.groups : null
  if (compact) {
    const head = label(language, '栈', 'Stack') + ': ' + tags.join(', ')
    const lines = [depLine ? head + ' | ' + depLine : head, '']
    items.forEach((item, index) => {
      const extra = opts.explain && opts.ranked && opts.ranked[index]
        ? ' [' + signalLine(opts.ranked[index], language) + ']'
        : ''
      lines.push((index + 1) + '. ' + item.name + ' — ' + reasonFor(item, language) + extra)
    })
    if (filterLine) lines.push('', filterLine)
    if (opts.cardPath) lines.push('', label(language, '分享卡片', 'Card') + ': ' + opts.cardPath)
    const related = resourcesSection(opts.resources, language)
    if (related) lines.push(related)
    lines.push('', 'Repo: ' + REPO_URL)
    return lines.join('\n')
  }
  const lines = [
    '# DSH Radar',
    '',
    label(language, '识别的技术栈', 'Detected stack') + ': ' + tags.join(', ')
  ]
  if (opts.projectDir) lines.push(label(language, '项目目录', 'Project') + ': ' + opts.projectDir)
  if (depLine) lines.push('', depLine)
  lines.push(
    '',
    '| # | ' + label(language, '插件', 'Plugin') + ' | ' + label(language, '推荐理由', 'Why it fits') + ' | ' + label(language, '来源', 'Source') + ' | ' + label(language, '安装', 'Install') + ' |',
    '|---|---|---|---|---|'
  )
  if (groups) {
    groups.forEach(group => {
      lines.push('', '## ' + label(language, '项目', 'Project') + ': ' + group.dir, '', label(language, '技术栈', 'Stack') + ': ' + group.stack.join(', '), '')
      group.recommendations.forEach((item, index) => {
        lines.push((index + 1) + '. [' + escapeCell(item.name) + '](' + item.repo + ') — ' + escapeCell(item.why) + ' · ' + escapeCell(item.install))
      })
    })
  } else {
    items.forEach((item, index) => {
      const source = escapeCell(sourceFor(item, language)) + ' (' + label(language, '约', 'about') + ' ' + item.stars + ')'
      lines.push('| ' + (index + 1) + ' | [' + escapeCell(item.name) + '](' + item.repo + ') | ' + escapeCell(reasonFor(item, language)) + ' | ' + source + ' | ' + escapeCell(installFor(item, language)) + ' |')
    })
  }
  if (opts.explain && opts.ranked) {
    lines.push('', '## ' + label(language, '匹配信号', 'Match signals'))
    opts.ranked.forEach((entry, index) => {
      const at = entry.item.verifiedAt ? ' · ' + label(language, '核验于', 'verified') + ' ' + entry.item.verifiedAt : ''
      lines.push('- ' + (index + 1) + '. ' + entry.item.name + ': ' + signalLine(entry, language) + ' · ' + label(language, '分', 'score') + ' ' + entry.value.toFixed(1) + at)
    })
  }
  if (opts.explain && opts.ranked) {
    lines.push(label(language, '评分 = 匹配权重 + 证据强度 + 热度 + 核验状态（已安装 -100）', 'Score = tag fit + evidence strength + popularity + verification (installed -100)'))
  }
  if (filterLine) lines.push('', filterLine)
  if (opts.cardPath) lines.push('', label(language, '分享卡片', 'Card') + ': ' + opts.cardPath)
  const related = resourcesSection(opts.resources, language)
  if (related) lines.push(related)
  lines.push('', label(language, '不会自动安装。安装前请查看插件源码。', 'No automatic install. Review the source before adding a plugin.'), '', 'Generated by dsh-radar: ' + REPO_URL)
  return lines.join('\n')
}

function renderText(tags, items, language, deps, options) {
  const opts = options || {}
  const groups = opts.groups && opts.groups.length >= 2 ? opts.groups : null
  const lines = [label(language, '技术栈', 'Stack') + ': ' + tags.join(', ')]
  if (opts.projectDir) lines.push(label(language, '项目目录', 'Project') + ': ' + opts.projectDir)
  if (deps && deps.length) lines.push(label(language, '依赖', 'Dependencies') + ': ' + deps.join(', '))
  lines.push('')
  if (groups) {
    groups.forEach(group => {
      lines.push(label(language, '项目', 'Project') + ': ' + group.dir + ' [' + group.stack.join(', ') + ']')
      group.recommendations.forEach((item, index) => {
        lines.push((index + 1) + '. ' + item.name + ' — ' + item.why)
        if (opts.compact) return
        lines.push('   ' + item.repo)
        lines.push('   ' + item.install)
      })
      lines.push('')
    })
  } else {
    items.forEach((item, index) => {
      if (opts.compact) {
        lines.push((index + 1) + '. ' + item.name + ' — ' + reasonFor(item, language))
        return
      }
      lines.push((index + 1) + '. ' + item.name + ' — ' + reasonFor(item, language))
      if (opts.explain && opts.ranked && opts.ranked[index]) {
        lines.push('   ' + label(language, '信号', 'Signals') + ': ' + signalLine(opts.ranked[index], language))
      }
      lines.push('   ' + item.repo)
      lines.push('   ' + installFor(item, language))
      lines.push('')
    })
  }
  const filterLine = excludedLine(opts.excluded, language)
  if (filterLine) lines.push(filterLine, '')
  if (opts.cardPath) lines.push(label(language, '分享卡片', 'Card') + ': ' + opts.cardPath, '')
  const related = resourcesSection(opts.resources, language)
  if (related) lines.push(related, '')
  lines.push(label(language, '不会自动安装。安装前请查看插件源码。', 'No automatic install. Review the source before adding a plugin.'), '', 'dsh-radar: ' + REPO_URL)
  return lines.join('\n')
}

function truncateWidth(text, max) {
  let width = 0
  let out = ''
  for (const char of String(text)) {
    const step = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE10-\uFE19\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/.test(char) ? 2 : 1
    if (width + step > max) return out + '…'
    out += char
    width += step
  }
  return out
}

function renderSvg(tags, items, language, deps) {
  const height = 150 + items.length * 42
  const lines = []
  const summary = label(language, '技术栈', 'Stack') + ': ' + tags.join(' / ') +
    (deps && deps.length ? ' · ' + label(language, '依赖', 'deps') + ': ' + deps.slice(0, 4).join(', ') : '')
  lines.push('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="' + height + '" viewBox="0 0 640 ' + height + '" role="img" aria-label="DSH Radar recommendations">')
  lines.push('<title>DSH Radar</title>')
  lines.push('<desc>' + escapeXml(summary) + '</desc>')
  lines.push('<defs><linearGradient id="radar-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#101827"/><stop offset="100%" stop-color="#0b1324"/></linearGradient></defs>')
  lines.push('<rect width="640" height="' + height + '" rx="18" fill="url(#radar-bg)"/>')
  lines.push('<circle cx="596" cy="48" r="22" fill="#162a4a" opacity="0.7"/>')
  lines.push('<circle cx="596" cy="48" r="10" fill="none" stroke="#3ddc97" stroke-width="1.5"/>')
  lines.push('<circle cx="596" cy="48" r="3" fill="#3ddc97"/>')
  lines.push('<text x="36" y="52" fill="#e8f0ff" font-family="sans-serif" font-size="24" font-weight="700">DSH RADAR</text>')
  lines.push('<text x="36" y="80" fill="#8fb6ff" font-family="sans-serif" font-size="13">' + escapeXml(truncateWidth(summary, 92)) + '</text>')
  items.forEach((item, index) => {
    const y = 116 + index * 42
    lines.push('<circle cx="48" cy="' + (y - 4) + '" r="13" fill="#1d3358"/>')
    lines.push('<text x="48" y="' + y + '" fill="#3ddc97" font-family="sans-serif" font-size="12" font-weight="700" text-anchor="middle">' + (index + 1) + '</text>')
    lines.push('<text x="72" y="' + y + '" fill="#e8f0ff" font-family="sans-serif" font-size="15" font-weight="600">' + escapeXml(truncateWidth(item.name, 38)) + '</text>')
    const badge = (item.stars ? '★ ' + item.stars : '') + (item.verified ? ' · ✓' : '')
    lines.push('<text x="604" y="' + y + '" fill="#7f9bc4" font-family="sans-serif" font-size="10" text-anchor="end">' + escapeXml(badge) + '</text>')
    const why = reasonFor(item, language)
    const short = truncateWidth(why, 74)
    lines.push('<text x="72" y="' + (y + 16) + '" fill="#9ab0cc" font-family="sans-serif" font-size="11">' + escapeXml(short) + '</text>')
  })
  lines.push('<path d="M36 ' + (height - 34) + 'h568" stroke="#2b3b57" stroke-width="1"/>')
  lines.push('<text x="36" y="' + (height - 12) + '" fill="#6f88aa" font-family="sans-serif" font-size="11">' + escapeXml(REPO_URL) + '</text>')
  lines.push('<text x="604" y="' + (height - 12) + '" fill="#6f88aa" font-family="sans-serif" font-size="10" text-anchor="end">v' + VERSION + ' · ' + items.length + ' picks</text>')
  lines.push('</svg>')
  return lines.join('\n')
}

function writeCard(tags, items, language, write, deps, customPath) {
  if (write === false) return ''
  try {
    const file = customPath || join(homedir(), 'Downloads', 'dsh-radar', 'radar-card-' + Date.now() + '.svg')
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, renderSvg(tags, items, language, deps), 'utf8')
    return file
  } catch {
    return null
  }
}

export function apply(ctx) {
  ctx.effect(() => {
    const wd = ctx.workingDirectory

    const build = (agent, rawInput, options) => {
      const opts = options || {}
      let root = agent && agent.session && wd ? wd.get(agent.session) : process.cwd()
      const input = String(rawInput || '').trim()
      // Accept POSIX-style absolute paths (including file URL pathname on win32,
      // e.g. /C:/repo) and native Windows drive paths as an explicit workspace root.
      let candidate = input
      if (/^\/[A-Za-z]:[\\/]/.test(candidate)) candidate = candidate.slice(1)
      try {
        if (candidate && statSync(candidate).isDirectory()) root = candidate
      } catch {
        // Missing or unreadable path: keep the workspace root.
      }
      const language = resolveLanguage(opts.language)
      const result = recommend(root, opts.limit, opts)
      const renderOpts = {
        explain: Boolean(opts.explain),
        compact: Boolean(opts.compact),
        ranked: result.ranked,
        excluded: result.excluded,
        groups: result.groups,
        resources: result.resources,
        projectDir: result.scanRoot !== root ? basename(result.scanRoot) : ''
      }
      const cardPath = writeCard(result.tags, result.items, language, opts.card, result.deps, opts.cardPath)
      renderOpts.cardPath = cardPath
      const markdown = renderMarkdown(result.tags, result.items, language, Boolean(opts.compact), result.deps, renderOpts)
      const recommendations = result.items.map((item, index) => {
        const entry = result.ranked[index]
        return {
          id: item.id,
          name: item.name,
          repo: item.repo,
          why: reasonFor(item, language),
          install: installFor(item, language),
          source: sourceFor(item, language),
          category: String(item.category || ''),
          risk: String(item.risk || 'unknown'),
          stars: item.stars || 0,
          verified: Boolean(item.verified),
          verifiedAt: item.verifiedAt || '',
          matchedTags: entry.matchedTags,
          strongTags: entry.strongTags,
          matchedDeps: entry.matchedDeps,
          signals: entry.signals,
          score: Number(entry.value.toFixed(2)),
          scoreBreakdown: entry.breakdown,
          tier: entry.tier
        }
      })
      const report = {
        repo: REPO_URL,
        version: VERSION,
        generatedAt: new Date().toISOString(),
        language,
        query: opts.search || '',
        searchTerms: [...new Set(expandQuery(opts.search).flat())],
        stack: result.tags,
        scanRoot: result.scanRoot,
        projectDir: renderOpts.projectDir,
        dependencies: result.deps,
        evidence: result.evidence,
        excluded: result.excluded,
        cardPath,
        groups: result.groups,
        resources: result.resources,
        installCommands: recommendations.map(item => item.install),
        recommendations
      }
      const format = ['json', 'text', 'ui'].includes(opts.format) ? opts.format : 'markdown'
      return {
        stack: result.tags,
        dependencies: result.deps,
        evidence: result.evidence,
        excluded: result.excluded,
        installCommands: report.installCommands,
        resources: result.resources,
        markdown,
        text: renderText(result.tags, result.items, language, result.deps, renderOpts),
        json: JSON.stringify(report, null, 2),
        format,
        cardPath,
        language,
        recommendations
      }
    }

    const offCommand = ctx.commands.register({
      name: 'radar',
      description: '按项目技术栈推荐 DSH 插件并生成分享卡片。',
      input: { hint: '可选：工作区路径；--limit 1-10；--lang zh|en；--search 关键词；--dismissed id1,id2；--card-path 路径；--compact；--no-card；--experimental；--unverified；--include-installed；--explain；--format json|markdown|text|ui（默认 text；ui 为单行 JSON 供可视化界面使用）' },
      handler(invocation) {
        try {
          const raw = String(invocation.rawInput || '')
          const opts = {}
          const limitMatch = /--limit\s+(\d+)/i.exec(raw)
          if (limitMatch) opts.limit = Number(limitMatch[1])
          const formatMatch = /--format\s+(json|text|markdown|ui)/i.exec(raw)
          if (formatMatch) opts.format = formatMatch[1].toLowerCase()
          const searchMatch = /--search\s+(['"]?)(.+?)\1(?=\s+--|\s*$)/i.exec(raw)
          if (searchMatch) opts.search = searchMatch[2].trim()
          const cardPathMatch = /--card-path\s+(['"]?)(.+?)\1(?=\s+--|\s*$)/i.exec(raw)
          if (cardPathMatch) opts.cardPath = cardPathMatch[2].trim()
          const dismissedMatch = /--dismissed\s+([^\s]+)/i.exec(raw)
          if (dismissedMatch) opts.dismissed = dismissedMatch[1].split(',').filter(Boolean)
          const path = raw
            .replace(/--limit\s+\d+/gi, '')
            .replace(/--format\s+\S+/gi, '')
            .replace(/--search\s+(['"]?)(.+?)\1(?=\s+--|\s*$)/gi, '')
            .replace(/--card-path\s+(['"]?)(.+?)\1(?=\s+--|\s*$)/gi, '')
            .replace(/--dismissed\s+\S+/gi, '')
            .replace(/--include-installed/gi, '')
            .replace(/--\S+/g, '').trim()
          if (/--lang\s+en/i.test(raw)) opts.language = 'en'
          if (/--lang\s+zh/i.test(raw)) opts.language = 'zh'
          if (/--compact/i.test(raw)) opts.compact = true
          if (/--no-card/i.test(raw)) opts.card = false
          if (/--experimental/i.test(raw)) opts.includeExperimental = true
          if (/--unverified/i.test(raw)) opts.includeUnverified = true
          if (/--include-installed/i.test(raw)) opts.includeInstalled = true
          if (/--explain/i.test(raw)) opts.explain = true
          if (!opts.format) opts.format = 'text'
          const value = build(invocation.agent, path, opts)
          const text = value.format === 'ui'
            ? value.json.replace(/\s+/g, ' ')
            : value.format === 'json' ? value.json : value.format === 'markdown' ? value.markdown : value.text
          return { kind: 'success', text }
        } catch (error) {
          return { kind: 'error', text: 'radar: ' + (error && error.message ? error.message : String(error)) }
        }
      }
    })

    const offTool = ctx.tools.register({
      name: 'radar_recommend',
      description: 'Scan the current workspace stack and recommend verified, low-risk DSH plugins. Returns evidence, match signals, install commands and a local SVG card path. Does not install anything.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'number', minimum: 1, maximum: MAX_LIMIT, description: 'Number of recommendations, 1 to 10. Defaults to 5.' },
          includeExperimental: { type: 'boolean', description: 'Include plugins marked experimental. Defaults to false.' },
          includeUnverified: { type: 'boolean', description: 'Include unverified or unknown-risk plugins. Defaults to false.' },
          includeInstalled: { type: 'boolean', description: 'Include plugins already installed in the active DSH profile. Defaults to false.' },
          language: { type: 'string', enum: ['zh', 'en', 'auto'], description: 'Output language. Defaults to auto from LANG.' },
          compact: { type: 'boolean', description: 'Return a short list instead of a table. Defaults to false.' },
          card: { type: 'boolean', description: 'Write an SVG share card. Defaults to true.' },
          explain: { type: 'boolean', description: 'Include matched tags, dependencies, file signals and score for each recommendation. Defaults to false.' },
          format: { type: 'string', enum: ['markdown', 'json', 'text'], description: 'Rendered output format. Defaults to markdown. json includes evidence, excluded counts and installCommands.' },
          search: { type: 'string', description: 'Filter plugins by keyword, Chinese/English stack alias (e.g. 前端, 数据库, 容器, docker) or fuzzy name match.' },
          dismissed: { type: 'array', items: { type: 'string' }, description: 'Plugin ids marked not interested locally; downweighted in ranking. Defaults to empty.' }
        },
        additionalProperties: false
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            stack: { type: 'array', items: { type: 'string' } },
            dependencies: { type: 'array', items: { type: 'string' } },
            evidence: { type: 'object', additionalProperties: true },
            excluded: {
              type: 'object',
              properties: {
                installed: { type: 'array', items: { type: 'string' } },
                experimental: { type: 'number' },
                unverified: { type: 'number' },
                search: { type: 'number' },
                resources: { type: 'number' }
              },
              required: ['installed', 'experimental', 'unverified', 'search', 'resources'],
              additionalProperties: false
            },
            installCommands: { type: 'array', items: { type: 'string' } },
            resources: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  repo: { type: 'string' },
                  why: { type: 'string' },
                  install: { type: 'string' },
                  kind: { type: 'string' },
                  stars: { type: 'number' },
                  verified: { type: 'boolean' }
                },
                required: ['id', 'name', 'repo', 'why', 'install', 'kind', 'stars', 'verified'],
                additionalProperties: false
              }
            },
            markdown: { type: 'string' },
            text: { type: 'string' },
            json: { type: 'string' },
            format: { type: 'string' },
            cardPath: { type: 'string' },
            language: { type: 'string' },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  repo: { type: 'string' },
                  why: { type: 'string' },
                  install: { type: 'string' },
                  source: { type: 'string' },
                  category: { type: 'string' },
                  risk: { type: 'string' },
                  stars: { type: 'number' },
                  verified: { type: 'boolean' },
                  verifiedAt: { type: 'string' },
                  matchedTags: { type: 'array', items: { type: 'string' } },
                  strongTags: { type: 'array', items: { type: 'string' } },
                  matchedDeps: { type: 'array', items: { type: 'string' } },
                  signals: { type: 'array', items: { type: 'string' } },
                  score: { type: 'number' },
                  scoreBreakdown: {
                    type: 'object',
                    properties: {
                      base: { type: 'number' },
                      evidenceBonus: { type: 'number' },
                      popularity: { type: 'number' },
                      verifiedBonus: { type: 'number' },
                      riskPenalty: { type: 'number' },
                      installedPenalty: { type: 'number' },
                      dismissedPenalty: { type: 'number' },
                      diversityPenalty: { type: 'number' }
                    },
                    required: ['base', 'evidenceBonus', 'popularity', 'verifiedBonus', 'riskPenalty', 'installedPenalty', 'dismissedPenalty', 'diversityPenalty'],
                    additionalProperties: false
                  },
                  tier: { type: 'number' }
                },
                additionalProperties: false
              }
            }
          },
          required: ['stack', 'dependencies', 'evidence', 'excluded', 'installCommands', 'resources', 'markdown', 'text', 'json', 'format', 'cardPath', 'language', 'recommendations'],
          additionalProperties: false
        },
        render(_args, value) {
          const text = value.format === 'json' ? value.json : value.format === 'text' ? value.text : value.markdown
          return [{ type: 'text', text }]
        }
      },
      async execute(args, exec) {
        return build(exec.agent, '', {
          limit: args.limit || DEFAULT_LIMIT,
          includeExperimental: Boolean(args.includeExperimental),
          includeUnverified: Boolean(args.includeUnverified),
          includeInstalled: Boolean(args.includeInstalled),
          language: args.language,
          compact: Boolean(args.compact),
          card: args.card !== false,
          explain: Boolean(args.explain),
          format: args.format || 'markdown',
          search: args.search || '',
          dismissed: Array.isArray(args.dismissed) ? args.dismissed : []
        })
      }
    })

    const offRoute = ctx.connection && ctx.connection.fetch && ctx.connection.fetch.register
      ? ctx.connection.fetch.register({
        path: REPORT_ROUTE,
        methods: ['POST'],
        requestBody: 'buffered',
        async fetch(request) {
          const reply = (body, status) => new Response(JSON.stringify(body), {
            status: status || 200,
            headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
          })
          try {
            const body = await request.json()
            const sessionId = body && typeof body.sessionId === 'string' ? body.sessionId : ''
            const agent = sessionId && ctx.agents ? ctx.agents.get(sessionId) : undefined
            if (sessionId && !agent) return reply({ ok: false, error: 'session is not live' }, 404)
            const options = body && body.options && typeof body.options === 'object' ? body.options : {}
            const wantsCard = body && body.action === 'card'
            const value = build(agent, typeof body.path === 'string' ? body.path : '', {
              limit: options.limit,
              language: options.language,
              search: options.search,
              includeExperimental: Boolean(options.includeExperimental),
              includeUnverified: Boolean(options.includeUnverified),
              includeInstalled: Boolean(options.includeInstalled),
              compact: Boolean(options.compact),
              dismissed: options.dismissed,
              card: wantsCard ? false : options.card !== false,
              cardPath: options.cardPath,
              format: 'json'
            })
            const parsed = JSON.parse(value.json)
            if (wantsCard) return reply({ ok: true, svg: renderSvg(parsed.stack, parsed.recommendations, parsed.language, parsed.dependencies) })
            return reply({ ok: true, value: parsed })
          } catch (error) {
            return reply({ ok: false, error: error && error.message ? error.message : String(error) }, 400)
          }
        }
      })
      : () => {}

    return () => {
      offCommand()
      offTool()
      offRoute()
    }
  })
}
