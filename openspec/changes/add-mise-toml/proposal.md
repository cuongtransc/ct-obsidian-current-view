## Why

There is no Node.js version pinning in this project. Contributors get whatever Node version they happen to have installed, which can lead to subtle build or test differences. Adding a `.mise.toml` pins the Node version for anyone using mise (the project owner's tool of choice).

## What Changes

- Add `.mise.toml` at project root pinning Node to version 22 (current LTS major)
- Commit the file to the repo so all contributors benefit

## Capabilities

### New Capabilities

_None — this is a config file addition, not a behavioral capability._

### Modified Capabilities

_None — no existing specs are affected._

## Impact

- New file: `.mise.toml` at project root
- No code changes, no dependency changes, no API changes
- Non-mise users are unaffected (file is inert to them)
