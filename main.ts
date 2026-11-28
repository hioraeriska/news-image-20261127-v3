// THE WORLD — Friday 27 November 2026, v3.
// A one-page newspaper front page, drawn entirely in code: a fresh 5x7
// bitmap font of my own design, hand-drawn scenes and a hand-written PNG
// encoder (node:zlib, stdlib only). 36 real stories from Friday
// 27 November 2026 across 7 regions. Deterministic: no clock, no
// randomness, no network. Two runs write identical bytes.
// Output: MAKEFUN_OUTPUT_DIR/entry.png (1024 x 1024, under 1 MiB).
// Design vs v2: a real nameplate masthead (THE WORLD) with the date as
// dateline, taller + instantly legible lead scenes (Kuwait Towers,
// parade balloon, Ring Road tanker), hand-balanced lead headlines,
// a bigger recognizable world map, and more leading in the also list.

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

type RGB = [number, number, number];

// ---- palette: warm paper, deep ink, signal red ---------------------------
const PAPER: RGB = [247, 241, 222];
const INK: RGB = [22, 33, 58];
const INKSOFT: RGB = [84, 92, 116];
const RED: RGB = [179, 35, 27];
const WHITE: RGB = [255, 255, 255];
const GOLD: RGB = [196, 148, 42];
const TEAL: RGB = [13, 116, 108];
const SLATE: RGB = [72, 86, 106];
const SKY: RGB = [184, 212, 230];
const SAND: RGB = [230, 210, 172];
const DUSK: RGB = [212, 176, 126];
const SEA: RGB = [36, 66, 94];
const NIGHT: RGB = [24, 32, 56];
const BROWN: RGB = [120, 72, 26];
const GREEN: RGB = [44, 109, 56];
const PURPLE: RGB = [94, 60, 138];
const ORANGE: RGB = [230, 118, 38];
const FLAME: RGB = [245, 178, 38];

// ---- framebuffer: plain RGB rows ------------------------------------------
const px = new Uint8Array(W * H * 3);

function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}

function setPix(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

// All coordinates are floored at the call sites; rect clips to the page.
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.floor(x + w));
  const y1 = Math.min(H, Math.floor(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      i += 3;
    }
  }
}

function disc(cx: number, cy: number, r: number, c: RGB): void {
  const rr = Math.floor(r);
  for (let y = cy - rr; y <= cy + rr; y++) {
    for (let x = cx - rr; x <= cx + rr; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= rr * rr) setPix(x, y, c);
    }
  }
}

function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const n = Math.max(Math.abs(dx), Math.abs(dy), 1);
  for (let i = 0; i <= n; i++) {
    setPix(Math.round(x0 + (dx * i) / n), Math.round(y0 + (dy * i) / n), c);
  }
}

// Filled triangle by barycentric test, integer bounds.
function tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: RGB): void {
  const minX = Math.max(0, Math.min(ax, bx, cx));
  const maxX = Math.min(W - 1, Math.max(ax, bx, cx));
  const minY = Math.max(0, Math.min(ay, by, cy));
  const maxY = Math.min(H - 1, Math.max(ay, by, cy));
  const den = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (den === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / den;
      const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / den;
      if (w0 >= 0 && w1 >= 0 && w0 + w1 <= 1) setPix(x, y, c);
    }
  }
}

