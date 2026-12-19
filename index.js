import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { join } from 'node:path'

const REPO_URL = 'https://github.com/hdxz-nb/dsh-radar'
const CATALOG = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'))
const DEFAULT_LIMIT = 5
const MAX_LIMIT = 10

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

function detectStack(root) {
  const tags = []
  const add = tag => { if (!tags.includes(tag)) tags.push(tag) }
  const entries = boundedEntries(root)
  const names = new Set(entries.map(entry => entry.name.toLowerCase()))
  const has = name => names.has(name)

  const packageJson = safeText(join(root, 'package.json'), 200000).toLowerCase()
  if (has('package.json')) add('node')
  if (has('pnpm-lock.yaml') || has('package-lock.json') || has('yarn.lock')) add('node')
  if (has('tsconfig.json')) add('typescript')
  if (has('pyproject.toml') || has('requirements.txt') || has('pipfile') || has('setup.py')) add('python')
  if (has('go.mod')) add('go')
  if (has('cargo.toml')) add('rust')
  if (has('pom.xml') || has('build.gradle') || has('build.gradle.kts')) add('java')
  if (has('dockerfile') || has('docker-compose.yml') || has('.github')) add('devops')
  if (has('.env.example')) add('security')
  if (platform() === 'win32') add('windows')

  const extensions = {}
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const match = /\.([a-z0-9]+)$/i.exec(entry.name)
    if (!match) continue
    const key = match[1].toLowerCase()
    extensions[key] = (extensions[key] || 0) + 1
  }
  if ((extensions.tsx || 0) + (extensions.jsx || 0) + (extensions.vue || 0) + (extensions.svelte || 0) > 0) add('frontend')
  if ((extensions.py || 0) > 2) add('python')
  if ((extensions.go || 0) > 2) add('go')
  if ((extensions.rs || 0) > 2) add('rust')
  if ((extensions.ipynb || 0) > 0) add('data')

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

  if (/\b(next|react|vue|svelte|vite|tailwind)\b/.test(packageJson)) add('frontend')
  if (/\b(express|fastify|nestjs)\b/.test(packageJson)) add('node')
  if (/\b(torch|tensorflow|transformers|pandas)\b/.test(packageJson)) add('data')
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
  let value = 0
  for (const tag of item.stacks || []) {
    if (tag === 'all') value += 2
    else if (tags.includes(tag)) value += 6
  }
  value += Math.min(3, Math.log10(1 + (item.stars || 0)))
  if (item.verified) value += 1
  if (item.risk === 'unknown') value -= 2
  const repoName = String(item.repo || '').split('/').pop().toLowerCase()
  if (installed.has(String(item.id || '').toLowerCase()) || installed.has(repoName)) value -= 100
  return value
}

function recommend(root, limit, includeExperimental) {
  const tags = detectStack(root)
  const installed = installedNames()
  const pool = CATALOG.filter(item => includeExperimental || item.risk !== 'experimental')
  const ranked = pool
    .map(item => ({ item, value: score(item, tags, installed) }))
    .sort((a, b) => b.value - a.value || (b.item.stars || 0) - (a.item.stars || 0))
  const count = Math.max(1, Math.min(limit || DEFAULT_LIMIT, MAX_LIMIT))
  return { tags, items: ranked.slice(0, count).map(entry => entry.item) }
}

