# Contributing

Thanks for helping curate the catalog.

## Add a plugin
Open a PR against catalog.json with one object:

- id: lowercase kebab-case, unique
- name: display name
- repo: public source URL
- stacks: array such as all, node, frontend, python, go, rust, devops, security, agent, windows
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
Use the DSH runtime node:

ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" test/probe.mjs
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/verify-catalog.mjs
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/verify-catalog.mjs --online
./scripts/package.sh

All must pass before merge. `--online` queries the GitHub API and warns about archived repos, dead links, or star counts that drifted more than 20%; set GITHUB_TOKEN to avoid the unauthenticated rate limit, and use `--update` to refresh stars and verifiedAt.
