# dsh-radar

**37,000+ DSH plugins. Here are the five your project actually needs.**

![Example radar card](docs/preview.svg)

`dsh-radar` scans the current workspace stack and recommends verified DeepSeek Harness plugins with a one-line reason for each. It writes a self-contained SVG card you can share, and it never installs anything or phones home.

> If this saves you time, please ⭐ **Star** the repo — it is the easiest way to help more DSH users find it.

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

Or let the agent call `radar_recommend`. Available options:

- `limit` — 1 to 10 recommendations (default 5)
- `language` — `zh`, `en`, or `auto` (default: detected from `LANG`)
- `compact` — short list instead of a table
- `card` — set to `false` to skip writing the SVG card
- `includeExperimental` — include plugins marked experimental
- `explain` — include matched tags, dependencies, file signals and score for each pick
- `format` — `markdown`, `json`, or `text`; `json` returns a structured report with `evidence`, `excluded` counts, `installCommands` and per-plugin match signals

The command form accepts flags: `/radar --lang en --compact --no-card --explain --format json`, or an absolute workspace path.

Both paths return markdown and plain text. When cards are enabled they are written to:

```text
~/Downloads/dsh-radar/radar-card-<timestamp>.svg
```

The card contains the detected stack, the five picks with short reasons, and this repository URL. Post it with `#DSHRadar` — that is the whole growth loop. If you share a card, a repo Star is always welcome.

## What it detects

Project files are parsed rather than guessed: actual dependency names are extracted from `package.json` (JSON), `requirements.txt` / `pyproject.toml` (PEP 621 and Poetry) / `Pipfile` / `setup.py`, `go.mod`, and `Cargo.toml` (plain and `[dependencies.<name>]` tables), then mapped to stack tags such as `react`, `python-web`, `data`, `test`, and `terminal`. Up to eight detected dependency names are also shown in the report and share card, so you can see exactly what the radar read. Source-file extensions are sampled up to two directory levels deep, and lockfiles, `tsconfig.json`, Python/Go/Rust/Java manifests, Docker and CI files are recognized. The first bytes of `AGENTS.md`, `CLAUDE.md`, and `README.md` are also read. All reads are bounded and local.

The SVG card includes a `<title>` and `<desc>` for screen readers. If the Downloads directory is not writable, the tool returns the recommendation without a card instead of failing.

## Catalog policy

- Every entry in [`catalog.json`](catalog.json) is hand-curated with a source URL, a category, stack tags, and a risk note.
- The `source` field says whether a repo was verified through the GitHub API or merely listed on dsh.so. Verified entries carry `verifiedAt` (last API check date); listed-but-unverified entries get a lower score. Run `node scripts/verify-catalog.mjs --online` to audit stars, archived repos and freshness.
- Already installed plugins are de-duplicated by reading the profile patch locally.
- No network calls, no telemetry, no credential access, no automatic installation. Review a plugin's source before installing it.

## Contribute a plugin

Open a PR against `catalog.json` with: id, name, repo URL, stack tags, category, a one-line Chinese or English reason, source label, approximate stars, install command, and risk note. Do not submit plugins that read credentials without an explicit, documented purpose.

## Why this exists

Discovery is the real bottleneck in the DSH ecosystem: dsh.so indexes tens of thousands of plugins, awesome lists have tens of thousands of stars, and most new plugins never get found. Radar is a small, deterministic, repo-aware answer to "what should I install now?" — no LLM call, no ranking service, no dependency on a market API.

MIT licensed.
