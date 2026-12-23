#!/usr/bin/env bash
# Foreground only. The operator submits shifts separately.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -d "$HOME/.nvm/versions/node/v22.24.0/bin" ]]; then
  export PATH="$HOME/.nvm/versions/node/v22.24.0/bin:$PATH"
fi
if [[ ! -s dist/apps/worker/main.js ]]; then
  echo 'Compile NightGuard first with pnpm compile.' >&2
  exit 1
fi
docker compose up -d --wait journal
exec systemd-inhibit --what=sleep:idle --mode=block --why='NightGuard foreground worker' node --env-file=.env dist/apps/worker/main.js