// ---- PNG encoder: signature, IHDR, one IDAT, IEND -------------------------
const CRC_TBL: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let v = n;
    for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
    t[n] = v >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let v = 0xffffffff;
  for (let i = 0; i < buf.length; i++) v = CRC_TBL[(v ^ buf[i]) & 0xff] ^ (v >>> 8);
  return (v ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePNG(): Uint8Array {
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", new Uint8Array(0))];
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

// ---- 5x7 bitmap font, designed fresh for this page ------------------------
// 7 rows of 5 bits per glyph. All caps + digits + punctuation. Narrower
// than a 6-wide font, so more words fit per line at small scales.
const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "00100", "01010", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  '"': ["01010", "01010", "01010", "00000", "00000", "00000", "00000"],
  "*": ["00000", "10101", "01110", "10101", "00000", "00000", "00000"],
};

const ADV = 6; // 5 px glyph + 1 px gap, times scale

function textWidth(s: string, scale: number): number {
  return s.length * ADV * scale - scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  const up = s.toUpperCase();
  for (let ci = 0; ci < up.length; ci++) {
    const g = GLYPHS[up[ci]] ?? GLYPHS["?"];
    const ox = x + ci * ADV * scale;
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "1") rect(ox + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawTextCentered(cx: number, y: number, s: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}

// Greedy word wrap into lines that fit maxW px at the given scale.
function wrap(s: string, scale: number, maxW: number): string[] {
  const words = s.toUpperCase().split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, scale) <= maxW || cur === "") {
      cur = trial;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ---- the day's news: 36 real stories, Friday 27 November 2026 ----------
// Hero fact: two Italian technicians were killed in the Kuwait drone
// attack on Thu 26 Nov (CNN/WSJ/Reuters); it led every front page on
// Fri 27 Nov, so it stays the lead and the date-check box says so plainly.
// Region counts: NA 6, EU 5, ME 5, ASIA 7, AFRICA 3, LATIN AMERICA 3,
// BUSINESS + SPORT 6 = 35, plus the hero = 36.
interface Lead {
  n: number;
  place: string;
  topic: string;
  lines: string[];
  d: string;
  src: string;
}
const LEADS: Lead[] = [
  {
    n: 1,
    place: "KUWAIT - MIDDLE EAST",
    topic: "DRONE WAR - IRAN DENIES IT",
    lines: ["DRONE STRIKE", "IN KUWAIT", "KILLS TWO", "ITALIANS"],
    d: "Two Italian technicians die at a defence site.",
    src: "CNN - WSJ - REUTERS",
  },
  {
    n: 2,
    place: "NEW YORK - NORTH AMERICA",
    topic: "STORM",
    lines: ["STORM HITS 80M", "TRAVELLERS,", "PARADE PUT OFF"],
    d: "Parade moves to Saturday; 500,000 lose power.",
    src: "AP - NYT - BBC",
  },
  {
    n: 3,
    place: "CAIRO - AFRICA",
    topic: "FIRE",
    lines: ["CAIRO BLAZE", "KILLS 31 AFTER", "TANKER CRASH"],
    d: "Tanker crash sets Ring Road ablaze; dozens hurt.",
    src: "REUTERS - AP",
  },
];

interface Brief {
  n: number;
  place: string;
  h: string;
  d: string;
}
// Illustrated briefs, stories 4-9.
const MIDS: Brief[] = [
  { n: 4, place: "CONGO - AFRICA", h: "EBOLA TOPS 12,000", d: "Cases top 12,000 as medics flee unrest." },
  { n: 5, place: "WASHINGTON - US", h: "US ECONOMY UP 4.3%", d: "Fastest growth in three years." },
  { n: 6, place: "GOA - ASIA", h: "GUKESH DRAWS G3", d: "Game 3 level after 60 moves; 1.5-1.5." },
  { n: 7, place: "INDIA - ASIA", h: "CYCLONE AKVAN NEARS", d: "80,000 moved to safety on east coast." },
  { n: 8, place: "IBIZA - EUROPE", h: "TANKER SINKS", d: "Diesel tanker sinks; one crew killed." },
  { n: 9, place: "POLAND - EUROPE", h: "DRONE IN POLAND", d: "Second NATO airspace breach in 4 days." },
];
// Icon briefs, stories 10-15.
const LOWS: Brief[] = [
  { n: 10, place: "LONDON - EUROPE", h: "MIGRATION AT 1997 LOW", d: "Lowest net migration since 1997." },
  { n: 11, place: "GAZA - MIDDLE EAST", h: "HAMAS WEIGHS", d: "Group mulls reply after 10 killed." },
  { n: 12, place: "TAIPEI - BUSINESS", h: "RAM PRICES TRIPLE", d: "Chip shortage squeezes PC buyers." },
  { n: 13, place: "SANTA CLARA - TECH", h: "HUANG BACK AT NVIDIA", d: "Shares jump 31% as Huang returns as CEO." },
  { n: 14, place: "MUMBAI - ASIA", h: "INDIA MARKS 26/11", d: "Mumbai remembers the 2008 attacks." },
  { n: 15, place: "WASHINGTON - US", h: "TRUMP TO PUTIN", d: "Trump presses Moscow after NATO talks." },
];
// The also list, stories 16-36: one line each, "PLACE: headline".
const ALSO: string[] = [
  "16 NEW YORK: PARADE PUT OFF TO SATURDAY",
  "17 WASHINGTON: DINNER FOR 10 COSTS USD 58.63",
  "18 WASHINGTON: FCC VIOLATED ABC SPEECH",
  "19 PARIS: DEPARDIEU FACES TRIAL",
  "20 PRETORIA: RAMAPHOSA WINS IN COURT",
  "21 GAZA: 16 CHILDREN KILLED THIS MONTH",
  "22 JAZAN: REFINERY ATTACK KILLS 1",
  "23 UKRAINE: AIRBASE HIT, FIVE JETS DAMAGED",
  "24 HORMUZ: MINES HIT TWO TANKERS",
  "25 BEIJING: BORDER SITUATION STABLE",
  "26 MUMBAI: TATA TRUSTS SUE IN COURT",
  "27 NEW DELHI: TOP COURT RULES ON PMLA",
  "28 KATHMANDU: NEPAL DECLARES 4,000 DEAD",
  "29 ESWATINI: REFUGEE DIED AFTER UK MOVE",
  "30 CARTAGENA: 30 HOSTAGES HELD",
  "31 MADRID: ABREGO GARCIA FLIES TO SPAIN",
  "32 CARACAS: FIRST US SHOEBOX AIRLIFT",
  "33 NEW YORK: SHOPPERS COOL ON FRIDAY",
  "34 SAN FRANCISCO: CLAUDE MAKES APPS",
  "35 SPACE: PLANET PAST NEPTUNE?",
  "36 MELBOURNE: SINNER QUITS OZ OPEN",
];

// Big-number strip: the day in six figures.
const NUMBERS: [string, string][] = [
  ["80M", "TRAVELLERS IN STORM PATH"],
  ["12,000", "EBOLA CASES PASSED"],
  ["31", "DEAD IN CAIRO FIRE"],
  ["4.3%", "US GROWTH IN Q3"],
  ["500,000", "HOMES LOSE POWER"],
  ["100TH", "MACY PARADE, 100TH"],
];

// Region bar: name, colour, count. Sums to 35 region stories + hero = 36.
const REGION_BAR: [string, RGB, number][] = [
  ["NORTH AMERICA", RED, 6],
  ["EUROPE", INK, 5],
  ["MIDDLE EAST", TEAL, 5],
  ["ASIA", GOLD, 7],
  ["AFRICA", BROWN, 3],
  ["LATIN AM.", GREEN, 3],
  ["BUSINESS + SPORT", SLATE, 6],
];

// ---- drawn scenes ---------------------------------------------------------
// Filled ellipse helper, integer rows.
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let dy = -ry; dy <= ry; dy++) {
    const hw = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    rect(cx - hw, cy + dy, hw * 2 + 1, 1, c);
  }
}

// 1. Kuwait at night: Kuwait Towers, skyline, sea, drones, burst.
// The twin-sphere tower makes the city readable at a glance.
function sceneKuwait(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, NIGHT);
  // stars
  for (let i = 0; i < 24; i++) {
    setPix(x + 10 + ((i * 41) % (w - 20)), y + 8 + ((i * 17) % 34), WHITE);
  }
  // crescent moon
  disc(x + w - 34, y + 26, 13, [247, 228, 170]);
  disc(x + w - 28, y + 22, 11, NIGHT);
  const seaY = y + Math.floor(h * 0.66);
  rect(x, seaY, w, h - Math.floor(h * 0.66), SEA);
  // skyline blocks with lit windows
  const blocks: [number, number, number][] = [
    [0.0, 0.34, 0.13], [0.15, 0.5, 0.11], [0.52, 0.44, 0.12], [0.66, 0.56, 0.11], [0.79, 0.4, 0.12],
  ];
  for (const [fx, fh, fw] of blocks) {
    const bx = x + Math.floor(w * fx);
    const bw = Math.floor(w * fw);
    const bh = Math.floor(h * fh);
    rect(bx, seaY - bh, bw, bh, INK);
    for (let wy = seaY - bh + 6; wy < seaY - 5; wy += 10) {
      for (let wx = bx + 4; wx < bx + bw - 4; wx += 9) {
        rect(wx, wy, 3, 4, GOLD);
      }
    }
  }
  // Kuwait Towers: needle + two spheres, left of centre
  const tx = x + Math.floor(w * 0.36);
  tri(tx - 9, seaY, tx, y + 18, tx + 9, seaY, INK);
  disc(tx, y + 52, 13, INK);
  disc(tx, y + 52, 13, INK);
  disc(tx, y + 52, 9, [58, 74, 110]);
  disc(tx, y + 78, 9, INK);
  disc(tx, y + 78, 6, [58, 74, 110]);
  line(tx, y + 18, tx, y + 8, GOLD);
  disc(tx, y + 7, 2, GOLD);
  // three drones crossing the sky, red nav dots
  const drones: [number, number][] = [[0.58, 0.2], [0.72, 0.32], [0.86, 0.16]];
  for (const [fx, fy] of drones) {
    const dx = x + Math.floor(w * fx);
    const dy = y + Math.floor(h * fy);
    rect(dx - 16, dy - 2, 32, 4, WHITE);
    rect(dx - 3, dy - 5, 6, 10, WHITE);
    disc(dx - 18, dy, 3, WHITE);
    disc(dx + 18, dy, 3, WHITE);
    disc(dx, dy - 1, 2, RED);
  }
  // explosion burst over the water: long spikes, hot core, smoke column
  const bx = x + Math.floor(w * 0.3);
  const by = seaY + 14;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const len = i % 2 === 0 ? 34 : 22;
    line(bx, by, bx + Math.round(Math.cos(a) * len), by + Math.round(Math.sin(a) * len), ORANGE);
  }
  disc(bx, by, 18, ORANGE);
  disc(bx, by, 11, FLAME);
  disc(bx, by, 5, WHITE);
  rect(bx - 4, by - 46, 8, 34, [96, 94, 90]);
  disc(bx - 2, by - 50, 10, [122, 118, 112]);
  disc(bx + 8, by - 56, 7, [142, 138, 132]);
}

