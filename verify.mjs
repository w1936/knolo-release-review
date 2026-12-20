import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  copyFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createKnoloMcp } from '@knolo/mcp';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { evaluateRelease } from './gate.mjs';
const root = import.meta.dirname;
const scratch = mkdtempSync(join(tmpdir(), 'knolo-release-'));
const saved = join(root, 'verification');
const fresh = process.argv.includes('--refresh');
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const write = (p, v) =>
  writeFileSync(p, JSON.stringify(v, null, 2) + String.fromCharCode(10));
const cli = join(root, 'node_modules/@knolo/cli/bin/knolo.mjs');
const box = join(root, 'node_modules/@knolo/box/bin/knolo-box.mjs');
function run(bin, args, negative = false) {
  const r = spawnSync(process.execPath, [bin, ...args], {
    cwd: scratch,
    encoding: 'utf8',
    timeout: 30000,
    env: {
      ...process.env,
      HOME: scratch,
      USERPROFILE: scratch,
      GROK_HOME: join(scratch, 'grok'),
    },
  });
  if (r.error) throw r.error;
  if (negative) {
    assert.equal(r.status, 1, r.stdout + r.stderr);
    return r.stderr.trim() || r.stdout.trim();
  }
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return JSON.parse(r.stdout);
}
function build() {
  const config = join(scratch, 'box.json');
  const managed = join(scratch, 'empty');
  mkdirSync(managed);
  const out = join(scratch, 'out');
  const setup = run(box, [
    'init',
    '--config',
    config,
    '--skills',
    join(root, 'skills'),
    '--managed-skills',
    managed,
    '--agent',
    'publisher',
  ]);
  run(box, ['build', '--config', config]);
  const report = run(box, [
    'export',
    '--config',
    config,
    '--out',
    out,
    '--license',
    'Apache-2.0',
  ]);
  assert.equal(report.ok, true);
  assert.deepEqual(report.findings, []);
  assert.deepEqual(
    report.images.map((x) => x.scope),
    ['skills'],
  );
  const image = report.images[0];
  image.path = 'skills.v5';
  write(join(out, 'export-report.json'), report);
  copyFileSync(join(setup.output, 'policy.json'), join(out, 'policy.json'));
  const pin = { sha256: image.sha256, stateRoot: image.stateRoot };
  write(join(out, 'pin.json'), pin);
  return { out, pin };
}
async function query(dir, pin) {
  const auditDir = join(scratch, 'audit');
  const policyPath = join(dir, 'policy.json');
  const config = {
    agentId: 'review',
    auditDir,
    mounts: [
      {
        id: 'skills',
        agents: ['review'],
        principal: 'box:reader',
        path: join(dir, 'skills.v5'),
        policyPath,
        ...pin,
      },
    ],
  };
  const opened = await createKnoloMcp(config);
  const client = new Client({ name: 'release-review', version: '1.0.0' });
  const [left, right] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([client.connect(left), opened.server.connect(right)]);
    const result = await client.callTool({
      name: 'knolo_search',
      arguments: { query: 'case difference', limit: 4 },
    });
    assert.ok(!result.isError, JSON.stringify(result.content));
    const { hits, receipts } = result.structuredContent;
    const hit = hits.find(
      (x) =>
        x.stateRoot === pin.stateRoot &&
        x.excerpt.includes('treat the ref as different'),
    );
    assert.ok(hit, JSON.stringify(hits));
    const id = receipts[0].receiptId;
    assert.match(id, /^qr_[a-f0-9]{24}$/);
    const receipt = join(scratch, 'live.json');
    run(cli, [
      'receipt',
      'export',
      id,
      '--audit-dir',
      auditDir,
      '--policy',
      policyPath,
      '--redact',
      '--out',
      receipt,
    ]);
    return { receipt, objectId: hit.objectId, excerpt: hit.excerpt, id };
  } finally {
    await client.close();
    await opened.server.close();
    await opened.service.close?.();
  }
}
function replay(receipt, image, pin) {
  const verify = run(cli, ['receipt', 'verify', receipt, '--pack', image]);
  assert.equal(verify.ok, true);
  assert.equal(verify.integrity, 'record-and-replay');
  assert.equal(verify.decision, 'allow');
  assert.equal(verify.redactedCaller, true);
  const cite = run(cli, ['receipt', 'cite', receipt, '--pack', image]);
  assert.equal(cite.version, 'knolo-verified-answer-v1');
  assert.equal(cite.pack.byteSha256, pin.sha256);
  assert.equal(cite.pack.stateRoot, pin.stateRoot);
  return { verify, cite };
}
try {
  const { out, pin } = build();
  const dir = fresh ? out : saved;
  assert.deepEqual(read(join(dir, 'pin.json')), pin);
  const image = join(dir, 'skills.v5');
  assert.equal(
    createHash('sha256').update(readFileSync(image)).digest('hex'),
    pin.sha256,
  );
  assert.equal(run(cli, ['verify', image]).stateRoot, pin.stateRoot);
  assert.deepEqual(
    read(join(dir, 'policy.json')),
    read(join(out, 'policy.json')),
  );
  const live = await query(dir, pin);
  const reports = replay(live.receipt, image, pin);
  assert.equal(reports.verify.receiptId, live.id);
  const changed = read(live.receipt);
  changed.receipt.queryResult.plan.textQuery.terms[0].text = 'unrelated';
  const bad = join(scratch, 'edited.json');
  write(bad, changed);
  const rejected = run(cli, ['receipt', 'verify', bad, '--pack', image], true);
  assert.match(rejected, /receipt|digest|replay|mismatch/i);
  if (fresh) {
    mkdirSync(saved, { recursive: true });
    for (const file of [
      'export-report.json',
      'skills.v5',
      'pin.json',
      'policy.json',
    ])
      copyFileSync(join(out, file), join(saved, file));
    copyFileSync(live.receipt, join(saved, 'search.receipt.json'));
    for (const [key, value] of Object.entries(reports))
      write(join(saved, 'search.' + key + '.json'), value);
  }
  const stored = read(join(saved, 'search.receipt.json'));
  assert.equal(stored.receipt.query, 'case difference');
  assert.deepEqual(
    stored.receipt.returned.map((hit) => hit.objectId),
    [live.objectId],
  );
  assert.deepEqual(
    read(join(saved, 'export-report.json')),
    read(join(out, 'export-report.json')),
  );
  const archived = replay(
    join(saved, 'search.receipt.json'),
    join(saved, 'skills.v5'),
    pin,
  );
  for (const [key, value] of Object.entries(archived))
    assert.deepEqual(value, read(join(saved, 'search.' + key + '.json')));
  const cases = read(join(root, 'fixtures/release-cases.json'));
  const outcome = evaluateRelease(cases[2].input).outcome;
  assert.equal(outcome, 'block_identity_mismatch');
  console.log({
    outcome,
    evidence: live.excerpt,
    objectId: live.objectId,
    archived: archived.verify.receiptId,
    fresh: live.id,
    rejected,
    ...pin,
  });
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
