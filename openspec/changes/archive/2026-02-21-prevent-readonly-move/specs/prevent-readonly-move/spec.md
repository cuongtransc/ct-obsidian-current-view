## ADDED Requirements

### Requirement: Setting renamed to preventReadonlyModification
The plugin settings SHALL use `preventReadonlyModification` instead of `preventReadonlyDeletion`. On first load after upgrade, the plugin SHALL automatically migrate the old setting value to the new key and save, requiring no user action.

#### Scenario: Migration from old setting
- **WHEN** the plugin loads and `data.json` contains `preventReadonlyDeletion: true`
- **THEN** `preventReadonlyModification` is set to `true`, `preventReadonlyDeletion` is removed, and settings are saved

#### Scenario: Migration preserves disabled state
- **WHEN** the plugin loads and `data.json` contains `preventReadonlyDeletion: false`
- **THEN** `preventReadonlyModification` is set to `false` and the old key is removed

#### Scenario: No migration needed for fresh installs
- **WHEN** the plugin loads and `data.json` does not contain `preventReadonlyDeletion`
- **THEN** `preventReadonlyModification` defaults to `false` and no migration occurs

### Requirement: Move out of readonly folder is blocked
When `preventReadonlyModification` is enabled, the plugin SHALL block any attempt to move a file or folder whose source path is inside a readonly-locked folder to a location outside that folder.

#### Scenario: File moved out of readonly folder is blocked
- **WHEN** `preventReadonlyModification` is `true` AND a file inside a readonly-locked folder is moved to a path outside that folder
- **THEN** the move is cancelled and a Notice is shown to the user

#### Scenario: Child folder moved out of readonly folder is blocked
- **WHEN** `preventReadonlyModification` is `true` AND a child folder inside a readonly-locked folder is moved to a path outside that folder
- **THEN** the move is cancelled and a Notice is shown to the user

#### Scenario: Rename within readonly folder is allowed
- **WHEN** `preventReadonlyModification` is `true` AND a file inside a readonly-locked folder is renamed but stays in the same folder
- **THEN** the rename proceeds normally without blocking

#### Scenario: Move when guard is disabled is allowed
- **WHEN** `preventReadonlyModification` is `false` AND a file inside a readonly-locked folder is moved out
- **THEN** the move proceeds normally without blocking

#### Scenario: Move from non-readonly folder is allowed
- **WHEN** `preventReadonlyModification` is `true` AND a file is moved from a folder with no readonly rule
- **THEN** the move proceeds normally without blocking

### Requirement: Settings UI reflects broader scope
The settings toggle for `preventReadonlyModification` SHALL be labelled and described to reflect that it covers both deletion and moves, not deletion alone.

#### Scenario: Settings UI shows updated label
- **WHEN** the user opens plugin settings
- **THEN** the toggle is labelled to indicate it prevents both deletion and moving of read-only locked items
