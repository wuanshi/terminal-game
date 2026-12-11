#!/usr/bin/env node
"use strict";

// 终端像素平台跳跃。运行: node mario.js
// 方向键或 A D 移动，空格 / K 跳，J 或 X 加速，P 暂停，Q 退出。

const fs = require("fs");
const path = require("path");

const BEST_FILE = path.join(__dirname, "mario-best.json");
const T = 8;
const WORLD_H = 15;
const GROUND = 13;
const WALK_ROW = GROUND - 1;

const WALK = 1.12;
const RUN = 1.78;
const ACC = 0.18;
const ACC_RUN = 0.28;
const BRAKE = 0.36;
const FRICTION = 0.3;
const AIR = 0.09;
const GRAV = 0.36;
const JUMP = -5.05;
const MAX_FALL = 5.4;
const STOMP_VY = -3.2;

const SOLID = new Set(["#", "G", "D", "B", "?", "&", "=", "E", "X", "U", "V", "u", "v", "H", "A"]);

const PAL = {};
const COLORS = [];
function addColor(name, rgb) {
  PAL[name] = COLORS.length;
  COLORS.push(rgb);
}

addColor("sky", [126, 140, 148]);
addColor("hill", [86, 104, 78]);
addColor("red", [156, 78, 70]);
addColor("redDark", [112, 56, 50]);
addColor("skin", [188, 156, 132]);
addColor("brown", [96, 68, 46]);
addColor("brownDark", [62, 42, 30]);
addColor("blue", [70, 82, 112]);
addColor("blueDark", [44, 52, 74]);
addColor("yellow", [168, 148, 92]);
addColor("gold", [132, 108, 64]);
addColor("white", [204, 200, 190]);
addColor("black", [32, 30, 28]);
addColor("green", [78, 108, 74]);
addColor("greenDark", [46, 68, 46]);
addColor("lime", [122, 136, 100]);
addColor("brick", [138, 90, 62]);
addColor("brickLight", [168, 122, 90]);
addColor("dirt", [118, 84, 58]);
addColor("dirtDark", [82, 58, 42]);
addColor("pipe", [64, 102, 74]);
addColor("pipeDark", [36, 62, 46]);
addColor("pipeLight", [102, 128, 100]);
addColor("cloud", [168, 172, 168]);
addColor("cloudShade", [132, 138, 140]);
addColor("goomba", [140, 100, 68]);
addColor("goombaDark", [92, 64, 44]);
addColor("castle", [124, 122, 116]);
addColor("castleDark", [76, 74, 70]);
addColor("used", [136, 134, 126]);
addColor("lava", [164, 80, 56]);
addColor("lavaLight", [180, 120, 72]);
addColor("metal", [142, 140, 132]);
addColor("metalDark", [92, 90, 86]);

const GLYPH = {
  R: "red",
  r: "redDark",
  S: "skin",
  N: "brown",
  n: "brownDark",
  B: "blue",
  b: "blueDark",
  Y: "yellow",
  y: "gold",
  W: "white",
  E: "black",
  G: "green",
  g: "greenDark",
  L: "lime",
  O: "brick",
  o: "brickLight",
  D: "dirt",
  d: "dirtDark",
  P: "pipe",
  p: "pipeDark",
  Q: "pipeLight",
  C: "cloud",
  c: "cloudShade",
  M: "goomba",
  m: "goombaDark",
  H: "castle",
  h: "castleDark",
  U: "used",
  Z: "lava",
  z: "lavaLight",
  T: "metal",
  t: "metalDark"
};

function glyphIndex(ch) {
  if (ch === "." || ch === " ") return -1;
  const name = GLYPH[ch];
  return name ? PAL[name] : -1;
}

const THEMES = {
  overworld: {
    sky: [126, 140, 148],
    hill: [86, 104, 78],
    sun: [186, 168, 118],
    recolor: null
  },
  underground: {
    sky: [28, 30, 34],
    hill: [40, 42, 48],
    sun: [150, 152, 148],
    recolor: {
      green: [78, 90, 108],
      greenDark: [46, 54, 68],
      lime: [112, 120, 132],
      dirt: [52, 50, 60],
      dirtDark: [34, 32, 40]
    }
  },
  castle: {
    sky: [40, 32, 30],
    hill: [62, 46, 42],
    sun: [168, 112, 80],
    recolor: {
      green: [108, 84, 72],
      greenDark: [68, 50, 44],
      lime: [140, 112, 92],
      dirt: [84, 52, 44],
      dirtDark: [52, 30, 26]
    }
  }
};

const THEME_RECOLOR = {};
Object.keys(THEMES).forEach((name) => {
  const src = THEMES[name].recolor;
  if (!src) return;
  const map = {};
  Object.keys(src).forEach((key) => {
    map[PAL[key]] = src[key];
  });
  THEME_RECOLOR[name] = map;
});

function themeColor(idx, themeName) {
  const theme = THEMES[themeName] || THEMES.overworld;
  if (idx === PAL.sky) return theme.sky;
  if (idx === PAL.hill) return theme.hill;
  const rec = THEME_RECOLOR[themeName];
  if (rec && rec[idx]) return rec[idx];
  return COLORS[idx] || theme.sky;
}

function mustArt(name, rows, w, h) {
  if (rows.length !== h) throw new Error(name + " height " + rows.length);
  rows.forEach((row) => {
    if (row.length !== w) throw new Error(name + " width " + row.length + " [" + row + "]");
    for (const ch of row) {
      if (ch !== "." && !GLYPH[ch]) throw new Error(name + " bad pixel " + ch);
    }
  });
}

const SPR = {
  mario: [
    "..RRRR..",
    ".RRRRRR.",
    ".RRRRRR.",
    ".SSSWES.",
    "..RRRR..",
    ".BBBBBB.",
    "BBN..NBB",
    "NN....NN"
  ],
  marioWalk: [
    "..RRRR..",
    ".RRRRRR.",
    ".RRRRRR.",
    ".SSSWES.",
    "..RRRR..",
    ".BBBBBB.",
    ".BN..NB.",
    "N.N..N.N"
  ],
  marioJump: [
    "..RRRR..",
    ".RRRRRR.",
    ".RRRRRR.",
    ".SSSWES.",
    ".RRRRRR.",
    "BBBBBBBB",
    ".NNNNNN.",
    "N......N"
  ],
  big: [
    "..RRRR..",
    ".RRRRRR.",
    "RRRRRRRR",
    ".SSSSSS.",
    ".SSSWES.",
    "..RRRR..",
    "RRRRRRRR",
    "R.RRRR.R",
    "BB.BB.BB",
    "BBBBBBBB",
    ".BBBBBB.",
    ".BB..BB.",
    ".BB..BB.",
    "NN....NN",
    "NNN..NNN",
    ".N....N."
  ],
  bigWalk: [
    "..RRRR..",
    ".RRRRRR.",
    "RRRRRRRR",
    ".SSSSSS.",
    ".SSSWES.",
    "..RRRR..",
    "RRRRRRRR",
    "R.RRRR.R",
    "BB.BB.BB",
    "BBBBBBBB",
    ".BBBBBB.",
    ".BB..BB.",
    ".BB..BB.",
    ".NN..NN.",
    "NN....NN",
    "N......N"
  ],
  bigJump: [
    "..RRRR..",
    ".RRRRRR.",
    "RRRRRRRR",
    ".SSSSSS.",
    ".SSSWES.",
    "..RRRR..",
    "RRRRRRRR",
    "R.RRRR.R",
    "BBBBBBBB",
    ".BBBBBB.",
    "BB.BB.BB",
    ".BB..BB.",
    "NN....NN",
    ".NNNNNN.",
    "N......N",
    "........"
  ],
  goomba: [
    ".MMMMMM.",
    "MMMMMMMM",
    "MMEEEEEM",
    "MEWEEWEM",
    "MMEEEEEM",
    ".MMMMMM.",
    ".mmmmmm.",
    "mm.mm.mm"
  ],
  goomba2: [
    ".MMMMMM.",
    "MMMMMMMM",
    "MMEEEEEM",
    "MEWEEWEM",
    "MMEEEEEM",
    ".MMMMMM.",
    "mmmmmmmm",
    ".mm..mm."
  ],
  squash: [
    "........",
    "........",
    "........",
    "........",
    ".MMMMMM.",
    "MEWEEWEM",
    "MMMMMMMM",
    "mmmmmmmm"
  ],
  koopa: [
    ".GGGGGG.",
    "GGGGGGGG",
    "GWEEGGEG",
    "GGGGGGGG",
    ".YYYYYY.",
    "YYYYYYYY",
    "YY.YY.YY",
    ".G....G."
  ],
  koopa2: [
    ".GGGGGG.",
    "GGGGGGGG",
    "GWEEGGEG",
    "GGGGGGGG",
    ".YYYYYY.",
    "YYYYYYYY",
    ".YY..YY.",
    "G......G"
  ],
  shell: [
    "........",
    ".GGGGGG.",
    "GGYYYYGG",
    "GYYYYYYG",
    "GY.YY.YG",
    "GYYYYYYG",
    "GGYYYYGG",
    ".GGGGGG."
  ],
  shroom: [
    "..RRRR..",
    ".RRRRRR.",
    "RRWWRWRR",
    "RRRRRRRR",
    ".YYYYYY.",
    "YYYYYYYY",
    "YY.YY.YY",
    ".Y....Y."
  ],
  coin: [
    "..YYYY..",
    ".YYYYYY.",
    "YYYYYYYY",
    "YYYWWYYY",
    "YYYYYYYY",
    ".YYYYYY.",
    "..YYYY..",
    "........"
  ],
  coin2: [
    "...YY...",
    "..YYYY..",
    ".YYYYYY.",
    "..YWYY..",
    ".YYYYYY.",
    "..YYYY..",
    "...YY...",
    "........"
  ],
  coin3: [
    "....Y...",
    "...YY...",
    "...YY...",
    "...YY...",
    "...YY...",
    "...YY...",
    "....Y...",
    "........"
  ],
  ground: [
    "LGLGLGLG",
    "gGGGGGGG",
    "DDDDDDDD",
    "DdDdDdDd",
    "DDDDDDDD",
    "dDdDdDdD",
    "DDDDDDDD",
    "DdDdDdDd"
  ],
  dirt: [
    "dDdDdDdD",
    "DdDdDdDd",
    "dDDDdDDD",
    "DdDdDdDd",
    "dDdDdDdD",
    "DDDdDDDd",
    "dDdDdDdD",
    "DdDdDdDd"
  ],
  brick: [
    "OOOOOOOO",
    "OoOoOoOo",
    "OOOOOOOO",
    "oOoOoOoO",
    "OOOOOOOO",
    "OoOoOoOo",
    "OOOOOOOO",
    "oOoOoOoO"
  ],
  question: [
    "YYYYYYYY",
    "YYEEEYYY",
    "YEYYYEYY",
    "YYYYYEYY",
    "YYYYEYYY",
    "YYYYYYYY",
    "YYYEEYYY",
    "YYYYYYYY"
  ],
  question2: [
    "WWWWWWWW",
    "WWEEEWWW",
    "WEWWWEWW",
    "WWWWWEEW",
    "WWWWEEWW",
    "WWWWWWWW",
    "WWWEEWWW",
    "WWWWWWWW"
  ],
  used: [
    "EEEEEEEE",
    "EUUUUUUE",
    "EUUEEUUE",
    "EUUUUUUE",
    "EUUEEUUE",
    "EUUUUUUE",
    "EUUEEUUE",
    "EEEEEEEE"
  ],
  metal: [
    "tttttttt",
    "tTTTTTTt",
    "tTWWWWTt",
    "tTTTTTTT",
    "tTTTTTTT",
    "tTWWWWTt",
    "tTTTTTTt",
    "tttttttt"
  ],
  pipeTopL: [
    "pPPPPPPP",
    "pQQQQQQQ",
    "pQQQQQQp",
    "pPPPPPPp",
    ".pPPPPpp",
    ".pPQQPpp",
    ".pPQQPpp",
    ".pPPPPpp"
  ],
  pipeTopR: [
    "PPPPPPPp",
    "QQQQQQQp",
    "pQQQQQQp",
    "pPPPPPPp",
    "ppPPPPp.",
    "ppPQQPp.",
    "ppPQQPp.",
    "ppPPPPp."
  ],
  pipeL: [
    ".pPPPPpp",
    ".pPQQPpp",
    ".pPQQPpp",
    ".pPPPPpp",
    ".pPPPPpp",
    ".pPQQPpp",
    ".pPQQPpp",
    ".pPPPPpp"
  ],
  pipeR: [
    "ppPPPPp.",
    "ppPQQPp.",
    "ppPQQPp.",
    "ppPPPPp.",
    "ppPPPPp.",
    "ppPQQPp.",
    "ppPQQPp.",
    "ppPPPPp."
  ],
  castle: [
    "hhhhhhhh",
    "hHHHhHHh",
    "hHHHhHHh",
    "hhhhhhhh",
    "hHHhhHHh",
    "hHHHhHHh",
    "hhhhhhhh",
    "hHHHHHHh"
  ],
  door: [
    "hEEEEEEE",
    "hEhEhEhE",
    "hEEEEEEE",
    "hEEEEEEE",
    "hEhEhEhE",
    "hEEEEEEE",
    "hEEEEEEE",
    "hEEEEEEE"
  ],
  pole: [
    ".W......",
    ".W......",
    ".W......",
    ".W......",
    ".W......",
    ".W......",
    ".W......",
    ".WW....."
  ],
  flag: [
    ".WGGGGG.",
    ".WGGGGG.",
    ".WGGGG..",
    ".WG.....",
    ".W......",
    ".W......",
    ".W......",
    ".W......"
  ],
  flag2: [
    ".W.GGGG.",
    ".WGGGGG.",
    ".WGGGG..",
    ".WGG....",
    ".W......",
    ".W......",
    ".W......",
    ".W......"
  ],
  cloudL: [
    "...CCCCC",
    "..CCCCCC",
    ".CCCCCCC",
    "CCCCCCCC",
    "CCCcCCCC",
    ".CCCCCCC",
    "..CCCCC.",
    "........"
  ],
  cloudR: [
    "CCCC....",
    "CCCCCC..",
    "CCCCCCC.",
    "CCCCCCCC",
    "CCCCcCCC",
    "CCCCCCC.",
    ".CCCCC..",
    "........"
  ],
  bush: [
    "........",
    ".LLGGLL.",
    "LGGGGGGL",
    "GLGGGGLG",
    "GGGGGGGG",
    "GGLGGLGG",
    "GGGGGGGG",
    ".GGGGGG."
  ],
  lava: [
    "zZzZzZzZ",
    "ZZZZZZZZ",
    "zZZZZzZZ",
    "zzzzzzzz",
    "ZzzZzzZz",
    "zzzzzzzz",
    "zZZZZZZz",
    "ZZZZZZZZ"
  ],
  lava2: [
    "ZzZzZzZz",
    "zZZZZZZz",
    "ZZZzZZZZ",
    "ZzzzzzzZ",
    "zZzzZzzZ",
    "ZZZZZZZZ",
    "ZzZZZZZz",
    "zzzzzzzz"
  ]
};

