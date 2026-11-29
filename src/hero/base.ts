// The heroes of the /work/ pages in ASCII mode (mounted by each page as the mode's extras), as the
// landing page has its cluster: a small picture of what the page describes, drawn in characters on
// the page's own cell grid and rebuilt from maths every frame, 30 a second, text in a <pre> a colour.
// This file is what the three share: the cells and their layers, the light and the shapes it lights
// (a sphere, a column, a raised box: each cell's brightness its character's density, in five
// greens), the lines and the packets that ride them, the caption of the round's phases with its
// pause control, the log typed under the picture as the phases happen, the sizing, and the loop.
// Each page's picture is a Scene (src/hero/bridge.ts, flota.ts): it lays itself out for a
// size and draws a frame for a moment of its round; a click plays a round, and one plays of its own
// now and then.
//
// Beside the title where the screen is wide (flush with the column's right edge on the description
// pages, the app's top right on the mock-up), under it where it is not, never on a phone. Nothing while off
// screen, in a hidden tab, paused by the visitor, or under reduced motion (one still frame then). No
// canvas, no WebGL, no HTML strings, no inline styles but the sizes set through CSSOM; text nodes only.

import { gridWidth } from "../ascii/tui";

export const FPS = 30;
const CELL_W = 8, ROW_H = 16;
/** The screen's width in cells from which the picture stands beside the title (1440 px). */
const SIDE = 180;

export type V3 = [number, number, number];
export const norm = ([x, y, z]: V3): V3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
/** A glyph's code, as the cells keep it. */
export const G = (s: string): number => s.charCodeAt(0);

/** The layers, each a <pre> of its own colour (hero.css), the same set for every scene: the far
 * dots, the wires, five greens by brightness, the labels, and the roles' colours (a request, work
 * under way, the other fleet, a stop, a result). */
export const LAYERS = ["far", "wire", "g0", "g1", "g2", "g3", "g4", "label", "entry", "warn", "lab", "bad", "hot"] as const;
export type Layer = (typeof LAYERS)[number];
export const LI: Record<Layer, number> = Object.fromEntries(LAYERS.map((l, i) => [l, i])) as Record<Layer, number>;
const GREENS = [LI.g0, LI.g1, LI.g2, LI.g3, LI.g4];
/** Brightness at which each green begins. */
const STEPS = [0, 0.2, 0.45, 0.75, 0.9];
/** The density ramp (0 a space), the shade a fill takes by its light, and a fill's top row in eighths. */
const RAMP = " ·:=+*#%@", SHADE = "░▒▓█", EIGHTHS = " ▁▂▃▄▅▆▇█";
const RAMP_TOP = RAMP.length - 2;
/** A frame's lines by the light on them: away from it, across it, facing it (─ │ ┌ ┐ └ ┘ each). */
const FRAME = ["┄┆┌┐└┘", "─│┌┐└┘", "━┃┏┓┗┛"];
const SHADOW = "░".charCodeAt(0);
/** The light: Lambert raised a little, a narrow specular, a floor so nothing lit is black; then a
 * little ordered dither, so a flat face is not one run of one character. */
const AMBIENT = 0.03, DIFFUSE = 0.74, GAMMA = 1.5, SHINE = 40, SPECULAR = 0.3, DITHER = [[-0.025, 0.01], [0.025, -0.01]];

/** The picture's cells: a layer and a character each (0, nothing), painted in order, the later over the
 * earlier; then one string a layer. */
export class Canvas {
  W = 0;
  H = 0;
  lay = new Uint8Array(0);
  chr = new Uint16Array(0);
  /** The light, from where the viewer is, and the half vector for the shine. */
  L: V3 = [0, 0, 1];
  half: V3 = [0, 0, 1];
  private row = new Uint16Array(0);

  size(W: number, H: number): void {
    this.W = W; this.H = H;
    this.lay = new Uint8Array(W * H);
    this.chr = new Uint16Array(W * H);
    this.row = new Uint16Array(W);
  }

  clear(): void { this.lay.fill(0); }

  put(l: number, r: number, c: number, ch: number): void {
    if (r < 0 || r >= this.H || c < 0 || c >= this.W) return;
    const i = r * this.W + c;
    this.lay[i] = l + 1;
    this.chr[i] = ch;
  }

  /** The layer a cell is drawn on, or -1. */
  at(r: number, c: number): number { return r < 0 || r >= this.H || c < 0 || c >= this.W ? -1 : this.lay[r * this.W + c] - 1; }

