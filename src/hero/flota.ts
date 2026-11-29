// Flota's hero in ASCII mode (src/hero/base.ts draws it): the fleet as plain frames on whole cells, as
// the page's own are: the project manager at the top, three section sessions under it, the merger
// under them and main along the bottom; another fleet's manager at the top right, on the channel
// between managers. The lines leave one frame and end in an arrowhead at the next. A round is a piece
// of work: the other fleet pings, and the manager hands out three tasks; each section works (amber),
// its commits filling in; the branches run into the merger, which rebases and tests them; and the
// merge lands on main, which moves on by a commit.

import { Canvas, G, LI, Path, type Round, type Scene } from "./base";

const AT: [number, number, number, number] = [0, 1.2, 4.0, 5.6];
const END = 7.4;
const NAMES = ["api", "ui", "docs"];
const COMMITS = 3, SPACING = 6;

type Cell = [number, number];
/** A line's cells without a leg of no length (where a fork's row is the one under the frame). */
const legs = (pts: Cell[]): Cell[] => pts.filter((q, i) => !i || q[0] !== pts[i - 1][0] || q[1] !== pts[i - 1][1]);
/** A packet's way along a line of cells: through the cells' centres. */
const along = (pts: Cell[]): Path => new Path(pts.map(([c, r]) => [c + 0.5, r + 0.5]));

