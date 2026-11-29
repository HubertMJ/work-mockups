// The vLLM manager mock-up (/work/vllm/): a full-page app that runs entirely in the browser on
// made-up data, with the slim bar's About drawer, and the theme switch. This page has no ASCII mode:
// the app is a tool with its own dense layout, which the character grid did not serve, so the mode is
// left out here (theme.ts keeps it off before first paint even when another page turned it on).

import { sayHello } from "./console-hello";
import { mountNodePanels } from "./node-panel";
import { setupThemeToggle } from "./lib/theme-toggle";
import { setupAbout } from "./vllm/demo/about";
import { mountDemo } from "./vllm/demo/app";

document.documentElement.classList.add("js");
setupThemeToggle();
setupAbout();
// The About drawer's drawing: a box's details under it, as on the other pages.
mountNodePanels();
// A greeting for whoever opens the console, with the commit this image was built from.
sayHello({ repo: "work-mockups", buildInfo: "/work/build.json" });
const root = document.getElementById("vdemo");
if (root) mountDemo(root);