  erase(r: number, c: number): void { if (r >= 0 && r < this.H && c >= 0 && c < this.W) this.lay[r * this.W + c] = 0; }

  text(l: number, r: number, c: number, s: string): void { let k = 0; for (const ch of s) { if (ch !== " ") this.put(l, r, c + k, G(ch)); else this.erase(r, c + k); k++; } }

  /** A surface's brightness under the light, for its normal. */
  shade(n: V3): number {
    const L = this.L, h = this.half;
    const diff = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
    const spec = Math.pow(Math.max(0, n[0] * h[0] + n[1] * h[1] + n[2] * h[2]), SHINE);
    return Math.min(1, AMBIENT + Math.pow(diff, GAMMA) * DIFFUSE + spec * SPECULAR);
  }

  /** A lit cell: the ramp's character for its brightness (times `k`), in the green of that
   * brightness, or in layer `l` if one is given. A cell too dark for a character is left as it was. */
  lit(r: number, c: number, n: V3, k = 1, l = -1): void {
    const v = Math.max(0, Math.min(1, this.shade(n) * k + DITHER[r & 1][c & 1]));
    const g = Math.min(RAMP_TOP, Math.floor(v * (RAMP_TOP + 0.999)));
    if (!g) return;
    if (l < 0) { let s = 0; while (s < STEPS.length - 1 && v >= STEPS[s + 1]) s++; l = GREENS[s]; }
    this.put(l, r, c, G(RAMP[g]));
  }

  /** A filled cell: the shade's character for its light (░ to █), in layer `l` or the greens. */
  fill(r: number, c: number, n: V3, k = 1, l = -1): void {
    const v = Math.max(0, Math.min(1, this.shade(n) * k + 0.18 + DITHER[r & 1][c & 1]));
    if (l < 0) { let s = 1; while (s < STEPS.length - 1 && v >= STEPS[s + 1]) s++; l = GREENS[s]; }
    this.put(l, r, c, G(SHADE[Math.min(3, Math.floor(v * 3.999))]));
  }

  /** A fill's top row, `f` of it full (0 to 1), as the eighths blocks draw it. */
  eighth(l: number, r: number, c: number, f: number): void {
    const k = Math.round(f * 8);
    if (k > 0) this.put(l, r, c, G(EIGHTHS[Math.min(8, k)]));
  }

  /** A lit sphere of radius `R` rows round (cr, cc), in rows and columns (a cell is twice as tall as
   * wide), in the greens or in layer `l`. */
  sphere(cr: number, cc: number, R: number, k = 1, l = -1): void {
    for (let r = Math.floor(cr - R); r <= Math.ceil(cr + R); r++) for (let c = Math.floor(cc - 2 * R); c <= Math.ceil(cc + 2 * R); c++) {
      const x = (c + 0.5 - cc) / (2 * R), y = (cr - r - 0.5) / R;
      const d = x * x + y * y;
      if (d > 0.98) continue;
      this.lit(r, c, [x, y, Math.sqrt(1 - d)], k, l);
    }
  }

