// ASCII mode's frames for the mock-up (src/tui/vllm.css): the app builds its panels, tiles, cards,
// charts and dialogs as it goes (a tab on first show, a card on every change of its deployment, a
// dialog when asked), so the frames come and go with them rather than once at mount, as the
// description pages' do. A box's heading becomes its frame's title and steps back for screen readers
// only. Everything is taken away again with the mode.

import { frame } from "../../ascii/tui";

/** The boxes framed: the mock-up's panels and everything that stands in them as a box of its own. */
export const BOXES = ".vd-panel, .vd-tile, .vd-card, .vd-chart, .vd-tilestat, .vd-dl__item, .vd-conflict__item, .vd-dialog";

/** The heading a box's frame takes as its title, if it has one of its own. */
const heading = (el: HTMLElement): HTMLElement | null =>
  el.querySelector<HTMLElement>(":scope.vd-dialog .vd-dialog__title, :scope.vd-panel > h3.vd-h, :scope.vd-tile .vd-tile__name");

export function mountBoxes(): () => void {
  const framed = new Map<HTMLElement, () => void>();
  const titled = new Set<HTMLElement>();
  const add = (el: HTMLElement): void => {
    if (framed.has(el)) return;
    const head = heading(el);
    if (head && !el.dataset.title) {
      el.dataset.title = (head.textContent ?? "").trim().toLowerCase();
      head.classList.add("vd-boxed-h");
      titled.add(el);
    }
    framed.set(el, frame(el));
  };
  const scan = (root: Element): void => {
    if (root instanceof HTMLElement && root.matches(BOXES)) add(root);
    for (const el of root.querySelectorAll<HTMLElement>(BOXES)) add(el);
  };
  scan(document.body);
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      // A box whose own children were replaced lost its frame with them: drawn again.
      const box = r.target instanceof HTMLElement ? r.target : null;
      if (box && framed.has(box) && !box.querySelector(":scope > .box__frame")) {
        framed.get(box)?.();
        framed.delete(box);
        add(box);
      }
      for (const n of r.addedNodes) if (n instanceof Element) scan(n);
    }
    // Boxes gone from the page (a card redrawn, a dialog closed) let go of their frames.
    for (const [el, off] of framed) if (!el.isConnected) { off(); framed.delete(el); titled.delete(el); }
  });
  mo.observe(document.body, { childList: true, subtree: true });
  // A drawing in a dialog was laid out while the dialog was shut, at no width: when its figure gets
  // its width, the drawing is told its SVG changed (a mutation the module watches), so it is laid
  // out again to the columns it has.
  const ro = new ResizeObserver((es) => {
    for (const e of es) for (const svg of e.target.querySelectorAll("svg")) { svg.toggleAttribute("data-on"); svg.toggleAttribute("data-on"); }
  });
  for (const fig of document.querySelectorAll(".vd-dialog .wd-figure")) ro.observe(fig);
  return () => {
    ro.disconnect();
    mo.disconnect();
    for (const off of framed.values()) off();
    framed.clear();
    for (const el of titled) {
      delete el.dataset.title;
      heading(el)?.classList.remove("vd-boxed-h");
    }
    titled.clear();
  };
}
