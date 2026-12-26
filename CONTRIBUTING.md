# Contributing

Thanks for helping curate the catalog.

## Add a plugin
Open a PR against catalog.json with one object:

- id: lowercase kebab-case, unique
- name: display name
- repo: public source URL
- stacks: array from the catalog vocabulary, e.g. all, node, frontend, python, go, rust, docker, kubernetes, database, docs, test, browser, security, devops, agent, windows
- category: short Chinese or English label
- why: one sentence explaining why it fits a stack
- source: GitHub 已核验 or dsh.so 收录
- stars: approximate number from the source, 0 if unknown
- install: exact one-line install command or panel instruction
- risk: low, unknown, or experimental
- verified: true only when the GitHub repo was verified through the public API
- verifiedAt: YYYY-MM-DD, required when verified is true (date of the last API check)
- whyEn and sourceEn: English equivalents for the README and English output

Do not submit plugins that read credentials without a documented necessity, and do not submit forked copies of an existing entry.

## Run checks
With Node.js 22 or newer:

```bash
npm test
npm run verify:catalog
npm run verify:catalog -- --online
npm run package
```

All must pass before merge. `--online` queries the GitHub API and reports 404 repos, archived repos, star drift over 20% and stale `verifiedAt`; set `GITHUB_TOKEN` to avoid the unauthenticated rate limit, `--update` refreshes stars and dates, `--strict-stale` makes staleness fail the command, and `--format json` emits machine-readable output for CI. The same checks run automatically in GitHub Actions on every push and pull request.