  /** A raised box, `h` rows by `w` columns from (r0, c0): its rim bevelled, its top slightly domed,
   * lit; an `inset` of rows and columns left hollow inside it (a screen, for text). */
  slab(r0: number, c0: number, h: number, w: number, k = 1, l = -1, inset: [number, number] | null = null): void {
    const bx = Math.min(1, 3 / w), by = Math.min(1, 2 / h);
    const bevel = (t: number, b: number): number => { const a = Math.abs(t); return a < 1 - b ? 0 : Math.sign(t) * ((a - (1 - b)) / b); };
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) {
      if (inset && r >= r0 + inset[0] && r < r0 + h - inset[0] && c >= c0 + inset[1] && c < c0 + w - inset[1]) continue;
      const u = ((c + 0.5 - c0) / w) * 2 - 1, v = ((r + 0.5 - r0) / h) * 2 - 1;
      this.lit(r, c, norm([bevel(u, bx) * 1.2 + u * 0.25, -(bevel(v, by) * 1.2 + v * 0.25), 1]), k, l);
    }
  }

  /** A raised box drawn as its frame, `h` rows by `w` columns from (r0, c0): each side as heavy as
   * the light on it (━ facing the light, ─ across it, ┄ away from it) in the green of that light, or
   * in layer `l`; and its shadow, a cell off on the side away from the light, where nothing is drawn. */
  frame(r0: number, c0: number, h: number, w: number, k = 1, l = -1): void {
    const sx = this.L[0] > 0.2 ? -1 : this.L[0] < -0.2 ? 1 : 0, sy = this.L[1] > 0.2 ? 1 : this.L[1] < -0.2 ? -1 : 0;
    if (sx || sy) for (let r = r0 + sy; r < r0 + h + sy; r++) for (let c = c0 + sx; c < c0 + w + sx; c++) {
      if ((r >= r0 && r < r0 + h && c >= c0 && c < c0 + w) || this.at(r, c) >= 0) continue;
      this.put(LI.far, r, c, SHADOW);
    }
    const r1 = r0 + h - 1, c1 = c0 + w - 1;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const top = r === r0, bot = r === r1, lft = c === c0, rgt = c === c1;
      if (!top && !bot && !lft && !rgt) continue;
      const n = norm([(rgt ? 1 : 0) - (lft ? 1 : 0), (top ? 1 : 0) - (bot ? 1 : 0), 0.8]);
      const v = this.shade(n) * k;
      const wt = v >= 0.5 ? 2 : v >= 0.2 ? 1 : 0;
      const set = FRAME[wt];
      const ch = top && lft ? set[2] : top && rgt ? set[3] : bot && lft ? set[4] : bot && rgt ? set[5] : top || bot ? set[0] : set[1];
      let layer = l;
      if (layer < 0) { let s = 1; while (s < STEPS.length - 1 && v >= STEPS[s + 1]) s++; layer = GREENS[s]; }
      this.put(layer, r, c, G(ch));
    }
  }

  /** A plain frame, `h` rows by `w` columns from (r0, c0), in layer `l`, drawn as the page's own
   * frames are (─ │ ┌ ┐ └ ┘); its title, if any, on the top edge two cells in, in layer `tl`. */
  box(l: number, r0: number, c0: number, h: number, w: number, title = "", tl = l): void {
    const r1 = r0 + h - 1, c1 = c0 + w - 1;
    for (let c = c0 + 1; c < c1; c++) { this.put(l, r0, c, HORIZ); this.put(l, r1, c, HORIZ); }
    for (let r = r0 + 1; r < r1; r++) { this.put(l, r, c0, VERT); this.put(l, r, c1, VERT); }
    this.put(l, r0, c0, G("┌")); this.put(l, r0, c1, G("┐")); this.put(l, r1, c0, G("└")); this.put(l, r1, c1, G("┘"));
    if (title) this.text(tl, r0, c0 + 2, ` ${title} `);
  }

  /** An orthogonal line through the cells `pts` ([column, row] each, every leg straight), in layer
   * `l`: ─ and │ along its legs, the turn at each corner, an arrowhead (▶ ◀ ▼ ▲) at its end when
   * `arrow`, as the page's drawings end theirs. */
  wire(l: number, pts: [number, number][], arrow = false): void {
    for (let i = 1; i < pts.length; i++) {
      const [c0, r0] = pts[i - 1], [c1, r1] = pts[i];
      const dc = Math.sign(c1 - c0), dr = Math.sign(r1 - r0);
      // A leg after the first starts on the turn the one before it drew.
      for (let c = c0 + (i > 1 ? dc : 0), r = r0 + (i > 1 ? dr : 0); c !== c1 || r !== r1; c += dc, r += dr) this.put(l, r, c, dr ? VERT : HORIZ);
      if (i < pts.length - 1) this.put(l, r1, c1, corner(c0, r0, c1, r1, pts[i + 1][0], pts[i + 1][1]));
    }
    const [ce, re] = pts[pts.length - 1], [cp, rp] = pts[pts.length - 2];
    this.put(l, re, ce, arrow ? G(re > rp ? "▼" : re < rp ? "▲" : ce > cp ? "▶" : "◀") : re !== rp ? VERT : HORIZ);
  }

  /** A line between two points (in columns and rows, cell centres at .5), a cell at a time along its
   * longer axis, with the glyph of its run through that cell: ─ along a row, │ down a column, ╱ or ╲
   * where it changes both; `s` is how far along it the cell is (0 to 1). Neither end is drawn. */
  line(x0: number, y0: number, x1: number, y1: number, put: (r: number, c: number, g: number, s: number) => void): void {
    const dx = x1 - x0, dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    const down = (dx > 0) === (dy > 0);
    let pr = Math.floor(y0), pc = Math.floor(x0);
    for (let s = 1; s < steps; s++) {
      const r = Math.floor(y0 + (dy * s) / steps), c = Math.floor(x0 + (dx * s) / steps);
      const nr = Math.floor(y0 + (dy * (s + 1)) / steps), nc = Math.floor(x0 + (dx * (s + 1)) / steps);
      const g = r === pr && r === nr ? HORIZ : c === pc && c === nc ? VERT : down ? DIAG_DOWN : DIAG_UP;
      if (r >= 0 && r < this.H && c >= 0 && c < this.W) put(r, c, g, s / steps);
      pr = r; pc = c;
    }
  }

  /** Layer `l`'s text: a row a line, each cut after its last character. */
  out(l: number): string {
    const { W, H, lay, chr, row } = this;
    let s = "";
    for (let r = 0; r < H; r++) {
      let end = 0;
      for (let c = 0; c < W; c++) { const i = r * W + c; if (lay[i] === l + 1) { row[c] = chr[i]; end = c + 1; } else row[c] = 32; }
      s += String.fromCharCode.apply(null, row.subarray(0, end) as unknown as number[]) + "\n";
    }
    return s;
  }
}
export const HORIZ = G("─"), VERT = G("│"), DIAG_UP = G("╱"), DIAG_DOWN = G("╲"), DOT = G("·"), HEAD = G("●"), TAIL = G("∙");

