#!/usr/bin/env bash
set -euo pipefail
umask 077
sha=${1:-}
[[ "$sha" =~ ^[0-9a-f]{40}$ && "$(git rev-parse HEAD)" == "$sha" ]]
ns=asesoria-inmobiliaria
pg=(kubectl -n "$ns" exec -i postgres-0 -c postgres -- sh -ec)
tables=$("${pg[@]}" 'psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select tablename from pg_tables where schemaname = '\''public'\'' order by tablename"')
if grep -Fxq _prisma_migrations <<< "$tables"; then exit 0; fi
[[ -z "$tables" ]] || { echo 'El esquema existente requiere revisión antes de la primera migración.' >&2; exit 1; }
install -d -m 700 /root/backups/production
backup=$(mktemp -d /root/backups/production/antes-del-primer-esquema-XXXXXXXX)
"${pg[@]}" 'pg_dump -Fc --no-owner --no-privileges -U "$POSTGRES_USER" "$POSTGRES_DB"' > "$backup/postgres.dump"
db=jb_empty_restore_$(openssl rand -hex 12)
"${pg[@]}" "createdb -U \"\$POSTGRES_USER\" $db"
trap '"${pg[@]}" "dropdb --if-exists -U \"\$POSTGRES_USER\" $db"' EXIT
"${pg[@]}" "pg_restore --exit-on-error --no-owner --no-privileges -U \"\$POSTGRES_USER\" -d $db" < "$backup/postgres.dump"
job=jb-primer-esquema-$(date +%s)
kubectl -n "$ns" create -f - <<YAML
apiVersion: batch/v1
kind: Job
metadata: {name: $job}
spec:
  backoffLimit: 0
  activeDeadlineSeconds: 600
  ttlSecondsAfterFinished: 86400
  template:
    metadata: {labels: {job-role: db-init}}
    spec:
      restartPolicy: Never
      containers:
      - name: migrate
        image: asesoria-inmobiliaria-api:prod-$sha
        imagePullPolicy: Never
        command: ["npm","run","db:migrate","-w","@inmobiliaria/api"]
        envFrom: [{secretRef: {name: jb-migrator}}]
YAML
kubectl -n "$ns" wait --for=condition=complete "job/$job" --timeout=600s
