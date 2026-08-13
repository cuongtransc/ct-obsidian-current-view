import { MarkdownView, ViewState, WorkspaceLeaf } from "obsidian";
import type CurrentViewSettingsPlugin from "../main";
import { resolveHeaderAction, HeaderActionDecision } from "../lib/rules";
import { viewModeToState } from "../lib/view-mode";
import type { ViewMode } from "../lib/view-mode";
import { removeLock } from "./context-menu";

type MarkdownViewState = { mode: "preview" | "source"; source: boolean };

const ACTION_CLASS = "current-view-unlock-action";

// One lock-toggle action element per open MarkdownView. WeakMap so entries drop
// when Obsidian tears the view down.
const registry = new WeakMap<MarkdownView, HTMLElement>();

// How each decision renders and what it does. `sig` identifies the rendered
// variant so a state flip (unlock ⟷ revert) recreates the element instead of
// leaving a stale icon/handler behind. `editTo` is the mode the leaf lands in
// after the click, so the button's promise holds immediately.
type Rendered = { sig: string; icon: string; tooltip: string; editTo: ViewMode };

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
        editTo: "live",
      };
    case "revert":
      return {
        sig: "revert",
        icon: "unlock",
        tooltip: "Revert to folder (re-lock read-only)",
        editTo: "readonly",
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
      // Silent: the icon flip + mode change is the feedback. A global Notice
      // would render top-right, overlapping this very button.
      await removeLock(plugin, "file", current, { silent: true });
      switchLeafMode(view.leaf, r.editTo);
      refreshHeaderActions(plugin);
    });
    el.addClass(ACTION_CLASS);
    el.dataset.cvAction = r.sig;
    registry.set(view, el);
  }
  el.setAttribute("aria-label", r.tooltip);
};

// Put the leaf into a concrete mode after a toggle so the change is immediate
// (unlock → editable, revert → read-only preview).
const switchLeafMode = (leaf: WorkspaceLeaf, mode: ViewMode) => {
  const state = leaf.getViewState() as ViewState & { state?: MarkdownViewState };
  if (!state.state) return;
  const mapped = viewModeToState(mode);
  state.state.mode = mapped.mode;
  state.state.source = mapped.source;
  try {
    leaf.setViewState(state);
  } catch {
    // Leaf may have been closed
  }
};

export const clearHeaderActions = () => {
  document.querySelectorAll(`.${ACTION_CLASS}`).forEach((el) => el.remove());
};