/** The box-drawing character for a turn at (x1, y1), coming from (x0, y0) and going on to (x2, y2). */
function corner(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): number {
  const side = (x: number, y: number): string => (Math.abs(y - y1) > Math.abs(x - x1) ? (y < y1 ? "u" : "d") : x < x1 ? "l" : "r");
  const a = side(x0, y0), b = side(x2, y2), k = [a, b].sort().join("");
  return G(({ dr: "┌", dl: "┐", ru: "└", lu: "┘", du: "│", lr: "─" } as Record<string, string>)[k] ?? "┼");
}

/** A route through the picture: a polyline of points (column, row), walked by `s` from 0 to 1. */
export class Path {
  readonly len: number[] = [0];
  readonly total: number;
  constructor(readonly pts: [number, number][]) {
    for (let i = 1; i < pts.length; i++) this.len.push(this.len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], (pts[i][1] - pts[i - 1][1]) * 2));
    this.total = this.len[this.len.length - 1] || 1;
  }
  /** The point `s` of the way along. */
  at(s: number): [number, number] {
    const d = Math.max(0, Math.min(1, s)) * this.total;
    let i = 1;
    while (i < this.len.length - 1 && this.len[i] < d) i++;
    const a = this.pts[i - 1], b = this.pts[i], k = (d - this.len[i - 1]) / (this.len[i] - this.len[i - 1] || 1);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  /** The route's own line, `upto` of it (from its start), in layer `l`; a dashed one when `dash`. */
  draw(cv: Canvas, l: number, upto = 1, dash = false): void {
    const d = upto * this.total;
    for (let i = 1; i < this.pts.length; i++) {
      if (this.len[i - 1] >= d) break;
      const [x0, y0] = this.pts[i - 1], [x1, y1] = this.pts[i];
      const seg = this.len[i] - this.len[i - 1], k = Math.min(1, (d - this.len[i - 1]) / (seg || 1));
      cv.line(x0, y0, x0 + (x1 - x0) * (k < 1 ? k : 1.0001), y0 + (y1 - y0) * (k < 1 ? k : 1.0001), (r, c, g) => { if (!dash || ((r + c) & 1) === 0) cv.put(l, r, c, g); });
      // A corner of the route is a cell of its own: the turn it takes there.
      if (i < this.pts.length - 1 && k >= 1) cv.put(l, Math.floor(y1), Math.floor(x1), corner(x0, y0, x1, y1, this.pts[i + 1][0], this.pts[i + 1][1]));
    }
  }
  /** A packet `s` of the way along: its head a dot, a cell of tail behind it. */
  packet(cv: Canvas, s: number, l: number, head = HEAD): void {
    if (s < 0 || s > 1) return;
    const tail = this.at(s - 1.4 / this.total);
    if (s * this.total > 1) cv.put(l, Math.floor(tail[1]), Math.floor(tail[0]), TAIL);
    const [x, y] = this.at(s);
    cv.put(l, Math.floor(y), Math.floor(x), head);
  }
}

