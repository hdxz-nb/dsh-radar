#!/usr/bin/env node
// Offline schema/freshness validation, with optional --online GitHub API verification.
// Usage: node scripts/verify-catalog.mjs [--online] [--update] [--max-age-days 180] [--strict-stale] [--format json]
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = fileURLToPath(new URL('../catalog.json', import.meta.url))
const args = process.argv.slice(2)
const online = args.includes('--online')
const update = args.includes('--update')
const strictStale = args.includes('--strict-stale')
const jsonOutput = args.includes('--format') && args[args.indexOf('--format') + 1] === 'json'
const ageIndex = args.indexOf('--max-age-days')
const maxAgeDays = ageIndex >= 0 ? Number(args[ageIndex + 1]) : 180

const catalog = JSON.parse(readFileSync(path, 'utf8'))
const errors = []
const warnings = []
const required = ['id', 'name', 'repo', 'stacks', 'category', 'why', 'whyEn', 'source', 'sourceEn', 'stars', 'install', 'risk', 'verified']
const risks = new Set(['low', 'unknown', 'experimental'])
const isoDate = /^\d{4}-\d{2}-\d{2}$/
const ids = new Set()
const repos = new Set()
const today = new Date().toISOString().slice(0, 10)

for (const [index, item] of catalog.entries()) {
  const tag = `#${index + 1} ${item.id || item.name || 'unknown'}`
  for (const key of required) {
    if (item[key] === undefined || item[key] === null || item[key] === '') errors.push(`${tag}: missing ${key}`)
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
      if (age > maxAgeDays) warnings.push(`${tag}: verifiedAt ${item.verifiedAt} is ${Math.round(age)}d old (> ${maxAgeDays}d)`)
    }
  }
  if ((item.source || '').includes('已核验') && !item.verified) warnings.push(`${tag}: source says verified but verified=false`)
  if (item.verified && !(item.source || '').includes('已核验')) warnings.push(`${tag}: verified=true but source does not say verified`)
  if ((item.why || '').trim() !== item.why || (item.whyEn || '').trim() !== item.whyEn) warnings.push(`${tag}: why/whyEn has leading or trailing whitespace`)
  if (String(item.why || '').length > 120) warnings.push(`${tag}: why is longer than 120 characters`)
}

if (online) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'dsh-radar-catalog-verifier' }
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const githubRepos = catalog.filter(item => /^https:\/\/github\.com\/[^/]+\/[^/]+\/?$/.test(item.repo))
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
      if (data.archived || data.disabled) warnings.push(`${item.id}: repo archived/disabled on GitHub`)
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
  console.log(JSON.stringify({ total: catalog.length, verified: catalog.filter(x => x.verified).length, errors, warnings }, null, 2))
} else {
  console.log(summary)
  for (const warning of warnings) console.log('WARN ' + warning)
  for (const error of errors) console.error('ERROR ' + error)
}
if (errors.length || (strictStale && warnings.length)) process.exit(1)
