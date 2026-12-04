import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildSiteData, type SiteData } from "../../src/model/site.js";
import { loadDiagnostics, loadModel } from "../helpers.js";
import { loadViewerScript } from "../../src/render/load-viewer.js";
import { renderSite, serializeSiteData } from "../../src/render/index.js";
import { BASE_STYLES } from "../../src/render/styles.js";

const viewerScript = '/*viewer*/console.log("noop");';

function loadedData(model = loadModel()): SiteData {
  return buildSiteData({
    model,
    diagnostics: loadDiagnostics(),
    title: "Fixture & <site>",
    generator: "opentrackplan-visualizer test",
  });
}

function notLoadedData(): SiteData {
  return buildSiteData({
    model: null,
    diagnostics: loadDiagnostics(),
    title: "Fixture & <site>",
    generator: "opentrackplan-visualizer test",
    errors: [
      { title: "opentp generate json failed", message: "refused", stderr: "Invalid YAML at line 5" },
    ],
  });
}

const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("index.html renderer", () => {
  it("renders a self-contained loaded site", () => {
    const html = renderSite({ data: loadedData(), viewerScript });
    expect(html).toContain("<!doctype html>");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("<style>");
    expect(html).toContain(BASE_STYLES.trim().slice(0, 40));
    expect(html).toContain('<script id="otp-data" type="application/json">');
    expect(html).toContain(viewerScript);
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("width=device-width");
    expect(html).toContain("<noscript>");
    expect(html).toContain("Loading the plan viewer");
    expect(html).not.toMatch(/(?:src|href)=["']https?:/);
    expect(html).not.toContain("@import");
  });

  it("escapes the title and embeds JSON safely", () => {
    const html = renderSite({ data: loadedData(), viewerScript });
    expect(html).toContain("<title>Fixture &amp; &lt;site&gt;</title>");
    const dataScript = /<script id="otp-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
    expect(dataScript).not.toBeNull();
    const raw = dataScript?.[1] ?? "";
    expect(raw).not.toContain("<");
    expect(raw).not.toContain(">");
    expect(JSON.parse(raw) as unknown).toMatchObject({ kind: "loaded", title: "Fixture & <site>" });
  });

  it("cannot be escaped by a </script> in plan data", () => {
    const model = structuredClone(loadModel());
    model.info.title = "</script><script>alert(1)</script>";
    model.events[0]!.key = "</script><script>alert(2)</script>";
    const data = loadedData(model);
    data.title = model.info.title;
    const html = renderSite({ data, viewerScript });
    expect(html).not.toContain("</script><script>alert");
    expect(html).toContain("&lt;/script&gt;");
    expect((html.match(/<script/g) ?? []).length).toBe(2);
  });

  it("renders the not-loaded state as static HTML with stderr and diagnostics", () => {
    const html = renderSite({ data: notLoadedData(), viewerScript });
    expect(html).toContain("Plan not loaded");
    expect(html).toContain("Invalid YAML at line 5");
    expect(html).toContain("Key mismatch");
    expect(html).toContain("Show stderr from the subprocess");
    expect(html).toContain("1 error(s), 1 warning(s)");
  });

  it("is deterministic", () => {
    const data = loadedData();
    const first = renderSite({ data, viewerScript });
    const second = renderSite({ data: structuredClone(data), viewerScript });
    expect(second).toBe(first);
  });

  it("falls back to a default title", () => {
    const data = loadedData();
    data.title = "  ";
    const html = renderSite({ data, viewerScript });
    expect(html).toContain("<title>OpenTrackPlan Visualizer</title>");
  });

  it("uses an explicit styles override", () => {
    const html = renderSite({ data: loadedData(), viewerScript, styles: "body{color:red}" });
    expect(html).toContain("<style>body{color:red}</style>");
  });

  it("serializes site data that round-trips", () => {
    const data = loadedData();
    const json = serializeSiteData(data);
    expect(json).not.toContain("<");
    expect(JSON.parse(json) as unknown).toEqual(data);
  });
});

describe("viewer bundle loading", () => {
  it("loads the real bundle built by the test setup", () => {
    const script = loadViewerScript();
    expect(script.length).toBeGreaterThan(1000);
    expect(script).not.toContain("</script");
    const html = renderSite({ data: loadedData(), viewerScript: script });
    expect(html).toContain("<script>");
    expect(html).not.toMatch(/(?:src|href)=["']https?:/);
  });

  it("loads an explicit bundle path", () => {
    const dir = mkdtempSync(join(tmpdir(), "otp-viewer-"));
    tempDirs.push(dir);
    const file = join(dir, "viewer.js");
    writeFileSync(file, "console.log('custom')", "utf8");
    expect(loadViewerScript(file)).toBe("console.log('custom')");
  });

  it("rejects an empty explicit bundle", () => {
    const dir = mkdtempSync(join(tmpdir(), "otp-viewer-"));
    tempDirs.push(dir);
    const file = join(dir, "viewer.js");
    writeFileSync(file, "  ", "utf8");
    expect(() => loadViewerScript(file)).toThrow(/empty/);
  });
});
