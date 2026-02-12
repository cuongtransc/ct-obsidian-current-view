## ADDED Requirements

### Requirement: Duplicate tab detection
The plugin SHALL detect when a markdown note is opened in a tab that duplicates an already-open tab for the same file within the same pane.

#### Scenario: Note opened via link when already open in same pane
- **WHEN** the user follows a link to a note that is already open in a tab in the same pane
- **THEN** the plugin SHALL focus the existing tab instead of keeping the duplicate

#### Scenario: Note opened via file explorer when already open in same pane
- **WHEN** the user clicks a note in the file explorer that is already open in a tab in the same pane
- **THEN** the plugin SHALL focus the existing tab instead of keeping the duplicate

#### Scenario: Note opened in a different pane
- **WHEN** the user opens a note that is already open in a different pane (split view)
- **THEN** the plugin SHALL NOT close the new tab — cross-pane duplicates are intentional

#### Scenario: Non-markdown view
- **WHEN** the active leaf is not a MarkdownView (e.g., canvas, PDF)
- **THEN** the plugin SHALL NOT perform deduplication

### Requirement: Duplicate closure strategy
When a duplicate is detected, the plugin SHALL close the duplicate tab using navigation history when available, otherwise by detaching.

#### Scenario: Duplicate tab has navigation history
- **WHEN** a duplicate tab is detected and the duplicate leaf has back-history entries
- **THEN** the plugin SHALL call `history.back()` on the duplicate leaf so the tab shows the previous file

#### Scenario: Duplicate tab has no navigation history
- **WHEN** a duplicate tab is detected and the duplicate leaf has no back-history
- **THEN** the plugin SHALL detach the duplicate leaf (removing the tab)

### Requirement: Pinned tab preservation
The plugin SHALL respect pinned tabs during deduplication.

#### Scenario: Active (new) tab is pinned, existing is not
- **WHEN** a duplicate is detected, the active tab is pinned, and the existing tab is not pinned
- **THEN** the plugin SHALL close the unpinned existing tab and keep the pinned active tab focused

#### Scenario: Existing tab is pinned, new tab is not
- **WHEN** a duplicate is detected, the existing tab is pinned, and the new tab is not pinned
- **THEN** the plugin SHALL focus the pinned existing tab and close the unpinned duplicate

#### Scenario: Both tabs are pinned
- **WHEN** a duplicate is detected and both the active and existing tabs are pinned
- **THEN** the plugin SHALL leave both tabs open

### Requirement: Ephemeral state preservation
The plugin SHALL preserve cursor position and scroll state when focusing an existing tab.

#### Scenario: Focus existing tab with cursor and scroll state
- **WHEN** the plugin focuses an existing tab during deduplication
- **THEN** the plugin SHALL capture and restore the existing tab's ephemeral state (cursor position, scroll offset)

### Requirement: Dedup runs before debounce
The deduplication check SHALL run immediately on `active-leaf-change`, before the debounced view mode handler.

#### Scenario: Debounce is configured
- **WHEN** debounce timeout is set to a non-zero value and a duplicate tab is detected
- **THEN** the dedup check SHALL execute immediately and the debounced view mode handler SHALL NOT fire for the closed duplicate

#### Scenario: Debounce is zero
- **WHEN** debounce timeout is 0 and a duplicate tab is detected
- **THEN** the dedup check SHALL still execute first, before the view mode handler

### Requirement: Re-entrancy guard
The plugin SHALL prevent cascading handler invocations caused by focusing/closing tabs during dedup.

#### Scenario: Focus triggers secondary active-leaf-change
- **WHEN** focusing the existing tab fires another `active-leaf-change` event
- **THEN** the plugin SHALL skip dedup processing for that secondary event

### Requirement: Toggle setting
The deduplication behavior SHALL be controlled by a toggle setting, defaulting to off.

#### Scenario: Setting is off (default)
- **WHEN** the deduplicate tabs setting is disabled
- **THEN** the plugin SHALL NOT perform any tab deduplication

#### Scenario: Setting is on
- **WHEN** the deduplicate tabs setting is enabled
- **THEN** the plugin SHALL perform per-pane tab deduplication on every `active-leaf-change`
