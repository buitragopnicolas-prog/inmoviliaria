import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseEnv } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { once } from 'node:events';
import { verifySonarGate, sonarConfig } from '../../scripts/sonar-gate.mjs';

const [mode, sha, run, attempt] = process.argv.slice(2);
assert.match(sha, /^[0-9a-f]{40}$/);
const repo = 'buitragopnicolas-prog/inmoviliaria';
const root = join(process.env.LOCALAPPDATA, 'JB');
const cfg = JSON.parse(
  readFileSync(join(root, 'jenkins', 'local-promotion.json'), 'utf8').replace(/^\uFEFF/, ''),
);
const dir = join(root, 'promociones', sha),
  source = join(dir, 'source'),
  archive = join(dir, 'prod.tar.gz');
const command = (file, args, options = {}) =>
  execFileSync(file, args, { stdio: 'inherit', windowsHide: true, timeout: 1800000, ...options });
const output = (file, args) =>
  command(file, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }).trim();
const gh = (path) => JSON.parse(output('gh', ['api', path]));
const docker = (...args) => command('docker', args);
const image = (component) => 'jb-dev-local-' + component + ':' + sha;

async function analyzeAtHome() {
  const sonar = sonarConfig();
  assert.equal(new URL(sonar.host).hostname, '127.0.0.1');
  try {
    await verifySonarGate(sha, sonar);
    return;
  } catch {
    /* collect the current CI coverage */
  }
  const reports = mkdtempSync(join(dir, 'coverage-'));
  const deadline = Date.now() + 40 * 60000;
  let artifact;
  while (Date.now() < deadline && !artifact) {
    const actions = gh(
      'repos/' +
        repo +
        '/actions/workflows/pipeline.yml/runs?event=push&branch=main&head_sha=' +
        sha +
        '&per_page=10',
    );
    const ci = actions.workflow_runs.find(
      (r) => r.head_sha === sha && r.event === 'push' && r.head_branch === 'main',
    );
    if (ci) {
      const name = 'sonar-coverage-' + ci.id + '-' + ci.run_attempt;
      const available = gh('repos/' + repo + '/actions/runs/' + ci.id + '/artifacts?name=' + name);
      if (available.artifacts.some((a) => a.name === name && !a.expired)) {
        command('gh', [
          'run',
          'download',
          String(ci.id),
          '--repo',
          repo,
          '--name',
          name,
          '--dir',
          reports,
        ]);
        artifact = name;
        break;
      }
      if (ci.status === 'completed' && ci.conclusion !== 'success')
        throw new Error('CI terminó antes de publicar la cobertura');
    }
    await delay(20000);
  }
  assert.ok(artifact, 'Falta la cobertura de CI para este SHA');
  for (const file of ['lcov.info', 'python.xml'])
    assert.ok(readFileSync(join(reports, file)).length > 0);
  const bundle = join(reports, 'source.bundle');
  command('git', ['bundle', 'create', bundle, 'HEAD']);
  const scanner =
    'sonarsource/sonar-scanner-cli@sha256:a3f4215076706c95a17a68c19322ee916e40a3acd081a8c1a1e839e0194afa57';
  const volume = 'jb-sonar-run-' + randomUUID(),
    mount = volume + ':/usr/src';
  docker('volume', 'create', volume);
  try {
    docker(
      'run',
      '--rm',
      '--user',
      '0',
      '--entrypoint',
      'sh',
      '-v',
      mount,
      scanner,
      '-ec',
      'chown 1000:1000 /usr/src',
    );
    docker(
      'run',
      '--rm',
      '--entrypoint',
      'sh',
      '-v',
      mount,
      '-v',
      bundle + ':/repo.bundle:ro',
      scanner,
      '-ec',
      'git -C /usr/src init -q && git -C /usr/src fetch -q /repo.bundle HEAD && git -C /usr/src checkout -q --detach FETCH_HEAD',
    );
    docker(
      'run',
      '--rm',
      '-u',
      '0',
      '--entrypoint',
      'sh',
      '-v',
      mount,
      image('api'),
      '-ec',
      'cp -a /app/node_modules /usr/src/node_modules',
    );
    docker(
      'run',
      '--rm',
      '--network',
      'inmoviliaria_sonar',
      '-v',
      mount,
      '-v',
      reports + ':/usr/src/coverage:ro',
      '-v',
      'inmoviliaria_sonar_scanner_cache:/opt/sonar-scanner/.sonar',
      '-e',
      'SONAR_TOKEN',
      '-e',
      'SONAR_HOST_URL=http://sonarqube:9000',
      scanner,
      '-Dsonar.projectKey=' + sonar.project,
      '-Dsonar.scm.revision=' + sha,
      '-Dsonar.working.directory=/tmp/jb-analysis',
    );
    await verifySonarGate(sha, sonar);
  } finally {
    docker('volume', 'rm', volume);
  }
}

