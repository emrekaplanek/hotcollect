#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd "$(dirname "$0")/.." && pwd)"
if ! command -v dotnet >/dev/null 2>&1; then
  task_dotnet_root="${HOTCOLLECT_DOTNET_ROOT:-$(dirname "$repo_root")/.dotnet}"
  export DOTNET_ROOT="$task_dotnet_root"
  export PATH="$task_dotnet_root:$PATH"
fi
export DOTNET_CLI_HOME="${DOTNET_CLI_HOME:-/tmp/hotcollect-dotnet-home}"
export NUGET_PACKAGES="${NUGET_PACKAGES:-/tmp/hotcollect-nuget}"
export DOTNET_CLI_TELEMETRY_OPTOUT=1
cd "$repo_root"
if curl -fsS http://127.0.0.1:3000/api/session 2>/dev/null | python3 -c 'import json,sys; assert "googleConfigured" in json.load(sys.stdin)' 2>/dev/null; then
  echo 'HotCollect already responds on port 3000.'
  exit 0
fi
if ss -ltnH 'sport = :3000' | rg -q .; then
  echo 'Port 3000 is occupied by another service; nothing was stopped.' >&2
  exit 1
fi
nohup env ASPNETCORE_ENVIRONMENT="${ASPNETCORE_ENVIRONMENT:-Development}" dotnet run --project src/HotCollect.Api --no-build --no-launch-profile --urls http://0.0.0.0:3000 >/tmp/hotcollect-api.log 2>&1 &
echo "$!" >/tmp/hotcollect-api.pid
for attempt in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:3000/api/session 2>/dev/null | python3 -c 'import json,sys; assert "googleConfigured" in json.load(sys.stdin)' 2>/dev/null; then
    echo 'HotCollect responds on port 3000.'
    exit 0
  fi
  sleep .25
done
cat /tmp/hotcollect-api.log >&2
exit 1
