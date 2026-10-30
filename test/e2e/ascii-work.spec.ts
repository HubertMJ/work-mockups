import { expect, test, type Page } from "@playwright/test";
import { audit, scrollThrough, watch } from "./ascii-audit";

// The three /work/ pages in ASCII mode (src/tui, src/ascii/tui.ts): the TUI on one exact character
// grid, as the landing page has it. Layout: at phone and desktop widths nothing overflows sideways,
// the cell is 8 px, the measure and the figures are centred on one axis on whole cells, every box is a
// whole number of cells and its frame of box-drawing characters is exactly its box, and no text leaves
// its box; on the vLLM page the mock-up sits in such a box, a window as wide as the grid's figure (a whole screen's tool), and inside
// it the app is as it is with the mode off, tab by tab and dialog by dialog. Motion:
// packets ride the drawings and boxes flash, nothing moves off screen or in a hidden tab, reduced
// motion gives a still route, scrolling on a slow phone and on a desktop runs no long task, and the
// page never scrolls by itself. The mode: its three ways in, carried from page to page, and the normal
// look untouched without it.

const PHONES: [number, number][] = [[360, 780], [390, 844], [412, 915]];
const DESKTOPS: [number, number][] = [[1440, 900], [1920, 1080], [2560, 1440]];
const DESCRIBED = ".work-note, .term, .wd-figure, .pipeline li";
/** The vLLM page's boxes in the mode: the window round the app, the About drawer and its drawing. */
const FRAMED = ".vd-main, #vd-about, #vd-about .wd-figure";
const PAGES = [
  { path: "/work/bridge/", boxes: ["note", "the pipeline", "01", "02", "03", "04", "05", "06", "07", "08"], drawings: 1 },
  { path: "/work/flota/", boxes: ["note", "flota status", "one fleet", "the channel", "many fleets"], drawings: 2 },
];
const TABS = ["deployments", "playground", "analytics", "reservations", "downloads", "telemetry", "api"];

const cellPx = (page: Page) => page.evaluate(() => { const s = document.createElement("span"); s.textContent = "0".repeat(100); s.style.whiteSpace = "nowrap"; s.style.position = "absolute"; document.body.append(s); const w = s.getBoundingClientRect().width / 100; s.remove(); return Math.round(w * 100) / 100; });

/** Every box shown: its size, its frame's line widths and rows, and whether it is on whole cells. */
async function boxes(page: Page, sel: string) {
  return page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)].filter((b) => b.checkVisibility()).map((box) => {
    const b = box.getBoundingClientRect();
    const lines = (box.querySelector(":scope > .box__frame")?.textContent ?? "").split("\n");
    return { title: box.dataset.title ?? box.className, w: b.width, h: b.height, widths: [...new Set(lines.map((l) => [...l].length))], cols: Math.round(b.width / 8), rows: lines.length, boxRows: Math.round(b.height / 16) };
  }), sel);
}

/** Nothing wider than the viewport, the page not scrolling sideways. */
async function overflow(page: Page) {
  return page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    wide: [...document.querySelectorAll("body *")].filter((e) => {
      if (getComputedStyle(e).position === "fixed" || e.closest("dialog:not([open])")) return false;
      // Inside a box that scrolls sideways on purpose (the reservations' week on a phone), not the page.
      for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX) && p !== document.body && p !== document.documentElement) return false;
      return e.getBoundingClientRect().right > innerWidth + 1;
    }).map((e) => `${e.tagName}.${e.getAttribute("class")}`).slice(0, 5),
  }));
}

/** Straightness: every run of drawn text (the drawings, their layers, the frames, the popup) renders
 * at exactly the cell's advance per character, each drawing inside its figure, each frame as wide as
 * its box, and no text in a box leaves the box (where a part of the box scrolls or clips, only what
 * shows of it). */
