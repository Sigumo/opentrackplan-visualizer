/**
 * A tiny, strict HTML string builder for the viewer.
 *
 * Dynamic strings are escaped by default; only `SafeHtml` values produced by this module are
 * inserted as markup. This keeps plan data (which is untrusted input) from becoming markup and
 * lets every view be rendered to a string in tests without a DOM.
 */

export class SafeHtml {
  constructor(readonly value: string) {}

  toString(): string {
    return this.value;
  }
}

export type HtmlChild = SafeHtml | string | number | boolean | null | undefined;
export type HtmlInput = HtmlChild | HtmlInput[];

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
}

/** Escaped text as markup. */
export function text(value: unknown): SafeHtml {
  if (value === null || value === undefined) return new SafeHtml("");
  return new SafeHtml(escapeHtml(String(value)));
}

function childHtml(child: HtmlChild): string {
  if (child instanceof SafeHtml) return child.value;
  if (child === null || child === undefined || child === false || child === true) return "";
  return escapeHtml(String(child));
}

function childrenHtml(children: HtmlChild[]): string {
  let out = "";
  for (const child of children) out += childHtml(child);
  return out;
}

const VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

export type AttrValue = string | number | boolean | null | undefined;

export type Attrs = Record<string, AttrValue>;

function renderAttrs(attrs: Attrs | undefined): string {
  if (attrs === undefined) return "";
  let out = "";
  for (const [name, value] of Object.entries(attrs)) {
    if (!/^[A-Za-z_:][A-Za-z0-9_.:-]*$/.test(name)) {
      throw new Error(`invalid HTML attribute name: ${name}`);
    }
    if (value === null || value === undefined || value === false) continue;
    if (value === true) {
      out += ` ${name}`;
      continue;
    }
    out += ` ${name}="${escapeHtml(String(value))}"`;
  }
  return out;
}

/** Builds an element. Strings and numbers in children are escaped, not treated as markup. */
function flatten(inputs: HtmlInput[], out: HtmlChild[]): void {
  for (const input of inputs) {
    if (Array.isArray(input)) flatten(input, out);
    else out.push(input);
  }
}

/** Builds an element. Strings and numbers in children are escaped, not treated as markup. */
export function h(tag: string, attrs: Attrs | null = null, ...children: HtmlInput[]): SafeHtml {
  if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(tag)) throw new Error(`invalid HTML tag: ${tag}`);
  const flat: HtmlChild[] = [];
  flatten(children, flat);
  const open = `<${tag}${renderAttrs(attrs ?? undefined)}>`;
  if (VOID_ELEMENTS.has(tag)) {
    if (flat.some((child) => childHtml(child) !== "")) {
      throw new Error(`void element <${tag}> cannot have children`);
    }
    return new SafeHtml(open);
  }
  return new SafeHtml(`${open}${childrenHtml(flat)}</${tag}>`);
}

/** Concatenates already-safe markup (nested arrays are supported). */
export function html(parts: HtmlInput[]): SafeHtml {
  const flat: HtmlChild[] = [];
  flatten(parts, flat);
  return new SafeHtml(childrenHtml(flat));
}

export function joinHtml(parts: SafeHtml[], separator = ""): SafeHtml {
  return new SafeHtml(parts.map((part) => part.value).join(separator));
}

/** A link; href is escaped like any other attribute. */
export function link(href: string, label: HtmlChild, attrs: Attrs = {}): SafeHtml {
  return h("a", { href, ...attrs }, label);
}

export function code(value: unknown): SafeHtml {
  return h("code", null, text(value));
}

export function badge(label: string, tone = "neutral"): SafeHtml {
  return h("span", { class: `badge badge--${tone}` }, text(label));
}

export interface TableOptions {
  caption?: string;
  headers: HtmlChild[];
  rows: HtmlChild[][];
  className?: string;
}

/** An accessible table wrapped in a horizontal scroll container. */
export function dataTable(options: TableOptions): SafeHtml {
  const head = h(
    "thead",
    null,
    h("tr", null, options.headers.map((header) => h("th", { scope: "col" }, header))),
  );
  const body = h(
    "tbody",
    null,
    options.rows.map((row) => h("tr", null, row.map((cell) => h("td", null, cell)))),
  );
  return h(
    "div",
    { class: "table-wrap" },
    h(
      "table",
      { class: options.className ?? "data-table" },
      options.caption === undefined ? null : h("caption", null, text(options.caption)),
      head,
      body,
    ),
  );
}

/** Definition list from [term, description] pairs. */
export function definitions(entries: Array<[HtmlChild, HtmlChild]>): SafeHtml {
  return h(
    "dl",
    { class: "definitions" },
    entries.map(([term, description]) => [h("dt", null, term), h("dd", null, description)]),
  );
}

export function section(title: HtmlChild, ...children: HtmlInput[]): SafeHtml {
  return h("section", { class: "panel" }, h("h2", null, title), children);
}

export function pageHeader(title: HtmlChild, subtitle?: HtmlChild): SafeHtml {
  return h(
    "header",
    { class: "page-header" },
    h("h1", null, title),
    subtitle === undefined ? null : h("p", { class: "lead" }, subtitle),
  );
}

export function emptyState(message: string, action?: SafeHtml): SafeHtml {
  return h("div", { class: "empty" }, h("p", null, text(message)), action);
}

export function details(summary: HtmlChild, content: HtmlChild, open = false): SafeHtml {
  return h("details", open ? { open: true } : null, h("summary", null, summary), content);
}

export function externalNote(): SafeHtml {
  return h(
    "p",
    { class: "muted small" },
    "This page is self-contained and works offline: no CDN, no network requests.",
  );
}
