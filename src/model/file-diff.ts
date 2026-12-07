/** File-level git diff shown by `--compare` (ADR-013). No model/YAML semantics are involved. */

export type FileChangeStatus = "added" | "modified" | "deleted" | "renamed";

export interface FileDiff {
  status: FileChangeStatus;
  /** Current path relative to the plan root (old path for a deletion). */
  path: string;
  /** Previous plan-relative path for a rename. */
  oldPath?: string;
  /** Literal unified git patch, including git headers and @@ hunks. */
  patch: string;
}

export interface FileDiffCounts {
  added: number;
  modified: number;
  deleted: number;
  renamed: number;
}

export interface CompareSiteData {
  branch: string;
  headCommit: string;
  /** Merge-base of HEAD and <branch>; the left side of the file diff. */
  baseCommit: string;
  files: FileDiff[];
}

export function summarizeFileDiff(files: FileDiff[]): FileDiffCounts {
  const counts: FileDiffCounts = { added: 0, modified: 0, deleted: 0, renamed: 0 };
  for (const file of files) counts[file.status] += 1;
  return counts;
}
