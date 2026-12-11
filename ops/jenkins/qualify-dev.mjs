import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { digest, git, paymentDigest, validateProof } from './dev-proof.mjs';
import { sonarConfig, verifySonarGate } from '../../scripts/sonar-gate.mjs';

const [sha, config, qr, signer, archivePath] = process.argv.slice(2);
assert.match(sha, /^[a-f0-9]{40}$/);
assert.equal(git('rev-parse', 'HEAD'), sha);
assert.equal(git('status', '--porcelain', '--untracked-files=normal'), '');
const inspect = (name) =>
  JSON.parse(
    execFileSync('docker', ['inspect', 'jb-dev-local-' + name + '-1'], { encoding: 'utf8' }),
  )[0];
function live(name, port, expectedPort) {
  const c = inspect(name);
  assert.equal(c.Config.Labels['com.docker.compose.project'], 'jb-dev-local');
  assert.equal(c.State.Running, true);
  assert.deepEqual(c.NetworkSettings.Ports[port + '/tcp'], [
    { HostIp: '127.0.0.1', HostPort: String(expectedPort) },
  ]);
  return c;
}
function application() {
  const web = live('web', 3000, 3147),
    api = live('api', 4000, 4147);
  for (const container of [api, web])
    assert.equal(container.Config.Labels['org.opencontainers.image.revision'], sha);
  const expected = JSON.parse(readFileSync(config, 'utf8')).data;
  assert.equal(expected.PAYMENT_MODE, 'manual');
  for (const [k, v] of Object.entries(expected))
    assert.ok(api.Config.Env.includes(k + '=' + v), 'Configuración de pagos distinta en DEV');
  return { api: api.Image, web: web.Image };
}
const before = application();
live('postgres', 5432, 5547);
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.host, '127.0.0.1:5547');
assert.equal(db.pathname, '/inmobiliaria_ci');
const api = 'http://127.0.0.1:4147/api',
  web = 'http://127.0.0.1:3147';
const health = await fetch(api + '/health/ready', { signal: AbortSignal.timeout(8000) });
assert.equal((await health.json()).status, 'ok');
for (const route of ['/', '/inmuebles', '/comprar', '/vehiculos-y-bienes', '/login', '/pinlaw']) {
  const r = await fetch(web + route, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  assert.equal(r.status, 200, route);
  assert.match(await r.text(), /<h1[\s>]/i, route);
}
const received = await fetch(web + '/payments/bancolombia-breb.jpeg', { redirect: 'error' });
assert.equal(received.status, 200);
assert.equal(digest(Buffer.from(await received.arrayBuffer())), digest(readFileSync(qr)));
const analysis = await verifySonarGate(sha, sonarConfig());
const file = 'coverage/manual-payments-e2e.json';
const previous = (() => {
  try {
    return JSON.parse(readFileSync(file)).run;
  } catch {
    return '';
  }
})();
execFileSync(process.execPath, ['scripts/e2e-manual-payments-ci.mjs'], {
  stdio: 'inherit',
  timeout: 360000,
  env: {
    ...process.env,
    CI: 'true',
    ANTIMALWARE_ENABLED: 'true',
    PUBLIC_REGISTRATION_ENABLED: 'false',
    E2E_BASE_URL: api,
    E2E_WEB_URL: web,
  },
});
const report = JSON.parse(readFileSync(file));
assert.ok(report.passed && report.run && report.run !== previous && report.cases.length === 5);
assert.deepEqual(before, application());
const apiTag = 'asesoria-inmobiliaria-api:prod-' + sha,
  webTag = 'asesoria-inmobiliaria-web:prod-' + sha;
function docker(...args) {
  execFileSync('docker', args, { stdio: 'inherit', windowsHide: true, timeout: 1800000 });
}
docker('tag', before.api, apiTag);
docker(
  'build',
  '--provenance=false',
  '--label',
  'org.opencontainers.image.revision=' + sha,
  '--build-arg',
  'NEXT_PUBLIC_API_URL=https://asesoriainmobiliariajb.com',
  '-f',
  'apps/web/Dockerfile',
  '-t',
  webTag,
  '.',
);
const tmp = mkdtempSync(join(tmpdir(), 'jb-prod-images-'));
try {
  const tar = join(tmp, 'images.tar');
  docker('image', 'save', '-o', tar, apiTag, webTag);
  await pipeline(
    createReadStream(tar),
    createGzip({ level: 1 }),
    createWriteStream(archivePath, { flags: 'wx', mode: 0o600 }),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
const hash = createHash('sha256');
for await (const block of createReadStream(archivePath)) hash.update(block);
const receipt = validateProof(
  {
    schema: 1,
    sha,
    finishedAt: new Date().toISOString(),
    sonarAnalysis: analysis,
    ...before,
    payments: paymentDigest(config, qr),
    archive: hash.digest('hex'),
    paymentCases: report.cases.length,
  },
  sha,
);
const dir = mkdtempSync(join(tmpdir(), 'jb-dev-evidence-'));
try {
  const filename = join(dir, 'receipt.json'),
    name = 'jb-dev/' + sha + '/' + Date.now();
  writeFileSync(filename, JSON.stringify(receipt) + '\n');
  git(
    '-c',
    'gpg.format=ssh',
    '-c',
    'user.signingkey=' + resolve(signer),
    '-c',
    'user.name=JB Jenkins',
    '-c',
    'user.email=jenkins@localhost',
    'tag',
    '-s',
    '-F',
    filename,
    name,
    sha,
  );
  git('push', 'origin', 'refs/tags/' + name);
  console.log('DEV y Sonar aprobados para ' + sha);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
