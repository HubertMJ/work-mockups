// Flota's hero in ASCII mode (src/hero/base.ts draws it): the fleet as lit spheres, the project
// manager at the top, three section sessions under it, the merger under them and main along the
// bottom; another fleet's manager at the top right, on the channel between managers. A round is a
// piece of work: the other fleet pings, and the manager hands out three tasks; each section works
// (amber), its commits stepping down its branch; the branches run into the merger, which rebases and
// tests them; and the merge lands on main, which moves on by a commit.

import { Canvas, G, LI, Path, type Round, type Scene } from "./base";

const AT: [number, number, number, number] = [0, 1.2, 4.0, 5.6];
const END = 7.4;
const NAMES = ["api", "ui", "docs"];
const COMMITS = 3, SPACING = 6;

export function flotaScene(): Scene {
  let W = 0, H = 0;
  let pm = { r: 0, c: 0, R: 0 }, other = { r: 0, c: 0, R: 0 };
  let secs: { r: number; c: number; R: number }[] = [];
  let mg = { r: 0, c: 0, w: 0 }, dropX = 0;
  let tasks: Path[] = [], branches: Path[] = [], channel = new Path([[0, 0], [1, 0]]), drop = channel;
  let finish = [2.4, 3.0, 3.6], hash = "a3f9c1", head = "";
  let nextPing = 3;

  function layout(w: number, h: number): void {
    W = w; H = h;
    const R = H >= 18 ? 3 : 2.2;
    pm = { r: R + 0.2, c: Math.round(W * 0.42), R };
    const oR = Math.max(1.5, R * 0.6);
    other = { r: pm.r, c: W - 2 * oR - 1, R: oR };
    const mr = H - 6;
    const sr = (pm.r + R + mr) / 2;
    const sR = Math.max(1.2, Math.min(R * 0.7, (mr - (pm.r + R)) / 2 - 0.8));
    secs = [0.12, 0.42, 0.72].map((k) => ({ r: sr, c: Math.round(W * k), R: sR }));
    const mw = Math.round(W * 0.3);
    mg = { r: mr, c: pm.c - Math.floor(mw / 2), w: mw };
    dropX = pm.c + 0.5;
    channel = new Path([[other.c - 2 * oR - 0.5, Math.floor(pm.r) + 0.5], [pm.c + 2 * R + 0.5, Math.floor(pm.r) + 0.5]]);
    tasks = secs.map((s) => new Path([[pm.c + 0.5 + (s.c - pm.c) * 0.35, pm.r + R - 0.2], [s.c + 0.5, s.r - s.R + 0.2]]));
    branches = secs.map((s) => {
      const top: [number, number] = [s.c + 0.5, s.r + s.R + 0.3];
      if (Math.abs(s.c - pm.c) < 2) return new Path([top, [s.c + 0.5, mr - 0.5 + 1]]);
      const edge = s.c < pm.c ? mg.c - 0.5 : mg.c + mg.w - 0.5;
      return new Path([top, [s.c + 0.5, mr + 1.5], [edge, mr + 1.5]]);
    });
    drop = new Path([[dropX, mr + 2.5], [dropX, H - 0.5]]);
  }

  function round(): Round {
    // The sections finish one after another, in no set order.
    finish = [2.0, 2.7, 3.4].map((t) => t + Math.random() * 0.4).sort(() => Math.random() - 0.5);
    head = hash;
    hash = Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0");
    return {
      wide: ["{t}  pm       3 tasks → api · ui · docs, by name", "{t}  merger   3 branches rebased · tests ✓", `{t}  main     ${hash} merged · fleet idle`],
      narrow: ["{t} pm → api · ui · docs", "{t} merger 3 branches ✓", `{t} main ${hash}`],
    };
  }

  function done(): void { head = ""; }

  function draw(cv: Canvas, sec: number, p: number, still: boolean): void {
    const phase = p < 0 ? -1 : p >= AT[3] ? 3 : p >= AT[2] ? 2 : p >= AT[1] ? 1 : 0;
    // The wires: the channel between managers (dotted), the tasks' lines, the branches, the drop to main.
    channel.draw(cv, LI.far, 1, true);
    tasks.forEach((t) => t.draw(cv, phase === 0 ? LI.entry : LI.wire));
    branches.forEach((b, i) => b.draw(cv, phase === 1 && p - AT[1] < finish[i] - AT[1] ? LI.warn : phase === 2 ? LI.warn : LI.wire));
    drop.draw(cv, phase === 3 ? LI.g2 : LI.wire);
    // main: a rail of commits along the bottom, its tip under the merger; it moves on by one with a merge.
    const rail = H - 1;
    const shift = phase === 3 ? Math.min(1, Math.max(0, (p - AT[3] - 0.4) / 0.6)) * SPACING : 0;
    for (let c = 5; c < W; c++) cv.put(LI.wire, rail, c, G("─"));
    cv.text(LI.label, rail, 0, "main");
    for (let k = 0; ; k++) {
      const x = Math.floor(dropX - k * SPACING - shift);
      if (x < 5) break;
      cv.put(k === 0 && phase !== 3 ? LI.g2 : LI.wire, rail, x, G(k === 0 && phase !== 3 ? "●" : "○"));
    }
    if (phase === 3 && shift >= SPACING) cv.put(LI.hot, rail, Math.floor(dropX), G("●"));
    const tip = phase === 3 && shift >= SPACING ? hash : head || hash;
    if (Math.floor(dropX) + 3 + tip.length <= W) cv.text(LI.label, rail, Math.floor(dropX) + 3, tip);
    // The merger: a raised box; amber while it rebases and tests.
    cv.frame(mg.r, mg.c, 3, mg.w, 1, phase === 2 ? LI.warn : -1);
    const say = phase === 2 ? (p - AT[2] < 0.9 ? "rebase" : "tests ✓") : "merger";
    cv.text(phase === 2 ? LI.warn : LI.label, mg.r + 1, mg.c + Math.floor((mg.w - say.length) / 2), say);
    // The managers: ours, and the other fleet's in violet.
    cv.sphere(pm.r, pm.c, pm.R, phase === 0 ? 1.25 : 1);
    cv.text(phase === 0 ? LI.hot : LI.label, Math.floor(pm.r), pm.c + Math.ceil(2 * pm.R) + 2, "pm");
    cv.sphere(other.r, other.c, other.R, 1, LI.lab);
    if (other.r + other.R + 1 < secs[0].r - 1) cv.text(LI.label, Math.floor(other.r + other.R + 1), other.c - 3, "fleet b");
    // The sections: amber while each works, its commits stepping down its branch; a tick when done.
    secs.forEach((s, i) => {
      const working = phase === 1 && p < finish[i];
      cv.sphere(s.r, s.c, s.R, 1, working ? LI.warn : -1);
      const ok = phase >= 1 && !working;
      cv.text(working ? LI.warn : LI.label, Math.floor(s.r), s.c + Math.ceil(2 * s.R) + 2, NAMES[i] + (ok && phase < 3 ? " ✓" : ""));
      // Its commits on the branch: one by one as it works, then into the merger.
      const made = phase === 1 ? Math.min(COMMITS, Math.floor(((p - AT[1]) / (finish[i] - AT[1])) * (COMMITS + 0.999))) : phase === 2 ? COMMITS : 0;
      for (let j = 0; j < made; j++) {
        let at = (j + 1) / (COMMITS + 1);
        if (phase === 2) at = Math.min(1, at + Math.max(0, (p - AT[2]) / 0.8) * (1 - at));
        if (at >= 1) continue;
        const [x, y] = branches[i].at(at);
        cv.put(working ? LI.warn : LI.g2, Math.floor(y), Math.floor(x), G("●"));
      }
    });
    // The round's packets: the other fleet's ping, the tasks out, the merge down to main.
    if (phase === 0) {
      channel.packet(cv, Math.min(1, p / 0.5), LI.lab);
      if (p > 0.4) tasks.forEach((t) => t.packet(cv, (p - 0.4) / 0.7, LI.entry));
    }
    if (phase === 3 && p < AT[3] + 0.4) drop.packet(cv, (p - AT[3]) / 0.4, LI.hot);
    // At rest, now and then, the managers talk.
    if (p < 0 && !still) {
      if (sec > nextPing + 1.2) nextPing = sec + 4 + Math.random() * 5;
      const k = (sec - nextPing) / 1.0;
      if (k >= 0 && k <= 1) channel.packet(cv, k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2, LI.lab);
    }
  }

  return { words: ["plan", "sections", "merge", "main"], at: AT, end: END, still: 6.8, layout, round, draw, done };
}
