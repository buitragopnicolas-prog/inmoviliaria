import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const base = 'https://api.github.com/repos/buitragopnicolas-prog/inmoviliaria';
async function get(path) {
  const r = await fetch(base + path, {
    headers: { 'User-Agent': 'JB-Production-Verification', Accept: 'application/vnd.github+json' },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(r.status, 200, 'GitHub no pudo verificar ' + path);
  return r.json();
}
export async function authorize(sha, run, attempt, request = get) {
  assert.match(sha, /^[a-f0-9]{40}$/);
  for (const id of [run, attempt]) assert.match(id, /^[1-9]\d{0,17}$/);
  const [workflow, execution, reviews, jobs] = await Promise.all([
    request('/actions/workflows/pipeline.yml'),
    request('/actions/runs/' + run),
    request('/actions/runs/' + run + '/approvals'),
    request('/actions/runs/' + run + '/attempts/' + attempt + '/jobs?per_page=100'),
  ]);
  assert.equal(execution.workflow_id, workflow.id);
  assert.equal(execution.head_branch, 'main');
  assert.equal(execution.head_sha, sha);
  assert.equal(execution.head_repository.full_name, 'buitragopnicolas-prog/inmoviliaria');
  assert.equal(execution.event, 'workflow_dispatch');
  assert.equal(execution.run_attempt, Number(attempt));
  assert.equal(execution.status, 'in_progress');
  assert.ok(
    reviews.some(
      (r) =>
        r.state === 'approved' &&
        r.user.login === 'buitragopnicolas-prog' &&
        r.environments.some((e) => e.name === 'production'),
    ),
    'Falta la aprobación humana de production',
  );
  assert.ok(
    jobs.jobs.some((j) => j.name === 'Publicar desde Jenkins local' && j.status === 'in_progress'),
  );
  for (const name of ['validate', 'backup-failure-gates'])
    assert.ok(
      jobs.jobs.some((j) => j.name === name && j.conclusion === 'success'),
      name,
    );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [sha, run, attempt] = process.argv.slice(2);
  await authorize(sha, run, attempt);
  console.log('GitHub confirmó la aprobación de producción para ' + sha);
}
