#!/usr/bin/env bash
# Starts a built image against an empty, throw-away PostgreSQL and checks what is inside it.
# Uses its own network and containers; never touches the Compose project, its volumes or its database.
set -euo pipefail
image=${1:?image name}
cd "$(dirname "$0")/.."
id=hc-image-check-$$
trap 'docker rm -f "$id-db" "$id-app" >/dev/null 2>&1; docker network rm "$id" >/dev/null 2>&1' EXIT

listing=$(docker run --rm --user 0 --entrypoint find "$image" / -xdev \( -path /proc -o -path /sys \) -prune -o -type f -print)
if grep -Ei '/mobile/|/node_modules/|/Pods/|\.(apk|aab|ipa|jks|keystore|p8|p12|mobileprovision|xcarchive)$|/\.env|/client_secret|/app/.*\.(cs|tsx?|jsx)$' <<<"$listing"; then
  echo "The image contains files that do not belong in it." >&2; exit 1
fi
grep -q '^/app/wwwroot/index.html$' <<<"$listing" || { echo "The web client is missing." >&2; exit 1; }

docker network create "$id" >/dev/null
docker run -d --name "$id-db" --network "$id" --tmpfs /var/lib/postgresql/data -e POSTGRES_USER=ci -e POSTGRES_PASSWORD=ci-only -e POSTGRES_DB=hotmigrator_test postgres:17 >/dev/null
# The image's first start uses a temporary server on the socket only, so wait for TCP.
for _ in $(seq 60); do docker exec "$id-db" pg_isready -h 127.0.0.1 -U ci -d hotmigrator_test >/dev/null 2>&1 && break; sleep 1; done
docker exec -i "$id-db" psql -v ON_ERROR_STOP=1 -q -U ci -d hotmigrator_test < tests/fixtures/catalog.sql
owner="Host=$id-db;Database=hotmigrator_test;Username=ci;Password=ci-only"
app="Host=$id-db;Database=hotmigrator_test;Username=hotcollect_app;Password=ci-only-app"
docker run --rm --network "$id" -e ConnectionStrings__Migrations="$owner" -e ConnectionStrings__Catalog="$app" "$image" --migrate
docker run -d --name "$id-app" --network "$id" -p 127.0.0.1::8080 -e ConnectionStrings__Catalog="$app" -e Database__AutoMigrate=true \
  -e DataProtection__KeySecret=ci-only-key-secret-0123456789-abcdefgh -e AllowedHosts='*' "$image" >/dev/null
url="http://$(docker port "$id-app" 8080 | head -1)"
for _ in $(seq 40); do curl -fs "$url/health" >/dev/null && break; sleep 1; done
curl -fsS "$url/health" || { docker logs "$id-app" | tail -20; exit 1; }
curl -fsS "$url/" | grep -q '<div id="root"' && echo " web client served"
curl -fsS "$url/api/v1/session" | grep -q '"authenticated":false' && echo "api answers"
if [[ $(curl -sS -o /dev/null -w '%{http_code}' "$url/api/v1/admin/release") != 401 ]]; then
  echo "Release information must require authentication." >&2; exit 1
fi
echo "release information requires authentication"
docker exec "$id-db" psql -U ci -d hotmigrator_test -Atc 'SELECT count(*) FROM hotcollect.schema_versions' | grep -qx "$(ls migrations/*.sql | wc -l | tr -d ' ')" && echo "all migrations applied"
