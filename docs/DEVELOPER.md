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

Or via mise: `mise run setup` (git hooks), `mise run ci` (gate, also on pre-commit), `mise run test`, `mise run build`, `mise run ext:install`.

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
- Release workflow (`.github/workflows/release.yml`): `npm ci` → test → build → semantic-release.
- Semantic-release uses conventional commits for automatic versioning.

## Contribution Tips

- Use conventional commits (`fix:`, `feat:`, `chore:`, `test:`).
- Keep PRs small: describe behavioral changes and list manual test steps.
- Run `npm run test && npm run build` locally before opening a PR.
