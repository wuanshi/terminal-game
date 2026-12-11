#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const readline = require("readline");

const BEST_FILE = path.join(__dirname, "snake-best.json");
const FRAME = [42, 44, 42];
const BLACK = [0, 0, 0];
const APPLE = [96, 74, 68];
const ROCK = [58, 56, 52];
const TEXT = [104, 108, 102];
const DIM = [68, 72, 68];
const GOLD = [118, 110, 84];
const RED = [108, 78, 74];
const HEAD = [132, 136, 126];
const BODY = [86, 90, 82];
const TAIL = [54, 58, 52];

function createGame(options) {
  const COLS = options.cols;
  const ROWS = options.rows;
  let best = options.best || 0;
  let snake = [];
  let dir = { x: 1, y: 0 };
  let pending = [];
  let food = null;
  let obstacles = [];
  let score = 0;
  let stepMs = 156;
  let state = "ready";
  let newBest = false;
  let acc = 0;

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function tooClose(x, y) {
    for (let i = 0; i < snake.length; i++) {
      const part = snake[i];
      if (Math.max(Math.abs(part.x - x), Math.abs(part.y - y)) <= 3) return true;
    }
    return false;
  }

  function rebuildTerrain() {
    const prev = new Set(obstacles.map((o) => o.x + "," + o.y));
    const fresh = [];
    const reused = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const key = x + "," + y;
        if (tooClose(x, y)) continue;
        if (prev.has(key)) reused.push({ x, y });
        else fresh.push({ x, y });
      }
    }
    shuffle(fresh);
    shuffle(reused);
    const room = fresh.concat(reused);
    const want = Math.min(room.length, Math.min(14, 4 + Math.floor(score / 10)));
    obstacles = room.slice(0, want);
  }

  function spawnFood() {
    const taken = new Set(snake.map((s) => s.x + "," + s.y));
    obstacles.forEach((o) => taken.add(o.x + "," + o.y));
    const free = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!taken.has(x + "," + y)) free.push({ x, y });
      }
    }
    if (!free.length) {
      food = null;
      return false;
    }
    food = free[Math.floor(Math.random() * free.length)];
    return true;
  }

  function initBoard() {
    const y = Math.floor(ROWS / 2);
    const headX = Math.min(6, COLS - 2);
    snake = [
      { x: headX, y },
      { x: headX - 1, y },
      { x: headX - 2, y }
    ];
    dir = { x: 1, y: 0 };
    pending = [];
    score = 0;
    stepMs = 156;
    newBest = false;
    obstacles = [];
    rebuildTerrain();
    spawnFood();
  }

  function facing() {
    return pending.length ? pending[pending.length - 1] : dir;
  }

  function setDir(x, y) {
    const cur = facing();
    if (cur.x === x && cur.y === y) return;
    if (cur.x + x === 0 && cur.y + y === 0) return;
    if (pending.length >= 2) return;
    pending.push({ x, y });
  }

  function remember() {
    newBest = score > best && score > 0;
    if (!newBest) return;
    best = score;
    if (options.onBest) options.onBest(best);
  }

  function die() {
    if (state !== "playing") return;
    state = "dead";
    remember();
  }

  function win() {
    if (state !== "playing") return;
    state = "win";
    food = null;
    remember();
  }

  function tick() {
    if (state !== "playing") return;
    if (pending.length) dir = pending.shift();
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS) {
      die();
      return;
    }
    if (obstacles.some((o) => o.x === head.x && o.y === head.y)) {
      die();
      return;
    }
    const willEat = food && head.x === food.x && head.y === food.y;
    const body = willEat ? snake : snake.slice(0, -1);
    if (body.some((s) => s.x === head.x && s.y === head.y)) {
      die();
      return;
    }
    snake.unshift(head);
    if (willEat) {
      score += 10;
      stepMs = Math.max(68, 156 - Math.floor(score / 30) * 8);
      if (snake.length >= COLS * ROWS) win();
      else {
        rebuildTerrain();
        if (!spawnFood()) win();
      }
    } else {
      snake.pop();
    }
  }

  function start() {
    initBoard();
    state = "playing";
    acc = -220;
  }

  function toggle() {
    if (state === "playing") state = "paused";
    else if (state === "paused") state = "playing";
    else start();
  }

  function steer(x, y) {
    if (state === "ready" || state === "dead" || state === "win") start();
    else if (state === "paused") state = "playing";
    if (state === "playing") setDir(x, y);
  }

  function update(dt) {
    if (state !== "playing") return;
    acc += dt;
    while (state === "playing" && acc >= stepMs) {
      acc -= stepMs;
      tick();
    }
  }

  function snapshot() {
    return {
      cols: COLS,
      rows: ROWS,
      snake: snake.map((s) => ({ x: s.x, y: s.y })),
      food: food ? { x: food.x, y: food.y } : null,
      obstacles: obstacles.map((o) => ({ x: o.x, y: o.y })),
      score,
      best,
      state,
      newBest
    };
  }

  initBoard();
  return { start, toggle, steer, tick, update, snapshot };
}

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