async function straight(page: Page, sel: string) {
  return page.evaluate((sel) => {
    const cw = 8;
    const problems: string[] = [];
    const range = document.createRange();
    const runs = (root: Element): void => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.nodeValue ?? "";
        if (!text.trim() || text.includes("\n")) continue;
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        const chars = [...text].length;
        if (Math.abs(r.width / chars - cw) > 0.05) problems.push(`${root.className}: "${text.slice(0, 20)}" ${chars} chars ${r.width.toFixed(2)} px`);
      }
    };
    for (const el of document.querySelectorAll("pre.ascii-dg:not([hidden]), .ascii-dg-fx:not([hidden]), .box__frame, .ascii-tip:not([hidden])")) if (el.checkVisibility()) runs(el);
    for (const dg of document.querySelectorAll<HTMLElement>("pre.ascii-dg:not([hidden])")) {
      if (!dg.getClientRects().length) continue;
      const cols = [...(dg.textContent ?? "").split("\n")[0]].length;
      const d = dg.getBoundingClientRect();
      if (Math.abs(d.width - cols * cw) > 0.5) problems.push(`diagram ${cols} cols but ${d.width} px wide`);
      const figure = dg.closest("figure")!.getBoundingClientRect();
      if (d.left < figure.left + cw - 0.5 || d.right > figure.right - cw + 0.5) problems.push(`diagram ${d.left}..${d.right} outside its figure ${figure.left}..${figure.right}`);
    }
    for (const box of document.querySelectorAll<HTMLElement>(sel)) {
      if (!box.checkVisibility()) continue;
      const b = box.getBoundingClientRect();
      const frame = box.querySelector<HTMLElement>(":scope > .box__frame");
      if (!frame || Math.abs(frame.getBoundingClientRect().width - b.width) > 0.5 || Math.abs(frame.scrollWidth - Math.round(b.width)) > 1) problems.push(`frame of ${box.className} ${frame?.scrollWidth} px for a box ${b.width} px wide`);
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(".box__frame, .ascii-dg-pk, .ascii-dg-lit, .vd-boxed-h, svg") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!(n.nodeValue ?? "").trim() || !n.parentElement?.checkVisibility()) continue;
        // What clips the text between it and the box.
        let clip = { l: -1e9, r: 1e9, t: -1e9, b: 1e9 };
        for (let p: HTMLElement | null = n.parentElement; p && p !== box; p = p.parentElement) {
          if (getComputedStyle(p).overflowX === "visible" && getComputedStyle(p).overflowY === "visible") continue;
          const c = p.getBoundingClientRect();
          clip = { l: Math.max(clip.l, c.left), r: Math.min(clip.r, c.right), t: Math.max(clip.t, c.top), b: Math.min(clip.b, c.bottom) };
        }
        range.selectNodeContents(n);
        for (const q of range.getClientRects()) {
          const r = { l: Math.max(q.left, clip.l), r: Math.min(q.right, clip.r), t: Math.max(q.top, clip.t), b: Math.min(q.bottom, clip.b) };
          if (r.r - r.l < 1 || r.b - r.t < 1) continue;
          if (r.l < b.left + cw - 0.5 || r.r > b.right - cw + 0.5 || r.t < b.top - 0.5 || r.b > b.bottom + 0.5) problems.push(`"${(n.nodeValue ?? "").trim().slice(0, 24)}" ${Math.round(r.l)}..${Math.round(r.r)} leaves its box ${box.className} ${Math.round(b.left)}..${Math.round(b.right)}`);
        }
      }
    }
    return problems;
  }, sel);
}

/** Every box whole cells and rows, its frame exactly its box. */
function whole(list: Awaited<ReturnType<typeof boxes>>, at: string): void {
  for (const b of list) {
    expect(b.w % 8, `${at} ${b.title}: width ${b.w} on the cell`).toBeLessThan(0.01);
    expect(b.h % 16, `${at} ${b.title}: height ${b.h} on the row`).toBeLessThan(0.01);
    expect(b.widths, `${at} ${b.title}: frame line widths`).toEqual([b.cols]);
    expect(b.rows, `${at} ${b.title}: frame rows`).toBe(b.boxRows);
  }
}

async function checkDescribed(page: Page, sizes: [number, number][]) {
  for (const p of PAGES) {
    for (const [w, h] of sizes) {
      const at = `${p.path} ${w}x${h}`;
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${p.path}?ascii=1`);
      await expect(page.locator("pre.ascii-dg:not([hidden])")).toHaveCount(p.drawings);
      await expect(page.locator(".box__frame")).toHaveCount(p.boxes.length);
      await page.waitForTimeout(400);
      expect(await cellPx(page), `${at} cell`).toBe(8);
      const o = await overflow(page);
      expect(o.wide, `${at} overflowing`).toEqual([]);
      expect(o.scrollW, `${at} scrollWidth`).toBe(o.clientW);
      const list = await boxes(page, DESCRIBED);
      expect(list.map((b) => b.title)).toEqual(p.boxes);
      whole(list, at);
      // One column: the header, the hero, every figure and terminal share its left edge and none passes
      // its right; the header, the figures and the terminals are its whole width; the column and every
      // drawing centred within a cell of the viewport's axis; on whole cells.
      const axis = await page.evaluate(() => {
        const mid = (el: Element): number => { const b = el.getBoundingClientRect(); return (b.left + b.right) / 2; };
        const cs = getComputedStyle(document.documentElement);
        const edge = (s: string) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); return [s, b.left, b.right] as [string, number, number]; });
        return {
          axis: document.documentElement.clientWidth / 2,
          col: [Number(cs.getPropertyValue("--left")) * 8, (Number(cs.getPropertyValue("--left")) + Number(cs.getPropertyValue("--col"))) * 8],
          mids: [".site-header__inner", ".wd-figure", "pre.ascii-dg:not([hidden])", ".term"].flatMap((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => [s, mid(e)] as [string, number])),
          full: [".site-header__inner", ".wd-figure", ".term"].flatMap(edge),
          inside: [".hero .wrap", ".hero .wrap > *", ".ascii-hero", "main .wrap"].flatMap(edge),
          lefts: [".hero .wrap", ".wd-figure", ".term", ".work-note"].flatMap((s) => [...document.querySelectorAll(s)].map((e) => [s, e.getBoundingClientRect().left] as [string, number])),
          eyebrows: [...document.querySelectorAll(".eyebrow")].map((e) => ({ close: getComputedStyle(e, "::after").content, right: e.getBoundingClientRect().right })),
        };
      });
      for (const [name, x] of axis.mids) expect(Math.abs(x - axis.axis), `${at}: ${name} off the axis by ${(x - axis.axis).toFixed(1)} px`).toBeLessThanOrEqual(8);
      for (const [name, l, r] of axis.full) expect([l, r], `${at}: ${name} the column's edges`).toEqual(axis.col);
      for (const [name, l, r] of axis.inside) { expect(l, `${at}: ${name} from the column's left edge`).toBeGreaterThanOrEqual(axis.col[0]); expect(r, `${at}: ${name} not past the column's right edge`).toBeLessThanOrEqual(axis.col[1]); }
      expect(axis.inside.filter(([n]) => n === ".hero .wrap").map(([, l]) => l), `${at}: the hero at the column's left edge`).toEqual([axis.col[0]]);
      for (const [name, x] of axis.lefts) expect(x % 8, `${at}: ${name} on a cell`).toBe(0);
      for (const e of axis.eyebrows) { expect(e.close, `${at}: an eyebrow's closing bracket`).toMatch(/\]──/); expect(e.right, `${at}: an eyebrow on screen`).toBeLessThanOrEqual(w); }
      expect(await straight(page, DESCRIBED), at).toEqual([]);
      // With a node focused, its popup drawn too.
      const node = page.locator("svg.wd-map:visible [data-node]").first();
      await node.focus();
      await expect(page.locator(".ascii-tip:not([hidden])")).toBeVisible();
      expect(await straight(page, DESCRIBED), `${at} with the popup`).toEqual([]);
    }
  }
}

