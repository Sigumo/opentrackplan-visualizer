import type { FieldRef } from "../../model/index.js";
import { h, link, text, type HtmlChild } from "../html.js";
import { tr } from "../i18n.js";
import { hrefCatalogField, hrefEvent, hrefTarget } from "../router.js";

/** Renders one index reference to a field definition or an event field. */
export function fieldRefLink(ref: FieldRef): HtmlChild {
  if (ref.kind === "catalog") {
    return link(hrefCatalogField(ref.name), h("code", null, text(ref.name)));
  }
  if (ref.kind === "target") {
    const label = ref.target === "all" ? "all" : ref.target ?? "";
    return h(
      "span",
      null,
      h("code", null, text(ref.name)),
      text(tr(" in ")),
      link(hrefTarget(label), text(label)),
    );
  }
  return h(
    "span",
    null,
    h("code", null, text(ref.name)),
    text(tr(" in event ")),
    link(hrefEvent(ref.eventKey ?? ""), h("code", null, text(ref.eventKey ?? ""))),
  );
}

export function fieldRefList(refs: FieldRef[]): HtmlChild {
  if (refs.length === 0) return h("span", { class: "muted" }, text("—"));
  return h(
    "ul",
    { class: "ref-list" },
    refs.map((ref) => h("li", null, fieldRefLink(ref))),
  );
}
