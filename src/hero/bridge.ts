// The bridge page's hero in ASCII mode (src/hero/base.ts draws it): an issue's thread on the forge at
// the left, the agent over its queue in the middle, the isolated run at the right, each a plain frame
// on whole cells as the page's own are, joined by lines that leave one frame and end in an arrowhead
// at the next. A round is a request: someone mentions the agent in the thread; the webhook's job
// drops into the queue and through it; the run ticks in its own checkout (its clock, its progress,
// the diff, the quality passes); and a pull request comes back along the bottom into the same thread.

import { Canvas, G, LI, Path, type Round, type Scene } from "./base";

const AT: [number, number, number, number] = [0, 1.6, 3.0, 6.2];
const END = 8.0;
const SLOTS = 4;
const SPIN = "-\\|/";

type Cell = [number, number];
interface Comment { who: "other" | "you" | "agent"; text: string; bars: number[] }

/** A packet's way along a line of cells: through the cells' centres. */
const along = (pts: Cell[]): Path => new Path(pts.map(([c, r]) => [c + 0.5, r + 0.5]));

export function bridgeScene(): Scene {
  let W = 0, H = 0;
  let th = { c: 0, w: 0, h: 0 }, run = { c: 0, w: 0, h: 0 }, mid = { c: 0, w: 0 };
  /** The rows of the agent's box and the queue's (their top edges), and of the queue's first slot. */
  const AGENT = 0, QUEUE = 4, SLOT = QUEUE + 1;
  let pipeIn: Cell[] = [], pipeOut: Cell[] = [], back: Cell[] = [];
  let inPath = along([[0, 0], [1, 0]]), outPath = inPath, backPath = inPath;
  const thread: Comment[] = [0, 1, 2].map(() => ({ who: "other", text: "", bars: bars() }));
  let issue = 142, pr = 143, id = "3f2a", lines: number[] = [];

  function bars(): number[] { const a = 3 + Math.floor(Math.random() * 7); return [a, 2 + Math.floor(Math.random() * 6), Math.floor(Math.random() * 5)]; }

  function layout(w: number, h: number): void {
    W = w; H = h;
    // The frames stand on rows 0 to H - 3; the line back runs along the last row, under them.
    th = { c: 0, w: Math.round(W * 0.4), h: H - 2 };
    run = { c: 0, w: Math.round(W * 0.34), h: H - 2 };
    run.c = W - run.w;
    const gap = run.c - th.w;
    mid = { c: th.w + 2, w: gap - 4 };
    // Into the queue at its first slot, out of it at its last, each from the frame it leaves to the
    // cell before the one it reaches; back from under the run to under the thread.
    pipeIn = [[th.w, SLOT], [mid.c - 1, SLOT]];
    pipeOut = [[mid.c + mid.w, SLOT + SLOTS - 1], [run.c - 1, SLOT + SLOTS - 1]];
    const rx = run.c + Math.floor(run.w / 2), tx = Math.floor(th.w / 2);
    back = [[rx, th.h], [rx, H - 1], [tx, H - 1], [tx, th.h]];
    inPath = along(pipeIn); outPath = along(pipeOut); backPath = along(back);
  }

  function round(): Round {
    issue = 100 + Math.floor(Math.random() * 300);
    pr = issue + 1 + Math.floor(Math.random() * 8);
    id = Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0");
    lines = [0, 1, 2, 3, 4, 5].map(() => 3 + Math.floor(Math.random() * Math.max(4, run.w - 10)));
    return {
      wide: [`{t}  webhook  #${issue} @agent · signed · queued`, `{t}  worker   run-${id} · own checkout · tests ✓`, `{t}  bridge   PR #${pr} → #${issue} · answered`],
      narrow: [`{t} queued #${issue} @agent`, `{t} run-${id} · tests ✓`, `{t} PR #${pr} → #${issue}`],
    };
  }

  const mention = (): Comment => ({ who: "you", text: W >= 56 ? "@agent fix the build" : "@agent fix ci", bars: [] });
  const reply = (): Comment => ({ who: "agent", text: W >= 56 ? `PR #${pr} opened ✓` : `PR #${pr} ✓`, bars: [] });

  function done(): void {
    thread.push(mention(), reply());
    while (thread.length > 8) thread.shift();
  }

  function draw(cv: Canvas, sec: number, p: number, still: boolean): void {
    const phase = p < 0 ? -1 : p >= AT[3] ? 3 : p >= AT[2] ? 2 : p >= AT[1] ? 1 : 0;
    // The lines: into the queue, out to the run, and the way back along the bottom.
    cv.wire(phase === 0 || phase === 1 ? LI.entry : LI.wire, pipeIn, true);
    cv.wire(phase === 1 && p > AT[1] + 1.0 ? LI.entry : LI.wire, pipeOut, true);
    cv.wire(phase === 3 ? LI.g2 : LI.wire, back, true);
    // The thread: the comments so far, the round's typed in as they come.
    cv.box(phase === 0 || phase === 3 ? LI.g1 : LI.wire, 0, th.c, th.h, th.w, phase >= 0 ? `issue #${issue}` : "issue", LI.label);
    const list = [...thread];
    if (phase >= 0) list.push(mention());
    if (phase === 3 && p > AT[3] + 1.0) list.push(reply());
    const inner = th.w - 4, room = Math.floor((th.h - 2) / 2);
    list.slice(-room).forEach((cm, i, shown) => {
      const r = th.h - 2 - (shown.length - 1 - i) * 2;
      const c = th.c + 2;
      const newest = i === shown.length - 1 && phase >= 0;
      if (cm.who === "other") {
        cv.put(LI.wire, r, c, G("●"));
        let x = c + 2;
        for (const b of cm.bars) { for (let j = 0; j < b && x < c + inner; j++, x++) cv.put(LI.far, r, x, G("─")); x++; }
        return;
      }
      // Typed in: the mention through the first second, the reply as the pull request arrives.
      const typed = newest ? Math.floor((cm.who === "you" ? p : p - AT[3] - 1.0) * 30) : 99;
      cv.put(cm.who === "you" ? LI.entry : LI.hot, r, c, G("●"));
      const t = cm.text.slice(0, Math.max(0, typed));
      cv.text(cm.who === "you" ? LI.label : LI.g2, r, c + 2, t);
      if (cm.who === "you") cv.text(LI.entry, r, c + 2, t.slice(0, 6));
    });
    // The agent, over its queue: what it is doing, cyan as it is mentioned, amber while it works.
    const agentL = phase === 0 ? LI.entry : phase === 2 ? LI.warn : phase === 3 ? LI.g2 : LI.wire;
    cv.box(agentL, AGENT, mid.c, 3, mid.w, "agent", LI.label);
    const state = ["asked", "queued", "busy", "done"][phase] ?? "idle";
    cv.text(phase < 0 ? LI.label : agentL, AGENT + 1, mid.c + Math.floor((mid.w - state.length) / 2), state);
    // The queue: its slots, the round's job down through them.
    cv.box(phase === 1 ? LI.entry : LI.wire, QUEUE, mid.c, SLOTS + 2, mid.w, "queue", LI.label);
    for (let s = 0; s < SLOTS; s++) {
      const job = phase === 1 && Math.min(SLOTS - 1, Math.floor((p - AT[1]) / 0.25)) === s;
      for (let c = mid.c + 2; c < mid.c + mid.w - 2; c++) cv.put(job ? LI.entry : LI.far, SLOT + s, c, G(job ? "█" : "░"));
    }
    if (phase === 0 && p > 0.9) inPath.packet(cv, (p - 0.9) / 0.7, LI.entry);
    if (phase === 1 && p > AT[1] + 1.0) outPath.packet(cv, (p - AT[1] - 1.0) / 0.4, LI.entry);
    // The run: idle at rest; under way, its clock and spinner, its progress, the diff line by line,
    // then the quality passes ticked.
    const busy = phase === 2;
    cv.box(busy ? LI.warn : phase === 3 ? LI.g1 : LI.wire, 0, run.c, run.h, run.w, busy || phase === 3 ? `run-${id}` : "run", busy ? LI.warn : LI.label);
    const c = run.c + 2, iw = run.w - 4;
    if (busy) {
      const k = (p - AT[2]) / (AT[3] - AT[2]);
      const s = Math.floor((p - AT[2]) * 70);
      cv.text(LI.warn, 1, c, `${SPIN[Math.floor(sec * 8) % 4]} ${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`);
      for (let x = 0; x < iw; x++) cv.put(x < Math.floor(k * iw) ? LI.warn : LI.far, 2, c + x, G(x < Math.floor(k * iw) ? "▓" : "░"));
    } else if (phase === 3) {
      cv.text(LI.g2, 1, c, "done ✓");
      for (let x = 0; x < iw; x++) cv.put(LI.g1, 2, c + x, G("▓"));
    } else cv.text(LI.label, 1, c, Math.floor(sec) % 2 || still ? "idle ·" : "idle");
    const checks = ["tests", "review", "fix"];
    const diffRows = run.h - 2 - 3 - 3;
    if (phase >= 2) for (let j = 0; j < Math.min(diffRows, lines.length); j++) {
      if (phase === 2 && p < AT[2] + 0.4 + j * 0.3) break;
      const plus = j % 3 !== 2;
      cv.put(plus ? LI.g2 : LI.bad, 4 + j, c, G(plus ? "+" : "-"));
      for (let x = 0; x < Math.min(lines[j], iw - 2); x++) cv.put(LI.far, 4 + j, c + 2 + x, G("─"));
    }
    checks.forEach((name, j) => {
      const r = run.h - 4 + j;
      const ok = phase === 3 || (phase === 2 && p >= AT[2] + 1.4 + j * 0.55);
      cv.text(phase >= 2 ? LI.label : LI.far, r, c, name);
      if (phase >= 2) cv.put(ok ? LI.hot : LI.far, r, c + 7, G(ok ? "✓" : "·"));
    });
    // The answer: a pull request back along the bottom, into the thread.
    if (phase === 3 && p < AT[3] + 1.0) backPath.packet(cv, (p - AT[3]) / 1.0, LI.hot);
  }

  return { words: ["mention", "queue", "run", "reply"], at: AT, end: END, still: 7.9, layout, round, draw, done };
}