test("bridge and Flota on a phone: nothing overflows, every box is whole cells and its frame is its box, at 360, 390 and 412", async ({ page }) => {
  test.skip(test.info().project.name !== "phone", "the phone profile");
  await checkDescribed(page, PHONES);
});

test("bridge and Flota on a desktop: the header, the hero, the words and the figures share the column's edges, the column on the viewport's axis, and every frame is its box, at 1440, 1920 and 2560", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop", "the desktop profile");
  await checkDescribed(page, DESKTOPS);
});

/** The vLLM page in the mode at one size: the window as wide as the grid's figure and on whole cells, its
 * frame its box, the app inside it framed nowhere and on screen in every tab; About a box of the
 * grid at the column's right edge; the app's dialogs its own, over the page as with the mode off. */
async function checkWindow(page: Page, w: number, h: number) {
  const at = (s: string): string => `${w}x${h} ${s}`;
  await page.setViewportSize({ width: w, height: h });
  await page.goto("/work/vllm/?ascii=1");
  await expect(page.locator(".vd-main > .box__frame")).toContainText("MOCK-UP");
  expect(await cellPx(page), at("cell")).toBe(8);
  const g = await page.evaluate(() => {
    const cs = getComputedStyle(document.body), win = document.querySelector<HTMLElement>(".vd-main")!.getBoundingClientRect();
    const home = document.querySelector(".vd-sitebar__home")!.getBoundingClientRect(), about = document.querySelector(".vd-sitebar__about")!.getBoundingClientRect();
    const left = parseInt(cs.getPropertyValue("--wl")), cols = parseInt(cs.getPropertyValue("--win"));
    return { col: [left * 8, (left + cols) * 8], win: [win.left, win.right, win.top, win.bottom], bar: [home.left, about.right], hero: document.querySelectorAll(".ascii-hero").length };
  });
  expect(g.win.slice(0, 2), at("the window: the figure's edges")).toEqual(g.col);
  expect(g.bar, at("the bar's words: the column's edges")).toEqual(g.col);
  expect(g.win[2] % 16, at("the window's top on a row")).toBe(0);
  expect(g.win[3], at("the window on screen")).toBeLessThanOrEqual(h);
  expect(g.hero, at("no hero: the mock-up is the picture")).toBe(0);
  for (const id of TABS) {
    await page.locator(`#vd-tab-${id}`).click();
    await page.waitForTimeout(400);
    const o = await overflow(page);
    expect(o.wide, at(`${id}: overflowing`)).toEqual([]);
    expect(o.scrollW, at(`${id}: scrollWidth`)).toBe(o.clientW);
    const list = await boxes(page, FRAMED);
    expect(list.map((b) => b.title), at(`${id}: the boxes`)).toEqual(["mock-up"]);
    whole(list, at(id));
    expect(await straight(page, ".vd-main"), at(id)).toEqual([]);
    expect(await page.locator("#vdemo .box__frame, #vdemo .tui-box").count(), at(`${id}: nothing framed in the app`)).toBe(0);
  }
  // About: a box of the grid. The app's dialogs (a new deployment's form, a log, a conflict): its own.
  await page.locator("#vd-tab-deployments").click();
  await page.locator("#vd-about-open").click();
  const about = page.locator("#vd-about");
  await expect(about.locator(":scope > .box__frame")).toContainText("ABOUT THIS MOCK-UP");
  await page.waitForTimeout(500);
  const b = await about.boundingBox();
  expect(b!.x % 8, at("about on a cell")).toBe(0);
  expect(b!.y % 16, at("about on a row")).toBe(0);
  expect(b!.x + b!.width, at("about: the column's right edge")).toBe(g.col[1]);
  expect(b!.y + b!.height, at("about on screen")).toBeLessThanOrEqual(h);
  whole(await boxes(page, "#vd-about, #vd-about .wd-figure"), at("about"));
  expect(await straight(page, "#vd-about, #vd-about .wd-figure"), at("about")).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const dialogs: [string, () => Promise<void>, string][] = [
    ["new", () => page.locator('[data-k="new-deployment"]').click(), "New deployment"],
    ["logs", () => page.locator('[data-k="logs:qwen3-32b"]').click(), "Logs · qwen3-32b"],
    ["conflict", () => page.locator('[data-k="pin:model-c"]').click(), "Action rejected"],
  ];
  for (const [name, open, title] of dialogs) {
    await open();
    const dlg = page.locator("dialog[open]");
    await expect(dlg.locator(".vd-dialog__title")).toContainText(title, { ignoreCase: true });
    await page.waitForTimeout(300);
    const d = await dlg.evaluate((el) => { const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return { framed: el.querySelectorAll(".box__frame").length, radius: cs.borderTopLeftRadius, mono: cs.fontFamily.includes("LabMono"), border: cs.borderTopWidth, r: [r.left, r.right, r.top, r.bottom] }; });
    expect({ framed: d.framed, radius: d.radius, mono: d.mono, border: d.border }, at(`${name}: the app's own dialog`)).toEqual({ framed: 0, radius: "14px", mono: false, border: "1px" });
    expect(d.r[0], at(`${name}: on screen`)).toBeGreaterThanOrEqual(0);
    expect(d.r[1], at(`${name}: on screen`)).toBeLessThanOrEqual(w);
    expect(d.r[3], at(`${name}: on screen`)).toBeLessThanOrEqual(h);
    await page.keyboard.press("Escape");
    if (await dlg.count()) await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }
}

