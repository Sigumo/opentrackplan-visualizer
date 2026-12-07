/** Parsing and side-by-side alignment for literal unified git patches (ADR-013). */

export type DiffLineKind = "equal" | "added" | "removed";

export interface DiffLine {
  kind: DiffLineKind;
  text: string;
}

export interface SideRow {
  base?: DiffLine;
  current?: DiffLine;
}

function isHeader(line: string): boolean {
  return (
    line.startsWith("diff --git ") ||
    line.startsWith("index ") ||
    line.startsWith("--- ") ||
    line.startsWith("+++ ") ||
    line.startsWith("@@") ||
    line.startsWith("new file mode ") ||
    line.startsWith("deleted file mode ") ||
    line.startsWith("similarity index ") ||
    line.startsWith("rename from ") ||
    line.startsWith("rename to ") ||
    line.startsWith("\\ No newline")
  );
}

/** Parses a `git diff` unified patch into display lines. File/hunk headers stay as context. */
export function parseUnifiedPatch(patch: string): DiffLine[] {
  const lines: DiffLine[] = [];
  const rawLines = patch.split("\n");
  for (let index = 0; index < rawLines.length; index += 1) {
    const raw = (rawLines[index] ?? "").replace(/\r$/, "");
    if (index === rawLines.length - 1 && raw === "") continue;
    if (isHeader(raw)) {
      lines.push({ kind: "equal", text: raw });
    } else if (raw.startsWith("-")) {
      lines.push({ kind: "removed", text: raw.slice(1) });
    } else if (raw.startsWith("+")) {
      lines.push({ kind: "added", text: raw.slice(1) });
    } else if (raw.startsWith(" ")) {
      lines.push({ kind: "equal", text: raw.slice(1) });
    } else {
      lines.push({ kind: "equal", text: raw });
    }
  }
  return lines;
}

/** Coalesces changed runs so removed and added lines are paired in two columns. */
export function sideBySide(lines: DiffLine[]): SideRow[] {
  const rows: SideRow[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (line === undefined) break;
    if (line.kind === "equal") {
      rows.push({ base: line, current: line });
      index += 1;
      continue;
    }
    const removed: DiffLine[] = [];
    const added: DiffLine[] = [];
    while (index < lines.length) {
      const next = lines[index];
      if (next === undefined || next.kind === "equal") break;
      if (next.kind === "removed") removed.push(next);
      else added.push(next);
      index += 1;
    }
    const count = Math.max(removed.length, added.length);
    for (let i = 0; i < count; i += 1) {
      const oldLine = removed[i];
      const newLine = added[i];
      rows.push({
        ...(oldLine === undefined ? {} : { base: oldLine }),
        ...(newLine === undefined ? {} : { current: newLine }),
      });
    }
  }
  return rows;
}
