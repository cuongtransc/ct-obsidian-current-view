import { App, PluginSettingTab, Setting } from "obsidian";
import type CurrentViewSettingsPlugin from "../main";

export class CurrentViewSettingsTab extends PluginSettingTab {
  plugin: CurrentViewSettingsPlugin;

  constructor(app: App, plugin: CurrentViewSettingsPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    let { containerEl } = this;
    containerEl.empty();

    // Introduction
    containerEl.createDiv({ 
      text: "Control view modes (Reading, Live Preview, Source) for your notes using frontmatter or rules.",
      cls: "setting-item-description"
    });

    // === General Settings ===
    new Setting(containerEl).setName("General").setHeading();

    new Setting(containerEl)
      .setName("Frontmatter key")
      .setDesc("Custom frontmatter field to define view mode per note.")
      .addText((text) => {
        text
          .setPlaceholder("current_view")
          .setValue(this.plugin.settings.customFrontmatterKey)
          .onChange(async (value) => {
            this.plugin.settings.customFrontmatterKey = value || "current_view";
            await this.plugin.saveSettings();
            this.display(); // Refresh to update dropdowns
          });
      });

    new Setting(containerEl)
      .setName("Debounce timeout")
      .setDesc("Delay in milliseconds before applying view mode. Set to 0 to disable. Increase if experiencing issues.")
      .addText((cb) => {
        cb.setPlaceholder("300")
          .setValue(String(this.plugin.settings.debounceTimeout))
          .onChange(async (value) => {
            const num = Number(value);
            this.plugin.settings.debounceTimeout = isNaN(num) ? 300 : num;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Default view mode")
      .setDesc("Fallback mode for notes with no matching rules or frontmatter. Rules and frontmatter always take priority.")
      .addDropdown((cb) => {
        cb.addOption("obsidian-default", "Obsidian Default");
        cb.addOption("reading", "Reading");
        cb.addOption("source", "Source");
        cb.addOption("live", "Live Preview");
        cb.setValue(this.plugin.settings.defaultMode)
          .onChange(async (value) => {
            this.plugin.settings.defaultMode = value as any;
            await this.plugin.saveSettings();
          });
      });

    // === Behavior ===
    new Setting(containerEl).setName("Behavior").setHeading();

    new Setting(containerEl)
      .setName("Ignore already opened files")
      .setDesc("Don't change view mode for notes that are already open in the workspace.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.ignoreAlreadyOpen)
          .onChange(async (value) => {
            this.plugin.settings.ignoreAlreadyOpen = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Require frontmatter to force view")
      .setDesc("Only apply rules if the note has an explicit frontmatter view mode set.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.ignoreForceViewAll)
          .onChange(async (value) => {
            this.plugin.settings.ignoreForceViewAll = value;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Prevent deletion and moving of read-only items")
      .setDesc("Block deletion and moving of files and folders that are locked as read-only. Also prevents deleting or moving folders that contain read-only items.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.preventReadonlyModification)
          .onChange(async (value) => {
            this.plugin.settings.preventReadonlyModification = value;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Deduplicate tabs")
      .setDesc("When opening a note that's already open in the current pane, focus the existing tab instead of opening a duplicate.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.deduplicateTabs)
          .onChange(async (value) => {
            this.plugin.settings.deduplicateTabs = value;
            await this.plugin.saveSettings();
          });
      });

    // === Visual Feedback ===
    new Setting(containerEl).setName("Visual Feedback").setHeading();

    new Setting(containerEl)
      .setName("Show lock icons")
      .setDesc("Display lock status icons next to files and folders in File Explorer and Notebook Navigator.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.showExplorerIcons)
          .onChange(async (value) => {
            this.plugin.settings.showExplorerIcons = value;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Show lock notifications")
      .setDesc("Display a notice when locking or unlocking files/folders via context menu.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.showLockNotifications)
          .onChange(async (value) => {
            this.plugin.settings.showLockNotifications = value;
            await this.plugin.saveSettings();
          });
      });

    const modes: { value: string; label: string }[] = [
      { value: "default", label: "Default" },
      { value: "reading", label: "Reading" },
      { value: "source", label: "Source" },
      { value: "live", label: "Live Preview" },
      { value: "readonly", label: "Read-Only" },
    ];

    // === Folder Rules ===
    new Setting(containerEl).setName("Folder Rules").setHeading();

    new Setting(containerEl)
      .setDesc("Apply view mode to all notes in a folder. Use the context menu (right-click) on folders to quickly lock them. Order matters: rules are checked from bottom (highest priority) to top (lowest priority).");

    this.renderRuleList({
      containerEl,
      modes,
      list: this.plugin.settings.folderRules,
      addLabel: "Add folder rule",
      addTooltip: "Add folder rule",
      emptyEntry: { path: "", mode: "" },
      placeholder: "Example: folder1/templates",
      getValue: (item) => item.path,
      setValue: (item, val) => { item.path = val; },
      isDuplicate: (val) => this.plugin.settings.folderRules.some((e) => e.path === val),
    });

    // === File Pattern Rules ===
    new Setting(containerEl).setName("File Pattern Rules").setHeading();

    new Setting(containerEl)
      .setDesc("Match files using RegEx patterns or exact paths. Use the context menu (right-click) on files to quickly lock them. Examples: \" - All$\" (files ending with \" - All\"), \"^2024-\" (files starting with \"2024-\"). Note: File patterns override folder rules for matching files.");

    this.renderRuleList({
      containerEl,
      modes,
      list: this.plugin.settings.filePatterns,
      addLabel: "Add file pattern",
      addTooltip: "Add file pattern",
      emptyEntry: { pattern: "", mode: "" },
      placeholder: `Example: " - All$" or "1900-01")`,
      getValue: (item) => item.pattern,
      setValue: (item, val) => { item.pattern = val; },
      isDuplicate: (val) => this.plugin.settings.filePatterns.some((e) => e.pattern === val),
    });
  }

  private renderRuleList<T extends { mode: string }>({
    containerEl,
    modes,
    list,
    addLabel,
    addTooltip,
    emptyEntry,
    placeholder,
    getValue,
    setValue,
    isDuplicate,
  }: {
    containerEl: HTMLElement;
    modes: { value: string; label: string }[];
    list: T[];
    addLabel: string;
    addTooltip: string;
    emptyEntry: T;
    placeholder: string;
    getValue: (item: T) => string;
    setValue: (item: T, val: string) => void;
    isDuplicate: (val: string) => boolean;
  }) {
    new Setting(containerEl)
      .setName(addLabel)
      .setDesc(`Click to add a new rule`)
      .addButton((button) => {
        button
          .setTooltip(addTooltip)
          .setButtonText("+")
          .setCta()
          .onClick(async () => {
            list.push({ ...emptyEntry });
            await this.plugin.saveSettings();
            this.display();
          });
      });

    list.forEach((item, index) => {
      const div = containerEl.createEl("div");
      div.addClass("force-view-mode-div");
      div.addClass("force-view-mode-folder");

      const s = new Setting(this.containerEl)
        .addSearch((cb) => {
          cb.setPlaceholder(placeholder)
            .setValue(getValue(item))
            .onChange(async (value) => {
              if (value && isDuplicate(value)) return;
              setValue(item, value);
              await this.plugin.saveSettings();
            });
        })
        .addDropdown((cb) => {
          modes.forEach((m) => {
            cb.addOption(m.value, m.label);
          });
          cb.setValue(item.mode || "default").onChange(async (value) => {
            list[index].mode = value;
            await this.plugin.saveSettings();
          });
        })
        .addExtraButton((cb) => {
          cb.setIcon("cross")
            .setTooltip("Delete")
            .onClick(async () => {
              list.splice(index, 1);
              await this.plugin.saveSettings();
              this.display();
            });
        });

      s.infoEl.remove();
      div.appendChild(containerEl.lastChild as Node);
    });
  }
}
