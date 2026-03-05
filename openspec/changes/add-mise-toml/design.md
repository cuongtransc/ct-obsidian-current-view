## Context

No Node.js version is pinned in this project. The project owner uses mise for tool version management. Adding `.mise.toml` establishes a version pin that mise users get automatically, while being invisible to others.

## Goals / Non-Goals

**Goals:**
- Pin Node.js version at project level via `.mise.toml`
- Commit the file so all contributors benefit

**Non-Goals:**
- Pinning npm or other tools (npm ships with Node)
- Adding `.nvmrc` or `.node-version` for other version managers
- Enforcing Node version in CI (no CI exists for this project)

## Decisions

**Pin to major version `22`** — This is a plugin, not a deployed service. Exact patch reproducibility isn't needed. Pinning to `"22"` lets mise pick the latest 22.x, reducing maintenance while keeping compatibility with the LTS line used during development.

## Risks / Trade-offs

- [Minimal risk] Future Node 22.x patch could introduce a regression → Standard Node LTS stability expectations apply; unlikely for a build-tool-only dependency.
