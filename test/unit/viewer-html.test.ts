import { describe, expect, it } from "vitest";
import {
  badge,
  code,
  dataTable,
  definitions,
  escapeHtml,
  h,
  html,
  joinHtml,
  link,
  text,
} from "../../src/viewer/html.js";

describe("viewer HTML builder", () => {
  it("escapes dynamic text by default", () => {
    const node = h("p", null, `<script>alert("x")</script>`, 3, true);
    expect(node.toString()).toBe('<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;3</p>');
  });

  it("escapes attribute values and omits false/null attributes", () => {
    const node = h("a", { href: 'x" onclick="evil', hidden: false, "data-ok": true }, text("x"));
    expect(node.toString()).toBe('<a href="x&quot; onclick=&quot;evil" data-ok>x</a>');
  });

  it("rejects invalid tag and attribute names", () => {
    expect(() => h("script>alert(1)</script", null)).toThrow(/invalid HTML tag/);
    expect(() => h("p", { "x onload": "1" })).toThrow(/invalid HTML attribute/);
  });

  it("supports void elements and rejects children on them", () => {
    expect(h("input", { type: "search" }).toString()).toBe('<input type="search">');
    expect(() => h("br", null, text("x"))).toThrow(/void element/);
  });

  it("flattens nested arrays", () => {
    const node = html([text("a"), [h("b", null, text("b")), [text("c")]]]);
    expect(node.toString()).toBe("a<b>b</b>c");
  });

  it("joins safe fragments", () => {
    expect(joinHtml([text("a"), text("b")], "|").toString()).toBe("a|b");
  });

  it("renders accessible tables, definitions, badges and code", () => {
    const table = dataTable({
      caption: "Cap",
      headers: ["A", "B"],
      rows: [[text("1"), code("x")]],
    }).toString();
    expect(table).toContain("<caption>Cap</caption>");
    expect(table).toContain('<th scope="col">A</th>');
    expect(table).toContain("<tr><td>1</td><td><code>x</code></td></tr>");
    expect(table).not.toContain("<td><td");

    expect(definitions([["Term", text("Value")]]).toString()).toContain("<dt>Term</dt><dd>Value</dd>");
    expect(badge("active", "ok").toString()).toBe('<span class="badge badge--ok">active</span>');
  });

  it("escapes text helper input, including ampersands", () => {
    expect(escapeHtml("a&b<c>d'e\"f")).toBe("a&amp;b&lt;c&gt;d&#39;e&quot;f");
    expect(text("<b>").toString()).toBe("&lt;b&gt;");
    expect(link("#/x?a=1&b=2", text("x")).toString()).toContain("href=\"#/x?a=1&amp;b=2\"");
  });
});
