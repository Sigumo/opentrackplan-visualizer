import { h, link, text, type HtmlChild } from "../html.js";

export interface StatCard {
  label: string;
  value: string | number;
  href?: string;
  note?: string;
}

export function statsGrid(cards: StatCard[]): HtmlChild {
  return h(
    "div",
    { class: "cards" },
    cards.map((card) => {
      const value = h("div", { class: "stat-value" }, text(card.value));
      const label = h("div", { class: "stat-label" }, text(card.label));
      const note = card.note === undefined ? null : h("div", { class: "small muted" }, text(card.note));
      return card.href === undefined
        ? h("div", { class: "card stat" }, value, label, note)
        : h(
            "div",
            { class: "card stat" },
            link(card.href, value, { class: "stat-link" }),
            link(card.href, label, { class: "stat-link" }),
            note,
          );
    }),
  );
}
