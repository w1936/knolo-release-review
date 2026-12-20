const MINIMUM_GH = [2, 102, 0];

function parseVersion(value) {
  if (typeof value !== 'string') return null;
  const match = value
    .trim()
    .match(/^(?:gh version\s+)?v?(\d+)\.(\d+)\.(\d+)(?:\s|$)/i);
  const parts = match?.slice(1).map(Number);
  return parts?.every(Number.isSafeInteger) ? parts : null;
}

function compareVersion(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

export function evaluateRelease(input) {
  const ghVersion = parseVersion(input?.ghVersion);
  if (!ghVersion || compareVersion(ghVersion, MINIMUM_GH) < 0) {
    return { outcome: 'upgrade_cli' };
  }

  if (input.attestationVerified !== true) {
    return { outcome: 'stop_unverified' };
  }

  // Normalized review records for github.com releases, with optional Git commit pins.
  const commit = /^[a-f0-9]{40}$/;
  const fields = [
    ['artifactDigest', /^sha256:[a-f0-9]{64}$/],
    ['sourceRepository', /^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/],
    ['sourceRef', /^refs\/(heads|tags)\/[^\s/]+(?:\/[^\s/]+)*$/],
    [
      'signerWorkflow',
      /^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+\/\.github\/workflows\/[^/\s]+\.ya?ml$/,
    ],
    ['sourceDigest', commit, true],
    ['signerDigest', commit, true],
  ];
  const mismatch = fields.some(([key, format, optional]) => {
    const expected = input['expected' + key[0].toUpperCase() + key.slice(1)];
    if (optional && expected == null) return false;
    return (
      typeof expected !== 'string' ||
      !format.test(expected) ||
      input[key] !== expected
    );
  });

  return {
    outcome: mismatch
      ? 'block_identity_mismatch'
      : 'provenance_matches_policy_review_required',
  };
}
