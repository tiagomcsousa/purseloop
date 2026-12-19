# Branch protection

GitHub does not read branch protection from the repository, so [`.github/branch-protection.json`](../.github/branch-protection.json) records the intended settings for `main` (ADR-0002). After changing the file, apply it from the repo root:

```powershell
gh api -X PUT "repos/tiagomcsousa/purseloop/branches/main/protection" --input .github/branch-protection.json
```

- `ci-ok` is the only required check. It fails if any other CI job fails, and it counts jobs skipped by the path filters as passed. New CI jobs must be added to its `needs`.
- `app_id` 15368 is GitHub Actions, so no other app can report a passing `ci-ok`.
- `strict` is off: a pull request does not have to be rebased on the latest `main` before merging.
