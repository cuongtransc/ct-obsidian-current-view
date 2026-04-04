# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
npm install          # Install dependencies
npm run dev          # Watch mode - builds main.js on change
npm run build        # Production build (type-check + bundle)
npm run test         # Run all tests once
npm run test:watch   # Watch mode for tests
npm run coverage     # V8 coverage report
mise run test        # Run tests via mise
mise run build       # Build via mise
mise run deploy      # Deploy to local Obsidian vaults
```

## Architecture Overview

This is an Obsidian plugin that automatically sets view modes (Reading, Live Preview, Source) for notes based on configurable rules.

### Project Layout

```
├── src/                        # Plugin source code
│   ├── main.ts                 #   Plugin shell: lifecycle, event registration
│   ├── config/settings.ts      #   Settings interface, defaults, migrations
│   ├── lib/                    #   Pure logic (no DOM)
│   │   ├── view-mode.ts        #     ViewMode types, resolveViewModeDecision
│   │   ├── rules.ts            #     Rule matching, lock state resolution
│   │   ├── leaf-handler.ts     #     resolveLeafMode, applyViewMode
│   │   ├── readonly-guard.ts   #     Delete/rename guards for readonly items
│   │   └── tab-dedup.ts        #     Tab deduplication
│   ├── ui/                     #   UI integration (DOM, menus)
│   │   ├── context-menu.ts     #     File explorer menus + decoration
│   │   ├── notebook-navigator.ts #   Notebook Navigator integration
│   │   ├── lock-badge.ts       #     Shared badge rendering
│   │   └── settings-tab.ts     #     Plugin settings UI
│   └── types/                  #   Third-party type definitions
├── test/                       # Tests + mocks
├── scripts/                    # Build tooling (esbuild, version-bump)
├── docs/                       # Developer documentation
├── assets/                     # README screenshots/gifs
├── openspec/                   # Design specs and change history
├── manifest.json               # Obsidian plugin manifest (must be at root)
├── styles.css                  # Plugin CSS (must be at root)
└── versions.json               # Obsidian version compatibility map
```

### Key Modules

- **`main.ts`** — Thin plugin shell. Private methods per concern: `registerActiveLeafHandler`, `registerContextMenus`, `registerReadonlyGuard`, `registerRenameTracking`.
- **`lib/rules.ts`** — `collectMatchedRules()` gathers applicable rules. `resolveFileLockState()` and `resolveFolderLockState()` return discriminated unions for context menu/badge logic.
- **`lib/view-mode.ts`** — Pure functions. `resolveViewModeDecision()` is the main decision function.
- **`lib/leaf-handler.ts`** — `resolveLeafMode()` decides what mode to apply. `applyViewMode()` sets the Obsidian state.
- **`lib/readonly-guard.ts`** — `installReadonlyGuards()` / `uninstallReadonlyGuards()` for delete/rename protection.
- **`ui/lock-badge.ts`** — `renderLockBadge()` shared between file explorer and notebook navigator decorators.

### View Mode Priority

When resolving which mode to apply (in `resolveViewModeDecision`):
1. File pattern rules (exact path or regex match)
2. Folder rules (deepest matching folder wins; `"default"` mode clears parent lock)
3. Frontmatter value (customizable key, default `current_view`)
4. Plugin default mode / Obsidian default (fallback)

### Testing

Tests live in `test/`. Obsidian API mocks are in `test/__mocks__/obsidian.ts`. The testing strategy prefers pure helper functions that can be tested without Obsidian dependencies.

## Conventions

- Use conventional commits: `fix:`, `feat:`, `chore:`, `test:`
- Keep PRs small with behavioral descriptions
- Run `npm run test && npm run build` locally before PRs
