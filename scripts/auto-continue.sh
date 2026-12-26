#!/usr/bin/env bash
# Read-only. Never dispatch, configure sign-in, enable services or upload.
set -eu -o pipefail
summary=${GITHUB_STEP_SUMMARY:-/dev/null}
status=0
report(){
  printf '%s | %s | %s\n' "$1" "$2" "$3" | tee -a "$summary"
  case "$2" in
    FAILED) status=1 ;;
    WAITING) if [[ $status == 0 ]]; then status=2; fi ;;
  esac
}
printf 'Check | State | Evidence\n---|---|---\n' >> "$summary"
probe(){
  local result code body value
  if ! result=$(curl -sS --max-time 15 -H "Authorization: Bearer $2" -w $'\n%{http_code}' "$3"); then
    report "$1" FAILED transport; return
  fi
  code=${result##*$'\n'}
  body=${result%$'\n'*}
  if [[ $code != 200 ]]; then
    reason=$(jq -r '[.error.details[]?.reason | select(type=="string" and test("^[A-Z_]{1,64}$"))][0] // "UNKNOWN"' <<< "$body" 2>/dev/null) || reason=UNKNOWN
    report "$1" FAILED "HTTP $code $reason"; return
  fi
  value=$(jq -r "$4" <<< "$body" 2>/dev/null) || value=invalid
  case "$value" in
    ENABLED|true) report "$1" CHECKED "$value" ;;
    DISABLED|false) report "$1" WAITING "$value" ;;
    *) report "$1" FAILED 'unexpected response' ;;
  esac
}
project=serene-arch-studio
if token=$(gcloud auth print-access-token 2>/dev/null) && [[ -n $token ]]; then
  permissions='["resourcemanager.projects.get","serviceusage.services.get","serviceusage.services.use","serviceusage.services.list","serviceusage.services.enable","cloudfunctions.functions.create","cloudbuild.builds.create"]'
  if result=$(curl -sS --max-time 15 -H "Authorization: Bearer $token" -H 'Content-Type: application/json' -d "{\"permissions\":$permissions}" "https://cloudresourcemanager.googleapis.com/v1/projects/$project:testIamPermissions"); then
    if jq -e 'type=="object" and (has("error")|not)' <<< "$result" >/dev/null; then
      for permission in $(jq -r '.[]' <<< "$permissions"); do
        if jq -e --arg p "$permission" '(.permissions // []) | index($p)!=null' <<< "$result" >/dev/null; then
          report "$permission" CHECKED granted
        else
          report "$permission" CHECKED 'not returned'
        fi
      done
    else
      report IAM FAILED 'permission test unavailable'
    fi
  fi
  probe Billing "$token" "https://cloudbilling.googleapis.com/v1/projects/$project/billingInfo" '.billingEnabled'
  for api in cloudbuild cloudfunctions artifactregistry pubsub cloudscheduler; do
    probe "$api" "$token" "https://serviceusage.googleapis.com/v1/projects/$project/services/$api.googleapis.com" '.state'
  done
else
  report Google FAILED 'Cannot get access token'
fi
report Functions WAITING 'Deployment disabled under zero-cost policy'
if [[ -n ${CF_READ_TOKEN:-} ]]; then
  probe Workers "$CF_READ_TOKEN" 'https://api.cloudflare.com/client/v4/accounts/aec23a55e10eea9fcb2cb9bcbaf69298/workers/scripts' '.success'
else
  report Workers WAITING 'No separate read token'
fi
report 'Worker release' WAITING 'Requires separate approval and free quota review'
exit "$status"
