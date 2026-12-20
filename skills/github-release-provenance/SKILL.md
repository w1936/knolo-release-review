---
name: github-release-provenance
description: Check whether a GitHub Actions release artifact matches an independently stated repository, source ref, workflow, and digest policy before another review step.
---

# GitHub release provenance gate

Use this procedure when an agent is asked to install, deploy, or pass along a binary or package from a GitHub release.

## Capture the expected values

Write down these values before reading the attestation result:

- The artifact file and its expected SHA-256 digest from a trusted release manifest or another approved channel.
- The attestation repository in owner/repository form.
- The exact source ref, such as refs/tags/v1.2.3.
- The exact signer workflow path, including its repository when the workflow is reusable.
- The source commit digest when the release policy pins a commit.
- The signer workflow digest when the release policy pins the reusable workflow revision.

Record where each expected value came from. Values copied only from the artifact's own attestation cannot serve as the independent policy being checked.

## Check the GitHub CLI version

Run gh version. Require GitHub CLI v2.102.0 or newer before relying on exact --source-ref and --signer-workflow matching. Earlier releases through v2.101.0 had case-insensitive source-ref comparison and overly broad signer-workflow matching. If the version is older or cannot be parsed, upgrade the CLI before evaluating its result.

Check the upstream release page and advisories before use. Apply any newer fixes required by your organization.

## Verify the artifact

For a binary or archive, run the verification command with the expected identity values:

~~~bash
gh attestation verify ./release/widget-1.2.3.tar.gz \
  --repo acme/widget \
  --signer-workflow acme/widget/.github/workflows/release.yml \
  --signer-digest 89abcdef0123456789abcdef0123456789abcdef \
  --source-ref refs/tags/v1.2.3 \
  --source-digest 0123456789abcdef0123456789abcdef01234567 \
  --format json
~~~

Replace every example value with the approved values. For reusable workflows, use the signing workflow repository and path in --signer-workflow, even if its repository differs from --repo. Use --signer-digest when the policy pins a reviewed signer workflow revision. Omit --source-digest only when the source-commit policy does not pin one. For a container image, use the oci:// form documented by GitHub. For an SBOM attestation, specify its predicate type as documented by GitHub.

Compute the downloaded file's SHA-256 and compare it with the independently trusted expected digest. Keep the exact command, CLI version, exit status, artifact digest, repository, source ref, signer workflow, and any pinned source or signer commit in the review record.

## Apply the decision

- A nonzero verification result, missing attestation, digest mismatch, or identity mismatch blocks this artifact. Preserve the error and ask the release owner to resolve it.
- A verification run from a CLI older than v2.102.0 is inconclusive for exact source-ref and signer-workflow policy. Upgrade and repeat the check.
- A successful result whose repository, source ref, signer workflow, or source digest differs from the independently recorded expectation blocks this artifact.
- A successful result with all expected values matching establishes provenance evidence for this policy. Review the referenced source and workflow and assess the artifact contents under the consuming project's security policy before execution.

For a case-only ref difference, treat the ref as different. If the approved ref is refs/heads/release and the observed ref is refs/heads/Release, block the artifact. Preserve both values verbatim in the review record. GitHub CLI v2.102.0 fixed a case-insensitive comparison that existed in earlier releases.

## Scope of the evidence

The attestation links an artifact digest to its source and build identity. The verification result does not assess whether the source code, workflow, dependencies, or artifact behavior are safe. Keep the provenance result separate from the final execution decision.

When using JSON output for a policy engine, treat statement.predicate as workflow-controlled metadata. GitHub documents the signature certificate and verified timestamps as the output fields that the originating workflow cannot manipulate. Prefer a trusted reusable builder whose behavior is reviewed and whose inputs cannot alter its execution context.

When verifying a bundle stored locally with --bundle or an OCI bundle with --bundle-from-oci, --repo and --owner compare the names recorded in the certificate. That offline check cannot detect a later repository rename or name reuse. Use GitHub API lookup when the policy also depends on the current owner of a repository name.

## References

See references.md beside this file for the official docs, CLI manual, release, and security advisories used by this procedure.
