import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { mountBoxes } from "../../src/vllm/demo/boxes";

// ASCII mode's frames for the vLLM mock-up (src/vllm/demo/boxes.ts): every box framed as it comes,
// its heading the frame's title, framed again when the app redraws its children, and all of it taken
// away with the mode. (jsdom lays nothing out: a frame here is the element the grid draws into.)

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

function app(): HTMLElement {
  const root = document.createElement("div");
  root.className = "vdemo";
  const panel = document.createElement("section");
  panel.className = "vd-panel";
  const h3 = document.createElement("h3");
  h3.className = "vd-h";
  h3.textContent = "Active deployments";
  panel.append(h3, document.createElement("div"));
  root.append(panel);
  document.body.append(root);
  return root;
}

describe("the vLLM mock-up's frames in ASCII mode", () => {
  it("frames the boxes there are, titled by their heading, which steps back for screen readers", () => {
    app();
    off = mountBoxes();
    const panel = document.querySelector<HTMLElement>(".vd-panel")!;
    expect(panel.classList.contains("tui-box")).toBe(true);
    expect(panel.firstElementChild?.className).toBe("box__frame");
    expect(panel.dataset.title).toBe("active deployments");
    expect(panel.querySelector("h3")!.classList.contains("vd-boxed-h")).toBe(true);
  });

  it("frames a box the app adds later (a card, a dialog), and lets go of one it removes", async () => {
    const root = app();
    off = mountBoxes();
    const card = document.createElement("article");
    card.className = "vd-card";
    card.textContent = "model-b";
    root.append(card);
    await tick();
    expect(card.querySelectorAll(":scope > .box__frame")).toHaveLength(1);
    expect(card.dataset.title).toBeUndefined();
    card.remove();
    await tick();
    expect(card.classList.contains("tui-box")).toBe(false);
  });

  it("draws a box's frame again when the app replaces the box's children", async () => {
    app();
    off = mountBoxes();
    const panel = document.querySelector<HTMLElement>(".vd-panel")!;
    panel.replaceChildren(document.createElement("p"));
    await tick();
    expect(panel.querySelectorAll(":scope > .box__frame")).toHaveLength(1);
  });

  it("takes every frame, title and hidden heading away with the mode", () => {
    app();
    const done = mountBoxes();
    done();
    const panel = document.querySelector<HTMLElement>(".vd-panel")!;
    expect(document.querySelectorAll(".box__frame, .tui-box, .vd-boxed-h")).toHaveLength(0);
    expect(panel.dataset.title).toBeUndefined();
  });
});
