// The vLLM mock-up's hero in ASCII mode (src/hero/base.ts draws it): the host's four GPUs as tall
// lit columns, each filled from the bottom by the engines resident on it, in shades by the light,
// under the gateway that clients reach along a lane from the left. At rest the running engines are
// asked now and then, a request down a route and the tokens back up it. A round is a request for a
// model that is not running: the gateway admits it and keeps the client's stream alive; the manager
// places it on the card with the most room, evicting an idle on-demand engine if it must; the engine
// cold-starts, its memory filling in amber until it is measured from its log; then it serves, the
// tokens streaming back to the client.

import { Canvas, G, LI, Path, TAIL, norm, type Round, type Scene } from "./base";

interface Resident { name: string; util: number; lazy: boolean }

const MODELS = ["model-b", "model-c", "model-d", "model-e", "model-a-moe", "embed-8b"];
const CEILING = 0.95;
const AT: [number, number, number, number] = [0, 1.2, 2.4, 5.0];
const END = 7.0;

export function vllmScene(): Scene {
  // The cards: what is resident on each, bottom first. Two engines pinned, one on demand, one card free.
  const gpus: Resident[][] = [[{ name: "qwen3-32b", util: 0.74, lazy: false }], [{ name: "llama-3.3-70b", util: 0.91, lazy: false }], [{ name: "embed-8b", util: 0.23, lazy: true }], []];
  let W = 0, H = 0;
  let gw = { r: 0, c: 0, w: 0, h: 3 };
  let cols: { c: number; w: number }[] = [];
  let top = 0, bot = 0;
  let lane: Path = new Path([[0, 0], [1, 0]]), gx = 0;
  let routes: Path[] = [];
  // The round: the model asked for, the card it goes on, what it evicts there, its measured util.
  let ask = { name: "", util: 0, gpu: 0, evict: [] as Resident[], start: 0, tokens: 0 };
  let used = 0;
  // Idle traffic: a request to a running engine, down and back up.
  const runs: { gpu: number; at: number }[] = [];
  let nextRun = 1;

  const free = (g: number): number => CEILING - gpus[g].reduce((a, r) => a + r.util, 0);

  function layout(w: number, h: number): void {
    W = w; H = h;
    const gw0 = Math.round(W * 0.36);
    gw = { r: 0, c: Math.floor((W - gw0) / 2) + 4, w: gw0, h: 3 };
    const gap = W >= 56 ? 3 : 2;
    const cw = Math.floor((W - 3 * gap - 2) / 4);
    const left = W - (4 * cw + 3 * gap);
    cols = [0, 1, 2, 3].map((i) => ({ c: left + i * (cw + gap), w: cw }));
    top = H >= 14 ? 5 : 4;
    bot = H - 2;
    // The clients' lane: in from the left edge along the gateway's middle row. Under the gateway a
    // bus, a drop from it to each card.
    lane = new Path([[0.5, 1.5], [gw.c - 0.5, 1.5]]);
    gx = gw.c + Math.floor(gw.w / 2) + 0.5;
    routes = cols.map((col) => { const x1 = col.c + Math.floor(col.w / 2) + 0.5; return new Path([[gx, gw.h - 0.5], [gx, gw.h + 0.5], [x1, gw.h + 0.5], [x1, top + 0.5]]); });
  }

  /** The bus under the gateway and the drops to the cards, in `l`; the drop to card `only` alone if given. */
  function bus(cv: Canvas, l: number, only = -1): void {
    const xs = cols.map((col) => col.c + Math.floor(col.w / 2));
    const g = Math.floor(gx), r = gw.h;
    const from = only < 0 ? xs[0] : Math.min(g, xs[only]), to = only < 0 ? xs[3] : Math.max(g, xs[only]);
    for (let c = from; c <= to; c++) {
      const drop = only < 0 ? xs.includes(c) : c === xs[only];
      const up = c === g;
      const ch = drop && up ? "┼" : c === from ? (up ? "└" : "┌") : c === to ? (up ? "┘" : "┐") : drop ? "┬" : up ? "┴" : "─";
      cv.put(l, r, c, G(drop && up && from === to ? "│" : ch));
    }
    for (const [i, x] of xs.entries()) if (only < 0 || i === only) for (let rr = r + 1; rr < top; rr++) cv.put(l, rr, x, G("│"));
  }

  function round(): Round {
    const name = MODELS[Math.floor(Math.random() * MODELS.length)];
    const util = Math.round((0.3 + Math.random() * 0.28) * 100) / 100;
    let gpu = 0;
    for (let g = 1; g < 4; g++) if (free(g) > free(gpu)) gpu = g;
    // Not room enough on the freest card: the idle on-demand engines go there, oldest first, or on
    // the card that has them.
    if (free(gpu) < util) {
      const withLazy = [0, 1, 2, 3].filter((g) => gpus[g].some((r) => r.lazy)).sort((a, b) => free(b) + gpus[b].filter((r) => r.lazy).reduce((s, r) => s + r.util, 0) - (free(a) + gpus[a].filter((r) => r.lazy).reduce((s, r) => s + r.util, 0)));
      if (withLazy.length) gpu = withLazy[0];
    }
    const evict: Resident[] = [];
    let room = free(gpu);
    for (const r of gpus[gpu]) { if (room >= util) break; if (r.lazy) { evict.push(r); room += r.util; } }
    ask = { name, util: Math.min(util, Math.round(room * 100) / 100), gpu, evict, start: 20 + Math.floor(Math.random() * 60), tokens: 128 * (2 + Math.floor(Math.random() * 6)) };
    const out = evict.length ? `evicts ${evict[0].name}` : `${ask.util.toFixed(2)} of 0.95`;
    return {
      wide: [`{t}  manager  ${name} → gpu${gpu} · ${out}`, `{t}  engine   up in ${ask.start} s · minUtil ${ask.util.toFixed(2)}`, `{t}  gateway  200 · ${ask.tokens} tokens streamed`],
      narrow: [`{t} ${name} → gpu${gpu}${evict.length ? " ×1" : ""}`, `{t} up in ${ask.start} s · ${ask.util.toFixed(2)}`, `{t} 200 · ${ask.tokens} tokens`],
    };
  }

  function done(): void {
    const g = gpus[ask.gpu];
    for (const e of ask.evict) g.splice(g.indexOf(e), 1);
    g.push({ name: ask.name, util: ask.util, lazy: true });
    used = ask.gpu;
  }

  function draw(cv: Canvas, _sec: number, p: number, still: boolean): void {
    const rows = bot - top + 1;
    const phase = p < 0 ? -1 : p >= AT[3] ? 3 : p >= AT[2] ? 2 : p >= AT[1] ? 1 : 0;
    // The lane and the routes, faint; the round's own route in its colour once it is placed.
    lane.draw(cv, LI.wire, 1, true);
    cv.text(LI.label, 0, 0, W >= 56 ? "clients" : "api");
    bus(cv, LI.wire);
    if (phase >= 1) bus(cv, phase === 3 ? LI.g2 : LI.warn, ask.gpu);
    // The gateway: a raised box, its name on its middle row; cyan while it holds a request.
    cv.frame(gw.r, gw.c, gw.h, gw.w, 1, phase === 0 && p > 0.7 ? LI.entry : -1);
    const name = phase >= 0 && phase < 3 ? ask.name : "gateway";
    cv.text(phase >= 0 && phase < 3 ? LI.entry : LI.label, 1, gw.c + Math.floor((gw.w - name.length) / 2), name.slice(0, gw.w - 4));
    // The cards: each a lit column, its residents filling it from the bottom, the 95 % ceiling a
    // dotted lid; the scan of the place phase passes over them, the chosen one's lid amber.
    cols.forEach((col, i) => {
      const scan = phase === 1 && Math.floor(((p - AT[1]) / 0.7) * 4) === i;
      const chosen = phase >= 1 && i === ask.gpu;
      // The stack, bottom up: each resident's share of the rows; an evicted one drains red through
      // the place phase, the new one fills amber through the start phase, then is green.
      const stack: { util: number; l: number }[] = [];
      for (const r of gpus[i]) {
        if (phase >= 1 && chosen && ask.evict.includes(r)) { const k = phase === 1 ? 1 - Math.min(1, (p - AT[1] - 0.4) / 0.8) : 0; if (k > 0) stack.push({ util: r.util * k, l: LI.bad }); continue; }
        stack.push({ util: r.util, l: -1 });
      }
      if (chosen && phase >= 2) {
        const k = phase === 2 ? Math.min(1, (p - AT[2]) / (AT[3] - AT[2] - 0.4)) : 1;
        // A cold start overshoots a little before the log says what it holds.
        const over = phase === 2 ? Math.sin(Math.min(1, k) * Math.PI) * 0.06 : 0;
        stack.push({ util: ask.util * k + over, l: phase === 2 ? LI.warn : -1 });
      }
      let filled = 0;
      for (let r = bot; r >= top; r--) {
        const y = ((bot - r + 0.5) / rows) * 2 - 1; // -1 at the bottom, 1 at the top
        const lvl = (bot - r) / rows; // the row's floor, as a share of the card
        let at = 0, owner = -1, l = -1, whole = true, part = 0;
        for (let s = 0; s < stack.length; s++) {
          const end = at + stack[s].util;
          if (lvl < end) { owner = s; l = stack[s].l; if (end < lvl + 1 / rows) { whole = false; part = (end - lvl) * rows; } break; }
          at = end;
        }
        for (let c = col.c; c < col.c + col.w; c++) {
          const u = ((c + 0.5 - col.c) / col.w) * 2 - 1;
          const n = norm([u, -y * 0.08 + (r === top ? 0.4 : 0), Math.sqrt(Math.max(0.02, 1 - u * u))]);
          if (owner >= 0 && whole) {
            // Alternate residents a step apart in light, so the stack reads as engines.
            cv.fill(r, c, n, owner % 2 ? 0.8 : 1, l);
            filled = Math.max(filled, 1);
          } else if (owner >= 0) {
            cv.eighth(l >= 0 ? l : LI.g2, r, c, part);
            if (part < 0.13) cv.lit(r, c, n, 0.4);
          } else if (r === top) cv.put(chosen && phase <= 2 ? LI.warn : LI.far, r, c, G("┄"));
          else cv.lit(r, c, n, scan ? 0.75 : 0.42, scan ? LI.warn : -1);
        }
      }
      const label = `gpu${i}`;
      cv.text(chosen && phase >= 1 ? (phase === 3 ? LI.hot : LI.warn) : LI.label, H - 1, col.c + Math.floor((col.w - label.length) / 2), label);
      if (scan) cv.put(LI.warn, top - 1, col.c + Math.floor(col.w / 2), G("▼"));
    });
    // The round's request: in along the lane, held at the gateway with keepalives going back while the
    // engine starts, then the tokens up the route and out along the lane.
    const route = routes[ask.gpu];
    if (phase === 0) lane.packet(cv, Math.min(1, p / 0.7), LI.entry);
    if (phase === 1 && p > AT[1] + 0.8) route.packet(cv, Math.min(1, (p - AT[1] - 0.8) / 0.4), LI.entry);
    if (phase >= 1 && phase <= 2) {
      // SSE comment keepalives back to the client: a colon down the lane every half second.
      const k = ((p - AT[1]) % 0.5) / 0.5;
      lane.packet(cv, 1 - k, LI.entry, G(":"));
    }
    if (phase === 3) for (let j = 0; j < 7; j++) {
      const s = (p - AT[3] - j * 0.18) / 1.0;
      if (s < 0 || s > 2) continue;
      if (s <= 1) { const [x, y] = route.at(1 - s); cv.put(LI.hot, Math.floor(y), Math.floor(x), TAIL); } else { const [x, y] = lane.at(2 - s); cv.put(LI.hot, Math.floor(y), Math.floor(x), TAIL); }
    }
    // At rest: the running engines asked now and then.
    if (!still && p < 0) {
      if (_sec >= nextRun && runs.length < 2) {
        const live = [0, 1, 2, 3].filter((g) => gpus[g].length);
        runs.push({ gpu: live.length ? live[Math.floor(Math.random() * live.length)] : used, at: _sec });
        nextRun = _sec + 0.8 + Math.random() * 1.6;
      }
      for (let j = runs.length - 1; j >= 0; j--) {
        const k = (_sec - runs[j].at) / 2.6;
        if (k >= 1) { runs.splice(j, 1); continue; }
        const r = routes[runs[j].gpu];
        if (k < 0.3) lane.packet(cv, k / 0.3, LI.entry);
        else if (k < 0.55) r.packet(cv, (k - 0.3) / 0.25, LI.entry);
        else if (k < 0.75) { const [x, y] = r.at(1 - (k - 0.55) / 0.2); cv.put(LI.hot, Math.floor(y), Math.floor(x), TAIL); }
        else { const [x, y] = lane.at(1 - (k - 0.75) / 0.25); cv.put(LI.hot, Math.floor(y), Math.floor(x), TAIL); }
      }
    } else runs.length = 0;
  }

  return { words: ["admit", "place", "start", "serve"], at: AT, end: END, still: 6.0, layout, round, draw, done };
}
