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
// The same picture in the normal look, in a card beside the words (owner decision 2026-10-31): mounted
// while the mode is off, taken away the moment it comes on (setupAscii then mounts its own), and back
// when it goes off again.
const root = document.documentElement, slot = document.getElementById("hero-scene");
let offCard: (() => void) | null = null;
const syncCard = (): void => {
  const want = !!scene && !!slot && !root.classList.contains("ascii");
  if (want && !offCard) offCard = mountHero({ mode: "card", host: slot }, scene(), hero!.dataset.hero!, matchMedia("(prefers-reduced-motion: reduce)").matches);
  else if (!want && offCard) { offCard(); offCard = null; }
};
new MutationObserver(syncCard).observe(root, { attributes: true, attributeFilter: ["class"] });
syncCard();
// The drawings: pointing at a box, tapping or focusing it shows its details under the drawing.
mountNodePanels();
// A greeting for whoever opens the console, with the commit this image was built from.
sayHello({ repo: "work-mockups", buildInfo: "/work/build.json" });
