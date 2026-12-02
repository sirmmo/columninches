#!/bin/sh
# Builds the relay's image (the OpenColumns relay from vendor/opencolumns, with the game folder
# game/) and (re)deploys it as the `columninches` Swarm stack, on a single-node swarm with Traefik
# (see deploy/stack.yml). Run from anywhere:
#   sh tools/deploy-relay.sh                 # store only: no model key (the default)
#   RELAY_KEYED=1 sh tools/deploy-relay.sh   # with the game's own key, the Docker secret openrouter_key:
#     printf %s 'sk-or-v1-...' | docker secret create openrouter_key -
set -e
cd "$(dirname "$0")/.."
files="-c deploy/stack.yml"
if [ -n "${RELAY_KEYED:-}" ]; then
  docker secret inspect openrouter_key >/dev/null 2>&1 || {
    echo "no Docker secret openrouter_key: printf %s 'sk-or-v1-...' | docker secret create openrouter_key -" >&2
    exit 1
  }
  files="$files -c deploy/stack.keyed.yml"
fi
tag="columninches-relay:$(git rev-parse --short HEAD)$(git diff --quiet -- relay vendor/opencolumns game || echo -dirty)"
docker build -f relay/Dockerfile -t "$tag" -t columninches-relay:latest .
# shellcheck disable=SC2086
RELAY_IMAGE="$tag" docker stack deploy --resolve-image never $files columninches
echo "deployed $tag ($([ -n "${RELAY_KEYED:-}" ] && echo 'with the model key' || echo 'store only'))"
