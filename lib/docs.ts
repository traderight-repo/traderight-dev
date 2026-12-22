import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

// Repo files only reach the Vercel bundle through outputFileTracingIncludes["/docs"] in next.config.ts.
// The ignore comments stop Turbopack tracing the whole project because of these dynamic paths.
const ROOT = process.cwd();
const abs = (root: string, f: string) => path.join(/*turbopackIgnore: true*/ root, f);
const read = (root: string, f: string) => readFileSync(/*turbopackIgnore: true*/ abs(root, f), "utf8");
const ROOT_FILES = ["README.md", "AGENTS.md", "CLAUDE.md"];
export const KEY_DOCS = ["docs/backlog.md", "docs/open-beta-tasks.md", "docs/pilot-runbook.md"];

export type DocEntry = { file: string; title: string; description: string };

/** Every .md file /docs may serve, as repo-relative paths. This list is the allow-list. */
export function listDocFiles(root = ROOT): string[] {
  const inDocs = (readdirSync(/*turbopackIgnore: true*/ abs(root, "docs"), { recursive: true }) as string[])
    .map((f) => `docs/${f.split(path.sep).join("/")}`)
    .filter((f) => f.endsWith(".md"));
  const atRoot = ROOT_FILES.filter((f) => readdirSync(/*turbopackIgnore: true*/ root).includes(f));
  return [...inDocs, ...atRoot].sort();
}

/** Title is the first `# ` heading; description is the first plain line after it. */
export function describe(file: string, text: string): DocEntry {
  const lines = text.split("\n").map((l) => l.trim());
  const h = lines.findIndex((l) => l.startsWith("# "));
  const title = h >= 0 ? lines[h].slice(2) : path.basename(file);
  const desc = lines.slice(h + 1).find((l) => l && !/^(#|```|\||---|<)/.test(l)) ?? "";
  const plain = desc.replace(/^[-*>\d.\s]+/, "").replace(/[*`_]/g, "");
  return { file, title, description: plain.length > 140 ? `${plain.slice(0, 139)}…` : plain };
}

/** Reads a file only if it is on the allow-list, so `f` can never escape the repo. */
export function readDoc(file: string, root = ROOT): string | null {
  return listDocFiles(root).includes(file) ? read(root, file) : null;
}

const group = (f: string) =>
  KEY_DOCS.includes(f) ? "Key docs" : !f.startsWith("docs/") ? "Repo" : /\.(plan|prd)\.md$/.test(f) ? "Plans and specs (history)" : "Reference";

/** Index grouped by purpose, key docs first in their fixed order. */
export function docIndex(root = ROOT): [string, DocEntry[]][] {
  const files = listDocFiles(root);
  const ordered = [...KEY_DOCS.filter((f) => files.includes(f)), ...files.filter((f) => !KEY_DOCS.includes(f))];
  const groups = new Map<string, DocEntry[]>();
  for (const f of ordered) {
    const g = group(f);
    groups.set(g, [...(groups.get(g) ?? []), describe(f, read(root, f))]);
  }
  return ["Key docs", "Reference", "Plans and specs (history)", "Repo"].flatMap((g) => (groups.has(g) ? [[g, groups.get(g)!] as [string, DocEntry[]]] : []));
}
