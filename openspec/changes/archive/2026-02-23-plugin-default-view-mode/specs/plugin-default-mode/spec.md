## ADDED Requirements

### Requirement: Plugin-level default view mode setting
The plugin SHALL provide a `defaultMode` setting that determines the view mode applied to notes when no rule or frontmatter matches. Valid values SHALL be `"reading"`, `"source"`, `"live"`, and `"obsidian-default"`.

#### Scenario: Default value preserves current behavior
- **WHEN** the plugin loads with no `defaultMode` in saved settings
- **THEN** `defaultMode` SHALL default to `"obsidian-default"`
- **AND** behavior SHALL be identical to the current fallback (Obsidian's `defaultViewMode` config)

#### Scenario: Plugin default applied for unmatched note
- **WHEN** a note is opened that matches no folder rule, file pattern, or frontmatter key
- **AND** `defaultMode` is set to `"reading"`
- **THEN** the note SHALL open in reading mode

#### Scenario: Plugin default applied as source
- **WHEN** a note is opened that matches no rule or frontmatter
- **AND** `defaultMode` is set to `"source"`
- **THEN** the note SHALL open in source editing mode

#### Scenario: Plugin default applied as live preview
- **WHEN** a note is opened that matches no rule or frontmatter
- **AND** `defaultMode` is set to `"live"`
- **THEN** the note SHALL open in live preview mode

#### Scenario: Obsidian default defers to built-in setting
- **WHEN** a note is opened that matches no rule or frontmatter
- **AND** `defaultMode` is set to `"obsidian-default"`
- **THEN** the plugin SHALL apply Obsidian's built-in `defaultViewMode` and `livePreview` config values (current behavior)

### Requirement: Rules and frontmatter take priority over default mode
The `defaultMode` setting SHALL only apply when no rule or frontmatter produces a mode. Existing resolution priority SHALL remain unchanged: file pattern → folder rule → frontmatter → default mode.

#### Scenario: Rule overrides default mode
- **WHEN** a note matches a folder rule set to `"source"`
- **AND** `defaultMode` is set to `"reading"`
- **THEN** the note SHALL open in source mode (rule wins)

#### Scenario: Frontmatter overrides default mode
- **WHEN** a note has frontmatter `current view: live`
- **AND** `defaultMode` is set to `"reading"`
- **AND** no rule matches
- **THEN** the note SHALL open in live preview mode (frontmatter wins)

### Requirement: ignoreForceViewAll bypasses default mode
When `ignoreForceViewAll` is true, the plugin SHALL not apply the default mode to unmatched notes — consistent with existing behavior where the fallback is skipped entirely.

#### Scenario: ignoreForceViewAll skips default mode
- **WHEN** `ignoreForceViewAll` is `true`
- **AND** a note matches no rule or frontmatter
- **AND** `defaultMode` is set to `"reading"`
- **THEN** the plugin SHALL not change the note's view mode

### Requirement: Settings UI for default mode
The settings tab SHALL include a dropdown for `defaultMode` with options: Reading, Source, Live Preview, and Obsidian Default. The description SHALL clarify that rules and frontmatter take priority.

#### Scenario: Settings dropdown displays current value
- **WHEN** the user opens the plugin settings tab
- **THEN** a "Default view mode" dropdown SHALL be visible
- **AND** it SHALL reflect the current `defaultMode` value

### Requirement: Recently created files bypass default mode
The existing behavior where recently created files open in Live Preview SHALL remain unchanged — the `recentlyCreatedFiles` check runs before the default mode fallback.

#### Scenario: New file still opens in live preview
- **WHEN** a user creates a new note
- **AND** `defaultMode` is set to `"reading"`
- **THEN** the note SHALL open in live preview mode (recently-created override)
