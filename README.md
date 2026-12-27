# dsh-radar

**78 curated DSH plugins, 73 verified. Here are the five your project actually needs.**

![Example radar card](docs/preview.svg)

`dsh-radar` scans the current workspace stack and recommends verified DeepSeek Harness plugins with a one-line reason for each. It writes a self-contained SVG card you can share, and it never installs anything or phones home.

> If this saves you time, please ⭐ **Star** the repo — it is the easiest way to help more DSH users find it.

## Install

Requires DSH `^0.3.0-rc.3`.

```bash
dsh plugin add github:hdxz-nb/dsh-radar
```

Or download a release tarball and run `dsh plugin add ./dsh-radar-0.5.0.tgz`. This bundle has no build scripts, so no `allowBuilds` entry is needed.

## Use

### Visual panel (v0.5.0)

Click **Plugin Radar / 插件雷达** in the composer dock below the input box. The panel scans the current session workspace and shows one card per pick with the reason, verified/risk/stars badges, matched signals, a one-click copy install command, expandable score breakdown, search (Chinese aliases such as 前端/数据库/容器, fuzzy name match, 280 ms debounce, `/` shortcut), result count (1–10), language toggle, filter switches, downloadable SVG card and "Copy all commands". Marking a pick **Not interested / 不感兴趣** down-weights that plugin in later scans; the feedback is stored in your browser's localStorage and only affects this machine. A collapsible **Related projects / 相关项目** section at the bottom lists non-plugin entries (desktop apps, awesome lists) with plain-text hints instead of install commands. It talks to the Host over the exact `/api/dsh-radar/report` route and shares the same ranking engine, without posting command events or JSON into the chat; in a monorepo, picks are grouped by collapsible workspace member. Nothing is installed automatically.

### Command and tool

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
- `includeUnverified` — include unverified or unknown-risk plugins
- `includeInstalled` — include plugins already installed in the active profile
- `search` — filter the catalog by name, repo, reason, tags, Chinese/English aliases (e.g. 前端, 数据库, 容器) or fuzzy name match before ranking; the Chinese alias dictionary lives in `aliases.json`, with a built-in fallback kept in code
- `cardPath` — write the SVG card to a custom path (parent directories are created)
- `explain` — include matched tags, dependencies, file signals and score breakdown for each pick
- `format` — `markdown`, `json`, or `text`; `json` returns a structured report with `version`, `query`, `stack`, `scanRoot`, `projectDir`, `evidence`, `excluded` counts, `groups` (monorepo members), `resources` (non-plugin projects), `installCommands`, `cardPath` and per-plugin `scoreBreakdown`

The command form accepts flags: `/radar --lang en --compact --no-card --explain --format json --search docker --card-path /tmp/card.svg --include-installed`, or an absolute workspace path. Command output defaults to readable plain text (`--format markdown` for the table, `--format json` for structured data; `--format ui` is retained as a compact single-line JSON format for compatibility, no longer used by the visual panel).

Both paths return markdown and plain text. When cards are enabled they are written to:

```text
~/Downloads/dsh-radar/radar-card-<timestamp>.svg
```

The card contains the detected stack, the five picks with short reasons, and this repository URL. Post it with `#DSHRadar` — that is the whole growth loop. If you share a card, a repo Star is always welcome.

## What it detects

Project files are parsed rather than guessed: actual dependency names are extracted independently per file from `package.json` (including monorepo `apps/*` and `packages/*`), `requirements.txt` / `pyproject.toml` (PEP 621 and Poetry) / `Pipfile` / `setup.py`, `go.mod`, and `Cargo.toml` (plain and `[dependencies.<name>]` tables), then mapped to 20+ stack tags such as `react`, `docker`, `kubernetes`, `database`, `docs`, `test`, `browser`, `security`, and `terminal`. Up to twelve detected dependency names are shown in the report and share card, so you can see exactly what the radar read.

If the workspace root has no project signals, the radar searches up to two levels of subdirectories ranked by manifest weight and reports the chosen `Project` directory. When it detects a monorepo (pnpm/npm workspaces or Lerna/Nx/Turbo/Rush), it reads each member's dependencies and groups recommendations by member project, showing `Project: <member>` headers in both command output and the panel. Each signal is weighted (`dep` 3, `file`/`dir` 2, `ext`/`os` 1, `doc` 0.5). Only strong signals (dependency, file, directory or extension) can promote a plugin to tier 1, so a README that merely mentions a framework cannot hijack the ranking. Ranking combines stack specificity, evidence strength, popularity, verification and risk, with a per-category cap of two so one category cannot monopolize the list; picks sharing a category or repository owner with an already-selected pick are also down-weighted to keep the list diverse. Symlinked files are never followed. All reads are bounded and local.

The SVG card includes a `<title>` and `<desc>` for screen readers. If the Downloads directory is not writable, the tool returns the recommendation without a card instead of failing.

## Catalog policy

The catalog currently holds 78 entries, 73 of them verified through the GitHub API.

- Every entry in [`catalog.json`](catalog.json) is hand-curated with a source URL, a category, stack tags, and a risk note. Each item carries `kind: "plugin" | "app" | "list"`: only `plugin` entries are ranked as installable recommendations; `app` and `list` entries appear separately as related projects (up to six, stack- and star-ranked), never as `dsh plugin add` install commands.
- The `source` field says whether a repo was verified through the GitHub API or merely listed on dsh.so. Verified entries carry `verifiedAt` (last API check date); listed-but-unverified entries get a lower score. Run `node scripts/verify-catalog.mjs --online` to audit stars, archived repos and freshness, `--format json` for CI, or `--update` to refresh stars and dates. CI checks syntax, regressions and catalog integrity on every push across Linux and Windows (Node 22 and 24); a weekly job audits the GitHub API.
- Already installed plugins are excluded by default and can be opted back in with `includeInstalled`. Detection follows the active profile (`DSH_PROFILE_DIR` or `~/.dsh/active-profile.json` / `profile.json`, falling back to `~/.dsh/profiles/*`), resolves symlinks and Windows junctions, and reads `cordis.patch.yml`, `*.cordis.patch.json`, `package.json` dependencies / `dsh.profile.bundles`, and `node_modules` (including scoped packages).
- No network calls, no telemetry, no credential access, no automatic installation. Review a plugin's source before installing it.

## Contribute a plugin

Open a PR against `catalog.json` with: id, name, repo URL, `kind` (`plugin`, `app`, or `list`), stack tags, category, a one-line Chinese or English reason, source label, approximate stars, install command, and risk note. `plugin` entries must use `dsh plugin add` or "在 DSH 插件面板搜索"; `app`/`list` entries must not use `dsh plugin add`. Do not submit plugins that read credentials without an explicit, documented purpose.

## Why this exists

Discovery is the real bottleneck in the DSH ecosystem: new plugins appear faster than anyone can track them, and most never get found. Radar is a small, deterministic, repo-aware answer to "what should I install now?" — no LLM call, no ranking service, no dependency on a market API.

MIT licensed.
