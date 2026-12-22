import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe as group, expect, it } from "vitest";
import { describe, docIndex, listDocFiles, readDoc } from "./docs";

const root = mkdtempSync(path.join(tmpdir(), "docs-"));
mkdirSync(path.join(root, "docs/sub"), { recursive: true });
writeFileSync(path.join(root, "docs/backlog.md"), "# Backlog\n\nThe single place for work.\n");
writeFileSync(path.join(root, "docs/m1.plan.md"), "# Plan M1\n\n## Summary\nBuild it.\n");
writeFileSync(path.join(root, "docs/sub/note.md"), "no heading here\n");
writeFileSync(path.join(root, "docs/image.png"), "x");
writeFileSync(path.join(root, "README.md"), "# Readme\n");
writeFileSync(path.join(root, "secret.md"), "# not allowed\n");
writeFileSync(path.join(root, ".env.local"), "SECRET=1\n");

group("docs allow-list", () => {
  it("lists only docs/**/*.md and the known root files", () => {
    expect(listDocFiles(root)).toEqual(["README.md", "docs/backlog.md", "docs/m1.plan.md", "docs/sub/note.md"]);
  });

  it("refuses anything off the list, including traversal", () => {
    for (const f of ["secret.md", ".env.local", "docs/../.env.local", "../etc/passwd", "/etc/passwd", "docs/image.png"]) {
      expect(readDoc(f, root)).toBeNull();
    }
    expect(readDoc("docs/backlog.md", root)).toContain("# Backlog");
  });

  it("groups with key docs first", () => {
    expect(docIndex(root).map(([g, d]) => [g, d.map((x) => x.file)])).toEqual([
      ["Key docs", ["docs/backlog.md"]],
      ["Reference", ["docs/sub/note.md"]],
      ["Plans and specs (history)", ["docs/m1.plan.md"]],
      ["Repo", ["README.md"]],
    ]);
  });
});

group("describe", () => {
  it("takes the first # heading and first plain line", () => {
    expect(describe("a.md", "# Title\n\n## Sub\n- **Bold** item\n")).toEqual({ file: "a.md", title: "Title", description: "Bold item" });
  });
  it("falls back to the file name", () => {
    expect(describe("docs/x.md", "just text").title).toBe("x.md");
  });
});