function freezeArt() {
  Object.keys(SPR).forEach((name) => {
    const rows = SPR[name];
    const tall = rows.length > 8;
    mustArt(name, rows, 8, tall ? 16 : 8);
  });
}
freezeArt();

const FONT = {
  "0": ["XXX", "X.X", "X.X", "X.X", "XXX"],
  "1": ["..X", "..X", "..X", "..X", "..X"],
  "2": ["XXX", "..X", "XXX", "X..", "XXX"],
  "3": ["XXX", "..X", "XXX", "..X", "XXX"],
  "4": ["X.X", "X.X", "XXX", "..X", "..X"],
  "5": ["XXX", "X..", "XXX", "..X", "XXX"],
  "6": ["XXX", "X..", "XXX", "X.X", "XXX"],
  "7": ["XXX", "..X", "..X", "..X", "..X"],
  "8": ["XXX", "X.X", "XXX", "X.X", "XXX"],
  "9": ["XXX", "X.X", "XXX", "..X", "XXX"],
  "+": [".X.", ".X.", "XXX", ".X.", ".X."],
  U: ["X.X", "X.X", "X.X", "X.X", "XXX"],
  P: ["XX.", "X.X", "XX.", "X..", "X.."]
};

function makeLevel(width, theme, name, title, build) {
  const rows = Array.from({ length: WORLD_H }, () => Array(width).fill("."));
  for (let x = 0; x < width; x++) {
    rows[GROUND][x] = "G";
    rows[GROUND + 1][x] = "D";
  }
  function set(x, y, ch) {
    if (y < 0 || x < 0 || y >= WORLD_H || x >= width) {
      throw new Error(name + " 越界 " + ch + " @ " + x + "," + y);
    }
    rows[y][x] = ch;
  }
  const api = {
    GROUND,
    W: WALK_ROW,
    width,
    set,
    pit(x, w) {
      for (let i = 0; i < w; i++) {
        set(x + i, GROUND, ".");
        set(x + i, GROUND + 1, ".");
      }
    },
    lava(x, w) {
      for (let i = 0; i < w; i++) {
        set(x + i, GROUND, ".");
        set(x + i, GROUND + 1, "L");
      }
    },
    pipe(x, h) {
      const top = GROUND - h;
      set(x, top, "U");
      set(x + 1, top, "V");
      for (let y = top + 1; y < GROUND; y++) {
        set(x, y, "u");
        set(x + 1, y, "v");
      }
    },
    stair(x, n) {
      for (let i = 0; i < n; i++) {
        for (let k = 0; k <= i; k++) set(x + i, GROUND - 1 - k, "X");
      }
    },
    stairDown(x, n) {
      for (let i = 0; i < n; i++) {
        const hh = n - i;
        for (let k = 0; k < hh; k++) set(x + i, GROUND - 1 - k, "X");
      }
    },
    platform(x, y, w, ch) {
      for (let i = 0; i < w; i++) set(x + i, y, ch || "X");
    },
    blocks(x, y, pattern) {
      for (let i = 0; i < pattern.length; i++) {
        if (pattern[i] !== ".") set(x + i, y, pattern[i]);
      }
    },
    coins(x, y, n, gap) {
      const step = gap || 2;
      for (let i = 0; i < n; i++) set(x + i * step, y, "c");
    },
    bush(x) {
      set(x, WALK_ROW, "Z");
    },
    cloud(x, y) {
      set(x, y, "(");
      set(x + 1, y, ")");
    },
    flag(x) {
      for (let y = GROUND - 6; y < GROUND; y++) set(x, y, y === GROUND - 6 ? "f" : "F");
    },
    castle(x) {
      const top = GROUND - 5;
      for (let y = top; y < GROUND; y++) {
        for (let i = 0; i < 6; i++) set(x + i, y, "H");
      }
      set(x + 2, GROUND - 1, "A");
      set(x + 3, GROUND - 1, "A");
      set(x + 2, GROUND - 2, "A");
      set(x + 3, GROUND - 2, "A");
    }
  };
  build(api);
  return {
    name,
    title,
    theme,
    map: rows.map((row) => row.join(""))
  };
}

const LEVELS = [
  makeLevel(128, "overworld", "第1关", "草原", (a) => {
    a.set(3, a.W, "S");
    a.bush(8);
    a.cloud(14, 4);
    a.cloud(40, 5);
    a.cloud(78, 4);
    a.cloud(110, 5);
    a.coins(12, 10, 3, 2);
    a.set(18, a.W, "o");
    a.blocks(22, 8, "B?&?B");
    a.set(30, a.W, "o");
    a.pit(38, 3);
    a.coins(38, 10, 2, 2);
    a.pipe(50, 2);
    a.bush(46);
    a.set(56, a.W, "o");
    a.set(64, a.W, "k");
    a.pit(72, 3);
    a.pipe(82, 3);
    a.blocks(88, 8, "??B");
    a.set(96, a.W, "o");
    a.stair(102, 4);
    a.platform(106, GROUND - 4, 5, "X");
    a.set(108, GROUND - 7, "c");
    a.stairDown(111, 4);
    a.flag(118);
    a.castle(121);
  }),
  makeLevel(148, "underground", "第2关", "水道", (a) => {
    a.set(3, a.W, "S");
    a.coins(10, 10, 4, 2);
    a.pipe(18, 2);
    a.set(24, a.W, "o");
    a.blocks(28, 8, "&B?B");
    a.pit(36, 3);
    a.pipe(46, 3);
    a.set(52, a.W, "k");
    a.set(60, a.W, "o");
    a.pit(68, 4);
    a.coins(68, 9, 3, 2);
    a.pipe(80, 4);
    a.platform(88, 10, 8, "X");
    a.set(91, 9, "o");
    a.coins(88, 7, 3, 2);
    a.pit(100, 4);
    a.set(108, a.W, "k");
    a.blocks(112, 8, "B?B");
    a.stair(118, 4);
    a.platform(122, GROUND - 4, 4, "X");
    a.stairDown(126, 4);
    a.flag(132);
    a.castle(135);
  }),
  makeLevel(124, "castle", "第3关", "城堡", (a) => {
    a.set(3, a.W, "S");
    a.set(12, a.W, "o");
    a.lava(18, 3);
    a.set(26, a.W, "o");
    a.blocks(30, 8, "B?B");
    a.lava(40, 4);
    a.set(50, a.W, "k");
    a.pipe(56, 2);
    a.lava(66, 4);
    a.set(76, a.W, "o");
    a.blocks(80, 8, "&??");
    a.lava(90, 3);
    a.stair(98, 4);
    a.platform(102, GROUND - 4, 4, "X");
    a.stairDown(106, 4);
    a.flag(114);
    a.castle(117);
  })
];

