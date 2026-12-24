# Developer Guide

## Local Setup

```bash
npm install       # Install dependencies
npm run dev       # Watch mode (esbuild → main.js)
npm run build     # Type-check + production bundle → dist/
npm run test      # Run all tests once
npm run test:watch # Watch mode
npm run coverage  # V8 coverage (text + lcov)
```

Or via mise: `mise run ci:fast` (typecheck and unit tests, also on pre-commit), `mise run test`, `mise run build`.

## Testing

- Tests use Vitest and live in `test/`.
- Obsidian API mocks are in `test/__mocks__/obsidian.ts`.
- Prefer pure helper functions in `lib/` for logic that can be tested without Obsidian dependencies.
- TypeScript build excludes tests; Vitest uses `tsconfig.vitest.json` for globals/types.

### Adding Tests

- Mirror scenarios: folder vs. file-pattern priority, frontmatter fallback, debounce/ignore flags, default view mode behavior.
- For Obsidian-specific flows, extend mock classes minimally to cover the behavior under test.
- When adding new config parsing or rule types, add a pure helper function and cover it in `test/`.

## Build & Release

- Production build: `npm run build` (tsc type-check + esbuild bundle).
- Release workflow (`.github/workflows/release.yml`): runs on every push to `main`: `npm ci` → test → build → semantic-release.
- Semantic-release uses conventional commits for automatic versioning: `feat:` is a minor release, `fix:`, `perf:` and `refactor:` a patch, `chore:`, `docs:` and `test:` none.
- Each release is a GitHub release tagged with the bare version (`1.5.0`) carrying `main.js`, `manifest.json` and `styles.css`; BRAT (v1.1.0+) and manual installs read those three files from the release.
- The release pushes a tag and never a commit: `main` only takes pull requests. The version in `manifest.json`, `versions.json`, `package.json` and `CHANGELOG.md` is bumped in the release job's workspace and shipped in the release files; the copies in the repository stay at the version of the last commit that changed them, and the tags are the source of the version.
- The actions in the workflow are pinned to commit SHAs; Renovate updates the digests.
- `osv-scanner.toml` lists the accepted advisories, each with a reason and an expiry date.

## Contribution Tips

- Use conventional commits (`fix:`, `feat:`, `chore:`, `test:`).
- Keep PRs small: describe behavioral changes and list manual test steps.
- Run `npm run test && npm run build` locally before opening a PR.
