import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { join } from 'node:path'

const REPO_URL = 'https://github.com/hdxz-nb/dsh-radar'
const CATALOG = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'))
const DEFAULT_LIMIT = 5
const MAX_LIMIT = 10
const MAX_DEPTH = 2

export const inject = ['commands', 'tools', 'workingDirectory']

function safeText(path, maxBytes) {
  try {
    const info = statSync(path)
    if (!info.isFile() || info.size > (maxBytes || 200000)) return ''
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

function boundedEntries(root) {
  try {
    return readdirSync(root, { withFileTypes: true }).slice(0, 300)
  } catch {
    return []
  }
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

function parseDependencies(text) {
  try {
    const pkg = JSON.parse(text)
    return new Set([
      ...Object.keys(pkg.dependencies || {}),
      ...Object.keys(pkg.devDependencies || {}),
      ...Object.keys(pkg.peerDependencies || {})
    ].map(name => name.toLowerCase()))
  } catch {
    return new Set()
  }
}

function parsePyDependencies(text) {
  const out = new Set()
  for (const line of text.split(/\r?\n/)) {
    const clean = line.replace(/#.*$/, '').trim()
    const match = /^([a-z][a-z0-9_.-]*)\s*(?:[=<>!~;\[]|$)/i.exec(clean)
    if (match) out.add(match[1].toLowerCase().replace(/_/g, '-'))
  }
  for (const match of text.matchAll(/["']([a-z][a-z0-9_.-]*)\s*(?:[=<>!~;]|["'])/gi)) {
    out.add(match[1].toLowerCase().replace(/_/g, '-'))
  }
  return out
}

function parseGoDependencies(text) {
  const out = new Set()
  for (const match of text.matchAll(/^\s*(?:[a-z0-9_.-]+\s+)?([a-z0-9_.-]+\.[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)+)/gmi)) {
    const parts = match[1].split('/')
    out.add(parts[parts.length - 1].toLowerCase())
  }
  return out
}

function parseRustDependencies(text) {
  const out = new Set()
  let inSection = false
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\[.*\]/.test(line)) {
      inSection = /^\s*\[(dependencies|dev-dependencies|build-dependencies)\b/i.test(line)
      continue
    }
    if (!inSection) continue
    const match = /^\s*([a-z][a-z0-9_-]*)\s*=/.exec(line)
    if (match) out.add(match[1].toLowerCase())
  }
  return out
}

const DEPENDENCY_TAGS = {
  next: 'frontend', react: 'react', 'react-dom': 'react', vue: 'vue', svelte: 'svelte',
  vite: 'frontend', tailwindcss: 'frontend', typescript: 'typescript',
  express: 'node-web', fastify: 'node-web',
  fastapi: 'python-web', django: 'python-web', flask: 'python-web',
  torch: 'data', pytorch: 'data', tensorflow: 'data', transformers: 'data',
  pandas: 'data', numpy: 'data', scipy: 'data', sklearn: 'data',
  jupyter: 'data', ipykernel: 'data', langchain: 'agent',
  gin: 'go-web', cobra: 'cli', axum: 'rust-web', 'actix-web': 'rust-web',
  ratatui: 'terminal', pytest: 'test', vitest: 'test', jest: 'test'
}

function detectStack(root) {
  const tags = []
  const add = tag => { if (!tags.includes(tag)) tags.push(tag) }
  const entries = boundedEntries(root)
  const names = new Set(entries.map(entry => entry.name.toLowerCase()))
  const has = name => names.has(name)

  const packageText = safeText(join(root, 'package.json'), 200000)
  const pyText = [
    'requirements.txt', 'pyproject.toml', 'Pipfile', 'setup.py'
  ].map(name => safeText(join(root, name), 200000)).join('\n')
  const goText = safeText(join(root, 'go.mod'), 200000)
  const rustText = safeText(join(root, 'Cargo.toml'), 200000)
  const deps = new Set([
    ...parseDependencies(packageText),
    ...parsePyDependencies(pyText),
    ...parseGoDependencies(goText),
    ...parseRustDependencies(rustText)
  ])
  if (has('package.json')) add('node')
  if (has('pnpm-lock.yaml') || has('package-lock.json') || has('yarn.lock')) add('node')
  if (has('pnpm-workspace.yaml')) add('monorepo')
  if (has('tsconfig.json') || deps.has('typescript')) add('typescript')
  if (has('pyproject.toml') || has('requirements.txt') || has('pipfile') || has('setup.py')) add('python')
  if (has('go.mod')) add('go')
  if (has('cargo.toml')) add('rust')
  if (has('pom.xml') || has('build.gradle') || has('build.gradle.kts')) add('java')
  if (has('dockerfile') || has('docker-compose.yml') || has('.github')) add('devops')
  if (has('.env.example')) add('security')
  if (platform() === 'win32') add('windows')

  const extensions = collectExtensions(root, MAX_DEPTH)
  const count = (...keys) => keys.reduce((sum, key) => sum + (extensions[key] || 0), 0)
  if (count('tsx', 'jsx', 'vue', 'svelte') > 0) add('frontend')
  if (count('py') > 2) add('python')
  if (count('go') > 2) add('go')
  if (count('rs') > 2) add('rust')
  if (count('ipynb') > 0) add('data')

  const guide = (
    safeText(join(root, 'AGENTS.md'), 20000) + ' ' +
    safeText(join(root, 'CLAUDE.md'), 20000) + ' ' +
    safeText(join(root, 'README.md'), 20000)
  ).toLowerCase()
  if (/react|next\.js|vue|svelte|tailwind/.test(guide)) add('frontend')
  if (/python|fastapi|django|pytorch|langchain/.test(guide)) add('python')
  if (/typescript/.test(guide)) add('typescript')
  if (/docker|kubernetes|ci\/cd/.test(guide)) add('devops')
  if (/agent|subagent|workflow/.test(guide)) add('agent')

  for (const dep of deps) {
    const tag = DEPENDENCY_TAGS[dep]
    if (tag) add(tag)
  }
  return tags.length ? tags : ['general']
}

function installedNames() {
  const profileDir = process.env.DSH_PROFILE_DIR
  if (!profileDir) return new Set()
  const text = safeText(join(profileDir, 'cordis.patch.yml'), 1000000)
  const found = new Set()
  const matcher = /^\s*(?:-\s+)?name:\s*['"]?([^'"#\n]+)/gm
  let match
  while ((match = matcher.exec(text))) found.add(match[1].trim().toLowerCase())
  return found
}

function score(item, tags, installed) {
  const specificTags = (item.stacks || []).filter(tag => tag !== 'all')
  const specific = specificTags.filter(tag => tags.includes(tag)).length
  let generic = 0
  for (const tag of item.stacks || []) {
    if (tag === 'all') generic = 1
  }
  let value = specific > 0 ? 8 + 12 / specificTags.length : generic * 0.5
  value += Math.min(3, Math.log10(1 + (item.stars || 0)))
  if (item.verified) value += 1
  if (item.risk === 'unknown') value -= 2
  const repoName = String(item.repo || '').split('/').pop().toLowerCase()
  if (installed.has(String(item.id || '').toLowerCase()) || installed.has(repoName) || installed.has(String(item.name || '').toLowerCase())) value -= 100
  return { tier: specific > 0 ? 1 : 0, value }
}

function recommend(root, limit, options) {
  const opts = options || {}
  const tags = detectStack(root)
  const installed = installedNames()
  const pool = CATALOG.filter(item =>
    (opts.includeExperimental || item.risk !== 'experimental') &&
    (opts.includeUnverified || (item.verified && item.risk !== 'unknown'))
  )
  const ranked = pool
    .map(item => ({ item, ...score(item, tags, installed) }))
    .sort((a, b) => b.tier - a.tier || b.value - a.value || (b.item.stars || 0) - (a.item.stars || 0))
  const count = Math.max(1, Math.min(opts.limit || DEFAULT_LIMIT, MAX_LIMIT))
  const cap = count >= 4 ? 2 : 1
  const picked = []
  const used = new Map()
  for (const entry of ranked) {
    const cat = String(entry.item.category || '')
    if ((used.get(cat) || 0) >= cap) continue
    picked.push(entry.item)
    used.set(cat, (used.get(cat) || 0) + 1)
    if (picked.length === count) break
  }
  for (const entry of ranked) {
    if (picked.length === count) break
    if (!picked.includes(entry.item)) picked.push(entry.item)
  }
  return { tags, items: picked }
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

function renderMarkdown(tags, items, language, compact) {
  if (compact) {
    const lines = [label(language, '栈', 'Stack') + ': ' + tags.join(', '), '']
    items.forEach((item, index) => {
      lines.push((index + 1) + '. ' + item.name + ' — ' + reasonFor(item, language))
    })
    lines.push('', 'Repo: ' + REPO_URL)
    return lines.join('\n')
  }
  const lines = [
    '# DSH Radar',
    '',
    label(language, '识别的技术栈', 'Detected stack') + ': ' + tags.join(', '),
    '',
    '| # | ' + label(language, '插件', 'Plugin') + ' | ' + label(language, '推荐理由', 'Why it fits') + ' | ' + label(language, '来源', 'Source') + ' | ' + label(language, '安装', 'Install') + ' |',
    '|---|---|---|---|---|'
  ]
  items.forEach((item, index) => {
    const source = escapeCell(sourceFor(item, language)) + ' (' + label(language, '约', 'about') + ' ' + item.stars + ')'
    lines.push('| ' + (index + 1) + ' | [' + escapeCell(item.name) + '](' + item.repo + ') | ' + escapeCell(reasonFor(item, language)) + ' | ' + source + ' | ' + escapeCell(installFor(item, language)) + ' |')
  })
  lines.push('', label(language, '不会自动安装。安装前请查看插件源码。', 'No automatic install. Review the source before adding a plugin.'), '', 'Generated by dsh-radar: ' + REPO_URL)
  return lines.join('\n')
}

function renderText(tags, items, language) {
  const lines = [label(language, '技术栈', 'Stack') + ': ' + tags.join(', '), '']
  items.forEach((item, index) => {
    lines.push((index + 1) + '. ' + item.name)
    lines.push('   ' + reasonFor(item, language))
    lines.push('   ' + item.repo)
    lines.push('   ' + installFor(item, language))
    lines.push('')
  })
  lines.push(REPO_URL)
  return lines.join('\n')
}

function renderSvg(tags, items, language) {
  const height = 150 + items.length * 42
  const lines = []
  lines.push('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="' + height + '" viewBox="0 0 640 ' + height + '" role="img" aria-label="DSH Radar recommendations">')
  lines.push('<title>DSH Radar</title>')
  lines.push('<desc>' + escapeXml(label(language, '技术栈', 'Stack') + ': ' + tags.join(', ')) + '</desc>')
  lines.push('<rect width="640" height="360" rx="18" fill="#101827"/>')
  lines.push('<text x="36" y="52" fill="#e8f0ff" font-family="sans-serif" font-size="24" font-weight="700">DSH RADAR</text>')
  lines.push('<text x="36" y="80" fill="#8fb6ff" font-family="sans-serif" font-size="13">' + escapeXml(label(language, '技术栈', 'Stack') + ': ' + tags.join(' / ')) + '</text>')
  items.forEach((item, index) => {
    const y = 116 + index * 42
    lines.push('<circle cx="48" cy="' + (y - 4) + '" r="13" fill="#1d3358"/>')
    lines.push('<text x="48" y="' + y + '" fill="#3ddc97" font-family="sans-serif" font-size="12" font-weight="700" text-anchor="middle">' + (index + 1) + '</text>')
    lines.push('<text x="72" y="' + y + '" fill="#e8f0ff" font-family="sans-serif" font-size="15" font-weight="600">' + escapeXml(item.name) + '</text>')
    const why = reasonFor(item, language)
    const short = why.length > 46 ? why.slice(0, 45) + '...' : why
    lines.push('<text x="72" y="' + (y + 16) + '" fill="#9ab0cc" font-family="sans-serif" font-size="11">' + escapeXml(short) + '</text>')
  })
  lines.push('<path d="M36 ' + (height - 34) + 'h568" stroke="#2b3b57" stroke-width="1"/>')
  lines.push('<text x="36" y="' + (height - 12) + '" fill="#6f88aa" font-family="sans-serif" font-size="11">' + escapeXml(REPO_URL) + '</text>')
  lines.push('</svg>')
  return lines.join('\n')
}

function writeCard(tags, items, language, write) {
  if (write === false) return ''
  try {
    const dir = join(homedir(), 'Downloads', 'dsh-radar')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'radar-card-' + Date.now() + '.svg')
    writeFileSync(file, renderSvg(tags, items, language), 'utf8')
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
      const markdown = renderMarkdown(result.tags, result.items, language, Boolean(opts.compact))
      const cardPath = writeCard(result.tags, result.items, language, opts.card)
      return {
        stack: result.tags,
        markdown,
        text: renderText(result.tags, result.items, language),
        cardPath,
        language,
        recommendations: result.items.map(item => ({
          name: item.name,
          repo: item.repo,
          why: reasonFor(item, language),
          install: installFor(item, language),
          source: sourceFor(item, language)
        }))
      }
    }

    const offCommand = ctx.commands.register({
      name: 'radar',
      description: '按项目技术栈推荐 DSH 插件并生成分享卡片。',
      input: { hint: '可选：工作区路径；--limit 1-10；--lang zh|en；--compact；--no-card；--experimental；--unverified' },
      handler(invocation) {
        try {
          const raw = String(invocation.rawInput || '')
          const opts = {}
          const limitMatch = /--limit\s+(\d+)/i.exec(raw)
          if (limitMatch) opts.limit = Number(limitMatch[1])
          const path = raw.replace(/--limit\s+\d+/gi, '').replace(/--\S+/g, '').trim()
          if (/--lang\s+en/i.test(raw)) opts.language = 'en'
          if (/--lang\s+zh/i.test(raw)) opts.language = 'zh'
          if (/--compact/i.test(raw)) opts.compact = true
          if (/--no-card/i.test(raw)) opts.card = false
          if (/--experimental/i.test(raw)) opts.includeExperimental = true
          if (/--unverified/i.test(raw)) opts.includeUnverified = true
          const value = build(invocation.agent, path, opts)
          return { kind: 'success', text: value.markdown }
        } catch (error) {
          return { kind: 'error', text: 'radar: ' + (error && error.message ? error.message : String(error)) }
        }
      }
    })

    const offTool = ctx.tools.register({
      name: 'radar_recommend',
      description: 'Scan the current workspace stack and recommend verified, low-risk DSH plugins. Returns markdown, plain text and a local SVG card path. Does not install anything.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'number', minimum: 1, maximum: MAX_LIMIT, description: 'Number of recommendations, 1 to 10. Defaults to 5.' },
          includeExperimental: { type: 'boolean', description: 'Include plugins marked experimental. Defaults to false.' },
          includeUnverified: { type: 'boolean', description: 'Include unverified or unknown-risk plugins. Defaults to false.' },
          language: { type: 'string', enum: ['zh', 'en', 'auto'], description: 'Output language. Defaults to auto from LANG.' },
          compact: { type: 'boolean', description: 'Return a short list instead of a table. Defaults to false.' },
          card: { type: 'boolean', description: 'Write an SVG share card. Defaults to true.' }
        },
        additionalProperties: false
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            stack: { type: 'array', items: { type: 'string' } },
            markdown: { type: 'string' },
            text: { type: 'string' },
            cardPath: { type: 'string' },
            language: { type: 'string' },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  repo: { type: 'string' },
                  why: { type: 'string' },
                  install: { type: 'string' },
                  source: { type: 'string' }
                },
                additionalProperties: false
              }
            }
          },
          required: ['stack', 'markdown', 'text', 'cardPath', 'language', 'recommendations'],
          additionalProperties: false
        },
        render(_args, value) {
          return [{ type: 'text', text: value.markdown }]
        }
      },
      async execute(args, exec) {
        return build(exec.agent, '', {
          limit: args.limit || DEFAULT_LIMIT,
          includeExperimental: Boolean(args.includeExperimental),
          includeUnverified: Boolean(args.includeUnverified),
          language: args.language,
          compact: Boolean(args.compact),
          card: args.card !== false
        })
      }
    })

    return () => {
      offCommand()
      offTool()
    }
  })
}
