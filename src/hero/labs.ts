// The labs page's hero in ASCII mode (src/hero/base.ts draws it): a port typed at the top, the edge
// router (NAT 1) at the left, the lab routers as a stack in the middle (the lab the port names in
// front, the rest behind it), and that lab's machines at the right, each a plain frame on whole cells
// as the page's own are. A round is one connection: the port is typed, its first three digits light
// in the routers' orange and the edge router sends it to that lab's router, port unchanged; the last
// two light in the machines' green and the lab's router sends it to that machine; the answer goes
// back through both.

import { Canvas, G, LI, Path, type Round, type Scene } from "./base";

const AT: [number, number, number, number] = [0, 1.4, 2.6, 4.0];
const END = 6.0;
const MACHINES: [number, string][] = [[1, "AD"], [2, "SIEM"], [3, "W10"], [5, "mail"]];

type Cell = [number, number];
/** A packet's way along a line of cells: through the cells' centres. */
const along = (pts: Cell[]): Path => new Path(pts.map(([c, r]) => [c + 0.5, r + 0.5]));
const two = (n: number): string => String(n).padStart(2, "0");

export function labsScene(): Scene {
  let W = 0, H = 0;
  /** The boxes: the edge router, the front of the routers' stack, the lab; their columns and widths. */
  let ew = 0, rc = 0, rw = 0, lc = 0, lw = 0;
  const TOP = 2, BOX_H = 5, MID = TOP + 2;
  let lab = 143, mm = 2, role = "SIEM", connections = 0;
  let toRouter: Cell[] = [], toLab: Cell[] = [];
  let inA = along([[0, 0], [1, 0]]), inB = inA, outA = inA, outB = inA;

  const machineRow = (i: number): number => TOP + 2 + i * Math.max(1, Math.floor((H - TOP - 3) / MACHINES.length));

  function layout(w: number, h: number): void {
    W = w; H = h;
    ew = Math.max(11, Math.round(W * 0.22));
    rw = ew;
    rc = ew + 3;
    lc = rc + rw + 2 + 3;
    lw = W - lc;
    wires();
  }

  function wires(): void {
    const i = Math.max(0, MACHINES.findIndex(([n]) => n === mm));
    const mr = machineRow(i);
    toRouter = [[ew, MID], [rc - 1, MID]];
    toLab = [[rc + rw + 2, MID], [lc - 2, MID], [lc - 2, mr], [lc - 1, mr]];
    inA = along(toRouter); inB = along(toLab);
    outB = along([...toLab].reverse()); outA = along([...toRouter].reverse());
  }

  function round(): Round {
    lab = 101 + Math.floor(Math.random() * 151);
    [mm, role] = MACHINES[Math.floor(Math.random() * MACHINES.length)];
    wires();
    const port = `${lab}${two(mm)}`;
    return {
      wide: [`{t}  edge     :${port} → lab ${lab} · port unchanged`, `{t}  lab ${lab}  :${port} → .${two(mm)} ${role}`, `{t}  reply    .${two(mm)} → you · back through both NATs`],
      narrow: [`{t} :${port} → lab ${lab}`, `{t} → .${two(mm)} ${role}`, `{t} reply ✓`],
    };
  }

  function done(): void { connections++; }

  function draw(cv: Canvas, sec: number, p: number, still: boolean): void {
    const phase = p < 0 ? -1 : p >= AT[3] ? 3 : p >= AT[2] ? 2 : p >= AT[1] ? 1 : 0;
    // The port, typed: the lab's three digits in the routers' orange, the machine's two in green.
    const port = `${lab}${two(mm)}`;
    const typed = phase < 0 ? 0 : phase > 0 ? 5 : Math.min(5, Math.floor(p * 6));
    cv.text(LI.label, 0, 0, "you ▸ lab-gw:");
    const c0 = 13;
    for (let k = 0; k < 5; k++) {
      const ch = k < typed ? port[k] : "·";
      const lit = k < 3 ? phase >= 1 || (phase === 0 && k < typed) : phase >= 2 || (phase === 0 && k < typed);
      cv.put(k >= typed ? LI.far : k < 3 ? (lit ? LI.bad : LI.label) : lit ? LI.g2 : LI.label, 0, c0 + k, G(ch));
    }
    if (phase === 3) cv.text(LI.g2, 0, c0 + 6, W >= 56 ? "connected ✓" : "✓");
    else if (phase < 0) cv.text(LI.label, 0, c0 + 6, still || Math.floor(sec) % 2 ? "" : "_");
    if (phase === 0) cv.put(LI.entry, 1, Math.floor(ew / 2), G("▼"));

    // The edge router, NAT 1: which lab.
    const edgeL = phase === 1 ? LI.bad : phase === 0 ? LI.entry : phase === 3 ? LI.g1 : LI.wire;
    cv.box(edgeL, TOP, 0, BOX_H, ew, "NAT 1", phase === 1 ? LI.bad : LI.label);
    cv.text(phase >= 1 ? LI.bad : LI.far, MID, 2, phase >= 1 ? `→ ${lab}` : "→ lab");

    // The lab routers: the rest of the stack behind, lab NNN in front.
    for (const k of [2, 1]) cv.box(LI.far, TOP + k, rc + k, BOX_H, rw, "", LI.far);
    for (let r = TOP + 1; r < TOP + BOX_H - 1; r++) for (let c = rc + 1; c < rc + rw - 1; c++) cv.erase(r, c);
    const routerL = phase === 2 ? LI.bad : phase === 1 ? LI.lab : phase === 3 ? LI.g1 : LI.wire;
    cv.box(routerL, TOP, rc, BOX_H, rw, phase >= 1 ? `lab ${lab}` : "lab NNN", phase === 2 ? LI.bad : LI.label);
    cv.text(phase >= 2 ? LI.g2 : LI.far, MID, rc + 2, phase >= 2 ? `→ .${two(mm)}` : "→ .MM");

    // The lab: its machines, the one the port names lit as the connection reaches it.
    const labL = phase === 2 || phase === 3 ? LI.g1 : LI.wire;
    cv.box(labL, TOP, lc, H - TOP, lw, phase >= 1 ? `VLAN ${lab}` : "VLAN NNN", LI.label);
    MACHINES.forEach(([n, name], i) => {
      const r = machineRow(i);
      if (r >= H - 1) return;
      const hit = n === mm && (phase === 3 || (phase === 2 && p > AT[2] + 0.9));
      cv.text(hit ? LI.hot : LI.label, r, lc + 2, `.${two(n)} ${name}`);
      if (hit && lw >= 16) cv.put(LI.hot, r, lc + lw - 3, G("●"));
    });
    if (H - 2 > machineRow(MACHINES.length - 1) && lw >= 20) cv.text(LI.far, H - 2, lc + 2, `${connections} served`);

    // The lines and the packet: in through NAT 1 and NAT 2, back the same way.
    cv.wire(phase === 1 ? LI.bad : LI.wire, toRouter, true);
    cv.wire(phase === 2 ? LI.g2 : LI.wire, toLab, true);
    if (phase === 1 && p > AT[1] + 0.3) inA.packet(cv, (p - AT[1] - 0.3) / 0.7, LI.bad);
    if (phase === 2) inB.packet(cv, (p - AT[2]) / 0.9, LI.g2);
    if (phase === 3) {
      const k = (p - AT[3]) / 1.4;
      if (k < 0.55) outB.packet(cv, k / 0.55, LI.hot); else outA.packet(cv, (k - 0.55) / 0.45, LI.hot);
    }
  }

  return { words: ["port", "which lab", "which machine", "back"], at: AT, end: END, still: 3.6, layout, round, draw, done };
}
