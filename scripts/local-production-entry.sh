#!/usr/bin/env bash
set -euo pipefail
umask 077
request=${SSH_ORIGINAL_COMMAND:-}
[[ "$request" =~ ^([0-9a-f]{40})\ production-backup-e2e\ ([1-9][0-9]{0,17})\ ([1-9][0-9]{0,6})$ ]] || exit 2
sha=${BASH_REMATCH[1]}
export JB_PRODUCTION_RUN=${BASH_REMATCH[2]} JB_PRODUCTION_ATTEMPT=${BASH_REMATCH[3]}
root=/opt/asesoria-inmobiliaria
protected=/etc/asesoria-inmobiliaria
export PATH="$root/sonar/runtime/bin:$PATH"
exec 8>/run/lock/asesoria-inmobiliaria-checkout.lock
flock 8
cd "$root/cd"
[[ "$(git remote get-url origin)" == https://github.com/buitragopnicolas-prog/inmoviliaria.git ]]
git fetch --quiet origin main
git merge-base --is-ancestor "$sha" origin/main
[[ -z "$(git status --porcelain --untracked-files=normal)" ]]
[[ "$(cat /root/asesoria-production-approved-sha)" == "$sha" ]]
# The public site stays in maintenance while JB reserves the policy for local testing.
[[ -s "$protected/approved-policy-sha256" ]] || { echo 'JB debe aprobar la política antes de publicar.' >&2; exit 1; }
node "$root/guards/github-approval.mjs" "$sha" "$JB_PRODUCTION_RUN" "$JB_PRODUCTION_ATTEMPT"
expected=$(node "$root/guards/dev-proof.mjs" "$sha" "$protected/manual-payments.json" "$root/payments/bancolombia-breb.jpeg" archive)
[[ "$expected" =~ ^[a-f0-9]{64}$ ]]
git checkout --quiet --detach "$sha"
archive=$(mktemp "$root/.prod-XXXXXX.tar.gz")
trap 'rm -f "$archive"' EXIT
# The approved signature covers every archive byte, including names and OCI metadata.
timeout 900 head -c 2147483649 > "$archive"
[[ "$(stat -c %s "$archive")" -le 2147483648 ]]
echo "$expected  $archive" | sha256sum --check --status
gzip -dc "$archive" | k3s ctr -n k8s.io images import --platform linux/amd64 - >/dev/null
for component in api web; do
  ref="docker.io/library/asesoria-inmobiliaria-$component:prod-$sha"
  k3s crictl inspecti "$ref" | python3 -c 'import json,sys; assert json.load(sys.stdin)["info"]["imageSpec"]["config"]["Labels"]["org.opencontainers.image.revision"] == sys.argv[1]' "$sha"
done
bash scripts/bootstrap-production-schema.sh "$sha"
policy_hash=$(kubectl -n asesoria-inmobiliaria exec postgres-0 -c postgres -- sh -ec 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -XAt -c "$1"' sh \
  "select json_build_array(coalesce(values->>'policyHref',''),coalesce(values->>'policyText','')) from \"SiteSection\" where id='contacto'" |
  node --input-type=module -e "import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';const [url,text]=JSON.parse(readFileSync(0));if(!url.trim()&&!text.trim())process.exit(1);console.log(createHash('sha256').update(JSON.stringify([url.trim()||(text.trim()?'/politica-de-datos':''),text.trim()])).digest('hex'));")
[[ "$policy_hash" =~ ^[a-f0-9]{64}$ && "$policy_hash" == "$(cat "$protected/approved-policy-sha256")" ]]
bash scripts/production-release.sh "$sha"
install -d -m 755 /var/www/jb-release
receipt=$(mktemp /var/www/jb-release/.receipt-XXXXXX)
printf '{"sha":"%s","run":"%s","attempt":"%s"}\n' "$sha" "$JB_PRODUCTION_RUN" "$JB_PRODUCTION_ATTEMPT" > "$receipt"
chmod 644 "$receipt"
mv -f "$receipt" /var/www/jb-release/completed.json
