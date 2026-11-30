#!/bin/sh
# Copies the OpenColumns engine (https://github.com/sirmmo/opencolumns) into vendor/opencolumns/:
# its modules (src/), the OpenRouter callback page (web/), the relay (relay/, without
# node_modules), the simulator and the checker (tools/), the example game the relay's tests use,
# and its licence; and notes the version and commit in vendor/opencolumns/VERSION.
#   sh tools/vendor-opencolumns.sh [path to an opencolumns checkout]   (default: ../opencolumns,
#   or $OPENCOLUMNS)
# Column Inches changes nothing in vendor/: change the engine there, and copy it again.
set -e
cd "$(dirname "$0")/.."
src=${1:-${OPENCOLUMNS:-../opencolumns}}
[ -f "$src/src/engine.js" ] || { echo "no OpenColumns checkout at $src" >&2; exit 1; }
dst=vendor/opencolumns
rm -rf "$dst"
mkdir -p "$dst/relay" "$dst/tools" "$dst/examples"
cp -r "$src/src" "$src/web" "$dst/"
cp "$src/LICENSE" "$src/package.json" "$dst/"
cp "$src/relay/server.mjs" "$src/relay/package.json" "$src/relay/package-lock.json" "$src/relay/Dockerfile" "$dst/relay/"
cp -r "$src/relay/test" "$dst/relay/"
cp "$src/tools/simulate.mjs" "$src/tools/check.mjs" "$dst/tools/"
cp -r "$src/examples/carrowmere" "$dst/examples/"
version=$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' "$src/package.json")
commit=$(git -C "$src" rev-parse --short=12 HEAD 2>/dev/null || echo unknown)
dirty=$(git -C "$src" status --porcelain 2>/dev/null | grep -q . && echo " (with uncommitted changes)" || true)
printf 'opencolumns %s\ncommit %s%s\ncopied %s by tools/vendor-opencolumns.sh\n' "$version" "$commit" "$dirty" "$(date -u +%Y-%m-%d)" > "$dst/VERSION"
cat "$dst/VERSION"