test("the vLLM page on a phone: the mock-up in a window on the column, on whole cells, About on the grid, the app's dialogs its own, at 360, 390 and 412", async ({ page }) => {
  test.skip(test.info().project.name !== "phone", "the phone profile");
  for (const [w, h] of PHONES) await checkWindow(page, w, h);
});

test("the vLLM page on a desktop: the mock-up in a window on the column, on whole cells, About on the grid, the app's dialogs its own, at 1440, 1920 and 2560", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop", "the desktop profile");
  for (const [w, h] of DESKTOPS) await checkWindow(page, w, h);
});

/** Every element of the app as the page computes it: its type, colours, corners, spacing, the columns
 * of its grids and its width (not where the app sets one itself as it runs: a download's progress), by
 * its place in the app. */
const looks = (page: Page) => page.evaluate(() => {
  const props = ["font-family", "font-size", "line-height", "font-weight", "letter-spacing", "color", "background-color", "border-top-left-radius", "box-shadow",
    "margin-top", "margin-left", "padding-top", "padding-left", "border-top-width", "border-top-style", "display", "grid-template-columns", "gap", "text-transform",
    "overflow-wrap", "font-feature-settings", "list-style-type", "text-decoration-line", "width"];
  const path = (e: Element): string => { const a: string[] = []; for (let n: Element | null = e; n && n.id !== "vdemo"; n = n.parentElement) a.unshift(`${n.tagName.toLowerCase()}${[...n.classList].map((c) => `.${c}`).join("")}:${[...n.parentElement!.children].indexOf(n)}`); return a.join(">"); };
  const out: Record<string, string> = {};
  const root = document.getElementById("vdemo")!;
  for (const el of [root, ...root.querySelectorAll("*")]) {
    if (!el.getClientRects().length) continue;
    for (const pe of ["", "::before", "::after"]) {
      const cs = getComputedStyle(el, pe || null);
      if (pe && cs.content === "none") continue;
      out[path(el) + pe] = props.map((p) => (p === "width" && el.hasAttribute("style") ? "" : cs.getPropertyValue(p))).join(" | ") + (pe ? ` | ${cs.content}` : "");
    }
  }
  return out;
});

