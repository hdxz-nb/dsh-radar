#!/usr/bin/env node
// Offline schema/freshness validation, with optional --online GitHub API verification.
// Usage: node scripts/verify-catalog.mjs [--online] [--update] [--max-age-days 180] [--strict-stale] [--strict-manifest] [--format json]
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = fileURLToPath(new URL('../catalog.json', import.meta.url))
const args = process.argv.slice(2)
const online = args.includes('--online')
const update = args.includes('--update')
const strictStale = args.includes('--strict-stale')
const strictManifest = args.includes('--strict-manifest')
const jsonOutput = args.includes('--format') && args[args.indexOf('--format') + 1] === 'json'
const ageIndex = args.indexOf('--max-age-days')
const maxAgeDays = ageIndex >= 0 ? Number(args[ageIndex + 1]) : 180

const rawText = readFileSync(path, 'utf8')
const catalog = JSON.parse(rawText)
const errors = []
const warnings = []
const fatalWarnings = []
const required = ['id', 'kind', 'name', 'repo', 'stacks', 'category', 'why', 'whyEn', 'source', 'sourceEn', 'stars', 'install', 'risk', 'verified']
const kinds = new Set(['plugin', 'app', 'list'])
const pluginPrefixes = ['dsh plugin add ', '在 DSH 插件面板搜索 ']
const githubRepoPattern = /^https:\/\/github\.com\/[^/]+\/[^/]+\/?$/
const risks = new Set(['low', 'unknown', 'experimental'])
const isoDate = /^\d{4}-\d{2}-\d{2}$/
const ids = new Set()
const repos = new Set()
const today = new Date().toISOString().slice(0, 10)

for (const [lineNo, line] of rawText.split(/\r?\n/).entries()) {
  const trimmed = line.trim().replace(/,$/, '')
  if (!trimmed.startsWith('{')) continue
  const seen = new Set()
  for (const match of trimmed.matchAll(/(?:^|[{,]\s*)"([^"]+)"\s*:/g)) {
    if (seen.has(match[1])) errors.push(`line ${lineNo + 1}: duplicate key ${match[1]}`)
    seen.add(match[1])
  }
}