// 2. Thanksgiving storm: cloud bank, rain, a big striped parade balloon.
function sceneStorm(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [46, 60, 88]);
  // cloud bank across the top
  for (let i = 0; i < 8; i++) {
    const cx = x + 14 + i * 42;
    disc(cx, y + 16, 14, [96, 110, 138]);
    disc(cx + 14, y + 24, 11, [96, 110, 138]);
  }
  rect(x, y + 26, w, 6, [96, 110, 138]);
  // rain streaks
  for (let i = 0; i < 30; i++) {
    const rx = x + 8 + ((i * 37) % (w - 16));
    const ry = y + 34 + ((i * 29) % (h - 52));
    line(rx, ry, rx - 3, ry + 10, [158, 176, 204]);
  }
  // parade balloon: big striped oval + gondola + ropes
  const bx = x + Math.floor(w * 0.52);
  const by = y + Math.floor(h * 0.48);
  ellipse(bx, by, 36, 32, RED);
  // vertical stripes clipped inside the oval: draw short chords
  for (let dx = -20; dx <= 20; dx += 10) {
    const half = Math.floor(32 * Math.sqrt(Math.max(0, 1 - (dx * dx) / (36 * 36))));
    rect(bx + dx - 2, by - half + 4, 4, (half - 4) * 2, dx % 20 === 0 ? WHITE : GOLD);
  }
  disc(bx - 10, by - 10, 4, WHITE);
  // gondola: bigger, with doubled ropes so it reads at a glance
  rect(bx - 15, by + 38, 30, 12, INK);
  rect(bx - 15, by + 38, 30, 3, GOLD);
  line(bx - 16, by + 28, bx - 12, by + 38, INK);
  line(bx - 15, by + 28, bx - 11, by + 38, INK);
  line(bx + 16, by + 28, bx + 12, by + 38, INK);
  line(bx + 15, by + 28, bx + 11, by + 38, INK);
  // rooftops at the bottom
  rect(x, y + h - 16, w, 16, INK);
  for (let wx = x + 6; wx < x + w - 10; wx += 30) {
    rect(wx, y + h - 26, 16, 10, INK);
    rect(wx + 5, y + h - 23, 3, 3, GOLD);
    rect(wx + 10, y + h - 23, 3, 3, GOLD);
  }
}