// Native inside the window: the app at one viewport in the mode is, element by element, the app with
// the mode off in a viewport as wide as the window's inside (the app lays itself out by its room's
// width, src/vllm/demo/demo.css), in every tab and with a dialog open.
test("inside the window the app is the normal one: every element as with the mode off in a screen as wide as the window, in every tab", async ({ page }) => {
  const name = test.info().project.name;
  test.skip(name !== "phone" && name !== "desktop", "the phone and the desktop profile");
  const errors = watch(page);
  const [w, h] = name === "phone" ? [390, 844] : [1440, 900];
  await page.setViewportSize({ width: w, height: h });
  await page.goto("/work/vllm/?ascii=1");
  await expect(page.locator(".vd-main > .box__frame")).toBeVisible();
  const inner = await page.locator(".vd-main").evaluate((m) => { const cs = getComputedStyle(m); return m.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); });
  const seen: Record<string, Record<string, string>> = {};
  for (const id of TABS) { await page.locator(`#vd-tab-${id}`).click(); await page.waitForTimeout(300); seen[id] = await looks(page); }
  await page.setViewportSize({ width: inner, height: h });
  await page.goto("/work/vllm/?ascii=0");
  await expect(page.locator(".vd-panel").first()).toBeVisible();
  for (const id of TABS) {
    await page.locator(`#vd-tab-${id}`).click();
    await page.waitForTimeout(300);
    const plain = await looks(page);
    const diff = Object.keys({ ...plain, ...seen[id] }).filter((k) => plain[k] !== seen[id][k]).map((k) => `${k.slice(-90)}: ${plain[k] ?? "-"} ≠ ${seen[id][k] ?? "-"}`);
    expect(diff, `${id}: the app in the window`).toEqual([]);
  }
  expect(errors).toEqual([]);
});

// The mock-up works in the mode: a start runs to Running, an edit asks for a restart, a chart reads
// out the moment under the pointer, and nothing the app redraws is framed.
test("in the mode the mock-up still works: a start, an edit, a dialog, a chart's readout", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/work/vllm/?ascii=1");
  const card = page.locator('.vd-card[data-alias="model-b"]');
  await card.getByRole("button", { name: "Start" }).click();
  await expect(card.locator("[data-status]")).toHaveText(/starting/i);
  await expect(page.locator('.vd-card[data-alias="model-b"] [data-status]')).toHaveText(/running/i, { timeout: 10_000 });
  expect(await page.locator("#vdemo .box__frame").count(), "nothing in the app framed, whatever was redrawn").toBe(0);
  await page.locator('[data-k="edit:qwen3-32b"]').click();
  const dlg = page.getByRole("dialog", { name: "Edit qwen3-32b" });
  await expect(dlg).toBeVisible();
  await dlg.getByLabel("Max num seqs").fill("48");
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(dlg).toBeHidden();
  await expect(page.locator('.vd-card[data-alias="qwen3-32b"]')).toContainText("Restart to apply");
  await page.locator("#vd-tab-telemetry").click();
  const plot = page.locator(".vd-chart__svg").first();
  await plot.hover();
  await expect(page.locator(".vd-chart__readout").first()).toContainText("ago:");
  expect(errors).toEqual([]);
});

