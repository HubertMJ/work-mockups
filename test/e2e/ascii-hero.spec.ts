import { expect, test, type Page } from "@playwright/test";

// The heroes of the three /work/ pages in ASCII mode (src/hero): each page's system drawn in
// characters and moving. Layout: beside the title where the screen is wide (flush with the column's
// right edge on bridge and Flota, the app's top right on the vLLM mock-up), under it where it is not, never on a
// phone; on the cell grid, never past the viewport's edge. Motion: 30 frames a second while on screen,
// none off screen, in a hidden tab or paused, one still frame under reduced motion. Cost: no long task
// while scrolling, on a desktop and throttled four times, and on a slow phone. Story: a click plays a
// round, its words lit in order and its log typed. No WebGL, no canvas.

const WIDTHS: [number, number][] = [[360, 780], [390, 844], [1024, 768], [1440, 900], [1920, 1080], [2560, 1440]];
const PAGES = [
  { name: "vllm", path: "/work/vllm/", words: ["admit", "place", "start", "serve"], log: [/\d\d:\d\d:\d\d +manager +\S+ → gpu\d · /, /\d\d:\d\d:\d\d +engine +up in \d+ s · minUtil 0\.\d\d/, /\d\d:\d\d:\d\d +gateway +200 · \d+ tokens streamed/] },
  { name: "bridge", path: "/work/bridge/", words: ["mention", "queue", "run", "reply"], log: [/\d\d:\d\d:\d\d +webhook +#\d+ @agent · signed · queued/, /\d\d:\d\d:\d\d +worker +run-[0-9a-f]{4} · own checkout · tests ✓/, /\d\d:\d\d:\d\d +bridge +PR #\d+ → #\d+ · answered/] },
  { name: "flota", path: "/work/flota/", words: ["plan", "sections", "merge", "main"], log: [/\d\d:\d\d:\d\d +pm +3 tasks → api · ui · docs/, /\d\d:\d\d:\d\d +merger +3 branches rebased · tests ✓/, /\d\d:\d\d:\d\d +main +[0-9a-f]{6} merged/] },
] as const;

const frames = (page: Page) => page.evaluate(() => performance.getEntriesByName("hero").length);

async function open(page: Page, path: string): Promise<void> {
  await page.goto(`${path}?ascii=1`);
  await expect(page.locator(".ascii-hero__scene")).toBeVisible();
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".ascii-hero__l")].some((p) => /[^\s]/.test(p.textContent ?? "")))).toBe(true);
}

/** Counts every WebGL context asked for, and every canvas made, from the page's first script on. */
async function countGL(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __gl: number };
    w.__gl = 0;
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string, ...rest: unknown[]) {
      if (/webgl/i.test(id)) w.__gl++;
      return (get as (...a: unknown[]) => unknown).call(this, id, ...rest);
    } as typeof get;
  });
}

