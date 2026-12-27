---
name: Plugin submission
about: Suggest a plugin for the catalog
title: 'catalog: '
labels: catalog
assignees: ''
---

Kind (plugin / app / list):
Repo URL:
Category:
Stacks (all/node/frontend/python/go/rust/devops/security/agent/windows):
One-line reason:
Source label (GitHub 已核验 / dsh.so 收录):
Approximate stars:
Risk note (low/unknown/experimental):
Install command (required by kind):
- `plugin`: start with `dsh plugin add ` (e.g. `dsh plugin add github:owner/repo`), or `在 DSH 插件面板搜索 ` for dsh.so panel entries
- `app`: `打开仓库下载客户端` (installEn: `Download from the repository`) — standalone desktop clients/apps must not contain `dsh plugin add` in either `install` or `installEn`
- `list`: `浏览器打开仓库即可` (installEn: `Open in browser`) — awesome lists and indexes; neither field may contain `dsh plugin add`

Please confirm: no undocumented credential access, no auto-install behavior.