// The normal look is untouched when the mode is off, and the grid comes and goes with it.
// The site's audit (ascii-audit.ts) on every page, at 390 on the phone and 1920 on the desktop: frames
// closed, text in its box, the eyebrows whole, no drawing empty, no overflow, no console error; the
// mock-up tab by tab, each tab switching to its own panel.
test("the audit on every page: frames closed, text in its box, eyebrows whole, no empty drawing, no overflow, no console error, at 390 and 1920", async ({ page }) => {
  const name = test.info().project.name;
  test.skip(name !== "phone" && name !== "desktop", "the phone and the desktop profile");
  const errors = watch(page);
  await page.setViewportSize(name === "phone" ? { width: 390, height: 844 } : { width: 1920, height: 1080 });
  for (const p of PAGES) {
    await page.goto(`${p.path}?ascii=1`);
    await expect(page.locator("pre.ascii-dg:not([hidden])")).toHaveCount(p.drawings);
    await scrollThrough(page);
    expect(await audit(page), p.path).toEqual([]);
  }
  await page.goto("/work/vllm/?ascii=1");
  await expect(page.locator(".vd-main > .box__frame")).toBeVisible();
  for (const id of TABS) {
    await page.locator(`#vd-tab-${id}`).click();
    await expect(page.locator(`#vd-tab-${id}`)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(`#vd-panel-${id}`)).toBeVisible();
    await expect(page.locator(".vd-tabpanel:not([hidden])")).toHaveCount(1);
    await page.waitForTimeout(400);
    expect(await audit(page), `vllm ${id}`).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test("the normal look is untouched when the mode is off, and the grid comes and goes with it, on every page", async ({ page }) => {
  // The vLLM mock-up keeps its own borders in the mode: it sits in the window as it is.
  for (const [path, sel, border, inMode] of [["/work/flota/", ".term", "1px", "0px"], ["/work/bridge/", ".pipeline li", "1px", "0px"], ["/work/vllm/", ".vd-panel", "1px", "1px"]] as const) {
    const look = () => page.evaluate((sel) => ({ font: getComputedStyle(document.body).fontFamily.includes("LabMono"), frames: document.querySelectorAll(".box__frame").length, cols: document.documentElement.style.getPropertyValue("--cols"), border: getComputedStyle(document.querySelector(sel)!).borderTopWidth, titled: document.querySelectorAll(".vd-boxed-h, .tui-box").length }), sel);
    await page.goto(path);
    await expect(page.locator(sel).first()).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/ascii/);
    expect(await look(), path).toEqual({ font: false, frames: 0, cols: "", border, titled: 0 });
    await page.keyboard.type("ascii");
    await expect(page.locator("html")).toHaveClass(/ascii/);
    await expect.poll(() => page.locator(".box__frame").count()).toBeGreaterThanOrEqual(2);
    expect(await page.evaluate((sel) => ({ font: getComputedStyle(document.body).fontFamily.includes("LabMono"), cols: Number(document.documentElement.style.getPropertyValue("--cols")) > 0, border: getComputedStyle(document.querySelector(sel)!).borderTopWidth }), sel), path).toEqual({ font: true, cols: true, border: inMode });
    await page.keyboard.type("ascii");
    await expect(page.locator("html")).not.toHaveClass(/ascii/);
    expect(await look(), path).toEqual({ font: false, frames: 0, cols: "", border, titled: 0 });
  }
});

// The ways in: ?ascii=1 and ?ascii=0, five taps on the title, and the choice carried between the pages.
test("the mode turns on by link, by five taps on the title, and follows the visitor from page to page", async ({ page }) => {
  await page.goto("/work/flota/?ascii=1");
  await expect(page.locator("html")).toHaveClass(/ascii/);
  await page.goto("/work/bridge/");
  await expect(page.locator("html")).toHaveClass(/ascii/);
  await expect(page.locator(".pipeline li > .box__frame")).toHaveCount(8);
  await page.goto("/work/vllm/");
  await expect(page.locator("html")).toHaveClass(/ascii/);
  await expect(page.locator(".vd-main > .box__frame")).toBeVisible();
  await page.goto("/work/vllm/?ascii=0");
  await expect(page.locator("html")).not.toHaveClass(/ascii/);
  await page.goto("/work/flota/");
  await expect(page.locator("html")).not.toHaveClass(/ascii/);
  for (let i = 0; i < 5; i++) await page.locator("main h1").click();
  await expect(page.locator("html")).toHaveClass(/ascii/);
  await page.goto("/work/vllm/");
  await expect(page.locator("html")).toHaveClass(/ascii/);
  for (let i = 0; i < 5; i++) await page.locator("main h1").click();
  await expect(page.locator("html")).not.toHaveClass(/ascii/);
});

// No canvas and no WebGL anywhere, in the mode, through a whole scroll.
test("no page makes a canvas or asks for a WebGL context", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __gl: number };
    w.__gl = 0;
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      if (/webgl/i.test(kind)) w.__gl++;
      return (get as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof get;
  });
  for (const path of ["/work/bridge/", "/work/flota/", "/work/vllm/"]) {
    await page.goto(`${path}?ascii=1`);
    await page.waitForTimeout(500);
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    for (let y = 0; y < total; y += 400) { await page.mouse.wheel(0, 400); await page.waitForTimeout(40); }
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => ({ gl: (window as unknown as { __gl: number }).__gl, canvases: document.querySelectorAll("canvas").length })), path).toEqual({ gl: 0, canvases: 0 });
  }
});

/** Frame times and long tasks while the page (or `scroller`) is scrolled by wheel and (over CDP) by touch. */
async function scrollPerf(page: Page, touch: boolean, scroller?: string) {
  await page.evaluate(() => {
    const w = window as unknown as { __perf: { long: number[]; frames: number[] } };
    w.__perf = { long: [], frames: [] };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__perf.long.push(Math.round(e.duration)); }).observe({ type: "longtask" });
    let last = performance.now();
    const tick = (t: number): void => { w.__perf.frames.push(t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const total = await page.evaluate((s) => { const el = s ? document.querySelector(s)! : document.documentElement; return el.scrollHeight - (s ? el.clientHeight : innerHeight); }, scroller);
  if (scroller) { const b = (await page.locator(scroller).boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + Math.min(b.height / 2, 200)); }
  // Down and back up, at least twenty turns of the wheel each way, so a short page is measured as long as a long one.
  const steps = Math.max(20, Math.ceil(total / 120));
  for (const dir of [1, -1]) for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, 120 * dir); await page.waitForTimeout(16); }
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    for (let k = 0; k < 4; k++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: 500 }] });
      for (let i = 1; i <= 16; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 200, y: 500 - i * 24 }] }); await page.waitForTimeout(8); }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(200);
    }
  }
  const perf = await page.evaluate(() => (window as unknown as { __perf: { long: number[]; frames: number[] } }).__perf);
  const frames = perf.frames.slice(3);
  return { avg: frames.reduce((a, b) => a + b, 0) / frames.length, frames: frames.length, long: perf.long.filter((d) => d > 50) };
}

