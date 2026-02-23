import type { App } from "obsidian";

export type ViewMode = "reading" | "source" | "live" | "readonly";

export type ModeSource = "rule" | "frontmatter";

export const VALID_MODES: ViewMode[] = ["reading", "source", "live", "readonly"];

const isValidMode = (value: string | null | undefined): value is ViewMode => {
  return !!value && (VALID_MODES as string[]).includes(value);
};

export const normalizeFrontmatterMode = (value: unknown): ViewMode | null => {
  if (typeof value !== "string") return null;
  return isValidMode(value.trim()) ? (value.trim() as ViewMode) : null;
};

export const viewModeToState = (
  mode: ViewMode
): { mode: "preview" | "source"; source: boolean } => {
  if (mode === "reading" || mode === "readonly")
    return { mode: "preview", source: false };
  if (mode === "source")
    return { mode: "source", source: true };
  // "live"
  return { mode: "source", source: false };
};

export const modeIcon = (mode: ViewMode): string => {
  if (mode === "readonly") return "lock";
  if (mode === "reading") return "book-open";
  if (mode === "live") return "pen-tool";
  if (mode === "source") return "code";
  return "lock";
};

export const resolveViewModeDecision = ({
  matchedRuleModes,
  frontmatterValue,
}: {
  matchedRuleModes: Array<string>;
  frontmatterValue: unknown;
}): { mode: ViewMode | null; source: ModeSource | null } => {
  let resolvedMode: ViewMode | null = null;
  let source: ModeSource | null = null;

  for (const ruleMode of matchedRuleModes) {
    if (isValidMode(ruleMode)) {
      resolvedMode = ruleMode;
      source = "rule";
    } else if (ruleMode === "default") {
      resolvedMode = null;
      source = null;
    }
  }

  if (resolvedMode) {
    return { mode: resolvedMode, source };
  }

  const normalizedFrontmatter = normalizeFrontmatterMode(frontmatterValue);
  if (normalizedFrontmatter) {
    return { mode: normalizedFrontmatter, source: "frontmatter" };
  }

  return { mode: null, source: null };
};

export const getObsidianDefaultAsViewMode = (app: App): ViewMode => {
  // @ts-ignore — getConfig is an internal Obsidian API
  const defaultViewMode = app.vault.getConfig("defaultViewMode") || "source";
  if (defaultViewMode === "preview") return "reading";
  // @ts-ignore
  const livePreview = app.vault.getConfig("livePreview");
  return (livePreview === undefined || livePreview) ? "live" : "source";
};