function validateLevels(levels) {
  levels.forEach((level) => {
    const width = level.map[0].length;
    level.map.forEach((row) => {
      if (row.length !== width) throw new Error(level.name + " 行宽不一致");
    });
    const all = level.map.join("");
    if (!all.includes("S")) throw new Error(level.name + " 没有出生点");
    if (!all.includes("f")) throw new Error(level.name + " 没有旗杆");
  });
}
validateLevels(LEVELS);

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function tileAt(map, tx, ty) {
  if (ty < 0) return ".";
  if (!map.length) return ".";
  if (tx < 0 || tx >= map[0].length) return "#";
  if (ty >= map.length) return ".";
  return map[ty][tx];
}

function solidAt(map, px, py) {
  return SOLID.has(tileAt(map, Math.floor(px / T), Math.floor(py / T)));
}

function rectHits(map, x, y, w, h) {
  const list = [];
  if (w <= 0 || h <= 0) return list;
  const x0 = Math.floor(x / T);
  const y0 = Math.floor(y / T);
  const x1 = Math.floor((x + w - 0.001) / T);
  const y1 = Math.floor((y + h - 0.001) / T);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const ch = tileAt(map, tx, ty);
      if (!SOLID.has(ch)) continue;
      list.push({ tx, ty, ch, l: tx * T, t: ty * T, r: tx * T + T, b: ty * T + T });
    }
  }
  return list;
}

function tryStep(map, ent, hits) {
  const feet = ent.y + ent.h;
  for (let i = 0; i < hits.length; i++) {
    const rise = feet - hits[i].t;
    if (!(rise > 0 && rise <= T + 0.01)) return false;
  }
  const surface = Math.min.apply(null, hits.map((h) => h.t));
  const oldY = ent.y;
  ent.y = surface - ent.h;
  const blocked = rectHits(map, ent.x + 0.35, ent.y, Math.max(0.2, ent.w - 0.7), ent.h);
  if (blocked.length) {
    ent.y = oldY;
    return false;
  }
  ent.vy = 0;
  ent.onGround = true;
  return true;
}

function moveActor(map, ent, opts) {
  ent.x += ent.vx;
  const xHits = rectHits(map, ent.x, ent.y + 0.45, ent.w, Math.max(0.2, ent.h - 0.9));
  ent.hitWall = 0;
  if (xHits.length) {
    const stepped = opts.step && ent.vy >= -0.45 && tryStep(map, ent, xHits);
    if (!stepped) {
      const dir = Math.sign(ent.vx);
      if (dir > 0) ent.x = Math.min.apply(null, xHits.map((h) => h.l)) - ent.w;
      else if (dir < 0) ent.x = Math.max.apply(null, xHits.map((h) => h.r));
      else ent.x = Math.min.apply(null, xHits.map((h) => h.l)) - ent.w;
      ent.hitWall = dir || 1;
      ent.vx = 0;
    }
  }

  ent.vy = Math.min(MAX_FALL, ent.vy + GRAV);
  ent.y += ent.vy;
  const prevBottom = ent.y + ent.h - ent.vy;
  const prevTop = ent.y - ent.vy;
  ent.onGround = false;
  ent.bonk = [];
  const yHits = rectHits(map, ent.x + 0.4, ent.y, Math.max(0.2, ent.w - 0.8), ent.h);
  if (!yHits.length) return;

  if (ent.vy > 0) {
    let floors = yHits.filter((h) => h.t >= prevBottom - 1);
    if (!floors.length) floors = yHits.filter((h) => h.t >= ent.y + ent.h * 0.45);
    if (floors.length) {
      ent.y = Math.min.apply(null, floors.map((h) => h.t)) - ent.h;
      ent.vy = 0;
      ent.onGround = true;
    }
  } else if (ent.vy < 0) {
    let ceils = yHits.filter((h) => h.b <= prevTop + 1);
    if (!ceils.length) ceils = yHits.filter((h) => h.b <= ent.y + 2);
    if (ceils.length) {
      ent.y = Math.max.apply(null, ceils.map((h) => h.b));
      ent.vy = 0;
      ent.bonk = ceils.filter((h) => Math.abs(h.b - ent.y) < 1.25);
    }
  }
}

function approach(v, target, rate) {
  if (v < target) return Math.min(target, v + rate);
  if (v > target) return Math.max(target, v - rate);
  return v;
}