// 3. Cairo fire: dusk sky, Ring Road, tanker in profile, tall flames.
function sceneCairo(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [52, 40, 66]);
  disc(x + Math.floor(w * 0.86), y + 20, 12, [247, 214, 150]);
  // distant skyline
  rect(x, y + 52, 40, 26, [38, 30, 50]);
  rect(x + 48, y + 44, 30, 34, [38, 30, 50]);
  rect(x + w - 90, y + 48, 34, 30, [38, 30, 50]);
  const roadY = y + Math.floor(h * 0.7);
  rect(x, roadY, w, h - Math.floor(h * 0.7), [36, 36, 42]);
  rect(x, roadY, w, 3, GOLD);
  for (let lx = x + 12; lx < x + w - 12; lx += 36) {
    rect(lx, roadY + 14, 18, 3, GOLD);
  }
  // tanker in side profile: long cylindrical tank + cab
  const tx = x + Math.floor(w * 0.06);
  const ty = roadY - 30;
  const tw = Math.floor(w * 0.56);
  rect(tx, ty, tw, 24, [198, 198, 202]);
  rect(tx, ty, tw, 6, WHITE);
  ellipse(tx + Math.floor(tw / 2), ty + 12, Math.floor(tw / 2), 12, [198, 198, 202]);
  rect(tx + Math.floor(tw / 2) - 2, ty + 2, 4, 20, [160, 160, 164]);
  rect(tx + tw, ty + 4, 36, 20, RED);
  rect(tx + tw + 8, ty + 8, 12, 9, SKY);
  disc(tx + 24, roadY + 2, 8, INK);
  disc(tx + Math.floor(tw * 0.55), roadY + 2, 8, INK);
  disc(tx + tw + 22, roadY + 2, 8, INK);
  // tall layered flames licking the tanker: staggered triangles read as fire
  const fx = x + Math.floor(w * 0.78);
  tri(fx - 32, roadY, fx - 10, roadY - 48, fx + 12, roadY, ORANGE);
  tri(fx - 24, roadY, fx - 2, roadY - 58, fx + 18, roadY, ORANGE);
  tri(fx - 16, roadY, fx + 2, roadY - 64, fx + 22, roadY, FLAME);
  tri(fx - 6, roadY, fx + 8, roadY - 40, fx + 20, roadY, [247, 222, 96]);
  tri(fx - 34, roadY, fx - 26, roadY - 18, fx - 16, roadY, ORANGE);
  tri(fx + 16, roadY, fx + 24, roadY - 16, fx + 30, roadY, ORANGE);
  // smoke puffs just above the flame apex, kept inside the scene box
  rect(fx - 3, roadY - 70, 7, 12, [104, 100, 94]);
  disc(fx, roadY - 72, 7, [110, 106, 100]);
  disc(fx + 6, roadY - 77, 5, [130, 126, 120]);
}