function block(color) {
  return "\x1b[48;2;" + color[0] + ";" + color[1] + ";" + color[2] + "m  \x1b[0m";
}

function ink(color, text) {
  return "\x1b[38;2;" + color[0] + ";" + color[1] + ";" + color[2] + "m\x1b[48;2;0;0;0m" + text + "\x1b[0m";
}

function pad(n) {
  return String(n).padStart(3, "0");
}

function render(view) {
  const occ = new Map();
  view.snake.forEach((seg, i) => occ.set(seg.x + "," + seg.y, i));
  const rocks = new Set(view.obstacles.map((o) => o.x + "," + o.y));
  const foodKey = view.food ? view.food.x + "," + view.food.y : "";
  const lines = [];
  lines.push(ink(TEXT, "贪吃蛇") + ink(DIM, "   分数 ") + ink(TEXT, pad(view.score)) + ink(DIM, "   最高 ") + ink(GOLD, pad(view.best)));
  lines.push(ink(BLACK, ""));

  const width = view.cols + 2;
  lines.push(new Array(width).fill(block(FRAME)).join(""));
  for (let y = 0; y < view.rows; y++) {
    let row = block(FRAME);
    for (let x = 0; x < view.cols; x++) {
      const key = x + "," + y;
      if (occ.has(key)) {
        const i = occ.get(key);
        const t = view.snake.length === 1 ? 0 : i / (view.snake.length - 1);
        const color = i === 0 ? HEAD : mix(BODY, TAIL, t);
        row += block(color);
      } else if (key === foodKey) {
        row += block(APPLE);
      } else if (rocks.has(key)) {
        row += block(ROCK);
      } else {
        row += block(BLACK);
      }
    }
    row += block(FRAME);
    lines.push(row);
  }
  lines.push(new Array(width).fill(block(FRAME)).join(""));
  lines.push(ink(BLACK, ""));
  lines.push(ink(DIM, "每长大一节就换地形，石头不进周围三格"));

  let status = "按空格或方向键开始";
  let statusColor = TEXT;
  if (view.state === "playing") {
    status = "方向键 / WASD 移动 · 空格暂停 · Q 退出";
  } else if (view.state === "paused") {
    status = "已暂停 · 空格继续";
    statusColor = GOLD;
  } else if (view.state === "dead") {
    status = view.newBest ? "新纪录 " + view.score + " 分 · 空格再来一局" : "撞到了 · 得分 " + view.score + " · 空格再来一局";
    statusColor = view.newBest ? GOLD : RED;
  } else if (view.state === "win") {
    status = "你赢了 · " + view.score + " 分 · 空格再来一局";
    statusColor = GOLD;
  }
  lines.push(ink(statusColor, status));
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
    fs.writeFileSync(BEST_FILE, JSON.stringify({ best }));
  } catch (err) {
    /* 写不了最高分时继续游戏 */
  }
}

function pickSize() {
  const cols = process.stdout.columns || 80;
  const rows = process.stdout.rows || 24;
  if (cols >= 48 && rows >= 32) return { cols: 20, rows: 20 };
  if (cols >= 40 && rows >= 26) return { cols: 16, rows: 16 };
  return { cols: 12, rows: 12 };
}

function runTerminal() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.log("请在终端里运行这个游戏：");
    console.log("  node snake.js");
    process.exit(1);
  }

  const game = createGame(Object.assign({ best: loadBest(), onBest: saveBest }, pickSize()));
  let timer = null;
  let last = 0;
  let restored = false;

  function restore() {
    if (restored) return;
    restored = true;
    try {
      process.stdout.write("\x1b[0m\x1b[?25h\x1b[?1049l");
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
    } catch (err) {
      /* 终端已经关闭时忽略 */
    }
  }

  function quit() {
    clearTimeout(timer);
    restore();
    process.exit(0);
  }

  function frame(now) {
    if (!last) last = now;
    const dt = Math.min(100, now - last);
    last = now;
    game.update(dt);
    process.stdout.write(render(game.snapshot()));
    timer = setTimeout(() => frame(Date.now()), 16);
  }

  readline.emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdout.write("\x1b[?1049h\x1b[48;2;0;0;0m\x1b[2J\x1b[H\x1b[?25l");

  process.stdin.on("keypress", (str, key) => {
    if (!key) return;
    if ((key.ctrl && key.name === "c") || key.name === "q") return quit();
    if (key.name === "space" || key.name === "return") return game.toggle();
    const dirs = {
      up: [0, -1],
      down: [0, 1],
      left: [-1, 0],
      right: [1, 0],
      w: [0, -1],
      s: [0, 1],
      a: [-1, 0],
      d: [1, 0]
    };
    const next = dirs[key.name];
    if (next) game.steer(next[0], next[1]);
  });

  process.on("SIGINT", quit);
  process.on("SIGTERM", quit);
  process.on("exit", restore);
  process.stdout.on("resize", () => process.stdout.write(render(game.snapshot())));
  frame(Date.now());
}

module.exports = { createGame, render };

if (require.main === module) runTerminal();
