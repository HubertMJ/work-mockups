// The /work/ description pages (real systems, written up for this site, no real code): the theme switch and the hidden
// ASCII mode, as on every page. ASCII mode here is the TUI on one character grid (src/tui/pages.css): the
// title set large, no banner, a frame round the note, every terminal, figure and pipeline step, and
// the page's system drawn beside the title.

import { setupAscii } from "./ascii";
import { CELL } from "./ascii/tui";
import { sayHello } from "./console-hello";
import { mountNodePanels } from "./node-panel";
import { setupThemeToggle } from "./lib/theme-toggle";
import { mountHero } from "./hero/base";
import { bridgeScene } from "./hero/bridge";
import { flotaScene } from "./hero/flota";
import { labsScene } from "./hero/labs";

document.documentElement.classList.add("js");
setupThemeToggle();
// The hero holds the page's system, drawn and moving, beside the title (src/hero).
const hero = document.querySelector<HTMLElement>(".work-hero[data-hero]");
const scenes = { bridge: bridgeScene, flota: flotaScene, labs: labsScene } as const;
const scene = hero ? scenes[hero.dataset.hero as keyof typeof scenes] : undefined;
const wrap = hero?.querySelector<HTMLElement>(":scope > .wrap");
setupAscii("", { cell: CELL, background: false, grid: ".work-note, .term, .wd-figure, .pipeline li", extras: scene && wrap ? (still) => mountHero({ mode: "hero", host: wrap }, scene(), hero!.dataset.hero!, still) : undefined });
// The drawings: pointing at a box, tapping or focusing it shows its details under the drawing.
mountNodePanels();
// A greeting for whoever opens the console, with the commit this image was built from.
sayHello({ repo: "work-mockups", buildInfo: "/work/build.json" });
