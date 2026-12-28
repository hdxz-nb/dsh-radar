# Changelog

## 0.5.1
- Split the catalog into `kind: plugin | app | list`; only plugins enter recommendation ranking and `installCommands`, while up to 6 non-plugin projects appear as a separate Related projects section in markdown, text, JSON and the web panel.
- Harden installed-plugin detection across active profiles, symlinks/junctions, `cordis.patch.yml`/`*.cordis.patch.json`, `package.json` dependencies and `dsh.profile.bundles`, and `node_modules`.
- Add category/owner diversity penalty and local Not interested feedback (`dsh-radar:feedback:v1`) passed through command, tool, report route and panel.
- Move Chinese/English search alias dictionary to `aliases.json` with built-in fallback.
- Cross-platform CI matrix (`ubuntu-latest`, `windows-latest` × Node 22/24) and catalog freshness check separating fatal stale/archive warnings from advisory manifest warnings (`--strict-manifest` to enforce).
- README, launch copy and catalog metadata updated to 78 curated / 73 verified entries.

## 0.1.0
- First release: /radar command and radar_recommend tool.
- Local bounded workspace stack detection.
- 58-entry hand-curated plugin catalog with source labels; 42 verified low-risk entries by default.
- Dependency-content parsing for `package.json`, `requirements.txt`, `pyproject.toml` (PEP 621/Poetry), `Pipfile`, `setup.py`, `go.mod`, and `Cargo.toml`; detected dependency names are exposed in the report, card, and tool output.
- Installed-plugin de-duplication from the profile patch.
- Shareable SVG card written under ~/Downloads/dsh-radar/.
