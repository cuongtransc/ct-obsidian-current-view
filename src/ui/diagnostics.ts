/**
 * "Show lock badge diagnostics" command.
 *
 * Reports why lock badges are or are not drawn, for a device where the
 * developer console is out of reach (a phone). The report carries counts,
 * class names and CSS values only: no note name, path or rule.
 */

import { Modal, Notice, Platform, apiVersion } from "obsidian";
import type CurrentViewSettingsPlugin from "../main";
import { resolveLockModeForPath } from "../lib/rules";
import { decorateNotebookNavigator, decorationStats } from "./notebook-navigator";

const rect = (el: Element | null | undefined): string => {
  if (!el) return "none";
  const r = el.getBoundingClientRect();
  return `${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.left)},${Math.round(r.top)}`;
};

const classes = (el: Element | null | undefined): string =>
  el ? Array.from(el.children).map((c) => c.className.toString().split(" ")[0] || c.tagName).join(" ") : "none";

const styleOf = (el: Element | null | undefined): string => {
  if (!el) return "none";
  const s = getComputedStyle(el);
  return `display=${s.display} visibility=${s.visibility} opacity=${s.opacity} color=${s.color} position=${s.position}`;
};

export const collectBadgeDiagnostics = (plugin: CurrentViewSettingsPlugin): string => {
  const lines: string[] = [];
  const add = (key: string, value: unknown) => lines.push(`${key}: ${String(value)}`);
  const settings = plugin.settings;
  // @ts-ignore - plugin registry
  const nn = plugin.app.plugins?.plugins?.["notebook-navigator"];

  add("plugin", plugin.manifest.version);
  add("obsidian", apiVersion);
  add("platform", `mobile=${Platform.isMobile} ios=${Platform.isIosApp} android=${Platform.isAndroidApp} phone=${Platform.isPhone}`);
  add("userAgent", navigator.userAgent);
  add("viewport", `${window.innerWidth}x${window.innerHeight}`);
  add("nn", nn ? `${nn.manifest?.version} api=${!!nn.api} menus=${!!nn.api?.menus}` : "not loaded");
  add("settings", `icons=${settings.showExplorerIcons} folderRules=${settings.folderRules.length} filePatterns=${settings.filePatterns.length}`);

  const before = document.querySelectorAll(".current-view-lock-nn").length;
  add("stats.before", `runs=${decorationStats.runs} mutations=${decorationStats.mutations} lastRunMsAgo=${decorationStats.lastRunAt ? Date.now() - decorationStats.lastRunAt : "never"} lastError=${decorationStats.lastError}`);
  decorateNotebookNavigator(plugin);
  add("stats.after", `lastError=${decorationStats.lastError}`);
  add("nn.badges", `before=${before} after=${document.querySelectorAll(".current-view-lock-nn").length}`);

  for (const [kind, selector, host] of [
    ["folder", ".nn-folder", ".nn-navitem-content"],
    ["file", ".nn-file", ".nn-file-name"],
  ] as const) {
    const rows = Array.from(document.querySelectorAll(selector));
    let withPath = 0, inVault = 0, withMode = 0, withHost = 0, withBadge = 0;
    for (const row of rows) {
      const path = row.getAttribute("data-path") ?? row.querySelector("[data-path]")?.getAttribute("data-path");
      if (path) withPath += 1;
      if (path && plugin.app.vault.getAbstractFileByPath(path)) inVault += 1;
      if (path && resolveLockModeForPath(plugin.app, settings, path)) withMode += 1;
      if (row.querySelector(host)) withHost += 1;
      if (row.querySelector(".current-view-lock-nn")) withBadge += 1;
    }
    add(`nn.${kind}.rows`, `total=${rows.length} dataPath=${withPath} inVault=${inVault} locked=${withMode} host=${withHost} badge=${withBadge}`);
    const first = rows.find((row) => row.querySelector(".current-view-lock-nn")) ?? rows[0];
    add(`nn.${kind}.first`, `row=${rect(first)} attrs=${first ? first.getAttributeNames().join(",") : "none"}`);
    add(`nn.${kind}.first.host`, `${rect(first?.querySelector(host))} children=[${classes(first?.querySelector(host))}]`);
    const badge = first?.querySelector(".current-view-lock-nn");
    add(`nn.${kind}.first.badge`, `${rect(badge)} class=${badge?.className ?? "none"} ${styleOf(badge)}`);
    add(`nn.${kind}.first.badge.svg`, `${rect(badge?.querySelector("svg"))} ${styleOf(badge?.querySelector("svg"))}`);
  }
  add("nn.other", `navitem=${document.querySelectorAll(".nn-navitem").length} dataPath=${document.querySelectorAll(".notebook-navigator [data-path]").length} container=${document.querySelectorAll(".notebook-navigator").length}`);

  add("history", decorationStats.history.length ? "" : "empty: open Notebook Navigator, wait 2 s, then run this again");
  decorationStats.history.forEach((line) => lines.push(`  ${line}`));

  const probe = document.body.createSpan({ cls: "current-view-lock-nn" });
  add("css.loaded", getComputedStyle(probe).display === "inline-flex");
  probe.remove();

  const explorer = plugin.app.workspace.getLeavesOfType("file-explorer");
  // @ts-ignore - internal view field
  const items = explorer[0]?.view?.fileItems;
  add("explorer", `leaves=${explorer.length} items=${items ? Object.keys(items).length : "none"} badges=${document.querySelectorAll(".current-view-lock").length}`);

  return lines.join("\n");
};

class BadgeDiagnosticsModal extends Modal {
  constructor(private plugin: CurrentViewSettingsPlugin) {
    super(plugin.app);
  }

  onOpen() {
    const report = collectBadgeDiagnostics(this.plugin);
    this.titleEl.setText("Lock badge diagnostics");
    this.contentEl.createEl("p", {
      text: "Open Notebook Navigator where the badges are missing, wait 2 seconds, then run this command. Counts, class names and CSS values only: no note name, path or rule.",
    });
    const area = this.contentEl.createEl("textarea", { cls: "current-view-diagnostics" });
    area.value = report;
    area.readOnly = true;
    area.rows = 16;
    const copy = this.contentEl.createEl("button", { text: "Copy", cls: "mod-cta" });
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(report);
        new Notice("Diagnostics copied");
      } catch {
        area.focus();
        area.select();
        new Notice("Copy failed: select the text and copy it");
      }
    });
  }

  onClose() {
    this.contentEl.empty();
  }
}

export const registerBadgeDiagnostics = (plugin: CurrentViewSettingsPlugin) => {
  plugin.addCommand({
    id: "show-lock-badge-diagnostics",
    name: "Show lock badge diagnostics",
    callback: () => new BadgeDiagnosticsModal(plugin).open(),
  });
};
