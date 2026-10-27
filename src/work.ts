// The /work/ description pages (real systems, written up for this site, no real code): the theme switch and the hidden
// ASCII mode, as on every page. ASCII mode here is the TUI on one character grid (src/tui/work.css): the
// title set large, no banner, a frame round the note, every terminal, figure and pipeline step.

import { setupAscii } from "./ascii";
import { CELL } from "./ascii/tui";
import { sayHello } from "./console-hello";
import { mountNodePanels } from "./node-panel";
import { setupThemeToggle } from "./lib/theme-toggle";

document.documentElement.classList.add("js");
setupThemeToggle();
setupAscii("", { cell: CELL, background: false, grid: ".work-note, .term, .wd-figure, .pipeline li" });
// The drawings: pointing at a box, tapping or focusing it shows its details under the drawing.
mountNodePanels();
// A greeting for whoever opens the console, with the commit this image was built from.
sayHello({ repo: "work-mockups", buildInfo: "/work/build.json" });
