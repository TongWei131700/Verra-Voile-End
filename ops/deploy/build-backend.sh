#!/usr/bin/env bash
set -euo pipefail

# Run in a disposable copy of the signed commit, without the production .env.
if (( EUID == 0 )) || [[ -e .env || -L .env || -e uploads || -L uploads ]]; then
  echo 'Build the API as an unprivileged user in a fresh release directory.' >&2
  exit 1
fi

node -e 'const [major, minor] = process.versions.node.split(".").map(Number); if (major < 22 || (major === 22 && minor < 20)) throw Error("Node 22.20 or newer is required")'
npm ci --include=dev --no-audit --no-fund
npm run spec:check
npm run test:agent
npm prune --omit=dev --ignore-scripts --no-audit --no-fund
node --check src/index.js
node -e 'require("sharp"); require("mysql2/promise"); require("express")'
