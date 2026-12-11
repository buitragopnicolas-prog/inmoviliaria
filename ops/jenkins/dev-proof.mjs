import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', timeout: 60000, windowsHide: true }).trim();
const shaPattern = /^[a-f0-9]{40}$/;

export function validateProof(receipt, sha, now = Date.now()) {
  assert.ok(
    shaPattern.test(sha) && receipt.schema === 1 && receipt.sha === sha,
    'Versión de DEV incorrecta',
  );
  const age = now - Date.parse(receipt.finishedAt);
  assert.ok(age >= -60000 && age < 86400000, 'La validación de DEV caducó');
  assert.match(receipt.sonarAnalysis, /^[a-zA-Z0-9_-]{8,100}$/);
  for (const image of [receipt.api, receipt.web]) assert.match(image, /^sha256:[a-f0-9]{64}$/);
  assert.match(receipt.payments, /^[a-f0-9]{64}$/);
  assert.match(receipt.archive, /^[a-f0-9]{64}$/);
  assert.equal(receipt.paymentCases, 5);
  return receipt;
}

export function paymentDigest(config, qr) {
  return digest(Buffer.from(digest(readFileSync(config)) + ':' + digest(readFileSync(qr))));
}

export function verifyDev(sha, publicKey, config, qr) {
  assert.match(sha, shaPattern);
  assert.match(publicKey, /^ssh-ed25519 [A-Za-z0-9+/=]+(?: [^\r\n]*)?$/);
  const prefix = 'refs/tags/jb-dev/' + sha + '/';
  const refs = git('ls-remote', '--tags', '--refs', 'origin', prefix + '*')
    .split('\n')
    .filter(Boolean);
  const latest = refs
    .map((line) => line.split(/\s+/))
    .filter(
      ([oid, ref]) =>
        shaPattern.test(oid) && ref.startsWith(prefix) && /^\d{13}$/.test(ref.slice(prefix.length)),
    )
    .sort((a, b) => b[1].localeCompare(a[1]))[0];
  assert.ok(latest, 'Falta la validación firmada de Jenkins para este SHA');
  const [object, ref] = latest;
  git('fetch', '--quiet', '--no-tags', '--no-write-fetch-head', 'origin', ref);
  const dir = mkdtempSync(join(tmpdir(), 'jb-signature-'));
  try {
    const signers = join(dir, 'allowed-signers');
    writeFileSync(signers, 'jb-jenkins namespaces="git" ' + publicKey + '\n', { mode: 0o600 });
    git('-c', 'gpg.format=ssh', '-c', 'gpg.ssh.allowedSignersFile=' + signers, 'verify-tag', object);
    const tag = git('cat-file', 'tag', object);
    const [header, message] = tag.split('\n\n');
    assert.ok(header.startsWith('object ' + sha + '\ntype commit\ntag ' + ref.slice(10) + '\n'));
    const receipt = validateProof(JSON.parse(message.split('\n-----BEGIN SSH SIGNATURE-----')[0]), sha);
    if (config || qr)
      assert.equal(receipt.payments, paymentDigest(config, qr), 'Los datos de pago difieren de DEV');
    return receipt;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [sha, config, qr, field] = process.argv.slice(2);
  const key =
    process.env.JB_DEV_SIGNER ||
    readFileSync('/etc/asesoria-inmobiliaria/dev-signer.pub', 'utf8').trim();
  const proof = verifyDev(sha, key, config, qr);
  console.log(
    field === 'archive'
      ? proof.archive
      : 'Análisis Sonar verificado mediante DEV: ' + proof.sonarAnalysis,
  );
}