function createGame(options) {
  const opts = options || {};
  const s = {
    levels: opts.levels || LEVELS,
    best: opts.best || 0,
    onBest: opts.onBest || null,
    state: "title",
    frame: 0,
    levelIndex: 0,
    map: [],
    theme: "overworld",
    levelName: "",
    levelTitle: "",
    player: null,
    enemies: [],
    coins: [],
    items: [],
    particles: [],
    popups: [],
    bumps: {},
    pole: null,
    score: 0,
    coinCount: 0,
    lives: 3,
    timeLeft: 300,
    timeAcc: 0,
    combo: 0,
    coyote: 0,
    jumpBuf: 0,
    newBest: false,
    deathReason: "",
    deathTimer: 0,
    clearTimer: 0,
    clearText: "",
    victoryTimer: 0,
    camX: 0,
    camY: 0,
    camInit: false,
    shake: 0,
    view: opts.view || { worldW: 176, worldH: 96 },
    spawn: { x: 24, y: 96 }
  };

  function addScore(n, x, y, label) {
    s.score += n;
    if (label && x != null) popup(x, y, label);
    if (s.score > s.best) {
      s.best = s.score;
      s.newBest = true;
      if (s.onBest) s.onBest(s.best);
    }
  }

  function popup(x, y, text) {
    s.popups.push({ x, y, text, life: 42, vy: -0.35, color: text === "1UP" ? PAL.green : PAL.yellow });
    if (s.popups.length > 6) s.popups.shift();
  }

  function burst(x, y, color) {
    const bits = [
      [-1.1, -2.1],
      [1.1, -2.1],
      [-0.5, -2.8],
      [0.5, -2.8]
    ];
    bits.forEach((d) => {
      s.particles.push({ x, y, vx: d[0], vy: d[1], life: 22, color, grav: 0.18, w: 3, h: 3 });
    });
  }

  function addCoin(n, x, y) {
    s.coinCount += n;
    addScore(200 * n, x, y, "200");
    while (s.coinCount >= 100) {
      s.coinCount -= 100;
      s.lives = Math.min(99, s.lives + 1);
      popup(x, y - 12, "1UP");
    }
  }

  function loadLevel(index, mode) {
    const src = s.levels[index];
    s.levelIndex = index;
    s.theme = src.theme;
    s.levelName = src.name;
    s.levelTitle = src.title;
    s.map = src.map.map((row) => row.split(""));
    s.enemies = [];
    s.coins = [];
    s.items = [];
    s.particles = [];
    s.popups = [];
    s.bumps = {};
    s.pole = null;
    s.timeLeft = 300;
    s.timeAcc = 0;
    s.combo = 0;
    s.jumpBuf = 0;
    s.coyote = 0;
    s.camInit = false;
    s.shake = 0;
    let mob = 0;
    let spawn = { x: 24, y: GROUND * T - 8 };
    for (let y = 0; y < s.map.length; y++) {
      for (let x = 0; x < s.map[y].length; x++) {
        const ch = s.map[y][x];
        if (ch === "S") {
          spawn = { x: x * T, y: (y + 1) * T - 8 };
          s.map[y][x] = ".";
        } else if (ch === "o" || ch === "k") {
          const dir = mob % 2 === 0 ? -1 : 1;
          mob += 1;
          s.enemies.push({
            kind: ch === "k" ? "koopa" : "goomba",
            state: "walk",
            x: x * T,
            y: (y + 1) * T - 8,
            w: 7,
            h: 8,
            vx: dir * (ch === "k" ? 0.28 : 0.36),
            vy: 0,
            onGround: false,
            timer: 0,
            dead: false
          });
          s.map[y][x] = ".";
        } else if (ch === "c") {
          s.coins.push({ x: x * T, y: y * T, w: 8, h: 8, phase: (x + y) % 4 });
          s.map[y][x] = ".";
        } else if (ch === "f") {
          s.pole = { tx: x, x: x * T + 2, top: y * T, bottom: GROUND * T };
        }
      }
    }
    s.spawn = spawn;
    s.player = {
      x: spawn.x,
      y: spawn.y,
      w: 7,
      h: 8,
      vx: 0,
      vy: 0,
      onGround: false,
      big: false,
      facing: 1,
      invuln: mode === "respawn" ? 110 : 0,
      jumping: false
    };
  }

  function die(reason) {
    if (s.state !== "play") return;
    s.state = "death";
    s.deathReason = reason || "失败了";
    s.deathTimer = 72;
    s.player.vx = 0;
    s.player.vy = -4.3;
    s.player.jumping = false;
  }

  function finishDeath() {
    s.lives -= 1;
    if (s.lives <= 0) {
      s.state = "gameover";
      return;
    }
    loadLevel(s.levelIndex, "respawn");
    s.state = "play";
  }

  function grow() {
    const player = s.player;
    if (player.big) {
      addScore(1000, player.x, player.y - 8, "1000");
      return;
    }
    const feet = player.y + player.h;
    player.h = 16;
    player.y = feet - 16;
    if (rectHits(s.map, player.x, player.y, player.w, player.h).length) {
      player.h = 8;
      player.y = feet - 8;
      addScore(1000, player.x, player.y - 8, "1000");
      return;
    }
    player.big = true;
    player.invuln = 20;
    addScore(1000, player.x, player.y - 18, "1000");
  }

  function hurt(enemy) {
    const player = s.player;
    if (player.invuln > 0 || s.state !== "play") return;
    if (player.big) {
      const feet = player.y + player.h;
      player.big = false;
      player.h = 8;
      player.y = feet - 8;
      player.invuln = 120;
      player.vy = -2.4;
      player.vx = (player.x + player.w / 2 < enemy.x + enemy.w / 2 ? -1 : 1) * 1.3;
      player.jumping = false;
      return;
    }
    die("被敌人碰到了");
  }

  function bonkTiles(tiles) {
    tiles.forEach((tile) => {
      const ch = s.map[tile.ty][tile.tx];
      const key = tile.tx + "," + tile.ty;
      if (ch === "?") {
        s.map[tile.ty][tile.tx] = "E";
        s.bumps[key] = 8;
        addCoin(1, tile.tx * T, tile.ty * T - 10);
        s.particles.push({
          x: tile.tx * T + 1,
          y: tile.ty * T - 8,
          vx: 0,
          vy: -1.3,
          life: 16,
          color: PAL.yellow,
          grav: 0.02,
          w: 6,
          h: 6
        });
      } else if (ch === "&") {
        s.map[tile.ty][tile.tx] = "E";
        s.bumps[key] = 8;
        s.items.push({
          x: tile.tx * T,
          y: tile.ty * T - 1,
          w: 8,
          h: 8,
          vx: 0.55,
          vy: 0,
          emerging: 12,
          dead: false,
          onGround: false
        });
      } else if (ch === "B") {
        s.bumps[key] = 8;
        if (s.player.big) {
          s.map[tile.ty][tile.tx] = ".";
          addScore(50, tile.tx * T, tile.ty * T - 8, "50");
          burst(tile.tx * T + 2, tile.ty * T, PAL.brick);
        }
      }
    });
  }

  function stomp(enemy) {
    s.combo += 1;
    const gain = 100 * Math.min(8, Math.pow(2, s.combo - 1));
    if (enemy.kind === "goomba" && enemy.state === "walk") {
      enemy.state = "squash";
      enemy.timer = 16;
      enemy.vx = 0;
      addScore(gain, enemy.x, enemy.y - 8, String(gain));
    } else if (enemy.kind === "koopa" && enemy.state === "walk") {
      enemy.state = "shell";
      enemy.vx = 0;
      addScore(gain, enemy.x, enemy.y - 8, String(gain));
    } else if (enemy.state === "shell" || enemy.state === "slide") {
      enemy.state = "shell";
      enemy.vx = 0;
      addScore(gain, enemy.x, enemy.y - 8, String(gain));
    }
    s.player.vy = STOMP_VY;
    s.player.onGround = false;
    s.player.jumping = false;
    s.shake = 2.2;
    enemy.stomped = true;
  }

  function updatePlayer() {
    const player = s.player;
    const input = s.input;
    if (player.invuln > 0) player.invuln -= 1;
    if (player.onGround) {
      s.coyote = 7;
      s.combo = 0;
      player.jumping = false;
    } else if (s.coyote > 0) s.coyote -= 1;

    let target = 0;
    if (input.left && !input.right) {
      target = input.run ? -RUN : -WALK;
      player.facing = -1;
    } else if (input.right && !input.left) {
      target = input.run ? RUN : WALK;
      player.facing = 1;
    }
    let rate;
    if (!input.left && !input.right) rate = player.onGround ? FRICTION : 0.04;
    else if (player.onGround && player.vx !== 0 && Math.sign(player.vx) !== Math.sign(target)) rate = BRAKE;
    else if (!player.onGround) rate = AIR;
    else rate = input.run ? ACC_RUN : ACC;
    player.vx = approach(player.vx, target, rate);

    if (s.jumpBuf > 0 && s.coyote > 0) {
      player.vy = JUMP;
      player.onGround = false;
      s.coyote = 0;
      s.jumpBuf = 0;
      player.jumping = true;
    } else if (s.jumpBuf > 0) s.jumpBuf -= 1;

    if (player.jumping && !input.jumpHeld && player.vy < -1.65) {
      player.vy = -1.65;
      player.jumping = false;
    }

    moveActor(s.map, player, { step: true });
    if (player.bonk && player.bonk.length) bonkTiles(player.bonk);

    if (player.y > s.map.length * T + 16) die(s.theme === "castle" ? "掉进岩浆了" : "掉进坑里了");
  }

  function updateEnemies() {
    s.enemies.forEach((enemy) => {
      if (enemy.dead || enemy.state === "squash") {
        if (enemy.state === "squash") {
          enemy.timer -= 1;
          if (enemy.timer <= 0) enemy.dead = true;
        }
        return;
      }
      if (solidCharOverlap(enemy, "L") || enemy.y > s.map.length * T + 24) {
        enemy.dead = true;
        return;
      }
      const speed = Math.abs(enemy.vx);
      const dir = Math.sign(enemy.vx) || -1;
      if (enemy.state === "shell") enemy.vx = 0;
      moveActor(s.map, enemy, { step: false });
      if (enemy.hitWall && speed > 0 && enemy.state !== "shell") enemy.vx = -dir * speed;
      if (enemy.state === "walk" && enemy.onGround && !enemy.hitWall) {
        const facing = Math.sign(enemy.vx) || -1;
        const probeX = facing > 0 ? enemy.x + enemy.w + 0.8 : enemy.x - 0.8;
        const foot = enemy.y + enemy.h + 0.7;
        const mid = enemy.x + enemy.w / 2;
        if (solidAt(s.map, mid, foot) && !solidAt(s.map, probeX, foot)) enemy.vx = -enemy.vx;
      }
    });

    for (let i = 0; i < s.enemies.length; i++) {
      for (let j = i + 1; j < s.enemies.length; j++) {
        const a = s.enemies[i];
        const b = s.enemies[j];
        if (a.dead || b.dead || a.state === "squash" || b.state === "squash") continue;
        if (!overlap(a, b)) continue;
        if (a.state === "slide" && b.state !== "slide") {
          squashMob(b);
          continue;
        }
        if (b.state === "slide" && a.state !== "slide") {
          squashMob(a);
          continue;
        }
        if (a.state === "walk" && b.state === "walk") {
          const av = Math.abs(a.vx) || 0.32;
          const bv = Math.abs(b.vx) || 0.32;
          if (a.x <= b.x) {
            a.vx = -av;
            b.vx = bv;
            a.x -= 0.7;
            b.x += 0.7;
          } else {
            a.vx = av;
            b.vx = -bv;
            a.x += 0.7;
            b.x -= 0.7;
          }
        }
      }
    }
  }

  function squashMob(enemy) {
    enemy.state = "squash";
    enemy.timer = 14;
    enemy.vx = 0;
    addScore(200, enemy.x, enemy.y - 6, "200");
  }

  function solidCharOverlap(ent, ch) {
    const x0 = Math.floor(ent.x / T);
    const x1 = Math.floor((ent.x + ent.w - 0.001) / T);
    const y0 = Math.floor(ent.y / T);
    const y1 = Math.floor((ent.y + ent.h - 0.001) / T);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (tileAt(s.map, tx, ty) === ch) return true;
      }
    }
    return false;
  }

  function updateItems() {
    s.items.forEach((item) => {
      if (item.dead) return;
      if (item.emerging > 0) {
        item.emerging -= 1;
        item.y -= 0.85;
        return;
      }
      const speed = Math.abs(item.vx) || 0.55;
      const dir = Math.sign(item.vx) || 1;
      moveActor(s.map, item, { step: false });
      if (item.hitWall) item.vx = -dir * speed;
      if (item.y > s.map.length * T + 20) item.dead = true;
    });
  }

  function touchWorld() {
    const player = s.player;
    if (s.state !== "play") return;
    s.coins = s.coins.filter((coin) => {
      if (!overlap(player, coin)) return true;
      addCoin(1, coin.x, coin.y);
      return false;
    });
    s.items.forEach((item) => {
      if (!item.dead && overlap(player, item)) {
        item.dead = true;
        grow();
      }
    });
    s.items = s.items.filter((item) => !item.dead);

    if (solidCharOverlap(player, "L")) {
      die("掉进岩浆了");
      return;
    }

    const canFall = player.vy > 0;
    s.enemies.forEach((enemy) => {
      enemy.stomped = false;
    });
    if (canFall) {
      s.enemies.forEach((enemy) => {
        if (enemy.dead || enemy.state === "squash") return;
        if (!overlap(player, enemy)) return;
        const prevBottom = player.y + player.h - player.vy;
        if (prevBottom <= enemy.y + enemy.h * 0.6) stomp(enemy);
      });
    }
    if (s.state !== "play") return;
    s.enemies.forEach((enemy) => {
      if (enemy.dead || enemy.stomped || enemy.state === "squash") return;
      if (!overlap(player, enemy)) return;
      if (enemy.state === "shell" && Math.abs(enemy.vx) < 0.2) {
        const kick = player.x + player.w / 2 < enemy.x + enemy.w / 2 ? 2.55 : -2.55;
        enemy.state = "slide";
        enemy.vx = kick;
        if (kick > 0) enemy.x = player.x + player.w + 0.4;
        else enemy.x = player.x - enemy.w - 0.4;
        return;
      }
      if (enemy.state === "walk" || enemy.state === "slide") hurt(enemy);
    });

    if (s.state === "play" && s.pole) {
      const pole = s.pole;
      const reaches = player.x < (pole.tx + 1) * T && player.x + player.w > pole.tx * T;
      const vertically = player.y < GROUND * T && player.y + player.h > pole.top;
      if (reaches && vertically) grabFlag();
    }
  }

  function grabFlag() {
    if (s.state !== "play" || !s.pole) return;
    s.state = "stageclear";
    const span = Math.max(1, s.pole.bottom - s.pole.top);
    const height = clamp((s.pole.bottom - s.player.y) / span, 0, 1);
    const bonus = 1000 + Math.round(height * 4) * 400 + s.timeLeft * 10;
    addScore(bonus, s.player.x, s.player.y - 12, String(bonus));
    const next = s.levels[s.levelIndex + 1];
    s.clearText = next ? "过关，进入" + next.name + " " + next.title : "城堡通过";
    s.clearTimer = 110;
    s.player.vx = 0;
    s.player.jumping = false;
    s.player.x = s.pole.x - 1;
  }

  function advance() {
    if (s.state !== "stageclear") return;
    if (s.levelIndex + 1 >= s.levels.length) {
      s.state = "victory";
      s.victoryTimer = 220;
      return;
    }
    loadLevel(s.levelIndex + 1);
    s.state = "play";
  }

  function updateFX() {
    Object.keys(s.bumps).forEach((key) => {
      s.bumps[key] -= 1;
      if (s.bumps[key] <= 0) delete s.bumps[key];
    });
    s.particles.forEach((p) => {
      p.life -= 1;
      p.vy += p.grav == null ? 0.16 : p.grav;
      p.x += p.vx;
      p.y += p.vy;
    });
    s.particles = s.particles.filter((p) => p.life > 0).slice(-70);
    s.popups.forEach((p) => {
      p.life -= 1;
      p.y += p.vy;
    });
    s.popups = s.popups.filter((p) => p.life > 0);
    if (s.shake > 0) {
      s.shake *= 0.62;
      if (s.shake < 0.2) s.shake = 0;
    }
  }

  function updateCamera() {
    const worldW = s.map[0].length * T;
    const worldH = s.map.length * T;
    const viewW = s.view.worldW || 160;
    const viewH = s.view.worldH || 96;
    const maxCam = Math.max(0, worldW - viewW);
    const focus = s.player.x + s.player.w / 2 - viewW * 0.36;
    const target = clamp(focus, 0, maxCam);
    if (!s.camInit) {
      s.camX = target;
      s.camInit = true;
    } else {
      s.camX += (target - s.camX) * 0.16;
    }
    s.camY = worldH - viewH;
  }

  function simPlay() {
    if (s.player.onGround && Math.abs(s.player.vx) > 1.15 && s.frame % 5 === 0) {
      s.particles.push({
        x: s.player.x + (s.player.facing > 0 ? 0 : s.player.w),
        y: s.player.y + s.player.h - 2,
        vx: -s.player.facing * 0.25,
        vy: -0.15,
        life: 8,
        color: PAL.white,
        grav: 0.04,
        w: 2,
        h: 2
      });
    }
    updatePlayer();
    if (s.state !== "play") {
      updateFX();
      return;
    }
    updateItems();
    updateEnemies();
    s.enemies = s.enemies.filter((enemy) => !enemy.dead);
    touchWorld();
    if (s.state === "play") {
      s.timeAcc += 1;
      if (s.timeAcc >= 60) {
        s.timeAcc = 0;
        s.timeLeft -= 1;
        if (s.timeLeft <= 0) die("时间到了");
      }
    }
    updateFX();
  }

  function simDeath() {
    const player = s.player;
    player.vy = Math.min(MAX_FALL, player.vy + GRAV);
    player.y += player.vy;
    s.deathTimer -= 1;
    updateFX();
    if (s.deathTimer <= 0) finishDeath();
  }

  function simClear() {
    const player = s.player;
    if (s.pole) player.x = s.pole.x - 1;
    player.vx = 0;
    if (!player.onGround) {
      player.vy = 1.35;
      moveActor(s.map, player, { step: false });
    } else player.vy = 0;
    s.clearTimer -= 1;
    updateFX();
    if (s.clearTimer <= 0) advance();
  }

  function simVictory() {
    s.victoryTimer -= 1;
    if (s.victoryTimer > 0 && s.frame % 3 === 0) {
      const colors = [PAL.yellow, PAL.red, PAL.white, PAL.lime];
      s.particles.push({
        x: s.player.x + (Math.random() - 0.5) * 90,
        y: s.player.y - 10 - Math.random() * 36,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -Math.random() * 1.6,
        life: 28,
        color: colors[s.frame % colors.length],
        grav: 0.05,
        w: 3,
        h: 3
      });
    }
    updateFX();
  }

  function step() {
    if (s.state === "pause") return;
    s.frame += 1;
    if (s.state === "title") {
      updateCamera();
      return;
    }
    if (s.state === "gameover") return;
    if (s.state === "victory") {
      simVictory();
      updateCamera();
      return;
    }
    if (s.state === "death") {
      simDeath();
      updateCamera();
      return;
    }
    if (s.state === "stageclear") {
      simClear();
      updateCamera();
      return;
    }
    simPlay();
    updateCamera();
  }

  loadLevel(0);
  s.state = "title";
  s.input = { left: false, right: false, run: false, jumpHeld: false };

  return {
    setInput(input) {
      s.input = {
        left: !!input.left,
        right: !!input.right,
        run: !!input.run,
        jumpHeld: !!input.jumpHeld
      };
    },
    queueJump() {
      if (s.state !== "play") return;
      s.jumpBuf = 7;
    },
    togglePause() {
      if (s.state === "play") s.state = "pause";
      else if (s.state === "pause") s.state = "play";
    },
    start() {
      if (s.state !== "title" && s.state !== "gameover" && s.state !== "victory") return;
      s.score = 0;
      s.coinCount = 0;
      s.lives = 3;
      s.newBest = false;
      s.deathReason = "";
      loadLevel(0);
      s.state = "play";
    },
    skipClear() {
      if (s.state === "stageclear") advance();
    },
    setView(view) {
      s.view = view;
    },
    setPlayer(partial) {
      Object.assign(s.player, partial);
    },
    loadLevelIndex(index) {
      loadLevel(index);
      s.state = "play";
    },
    stateName() {
      return s.state;
    },
    step,
    update(dt) {
      let left = Math.min(80, dt);
      s.acc = (s.acc || 0) + left;
      let guard = 0;
      while (s.acc >= 16.666 && guard < 5) {
        s.acc -= 16.666;
        step();
        guard += 1;
      }
    },
    snapshot() {
      return {
        state: s.state,
        frame: s.frame,
        x: s.player.x,
        y: s.player.y,
        onGround: s.player.onGround,
        map: s.map,
        theme: s.theme,
        levelName: s.levelName,
        levelTitle: s.levelTitle,
        player: {
          x: s.player.x,
          y: s.player.y,
          w: s.player.w,
          h: s.player.h,
          vx: s.player.vx,
          vy: s.player.vy,
          onGround: s.player.onGround,
          big: s.player.big,
          facing: s.player.facing,
          invuln: s.player.invuln
        },
        enemies: s.enemies.map((e) => ({
          kind: e.kind,
          state: e.state,
          x: e.x,
          y: e.y,
          w: e.w,
          h: e.h,
          vx: e.vx
        })),
        coins: s.coins.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h, phase: c.phase })),
        items: s.items.map((it) => ({ x: it.x, y: it.y, w: it.w, h: it.h })),
        particles: s.particles,
        popups: s.popups,
        bumps: s.bumps,
        camX: s.camX,
        camY: s.camY,
        shake: s.shake,
        pole: s.pole,
        hud: {
          score: s.score,
          coins: s.coinCount,
          lives: s.lives,
          time: Math.max(0, s.timeLeft),
          world: s.levelName,
          title: s.levelTitle,
          best: s.best,
          newBest: s.newBest,
          state: s.state,
          deathReason: s.deathReason,
          clearText: s.clearText
        }
      };
    }
  };
}

