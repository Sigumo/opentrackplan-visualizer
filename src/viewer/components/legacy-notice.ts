import type { SiteData } from "../../model/site.js";
import { h, text, type HtmlChild } from "../html.js";

/** A consistent explanation for views affected by the reduced 2026-01 export. */
export function legacyNotice(data: SiteData, message: string): HtmlChild {
  if (data.kind !== "loaded" || !data.legacy) return null;
  return h(
    "div",
    { class: "notice notice--info" },
    h("p", null, text(message)),
  );
}
