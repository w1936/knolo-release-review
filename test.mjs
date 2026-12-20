import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { evaluateRelease } from './gate.mjs';

const cases = JSON.parse(
  readFileSync(
    new URL('./fixtures/release-cases.json', import.meta.url),
    'utf8',
  ),
);

for (const item of cases) {
  test(item.name, () => {
    assert.deepEqual(evaluateRelease(item.input), {
      outcome: item.expectedOutcome,
    });
  });
}

test('a pinned signer digest must match exactly', () => {
  const input = {
    ...cases[0].input,
    signerDigest: '89abcdef0123456789abcdef0123456789abcdef',
    expectedSignerDigest: 'fedcba9876543210fedcba9876543210fedcba98',
  };
  assert.deepEqual(evaluateRelease(input), {
    outcome: 'block_identity_mismatch',
  });
});

test('an intentionally unpinned optional digest is not inferred', () => {
  const input = {
    ...cases[0].input,
    sourceDigest: undefined,
    expectedSourceDigest: null,
  };
  assert.deepEqual(evaluateRelease(input), {
    outcome: 'provenance_matches_policy_review_required',
  });
});

test('unrecognized and prerelease CLI versions fail closed', () => {
  for (const ghVersion of ['unknown 2.108.0', '2.102.0-rc1', '2.101.99']) {
    assert.deepEqual(
      evaluateRelease({ ghVersion, attestationVerified: true }),
      {
        outcome: 'upgrade_cli',
      },
    );
  }
});

const sample = cases[0].input;
const outcome = (patch) => evaluateRelease({ ...sample, ...patch }).outcome;
const blocked = 'block_identity_mismatch';
for (const field of [
  'artifactDigest',
  'sourceRepository',
  'sourceRef',
  'signerWorkflow',
  'sourceDigest',
  'signerDigest',
]) {
  const expected = 'expected' + field[0].toUpperCase() + field.slice(1);
  test(field + ' must have a well-formed value when pinned', () => {
    for (const value of ['', '  ', false, 1, [], 'invalid']) {
      assert.equal(outcome({ [field]: value, [expected]: value }), blocked);
    }
    const valid = sample[field] ?? sample.sourceDigest;
    assert.equal(outcome({ [field]: undefined, [expected]: valid }), blocked);
    assert.equal(outcome({ [field]: null, [expected]: valid }), blocked);
    if (!['sourceDigest', 'signerDigest'].includes(field)) {
      for (const missing of [null, undefined])
        assert.equal(
          outcome({ [field]: missing, [expected]: missing }),
          blocked,
        );
    }
  });
}
test('only an explicit successful verification proceeds', () => {
  for (const value of ['true', 1, null, undefined])
    assert.equal(outcome({ attestationVerified: value }), 'stop_unverified');
  for (const value of [undefined, null, {}, { ghVersion: ['2.108.0'] }])
    assert.equal(evaluateRelease(value).outcome, 'upgrade_cli');
});
test('malformed, consistently mistyped SHA-256 values still block', () => {
  for (const value of [
    'sha256:' + 'a'.repeat(63),
    'sha256:' + 'z'.repeat(64),
    sample.artifactDigest + ' ',
  ]) {
    assert.equal(
      outcome({ artifactDigest: value, expectedArtifactDigest: value }),
      blocked,
    );
  }
});
test('a pinned source revision must match exactly', () => {
  assert.equal(outcome({ sourceDigest: 'a'.repeat(40) }), blocked);
});
test('the minimum version and a separately pinned reusable builder are supported', () => {
  const signerWorkflow = 'acme/builders/.github/workflows/package.yaml';
  const signerDigest = 'b'.repeat(40);
  assert.equal(
    outcome({
      ghVersion: 'gh version 2.102.0 (example)',
      signerWorkflow,
      expectedSignerWorkflow: signerWorkflow,
      signerDigest,
      expectedSignerDigest: signerDigest,
    }),
    cases[0].expectedOutcome,
  );
});