function playerSprite(player, frame) {
  const walking = Math.abs(player.vx) > 0.15 && (Math.floor(frame / 6) % 2 === 0);
  if (!player.big) {
    if (!player.onGround) return SPR.marioJump;
    return walking ? SPR.marioWalk : SPR.mario;
  }
  if (!player.onGround) return SPR.bigJump;
  return walking ? SPR.bigWalk : SPR.big;
}

function enemySprite(enemy, frame) {
  const step = Math.floor(frame / 8) % 2 === 0;
  if (enemy.state === "squash") return SPR.squash;
  if (enemy.kind === "koopa") {
    if (enemy.state === "shell" || enemy.state === "slide") return SPR.shell;
    return step ? SPR.koopa : SPR.koopa2;
  }
  return step ? SPR.goomba : SPR.goomba2;
}

function tileSprite(ch, frame) {
  if (ch === "G") return SPR.ground;
  if (ch === "D") return SPR.dirt;
  if (ch === "B" || ch === "X") return SPR.brick;
  if (ch === "?" || ch === "&") return (frame >> 3) & 1 ? SPR.question2 : SPR.question;
  if (ch === "=") return SPR.metal;
  if (ch === "E") return SPR.used;
  if (ch === "U") return SPR.pipeTopL;
  if (ch === "V") return SPR.pipeTopR;
  if (ch === "u") return SPR.pipeL;
  if (ch === "v") return SPR.pipeR;
  if (ch === "H") return SPR.castle;
  if (ch === "A") return SPR.door;
  if (ch === "F") return SPR.pole;
  if (ch === "f") return (frame >> 3) & 1 ? SPR.flag2 : SPR.flag;
  if (ch === "(") return SPR.cloudL;
  if (ch === ")") return SPR.cloudR;
  if (ch === "Z") return SPR.bush;
  if (ch === "L") return (frame >> 3) & 1 ? SPR.lava2 : SPR.lava;
  return null;
}

const DECOR = new Set(["(", ")", "Z"]);

function blitStretch(buf, bw, bh, sprite, dx, dy, dw, dh, flip) {
  if (!sprite || dw < 1 || dh < 1) return;
  const sh = sprite.length;
  const sw = sprite[0].length;
  const x0 = Math.floor(dx);
  const y0 = Math.floor(dy);
  for (let py = 0; py < dh; py++) {
    const sy = Math.min(sh - 1, Math.floor((py * sh) / dh));
    const destY = y0 + py;
    if (destY < 0 || destY >= bh) continue;
    for (let px = 0; px < dw; px++) {
      const sx = Math.min(sw - 1, Math.floor((px * sw) / dw));
      const srcX = flip ? sw - 1 - sx : sx;
      const idx = glyphIndex(sprite[sy][srcX]);
      if (idx < 0) continue;
      const destX = x0 + px;
      if (destX < 0 || destX >= bw) continue;
      buf[destY * bw + destX] = idx;
    }
  }
}

function fillEllipse(buf, bw, bh, cx, cy, rx, ry, color) {
  if (rx < 1 || ry < 1) return;
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(bw - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(bh - 1, Math.ceil(cy + ry));
  const invX = 1 / (rx * rx);
  const invY = 1 / (ry * ry);
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    const row = y * bw;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      if (dx * dx * invX + dy * dy * invY <= 1) buf[row + x] = color;
    }
  }
}

function drawText(buf, bw, bh, text, x, y, color, scale) {
  let cursor = x;
  const size = Math.max(1, scale);
  for (const ch of String(text)) {
    const glyph = FONT[ch];
    if (!glyph) {
      cursor += 4 * size;
      continue;
    }
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] !== "X") continue;
        for (let sy = 0; sy < size; sy++) {
          for (let sx = 0; sx < size; sx++) {
            const px = Math.floor(cursor + col * size + sx);
            const py = Math.floor(y + row * size + sy);
            if (px >= 0 && py >= 0 && px < bw && py < bh) buf[py * bw + px] = color;
          }
        }
      }
    }
    cursor += (glyph[0].length + 1) * size;
  }
}

function blitStretchColored(buf, bw, bh, sprite, dx, dy, dw, dh) {
  if (sprite.color == null) return blitStretch(buf, bw, bh, sprite, dx, dy, dw, dh, false);
  const x0 = Math.floor(dx);
  const y0 = Math.floor(dy);
  for (let py = 0; py < dh; py++) {
    const destY = y0 + py;
    if (destY < 0 || destY >= bh) continue;
    for (let px = 0; px < dw; px++) {
      const destX = x0 + px;
      if (destX < 0 || destX >= bw) continue;
      buf[destY * bw + destX] = sprite.color;
    }
  }
}

