import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { validateProof, verifyDev } from './dev-proof.mjs';
import { authorize } from './github-approval.mjs';

test('La entrega espera la revisión del entorno, CI y la ejecución del mismo commit', async () => {
  const sha = 'a'.repeat(40);
  const record = {
    workflow_id: 123,
    head_branch: 'main',
    head_sha: sha,
    head_repository: { full_name: 'buitragopnicolas-prog/inmoviliaria' },
    event: 'workflow_dispatch',
    run_attempt: 1,
    status: 'in_progress',
  };
  const reviews = [
    {
      state: 'approved',
      user: { login: 'buitragopnicolas-prog' },
      environments: [{ name: 'production' }],
    },
  ];
  const jobs = [
    { name: 'Publicar desde Jenkins local', status: 'in_progress' },
    { name: 'validate', conclusion: 'success' },
    { name: 'backup-failure-gates', conclusion: 'success' },
  ];
  const request = async (path) =>
    path.endsWith('pipeline.yml')
      ? { id: 123 }
      : path.endsWith('/approvals')
        ? reviews
        : path.includes('/jobs?')
          ? { jobs }
          : record;
  await authorize(sha, '100', '1', request);
  await assert.rejects(authorize('b'.repeat(40), '100', '1', request));
  await assert.rejects(authorize(sha, '100', '2', request));
  reviews[0].state = 'rejected';
  await assert.rejects(authorize(sha, '100', '1', request));
  reviews[0].state = 'approved';
  jobs[2].conclusion = 'failure';
  await assert.rejects(authorize(sha, '100', '1', request));
});

test('Una firma confiable vincula el commit, el paquete de imágenes y las pruebas de DEV', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jb-proof-test-')),
    previous = process.cwd();
  const run = (command, ...args) =>
    execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    process.chdir(dir);
    run('git', 'init', '--quiet');
    run('git', 'config', 'user.email', 'jb@example.test');
    run('git', 'config', 'user.name', 'Jenkins de prueba');
    run('git', 'remote', 'add', 'origin', dir);
    run('git', 'commit', '--allow-empty', '-qm', 'Base de prueba');
    const sha = run('git', 'rev-parse', 'HEAD'),
      key = join(dir, 'key');
    run('ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', key);
    const pub = readFileSync(key + '.pub', 'utf8').trim();
    const record = {
      schema: 1,
      sha,
      finishedAt: new Date().toISOString(),
      sonarAnalysis: 'analysis-test-1',
      web: 'sha256:' + 'a'.repeat(64),
      api: 'sha256:' + 'b'.repeat(64),
      payments: 'c'.repeat(64),
      archive: 'd'.repeat(64),
      paymentCases: 5,
    };
    const stamp = Date.now(),
      tag = 'jb-dev/' + sha + '/' + stamp,
      file = join(dir, 'proof');
    writeFileSync(file, JSON.stringify(record) + '\n');
    assert.throws(() => verifyDev(sha, pub), /Falta/);
    run(
      'git',
      '-c',
      'gpg.format=ssh',
      '-c',
      'user.signingkey=' + key,
      'tag',
      '-s',
      '-F',
      file,
      tag,
      sha,
    );
    assert.deepEqual(verifyDev(sha, pub), record);
    const other = join(dir, 'otro');
    run('ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', other);
    assert.throws(() => verifyDev(sha, readFileSync(other + '.pub', 'utf8').trim()));
    assert.throws(() => verifyDev(sha, pub, file, file), /pago/);
    assert.throws(() => validateProof({ ...record, sha: '0'.repeat(40) }, sha));
    assert.throws(() => validateProof({ ...record, paymentCases: 4 }, sha));
    assert.throws(() => validateProof(record, sha, stamp + 86401000), /caducó/);
    run('git', 'tag', '-a', 'jb-dev/' + sha + '/' + (stamp + 1), '-F', file, sha);
    assert.throws(() => verifyDev(sha, pub));
  } finally {
    process.chdir(previous);
    rmSync(dir, { recursive: true, force: true });
  }
});