// Mid-row scenes (w ~160, h ~70): bigger, bolder shapes than v2.
function sceneEbola(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [30, 42, 30]);
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  const R = Math.floor(h / 2) - 8;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    line(cx, cy, cx + Math.round(Math.cos(a) * R), cy + Math.round(Math.sin(a) * R), [124, 182, 124]);
    disc(cx + Math.round(Math.cos(a) * (R + 3)), cy + Math.round(Math.sin(a) * (R + 3)), 4, [182, 222, 182]);
  }
  disc(cx, cy, 18, [92, 142, 92]);
  disc(cx - 6, cy - 5, 5, [58, 108, 58]);
  disc(cx + 6, cy + 6, 4, [58, 108, 58]);
  disc(cx + 5, cy - 7, 3, [140, 190, 140]);
}
function sceneGDP(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  const base = y + h - 10;
  const bars: [number, number][] = [[0.1, 16], [0.3, 24], [0.5, 20], [0.7, 36]];
  for (const [fx, bh] of bars) {
    rect(x + Math.floor(w * fx), base - bh, 22, bh, bh > 28 ? RED : INK);
  }
  rect(x, base, w, 3, INK);
  line(x + 10, base - 42, x + w - 12, base - 44, RED);
  tri(x + w - 12, base - 50, x + w - 12, base - 38, x + w - 2, base - 44, RED);
  disc(x + Math.floor(w * 0.82), base - 44, 3, RED);
}
function sceneChess(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SAND);
  const s = 13;
  const ox = x + Math.floor((w - 4 * s) / 2);
  const oy = y + Math.floor((h - 4 * s) / 2);
  rect(ox - 3, oy - 3, 4 * s + 6, 4 * s + 6, INK);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if ((r + c) % 2 === 0) rect(ox + c * s, oy + r * s, s, s, [232, 222, 196]);
      else rect(ox + c * s, oy + r * s, s, s, INK);
    }
  }
  // white king + black pawn on the board
  disc(ox + 2 * s + 6, oy + 6, 7, WHITE);
  rect(ox + 2 * s + 1, oy + 12, 11, 4, WHITE);
  disc(ox + s + 6, oy + 2 * s + 6, 7, [40, 40, 48]);
  rect(ox + s + 1, oy + 2 * s + 12, 11, 3, [40, 40, 48]);
}
function sceneCyclone(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [28, 78, 108]);
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  for (let r = 6; r <= 30; r += 5) {
    for (let a = 0; a < 28; a++) {
      const ang = (a / 28) * Math.PI * 2 + r * 0.14;
      const px2 = cx + Math.round(Math.cos(ang) * r);
      const py2 = cy + Math.round(Math.sin(ang) * r * 0.68);
      setPix(px2, py2, WHITE);
      setPix(px2 + 1, py2, WHITE);
      setPix(px2, py2 + 1, WHITE);
    }
  }
  disc(cx, cy, 6, [28, 78, 108]);
  rect(x, y + h - 10, w, 10, [18, 58, 88]);
  for (let lx = x + 8; lx < x + w - 8; lx += 26) {
    line(lx, y + h - 4, lx + 12, y + h - 4, [140, 190, 220]);
  }
}
function sceneTankerSink(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  const seaY = y + Math.floor(h * 0.68);
  rect(x, seaY, w, h - Math.floor(h * 0.68), SEA);
  // listing hull, bow up
  tri(x + 18, seaY + 4, x + 132, seaY - 14, x + 132, seaY + 8, INK);
  rect(x + 18, seaY - 2, 114, 6, INK);
  rect(x + 98, seaY - 26, 24, 18, RED);
  rect(x + 104, seaY - 34, 6, 8, INK);
  rect(x + 30, seaY - 18, 9, 20, INK);
  disc(x + 120, seaY - 30, 6, [122, 118, 112]);
  disc(x + 130, seaY - 32, 4, [142, 138, 132]);
  for (let lx = x + 6; lx < x + w - 6; lx += 24) {
    line(lx, seaY + 10, lx + 12, seaY + 10, [122, 172, 206]);
    line(lx + 4, seaY + 16, lx + 14, seaY + 16, [122, 172, 206]);
  }
}
function scenePoland(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, NIGHT);
  const cx = x + Math.floor(w * 0.32);
  const cy = y + Math.floor(h / 2);
  disc(cx, cy, 24, [18, 58, 28]);
  for (let r = 8; r <= 24; r += 8) {
    for (let a = 0; a < 44; a++) {
      const ang = (a / 44) * Math.PI * 2;
      setPix(cx + Math.round(Math.cos(ang) * r), cy + Math.round(Math.sin(ang) * r), [62, 202, 102]);
    }
  }
  line(cx, cy, cx + 20, cy - 10, [124, 255, 162]);
  disc(cx + 20, cy - 10, 3, [162, 255, 192]);
  line(cx, cy, cx - 16, cy + 12, [124, 255, 162]);
  // drone crossing the sky
  const dx = x + Math.floor(w * 0.74);
  const dy = y + 18;
  rect(dx - 16, dy - 2, 32, 4, WHITE);
  rect(dx - 3, dy - 5, 6, 10, WHITE);
  disc(dx - 18, dy, 3, WHITE);
  disc(dx + 18, dy, 3, WHITE);
  for (let i = 0; i < 14; i++) {
    setPix(x + 10 + ((i * 13) % (w - 20)), y + 8 + ((i * 7) % 12), WHITE);
  }
}
const MID_SCENES: ((x: number, y: number, w: number, h: number) => void)[] = [
  sceneEbola, sceneGDP, sceneChess, sceneCyclone, sceneTankerSink, scenePoland,
];

