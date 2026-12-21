/**
 * Pure matching and anchor helpers for inspector control search and section quick-jump.
 */

export function normalizeInspectorQuery(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

export function matchesInspectorQuery(text: string, query: string): boolean {
  const normalizedQuery = normalizeInspectorQuery(query);
  if (!normalizedQuery) return true;
  const hay = (text || "").toLowerCase();
  const tokens = normalizedQuery.split(" ");
  return tokens.every((token) => hay.includes(token));
}

export function makeSectionJumpLabel(rawTitle: string): string {
  const cleaned = (rawTitle || "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Section";
  // Keep jump chips crisp and scannable
  const shortMap: Record<string, string> = {
    "Optical Preset": "Presets",
    "Alpha Mask": "Mask",
    "Glass Optics": "Optics",
    "Interaction & Physics": "Physics",
  };
  if (shortMap[cleaned]) return shortMap[cleaned];
  return cleaned.length > 16 ? `${cleaned.slice(0, 15).trim()}…` : cleaned;
}

export function slugifySectionId(tabId: string, label: string, index: number): string {
  const safeTab = (tabId || "tab").toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const safeLabel = (label || `sec-${index}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `ijump-${safeTab}-${safeLabel || index}`;
}