const SCROLLED: [string, string | undefined, string | undefined][] = [
  ["/work/flota/", undefined, undefined],
  ["/work/bridge/", undefined, undefined],
  ["/work/vllm/", ".vd-panels", "deployments"],
  ["/work/vllm/", ".vd-panels", "telemetry"],
];

test("scrolling on a slow phone has no long task and keeps its frames under 33 ms", async ({ page, browserName }) => {
  test.skip(test.info().project.name !== "phone" || browserName !== "chromium", "CPU throttling and touch input are CDP, on the phone profile");
  test.setTimeout(120_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  for (const [path, scroller, tab] of SCROLLED) {
    await page.goto(`${path}?ascii=1`);
    if (tab) await page.locator(`#vd-tab-${tab}`).click();
    await expect(page.locator(".box__frame:visible").first()).toBeVisible();
    await page.waitForTimeout(1200);
    const p = await scrollPerf(page, true, scroller);
    console.log(`phone x4 ${path}${tab ? ` ${tab}` : ""}: avg frame ${p.avg.toFixed(1)} ms over ${p.frames} frames, long tasks ${JSON.stringify(p.long)}`);
    expect(p.frames).toBeGreaterThan(30);
    expect(p.avg, `${path} ${tab ?? ""}: average frame ${p.avg.toFixed(1)} ms`).toBeLessThan(33);
    expect(p.long, `${path} ${tab ?? ""}: long tasks`).toEqual([]);
  }
});

test("scrolling on a desktop at 1920x1080 has no long task and keeps its frames under 33 ms", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop", "the desktop profile");
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  for (const [path, scroller, tab] of SCROLLED) {
    await page.goto(`${path}?ascii=1`);
    if (tab) await page.locator(`#vd-tab-${tab}`).click();
    await expect(page.locator(".box__frame:visible").first()).toBeVisible();
    await page.waitForTimeout(1200);
    const p = await scrollPerf(page, false, scroller);
    console.log(`desktop ${path}${tab ? ` ${tab}` : ""}: avg frame ${p.avg.toFixed(1)} ms over ${p.frames} frames, long tasks ${JSON.stringify(p.long)}`);
    expect(p.frames).toBeGreaterThan(30);
    expect(p.avg, `${path} ${tab ?? ""}: average frame ${p.avg.toFixed(1)} ms`).toBeLessThan(33);
    expect(p.long, `${path} ${tab ?? ""}: long tasks`).toEqual([]);
  }
});

// The drawings' motion: packets ride (a dot and its tail of dots), a box reached flashes with its words untouched,
// and all of it waits while the drawing is off screen or the tab hidden.
test("packets ride Flota's drawings and boxes flash, the words stay, and the motion pauses off screen and in a hidden tab", async ({ page }) => {
  await page.goto("/work/flota/?ascii=1");
  const dg = page.locator("pre.ascii-dg:not([hidden])").first();
  await expect(dg).toContainText("Project manager");
  await dg.evaluate((pre) => pre.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".ascii-pk.pk")].some((e) => parseFloat(getComputedStyle(e).opacity) > 0.5)), { timeout: 8000 }).toBe(true);
  await expect.poll(() => page.locator(".ascii-dg-lit").count(), { timeout: 12000 }).toBeGreaterThan(0);
  expect(await page.locator(".ascii-dg-pk:not([hidden])").first().evaluate((el) => (el.textContent ?? "").replace(/[●•·\s]/g, ""))).toBe("");
  const letters = (): Promise<string> => dg.evaluate((pre) => (pre.textContent ?? "").replace(/[^\p{L}\p{N}\n]/gu, " "));
  const first = await letters();
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(500); expect(await letters(), `sample ${i}`).toBe(first); }
  // The compositor moves them: transform and opacity, nothing else.
  expect(await page.evaluate(() => [...document.querySelectorAll(".ascii-pk")].flatMap((e) => e.getAnimations()).flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k).filter((p) => !["offset", "computedOffset", "easing", "composite"].includes(p)))).filter((p, i, all) => all.indexOf(p) === i).sort())).toEqual(["opacity", "transform"]);
  const states = () => page.evaluate(() => [...new Set([...document.querySelectorAll(".ascii-dg-wrap")].flatMap((w) => [...w.querySelectorAll("*")].flatMap((e) => e.getAnimations())).map((a) => a.playState).filter((s) => s !== "finished"))].sort());
  expect(await states()).toContain("running");
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  expect(await states()).not.toContain("running");
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
  expect(await states()).toContain("running");
  // Off screen (both drawings out of view): nothing runs, nothing new is sent.
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(600);
  expect(await states()).not.toContain("running");
  const n = await page.locator(".ascii-pk").count();
  await page.waitForTimeout(1500);
  expect(await page.locator(".ascii-pk").count()).toBe(n);
});