// Low-row icons (w ~160, h ~46): one bold glyph each.
function iconDown(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  const base = y + h - 8;
  const bars: [number, number][] = [[0.14, 26], [0.36, 18], [0.58, 12]];
  for (const [fx, bh] of bars) {
    rect(x + Math.floor(w * fx), base - bh, 18, bh, INK);
  }
  rect(x, base, w, 3, INK);
  line(x + 8, base - 34, x + w - 8, base - 16, RED);
  tri(x + w - 8, base - 22, x + w - 8, base - 10, x + w - 2, base - 16, RED);
}
function iconDove(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SAND);
  const cx = x + Math.floor(w * 0.42);
  const cy = y + Math.floor(h * 0.55);
  ellipse(cx, cy, 26, 12, WHITE);
  disc(cx + 22, cy - 8, 8, WHITE);
  tri(cx + 28, cy - 8, cx + 38, cy - 12, cx + 30, cy - 2, WHITE);
  disc(cx + 25, cy - 10, 2, INK);
  tri(cx - 20, cy + 2, cx - 34, cy - 10, cx - 30, cy + 8, WHITE);
  line(cx + 30, cy - 4, cx + 42, cy + 2, GREEN);
  disc(cx + 42, cy + 2, 3, GREEN);
}
function iconChip(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, INK);
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  rect(cx - 18, cy - 12, 36, 24, [232, 222, 196]);
  rect(cx - 9, cy - 5, 18, 10, INK);
  for (let i = -1; i <= 1; i++) {
    rect(cx + i * 12 - 2, cy - 18, 4, 6, GOLD);
    rect(cx + i * 12 - 2, cy + 12, 4, 6, GOLD);
    rect(cx - 24, cy + i * 8 - 2, 6, 4, GOLD);
    rect(cx + 18, cy + i * 8 - 2, 6, 4, GOLD);
  }
}
function iconRise(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [24, 60, 44]);
  const base = y + h - 8;
  line(x + 10, base - 6, x + Math.floor(w * 0.4), base - 22, GREEN);
  line(x + Math.floor(w * 0.4), base - 22, x + Math.floor(w * 0.62), base - 12, GREEN);
  line(x + Math.floor(w * 0.62), base - 12, x + w - 12, base - 32, GREEN);
  tri(x + w - 12, base - 38, x + w - 12, base - 26, x + w - 2, base - 32, GREEN);
  disc(x + Math.floor(w * 0.4), base - 22, 3, WHITE);
  disc(x + Math.floor(w * 0.62), base - 12, 3, WHITE);
  rect(x, base, w, 3, WHITE);
}
function iconCandle(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, NIGHT);
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  rect(cx - 8, cy - 2, 16, 16, WHITE);
  rect(cx - 2, cy - 8, 4, 6, GOLD);
  tri(cx - 5, cy - 22, cx, cy - 30, cx + 5, cy - 22, FLAME);
  disc(cx, cy - 18, 4, FLAME);
  for (let i = 0; i < 10; i++) {
    setPix(x + 8 + ((i * 17) % (w - 16)), y + 6 + ((i * 5) % 10), GOLD);
  }
}
function iconFlags(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  line(cx - 34, cy + 14, cx - 34, cy - 16, INK);
  line(cx + 6, cy + 14, cx + 6, cy - 16, INK);
  rect(cx - 34, cy - 16, 34, 10, RED);
  rect(cx - 34, cy - 6, 34, 4, WHITE);
  rect(cx + 6, cy - 16, 34, 10, [30, 60, 140]);
  rect(cx + 6, cy - 6, 34, 4, WHITE);
  rect(cx - 40, cy + 14, 92, 4, INK);
}
const LOW_ICONS: ((x: number, y: number, w: number, h: number) => void)[] = [
  iconDown, iconDove, iconChip, iconRise, iconCandle, iconFlags,
];