// particles use a color index, so draw them directly instead of fake glyphs
function paint(snap, bw, bh, scale, ox, camX, camY) {
  const buf = new Uint8Array(bw * bh);
  const map = snap.map;
  if (!map.length) return buf;
  const hills = [30, 150, 290, 450, 620, 800, 980];
  const groundY = GROUND * T;
  hills.forEach((hx) => {
    fillEllipse(buf, bw, bh, ox + (hx - camX * 0.42) * scale, (groundY - camY) * scale, 54 * scale, 28 * scale, PAL.hill);
  });
  const sunColor = snap.theme === "castle" ? PAL.lavaLight : snap.theme === "underground" ? PAL.cloudShade : PAL.yellow;
  fillEllipse(buf, bw, bh, ox + (78 - camX * 0.1) * scale, (20 - camY) * scale, 10 * scale, 10 * scale, sunColor);
  const pitColor = snap.theme === "underground" ? PAL.dirtDark : PAL.black;
  const groundScreen = (groundY - camY) * scale;
  for (let y = Math.max(0, Math.floor(groundScreen)); y < bh; y++) buf.fill(pitColor, y * bw, y * bw + bw);

  const tx0 = Math.floor(camX / T) - 2;
  const tx1 = Math.ceil((camX + bw / scale) / T) + 2;
  const ty0 = Math.floor(camY / T) - 2;
  const ty1 = Math.ceil((camY + bh / scale) / T) + 2;

  function placeTile(tx, ty, lift) {
    const x = ox + (tx * T - camX) * scale;
    const y = (ty * T + lift - camY) * scale;
    const x2 = ox + ((tx + 1) * T - camX) * scale;
    const y2 = ((ty + 1) * T + lift - camY) * scale;
    return { x, y, dw: Math.max(1, Math.round(x2 - x)), dh: Math.max(1, Math.round(y2 - y)) };
  }

  function drawLayer(decor) {
    for (let ty = ty0; ty <= ty1; ty++) {
      if (ty < 0 || ty >= map.length) continue;
      const row = map[ty];
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tx < 0 || tx >= row.length) continue;
        const ch = row[tx];
        if (!ch || ch === ".") continue;
        if (DECOR.has(ch) !== decor) continue;
        const sprite = tileSprite(ch, snap.frame);
        if (!sprite) continue;
        const bump = snap.bumps[tx + "," + ty] || 0;
        const lift = bump ? -Math.sin((bump / 8) * Math.PI) * 4 : 0;
        const box = placeTile(tx, ty, lift);
        blitStretch(buf, bw, bh, sprite, box.x, box.y, box.dw, box.dh, false);
      }
    }
  }
  drawLayer(true);
  drawLayer(false);

  function actorBox(sprite, x, y, w, h) {
    const dx = ox + (x + w / 2 - sprite[0].length / 2 - camX) * scale;
    const dy = (y + h - sprite.length - camY) * scale;
    return {
      dx,
      dy,
      dw: Math.max(1, Math.round(sprite[0].length * scale)),
      dh: Math.max(1, Math.round(sprite.length * scale))
    };
  }

  const coinSprites = [SPR.coin, SPR.coin2, SPR.coin3, SPR.coin2];
  const coinFrame = Math.floor(snap.frame / 8) % 4;
  snap.coins.forEach((coin) => {
    const sprite = coinSprites[(coinFrame + coin.phase) % 4];
    const box = actorBox(sprite, coin.x, coin.y, 8, 8);
    blitStretch(buf, bw, bh, sprite, box.dx, box.dy, box.dw, box.dh, false);
  });
  snap.items.forEach((item) => {
    const box = actorBox(SPR.shroom, item.x, item.y, item.w, item.h);
    blitStretch(buf, bw, bh, SPR.shroom, box.dx, box.dy, box.dw, box.dh, false);
  });
  snap.enemies.forEach((enemy) => {
    const sprite = enemySprite(enemy, snap.frame);
    const flip = enemy.kind === "koopa" && enemy.state === "walk" && enemy.vx > 0;
    const box = actorBox(sprite, enemy.x, enemy.y, enemy.w, enemy.h);
    blitStretch(buf, bw, bh, sprite, box.dx, box.dy, box.dw, box.dh, flip);
  });

  const player = snap.player;
  const blink = player.invuln > 0 && (snap.state === "play" || snap.state === "pause") && ((snap.frame >> 2) & 1) === 0;
  if (!blink) {
    let py = player.y;
    if (snap.state === "title") py -= Math.abs(Math.sin(snap.frame / 9)) * 3;
    const sprite = snap.state === "death" ? (player.big ? SPR.bigJump : SPR.marioJump) : playerSprite(player, snap.frame);
    const box = actorBox(sprite, player.x, py, player.w, player.h);
    blitStretch(buf, bw, bh, sprite, box.dx, box.dy, box.dw, box.dh, player.facing < 0);
  }

  snap.particles.forEach((p) => {
    const dx = ox + (p.x - camX) * scale;
    const dy = (p.y - camY) * scale;
    const dw = Math.max(1, Math.round((p.w || 2) * scale));
    const dh = Math.max(1, Math.round((p.h || 2) * scale));
    blitStretchColored(buf, bw, bh, { color: p.color }, dx, dy, dw, dh);
  });

  const fontScale = scale >= 1.5 ? 2 : 1;
  snap.popups.forEach((p) => {
    drawText(buf, bw, bh, p.text, ox + (p.x - camX) * scale, (p.y - camY) * scale, p.color, fontScale);
  });
  return buf;
}

function computeLayout(cols, rows) {
  const chrome = 2;
  const availRows = Math.max(1, rows - chrome);
  const pxW = Math.max(8, cols);
  const pxH = availRows * 2;
  const choices = [
    { tile: 16, minX: 16, minY: 9 },
    { tile: 8, minX: 14, minY: 8 },
    { tile: 4, minX: 16, minY: 9 }
  ];
  let tilePx = 4;
  let viewX = Math.max(1, Math.floor(pxW / 4));
  let viewY = Math.max(1, Math.floor(pxH / 4));
  for (let i = 0; i < choices.length; i++) {
    const choice = choices[i];
    const vx = Math.floor(pxW / choice.tile);
    const vy = Math.floor(pxH / choice.tile);
    if (vx >= choice.minX && vy >= choice.minY) {
      tilePx = choice.tile;
      viewX = vx;
      viewY = vy;
      break;
    }
  }
  const screenW = viewX * tilePx;
  const screenH = viewY * tilePx;
  return {
    tilePx,
    viewX,
    viewY,
    screenW: Math.min(screenW, cols),
    screenH,
    scale: tilePx / T,
    tooSmall: viewX < 14 || viewY < 8
  };
}

function strWidth(text) {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    width += code >= 0x2e80 ? 2 : 1;
  }
  return width;
}

function clipText(text, cols) {
  let out = "";
  let width = 0;
  for (const ch of text) {
    const dw = strWidth(ch);
    if (width + dw > cols) break;
    out += ch;
    width += dw;
  }
  return out;
}

function ink(rgb, text) {
  return "\x1b[38;2;" + rgb[0] + ";" + rgb[1] + ";" + rgb[2] + "m\x1b[48;2;0;0;0m" + text + "\x1b[0m";
}

function fitSegments(segments, cols) {
  const sep = "  ";
  const chosen = [];
  let used = 0;
  segments.forEach((seg) => {
    const width = strWidth(seg.text);
    const next = chosen.length ? used + strWidth(sep) + width : width;
    if (next > cols) return;
    if (chosen.length && next !== used + strWidth(sep) + width) return;
    if (chosen.length === 0 && width > cols) return;
    chosen.push(seg);
    used = next;
  });
  if (!chosen.length && segments.length) return ink(segments[0].color, clipText(segments[0].text, cols));
  return chosen.map((seg) => ink(seg.color, seg.text)).join(ink([0, 0, 0], sep));
}

function hudLine(snap, cols) {
  const hud = snap.hud;
  const gold = [168, 148, 104];
  const paper = [190, 184, 174];
  const dim = [122, 118, 110];
  const red = [164, 96, 88];
  if (hud.state === "title") {
    return fitSegments(
      [
        { text: "像素马里奥", color: gold },
        { text: "共三关", color: paper },
        { text: "最高 " + String(hud.best).padStart(6, "0"), color: gold }
      ],
      cols
    );
  }
  const timeColor = hud.time <= 30 && ((snap.frame >> 3) & 1) === 0 ? red : paper;
  return fitSegments(
    [
      { text: "像素马里奥", color: gold },
      { text: hud.world + " " + hud.title, color: paper },
      { text: "币" + String(hud.coins).padStart(2, "0"), color: gold },
      { text: "分" + String(hud.score).padStart(6, "0"), color: paper },
      { text: "命x" + hud.lives, color: paper },
      { text: "时" + String(hud.time).padStart(3, "0"), color: timeColor },
      { text: "最高" + String(hud.best).padStart(6, "0"), color: dim }
    ],
    cols
  );
}

function statusLine(snap, cols) {
  const hud = snap.hud;
  const gold = [168, 148, 104];
  const paper = [190, 184, 174];
  const red = [164, 96, 88];
  const dim = [122, 118, 110];
  let text = "方向键或 A D 移动 · 空格或 K 跳 · J 加速 · P 暂停 · Q 退出";
  let color = dim;
  if (hud.state === "title") {
    text = "空格开始 · 第1关碰到旗杆后进入第2关水道";
    color = paper;
  } else if (hud.state === "pause") {
    text = "已暂停 · 空格或 P 继续";
    color = gold;
  } else if (hud.state === "death") {
    text = hud.deathReason;
    color = red;
  } else if (hud.state === "stageclear") {
    text = hud.clearText + " · 得分 " + hud.score + " · 空格继续";
    color = gold;
  } else if (hud.state === "gameover") {
    text = "游戏结束 · 得分 " + hud.score + (hud.newBest ? " · 新纪录" : "") + " · 空格再来一局";
    color = hud.newBest ? gold : red;
  } else if (hud.state === "victory") {
    text = "全部通关 · 得分 " + hud.score + (hud.newBest ? " · 新纪录" : "") + " · 空格再来一局";
    color = gold;
  }
  return ink(color, clipText(text, cols));
}

function paintAnsiRow(top, bottom, width, themeName) {
  let out = "";
  let i = 0;
  while (i < width) {
    const a = top[i] || 0;
    const b = bottom[i] || 0;
    let j = i + 1;
    while (j < width && top[j] === a && bottom[j] === b) j += 1;
    const ca = themeColor(a, themeName);
    const cb = themeColor(b, themeName);
    out += "\x1b[38;2;" + ca[0] + ";" + ca[1] + ";" + ca[2] + "m";
    out += "\x1b[48;2;" + cb[0] + ";" + cb[1] + ";" + cb[2] + "m";
    out += "▀".repeat(j - i);
    i = j;
  }
  return out + "\x1b[0m";
}

