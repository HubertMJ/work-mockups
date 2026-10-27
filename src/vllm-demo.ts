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

document.documentElement.classList.add("js");
setupThemeToggle();
setupAscii("", { cell: CELL, background: false, grid: ".vd-about .wd-figure", extras: mountBoxes });
setupAbout();
// The About drawer's drawing: a box's details under it, as on the other pages.
mountNodePanels();
// A greeting for whoever opens the console, with the commit this image was built from.
sayHello({ repo: "work-mockups", buildInfo: "/work/build.json" });
const root = document.getElementById("vdemo");
if (root) mountDemo(root);
