# Contributing

Thanks for helping curate the catalog.

## Add a plugin
Open a PR against catalog.json with one object:

- id: lowercase kebab-case, unique
- kind: exactly one of `plugin`, `app`, or `list`
  - `plugin` — an installable DSH plugin/bundle; `install` must start with `dsh plugin add ` (GitHub repo or package name) or `在 DSH 插件面板搜索 ` (dsh.so panel entries, repo stays a dsh.so URL)
  - `app` — a standalone desktop client/application, not a cordis bundle; `install` must be `打开仓库下载客户端` and `installEn` must be `Download from the repository` (neither field may contain `dsh plugin add` or `在 DSH 插件面板搜索 `)
  - `list` — an awesome list/index; `install` must be `浏览器打开仓库即可` and `installEn` must be `Open in browser` (neither field may contain `dsh plugin add` or `在 DSH 插件面板搜索 `)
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

All must pass before merge. Offline checks enforce `kind` and its `install` prefix rules. `--online` queries the GitHub API and reports 404 repos, archived repos, star drift over 20% and stale `verifiedAt`, plus separately counts repos that exist vs. GitHub plugins with a DSH bundle manifest (`cordis.patch.yml` or `package.json` `dsh.bundle.patch`/`dsh.client`; missing manifests are warnings; dsh.so panel entries are skipped); set `GITHUB_TOKEN` to avoid the unauthenticated rate limit, `--update` refreshes stars and dates, `--strict-stale` makes staleness fail the command, and `--format json` emits machine-readable output for CI. The same checks run automatically in GitHub Actions on every push and pull request.
