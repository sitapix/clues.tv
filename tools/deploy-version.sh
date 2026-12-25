#!/usr/bin/env bash
# "deploy-version.sh clues v1.2.0" uploads what's already been built, and sends everyone to it
#
# "cf deploy" would do both at once, but it also checks the domain, and the token that workflows use can't see that. so if you change anything about
# where a worker can be reached (see cloudflare.config.ts), or what kinds of durable objects it has, run "cf deploy" yourself
set -euo pipefail

worker=$1
tag=$2

npx cf workers versions create --prebuilt --tag "$tag"

# the newest one is first. going back to an earlier release uploads it again, so there could be more than one with this tag
version=$(npx cf workers versions list --worker "$worker" | jq -er --arg tag "$tag" 'map(select(.annotations["workers/tag"] == $tag)) | max_by(.number) | .id')

npx cf workers deployments create --worker "$worker" --strategy percentage --versions "[{\"version_id\":\"$version\",\"percentage\":100}]"
