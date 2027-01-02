#!/usr/bin/env bash
# "deploy-version.sh clues v1.2.0" uploads what's already been built, and sends everyone to it
#
# "cf deploy" would do both at once, but it also checks the domain, and the token that workflows use can't see that. so if you change anything about
# where a worker can be reached (see cloudflare.config.ts), or what kinds of durable objects it has, run "cf deploy" yourself
set -euo pipefail

worker=$1
target=$2
if [[ "$target" == --restore ]]; then
    version=$3
    mode=${4:-deferred}
else
    mode=${3:-deferred}
fi

# leave busy rooms alone for up to two hours. a repair can ask them to reconnect right away
case "$mode" in
    deferred) strategy=(--durable-objects-code-update-mode deferred --durable-objects-code-update-max-delay 7200) ;;
    immediate) strategy=(--durable-objects-code-update-mode immediate) ;;
    *) echo "Unknown update strategy" >&2; exit 1 ;;
esac

if [[ "$target" != --restore ]]; then
    # the build itself names its worker. a leftover build for the other site has to fail before upload
    npx cf workers versions create --prebuilt --worker "$worker" --tag "$target"
fi

versions=$(npx cf workers versions list --worker "$worker" --per-page 100)
if [[ "$target" != --restore ]]; then
    # a tag may have been built more than once
    version=$(jq -er --arg tag "$target" 'map(select(.annotations["workers/tag"] == $tag)) | max_by(.number) | .id' <<<"$versions")
fi

deployments=$(npx cf workers deployments list --worker "$worker" --per-page 100 | jq -ce 'if type == "array" then . else .deployments end')
if [[ "$target" == --restore ]]; then
    # an upload alone doesn't tell us that this version ever served a game
    if ! jq -e --arg id "$version" 'any(.[]; .id == $id)' <<<"$versions" >/dev/null ||
        ! jq -e --arg id "$version" 'any(.[].versions[]; .version_id == $id and .percentage > 0)' <<<"$deployments" >/dev/null; then
        echo "Choose a retained version from this worker's recent deployments" >&2
        exit 1
    fi
fi

previous=$(jq -ce '.[0].versions // []' <<<"$deployments")
echo "Previous versions $previous" >&2
echo "Deploying $version to $worker with ${strategy[*]}" >&2
selection=$(jq -cn --arg id "$version" '[{version_id: $id, percentage: 100}]')
npx cf workers deployments create --worker "$worker" --strategy percentage --versions "$selection" "${strategy[@]}"
