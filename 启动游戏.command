#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url=http://127.0.0.1:5178/
ready() {
  curl --silent --fail --max-time 2 "$url" | grep -q "METROPOLIS · 城市营造"
}
if ready; then
  open "$url"
  exit 0
fi
if ! command -v npm >/dev/null; then
  echo "需要先安装 Node.js 22.12 或更高版本。"
  read -k 1
  exit 1
fi
[[ -x node_modules/.bin/vite ]] || npm ci --no-fund --no-audit
echo "关闭此终端会停止本次游戏服务。"
npm run dev -- --open