function renderAnsi(snap, cols, rows) {
  const layout = computeLayout(cols, rows);
  if (layout.tooSmall || cols < 40 || rows < 16) {
    const msg = ink([168, 148, 104], clipText("窗口太小了，请拉大终端后再玩（大约 80×24 以上）", cols));
    return "\x1b[H" + msg + "\x1b[48;2;0;0;0m\x1b[K\n" + ink([200, 200, 200], "node mario.js") + "\x1b[48;2;0;0;0m\x1b[J";
  }
  const bw = layout.screenW;
  const bh = layout.screenH - (layout.screenH % 2);
  const ox = 0;
  const camX = snap.camX + Math.sin(snap.frame) * snap.shake;
  const camY = snap.camY - snap.shake;
  const view = paint(snap, bw, bh, layout.scale, ox, camX, camY);
  const left = Math.floor((cols - bw) / 2);
  const lines = [];
  lines.push(hudLine(snap, cols));
  for (let y = 0; y < bh; y += 2) {
    const top = view.subarray(y * bw, y * bw + bw);
    const bot = view.subarray((y + 1) * bw, (y + 1) * bw + bw);
    let row = "";
    if (left > 0) {
      const sky = themeColor(0, snap.theme);
      row += "\x1b[38;2;" + sky[0] + ";" + sky[1] + ";" + sky[2] + "m";
      row += "\x1b[48;2;" + sky[0] + ";" + sky[1] + ";" + sky[2] + "m";
      row += "▀".repeat(left);
    }
    row += paintAnsiRow(top, bot, bw, snap.theme);
    lines.push(row);
  }
  lines.push(statusLine(snap, cols));
  return "\x1b[H" + lines.map((line) => line + "\x1b[48;2;0;0;0m\x1b[K").join("\n") + "\x1b[48;2;0;0;0m\x1b[J";
}

function loadBest() {
  try {
    const data = JSON.parse(fs.readFileSync(BEST_FILE, "utf8"));
    return Number(data.best) || 0;
  } catch (err) {
    return 0;
  }
}

function saveBest(best) {
  try {
    fs.writeFileSync(BEST_FILE, JSON.stringify({ best: best }));
  } catch (err) {
    /* 最高分写不了就继续玩 */
  }
}

function runTerminal() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.log("请在终端里运行：");
    console.log("  node mario.js");
    process.exit(1);
  }

  const game = createGame({ best: loadBest(), onBest: saveBest });
  const held = new Set();
  const until = new Map();
  const canRelease = new Set();
  let buf = "";
  let pendingEsc = 0;
  let restored = false;
  let timer = null;

  function restore() {
    if (restored) return;
    restored = true;
    try {
      process.stdout.write("\x1b[<u\x1b[0m\x1b[?25h\x1b[?1049l");
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
    } catch (err) {
      /* 终端已经关了 */
    }
  }

  function quit() {
    clearTimeout(timer);
    restore();
    process.exit(0);
  }

  function isDown(name) {
    if (!held.has(name)) return false;
    if (canRelease.has(name)) return true;
    const meta = until.get(name);
    if (meta && Date.now() > meta.until) {
      held.delete(name);
      return false;
    }
    return true;
  }

  function hold(name, event) {
    if (event === "release") {
      canRelease.add(name);
      held.delete(name);
      until.delete(name);
      return "release";
    }
    const was = isDown(name);
    held.add(name);
    const now = Date.now();
    const prev = until.get(name);
    if (!prev || now > prev.until) until.set(name, { last: now, until: now + 650 });
    else {
      const gap = Math.max(28, now - prev.last);
      until.set(name, { last: now, until: now + Math.max(110, Math.min(650, gap * 2)) });
    }
    return was ? "repeat" : "press";
  }

  function clearHeld() {
    held.clear();
    until.clear();
  }

  function syncInput() {
    const layout = computeLayout(process.stdout.columns || 80, process.stdout.rows || 24);
    game.setView({ worldW: layout.viewX * T, worldH: layout.viewY * T });
    game.setInput({
      left: isDown("left"),
      right: isDown("right"),
      run: isDown("run"),
      jumpHeld: isDown("jump")
    });
  }

  function onControl(name, event, mods) {
    if (mods && mods.ctrl && name === "c" && event !== "release") return quit();
    if (event === "press" && (name === "q" || name === "escape")) return quit();
    if (name === "p" && event === "press") return game.togglePause();

    const menuKey = name === "space" || name === "return" || name === "up" || name === "w" || name === "k";
    if (event === "press" && menuKey) {
      const state = game.stateName();
      if (state === "title" || state === "gameover" || state === "victory") {
        clearHeld();
        game.start();
        return;
      }
      if (state === "pause" && (name === "space" || name === "return" || name === "p")) {
        game.togglePause();
        return;
      }
      if (state === "stageclear" && (name === "space" || name === "return")) {
        game.skipClear();
        return;
      }
    }

    if (name === "left" || name === "a") hold("left", event);
    else if (name === "right" || name === "d") hold("right", event);
    else if (name === "j" || name === "x") hold("run", event);
    else if (name === "space" || name === "up" || name === "w" || name === "k") {
      const kind = hold("jump", event);
      if (kind === "press") game.queueJump();
    }
  }

  function emitCSI(body, final) {
    if (body.charAt(0) === "?") return;
    const parts = body.split(";");
    const keyPart = parts[0] || "";
    const modPart = parts[1] || "1";
    const keyCode = parseInt(keyPart.split(":")[0], 10);
    const modBits = modPart.split(":");
    const mods = parseInt(modBits[0] || "1", 10) || 1;
    const eventN = modBits.length > 1 ? parseInt(modBits[1], 10) : 1;
    const event = eventN === 3 ? "release" : eventN === 2 ? "repeat" : "press";
    const mod = { shift: (mods - 1) & 1, alt: (mods - 1) & 2, ctrl: (mods - 1) & 4 };
    let name = "";
    if (final === "A") name = "up";
    else if (final === "B") name = "down";
    else if (final === "C") name = "right";
    else if (final === "D") name = "left";
    else if (final === "u" || final === "~") {
      if (keyCode === 13) name = "return";
      else if (keyCode === 32) name = "space";
      else if (keyCode === 27) name = "escape";
      else if (keyCode >= 97 && keyCode <= 122) name = String.fromCharCode(keyCode);
      else if (keyCode >= 65 && keyCode <= 90) name = String.fromCharCode(keyCode + 32);
    }
    if (name) onControl(name, event, mod);
  }

  function feed(text) {
    buf += text;
    while (buf.length) {
      const head = buf.charCodeAt(0);
      if (head !== 27) {
        const ch = buf[0];
        buf = buf.slice(1);
        pendingEsc = 0;
        if (ch === "\x03") return quit();
        if (ch === " " ) onControl("space", "press", {});
        else if (ch === "\r" || ch === "\n") onControl("return", "press", {});
        else if (ch >= "a" && ch <= "z") onControl(ch, "press", {});
        else if (ch >= "A" && ch <= "Z") onControl(ch.toLowerCase(), "press", { shift: true });
        continue;
      }
      if (buf.length === 1) {
        pendingEsc = Date.now();
        return;
      }
      if (buf[1] === "[") {
        const end = buf.slice(2).search(/[A-Za-z~u]/);
        if (end < 0) {
          if (buf.length > 48) buf = buf.slice(1);
          return;
        }
        const body = buf.slice(2, 2 + end);
        const final = buf[2 + end];
        buf = buf.slice(3 + end);
        pendingEsc = 0;
        emitCSI(body, final);
        continue;
      }
      if (buf[1] === "O") {
        if (buf.length < 3) return;
        const arrow = { A: "up", B: "down", C: "right", D: "left" }[buf[2]];
        buf = buf.slice(3);
        pendingEsc = 0;
        if (arrow) onControl(arrow, "press", {});
        continue;
      }
      if (buf.length >= 2) {
        buf = buf.slice(1);
        pendingEsc = 0;
        continue;
      }
      return;
    }
  }

  let lastFrame = Date.now();
  function frame() {
    const now = Date.now();
    const dt = Math.min(48, Math.max(8, now - lastFrame));
    lastFrame = now;
    if (pendingEsc && now - pendingEsc > 50 && buf === "\x1b") {
      buf = "";
      pendingEsc = 0;
      onControl("escape", "press", {});
    }
    const cols = process.stdout.columns || 80;
    const rows = process.stdout.rows || 24;
    syncInput();
    game.update(dt);
    process.stdout.write(renderAnsi(game.snapshot(), cols, rows));
    timer = setTimeout(frame, 16);
  }

  process.stdin.setRawMode(true);
  process.stdin.setEncoding("utf8");
  process.stdin.resume();
  process.stdout.write("\x1b[?1049h\x1b[48;2;0;0;0m\x1b[2J\x1b[H\x1b[?25l\x1b]0;像素马里奥\x07\x1b[=15u");
  process.stdin.on("data", feed);
  process.on("SIGINT", quit);
  process.on("SIGTERM", quit);
  process.on("exit", restore);
  process.stdout.on("error", quit);
  frame(Date.now());
}

function bufferRGB(buf, w, h, theme) {
  const rgb = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const c = themeColor(buf[i] || 0, theme);
    rgb[i * 3] = c[0];
    rgb[i * 3 + 1] = c[1];
    rgb[i * 3 + 2] = c[2];
  }
  return rgb;
}

let CRC_TABLE = null;
function crc32(buffer) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function writePNG(file, width, height, rgb) {
  const zlib = require("zlib");
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
  fs.writeFileSync(file, png);
}

function renderWorldImage(game, scale) {
  const snap = game.snapshot();
  const w = snap.map[0].length * T * scale;
  const h = snap.map.length * T * scale;
  const buf = paint(snap, w, h, scale, 0, 0, 0);
  return { w, h, rgb: bufferRGB(buf, w, h, snap.theme), theme: snap.theme };
}