for (const pg of PAGES) {
  test.describe(`the ${pg.name} hero`, () => {
    test("beside the title on a wide screen, under it on a narrower one, not on a phone, on the grid", async ({ page }) => {
      test.skip(test.info().project.name !== "desktop", "the desktop profile sets its own sizes");
      for (const [w, h] of WIDTHS) {
        await page.setViewportSize({ width: w, height: h });
        await page.goto(`${pg.path}?ascii=1`);
        await page.waitForFunction(() => document.documentElement.classList.contains("ascii"));
        await page.waitForTimeout(300);
        const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
        expect(noOverflow, `${w}: no horizontal overflow`).toBe(true);
        if (w < 768) {
          const shown = await page.evaluate(() => { const o = document.querySelector<HTMLElement>(".ascii-hero"); return !!o && !o.hidden && o.getBoundingClientRect().height > 0; });
          expect(shown, `${w}: no hero on a phone`).toBe(false);
          continue;
        }
        await expect(page.locator(".ascii-hero__scene")).toBeVisible();
        const l = await page.evaluate(() => {
          const r = (s: string) => document.querySelector(s)?.getBoundingClientRect() ?? null;
          const hero = r(".ascii-hero")!, scene = r(".ascii-hero__scene")!, cap = document.querySelector(".ascii-hero__cap")!;
          const cols = Math.max(...[...document.querySelectorAll(".ascii-hero__l")].flatMap((p) => (p.textContent ?? "").split("\n").map((row) => [...row].length)));
          const rows = Math.max(...[...document.querySelectorAll(".ascii-hero__l")].map((p) => (p.textContent ?? "").split("\n").length - 1));
          return {
            side: document.querySelector(".ascii-hero")!.classList.contains("ascii-hero--side"), col: Number(getComputedStyle(document.documentElement).getPropertyValue("--col")),
            left: hero.left, right: hero.right, top: hero.top, bottom: hero.bottom, width: scene.width, height: scene.height, cols, rows,
            capScroll: cap.scrollWidth, capWidth: cap.getBoundingClientRect().width,
            wrap: r(".work-hero .wrap"), lead: r(".work-hero .hero__lead"), h1: r(".work-hero h1"), note: r(".work-hero .work-note"),
            app: r(".vdemo--full"), tabs: r(".vd-tabs"), status: r(".vd-status"), tools: r(".vd-top__tools"), panels: r(".vd-panels"),
            lastTab: r(".vd-tab:last-child"), statusText: (() => { const s = document.querySelector(".vd-status"); if (!s) return null; const range = document.createRange(); range.selectNodeContents(s); return range.getBoundingClientRect(); })(),
          };
        });
        expect(l.right, `${w}: clear of the viewport's edge`).toBeLessThanOrEqual(w - (l.side ? 16 : 0));
        expect(l.width % 8, `${w}: whole cells across`).toBe(0);
        expect(l.height % 16, `${w}: whole rows down`).toBe(0);
        expect(l.cols * 8, `${w}: no row of the drawing wider than the picture`).toBeLessThanOrEqual(l.width);
        expect(l.rows * 16, `${w}: no more rows than the picture`).toBeLessThanOrEqual(l.height);
        expect(l.capScroll, `${w}: the caption fits its row`).toBeLessThanOrEqual(Math.round(l.capWidth) + 1);
        if (pg.name === "vllm") {
          const app = l.app!;
          expect(Math.round(l.left - app.left) % 8, `${w}: on the app's columns`).toBe(0);
          if (w >= 1440) {
            expect(l.side, `${w}: in the app's top right`).toBe(true);
            expect(Math.round(l.right), `${w}: at the app's right edge`).toBe(Math.round(app.right));
            expect(l.top, `${w}: under the clock`).toBeGreaterThanOrEqual(l.tools!.bottom);
            expect(l.left, `${w}: clear of the tabs`).toBeGreaterThanOrEqual(l.lastTab!.right);
            expect(l.left, `${w}: clear of the status line`).toBeGreaterThanOrEqual(l.statusText!.right);
            expect(l.panels!.top, `${w}: the panels below it`).toBeGreaterThanOrEqual(l.bottom);
          } else {
            expect(l.side, `${w}: under the status line`).toBe(false);
            expect(l.top, `${w}: below the status line`).toBeGreaterThanOrEqual(l.status!.bottom);
            expect(l.panels!.top, `${w}: the panels below it`).toBeGreaterThanOrEqual(l.bottom);
          }
        } else {
          expect(Math.round(l.left - l.wrap!.left) % 8, `${w}: on the measure's columns`).toBe(0);
          if (w >= 1440) {
            expect(l.side, `${w}: beside the title`).toBe(true);
            expect(Math.round(l.right), `${w}: flush with the column's right edge`).toBe(l.wrap!.left + l.col * 8);
            expect(l.left, `${w}: clear of the lead`).toBeGreaterThanOrEqual(l.lead!.right);
            expect(l.left, `${w}: clear of the title`).toBeGreaterThanOrEqual(l.h1!.right);
            expect(l.top, `${w}: level with the hero's top`).toBe(l.wrap!.top);
          } else {
            expect(l.side, `${w}: under the words`).toBe(false);
            expect(l.top, `${w}: below the note`).toBeGreaterThanOrEqual(l.note!.bottom);
          }
        }
      }
    });

    test("thirty frames a second on screen; none paused, off screen or in a hidden tab", async ({ page }) => {
      test.skip(test.info().project.name !== "desktop", "the desktop profile");
      await page.setViewportSize({ width: 1920, height: 1080 });
      await open(page, pg.path);
      await page.waitForTimeout(500);
      const a = await frames(page);
      await page.waitForTimeout(1000);
      const b = await frames(page);
      expect(b - a, "frames in a second on screen").toBeGreaterThanOrEqual(24);
      expect(b - a).toBeLessThanOrEqual(32);
      // Paused by the visitor: nothing drawn.
      await page.locator(".ascii-hero__pause").click();
      await expect(page.locator(".ascii-hero__pause")).toHaveAttribute("aria-pressed", "true");
      await page.waitForTimeout(300);
      const c = await frames(page);
      await page.waitForTimeout(800);
      expect(await frames(page), "frames while paused").toBe(c);
      await page.locator(".ascii-hero__pause").click();
      await page.waitForTimeout(500);
      expect(await frames(page), "frames once played again").toBeGreaterThan(c + 5);
      // Off screen: nothing drawn. (The mock-up's window does not scroll: its panels do; the hero is
      // taken out of view as a narrower window does, hidden.)
      if (pg.name === "vllm") await page.evaluate(() => { document.querySelector<HTMLElement>(".ascii-hero")!.style.setProperty("transform", "translateY(-200vh)"); });
      else await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
      await page.waitForTimeout(400);
      const d = await frames(page);
      await page.waitForTimeout(800);
      expect(await frames(page), "frames off screen").toBe(d);
      if (pg.name === "vllm") await page.evaluate(() => { document.querySelector<HTMLElement>(".ascii-hero")!.style.removeProperty("transform"); });
      else await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.waitForTimeout(400);
      const e = await frames(page);
      await page.waitForTimeout(400);
      expect(await frames(page), "frames back on screen").toBeGreaterThan(e + 5);
      // Hidden tab: nothing drawn.
      await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
      await page.waitForTimeout(200);
      const f = await frames(page);
      await page.waitForTimeout(800);
      expect(await frames(page), "frames in a hidden tab").toBeLessThanOrEqual(f + 1);
    });

    test("under reduced motion, one still frame of a round's end, its log typed", async ({ page }) => {
      test.skip(test.info().project.name !== "desktop", "the desktop profile");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1920, height: 1080 });
      await open(page, pg.path);
      await page.waitForTimeout(600);
      const scene = page.locator(".ascii-hero__scene");
      const a = (await scene.screenshot()).toString("base64");
      const n = await frames(page);
      await page.waitForTimeout(2200);
      expect((await scene.screenshot()).toString("base64"), "the same frame two seconds later").toBe(a);
      expect(await frames(page), "no frame drawn since").toBe(n);
      expect(n).toBeLessThanOrEqual(2);
      await expect(page.locator(".ascii-hero__cap .on")).toHaveText(pg.words[3]);
      const log = (await page.locator(".ascii-hero__log").textContent()) ?? "";
      for (const re of pg.log) expect(log).toMatch(re);
      await expect(page.locator(".ascii-hero__pause")).toBeHidden();
      expect(await page.evaluate(() => [...document.querySelectorAll(".ascii-hero *")].flatMap((e) => e.getAnimations()).length)).toBe(0);
    });

    test("a click plays a round: the words light in order and the log is typed", async ({ page }) => {
      test.skip(test.info().project.name !== "desktop", "the desktop profile");
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      await page.setViewportSize({ width: 1920, height: 1080 });
      await open(page, pg.path);
      const box = (await page.locator(".ascii-hero__scene").boundingBox())!;
      await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
      const seen: string[] = [];
      const until = Date.now() + 9000;
      while (Date.now() < until) {
        const on = await page.evaluate(() => document.querySelector(".ascii-hero__cap .on")?.textContent ?? "");
        if (on && seen[seen.length - 1] !== on) seen.push(on);
        if (seen.length === 4) break;
        await page.waitForTimeout(80);
      }
      expect(seen, "the phases in order").toEqual([...pg.words]);
      await expect.poll(async () => ((await page.locator(".ascii-hero__log").textContent()) ?? "").split("\n").filter((x) => x.trim()).length, { timeout: 4000 }).toBe(3);
      await page.waitForTimeout(1200);
      const log = (await page.locator(".ascii-hero__log").textContent()) ?? "";
      for (const re of pg.log) expect(log).toMatch(re);
      // The round ends and the words go dark again.
      await expect(page.locator(".ascii-hero__cap .on")).toHaveCount(0, { timeout: 4000 });
      expect(errors, "no error, no CSP or Trusted Types violation").toEqual([]);
    });

    test("no WebGL and no canvas", async ({ page }) => {
      await countGL(page);
      await page.goto(`${pg.path}?ascii=1`);
      await page.waitForFunction(() => document.documentElement.classList.contains("ascii"));
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => (window as unknown as { __gl: number }).__gl), "WebGL contexts").toBe(0);
      expect(await page.locator("canvas").count(), "canvases").toBe(0);
    });
  });
}