// ---- world map: coarse 52x12 grid, 8 px cells --------------------------------
// Land as [col, row, w, h] cell rects, drawn by hand on a rough world outline.
const LAND: [number, number, number, number][] = [
  [2, 1, 11, 2], [3, 3, 9, 1], [5, 4, 6, 1], [9, 5, 3, 1], // North America
  [15, 0, 3, 1], [15, 1, 2, 1], // Greenland
  [12, 6, 5, 1], [12, 7, 4, 2], [13, 9, 3, 1], [14, 10, 1, 1], // South America
  [25, 1, 4, 1], [25, 2, 5, 1], [26, 3, 2, 1], // Europe
  [25, 4, 6, 1], [25, 5, 7, 1], [26, 6, 5, 1], [27, 7, 4, 1], [28, 8, 2, 1], // Africa
  [30, 1, 16, 1], [30, 2, 17, 1], [31, 3, 15, 1], [33, 4, 11, 1], [36, 5, 6, 1], // Asia
  [38, 6, 3, 1], [40, 7, 2, 1], // SE Asia islands
  [40, 8, 6, 1], [41, 9, 4, 1], // Australia
];
const LANDC: RGB = [216, 192, 142];
// Pin positions: [story number, grid col, grid row].
const PINS: [number, number, number][] = [
  [1, 33, 3], [2, 11, 2], [3, 27, 4], [4, 27, 6], [5, 7, 3],
  [6, 33, 6], [7, 39, 4], [8, 23, 3], [9, 28, 2], [10, 23, 1],
  [11, 30, 4], [12, 44, 4], [13, 4, 3], [14, 35, 5], [15, 9, 4],
];

function drawMap(x: number, y: number): void {
  const cw = 8;
  rect(x, y, 52 * cw, 12 * cw, SKY);
  for (const [c, r, w, h] of LAND) {
    rect(x + c * cw, y + r * cw, w * cw, h * cw, LANDC);
  }
  // graticule: faint lines every 13 cols
  for (let gx = 13; gx < 52; gx += 13) {
    for (let gy = y + 4; gy < y + 96; gy += 8) setPix(x + gx * cw, gy, [160, 190, 210]);
  }
  for (const [n, c, r] of PINS) {
    const px2 = x + c * cw + 4;
    const py2 = y + r * cw + 4;
    disc(px2, py2, 6, RED);
    const s = String(n);
    drawText(px2 - Math.floor(textWidth(s, 1) / 2), py2 - 3, s, 1, WHITE);
  }
}

