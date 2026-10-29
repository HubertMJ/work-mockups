import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { mountBoxes, WINDOW_TITLE } from "../../src/vllm/demo/boxes";

// ASCII mode's frames on the vLLM page (src/vllm/demo/boxes.ts): the window round the mock-up, titled,
// and the About drawer, titled by its heading, which steps back for screen readers; nothing of the app
// inside the window framed, not even what it adds later; all of it taken away with the mode. (jsdom
// lays nothing out: a frame here is the element the grid draws into.)

beforeAll(() => {
  // jsdom has no ResizeObserver; the frames only need one to exist.
  globalThis.ResizeObserver ??= class { observe(): void {} unobserve(): void {} disconnect(): void {} } as unknown as typeof ResizeObserver;
});

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
let off: (() => void) | null = null;
afterEach(() => {
  off?.();
  off = null;
  document.body.replaceChildren();
});

function page(): { main: HTMLElement; app: HTMLElement; about: HTMLElement } {
  const main = document.createElement("main");
  main.className = "vd-main";
  const app = document.createElement("div");
  app.id = "vdemo";
  app.className = "vdemo vdemo--full";
  const panel = document.createElement("section");
  panel.className = "vd-panel";
  const h3 = document.createElement("h3");
  h3.className = "vd-h";
  h3.textContent = "Active deployments";
  panel.append(h3);
  app.append(panel);
  main.append(app);
  const about = document.createElement("dialog");
  about.id = "vd-about";
  about.className = "vd-dialog vd-drawer";
  const head = document.createElement("h2");
  head.className = "vd-dialog__title";
  head.textContent = "About this mock-up";
  about.append(head);
  document.body.append(main, about);
  return { main, app, about };
}

describe("the vLLM page's frames in ASCII mode", () => {
  it("frames the window, titled, and the About drawer, titled by its heading, which steps back for screen readers", () => {
    const { main, about } = page();
    off = mountBoxes();
    expect(main.classList.contains("tui-box")).toBe(true);
    expect(main.firstElementChild?.className).toBe("box__frame");
    expect(main.dataset.title).toBe(WINDOW_TITLE);
    expect(about.firstElementChild?.className).toBe("box__frame");
    expect(about.dataset.title).toBe("about this mock-up");
    expect(about.querySelector("h2")!.classList.contains("vd-boxed-h")).toBe(true);
  });

  it("leaves the app inside the window as it is: none of its boxes framed, nor one it adds later", async () => {
    const { app } = page();
    off = mountBoxes();
    const card = document.createElement("article");
    card.className = "vd-card";
    app.append(card);
    const dlg = document.createElement("dialog");
    dlg.className = "vd-dialog";
    app.append(dlg);
    await tick();
    expect(app.querySelectorAll(".box__frame, .tui-box, .vd-boxed-h, [data-title]")).toHaveLength(0);
  });

  it("takes every frame, title and hidden heading away with the mode", () => {
    const { main, about } = page();
    const done = mountBoxes();
    done();
    expect(document.querySelectorAll(".box__frame, .tui-box, .vd-boxed-h")).toHaveLength(0);
    expect(main.dataset.title).toBeUndefined();
    expect(about.dataset.title).toBeUndefined();
  });
});
