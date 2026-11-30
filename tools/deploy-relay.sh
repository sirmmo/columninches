#!/bin/sh
# Builds the relay's image (the OpenColumns relay from vendor/opencolumns, with the game folder
# game/) and (re)deploys it as the `columninches` Swarm stack, on a single-node swarm with Traefik
# (see deploy/stack.yml). Run from anywhere:
#   sh tools/deploy-relay.sh
# The Docker secret `openrouter_key` must exist first:
#   printf %s 'sk-or-v1-...' | docker secret create openrouter_key -
set -e
cd "$(dirname "$0")/.."
docker secret inspect openrouter_key >/dev/null 2>&1 || {
  echo "no Docker secret openrouter_key: printf %s 'sk-or-v1-...' | docker secret create openrouter_key -" >&2
  exit 1
}
tag="columninches-relay:$(git rev-parse --short HEAD)$(git diff --quiet -- relay vendor/opencolumns game || echo -dirty)"
docker build -f relay/Dockerfile -t "$tag" -t columninches-relay:latest .
RELAY_IMAGE="$tag" docker stack deploy --resolve-image never -c deploy/stack.yml columninches
echo "deployed $tag"
