# GitHub release provenance review

An agent is about to install a release. The approved ref is `refs/heads/release` and the build came from `refs/heads/Release`. Should the agent proceed?

**Block the artifact.** Keep the two spellings in the review record. The [runbook](skills/github-release-provenance/SKILL.md) explains how to compare a verified build with an independent policy. This [test case](fixtures/release-cases.json) pairs that decision with a replayable Knolo search for `case difference`.

## Reproduce the review

Use Node.js 22.13+ and npm. The demo works offline after dependency installation. It runs in a temporary directory without GitHub credentials, a hosted database or a model API.

~~~sh
git clone https://github.com/w1936/knolo-release-review.git
cd knolo-release-review
npm ci --ignore-scripts
npm test
~~~

The test runs 19 policy checks, rebuilds the skills image with Knolo Box and compares both pins. It mounts the image through [@knolo/mcp](https://github.com/HiveForensics-AI/knolo-core/tree/main/packages/mcp) in memory, calls `knolo_search`, checks the matching passage and exports a caller-redacted receipt with CLI 6.2.11. It verifies and cites both the fresh and archived receipts, checks the returned object ID, and expects verification to reject a changed search term.

Look for `block_identity_mismatch` and the quoted passage. The receipt's `allow` decision authorizes a knowledge query. It grants no permission to install the artifact. A replay checks the recorded retrieval against the image. The reviewer still needs an independent release policy and trustworthy evidence.

## Use with another review record

Read the [source notes](skills/github-release-provenance/references.md) and run the GitHub CLI checks in the runbook first. Pass the normalized record to `evaluateRelease(record)` from [gate.mjs](gate.mjs). See the [six fixtures](fixtures/release-cases.json) for complete inputs. These are synthetic records. The demo never executes a downloaded artifact or verifies a live release.

| Field | Required input |
| --- | --- |
| `ghVersion` and `attestationVerified` | Stable CLI version at least 2.102.0 and a boolean from a trusted verification step |
| `artifactDigest` | `sha256:` followed by 64 lowercase hex digits |
| `sourceRepository` and `sourceRef` | GitHub.com owner/repo and full branch or tag ref |
| `signerWorkflow` | `owner/repo/.github/workflows/file.yml` or `.yaml`, including a separate reusable builder if applicable |
| `sourceDigest` and `signerDigest` | 40 lowercase hex digits when pinned |

Pair each identity and digest with its independently approved value, e.g. `expectedSourceRef`. An omitted or null optional expected commit leaves that commit unpinned. The comparator uses exact string equality on this limited input format. It is not a full Git ref parser. Even a match requires source, workflow and artifact review.

## Replay the saved evidence alone

After installing dependencies, these commands use only the [saved bundle and image](verification/).

~~~sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify verification/search.receipt.json --pack verification/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite verification/search.receipt.json --pack verification/skills.v5
~~~

To publish revised skills, run `npm run refresh`, inspect the [export report](verification/export-report.json), update the values below and run `npm test`. Fresh receipts have their own IDs and timestamps. Keep the Markdown files in LF format for reproducible builds.

### Image pin

~~~json
{
  "sha256": "152562f9420871bb70db03a01bf660d23cb72455f2b13a34471d5d12be2a507e",
  "stateRoot": "sha256-8f2ecfbc1c380c74130d99d87678da9c443b63213d3b6fcd0f9d5e38e91a879a"
}
~~~

### knolo receipt verify

~~~json
{
  "ok": true,
  "version": "knolo-receipt-bundle-v1",
  "type": "openclaw-knolo-query-v1",
  "receiptId": "qr_6e957ef8905e4e01a2596e70",
  "byteSha256": "152562f9420871bb70db03a01bf660d23cb72455f2b13a34471d5d12be2a507e",
  "stateRoot": "sha256-8f2ecfbc1c380c74130d99d87678da9c443b63213d3b6fcd0f9d5e38e91a879a",
  "principal": "box:reader",
  "redactedCaller": true,
  "integrity": "record-and-replay",
  "decision": "allow"
}
~~~

### knolo receipt cite

~~~json
{
  "version": "knolo-verified-answer-v1",
  "bundleSha256": "sha256-e1617244ed174e9d8e115c24c76729e2cd6bfc3a6c859c5a0bc0cc53c1081eec",
  "pack": {
    "byteSha256": "152562f9420871bb70db03a01bf660d23cb72455f2b13a34471d5d12be2a507e",
    "stateRoot": "sha256-8f2ecfbc1c380c74130d99d87678da9c443b63213d3b6fcd0f9d5e38e91a879a"
  }
}
~~~

## License and credits

[Apache-2.0](LICENSE). Submitted by w1936 for [Knolo challenge #294](https://github.com/HiveForensics-AI/knolo-core/issues/294), Lane 3. An AI coding agent produced and tested this pack. The workflow follows the upstream [pack guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).
