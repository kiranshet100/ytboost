---
name: feature-branch-workflow
description: >-
  Mandatory branch-implement-test-review-commit-push workflow for every feature, bug fix, or code change.
  Use this skill whenever implementing new functionality, editing extension code, fixing bugs, or making any repository change.
---

# Feature Branch & Ship Workflow

Follow this sequence strictly for **every** feature, bug fix, or code change. Never implement changes directly on `main`.

## Steps

### 1. Create a Branch from Latest `main`
Before editing any files:
```powershell
git checkout main
git pull --ff-only origin main
git checkout -b feat/<short-descriptive-slug>
```
Use `feat/<slug>`, `fix/<slug>`, or `chore/<slug>` depending on the change type.

### 2. Implement the Change
- Keep edits focused, clean, and well-scoped.
- Preserve existing unrelated comments and documentation.
- If runtime extension files (`manifest.json`, `icons/`, `src/`) changed, bump `manifest.json` version if releasing and rebuild the local zip via `scripts/build-release.ps1` (do not commit `dist/`).

### 3. Test Thoroughly
Run all applicable verification checks after your **final** edit:
- Syntax-check every modified JS file (`node --check <file>`).
- Validate JSON manifests (`manifest.json`), CSS brace balance, and HTML/JS ID bindings.
- Run unit tests and Chromium/Playwright extension E2E checks covering the changed behavior.
- Confirm zero runtime console or uncaught page errors.

### 4. Review & Privacy Audit
Run the preflight review script before committing:
```powershell
powershell -ExecutionPolicy Bypass -File .agents/skills/feature-branch-workflow/scripts/preflight-review.ps1
```
Then inspect the full diff manually:
```powershell
git diff main...HEAD
```
Verify:
- No duplicated logic, dead code, or unintended edits.
- No private info (personal emails, local filesystem user paths, tokens, secrets, or `.env` files).
- Git author email uses a `@users.noreply.github.com` address.

### 5. Commit on the Feature Branch
Stage only intended files and commit with a clear message:
```powershell
git add <files>
git commit -m "<type>: <concise summary>"
```

### 6. Push / Merge to `main` and Clean Up
Once tested and reviewed:
```powershell
git push -u origin HEAD
git checkout main
git pull --ff-only origin main
git merge --no-ff <branch-name> -m "Merge <branch-name>: <concise summary>"
git push origin main
git branch -d <branch-name>
git push origin --delete <branch-name>
```
Verify `git status` is clean and `git log -n 2 --oneline` reflects the merged commit on `origin/main`.