/** Frame times, the hero's own cost and long tasks over a stretch at rest and a scroll. */
async function cost(page: Page, touch: boolean) {
  await page.evaluate(() => {
    const w = window as unknown as { __perf: { long: number[]; frames: number[] } };
    w.__perf = { long: [], frames: [] };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__perf.long.push(Math.round(e.duration)); }).observe({ type: "longtask" });
    let last = performance.now();
    const tick = (t: number): void => { w.__perf.frames.push(t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    performance.clearMeasures("hero");
  });
  await page.waitForTimeout(1500);
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    for (let k = 0; k < 4; k++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: 600 }] });
      for (let i = 1; i <= 16; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 200, y: 600 - i * 24 }] }); await page.waitForTimeout(8); }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(200);
    }
  } else {
    for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(16); }
    for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(16); }
  }
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const w = window as unknown as { __perf: { long: number[]; frames: number[] } };
    const frames = w.__perf.frames.slice(3);
    const hero = performance.getEntriesByName("hero").map((e) => e.duration);
    return { avg: frames.reduce((a, b) => a + b, 0) / frames.length, hero: hero.length, heroAvg: hero.length ? hero.reduce((a, b) => a + b, 0) / hero.length : 0, heroMax: hero.length ? Math.max(...hero) : 0, long: w.__perf.long.filter((d) => d > 50) };
  });
}