function runTests() {
  function assert(cond, msg) {
    if (!cond) {
      console.error("FAIL", msg);
      throw new Error(msg);
    }
  }

  const flat = makeLevel(70, "overworld", "flat", "flat", (a) => {
    a.set(4, a.W, "S");
    a.flag(60);
    a.castle(63);
  });

  function measure(run) {
    const game = createGame({ levels: [flat] });
    game.start();
    game.setInput({ left: false, right: false, run: false, jumpHeld: false });
    for (let i = 0; i < 8; i++) game.step();
    const start = game.snapshot();
    game.setInput({ left: false, right: true, run: !!run, jumpHeld: true });
    for (let i = 0; i < 24; i++) game.step();
    const before = game.snapshot();
    game.queueJump();
    let peak = before.y;
    let landed = false;
    let endX = before.x;
    for (let i = 0; i < 90; i++) {
      game.step();
      const now = game.snapshot();
      if (now.y < peak) peak = now.y;
      endX = now.x;
      if (i > 6 && now.onGround) {
        landed = true;
        break;
      }
    }
    return { dist: endX - before.x, rise: start.y - peak, landed, state: game.snapshot().state };
  }

  const walked = measure(false);
  const ran = measure(true);
  assert(walked.landed && walked.state === "play", "走路跳跃应该落回地面");
  assert(ran.landed && ran.state === "play", "加速跳跃应该落回地面");
  assert(walked.rise > 20, "跳跃高度太低 " + walked.rise);
  assert(ran.dist > walked.dist + 6, "加速跳应该更远 " + walked.dist + " / " + ran.dist);

  const stand = createGame({ levels: [flat] });
  stand.start();
  stand.setInput({ left: false, right: false, run: false, jumpHeld: false });
  for (let i = 0; i < 40; i++) stand.step();
  const stood = stand.snapshot();
  assert(stood.onGround, "应该站在地上");
  const yLock = stood.y;
  for (let i = 0; i < 30; i++) stand.step();
  assert(stand.snapshot().y === yLock, "站立时不应该往下掉");

  const game = createGame();
  game.start();
  game.setView({ worldW: 200, worldH: 104 });
  game.setInput({ left: false, right: false, run: false, jumpHeld: false });
  for (let i = 0; i < 10; i++) game.step();
  assert(game.snapshot().onGround, "第一关出生点应该踩在地上");

  const map = game.snapshot().map;
  const coins = game.snapshot().coins;
  assert(coins.length > 0, "关卡里应该有金币");
  game.setPlayer({ x: coins[0].x, y: coins[0].y, vx: 0, vy: 0, onGround: false });
  game.step();
  assert(game.snapshot().hud.coins >= 1, "碰到金币应该进账");

  function findChar(levelMap, ch) {
    for (let y = 0; y < levelMap.length; y++) {
      for (let x = 0; x < levelMap[y].length; x++) if (levelMap[y][x] === ch) return { x, y };
    }
    return null;
  }
  const fresh = createGame();
  fresh.start();
  const block = findChar(fresh.snapshot().map, "?");
  assert(block, "应该有问号砖");
  fresh.setPlayer({ x: block.x * T, y: (block.y + 1) * T + 0.4, vx: 0, vy: -3.2, onGround: false, h: 8, big: false });
  fresh.step();
  assert(fresh.snapshot().map[block.y][block.x] === "E", "顶问号砖应该变成用过的砖");
  assert(fresh.snapshot().hud.coins >= 1, "问号砖应该吐出金币");

  const mush = createGame();
  mush.start();
  const box = findChar(mush.snapshot().map, "&");
  assert(box, "应该有蘑菇砖");
  mush.setPlayer({ x: box.x * T, y: (box.y + 1) * T + 0.4, vx: 0, vy: -3.2, onGround: false, h: 8, big: false });
  mush.step();
  for (let i = 0; i < 16; i++) mush.step();
  const item = mush.snapshot().items[0];
  assert(item, "蘑菇应该出现");
  mush.setPlayer({ x: item.x, y: item.y, vx: 0, vy: 0, onGround: false, h: 8, big: false });
  mush.step();
  const grown = mush.snapshot();
  assert(grown.player.big && grown.player.h === 16, "吃到蘑菇应该变大");
  for (let i = 0; i < 20; i++) mush.step();
  assert(mush.snapshot().state === "play", "变大之后不应该卡死");

  const stomp = createGame();
  stomp.start();
  const mob = stomp.snapshot().enemies.find((e) => e.kind === "goomba");
  assert(mob, "应该有蘑菇怪");
  stomp.setPlayer({ x: mob.x, y: mob.y - 10, vx: 0, vy: 2.2, onGround: false, h: 8, big: false });
  stomp.step();
  const afterStomp = stomp.snapshot();
  const still = afterStomp.enemies.find((e) => Math.abs(e.x - mob.x) < 2);
  assert(!still || still.state === "squash", "从上面踩下去应该踩扁蘑菇怪");
  assert(afterStomp.hud.score >= 100, "踩敌人应该得分");

  const shellGame = createGame();
  shellGame.start();
  const koopa = shellGame.snapshot().enemies.find((e) => e.kind === "koopa");
  assert(koopa, "应该有乌龟");
  shellGame.setPlayer({ x: koopa.x, y: koopa.y - 10, vx: 0, vy: 2.2, onGround: false, h: 8, big: false });
  shellGame.step();
  const shelled = shellGame.snapshot().enemies.find((e) => e.kind === "koopa");
  assert(shelled && shelled.state === "shell", "踩乌龟应该变成壳");
  shellGame.setPlayer({ x: shelled.x - 5, y: shelled.y, vx: 0.2, vy: 0, onGround: true, h: 8 });
  shellGame.step();
  const slid = shellGame.snapshot().enemies.find((e) => e.kind === "koopa");
  assert(slid && slid.state === "slide" && slid.vx > 0, "碰到静止的壳应该把它踢出去");

  const pitGame = createGame();
  pitGame.start();
  const pits = [];
  const ground = pitGame.snapshot().map[GROUND];
  for (let x = 0; x < ground.length; x++) {
    if (ground[x] === ".") {
      let w = 0;
      while (x + w < ground.length && ground[x + w] === ".") w += 1;
      pits.push({ x, w });
      x += w - 1;
    }
  }
  assert(pits.length > 0, "第一关应该有坑");
  const pit = pits[0];
  pitGame.setPlayer({ x: pit.x * T - 7, y: GROUND * T - 8, vx: RUN, vy: 0, onGround: true, h: 8, big: false, invuln: 0 });
  pitGame.setInput({ left: false, right: true, run: true, jumpHeld: true });
  pitGame.queueJump();
  let cleared = false;
  for (let i = 0; i < 80; i++) {
    pitGame.step();
    const now = pitGame.snapshot();
    if (now.state === "death") break;
    if (now.onGround && now.player.x > (pit.x + pit.w) * T - 6) {
      cleared = true;
      break;
    }
  }
  assert(cleared, "助跑起跳应该越过第一关的坑");

  const fall = createGame();
  fall.start();
  fall.setPlayer({ x: (pit.x + 1) * T, y: GROUND * T, vx: 0, vy: 1, onGround: false, invuln: 0, h: 8, big: false });
  fall.setInput({ left: false, right: false, run: false, jumpHeld: false });
  let died = false;
  for (let i = 0; i < 100; i++) {
    fall.step();
    if (fall.snapshot().state === "death") {
      died = true;
      break;
    }
  }
  assert(died, "掉进坑里应该失败");

  const stair = createGame();
  stair.start();
  let stairX = -1;
  const levelMap = stair.snapshot().map;
  for (let x = 1; x < levelMap[0].length; x++) {
    if (levelMap[WALK_ROW][x] === "X" && levelMap[WALK_ROW][x - 1] !== "X") {
      stairX = x;
      break;
    }
  }
  assert(stairX > 0, "应该有台阶");
  stair.setPlayer({ x: (stairX - 1) * T, y: GROUND * T - 8, vx: 0, vy: 0, onGround: true, h: 8, big: false, invuln: 200 });
  stair.setInput({ left: false, right: true, run: true, jumpHeld: false });
  const startY = stair.snapshot().player.y;
  let highest = startY;
  for (let i = 0; i < 80; i++) {
    stair.step();
    const y = stair.snapshot().player.y;
    if (y < highest) highest = y;
  }
  assert(stair.snapshot().state === "play" || stair.snapshot().state === "stageclear", "爬楼梯时不应该死掉");
  assert(highest <= startY - 16, "应该能跑上台阶 " + (startY - highest));

  const flag = createGame();
  flag.start();
  const pole = flag.snapshot().pole;
  assert(pole, "应该有旗杆");
  flag.setPlayer({ x: pole.x, y: GROUND * T - 8, vx: 0, vy: 0, onGround: true, h: 8, big: false });
  flag.step();
  assert(flag.snapshot().state === "stageclear", "碰到旗杆应该过关");
  for (let i = 0; i < 140; i++) flag.step();
  assert(flag.snapshot().hud.world === "第2关", "过关后应该进入第2关");
  assert(flag.snapshot().hud.title === "水道", "第2关应该是水道");

  for (let level = 0; level < 3; level++) {
    const soak = createGame();
    soak.start();
    soak.loadLevelIndex(level);
    soak.setInput({ left: false, right: true, run: true, jumpHeld: false });
    for (let i = 0; i < 700; i++) {
      if (i % 41 === 0) soak.queueJump();
      soak.step();
      const now = soak.snapshot();
      assert(Number.isFinite(now.player.x) && Number.isFinite(now.player.y), "坐标变成了无效数字");
      if (now.state === "gameover" || now.state === "victory" || now.state === "stageclear") break;
    }
  }

  const ansi = renderAnsi(createGame().snapshot(), 120, 36);
  assert(ansi.indexOf("像素马里奥") >= 0, "画面上应该有标题");
  assert(ansi.indexOf("\x1b[38;2;") >= 0, "应该输出彩色像素");
  console.log("ok", "walk", Math.round(walked.dist), "run", Math.round(ran.dist), "rise", Math.round(walked.rise));
}

function runShots() {
  const os = require("os");
  const dir = os.tmpdir();
  const files = [];
  for (let i = 0; i < LEVELS.length; i++) {
    const game = createGame();
    game.start();
    game.loadLevelIndex(i);
    for (let n = 0; n < 6; n++) game.step();
    const image = renderWorldImage(game, 2);
    const file = path.join(dir, "mario-level-" + i + ".png");
    writePNG(file, image.w, image.h, image.rgb);
    files.push(file);
  }
  const viewGame = createGame();
  viewGame.setView({ worldW: 20 * T, worldH: 10 * T });
  viewGame.start();
  for (let n = 0; n < 8; n++) viewGame.step();
  const snap = viewGame.snapshot();
  const scale = 1;
  const bw = 20 * T * scale;
  const bh = 10 * T * scale;
  const buf = paint(snap, bw, bh, scale, 0, snap.camX, snap.camY);
  const viewFile = path.join(dir, "mario-view.png");
  writePNG(viewFile, bw, bh, bufferRGB(buf, bw, bh, snap.theme));
  files.push(viewFile);
  files.forEach((file) => console.log(file));
}

module.exports = {
  createGame,
  renderAnsi,
  computeLayout,
  makeLevel,
  paint,
  writePNG,
  bufferRGB,
  T,
  GROUND,
  WALK_ROW
};

if (require.main === module) {
  const arg = process.argv[2];
  if (arg === "--test") {
    try {
      runTests();
    } catch (err) {
      console.error(err && err.stack ? err.stack : err);
      process.exit(1);
    }
    process.exit(0);
  }
  if (arg === "--shot") {
    runShots();
    process.exit(0);
  }
  runTerminal();
}