// ---- layout -----------------------------------------------------------------
function build(): void {
  fillAll(PAPER);
  // page frame
  rect(8, 8, W - 16, 3, INK);
  rect(8, H - 11, W - 16, 3, INK);
  rect(8, 8, 3, H - 16, INK);
  rect(W - 11, 8, 3, H - 16, INK);

  // masthead: kicker, nameplate, dateline, sub-headline
  drawTextCentered(512, 16, "THE WORLD IN ONE DAY  -  36 STORIES  -  7 REGIONS", 1, INKSOFT);
  drawTextCentered(512, 28, "THE WORLD", 8, INK);
  drawTextCentered(512, 90, "FRIDAY 27 NOVEMBER 2026", 4, RED);
  rect(20, 122, 984, 2, INK);
  drawTextCentered(512, 128, "STORM HITS 80M - PARADE OFF - US UP 4.3% - KUWAIT IN CRISIS", 2, RED);
  rect(20, 148, 984, 1, INKSOFT);

  // big-number strip
  const cellW = 164;
  for (let i = 0; i < NUMBERS.length; i++) {
    const cx = 20 + i * cellW;
    if (i > 0) rect(cx - 1, 158, 1, 44, INKSOFT);
    drawTextCentered(cx + Math.floor(cellW / 2), 156, NUMBERS[i][0], 3, RED);
    const lab = wrap(NUMBERS[i][1], 1, cellW - 12);
    let ly = 180;
    for (const ln of lab) {
      drawTextCentered(cx + Math.floor(cellW / 2), ly, ln, 1, INK);
      ly += 8;
    }
  }
  rect(20, 200, 984, 2, INK);

  // region bar, widths proportional to counts
  let bx = 20;
  const unit = 984 / 35;
  for (let i = 0; i < REGION_BAR.length; i++) {
    const [name, col, count] = REGION_BAR[i];
    const bw = i === REGION_BAR.length - 1 ? 1004 - bx : Math.floor(count * unit);
    rect(bx, 204, bw, 20, col);
    const label = name + " " + count;
    const tc: RGB = col === GOLD ? INK : WHITE;
    drawTextCentered(bx + Math.floor(bw / 2), 210, label, 1, tc);
    bx += bw;
  }

  // lead stories: scene, kicker, hand-balanced headline, deck, sources
  const leadScenes = [sceneKuwait, sceneStorm, sceneCairo];
  for (let i = 0; i < 3; i++) {
    const L = LEADS[i];
    const lx = 20 + i * 333;
    leadScenes[i](lx, 230, 318, 120);
    rect(lx, 354, 10, 10, RED);
    drawText(lx + 14, 355, L.n + " " + L.place + " - " + L.topic, 1, RED);
    let hy = 370;
    for (const ln of L.lines) {
      drawText(lx, hy, ln, 3, INK);
      hy += 22;
    }
    const deck = wrap(L.d, 2, 318);
    let dy = 462;
    for (const ln of deck) {
      drawText(lx, dy, ln, 2, INKSOFT);
      dy += 15;
    }
    drawText(lx, 496, L.src, 1, INKSOFT);
  }
  rect(20, 508, 984, 2, INK);

  // mid briefs: scene, kicker, headline, deck
  for (let i = 0; i < 6; i++) {
    const B = MIDS[i];
    const mx = 20 + i * 165;
    MID_SCENES[i](mx, 514, 155, 64);
    rect(mx, 582, 10, 10, RED);
    drawText(mx + 14, 583, B.n + " " + B.place, 1, RED);
    const hl = wrap(B.h, 2, 155);
    let hy = 598;
    for (const ln of hl) {
      drawText(mx, hy, ln, 2, INK);
      hy += 15;
    }
    const dl = wrap(B.d, 1, 155);
    let dy = 632;
    for (const ln of dl) {
      drawText(mx, dy, ln, 1, INKSOFT);
      dy += 9;
    }
  }

  // low briefs: icon, kicker, headline, deck
  for (let i = 0; i < 6; i++) {
    const B = LOWS[i];
    const mx = 20 + i * 165;
    LOW_ICONS[i](mx, 656, 155, 42);
    rect(mx, 702, 10, 10, RED);
    drawText(mx + 14, 703, B.n + " " + B.place, 1, RED);
    const hl = wrap(B.h, 2, 155);
    let hy = 718;
    for (const ln of hl) {
      drawText(mx, hy, ln, 2, INK);
      hy += 15;
    }
    const dl = wrap(B.d, 1, 155);
    let dy = 752;
    for (const ln of dl) {
      drawText(mx, dy, ln, 1, INKSOFT);
      dy += 9;
    }
  }
  rect(20, 776, 984, 2, INK);

  // map + legend
  drawText(20, 782, "WHERE IT HAPPENED", 2, RED);
  drawText(880, 784, "PINS = STORY NUMBERS", 1, INKSOFT);
  drawMap(20, 800);
  drawText(452, 800, "7 REGIONS - 36 STORIES", 2, INK);
  drawText(452, 824, "NORTH AMERICA 6   EUROPE 5   MIDDLE EAST 5   ASIA 7", 1, INK);
  drawText(452, 836, "AFRICA 3   LATIN AMERICA 3   BUSINESS + SPORT 6", 1, INK);
  drawText(452, 858, "EVERY PIN IS A STORY ON THIS PAGE.", 1, INKSOFT);
  drawText(452, 870, "PINS MATCH THE STORY NUMBERS.", 1, INKSOFT);

  // also list: 3 columns x 7 rows
  drawText(20, 902, "ALSO ON FRIDAY 27 NOVEMBER - 21 MORE STORIES", 2, INK);
  rect(20, 920, 984, 1, INKSOFT);
  for (let i = 0; i < ALSO.length; i++) {
    const col = Math.floor(i / 7);
    const row = i % 7;
    drawText(20 + col * 333, 926 + row * 9, ALSO[i], 1, INK);
  }

  // date-check box: honest about the hero breaking Thu 26 Nov
  rect(20, 994, 984, 2, RED);
  drawText(20, 997, "DATE CHECK - 35 STORIES FIRST REPORTED FRI 27 NOV 2026.", 1, RED);
  drawText(20, 1006, "KUWAIT STRIKE BROKE THU 26 NOV AND LED EVERY FRONT PAGE ON FRI 27 NOV - SOURCES: CNN - WSJ - REUTERS - AP - BBC - NDTV - MINT", 1, INK);
}

// ---- main -------------------------------------------------------------------
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
build();
writeFileSync(outDir + "/entry.png", encodePNG());
