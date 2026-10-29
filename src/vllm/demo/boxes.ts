// ASCII mode's frames on the vLLM page (src/tui/vllm.css): the window the mock-up sits in, a box on
// the page's column with the app inside it as it is with the mode off, and the About drawer, its
// heading the frame's title (stepping back for screen readers only). Both are there from the start,
// so they are framed once; everything is taken away again with the mode.

import { frame } from "../../ascii/tui";

/** The window's title, on its frame's top edge. */
export const WINDOW_TITLE = "mock-up";

export function mountBoxes(): () => void {
  const offs: (() => void)[] = [];
  const main = document.querySelector<HTMLElement>(".vd-main");
  if (main) {
    main.dataset.title = WINDOW_TITLE;
    offs.push(frame(main), () => { delete main.dataset.title; });
  }
  const about = document.getElementById("vd-about");
  const head = about?.querySelector<HTMLElement>(".vd-dialog__title");
  if (about && head) {
    about.dataset.title = (head.textContent ?? "").trim().toLowerCase();
    head.classList.add("vd-boxed-h");
    offs.push(frame(about), () => { delete about.dataset.title; head.classList.remove("vd-boxed-h"); });
  }
  // The drawing in the drawer was laid out while the drawer was shut, at no width: when its figure
  // gets its width, the drawing is told its SVG changed (a mutation the module watches), so it is
  // laid out again to the columns it has.
  const ro = new ResizeObserver((es) => {
    for (const e of es) for (const svg of e.target.querySelectorAll("svg")) { svg.toggleAttribute("data-on"); svg.toggleAttribute("data-on"); }
  });
  for (const fig of about?.querySelectorAll(".wd-figure") ?? []) ro.observe(fig);
  return () => {
    ro.disconnect();
    for (const off of offs) off();
  };
}
