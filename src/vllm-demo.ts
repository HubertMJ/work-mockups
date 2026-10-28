// The vLLM manager mock-up (/work/vllm/): a full-page app that runs entirely in the browser on
// made-up data, with the slim bar's About drawer. The theme switch and ASCII mode as on every page
// (this page has no switch button and no banner, so both stay quiet unless asked). ASCII mode here is
// the TUI on one character grid (src/tui/vllm.css), the app's boxes framed as they come and go.

import { setupAscii } from "./ascii";
import { CELL } from "./ascii/tui";
import { sayHello } from "./console-hello";
import { mountNodePanels } from "./node-panel";
import { setupThemeToggle } from "./lib/theme-toggle";
import { setupAbout } from "./vllm/demo/about";
import { mountDemo } from "./vllm/demo/app";
import { mountBoxes } from "./vllm/demo/boxes";
import { mountHero } from "./hero/base";
import { vllmScene } from "./hero/vllm";

document.documentElement.classList.add("js");
setupThemeToggle();
// The app first, so the mode's hero finds the app's top to stand in.
const root = document.getElementById("vdemo");
if (root) mountDemo(root);
// In ASCII mode, the app's boxes framed as they come, and the hero in its top right: the four GPUs.
setupAscii("", {
  cell: CELL, background: false, grid: ".vd-about .wd-figure",
  extras: (still) => {
    const boxes = mountBoxes();
    const panels = root?.querySelector(":scope > .vd-panels");
    const hero = root && panels ? mountHero({ mode: "app", host: root, before: panels }, vllmScene(), "vllm", still) : () => {};
    return () => { hero(); boxes(); };
  },
});
setupAbout();
// The About drawer's drawing: a box's details under it, as on the other pages.
mountNodePanels();
// A greeting for whoever opens the console, with the commit this image was built from.
sayHello({ repo: "work-mockups", buildInfo: "/work/build.json" });
