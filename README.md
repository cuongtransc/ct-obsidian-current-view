# CT Current View for Obsidian

<p align="center">
  <strong>Automatically control view modes (Reading, Live Preview, Source, Read-Only) for your notes based on rules and patterns.</strong>
</p>

<p align="center">
  A fork of <a href="https://github.com/LucEast/obsidian-current-view">Current View</a> by Lucas Ostmann that adds read-only locks, delete/move protection and tab deduplication.
</p>

<p align="center">
  <a href="https://github.com/cuongtransc/ct-obsidian-current-view/releases">
    <img src="https://img.shields.io/github/v/release/cuongtransc/ct-obsidian-current-view?style=for-the-badge&label=latest&labelColor=363a4f&color=B4BEFE&logo=github&logoColor=cad3f5" alt="GitHub Release" />
  </a>
  <a href="https://github.com/cuongtransc/ct-obsidian-current-view/releases">
    <img src="https://img.shields.io/github/downloads/cuongtransc/ct-obsidian-current-view/total?style=for-the-badge&label=downloads&labelColor=363a4f&color=F9E2AF&logo=abdownloadmanager&logoColor=cad3f5" alt="Downloads" />
  </a>
  <a href="https://github.com/cuongtransc/ct-obsidian-current-view/actions">
    <img src="https://img.shields.io/github/actions/workflow/status/cuongtransc/ct-obsidian-current-view/release.yml?branch=main&style=for-the-badge&label=CI&labelColor=363a4f&color=A6E3A1&logo=githubactions&logoColor=cad3f5" alt="CI Status" />
  </a>
  <a href="https://github.com/cuongtransc/ct-obsidian-current-view/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/cuongtransc/ct-obsidian-current-view?style=for-the-badge&labelColor=363a4f&color=FAB387&logo=open-source-initiative&logoColor=cad3f5" alt="License" />
  </a>
</p>

---

## ✨ Features

### 📖 Automatic View Mode Control
Automatically applies the right view mode when opening notes based on your rules:
- **Reading mode** for documentation and finished content
- **Live Preview** for active note-taking
- **Source mode** for templates and technical notes
- **Read-Only** for notes that must not be edited by accident
- A brand-new, empty note always opens in **Live Preview**, so you can start typing

### 🎯 Flexible Rule System
Configure view modes based on:
- **📁 Folder paths** – All notes in `Templates/` open in Source mode
- **🔍 File patterns** – An exact file path, or a RegEx tested against the file name (e.g., all daily notes)
- **📋 Frontmatter** – Per-note control with a custom metadata field
- **⚙️ Default view mode** – What to use when nothing else matches

