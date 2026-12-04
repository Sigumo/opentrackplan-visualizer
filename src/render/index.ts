/**
 * Generates the self-contained index.html: inline data, inline viewer bundle, inline styles.
 * No external CDN, no network requests at runtime (AGENTS.md §5, §7).
 */

import type { SiteData } from "../model/site.js";
import { BASE_STYLES } from "./styles.js";

export interface RenderSiteInput {
  data: SiteData;
  /** The IIFE bundle of src/viewer. */
  viewerScript: string;
  styles?: string;
}

const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data:",
  "font-src 'none'",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** JSON that cannot terminate the surrounding script element. */
export function serializeSiteData(data: SiteData): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function sanitizeScript(script: string): string {
  return script.replace(/<\/script/gi, "<\\/script");
}

function staticNotLoaded(data: Extract<SiteData, { kind: "not-loaded" }>): string {
  const errors = data.errors
    .map(
      (error) => `
      <section class="panel">
        <h2>${escapeHtml(error.title)}</h2>
        <p>${escapeHtml(error.message)}</p>
        ${
          error.stderr === undefined || error.stderr.trim() === ""
            ? '<p class="muted small">No stderr output.</p>'
            : `<details><summary>Show stderr from the subprocess</summary><pre class="output">${escapeHtml(error.stderr)}</pre></details>`
        }
      </section>`,
    )
    .join("");

  const diagnostics =
    data.diagnostics === null
      ? '<section class="panel"><h2>Validation diagnostics</h2><p class="muted">No validation report is available.</p></section>'
      : `
      <section class="panel">
        <h2>Validation diagnostics</h2>
        <p class="muted">${data.diagnostics.errors.length} error(s), ${data.diagnostics.warnings.length} warning(s) from opentp validate --json.</p>
        ${[...data.diagnostics.errors, ...data.diagnostics.warnings]
          .map(
            (entry) => `
          <div class="problem-group">
            <header class="problem-group__header">
              <span class="badge badge--${entry.severity === "error" ? "error" : "warning"}">${entry.severity === "error" ? "Error" : "Warning"}</span>
              <code>${escapeHtml(entry.event)}</code>
              ${entry.path === "" ? "" : `<code>${escapeHtml(entry.path)}</code>`}
            </header>
            <p>${escapeHtml(entry.message)}</p>
          </div>`,
          )
          .join("")}
      </section>`;

  return `
    <div class="view">
      <header class="page-header">
        <h1>Plan not loaded</h1>
        <p class="lead">The visualizer could not obtain a plan model to render.</p>
      </header>
      <div class="notice notice--error">
        <p>The site was still generated so the diagnostics and subprocess output below are available.</p>
        <p>Fix the plan or the opentp installation, then run the visualizer again.</p>
      </div>
      ${errors}
      ${diagnostics}
    </div>`;
}

export function renderSite(input: RenderSiteInput): string {
  const { data } = input;
  const title = data.title.trim() === "" ? "OpenTrackPlan Visualizer" : data.title;
  const styles = input.styles ?? BASE_STYLES;
  const viewer = sanitizeScript(input.viewerScript);
  const appContent =
    data.kind === "not-loaded"
      ? staticNotLoaded(data)
      : '<p class="muted boot">Loading the plan viewer…</p>';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}">
<meta name="generator" content="${escapeHtml(data.generator)}">
<meta name="description" content="Offline OpenTrackPlan tracking plan visualizer">
<title>${escapeHtml(title)}</title>
<style>${styles}</style>
</head>
<body>
<div id="app">${appContent}</div>
<noscript>
  <div class="layout">
    <p><strong>JavaScript is required for interactive navigation.</strong> The plan data is embedded in this file; enable JavaScript to browse the views.</p>
  </div>
</noscript>
<script id="otp-data" type="application/json">${serializeSiteData(data)}</script>
<script>${viewer}</script>
</body>
</html>
`;
}