export function flotaScene(): Scene {
  let W = 0, H = 0;
  let pm = { c: 0, w: 0 }, other = { c: 0, w: 0 }, mg = { r: 0, c: 0, w: 0 };
  let secs: { c: number; w: number; mid: number }[] = [];
  let secR = 0, mid = 0, rail = 0, fork: Cell = [0, 0], join: Cell = [0, 0];
  let tasks: Cell[][] = [], branches: Cell[][] = [], channel: Cell[] = [], drop: Cell[] = [];
  let taskPaths: Path[] = [], branchPaths: Path[] = [], channelPath = along([[0, 0], [1, 0]]), dropPath = channelPath;
  let finish = [2.4, 3.0, 3.6], hash = "a3f9c1", head = "";
  let nextPing = 3;

  function layout(w: number, h: number): void {
    W = w; H = h;
    // Rows: the managers (0 to 2), the tasks' fork, the sections, the branches' join, the merger,
    // the drop to main and main itself on the last row. A short picture keeps one row less of air.
    const tall = H >= 18;
    secR = tall ? 6 : 5;
    const mgR = tall ? 12 : 10;
    rail = H - 1;
    mid = Math.floor(W / 2);
    const sw = Math.min(14, Math.floor(W / 3) - 4);
    secs = [1 / 6, 1 / 2, 5 / 6].map((k, i) => { const m = i === 1 ? mid : Math.round(W * k); return { c: m - Math.floor(sw / 2), w: sw, mid: m }; });
    const pw = W >= 56 ? 12 : 10, ow = W >= 56 ? 11 : 10;
    pm = { c: mid - Math.floor(pw / 2), w: pw };
    other = { c: W - ow, w: ow };
    mg = { r: mgR, c: mid - Math.floor(pw / 2), w: pw };
    // The tasks fork under the manager, one straight down to the middle section; the branches join
    // over the merger, the middle one straight down into it.
    const forkR = tall ? 4 : 3, joinR = secR + (tall ? 4 : 3);
    fork = [mid, forkR]; join = [mid, joinR];
    tasks = secs.map((s) => legs([[mid, 3], [mid, forkR], [s.mid, forkR], [s.mid, secR - 1]]));
    branches = secs.map((s) => legs([[s.mid, secR + 3], [s.mid, joinR], [mid, joinR], [mid, mgR - 1]]));
    channel = [[pm.c + pm.w, 1], [other.c - 1, 1]];
    drop = [[mid, mgR + 3], [mid, rail - 1]];
    taskPaths = tasks.map(along); branchPaths = branches.map(along); channelPath = along(channel); dropPath = along(drop);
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

  /** Words centred in a frame's middle row. */
  const say = (cv: Canvas, l: number, r: number, c: number, w: number, s: string): void => cv.text(l, r, c + Math.floor((w - [...s].length) / 2), s);

  function draw(cv: Canvas, sec: number, p: number, still: boolean): void {
    const phase = p < 0 ? -1 : p >= AT[3] ? 3 : p >= AT[2] ? 2 : p >= AT[1] ? 1 : 0;
    // The lines: the channel between managers, the tasks out, the branches in, the drop to main.
    cv.wire(LI.far, channel);
    tasks.forEach((t) => cv.wire(phase === 0 ? LI.entry : LI.wire, t, true));
    cv.put(phase === 0 ? LI.entry : LI.wire, fork[1], fork[0], G("┼"));
    branches.forEach((b, i) => cv.wire(phase === 1 && p < finish[i] ? LI.warn : phase === 2 ? LI.warn : LI.wire, b, true));
    cv.put(phase === 2 ? LI.warn : LI.wire, join[1], join[0], G("┼"));
    if (drop[1][1] > drop[0][1]) cv.wire(phase === 3 ? LI.g2 : LI.wire, drop, true);
    else cv.put(phase === 3 ? LI.g2 : LI.wire, drop[0][1], mid, G("▼"));
    // main: a rail of commits along the bottom, its tip under the merger; it moves on by one with a merge.
    const shift = phase === 3 ? Math.min(1, Math.max(0, (p - AT[3] - 0.4) / 0.6)) * SPACING : 0;
    for (let c = 5; c < W; c++) cv.put(LI.wire, rail, c, G("─"));
    cv.text(LI.label, rail, 0, "main");
    for (let k = 0; ; k++) {
      const x = Math.floor(mid - k * SPACING - shift);
      if (x < 5) break;
      cv.put(k === 0 && phase !== 3 ? LI.g2 : LI.wire, rail, x, G(k === 0 && phase !== 3 ? "●" : "○"));
    }
    if (phase === 3 && shift >= SPACING) cv.put(LI.hot, rail, mid, G("●"));
    const tip = phase === 3 && shift >= SPACING ? hash : head || hash;
    if (mid + 3 + tip.length <= W) cv.text(LI.label, rail, mid + 3, tip);
    // The merger: amber while it rebases and tests.
    cv.box(phase === 2 ? LI.warn : LI.wire, mg.r, mg.c, 3, mg.w);
    say(cv, phase === 2 ? LI.warn : LI.label, mg.r + 1, mg.c, mg.w, phase === 2 ? (p - AT[2] < 0.9 ? "rebase" : "tests ✓") : "merger");
    // The managers: ours, and the other fleet's in violet.
    const pmL = phase === 0 ? LI.hot : phase >= 1 ? LI.g1 : LI.wire;
    cv.box(pmL, 0, pm.c, 3, pm.w, "pm", LI.label);
    say(cv, phase === 0 ? LI.hot : LI.label, 1, pm.c, pm.w, ["3 tasks", "waits", "merge", "done"][phase] ?? "idle");
    cv.box(LI.lab, 0, other.c, 3, other.w, "fleet b", LI.label);
    say(cv, LI.lab, 1, other.c, other.w, "pm");
    // The sections: amber while each works, its commits filling in; a tick when done.
    secs.forEach((s, i) => {
      const working = phase === 1 && p < finish[i];
      const ok = phase >= 1 && !working && phase < 3;
      cv.box(working ? LI.warn : ok ? LI.g1 : LI.wire, secR, s.c, 3, s.w, NAMES[i], working ? LI.warn : LI.label);
      const made = phase === 1 ? Math.min(COMMITS, Math.floor(((p - AT[1]) / (finish[i] - AT[1])) * (COMMITS + 0.999))) : phase === 2 ? COMMITS : 0;
      if (ok) say(cv, LI.hot, secR + 1, s.c, s.w, `${COMMITS} ✓`);
      else if (working) { const x = s.c + Math.floor((s.w - (COMMITS * 2 - 1)) / 2); for (let j = 0; j < COMMITS; j++) cv.put(j < made ? LI.warn : LI.far, secR + 1, x + j * 2, G(j < made ? "●" : "○")); }
      else say(cv, LI.far, secR + 1, s.c, s.w, "idle");
    });
    // The round's packets: the other fleet's ping, the tasks out, the branches in, the merge down to main.
    if (phase === 0) {
      channelPath.packet(cv, 1 - Math.min(1, p / 0.5), LI.lab);
      if (p > 0.4) taskPaths.forEach((t) => t.packet(cv, (p - 0.4) / 0.7, LI.entry));
    }
    if (phase === 2) branchPaths.forEach((b) => b.packet(cv, (p - AT[2]) / 0.8, LI.warn));
    if (phase === 3 && p < AT[3] + 0.4) dropPath.packet(cv, (p - AT[3]) / 0.4, LI.hot);
    // At rest, now and then, the managers talk.
    if (p < 0 && !still) {
      if (sec > nextPing + 1.2) nextPing = sec + 4 + Math.random() * 5;
      const k = (sec - nextPing) / 1.0;
      if (k >= 0 && k <= 1) channelPath.packet(cv, k < 0.5 ? k * 2 : 1 - (k - 0.5) * 2, LI.lab);
    }
  }

  return { words: ["plan", "sections", "merge", "main"], at: AT, end: END, still: 6.8, layout, round, draw, done };
}
