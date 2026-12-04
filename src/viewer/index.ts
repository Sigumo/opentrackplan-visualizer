import type { SiteData } from "../model/site.js";
import { startApp } from "./app.js";
import { initLocale, tr } from "./i18n.js";

function showFatal(message: string): void {
  const root = document.getElementById("app");
  if (root === null) return;
  root.textContent = message;
  root.className = "fatal";
}

function readData(): SiteData | null {
  const element = document.getElementById("otp-data");
  if (element === null) return null;
  try {
    const parsed = JSON.parse(element.textContent ?? "null") as unknown;
    if (typeof parsed !== "object" || parsed === null) return null;
    const kind = (parsed as { kind?: unknown }).kind;
    if (kind !== "loaded" && kind !== "not-loaded") return null;
    return parsed as SiteData;
  } catch {
    return null;
  }
}

initLocale();
const data = readData();
if (data === null) {
  showFatal(
    tr("This site is missing its embedded plan data. Regenerate it with opentrackplan-visualizer."),
  );
} else {
  try {
    startApp(data);
  } catch (error) {
    showFatal(
      tr("The visualizer could not render this plan: {message}", {
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}