for (const [index, item] of catalog.entries()) {
  const tag = `#${index + 1} ${item.id || item.name || 'unknown'}`
  for (const key of required) {
    if (item[key] === undefined || item[key] === null || item[key] === '') errors.push(`${tag}: missing ${key}`)
  }
  if (item.kind !== undefined && item.kind !== null && item.kind !== '' && !kinds.has(item.kind)) errors.push(`${tag}: invalid kind ${item.kind}`)
  const install = String(item.install || '')
  const isPluginInstall = pluginPrefixes.some(prefix => install.startsWith(prefix))
  const containsPluginCommand = text => pluginPrefixes.some(prefix => String(text || '').includes(prefix))
  if (item.kind === 'plugin' && !isPluginInstall) errors.push(`${tag}: plugin install must start with ${pluginPrefixes.map(prefix => JSON.stringify(prefix)).join(' or ')}`)
  if (item.kind && item.kind !== 'plugin') {
    if (containsPluginCommand(install)) errors.push(`${tag}: ${item.kind} install must not contain a plugin install command`)
    if (containsPluginCommand(item.installEn)) errors.push(`${tag}: ${item.kind} installEn must not contain a plugin install command`)
  }
  if (!Array.isArray(item.stacks) || !item.stacks.length || item.stacks.some(s => typeof s !== 'string' || !s.trim())) errors.push(`${tag}: stacks must be a non-empty string array`)
  if (!risks.has(item.risk)) errors.push(`${tag}: invalid risk ${item.risk}`)
  if (typeof item.verified !== 'boolean') errors.push(`${tag}: verified must be boolean`)
  if (!Number.isInteger(item.stars) || item.stars < 0) errors.push(`${tag}: stars must be a non-negative integer`)
  if (!/^https?:\/\//.test(String(item.repo || ''))) errors.push(`${tag}: repo must be an http(s) URL`)
  if (ids.has(item.id)) errors.push(`${tag}: duplicate id`)
  if (repos.has(item.repo)) errors.push(`${tag}: duplicate repo`)
  ids.add(item.id)
  repos.add(item.repo)
  if (item.verified) {
    if (!isoDate.test(String(item.verifiedAt || ''))) {
      errors.push(`${tag}: verified entry needs verifiedAt (YYYY-MM-DD)`)
    } else {
      const age = (Date.parse(today) - Date.parse(item.verifiedAt)) / 86400000
      if (age > maxAgeDays) {
        const message = `${tag}: verifiedAt ${item.verifiedAt} is ${Math.round(age)}d old (> ${maxAgeDays}d)`
        warnings.push(message)
        fatalWarnings.push(message)
      }
    }
  }
  if ((item.source || '').includes('已核验') && !item.verified) warnings.push(`${tag}: source says verified but verified=false`)
  if (item.verified && !(item.source || '').includes('已核验')) warnings.push(`${tag}: verified=true but source does not say verified`)
  if ((item.why || '').trim() !== item.why || (item.whyEn || '').trim() !== item.whyEn) warnings.push(`${tag}: why/whyEn has leading or trailing whitespace`)
  if (String(item.why || '').length > 120) warnings.push(`${tag}: why is longer than 120 characters`)
}

let onlineStats = null
if (online) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'dsh-radar-catalog-verifier' }
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const rawHeaders = { 'User-Agent': 'dsh-radar-catalog-verifier' }
  const githubRepos = catalog.filter(item => githubRepoPattern.test(item.repo))
  let checked = 0
  for (const item of githubRepos) {
    const slug = item.repo.replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '')
    try {
      const response = await fetch(`https://api.github.com/repos/${slug}`, { headers })
      if (response.status === 403 || response.status === 429) {
        warnings.push(`GitHub API rate limited at ${slug}; set GITHUB_TOKEN for higher limits`)
        break
      }
      if (response.status === 404) {
        errors.push(`${item.id}: GitHub repo not found (404): ${slug}`)
        continue
      }
      if (!response.ok) {
        warnings.push(`${item.id}: GitHub API ${response.status} for ${slug}`)
        continue
      }
      const data = await response.json()
      checked++
      if (data.archived || data.disabled) {
        const message = `${item.id}: repo archived/disabled on GitHub`
        warnings.push(message)
        fatalWarnings.push(message)
      }
      if (typeof data.stargazers_count === 'number' && Math.abs(data.stargazers_count - item.stars) > Math.max(20, item.stars * 0.2)) {
        warnings.push(`${item.id}: stars ${item.stars} vs GitHub ${data.stargazers_count}`)
      }
      if (update) {
        item.stars = data.stargazers_count
        if (item.verified) item.verifiedAt = today
      }
    } catch (error) {
      warnings.push(`${item.id}: network error ${error.message}`)
    }
  }
  if (!jsonOutput) console.log(`Online check: ${checked}/${githubRepos.length} GitHub repos queried`)

  const manifestRepos = catalog.filter(item => item.kind === 'plugin' && githubRepoPattern.test(item.repo))
  const panelRepos = catalog.filter(item => item.kind === 'plugin' && !githubRepoPattern.test(item.repo))
  let manifestFound = 0
  let manifestMissing = 0
  for (const item of manifestRepos) {
    const slug = item.repo.replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '')
    try {
      const patchResponse = await fetch(`https://raw.githubusercontent.com/${slug}/HEAD/cordis.patch.yml`, { headers: rawHeaders })
      let found = patchResponse.status === 200
      if (!found) {
        const pkgResponse = await fetch(`https://raw.githubusercontent.com/${slug}/HEAD/package.json`, { headers: rawHeaders })
        if (pkgResponse.status === 200) {
          const pkg = await pkgResponse.json()
          found = Boolean(pkg && pkg.dsh && ((pkg.dsh.bundle && pkg.dsh.bundle.patch) || pkg.dsh.client))
        }
      }
      if (found) manifestFound++
      else {
        manifestMissing++
        warnings.push(`${item.id}: no root DSH bundle manifest found (advisory for --strict-stale; use --strict-manifest to enforce): ${slug}`)
      }
    } catch (error) {
      warnings.push(`${item.id}: DSH bundle manifest probe error ${error.message}`)
    }
  }
  onlineStats = {
    repoExists: checked,
    githubRepos: githubRepos.length,
    dshBundleManifestFound: manifestFound,
    githubPluginRepos: manifestRepos.length,
    panelEntriesSkipped: panelRepos.length,
  }
  if (!jsonOutput) {
    console.log(`Online check: ${checked} repo exists, ${manifestFound} DSH bundle manifest found (${manifestMissing} of ${manifestRepos.length} GitHub plugins without a manifest; ${panelRepos.length} dsh.so panel entries skipped)`)
  }
}

if (update) {
  const text = readFileSync(path, 'utf8')
  const updated = text.replace(/^(  \{.*\})(,?)$/gm, (line, body, comma) => {
    const item = catalog.find(x => x.id === JSON.parse(body).id)
    return '  ' + JSON.stringify(item) + comma
  })
  JSON.parse(updated)
  writeFileSync(path, updated)
  if (!jsonOutput) console.log(`Catalog updated: ${path}`)
}

const summary = `Catalog: ${catalog.length} entries, ${catalog.filter(x => x.verified).length} verified, ${errors.length} errors, ${warnings.length} warnings`
if (jsonOutput) {
  console.log(JSON.stringify({ total: catalog.length, verified: catalog.filter(x => x.verified).length, errors, warnings, ...(onlineStats ? { online: onlineStats } : {}) }, null, 2))
} else {
  console.log(summary)
  for (const warning of warnings) console.log('WARN ' + warning)
  for (const error of errors) console.error('ERROR ' + error)
}
if (errors.length || (strictStale && fatalWarnings.length) || (strictManifest && warnings.length)) process.exit(1)
