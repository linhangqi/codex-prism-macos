#!/bin/zsh
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
bundle="/Applications/ChatGPT.app"
runtime="$bundle/Contents/Resources/cua_node/bin/node"
if [[ ! -x "$runtime" ]]; then
  runtime="$(command -v node)" || { print -u2 '需要 Node.js 22 或更新版本'; exit 1; }
fi
exec "$runtime" "${0:A:h}/launch.mjs" "$@"
