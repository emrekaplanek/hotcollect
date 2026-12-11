#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd "$(dirname "$0")/.." && pwd)"
if ! command -v dotnet >/dev/null 2>&1; then
  task_dotnet_root="${HOTCOLLECT_DOTNET_ROOT:-$(dirname "$repo_root")/.dotnet}"
  if [[ ! -x "$task_dotnet_root/dotnet" ]]; then
    curl -fsSL https://dot.net/v1/dotnet-install.sh -o /tmp/hotcollect-dotnet-install.sh
    bash /tmp/hotcollect-dotnet-install.sh --channel 10.0 --install-dir "$task_dotnet_root"
  fi
  export DOTNET_ROOT="$task_dotnet_root"
  export PATH="$task_dotnet_root:$PATH"
fi
export DOTNET_CLI_HOME="${DOTNET_CLI_HOME:-/tmp/hotcollect-dotnet-home}"
export NUGET_PACKAGES="${NUGET_PACKAGES:-/tmp/hotcollect-nuget}"
export DOTNET_CLI_TELEMETRY_OPTOUT=1
cd "$repo_root"
dotnet --version
npm ci --prefix client --cache /tmp/hotcollect-npm --no-audit --no-fund
npm run build
dotnet restore HotCollect.slnx
dotnet build src/HotCollect.Api --no-restore --nologo