for (const pg of PAGES) {
  test(`the ${pg.name} hero costs little at 1920x1080, at full speed and throttled four times, scrolling, with no long task`, async ({ page, browserName }) => {
    test.skip(test.info().project.name !== "desktop", "the desktop profile");
    test.skip(browserName !== "chromium", "CPU throttling is CDP");
    await page.setViewportSize({ width: 1920, height: 1080 });
    await open(page, pg.path);
    await page.waitForTimeout(500);
    const p = await cost(page, false);
    test.info().annotations.push({ type: "perf", description: `${pg.name} 1920: frame ${p.avg.toFixed(1)} ms, hero ${p.heroAvg.toFixed(2)} ms (max ${p.heroMax.toFixed(2)}), ${p.hero} frames` });
    expect(p.hero, "frames drawn").toBeGreaterThan(40);
    expect(p.avg, `average frame ${p.avg.toFixed(1)} ms`).toBeLessThan(20);
    expect(p.heroAvg, `the hero's maths ${p.heroAvg.toFixed(2)} ms a frame`).toBeLessThan(4);
    expect(p.long, "long tasks").toEqual([]);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const q = await cost(page, false);
    test.info().annotations.push({ type: "perf", description: `${pg.name} 1920 at 4x: frame ${q.avg.toFixed(1)} ms, hero ${q.heroAvg.toFixed(2)} ms (max ${q.heroMax.toFixed(2)}), ${q.hero} frames` });
    expect(q.hero, "frames drawn at 4x").toBeGreaterThan(30);
    expect(q.heroAvg, `the hero's maths at 4x ${q.heroAvg.toFixed(2)} ms a frame`).toBeLessThan(10);
    expect(q.long, "long tasks at 4x").toEqual([]);
  });

  test(`on a slow phone the ${pg.name} hero is not shown, draws nothing, and scrolling by touch runs no long task @mobile`, async ({ page, browserName }) => {
    test.skip(test.info().project.name !== "phone", "the phone profile (Pixel 7)");
    test.skip(browserName !== "chromium", "CPU throttling and touch input are CDP");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.goto(`${pg.path}?ascii=1`);
    await page.waitForFunction(() => document.documentElement.classList.contains("ascii"));
    await page.waitForTimeout(800);
    await expect(page.locator(".ascii-hero")).toBeHidden();
    const p = await cost(page, true);
    test.info().annotations.push({ type: "perf", description: `${pg.name} Pixel 7 at 4x: frame ${p.avg.toFixed(1)} ms, ${p.hero} hero frames` });
    expect(p.hero, "no hero frame on a phone").toBe(0);
    expect(p.long, "long tasks").toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
