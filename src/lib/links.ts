export const isUrl = (v: string | null | undefined) => /^https?:\/\/\S+$/i.test((v ?? "").trim());

export function extractLinks(text: string | null | undefined): string[] {
  const found = (text ?? "").match(/https?:\/\/[^\s"'<>)]+/g) ?? [];
  return [...new Set(found.map((u) => u.replace(/[.,;:!?]+$/, "")))];
}

/** "leetcode.com/problems/dinner-plate-stacks" */
export function linkLabel(u: string): string {
  try {
    const url = new URL(u);
    const path = decodeURIComponent(url.pathname).split("/").filter(Boolean).slice(0, 2).join("/");
    const label = url.hostname.replace(/^www\./, "") + (path ? `/${path}` : "");
    return label.length > 52 ? `${label.slice(0, 50)}…` : label;
  } catch {
    return u;
  }
}
