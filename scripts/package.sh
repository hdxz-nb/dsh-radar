#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
NODE="${DSH_NODE_EXECUTABLE:-node}"
if [ -n "${DSH_NODE_EXECUTABLE:-}" ]; then export ELECTRON_RUN_AS_NODE=1; fi
"$NODE" -e "JSON.parse(require('node:fs').readFileSync('catalog.json','utf8'));JSON.parse(require('node:fs').readFileSync('aliases.json','utf8'))"
"$NODE" --check index.js
"$NODE" --check client.js
artifact="dsh-radar-$("$NODE" -p "require('./package.json').version").tgz"
rm -f "$artifact"
tar --exclude='.git' --exclude='node_modules' --exclude='*.tgz' \
  --exclude='test' --exclude='scripts/package.sh' --exclude='launch' \
  -czf "$artifact" package.json index.js client.js catalog.json aliases.json cordis.patch.yml \
  locale icon.svg docs scripts/verify-catalog.mjs README.md README.zh-CN.md LICENSE CONTRIBUTING.md
echo "$artifact"