/** What a round is about: its three log lines (typed as phases 1 to 3 begin), {t} the clock, in a
 * long form and a short. */
export interface Round { wide: [string, string, string]; narrow: [string, string, string] }

/** A page's picture. */
export interface Scene {
  /** The caption's words, one a phase. */
  words: [string, string, string, string];
  /** The phases' starts, in seconds into the round (the first 0), and the round's end. */
  at: [number, number, number, number];
  end: number;
  /** The moment of a round the still frame shows (reduced motion). */
  still: number;
  /** Laid out for a picture of W columns by H rows. */
  layout(W: number, H: number): void;
  /** A new round: what it is about. */
  round(): Round;
  /** One frame: `sec` the clock, `p` seconds into the round under way or -1 at rest. */
  draw(cv: Canvas, sec: number, p: number, still: boolean): void;
  /** The round is over: what it did is kept. */
  done(): void;
}

/** Where the picture goes: beside a description page's title (`hero`: the hero's .wrap), in the
 * mock-up's top right (`app`: the app's root, the picture placed before `before` when it is under), or
 * in the normal look, the mode off (`card`: the hero's card, which the page's stylesheet places). */
export type Where = { mode: "hero" | "card"; host: HTMLElement } | { mode: "app"; host: HTMLElement; before: Element };

const TYPE_CPS = 60, REST = 6;
const clock = (d: Date): string => [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, "0")).join(":");

