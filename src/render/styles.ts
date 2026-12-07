/** Inlined styles for the generated site. No @import, no external fonts, no url() requests. */
export const BASE_STYLES = `
:root {
  color-scheme: light dark;
  --bg: #f6f7f9;
  --surface: #ffffff;
  --text: #171b21;
  --muted: #55606c;
  --border: #d5dbe3;
  --accent: #0b5cad;
  --accent-contrast: #ffffff;
  --focus: #b54708;
  --code-bg: #eef1f5;
  --table-head: #eef1f5;
  --hover: #f1f4f8;
  --input-bg: #ffffff;
  --badge-neutral-bg: #e9edf2;
  --badge-neutral-text: #344054;
  --badge-ok-bg: #e3f5e9;
  --badge-ok-text: #08643a;
  --badge-warning-bg: #fff3d6;
  --badge-warning-text: #7a4a00;
  --badge-error-bg: #fde8e7;
  --badge-error-text: #9d2118;
  --badge-info-bg: #e5f0fb;
  --badge-info-text: #0b4f8a;
  --notice-info-bg: #eef5fd;
  --notice-info-border: #b9d3ef;
  --notice-warning-bg: #fff8e6;
  --notice-warning-border: #e8cf8a;
  --notice-error-bg: #fdf0ef;
  --notice-error-border: #efb4ae;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #11151a;
    --surface: #1a2028;
    --text: #e8edf3;
    --muted: #a7b2bf;
    --border: #33404d;
    --accent: #7db8f5;
    --accent-contrast: #07131f;
    --focus: #ffb86b;
    --code-bg: #232b35;
    --table-head: #232b35;
    --hover: #202833;
    --input-bg: #151b22;
    --badge-neutral-bg: #2b3541;
    --badge-neutral-text: #d6dee7;
    --badge-ok-bg: #123a27;
    --badge-ok-text: #9fe3b8;
    --badge-warning-bg: #3d2f10;
    --badge-warning-text: #f5cf86;
    --badge-error-bg: #431b19;
    --badge-error-text: #f4a9a2;
    --badge-info-bg: #132d46;
    --badge-info-text: #a8cff2;
    --notice-info-bg: #142433;
    --notice-info-border: #2f5273;
    --notice-warning-bg: #2f2712;
    --notice-warning-border: #6b5724;
    --notice-error-bg: #331917;
    --notice-error-border: #72332e;
  }
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  line-height: 1.5;
  font-size: 16px;
}
a { color: var(--accent); text-underline-offset: 0.15em; }
a:hover { text-decoration-thickness: 0.12em; }
:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
.skip-link {
  position: absolute;
  left: -999px;
  top: 0.5rem;
  z-index: 10;
  padding: 0.6rem 0.9rem;
  background: var(--surface);
  color: var(--text);
  border: 2px solid var(--focus);
  border-radius: 0.4rem;
}
.skip-link:focus { left: 0.75rem; }
.layout { max-width: 76rem; margin: 0 auto; padding: 0 1rem 3rem; }
.site-header {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  justify-content: space-between;
  padding: 1.1rem 0;
  border-bottom: 1px solid var(--border);
}
.brand { display: flex; align-items: center; gap: 0.6rem; min-width: 0; }
.brand-mark {
  background: var(--accent);
  color: var(--accent-contrast);
  border-radius: 0.4rem;
  padding: 0.12rem 0.42rem;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.06em;
}
.brand-title { font-weight: 700; overflow-wrap: anywhere; }
.header-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0.9rem; }
.locale-switch { display: flex; align-items: center; gap: 0.35rem; }
.locale-switch select {
  font: inherit;
  font-size: 0.85rem;
  padding: 0.28rem 0.4rem;
  border: 1px solid var(--border);
  border-radius: 0.35rem;
  background: var(--input-bg);
  color: var(--text);
}
nav ul { display: flex; flex-wrap: wrap; gap: 0.2rem; list-style: none; margin: 0; padding: 0; }
nav a {
  display: block;
  padding: 0.32rem 0.58rem;
  border-radius: 0.4rem;
  color: var(--text);
  text-decoration: none;
  font-size: 0.92rem;
}
nav a:hover { background: var(--hover); }
nav a[aria-current="page"] { background: var(--accent); color: var(--accent-contrast); }
main { padding-top: 1.4rem; }
main:focus { outline: none; }
.page-header { margin-bottom: 0.75rem; }
h1 { font-size: clamp(1.55rem, 3vw, 2.1rem); line-height: 1.2; margin: 0.2rem 0 0.5rem; overflow-wrap: anywhere; }
h2 { font-size: 1.22rem; line-height: 1.25; margin: 0 0 0.7rem; }
h3 { font-size: 1.03rem; margin: 0.8rem 0 0.45rem; }
.lead { font-size: 1.04rem; color: var(--muted); max-width: 78ch; }
.muted { color: var(--muted); }
.small { font-size: 0.86rem; }
code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  font-size: 0.9em;
  background: var(--code-bg);
  border-radius: 0.25rem;
  padding: 0.08em 0.3em;
  overflow-wrap: anywhere;
}
pre.output {
  background: var(--code-bg);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 0.75rem;
  overflow: auto;
  max-height: 32rem;
  font-size: 0.84rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.meta-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.45rem 0 1rem; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.75rem; margin: 1rem 0 1.4rem; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: 0.6rem; padding: 1rem; }
.card h3 { margin-top: 0; }
.stat { display: flex; flex-direction: column; gap: 0.12rem; }
.stat-value { font-size: 1.75rem; font-weight: 700; line-height: 1.15; }
.stat-label { font-weight: 650; }
.stat-link { color: inherit; text-decoration: none; }
.stat-link:hover { text-decoration: underline; }
.panel { background: var(--surface); border: 1px solid var(--border); border-radius: 0.6rem; padding: 1.05rem; margin: 1.2rem 0; }
.panel > h2:first-child { margin-top: 0; }
.badge {
  display: inline-block;
  border-radius: 999px;
  padding: 0.06rem 0.52rem;
  font-size: 0.76rem;
  font-weight: 650;
  border: 1px solid transparent;
  white-space: nowrap;
}
.badge--neutral { background: var(--badge-neutral-bg); color: var(--badge-neutral-text); }
.badge--ok { background: var(--badge-ok-bg); color: var(--badge-ok-text); }
.badge--warning { background: var(--badge-warning-bg); color: var(--badge-warning-text); }
.badge--error { background: var(--badge-error-bg); color: var(--badge-error-text); }
.badge--info { background: var(--badge-info-bg); color: var(--badge-info-text); }
.diff-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; margin: 0.75rem 0; }
.diff-toolbar button { font: inherit; padding: 0.35rem 0.6rem; border: 1px solid var(--border); border-radius: 0.35rem; background: var(--surface); color: var(--text); cursor: pointer; }
.diff-toolbar button[aria-pressed="true"] { background: var(--badge-info-bg); color: var(--badge-info-text); }
.diff-entry { margin: 1rem 0; border: 1px solid var(--border); border-radius: 0.4rem; overflow: hidden; background: var(--surface); }
.diff-entry__header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; padding: 0.6rem 0.75rem; border-bottom: 1px solid var(--border); background: var(--table-head); }
.diff-entry__header h3 { margin: 0; font-size: 0.95rem; overflow-wrap: anywhere; }
.diff-block { overflow: auto; }
.diff-pane--unified { padding: 0.35rem 0; }
.diff-line { display: flex; gap: 0.5rem; padding: 0 0.7rem; white-space: pre; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.8rem; line-height: 1.45; }
.diff-line code { white-space: pre; }
.diff-line--added { background: var(--badge-ok-bg); color: var(--badge-ok-text); }
.diff-line--removed { background: var(--badge-error-bg); color: var(--badge-error-text); }
.diff-line--equal { color: var(--text); }
.diff-sign { width: 0.8rem; flex: none; text-align: center; user-select: none; }
.diff-side { border-collapse: collapse; width: 100%; table-layout: fixed; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.8rem; }
.diff-side th { text-align: left; padding: 0.3rem 0.5rem; background: var(--table-head); border-bottom: 1px solid var(--border); }
.diff-side td { vertical-align: top; padding: 0.05rem 0.5rem; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; white-space: pre-wrap; }
.diff-cell--added { background: var(--badge-ok-bg); color: var(--badge-ok-text); }
.diff-cell--removed { background: var(--badge-error-bg); color: var(--badge-error-text); }
.diff-cell--empty { background: var(--bg); }
@media (max-width: 40rem) { .diff-side { font-size: 0.7rem; } }
.notice { border: 1px solid; border-radius: 0.5rem; padding: 0.8rem 1rem; margin: 1rem 0; }
.notice p:first-child { margin-top: 0; }
.notice p:last-child { margin-bottom: 0; }
.notice--info { background: var(--notice-info-bg); border-color: var(--notice-info-border); }
.notice--warning { background: var(--notice-warning-bg); border-color: var(--notice-warning-border); }
.notice--error { background: var(--notice-error-bg); border-color: var(--notice-error-border); }
.table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 0.5rem; }
table.data-table { width: 100%; border-collapse: collapse; background: var(--surface); font-size: 0.9rem; }
caption { text-align: left; font-weight: 650; padding: 0.6rem 0.75rem; color: var(--muted); }
th, td { padding: 0.48rem 0.62rem; border-bottom: 1px solid var(--border); vertical-align: top; text-align: left; }
th { background: var(--table-head); font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.03em; }
tbody tr:last-child td { border-bottom: 0; }
tbody tr:hover { background: var(--hover); }
.field-table td { overflow-wrap: anywhere; }
.inline-list { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.2rem 0.5rem; }
.ref-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.25rem; }
.constraint-list { margin: 0.5rem 0; padding-left: 1.2rem; }
.definitions { display: grid; grid-template-columns: minmax(7rem, max-content) 1fr; gap: 0.35rem 1rem; }
.definitions dt { font-weight: 650; }
.definitions dd { margin: 0; }
.filter-form {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-end;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 0.6rem;
  padding: 0.9rem;
  margin: 1rem 0;
}
.field { display: flex; flex-direction: column; gap: 0.22rem; font-size: 0.84rem; font-weight: 650; }
.field input, .field select {
  font: inherit;
  font-weight: 400;
  padding: 0.4rem 0.5rem;
  border: 1px solid var(--border);
  border-radius: 0.35rem;
  background: var(--input-bg);
  color: var(--text);
}
.field--grow { flex: 1 1 18rem; }
.filter-actions { display: flex; gap: 0.6rem; align-items: center; }
button {
  font: inherit;
  padding: 0.42rem 0.8rem;
  border-radius: 0.35rem;
  border: 1px solid var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
  cursor: pointer;
}
button:hover { filter: brightness(1.08); }
.empty { border: 1px dashed var(--border); border-radius: 0.6rem; padding: 1.4rem; text-align: center; color: var(--muted); }
.target-block { border-top: 1px solid var(--border); padding-top: 0.7rem; margin-top: 0.9rem; }
.target-block:first-of-type { border-top: 0; margin-top: 0; }
.problem-groups { display: flex; flex-direction: column; gap: 0.9rem; }
.problem-group { border: 1px solid var(--border); border-radius: 0.5rem; padding: 0.7rem; background: var(--surface); }
.problem-group__header { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-bottom: 0.45rem; }
.problem-group__header h3 { margin: 0; }
details { border: 1px solid var(--border); border-radius: 0.4rem; padding: 0.5rem 0.7rem; margin: 0.5rem 0; background: var(--surface); }
summary { cursor: pointer; font-weight: 650; }
details[open] > summary { margin-bottom: 0.45rem; }
.site-footer { margin-top: 2.8rem; border-top: 1px solid var(--border); padding-top: 0.9rem; color: var(--muted); font-size: 0.85rem; }
.fatal { padding: 2rem; color: var(--badge-error-text); }
@media (max-width: 40rem) {
  .site-header { align-items: flex-start; }
  .header-tools { width: 100%; justify-content: space-between; }
  nav ul { gap: 0.1rem; }
  .definitions { grid-template-columns: 1fr; }
  .definitions dd { margin-bottom: 0.4rem; }
}
@media print {
  body { background: #fff; color: #000; }
  nav, .skip-link, .filter-form, .site-footer { display: none; }
  .panel, .card, table, details { break-inside: avoid; }
  a { color: #000; }
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  * { transition: none !important; animation: none !important; }
}
`;
