# dsh-radar

**37,000+ DSH plugins. Here are the five your project actually needs.**

`dsh-radar` scans the current workspace stack and recommends verified DeepSeek Harness plugins with a one-line reason for each. It writes a self-contained SVG card you can share, and it never installs anything or phones home.

## Install

Requires DSH `^0.3.0-rc.3`.

```bash
dsh plugin add github:hdxz-nb/dsh-radar
```

Or download a release tarball and run `dsh plugin add ./dsh-radar-0.1.0.tgz`. This bundle has no build scripts, so no `allowBuilds` entry is needed.

## Use

In any session:

```text
/radar
```

Or let the agent call `radar_recommend` (optional `limit` 1–10, `includeExperimental`). Both paths return a markdown table and write a share card to:

```text
~/Downloads/dsh-radar/radar-card-<timestamp>.svg
```

The card contains the detected stack, the five picks with short reasons, and this repository URL. Post it with `#DSHRadar` — that is the whole growth loop.

## What it detects

`package.json`, lockfiles, `tsconfig.json`, Python/Go/Rust/Java manifests, Docker and CI files, common source-file extensions, and the first bytes of `AGENTS.md`, `CLAUDE.md`, and `README.md`. Reads are bounded and local.

## Catalog policy

- Every entry in [`catalog.json`](catalog.json) is hand-curated with a source URL, a category, stack tags, and a risk note.
- The `source` field says whether a repo was verified through the GitHub API or merely listed on dsh.so. Listed-but-unverified entries get a lower score.
- Already installed plugins are de-duplicated by reading the profile patch locally.
- No network calls, no telemetry, no credential access, no automatic installation. Review a plugin's source before installing it.

## Contribute a plugin

Open a PR against `catalog.json` with: id, name, repo URL, stack tags, category, a one-line Chinese or English reason, source label, approximate stars, install command, and risk note. Do not submit plugins that read credentials without an explicit, documented purpose.

## Why this exists

Discovery is the real bottleneck in the DSH ecosystem: dsh.so indexes tens of thousands of plugins, awesome lists have tens of thousands of stars, and most new plugins never get found. Radar is a small, deterministic, repo-aware answer to "what should I install now?" — no LLM call, no ranking service, no dependency on a market API.

MIT licensed.