export function mountHero(where: Where, scene: Scene, name: string, still: boolean): () => void {
  const { host } = where;
  const el = document.createElement("div");
  el.className = `ascii-hero ascii-hero--${name}`;
  const box = document.createElement("div");
  box.className = "ascii-hero__scene";
  box.setAttribute("aria-hidden", "true");
  const pres = LAYERS.map((l) => {
    const p = document.createElement("pre");
    p.className = `ascii-hero__l ascii-hero__${l}`;
    p.append(document.createTextNode(""));
    box.append(p);
    return p;
  });
  // The caption: the phases' words, the pause control at the row's end; under it the log's three lines.
  const cap = document.createElement("p");
  cap.className = "ascii-hero__cap";
  const words = scene.words.map((w, i) => { const s = document.createElement("span"); s.className = `ascii-hero__w ascii-hero__w-${i}`; s.textContent = w; return s; });
  words.forEach((s, i) => { if (i) { const g = document.createElement("span"); g.className = "ascii-hero__gap"; g.textContent = " ▸ "; cap.append(g); } cap.append(s); });
  const pause = document.createElement("button");
  pause.type = "button";
  pause.className = "ascii-hero__pause";
  cap.append(pause);
  const log = document.createElement("pre");
  log.className = "ascii-hero__log";
  log.setAttribute("aria-hidden", "true");
  const logLines = [0, 1, 2].map(() => { const s = document.createElement("span"); log.append(s, "\n"); return s; });
  el.append(box, cap, log);
  if (where.mode === "app") host.insertBefore(el, where.before); else host.append(el);
  host.classList.add(`ascii-hero-host--${where.mode}`);

  // ---------- size: beside the title where the screen is wide, under it where it is not ----------
  const cv = new Canvas();
  let side = false, form: "wide" | "narrow" = "wide";
  let rect = { left: 0, top: 0, width: 1, height: 1 }; // the picture on screen, read when the pointer moves
  function size(): void {
    const cs = getComputedStyle(document.documentElement);
    const total = Math.floor(gridWidth() / CELL_W);
    const cols = parseInt(cs.getPropertyValue("--cols")) || 40, fig = parseInt(cs.getPropertyValue("--fig")) || 40;
    let W: number, H: number, measure: number;
    if (where.mode === "card") {
      // Beside the words on a desktop and under them on a tablet, 48 columns in both (pages.css); not
      // on a phone.
      side = false;
      W = 48;
      H = Math.round((W * 5) / 16);
      measure = matchMedia("(min-width: 760px)").matches ? 96 : 0;
    } else if (where.mode === "hero") {
      // Beside the words from 1440 px (180 cells: the column's 120 and room either side of it), 64
      // columns flush with the column's right edge, the words keeping to the rest less two of gap
      // (hero.css). Under the words otherwise, and smaller.
      side = total >= SIDE;
      W = side ? 64 : Math.min(48, cols);
      H = Math.round((W * 5) / 16);
      measure = cols;
    } else {
      // In the app's top right, clear of its title, its tabs and its status line (90 columns), when
      // that leaves 48; up to 64, and flatter, so the app below keeps its height. Under the status
      // line otherwise.
      const room = fig - 90;
      side = room >= 48;
      W = side ? Math.min(64, room) : Math.min(48, fig);
      H = Math.round(W / 4);
      measure = fig;
    }
    W -= W % 2;
    form = W >= 64 ? "wide" : "narrow";
    el.classList.toggle("ascii-hero--side", side);
    host.classList.toggle("ascii-hero-side", side);
    // Not on a phone: there it would take the eye from what the page is about (the observer below
    // then finds it off screen and draws nothing).
    el.hidden = !side && measure < 60;
    // The caption keeps its row under a small picture: the box as wide as the caption needs (40
    // columns, never more than the measure), the picture its own W.
    el.style.setProperty("--hero-w", `${(side || where.mode === "card" ? W : Math.min(measure, Math.max(W, 40))) * CELL_W}px`);
    el.style.setProperty("--hero-sw", `${W * CELL_W}px`);
    el.style.setProperty("--hero-h", `${H * ROW_H}px`);
    host.style.setProperty("--hero-rows", side ? String(H + 4) : "0");
    host.style.setProperty("--hero-cols", side ? String(W) : "0");
    cv.size(W, H);
    scene.layout(W, H);
    logLines.forEach((s) => { s.textContent = ""; });
    if (round) startTyping();
  }

  // ---------- the state ----------
  let t0 = performance.now(), last = -1, raf = 0, on = !still, seen = true, held = false, heldAt = 0;
  const light: V3 = [-0.5, 0.5, 0.7];
  const want: V3 = [...light] as V3;
  let pointer: [number, number] | null = null, moved = false;
  let round: Round | null = null, roundAt = 0, nextAt = 2.5, shown = -1, pending = false, rested = 0;
  const typing: ({ at: number; full: string } | null)[] = [null, null, null];
  const now = (): number => (performance.now() - t0) / 1000;
  /** The lines typed so far, again from the phase under way (after a resize the form may differ). */
  function startTyping(): void {
    if (!round) return;
    for (let j = 0; j < 3; j++) if (shown > j) { typing[j] = null; logLines[j].textContent = round[form][j].replace("{t}", clock(new Date())); }
  }

  function begin(): void {
    round = scene.round();
    roundAt = now();
    shown = -1;
    typing.fill(null);
    logLines.forEach((s) => { s.textContent = ""; });
    log.classList.remove("ascii-hero__log--dim");
  }

  // ---------- one frame ----------
  function draw(t: number): void {
    const sec = (t - t0) / 1000;
    // The light: where the pointer is, or circling slowly on its own; never from straight ahead, so
    // the shapes keep their depth.
    if (pointer) {
      if (moved) { const b = box.getBoundingClientRect(); rect = { left: b.left, top: b.top, width: b.width || 1, height: b.height || 1 }; moved = false; }
      want[0] = Math.tanh(((pointer[0] - (rect.left + rect.width / 2)) / rect.width) * 1.6) * 0.8;
      want[1] = Math.tanh(((rect.top + rect.height / 2 - pointer[1]) / rect.height) * 1.6) * 0.6 + 0.2;
      want[2] = 0.7;
    } else { want[0] = Math.cos(sec * 0.3) * 0.7 - 0.1; want[1] = 0.45 + Math.sin(sec * 0.3) * 0.3; want[2] = 0.7; }
    for (let i = 0; i < 3; i++) light[i] += (want[i] - light[i]) * 0.08;
    cv.L = norm(light);
    cv.half = norm([cv.L[0], cv.L[1], cv.L[2] + 1]);
    const p = round ? sec - roundAt : -1;
    cv.clear();
    scene.draw(cv, sec, p, still);
    // The caption: the phase's word lit; the log's lines typed as phases 1 to 3 begin.
    const ph = p < 0 ? -1 : p >= scene.at[3] ? 3 : p >= scene.at[2] ? 2 : p >= scene.at[1] ? 1 : 0;
    if (ph !== shown) {
      shown = ph;
      words.forEach((s, i) => s.classList.toggle("on", i === ph));
      if (ph >= 1 && round) typing[ph - 1] = { at: sec, full: round[form][ph - 1].replace("{t}", clock(new Date())) };
    }
    typing.forEach((ty, j) => {
      if (!ty) return;
      const k = Math.min(ty.full.length, Math.floor((sec - ty.at) * TYPE_CPS));
      const s = ty.full.slice(0, k);
      if (logLines[j].textContent !== s) logLines[j].textContent = s;
      if (k >= ty.full.length) typing[j] = null;
    });
    // Text out, one node a layer, written only when it changed.
    for (let l = 0; l < LAYERS.length; l++) {
      const s = cv.out(l), n = pres[l].firstChild as Text;
      if (n.data !== s) n.data = s;
    }
    if (round && p >= scene.end) {
      scene.done();
      round = null;
      rested = sec;
      if (pending) { pending = false; begin(); } else nextAt = sec + REST + 2 + Math.random() * 4;
    }
    if (!round && rested && sec >= rested + REST && !log.classList.contains("ascii-hero__log--dim")) log.classList.add("ascii-hero__log--dim");
    if (!round && !still && sec >= nextAt) begin();
  }

  // ---------- the loop: 30 frames a second while on screen and in view; one frame when still ----------
  function tick(t: number): void {
    raf = 0;
    if (!on || !seen || held || document.hidden) return;
    if (t - last >= 1000 / FPS - 1) {
      // On the frame's own schedule, not the callback's, so a display whose callbacks come unevenly
      // still gets 30 (never more than one frame behind).
      last = Math.max(last + 1000 / FPS, t - 1000 / FPS);
      performance.mark("hero:start");
      draw(t);
      performance.measure("hero", "hero:start");
    }
    raf = requestAnimationFrame(tick);
  }
  const start = (): void => { if (!raf && on && seen && !held && !document.hidden) raf = requestAnimationFrame(tick); };
  const io = new IntersectionObserver((es) => { seen = es.some((e) => e.isIntersecting); if (seen) start(); });
  io.observe(el);
  const onVisible = (): void => { if (!document.hidden) start(); };
  document.addEventListener("visibilitychange", onVisible);
  // The pause control: the visitor's own, over and above reduced motion. Time stands still with it.
  const setHeld = (h: boolean): void => {
    if (h === held) return;
    held = h;
    pause.textContent = h ? "▶" : "‖";
    pause.setAttribute("aria-label", h ? "Play the animation" : "Pause the animation");
    pause.setAttribute("aria-pressed", h ? "true" : "false");
    if (h) heldAt = performance.now();
    else { t0 += performance.now() - heldAt; start(); }
  };
  pause.setAttribute("aria-label", "Pause the animation");
  pause.setAttribute("aria-pressed", "false");
  pause.textContent = "‖";
  pause.addEventListener("click", () => setHeld(!held));
  if (still) pause.hidden = true;
  // The light follows the pointer across the page.
  const onMove = (e: PointerEvent): void => { if (e.pointerType === "mouse") { pointer = [e.clientX, e.clientY]; moved = true; } };
  addEventListener("pointermove", onMove, { passive: true });
  const onScroll = (): void => { moved = true; };
  addEventListener("scroll", onScroll, { passive: true });
  // A click on the picture plays a round; one under way, the next the moment it is over.
  box.addEventListener("click", () => {
    if (still) return;
    setHeld(false);
    if (round) pending = true; else begin();
  });
  /** The one still frame: a round at the moment the scene chooses, its log typed, its last word lit. */
  const stillFrame = (): void => {
    el.classList.add("ascii-hero--still");
    round = scene.round();
    const sec = now();
    roundAt = sec - scene.still;
    draw(performance.now());
    for (let j = 0; j < 3; j++) { typing[j] = null; logLines[j].textContent = round[form][j].replace("{t}", clock(new Date())); }
    words.forEach((s, i) => s.classList.toggle("on", i === 3));
  };
  let width = innerWidth;
  const onResize = (): void => { if (innerWidth === width) return; width = innerWidth; size(); if (still) stillFrame(); };
  addEventListener("resize", onResize);
  size();
  if (still) stillFrame(); else start();

  return () => {
    on = false;
    if (raf) cancelAnimationFrame(raf);
    io.disconnect();
    document.removeEventListener("visibilitychange", onVisible);
    removeEventListener("pointermove", onMove);
    removeEventListener("scroll", onScroll);
    removeEventListener("resize", onResize);
    el.remove();
    host.classList.remove(`ascii-hero-host--${where.mode}`, "ascii-hero-side");
    for (const p of ["--hero-rows", "--hero-cols"]) host.style.removeProperty(p);
  };
}