test("under reduced motion no packet rides and a route stays lit, on both description pages", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const p of PAGES) {
    await page.goto(`${p.path}?ascii=1`);
    const dg = page.locator("pre.ascii-dg:not([hidden])").first();
    await dg.evaluate((pre) => pre.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(2000);
    expect(await page.locator(".ascii-pk").count()).toBe(0);
    expect(await page.locator(".ascii-dg-lit").count()).toBe(0);
    const layer = page.locator(".ascii-dg-wrap:has(pre.ascii-dg:not([hidden])) .ascii-dg-fx:not(.ascii-dg-pk)").first();
    // (Cells, not spans: the layer draws a run of neighbouring cells of one class as one span.)
    expect(await layer.locator(".hot").evaluateAll((es) => es.reduce((n, e) => n + [...(e.textContent ?? "")].length, 0)), `${p.path}: hot line cells`).toBeGreaterThan(5);
    expect(await page.evaluate(() => [...document.querySelectorAll(".ascii-dg-wrap *")].flatMap((e) => e.getAnimations()).length)).toBe(0);
  }
});

test("the page never scrolls or jumps by itself", async ({ page }) => {
  await page.goto("/work/flota/?ascii=1");
  await expect(page.locator("pre.ascii-dg:not([hidden])").first()).toContainText("Project manager");
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.locator("pre.ascii-dg:not([hidden])").first().evaluate((pre) => pre.scrollIntoView({ block: "center", behavior: "instant" }));
  const y = await page.evaluate(() => scrollY);
  expect(y).toBeGreaterThan(0);
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  // A fragment: the page glides to it (styles.css scrolls smoothly), then stays.
  await page.goto("/work/bridge/?ascii=1#limits");
  let z = -1;
  await expect.poll(async () => { const was = z; z = await page.evaluate(() => scrollY); return z === was; }, { intervals: [300] }).toBe(true);
  expect(z).toBeGreaterThan(0);
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => scrollY)).toBe(z);
});

test("the popup keeps clear of the sticky header for every node of Flota's first drawing", async ({ page }) => {
  await page.goto("/work/flota/?ascii=1");
  const dg = page.locator("pre.ascii-dg:not([hidden])").first();
  await dg.evaluate((pre) => pre.scrollIntoView({ block: "center", behavior: "instant" }));
  const header = (await page.locator(".site-header").boundingBox())!;
  const svg = page.locator('svg.wd-map[data-diagram="flota"]:visible');
  const nodes = await svg.locator("[data-node]").evaluateAll((els) => els.map((e) => e.getAttribute("data-node")!));
  expect(nodes.length).toBeGreaterThan(5);
  for (const id of nodes) {
    await svg.locator(`[data-node="${id}"]`).focus();
    await expect(page.locator(".ascii-tip:not([hidden])")).toBeVisible();
    const tip = (await page.locator(".ascii-tip:not([hidden])").boundingBox())!;
    expect(tip.y, `${id}: popup under the header`).toBeGreaterThanOrEqual(header.y + header.height);
    expect(tip.x).toBeGreaterThanOrEqual(0);
    expect(tip.x + tip.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  }
});

// One font for every character: each one a page draws on the grid (its words, its marks in CSS; not
// the vLLM app inside its window, which keeps its own fonts) has the cell's advance in LabMono, so no
// glyph from another font bends a row.
test("every character the pages draw is the cell's font's, eight pixels wide", async ({ page }) => {
  for (const path of ["/work/bridge/", "/work/flota/", "/work/vllm/"]) {
    await page.goto(`${path}?ascii=1`);
    await expect(page.locator(".box__frame:visible").first()).toBeVisible();
    if (path === "/work/vllm/") for (const id of TABS) await page.locator(`#vd-tab-${id}`).click();
    const odd = await page.evaluate(() => {
      const drawn = new Set<string>();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!el || el.closest("svg, script, style, .ascii-src, #vdemo") || parseFloat(getComputedStyle(el).fontSize) === 0) continue;
        for (const c of n.nodeValue ?? "") if (c.trim()) drawn.add(c);
      }
      for (const el of document.querySelectorAll("body *")) for (const ps of ["::before", "::after"]) {
        if (el.closest("#vdemo")) continue;
        const cs = getComputedStyle(el, ps);
        if (!cs.content.startsWith('"') || parseFloat(cs.fontSize) === 0) continue;
        for (const c of cs.content.slice(1, -1).replace(/\\[0-9a-f]+ ?/gi, " ")) if (c.trim()) drawn.add(c);
      }
      const ruler = document.createElement("span");
      ruler.style.cssText = "position:absolute;white-space:pre;font:400 13.2879px LabMono";
      document.body.append(ruler);
      const out: string[] = [];
      for (const c of drawn) { ruler.textContent = c.repeat(20); const w = ruler.getBoundingClientRect().width / 20; if (Math.abs(w - 8) > 0.05) out.push(`${c} U+${c.codePointAt(0)!.toString(16)} ${w.toFixed(2)} px`); }
      ruler.remove();
      return out;
    });
    expect(odd, path).toEqual([]);
  }
});