function renderMarkdown(tags, items) {
  const lines = [
    '# DSH Radar',
    '',
    'Detected stack: ' + tags.join(', '),
    '',
    '| # | Plugin | Why it fits | Source | Install |',
    '|---|---|---|---|---|'
  ]
  items.forEach((item, index) => {
    lines.push('| ' + (index + 1) + ' | [' + item.name + '](' + item.repo + ') | ' + item.why + ' | ' + item.source + ' (about ' + item.stars + ') | ' + item.install + ' |')
  })
  lines.push('', 'No automatic install. Review the source before adding a plugin.', '', 'Generated by dsh-radar: ' + REPO_URL)
  return lines.join('\n')
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderSvg(tags, items) {
  const lines = []
  lines.push('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">')
  lines.push('<rect width="640" height="360" rx="18" fill="#101827"/>')
  lines.push('<text x="36" y="52" fill="#e8f0ff" font-family="sans-serif" font-size="24" font-weight="700">DSH RADAR</text>')
  lines.push('<text x="36" y="80" fill="#8fb6ff" font-family="sans-serif" font-size="13">Stack: ' + escapeXml(tags.join(' / ')) + '</text>')
  items.forEach((item, index) => {
    const y = 116 + index * 42
    lines.push('<circle cx="48" cy="' + (y - 4) + '" r="13" fill="#1d3358"/>')
    lines.push('<text x="48" y="' + y + '" fill="#3ddc97" font-family="sans-serif" font-size="12" font-weight="700" text-anchor="middle">' + (index + 1) + '</text>')
    lines.push('<text x="72" y="' + y + '" fill="#e8f0ff" font-family="sans-serif" font-size="15" font-weight="600">' + escapeXml(item.name) + '</text>')
    const why = String(item.why).length > 46 ? String(item.why).slice(0, 45) + '...' : item.why
    lines.push('<text x="72" y="' + (y + 16) + '" fill="#9ab0cc" font-family="sans-serif" font-size="11">' + escapeXml(why) + '</text>')
  })
  lines.push('<path d="M36 326h568" stroke="#2b3b57" stroke-width="1"/>')
  lines.push('<text x="36" y="348" fill="#6f88aa" font-family="sans-serif" font-size="11">' + escapeXml(REPO_URL) + '</text>')
  lines.push('</svg>')
  return lines.join('\n')
}

function writeCard(tags, items) {
  const dir = join(homedir(), 'Downloads', 'dsh-radar')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'radar-card-' + Date.now() + '.svg')
  writeFileSync(file, renderSvg(tags, items), 'utf8')
  return file
}

export function apply(ctx) {
  ctx.effect(() => {
    const wd = ctx.workingDirectory

    const build = (agent, rawInput, limit, includeExperimental) => {
      let root = agent && agent.session && wd ? wd.get(agent.session) : process.cwd()
      const input = String(rawInput || '').trim()
      if (input.startsWith('/') && existsSync(input)) root = input
      const result = recommend(root, limit, includeExperimental)
      const markdown = renderMarkdown(result.tags, result.items)
      const cardPath = writeCard(result.tags, result.items)
      return {
        stack: result.tags,
        markdown,
        cardPath,
        recommendations: result.items.map(item => ({
          name: item.name,
          repo: item.repo,
          why: item.why,
          install: item.install,
          source: item.source
        }))
      }
    }

    const offCommand = ctx.commands.register({
      name: 'radar',
      description: 'Recommend five verified DSH plugins for this project and write a shareable SVG card.',
      input: { hint: 'Optional absolute workspace path' },
      handler(invocation) {
        try {
          const value = build(invocation.agent, invocation.rawInput, DEFAULT_LIMIT, false)
          return { kind: 'success', text: value.markdown }
        } catch (error) {
          return { kind: 'error', text: 'radar: ' + (error && error.message ? error.message : String(error)) }
        }
      }
    })

    const offTool = ctx.tools.register({
      name: 'radar_recommend',
      description: 'Scan the current workspace stack and recommend verified DSH plugins with reasons. Returns markdown and a local SVG card path. Does not install anything.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'number', minimum: 1, maximum: MAX_LIMIT, description: 'Number of recommendations, 1 to 10. Defaults to 5.' },
          includeExperimental: { type: 'boolean', description: 'Include plugins marked experimental. Defaults to false.' }
        },
        additionalProperties: false
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            stack: { type: 'array', items: { type: 'string' } },
            markdown: { type: 'string' },
            cardPath: { type: 'string' },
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
          required: ['stack', 'markdown', 'cardPath', 'recommendations'],
          additionalProperties: false
        },
        render(_args, value) {
          return [{ type: 'text', text: value.markdown }]
        }
      },
      async execute(args, exec) {
        return build(exec.agent, '', args.limit || DEFAULT_LIMIT, Boolean(args.includeExperimental))
      }
    })

    return () => {
      offCommand()
      offTool()
    }
  })
}
