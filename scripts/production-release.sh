#!/usr/bin/env bash
set -euo pipefail
release="${1:-}"
[[ "$release" =~ ^[a-f0-9]{40}$ ]] || exit 2
repo="$(cd "$(dirname "$0")/.." && pwd)"
# This command is run under the restricted SSH checkout lock. Every invocation
# creates a new receipt; no previous successful backup can hide a current failure.
receipt="$(python3 "$repo/scripts/backup-production.py" create "$release")"
INMO_PRODUCTION_BACKUP_RECEIPT="$receipt" bash "$repo/scripts/deploy-vps.sh" prod "$release"
if [[ -s /etc/asesoria-inmobiliaria/dev-signer.pub ]]; then
  # The public end-to-end probe requires HTTPS. Return a first installation to
  # maintenance if that probe fails. An established deployment keeps its existing switch.
  switch=/var/www/jb-release/routes-enabled
  first=false
  close_first_release() {
    if [[ "$first" == true ]]; then rm -f "$switch"; fi
  }
  trap close_first_release EXIT
  trap 'exit 143' TERM HUP
  trap 'exit 130' INT
  if [[ ! -e "$switch" ]]; then
    first=true
    install -m 644 /dev/null "$switch"
  fi
  bash "$repo/scripts/e2e-production-vps.sh" "$release"
  first=false
  exit 0
fi
exec bash "$repo/scripts/e2e-production-vps.sh" "$release"
