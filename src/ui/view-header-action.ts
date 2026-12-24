import { MarkdownView } from "obsidian";
import type { App } from "obsidian";
import { queryAll, workspaceDocuments } from "../lib/documents";
import type CurrentViewSettingsPlugin from "../main";
import { resolveHeaderAction } from "../lib/rules";
import type { HeaderActionDecision } from "../lib/rules";
import { removeLock } from "./context-menu";

const ACTION_CLASS = "current-view-unlock-action";

// One lock-toggle action element per open MarkdownView. WeakMap so entries drop
// when Obsidian tears the view down.
const registry = new WeakMap<MarkdownView, HTMLElement>();

// How each decision renders. `sig` identifies the rendered variant so a state
// flip (unlock ⟷ revert) recreates the element instead of leaving a stale
// icon/handler behind. The actual lock mutation + leaf-mode switch is owned by
// removeLock(), so the handler only has to call it.
type Rendered = { sig: string; icon: string; tooltip: string };

const render = (decision: HeaderActionDecision): Rendered | null => {
  switch (decision.kind) {
    case "hidden":
      return null;
    case "unlock":
      return {
        sig: `unlock:${decision.reason}`,
        icon: "lock",
        tooltip:
          decision.reason === "inherited-readonly"
            ? "Unlock for editing"
            : "Unlock (remove read-only lock)",
      };
    case "revert":
      return {
        sig: "revert",
        icon: "unlock",
        tooltip: "Revert to folder (re-lock read-only)",
      };
  }
};

/**
 * Sync the lock-toggle title-bar action across all open markdown notes.
 * Idempotent and self-healing: safe to call on every active-leaf/layout/lock change.
 */
export const refreshHeaderActions = (plugin: CurrentViewSettingsPlugin) => {
  const leaves = plugin.app.workspace.getLeavesOfType("markdown");
  for (const leaf of leaves) {
    const view = leaf.view instanceof MarkdownView ? leaf.view : null;
    if (!view) continue;
    syncView(plugin, view);
  }
};

const syncView = (plugin: CurrentViewSettingsPlugin, view: MarkdownView) => {
  const path = view.file?.path ?? null;
  const decision: HeaderActionDecision = path
    ? resolveHeaderAction(plugin.settings, path)
    : { kind: "hidden" };
  const r = render(decision);

  let el = registry.get(view) ?? null;
  // Obsidian may rebuild the header (e.g. on mode toggle) and detach our node.
  if (el && !el.isConnected) {
    registry.delete(view);
    el = null;
  }

  if (!r) {
    if (el) {
      el.remove();
      registry.delete(view);
    }
    return;
  }

  // State flipped (unlock ⟷ revert): drop the stale element so icon + handler
  // are rebuilt fresh.
  if (el && el.dataset.cvAction !== r.sig) {
    el.remove();
    registry.delete(view);
    el = null;
  }

  if (!el) {
    el = view.addAction(r.icon, r.tooltip, async () => {
      const current = view.file?.path;
      if (!current) return;
      // removeLock mutates settings, switches the open leaf(s) to the right
      // mode, and refreshes decorations. Silent: the icon flip + mode change is
      // the feedback; a global Notice would render top-right over this button.
      await removeLock(plugin, "file", current, { silent: true });
    });
    el.addClass(ACTION_CLASS);
    el.dataset.cvAction = r.sig;
    el.setAttribute("aria-label", r.tooltip);
    registry.set(view, el);
  }
};

export const clearHeaderActions = (app: App) => {
  queryAll(workspaceDocuments(app), `.${ACTION_CLASS}`).forEach((el) => el.remove());
};
