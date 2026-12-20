# Source notes

Reviewed on 2026-12-20. These references support the GitHub CLI commands, version floor, and trust boundary in this pack.

## GitHub artifact attestations

- [Artifact attestations](https://docs.github.com/en/actions/concepts/security/artifact-attestations) describes provenance claims and states that an attestation does not certify the artifact's safety.
- [Using artifact attestations to establish provenance for builds](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations) documents gh attestation verify, repository selection, JSON output, and the separation between verification and policy decisions.
- [GitHub CLI attestation verify manual](https://cli.github.com/manual/gh_attestation_verify) documents --signer-workflow, --signer-digest, --source-ref, and --source-digest.

## Verification version policy

- [GitHub CLI v2.102.0 release](https://github.com/cli/cli/releases/tag/v2.102.0) records the release that corrected exact workflow identity and source-ref verification behavior.
- [GHSA-4mq3-hpgx-9cx8](https://github.com/cli/cli/security/advisories/GHSA-4mq3-hpgx-9cx8) describes case-insensitive --source-ref comparison through v2.101.0 and the v2.102.0 fix.
- [GHSA-wjmr-j3rp-mh2g](https://github.com/cli/cli/security/advisories/GHSA-wjmr-j3rp-mh2g) describes overly broad --signer-workflow matching through v2.101.0 and the v2.102.0 fix.
- [GHSA-mm27-mwq9-fr5g](https://github.com/cli/cli/security/advisories/GHSA-mm27-mwq9-fr5g) describes unescaped regular-expression characters in signer matching, fixed in v2.97.0.

Recheck upstream releases and security advisories when applying this runbook. A version number in this pack is a minimum for the cited fixes only.