async function qualify() {
  mkdirSync(dir, { recursive: true });
  const principal = output('whoami', []);
  command('icacls.exe', [
    dir,
    '/inheritance:r',
    '/grant:r',
    principal + ':(OI)(CI)F',
    '*S-1-5-18:(OI)(CI)F',
  ]);
  if (!existsSync(join(source, '.git')))
    command('git', [
      'clone',
      '--no-checkout',
      '--single-branch',
      '--branch',
      'main',
      'https://github.com/' + repo + '.git',
      source,
    ]);
  process.chdir(source);
  assert.equal(output('git', ['remote', 'get-url', 'origin']), 'https://github.com/' + repo + '.git');
  if (existsSync(join(source, 'package.json')))
    assert.equal(output('git', ['status', '--porcelain', '--untracked-files=normal']), '');
  command('git', ['fetch', 'origin', 'main']);
  command('git', ['merge-base', '--is-ancestor', sha, 'origin/main']);
  command('git', ['checkout', '--detach', sha]);
  assert.equal(output('git', ['status', '--porcelain', '--untracked-files=normal']), '');
  const env = parseEnv(readFileSync(cfg.devEnv, 'utf8'));
  assert.equal(env.POSTGRES_DB, 'inmobiliaria_ci');
  Object.assign(process.env, parseEnv(readFileSync(cfg.sonarEnv, 'utf8')), {
    SONAR_HOST_URL: 'http://127.0.0.1:9002',
    DATABASE_URL:
      'postgresql://' +
      encodeURIComponent(env.POSTGRES_APP_USER) +
      ':' +
      encodeURIComponent(env.POSTGRES_APP_PASSWORD) +
      '@127.0.0.1:5547/inmobiliaria_ci?schema=public',
    E2E_ADMIN_EMAIL: env.ADMIN_INITIAL_EMAIL,
    E2E_ADMIN_PASSWORD: env.ADMIN_INITIAL_PASSWORD,
    E2E_CUSTOMER_EMAIL: env.CUSTOMER_INITIAL_EMAIL,
    E2E_CUSTOMER_PASSWORD: env.CUSTOMER_INITIAL_PASSWORD,
  });
  const manifest = JSON.parse(readFileSync(cfg.template, 'utf8'));
  assert.equal(manifest.name, 'jb-dev-local');
  for (const s of Object.values(manifest.services)) {
    for (const port of s.ports || [])
      assert.ok(
        (typeof port === 'string' && port.startsWith('127.0.0.1:')) || port.host_ip === '127.0.0.1',
      );
    assert.ok(!s.container_name && !s.privileged && !s.network_mode);
  }
  manifest.services.api.image = manifest.services.inicializar.image = image('api');
  manifest.services.web.image = image('web');
  for (const v of manifest.services['postgres-app-init'].volumes)
    if (v.target.endsWith('configure-app-role.sql'))
      v.source = join(source, 'docker/postgres/configure-app-role.sql');
  for (const v of manifest.services['minio-init'].volumes)
    if (v.target.endsWith('app-policy.json')) v.source = join(source, 'docker/minio/app-policy.json');
  for (const v of manifest.services.web.volumes)
    if (v.target.endsWith('/ci-qr.svg'))
      v.source = join(source, 'scripts/fixtures/manual-payment-qr.svg');
  const compose = join(dir, 'compose.json');
  writeFileSync(compose, JSON.stringify(manifest));
  for (const component of ['api', 'web']) {
    const args = [
      'build',
      '--provenance=false',
      '--label',
      'org.opencontainers.image.revision=' + sha,
      '-f',
      'apps/' + component + '/Dockerfile',
      '-t',
      image(component),
    ];
    if (component === 'web') args.push('--build-arg', 'NEXT_PUBLIC_API_URL=http://127.0.0.1:4147');
    docker(...args, '.');
  }
  const stack = ['compose', '-p', 'jb-dev-local', '--env-file', cfg.devEnv, '-f', compose];
  docker(...stack, 'run', '--rm', 'inicializar', 'npm', 'run', 'db:migrate', '-w', '@inmobiliaria/api');
  docker(...stack, 'up', '-d', '--wait', '--wait-timeout', '180', 'api', 'web');
  // npm.cmd requires cmd.exe on the Windows Jenkins agent. Both command strings are constants.
  command('cmd.exe', ['/d', '/c', 'npm ci --no-audit']);
  command('cmd.exe', ['/d', '/c', 'npm run prisma:generate -w @inmobiliaria/api']);
  command('cmd.exe', ['/d', '/c', 'npm run build -w @inmobiliaria/api']);
  await analyzeAtHome();
  // Each signed proof has its own immutable archive. Switch the pointer only after successful signing.
  const packaged = join(dir, 'prod-' + randomUUID() + '.tar.gz');
  command(process.execPath, [
    'ops/jenkins/qualify-dev.mjs',
    sha,
    cfg.payments,
    cfg.qr,
    cfg.signingKey,
    packaged,
  ]);
  writeFileSync(archive + '.path', packaged);
}

async function deliver() {
  for (const id of [run, attempt]) assert.match(id, /^[1-9]\d{0,17}$/);
  process.chdir(source);
  command(process.execPath, ['ops/jenkins/github-approval.mjs', sha, run, attempt]);
  const file = readFileSync(archive + '.path', 'utf8');
  assert.equal(dirname(resolve(file)), resolve(dir));
  assert.match(cfg.host, /^[0-9.]+$/);
  const ssh = spawn(
    'ssh',
    [
      '-T',
      '-F',
      'NUL',
      '-o',
      'BatchMode=yes',
      '-o',
      'IdentitiesOnly=yes',
      '-o',
      'StrictHostKeyChecking=yes',
      '-o',
      'UserKnownHostsFile=' + cfg.knownHosts,
      '-o',
      'ServerAliveInterval=20',
      '-o',
      'ConnectTimeout=15',
      '-i',
      cfg.deployKey,
      'root@' + cfg.host,
      sha + ' production-backup-e2e ' + run + ' ' + attempt,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true },
  );
  const done = once(ssh, 'close');
  const [[code]] = await Promise.all([done, pipeline(createReadStream(file), ssh.stdin)]);
  assert.equal(code, 0, 'El VPS rechazó o interrumpió el despliegue');
}
if (mode === 'dev') await qualify();
else if (mode === 'prod') await deliver();
else throw new Error('Destino desconocido');
