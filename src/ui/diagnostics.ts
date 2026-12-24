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
import { queryAll, workspaceDocuments } from "../lib/documents";

const rect = (el: Element | null | undefined): string => {
  if (!el) return "none";
  const r = el.getBoundingClientRect();
  return `${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.left)},${Math.round(r.top)}`;
};

const classes = (el: Element | null | undefined): string =>
  el ? Array.from(el.children).map((c) => c.className.toString().split(" ")[0] || c.tagName).join(" ") : "none";

const styleOf = (el: Element | null | undefined): string => {
  if (!el) return "none";
  const s = (el.ownerDocument.defaultView ?? window).getComputedStyle(el);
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

  const before = queryAll(workspaceDocuments(plugin.app), ".current-view-lock-nn").length;
  add("stats.before", `runs=${decorationStats.runs} mutations=${decorationStats.mutations} lastRunMsAgo=${decorationStats.lastRunAt ? Date.now() - decorationStats.lastRunAt : "never"} lastError=${decorationStats.lastError}`);
  decorateNotebookNavigator(plugin);
  add("stats.after", `lastError=${decorationStats.lastError}`);
  const documents = workspaceDocuments(plugin.app);
  add("documents", documents.length);
  add("nn.badges", `before=${before} after=${queryAll(documents, ".current-view-lock-nn").length}`);

  for (const [kind, selector, host] of [
    ["folder", ".nn-folder", ".nn-navitem-content"],
    ["file", ".nn-file", ".nn-file-name"],
  ] as const) {
    const rows = queryAll(documents, selector);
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
  add("nn.other", `navitem=${queryAll(documents, ".nn-navitem").length} dataPath=${queryAll(documents, ".notebook-navigator [data-path]").length} container=${queryAll(documents, ".notebook-navigator").length}`);

  add("history", decorationStats.history.length ? "" : "empty: open Notebook Navigator, wait 2 s, then run this again");
  decorationStats.history.forEach((line) => lines.push(`  ${line}`));

  add("css.loaded", documents.map((doc) => {
    const probe = doc.createElement("span");
    probe.className = "current-view-lock-nn";
    doc.body.appendChild(probe);
    const loaded = (doc.defaultView ?? window).getComputedStyle(probe).display === "inline-flex";
    probe.remove();
    return loaded;
  }).join(","));

  const explorer = plugin.app.workspace.getLeavesOfType("file-explorer");
  // @ts-ignore - internal view field
  const items = explorer[0]?.view?.fileItems;
  add("explorer", `leaves=${explorer.length} items=${items ? Object.keys(items).length : "none"} badges=${queryAll(documents, ".current-view-lock").length}`);

  return lines.join("\n");
};

const RECORD_MS = 15000;
const SAMPLE_MS = 750;

const count = (root: ParentNode, selector: string): number => root.querySelectorAll(selector).length;

/** One reading of where Notebook Navigator's rows are, seen from the page and from its own view. */
const sample = (plugin: CurrentViewSettingsPlugin): string => {
  const parts: string[] = [];
  // @ts-ignore - mobile drawer field
  parts.push(`left=${plugin.app.workspace.leftSplit?.collapsed ? "closed" : "open"}`);
  parts.push(
    `doc folders=${count(document, ".nn-folder")} files=${count(document, ".nn-file")} navitems=${count(document, ".nn-navitem")} `
    + `nnAny=${count(document, '[class*="nn-"]')} badges=${count(document, ".current-view-lock-nn")} `
    + `all=${count(document, "*")} iframes=${count(document, "iframe")}`
  );
  parts.push(`runs=${decorationStats.runs} mutations=${decorationStats.mutations}`);
  let index = 0;
  plugin.app.workspace.iterateAllLeaves((leaf) => {
    const type = leaf.view?.getViewType?.() ?? "";
    if (!type.includes("notebook-navigator")) return;
    const el = leaf.view.containerEl;
    const r = el.getBoundingClientRect();
    parts.push(
      `leaf${index++} type=${type} deferred=${(leaf as any).isDeferred ?? "?"} connected=${el.isConnected} `
      + `sameDoc=${el.ownerDocument === document} rootIsDoc=${el.getRootNode() === document} `
      + `rect=${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.left)},${Math.round(r.top)} `
      + `in folders=${count(el, ".nn-folder")} files=${count(el, ".nn-file")} navitems=${count(el, ".nn-navitem")} `
      + `nnAny=${count(el, '[class*="nn-"]')} badges=${count(el, ".current-view-lock-nn")} all=${count(el, "*")}`
    );
  });
  if (index === 0) parts.push("leaf=none");
  return parts.join(" | ");
};

let recording = false;

/** Sample for 15 s while the user opens the sidebar, then show the report. */
const recordBadgeDiagnostics = (plugin: CurrentViewSettingsPlugin) => {
  if (recording) return;
  recording = true;
  new Notice("Recording for 15 seconds: open the sidebar and a folder now.", RECORD_MS);
  const started = Date.now();
  const samples: string[] = [];
  let last = "";
  const timer = window.setInterval(() => {
    let line: string;
    try {
      line = sample(plugin);
    } catch (error) {
      line = `sample failed: ${String((error as Error)?.message ?? error).slice(0, 200)}`;
    }
    if (line !== last) {
      samples.push(`+${((Date.now() - started) / 1000).toFixed(1)}s ${line}`);
      last = line;
    }
    if (Date.now() - started < RECORD_MS) return;
    window.clearInterval(timer);
    recording = false;
    const history = decorationStats.history.map((entry) => `  ${entry}`);
    new BadgeDiagnosticsModal(
      plugin,
      ["recording:", ...samples.map((s) => `  ${s}`), "history:", ...history].join("\n")
    ).open();
  }, SAMPLE_MS);
  plugin.register(() => window.clearInterval(timer));
};

class BadgeDiagnosticsModal extends Modal {
  constructor(private plugin: CurrentViewSettingsPlugin, private recorded?: string) {
    super(plugin.app);
  }

  onOpen() {
    const base = collectBadgeDiagnostics(this.plugin);
    const report = this.recorded ? `${this.recorded}\n\n${base}` : base;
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
  plugin.addCommand({
    id: "record-lock-badge-diagnostics",
    name: "Record lock badge diagnostics (15 s)",
    callback: () => recordBadgeDiagnostics(plugin),
  });
};