### 🔒 Quick Lock from Context Menu
Right-click any file or folder in the File Explorer or [Notebook Navigator](https://github.com/johansan/notebook-navigator) to instantly lock it to Reading, Live Preview or Read-Only, and to unlock it again. Source mode locks are set in the plugin settings.

### 🔐 Read-Only Locks
A Read-Only lock keeps a note in Reading mode: switching to an editing mode puts it back and shows "This file is locked as read-only".
- Lock a whole folder, then use **Unlock for Editing** on a single note inside it; **Revert to Folder** locks it again
- A lock button in the note's title bar does the same unlock/revert without the context menu
- Optionally block **deleting and moving** read-only items, and folders that contain them (off by default)

### 🗂️ Tab Deduplication
Optionally focus the existing tab when you open a note that is already open in the current pane, instead of opening a duplicate (off by default).

### 🏷️ Visual Lock Indicators
See at a glance which files and folders are locked with inline icon badges:
- 📖 **Book icon** – Locked to Reading mode
- 🖊️ **Pen icon** – Locked to Live Preview
- 💻 **Code icon** – Locked to Source mode
- 🔒 **Lock icon** – Locked Read-Only

### 🔌 Notebook Navigator Integration
Full support for [Notebook Navigator](https://github.com/johansan/notebook-navigator) plugin:
- ✅ Context menu integration using official API (v1.2.0+)
- ✅ Lock icons in both navigation pane and file list
- ✅ A Read-Only folder shows its lock on the folder icon (when Notebook Navigator shows folder icons)
- ✅ Real-time updates when locking/unlocking

---

## 🧠 How It Works

### View Mode Priority

When you open a note, Current View checks for view mode rules in this order:

```
1. File Pattern Rules  →  Exact path match or RegEx on the file name
2. Folder Rules        →  Deepest matching folder wins
3. Frontmatter         →  Used when no rule matches
4. Default view mode   →  The plugin's fallback setting
5. Obsidian Default    →  Your global Obsidian setting
```

A folder rule set to **Default** clears the lock inherited from a parent folder.

**Example:**
- You have a folder rule: `Templates/` → Source mode
- You open `Templates/meeting-note.md`
- The note has frontmatter: `current_view: reading`
- **Result:** Opens in **Source mode** (the folder rule wins; frontmatter only applies to notes no rule matches)

---

## 📑 Usage Examples

### Frontmatter Control

Add a frontmatter field to any note for per-note control:

```yaml
---
current_view: reading     # Options: reading, source, live, readonly
---
```

You can customize the frontmatter key in plugin settings (e.g., change it to `view-mode` or `display`).

### Common Use Cases

**📚 Documentation vault:**
```yaml
# Lock all files in Docs/ to Reading mode
Folder: Docs/
Mode: reading
```

**🗓️ Daily notes:**
```yaml
# Matches the file name without its extension, e.g. "2024-01-15"
Pattern: ^\d{4}-\d{2}-\d{2}$
Mode: live
```

**⚙️ Templates:**
```yaml
# All templates open in Source mode for editing
Folder: Templates/
Mode: source
```

---

## ⚙️ Settings

### Core Settings

| Setting | Description | Default |
|---------|-------------|---------|
| **Frontmatter key** | Which frontmatter field to read for view mode | `current_view` |
| **Debounce timeout** | Delay (ms) before applying view mode; `0` disables it | `300` |
| **Default view mode** | Fallback for notes with no matching rule or frontmatter | `Obsidian Default` |

### Behavior Options

| Setting | Description | Default |
|---------|-------------|---------|
| **Ignore already opened files** | Don't change view mode for notes already open in workspace | `false` |
| **Require frontmatter to force view** | Leave a note as it is when no rule or frontmatter matches, instead of applying the default view mode | `false` |
| **Prevent deletion and moving of read-only items** | Block deleting and moving Read-Only files and folders, and folders that contain them | `false` |
| **Deduplicate tabs** | Focus the existing tab instead of opening a note twice in the same pane | `false` |

### Visual Feedback

| Setting | Description | Default |
|---------|-------------|---------|
| **Show lock icons** | Display lock icons next to files/folders in File Explorer and Notebook Navigator | `true` |
| **Show lock notifications** | Show notice when locking/unlocking via context menu | `true` |

### Rules Configuration

- **Folder Rules**: Apply view mode to all notes in a folder (context menu locks write here). Later rules in the list take priority.
- **File Pattern Rules**: Exact file paths, or RegEx patterns tested against the file name without its extension (context menu file locks write here). They override folder rules.

---

## 📦 Installation

This fork (plugin id `ct-current-view`) is not in the Obsidian Community Plugins list. Install it with BRAT (desktop and mobile) or manually.

### Via BRAT (Recommended)

1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat) (v1.1.0 or newer) from Community Plugins
2. In BRAT settings, click **Add Beta Plugin**
3. Enter: `cuongtransc/ct-obsidian-current-view`
4. Enable the plugin in Community Plugins

### Manual Installation

1. Download the latest `main.js`, `manifest.json`, and `styles.css` from [Releases](https://github.com/cuongtransc/ct-obsidian-current-view/releases)
2. Create folder: `<vault>/.obsidian/plugins/ct-current-view/`
3. Copy the downloaded files into this folder
4. Reload Obsidian and enable the plugin in **Settings** → **Community Plugins**

---

## 🔗 Compatibility

### Supported Plugins

- **[Notebook Navigator](https://github.com/johansan/notebook-navigator)** (v1.2.0+) – Full integration with context menus and lock icons
- **File Explorer** – Native Obsidian file explorer support

### Requirements

- Obsidian v0.15.0 or higher (the `minAppVersion` in `manifest.json`)

---

## 🛠 Development

### Setup

```bash
git clone https://github.com/cuongtransc/ct-obsidian-current-view.git
cd ct-obsidian-current-view
npm install
```

### Build Commands

```bash
npm run dev          # Watch mode - auto-rebuild on changes
npm run build        # Production build
```

### Testing

```bash
npm run test         # Run unit tests once
npm run test:watch   # Watch mode during development
npm run coverage     # Generate V8 coverage report
```

### Architecture

See [docs/DEVELOPER.md](docs/DEVELOPER.md) for testing and release notes, and [CLAUDE.md](CLAUDE.md) for the architecture overview.

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes using conventional commits (`git commit -m 'feat: add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 💡 Support

If you encounter issues or have feature requests:
- 🐛 [Report a bug](https://github.com/cuongtransc/ct-obsidian-current-view/issues/new?template=bug-report.yaml)
- 💡 [Give design feedback or request a feature](https://github.com/cuongtransc/ct-obsidian-current-view/issues/new?template=design-feedback.yaml)

---

## 🙏 Acknowledgments

- Fork of [Current View](https://github.com/LucEast/obsidian-current-view) by Lucas Ostmann
- Built for [Obsidian](https://obsidian.md)
- Integrated with [Notebook Navigator](https://github.com/johansan/notebook-navigator) by Johan Sanneblad
- Inspired by the Obsidian community's need for better view mode control

---

## 📝 License

[MIT](LICENSE) – Free to use and modify.
