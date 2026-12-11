#!/usr/bin/env node
"use strict";

// 终端像素拳王。运行: node boxing.js
// 黑底白色方块。A/D 闪避，S 下潜，J/K 出拳，L 格挡，P 暂停，Q 退出。

const fs = require("fs");
const zlib = require("zlib");

const W = 38;
const H = 22;
const TIME_MAX = 60;
const HP = 30;
const LIVES = 3;
const IFRAME = 13;
const PUNCH_HIT = 4;
const CHIP = 2;
const PUNCH_DMG = 7;
const COUNTER_DMG = 11;
const STAR_DMG = 20;

const ATTACKS = {
  straightL: { name: "straight", side: "L", high: true, wind: 6, hold: 10, active: 4, recover: 12, dmg: 8 },
  straightR: { name: "straight", side: "R", high: true, wind: 6, hold: 10, active: 4, recover: 12, dmg: 8 },
  hookL: { name: "hook", side: "L", high: false, wind: 8, hold: 11, active: 4, recover: 13, dmg: 11 },
  hookR: { name: "hook", side: "R", high: false, wind: 8, hold: 11, active: 4, recover: 13, dmg: 11 },
  upper: { name: "upper", side: "C", high: true, wind: 8, hold: 12, active: 5, recover: 14, dmg: 13 }
};

const INTRO_PATTERN = ["straightL", "straightR", "straightL", "hookL", "hookR", "upper"];

const TIPS = {
  straightL: "左直拳：拳消失时按 D，或按 S 下潜",
  straightR: "右直拳：拳消失时按 A，或按 S 下潜",
  hookL: "左勾拳打身体：按 D，下潜会被打中",
  hookR: "右勾拳打身体：按 A，下潜会被打中",
  upper: "上勾从正中来：按 S，左右闪没用"
};

const FONT = {
  I: ["111", "010", "010", "010", "111"],
  K: ["101", "110", "110", "101", "101"],
  N: ["110", "101", "101", "101", "011"],
  G: ["111", "100", "101", "101", "111"],
  W: ["101", "101", "101", "111", "101"],
  O: ["111", "101", "101", "101", "111"]
};

const CROWN = solid("crown", ["#x#x#x#x#x#x#", "#############"]);
const HEAD = solid("head", [
  "...#######...",
  "..#########..",
  ".##xx###xx##.",
  ".####xxx####.",
  "..#########..",
  "...#######...",
  "....#####...."
]);
const HEAD_HIT = solid("head-hit", [
  "...#######...",
  "..#########..",
  ".###########.",
  ".###xxxxx###.",
  "..#########..",
  "...#######...",
  "....#####...."
]);
const BODY = solid("body", [
  "..###########..",
  ".#############.",
  "###############",
  "###############",
  ".#############.",
  "..###########..",
  "...###...###...",
  "..##.......##.."
]);
const FALLEN = solid("fallen", [
  "....############....",
  "..################..",
  ".##################.",
  "..################..",
  "....###xxxxxx###...."
]);
const FIST_S = solid("fist-s", ["..##..", ".####.", ".####.", "..##.."]);
const FIST_M = solid("fist-m", ["..####..", ".######.", "########", "########", ".######.", "..####.."]);
const FIST_L = solid("fist-l", [
  "...######...",
  "..########..",
  ".##########.",
  "############",
  "############",
  ".##########.",
  "..########..",
  "...######..."
]);
const MY = solid("my", ["..######..", ".########.", "##########", "##########", ".########.", "..######.."]);

const FIST = { s: FIST_S, m: FIST_M, l: FIST_L };
const IDLE_GLOVE = { x: 5, y: 6, k: "s" };
const POSE = {
  straight: { cock: { x: 0, y: 3, k: "m" }, fly: { x: 0, y: 7, k: "l" } },
  hook: { cock: { x: 0, y: 13, k: "m" }, fly: { x: 0, y: 15, k: "l" } }
};

function solid(name, rows) {
  const width = rows[0].length;
  rows.forEach(function (row, index) {
    if (row.length !== width) {
      throw new Error(name + " 第 " + index + " 行宽度是 " + row.length + "，应为 " + width);
    }
  });
  return rows;
}

function makeRng(seed) {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return function () {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function actionLength(action) {
  if (action === "punchL" || action === "punchR") return 15;
  if (action === "hurt") return 10;
  if (action === "dodgeL" || action === "dodgeR" || action === "duck") return 18;
  return 8;
}

function createGame(options) {
  options = options || {};
  const rng = makeRng(options.seed || 1);
  const scripted = !!(options.attacks && options.attacks.length);
  const youMax = options.youHp || options.hp || HP;
  const oppMax = options.oppHp || options.hp || HP;
  const youLifeMax = options.youLives || options.lives || LIVES;
  const oppLifeMax = options.oppLives || options.lives || LIVES;

  let mode = "title";
  let frame = 0;
  let timeLeft = options.time != null ? options.time : TIME_MAX;
  let intro = 0;
  let message = "";
  let msgT = 0;
  let result = "";
  let pending = "";
  let shake = 0;
  let amp = 1;
  let flash = 0;
  let burst = 0;
  let flinch = 0;
  let hitstop = 0;
  let whiffT = 0;
  let whiffId = "";
  let landed = 0;
  let attackSerial = 0;
  let lastId = "";
  let pattern = INTRO_PATTERN.slice();
  let seenTip = new Set();
  let buffer = "";
  let bufferTtl = 0;
  let blockHeld = false;
  let blockTimer = 0;

  let you = blankFighter(youMax, youLifeMax);
  let opp = blankFighter(oppMax, oppLifeMax);

  function blankFighter(hp, lives) {
    return {
      hp: hp,
      hpMax: hp,
      lives: lives,
      stars: 0,
      action: "idle",
      actionFrame: 0,
      punchDone: false,
      down: 0,
      invuln: 0,
      state: "idle",
      elapsed: 0,
      idleFor: 34,
      stunFor: 0,
      dizzyFresh: false,
      atk: null
    };
  }

  function say(text, time) {
    message = text;
    msgT = time || 24;
  }

  function pressure() {
    let level = 0;
    if (opp.lives <= oppLifeMax - 1) level += 1;
    if (opp.lives <= oppLifeMax - 2) level += 1;
    if (timeLeft < TIME_MAX * 0.45) level += 1;
    return level;
  }

  function scale(id) {
    const atk = ATTACKS[id];
    let hold = atk.hold;
    if (!scripted) {
      if (attackSerial <= 3) hold += 6;
      hold = Math.max(8, hold - pressure());
    }
    return {
      id: id,
      name: atk.name,
      side: atk.side,
      high: atk.high,
      wind: atk.wind,
      hold: hold,
      tell: atk.wind + hold,
      active: atk.active,
      recover: atk.recover,
      dmg: atk.dmg
    };
  }

  function nextId() {
    if (scripted) {
      const id = options.attacks[attackSerial % options.attacks.length];
      attackSerial += 1;
      return id;
    }
    attackSerial += 1;
    if (pattern.length) return pattern.shift();
    const keys = ["straightL", "straightR", "hookL", "hookR", "upper"];
    let pick = keys[Math.floor(rng() * keys.length)];
    let guard = 0;
    while (guard < 6 && pick === lastId) {
      pick = keys[Math.floor(rng() * keys.length)];
      guard += 1;
    }
    lastId = pick;
    return pick;
  }

  function nextGap() {
    if (options.gap != null) return options.gap;
    return Math.max(8, 16 - pressure() * 3 + Math.floor(rng() * 5));
  }

  function beginIdle(frames) {
    opp.state = "idle";
    opp.elapsed = 0;
    opp.idleFor = frames;
    opp.dizzyFresh = false;
  }

  function beginTell(id) {
    opp.atk = scale(id);
    opp.state = "tell";
    opp.elapsed = 1;
    opp.dizzyFresh = false;
    whiffT = 0;
  }

  function markSeen() {
    if (opp.atk) seenTip.add(opp.atk.id);
  }

  function finish(outcome) {
    if (mode === "over") return;
    mode = "over";
    result = outcome;
    pending = "";
    if (outcome === "win") say("你成为拳王", 100000);
    else if (outcome === "lose") say("被击倒了", 100000);
    else say("平局", 100000);
  }

  function decide() {
    const yours = you.lives * 1000 + you.hp;
    const theirs = opp.lives * 1000 + opp.hp;
    if (yours > theirs) finish("win");
    else if (yours < theirs) finish("lose");
    else finish("draw");
  }

  function damageYou(amount, blocked) {
    const dealt = blocked ? Math.min(CHIP, amount) : amount;
    you.hp -= dealt;
    if (you.hp < 0) you.hp = 0;
    shake = blocked ? 2 : 5;
    amp = 1;
    hitstop = blocked ? 1 : 3;
    flash = blocked ? 0 : 4;
    if (!blocked) {
      you.action = "hurt";
      you.actionFrame = 0;
      say("被打中");
    } else {
      say("格挡");
    }
    if (you.hp <= 0) {
      you.hp = 0;
      you.lives -= 1;
      you.down = you.lives <= 0 ? 56 : 44;
      you.action = "down";
      you.actionFrame = 0;
      if (you.lives <= 0) pending = "lose";
      say(you.lives <= 0 ? "击倒" : "倒地");
      flash = 6;
      shake = 6;
    }
  }

  function damageOpp(amount, spec) {
    spec = spec || {};
    you.punchDone = true;
    opp.hp -= amount;
    if (opp.hp < 0) opp.hp = 0;
    landed += 1;
    burst = spec.star ? 8 : 5;
    flinch = 7;
    shake = spec.star ? 6 : 4;
    amp = spec.star ? 2 : 1;
    hitstop = spec.star ? 5 : 3;
    if (spec.star) {
      you.stars = 0;
      say("星星拳");
    } else if (spec.counter) {
      if (you.stars < 2) you.stars += 1;
      say("反击");
    } else {
      say("命中");
    }
    if (opp.hp <= 0) {
      opp.hp = 0;
      opp.lives -= 1;
      opp.down = opp.lives <= 0 ? 58 : 44;
      opp.state = "down";
      opp.elapsed = 1;
      whiffT = 0;
      if (opp.lives <= 0) pending = "win";
      say(opp.lives <= 0 ? "击倒" : "倒地", 40);
      flash = 5;
      return;
    }
    if (spec.stun) {
      opp.state = "dizzy";
      opp.elapsed = 1;
      opp.stunFor = spec.stun;
      opp.dizzyFresh = true;
    } else if (opp.state === "dizzy") {
      opp.dizzyFresh = false;
    }
  }

  function onEvade() {
    markSeen();
    whiffId = opp.atk ? opp.atk.id : "";
    whiffT = 7;
    opp.state = "dizzy";
    opp.elapsed = 1;
    opp.stunFor = 16;
    opp.dizzyFresh = true;
    you.action = "idle";
    you.actionFrame = 0;
    say("躲开了");
    shake = 2;
    amp = 1;
    hitstop = 2;
    tryAct();
  }

  function resolveImpact() {
    const atk = opp.atk;
    if (!atk || you.invuln > 0) {
      markSeen();
      return;
    }
    const framed = you.actionFrame <= IFRAME;
    const slipped =
      (framed && you.action === "dodgeR" && atk.side === "L") ||
      (framed && you.action === "dodgeL" && atk.side === "R") ||
      (framed && you.action === "duck" && atk.high);
    if (slipped) {
      onEvade();
      return;
    }
    markSeen();
    const busy =
      you.action === "dodgeL" ||
      you.action === "dodgeR" ||
      you.action === "duck" ||
      you.action === "punchL" ||
      you.action === "punchR" ||
      you.action === "hurt" ||
      you.action === "down";
    if (!busy && (blockHeld || blockTimer > 0)) damageYou(atk.dmg, true);
    else damageYou(atk.dmg, false);
  }

  function resolvePunch() {
    if (opp.state === "down" || you.down > 0) return;
    const open = opp.state === "tell" || opp.state === "dizzy" || opp.state === "idle" || opp.state === "recover";
    if (!open) return;
    const star = you.stars >= 2;
    const counter = opp.state === "tell" || (opp.state === "dizzy" && opp.dizzyFresh);
    if (opp.state === "tell") markSeen();
    damageOpp(star ? STAR_DMG : counter ? COUNTER_DMG : PUNCH_DMG, {
      star: star,
      counter: counter || star,
      stun: opp.state === "tell" ? 12 : 0
    });
  }

  function tryAct() {
    if (!buffer || you.action !== "idle" || you.down > 0 || opp.down > 0 || intro > 0) return;
    const name = buffer;
    buffer = "";
    bufferTtl = 0;
    you.action = name;
    you.actionFrame = 0;
    you.punchDone = false;
  }

  function tickOpp() {
    if (opp.state === "idle") {
      opp.elapsed += 1;
      if (opp.elapsed > opp.idleFor) beginTell(nextId());
      return;
    }
    if (opp.state === "dizzy") {
      opp.elapsed += 1;
      if (opp.elapsed > opp.stunFor) beginIdle(nextGap());
      return;
    }
    if (opp.state === "tell") {
      opp.elapsed += 1;
      if (opp.atk && opp.elapsed > opp.atk.tell) {
        opp.state = "active";
        opp.elapsed = 1;
        resolveImpact();
      }
      return;
    }
    if (opp.state === "active") {
      opp.elapsed += 1;
      if (opp.atk && opp.elapsed > opp.atk.active) {
        markSeen();
        opp.state = "recover";
        opp.elapsed = 1;
      }
      return;
    }
    if (opp.state === "recover") {
      opp.elapsed += 1;
      if (opp.atk && opp.elapsed > opp.atk.recover) beginIdle(nextGap());
    }
  }

  function tickClock() {
    if (pending || you.down > 0 || opp.down > 0) return;
    timeLeft -= 1 / 30;
    if (timeLeft <= 0) {
      timeLeft = 0;
      decide();
    }
  }

  function startFight() {
    mode = "fight";
    frame = 0;
    result = "";
    pending = "";
    timeLeft = options.time != null ? options.time : TIME_MAX;
    intro = options.intro != null ? options.intro : 28;
    message = "开战";
    msgT = intro > 0 ? intro + 8 : 24;
    shake = 0;
    amp = 1;
    flash = intro > 0 ? 8 : 0;
    burst = 0;
    flinch = 0;
    hitstop = 0;
    whiffT = 0;
    whiffId = "";
    landed = 0;
    attackSerial = 0;
    lastId = "";
    pattern = INTRO_PATTERN.slice();
    seenTip = new Set();
    buffer = "";
    bufferTtl = 0;
    blockHeld = false;
    blockTimer = 0;
    you = blankFighter(youMax, youLifeMax);
    opp = blankFighter(oppMax, oppLifeMax);
    opp.idleFor = options.idle != null ? options.idle : 34;
    opp.state = "idle";
  }

  function press(name) {
    if (name === "pause") {
      if (mode === "fight") mode = "pause";
      else if (mode === "pause") mode = "fight";
      return;
    }
    if (name === "start") {
      if (mode === "title" || mode === "over") startFight();
      else if (mode === "pause") mode = "fight";
      return;
    }
    if (mode !== "fight") return;
    if (name === "block") {
      blockHeld = true;
      blockTimer = 10;
      return;
    }
    if (intro > 0 || you.down > 0 || opp.down > 0) return;
    if (name === "left" || name === "right" || name === "down" || name === "punchL" || name === "punchR") {
      buffer = name === "left" ? "dodgeL" : name === "right" ? "dodgeR" : name === "down" ? "duck" : name;
      bufferTtl = 14;
    }
  }

  function release(name) {
    if (name === "block") blockHeld = false;
  }

  function setHeld(flags) {
    flags = flags || {};
    blockHeld = !!flags.block;
    if (blockHeld) blockTimer = Math.max(blockTimer, 1);
  }

  function step() {
    frame += 1;
    if (mode !== "fight") return;
    if (msgT > 0 && msgT < 100000) msgT -= 1;
    if (flash > 0) flash -= 1;
    if (burst > 0) burst -= 1;
    if (flinch > 0) flinch -= 1;

    if (hitstop > 0) {
      hitstop -= 1;
      return;
    }
    if (shake > 0) shake -= 1;
    if (whiffT > 0) whiffT -= 1;

    if (intro > 0) {
      intro -= 1;
      return;
    }
    if (blockTimer > 0) blockTimer -= 1;

    if (you.down > 0) {
      you.down -= 1;
      buffer = "";
      if (you.down === 0) {
        if (pending === "lose") return finish("lose");
        you.hp = you.hpMax;
        you.invuln = 20;
        you.action = "idle";
        you.actionFrame = 0;
        beginIdle(22);
      }
      return;
    }

    if (opp.down > 0) {
      opp.down -= 1;
      buffer = "";
      if (opp.down === 0) {
        if (pending === "win") return finish("win");
        opp.hp = opp.hpMax;
        beginIdle(20);
      }
      return;
    }

    if (you.invuln > 0) you.invuln -= 1;

    if (you.action !== "idle") {
      you.actionFrame += 1;
      if (you.actionFrame >= actionLength(you.action)) {
        you.action = "idle";
        you.actionFrame = 0;
      }
    }

    tryAct();

    if ((you.action === "punchL" || you.action === "punchR") && you.actionFrame === PUNCH_HIT && !you.punchDone) {
      you.punchDone = true;
      resolvePunch();
    }

    if (opp.state !== "down" && you.down <= 0 && mode === "fight") tickOpp();

    if (buffer) {
      bufferTtl -= 1;
      if (bufferTtl <= 0) buffer = "";
    }

    if (mode === "fight") tickClock();
  }

  function blockingPose() {
    if (you.action !== "idle" && you.action !== "hurt") return false;
    return blockHeld || blockTimer > 0;
  }

  function snapshot() {
    const atk = opp.atk;
    let tip = "";
    if (mode === "fight" && atk && (opp.state === "tell" || opp.state === "active") && !seenTip.has(atk.id)) {
      tip = TIPS[atk.id] || "";
    }
    return {
      mode: mode,
      frame: frame,
      timeLeft: timeLeft,
      intro: intro,
      message: msgT > 0 ? message : "",
      tip: tip,
      result: result,
      shake: shake,
      amp: amp,
      flash: flash,
      burst: burst,
      flinch: flinch,
      whiffT: whiffT,
      whiffId: whiffId,
      landed: landed,
      you: {
        hp: you.hp,
        hpMax: you.hpMax,
        lives: you.lives,
        stars: you.stars,
        action: you.action,
        actionFrame: you.actionFrame,
        down: you.down,
        invuln: you.invuln,
        blocking: blockingPose()
      },
      opp: {
        hp: opp.hp,
        hpMax: opp.hpMax,
        lives: opp.lives,
        state: opp.state,
        elapsed: opp.elapsed,
        down: opp.down,
        attack: atk ? atk.id : "",
        name: atk ? atk.name : "",
        side: atk ? atk.side : "",
        high: atk ? atk.high : false,
        wind: atk ? atk.wind : 0,
        hold: atk ? atk.hold : 0,
        tell: atk ? atk.tell : 0,
        active: atk ? atk.active : 0,
        recover: atk ? atk.recover : 0
      }
    };
  }

  return {
    press: press,
    release: release,
    setHeld: setHeld,
    step: step,
    update: function (dt) {
      const ticks = Math.max(1, Math.round((dt || 33) / 33));
      for (let i = 0; i < ticks; i++) step();
    },
    snapshot: snapshot
  };
}

function paint(snap) {
  const buf = new Uint8Array(W * H);
  const hud = snap.mode === "fight" || snap.mode === "pause" || snap.mode === "over";
  const ox = snap.shake > 0 ? (snap.frame % 2 === 0 ? snap.amp || 1 : -(snap.amp || 1)) : 0;

  function put(x, y, bit, pinned) {
    if (!pinned) x += ox;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    if (!pinned && hud && y < 2) return;
    buf[y * W + x] = bit ? 1 : 0;
  }

  function blit(rows, x, y, pinned) {
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r].length; c++) {
        const ch = rows[r][c];
        if (ch === "#") put(x + c, y + r, 1, pinned);
        else if (ch === "x") put(x + c, y + r, 0, pinned);
      }
    }
  }

  function glyph(str, x, y, scale) {
    let cx = x;
    for (let i = 0; i < str.length; i++) {
      const rows = FONT[str[i]];
      if (rows) {
        for (let r = 0; r < rows.length; r++) {
          for (let c = 0; c < rows[r].length; c++) {
            if (rows[r][c] !== "1") continue;
            for (let sy = 0; sy < scale; sy++) {
              for (let sx = 0; sx < scale; sx++) put(cx + c * scale + sx, y + r * scale + sy, 1, true);
            }
          }
        }
      }
      cx += 4 * scale;
    }
  }

  function textWidth(str, scale) {
    if (!str) return 0;
    return (str.length * 4 - 1) * scale;
  }

  function centerText(str, y, scale) {
    const width = textWidth(str, scale);
    const x = Math.floor((W - width) / 2);
    const height = 5 * scale;
    for (let yy = y; yy < y + height; yy++) {
      for (let xx = x; xx < x + width; xx++) put(xx, yy, 0, true);
    }
    glyph(str, x, y, scale);
  }

  if (snap.mode === "title") {
    drawRing(2);
    const bob = Math.floor(snap.frame / 12) % 2;
    blit(CROWN, 12, bob);
    blit(HEAD, 12, 2 + bob);
    blit(FIST_S, 5, 5 + bob);
    blit(FIST_S, 26, 5 + bob);
    centerText("KING", 12, 2);
    return buf;
  }

  const fallen = snap.result === "win" || snap.opp.state === "down";
  drawRing(3);
  if (!fallen) drawChamp(snap);
  else blit(FALLEN, 9, 15);
  drawWhiff(snap);
  if (snap.opp.state !== "tell" && snap.opp.state !== "active" && snap.opp.state !== "recover") {
    /* guard gloves are drawn with the champ when standing */
  }
  drawPlayer(snap);
  if (snap.opp.state === "active" || snap.opp.state === "recover") drawAttack(snap, true);
  if (snap.burst > 0) drawBurst(snap);
  if (fallen && snap.result === "win") centerText("WIN", 3, 2);
  else if (snap.opp.state === "down" || snap.result === "lose") centerText("KO", 4, 2);
  drawHud(snap);
  if (snap.flash > 0 && snap.frame % 2 === 0) drawBorder();
  return buf;

  function drawRing(top) {
    for (let y = top; y < H; y++) {
      put(0, y, 1, false);
      put(W - 1, y, 1, false);
    }
    [6, 11, 16].forEach(function (y) {
      if (y < top) return;
      put(1, y, 1, false);
      put(W - 2, y, 1, false);
    });
  }

  function drawChamp(snap) {
    const bob = snap.opp.state === "idle" ? Math.floor(snap.frame / 12) % 2 : 0;
    const hurt = snap.flinch > 0 || snap.opp.state === "dizzy";
    const headY = 4 + bob - (snap.flinch > 0 ? 1 : 0);
    blit(CROWN, 12, 2 + bob);
    blit(hurt ? HEAD_HIT : HEAD, 12, headY);
    blit(BODY, 11, 11);
    if (snap.opp.state === "tell" || snap.opp.state === "active" || snap.opp.state === "recover") {
      drawAttack(snap, false);
    } else if (snap.whiffT <= 0) {
      blit(FIST_S, IDLE_GLOVE.x, IDLE_GLOVE.y);
      const right = mirrorPose(IDLE_GLOVE, "R");
      blit(FIST_S, right.x, right.y);
    }
  }

  function drawAttack(snap, front) {
    const id = snap.opp.attack;
    if (!id || !snap.opp.name) return;
    const frontNow = snap.opp.state === "active" || snap.opp.state === "recover";
    if (front !== frontNow) return;
    if (snap.opp.name === "upper") {
      drawUpper(snap);
      return;
    }
    const pose = POSE[snap.opp.name];
    if (!pose) return;
    const idle = mirrorPose(IDLE_GLOVE, snap.opp.side);
    const other = mirrorPose(IDLE_GLOVE, snap.opp.side === "L" ? "R" : "L");
    blit(FIST_S, other.x, other.y);
    if (snap.opp.state === "tell") {
      const span = Math.max(1, snap.opp.wind - 1);
      const t = Math.min(1, Math.max(0, snap.opp.elapsed - 1) / span);
      const cock = mirrorPose(pose.cock, snap.opp.side);
      if (snap.opp.elapsed > snap.opp.tell - 3) return;
      const kind = t < 0.45 ? "s" : cock.k;
      blit(FIST[kind], lerp(idle.x, cock.x, t), lerp(idle.y, cock.y, t));
      return;
    }
    const fly = flyPose(snap, pose.fly);
    if (snap.opp.state === "active") {
      blit(FIST[fly.k], fly.x, fly.y);
      return;
    }
    const back = Math.min(1, snap.opp.elapsed / Math.max(1, snap.opp.recover));
    const kind = back < 0.5 ? fly.k : "s";
    blit(FIST[kind], lerp(fly.x, idle.x, back), lerp(fly.y, idle.y, back));
  }

  function drawUpper(snap) {
    const leftIdle = IDLE_GLOVE;
    const rightIdle = mirrorPose(IDLE_GLOVE, "R");
    const leftCock = { x: 8, y: 14, k: "s" };
    const rightCock = { x: 24, y: 14, k: "s" };
    if (snap.opp.state === "tell") {
      if (snap.opp.elapsed > snap.opp.tell - 3) return;
      const span = Math.max(1, snap.opp.wind - 1);
      const t = Math.min(1, Math.max(0, snap.opp.elapsed - 1) / span);
      blit(FIST_S, lerp(leftIdle.x, leftCock.x, t), lerp(leftIdle.y, leftCock.y, t));
      blit(FIST_S, lerp(rightIdle.x, rightCock.x, t), lerp(rightIdle.y, rightCock.y, t));
      return;
    }
    const fly = flyPose(snap, { x: 13, y: 15, k: "l" });
    if (snap.opp.state === "active") {
      blit(FIST_L, fly.x, fly.y);
      return;
    }
    const back = Math.min(1, snap.opp.elapsed / Math.max(1, snap.opp.recover));
    if (back < 0.45) blit(FIST_L, lerp(fly.x, 13, back), lerp(fly.y, 8, back));
    else {
      blit(FIST_S, leftIdle.x, leftIdle.y);
      blit(FIST_S, rightIdle.x, rightIdle.y);
    }
  }

  function drawWhiff(snap) {
    if (snap.whiffT <= 0 || !snap.whiffId || ATTACKS[snap.whiffId] == null) return;
    const atk = ATTACKS[snap.whiffId];
    if (atk.name === "upper") {
      blit(FIST_L, 13, 10);
      return;
    }
    const pose = POSE[atk.name];
    if (!pose) return;
    const fly = mirrorPose(pose.fly, atk.side);
    const shove = atk.side === "R" ? 3 : -3;
    blit(FIST[fly.k], fly.x + shove, fly.y);
  }

  function drawPlayer(snap) {
    if (snap.you.invuln > 0 && snap.frame % 2 === 0) return;
    let dx = 0;
    let dy = 0;
    const action = snap.you.action;
    if (action === "dodgeR") dx = 12;
    else if (action === "dodgeL") dx = -12;
    if (action === "duck") dy = 4;
    if (action === "hurt") dy = 2;
    if (action === "down" || snap.result === "lose") dy = 4;
    if (snap.result === "win") dy = -6;
    let lx = 2 + dx;
    let rx = 26 + dx;
    let ly = 16 + dy;
    let ry = 16 + dy;
    if (action === "punchL" || action === "punchR") {
      const frameNo = snap.you.actionFrame;
      const extend = frameNo <= 4 ? frameNo / 4 : Math.max(0, 1 - (frameNo - 4) / 9);
      const lift = Math.round(7 * extend + (snap.you.stars >= 2 ? 1 : 0));
      if (action === "punchL") ly -= lift;
      else ry -= lift;
    } else if (snap.you.blocking) {
      if (snap.opp.side === "L" && (snap.opp.state === "tell" || snap.opp.state === "active")) {
        lx = 0;
        ly = 9;
      } else if (snap.opp.side === "R" && (snap.opp.state === "tell" || snap.opp.state === "active")) {
        rx = W - 10;
        ry = 9;
      } else {
        lx = 9;
        rx = 19;
        ly = 13;
        ry = 13;
      }
    }
    const aura = snap.you.stars >= 2 && snap.frame % 8 < 6;
    blitGlove(lx, ly, aura);
    blitGlove(rx, ry, aura);
  }

  function blitGlove(x, y, aura) {
    blit(MY, x, y);
    if (!aura) return;
    put(x + 1, y - 1, 1, false);
    put(x + 8, y - 1, 1, false);
    put(x - 1, y + 2, 1, false);
    put(x + 10, y + 2, 1, false);
  }

  function drawBurst(snap) {
    const spots = [
      [18, 5],
      [24, 6],
      [16, 8],
      [26, 9],
      [19, 3],
      [23, 11]
    ];
    spots.forEach(function (spot, index) {
      if ((snap.frame + index) % 2 === 0) put(spot[0], spot[1], 1, false);
    });
  }

  function drawHud(snap) {
    meter(9, snap.you.hp / Math.max(1, snap.you.hpMax), false);
    meter(21, snap.opp.hp / Math.max(1, snap.opp.hpMax), true);
    for (let i = 0; i < 3; i++) {
      if (showLife(snap.you.lives, i, snap.frame)) pip(i * 3);
      if (showLife(snap.opp.lives, i, snap.frame)) pip(30 + i * 3);
    }
    if (snap.you.stars >= 1) pip(17);
    if (snap.you.stars >= 2 && Math.floor(snap.frame / 6) % 2 === 0) pip(19);
  }

  function showLife(lives, index, frameNo) {
    if (index >= lives) return false;
    if (lives === 1 && Math.floor(frameNo / 8) % 2 === 0) return false;
    return true;
  }

  function pip(x) {
    put(x, 0, 1, true);
    put(x + 1, 0, 1, true);
    put(x, 1, 1, true);
    put(x + 1, 1, 1, true);
  }

  function meter(x, ratio, fromRight) {
    const width = 8;
    let filled = snapBar(ratio, width);
    const start = fromRight ? x + width - filled : x;
    for (let i = 0; i < filled; i++) {
      put(start + i, 0, 1, true);
      put(start + i, 1, 1, true);
    }
  }

  function drawBorder() {
    for (let y = 2; y < H; y++) {
      put(0, y, 1, true);
      put(1, y, 1, true);
      put(W - 2, y, 1, true);
      put(W - 1, y, 1, true);
    }
  }
}

function snapBar(ratio, width) {
  if (ratio <= 0) return 0;
  if (ratio >= 1) return width;
  return Math.max(1, Math.round(ratio * width));
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
}

function mirrorPose(pose, side) {
  const width = FIST[pose.k][0].length;
  if (side === "R") return { x: W - pose.x - width, y: pose.y, k: pose.k };
  return { x: pose.x, y: pose.y, k: pose.k };
}

function flyPose(snap, pose) {
  const mirrored = pose.k ? mirrorPose(pose, snap.opp.side || "L") : { x: pose.x, y: pose.y, k: "l" };
  const ducked = snap.you.action === "duck" && snap.you.actionFrame <= IFRAME && snap.opp.high;
  return { x: mirrored.x, y: mirrored.y - (ducked ? 5 : 0), k: mirrored.k || pose.k };
}

function displayWidth(text) {
  let width = 0;
  for (const ch of text) width += ch.codePointAt(0) > 255 ? 2 : 1;
  return width;
}

function clipDisplay(text, max) {
  let used = 0;
  let out = "";
  for (const ch of text) {
    const width = ch.codePointAt(0) > 255 ? 2 : 1;
    if (used + width > max) break;
    out += ch;
    used += width;
  }
  return out;
}

function spread(left, mid, right, cols) {
  const width = Math.max(8, cols - 1);
  const parts = [clipDisplay(left, width), clipDisplay(mid, width), clipDisplay(right, width)];
  const used = parts.reduce(function (sum, part) {
    return sum + displayWidth(part);
  }, 0);
  if (used >= width) return clipDisplay(parts.join(" "), width);
  const gap = width - used;
  const leftGap = Math.floor(gap / 2);
  return parts[0] + " ".repeat(leftGap) + parts[1] + " ".repeat(gap - leftGap) + parts[2];
}

function formatTime(time) {
  const seconds = Math.max(0, Math.ceil(time - 1e-6));
  const minute = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minute + ":" + String(rest).padStart(2, "0");
}

function ink(text) {
  return "\x1b[38;2;255;255;255m\x1b[48;2;0;0;0m" + text + "\x1b[0m";
}

function render(snap, cols, rows) {
  cols = cols || 80;
  rows = rows || 24;
  if (cols < 78 || rows < 24) {
    return "\x1b[H" + ink("窗口太小，请拉到 80×24 以上，再运行 node boxing.js") + "\x1b[48;2;0;0;0m\x1b[K\x1b[J";
  }
  const buf = paint(snap);
  const room = Math.max(0, cols - 1 - W * 2);
  const pad = Math.floor(room / 2);
  const padEven = pad - (pad % 2);
  const top = statusLine(snap, cols);
  const bottom = bottomLine(snap, cols);
  const lines = [ink(top)];
  const margin = "\x1b[48;2;0;0;0m" + " ".repeat(padEven);
  for (let y = 0; y < H; y++) lines.push(margin + rowAnsi(buf, y));
  lines.push(ink(bottom));
  return "\x1b[H" + lines.map(function (line) {
    return line + "\x1b[48;2;0;0;0m\x1b[K";
  }).join("\n") + "\x1b[48;2;0;0;0m\x1b[J";
}

function statusLine(snap, cols) {
  if (snap.mode === "title") return spread("拳王", "", "回车开始", cols);
  if (snap.mode === "pause") return spread("拳王", "暂停", "回车继续", cols);
  if (snap.mode === "over") {
    const label = snap.result === "win" ? "你成为拳王" : snap.result === "lose" ? "被击倒了" : "平局";
    const detail = snap.result === "win" ? "命中 " + snap.landed : "";
    return spread(label, detail, "回车再来", cols);
  }
  const right = snap.message || (snap.you.stars >= 2 ? "星星拳" : "王");
  return spread("你", formatTime(snap.timeLeft), right, cols);
}

function bottomLine(snap, cols) {
  const controls = "A/D 闪避   S 下潜   J/K 出拳   L 格挡   P 暂停   Q 退出";
  if (snap.mode === "pause") return clipDisplay("暂停中，按 P 或回车继续", Math.max(8, cols - 1));
  if (snap.tip) return clipDisplay(snap.tip, Math.max(8, cols - 1));
  return clipDisplay(controls, Math.max(8, cols - 1));
}

function rowAnsi(buf, y) {
  let out = "";
  let x = 0;
  while (x < W) {
    const on = buf[y * W + x];
    let next = x + 1;
    while (next < W && buf[y * W + next] === on) next += 1;
    const paint = on ? "\x1b[48;2;255;255;255m" : "\x1b[48;2;0;0;0m";
    out += paint + " ".repeat((next - x) * 2);
    x = next;
  }
  return out + "\x1b[0m";
}

function runTerminal() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.log("请在终端里运行：");
    console.log("  node boxing.js");
    process.exit(1);
  }

  const game = createGame({ seed: Date.now() % 2147483646 });
  const held = new Map();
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

  function hold(name, event) {
    if (event === "release") {
      held.delete(name);
      return;
    }
    held.set(name, Date.now() + 700);
  }

  function isDown(name) {
    const until = held.get(name);
    if (!until) return false;
    if (Date.now() > until) {
      held.delete(name);
      return false;
    }
    return true;
  }

  function edge(name, event) {
    if (event === "release") {
      hold(name, "release");
      return "release";
    }
    if (event === "repeat" || isDown(name)) {
      hold(name, "repeat");
      return "repeat";
    }
    hold(name, "press");
    return "press";
  }

  function onControl(name, event) {
    if (event !== "release" && ((name === "q" && event === "press") || name === "escape")) return quit();
    if (name === "c" && event === "press") return;
    const kind = edge(name, event);
    if (name === "block") {
      if (kind === "release") game.release("block");
      else game.setHeld({ block: true });
      if (kind === "press") game.press("block");
      return;
    }
    if (kind !== "press") return;
    if (name === "pause") return game.press("pause");
    if (name === "start") return game.press("start");
    if (name === "left" || name === "right" || name === "down" || name === "punchL" || name === "punchR") {
      game.press(name);
    }
  }

  function eventOf(body) {
    const parts = body ? body.split(";") : [];
    const mod = (parts[1] || "1").split(":");
    const fromMod = mod.length > 1 ? parseInt(mod[1], 10) : 1;
    const fromPart = parts.length > 2 ? parseInt(parts[2], 10) : fromMod;
    if (fromPart === 3) return "release";
    if (fromPart === 2) return "repeat";
    return "press";
  }

  function keyName(code) {
    if (code === 13 || code === 32) return "start";
    if (code === 27) return "escape";
    if (code >= 65 && code <= 90) return bind(String.fromCharCode(code + 32));
    if (code >= 97 && code <= 122) return bind(String.fromCharCode(code));
    return "";
  }

  function bind(name) {
    if (name === "a" || name === "left") return "left";
    if (name === "d" || name === "right") return "right";
    if (name === "s" || name === "down") return "down";
    if (name === "w" || name === "up" || name === "l") return "block";
    if (name === "j") return "punchL";
    if (name === "k") return "punchR";
    if (name === "p") return "pause";
    if (name === "q") return "q";
    if (name === "return" || name === "space") return "start";
    if (name === "escape") return "escape";
    return "";
  }

  function emitCSI(body, final) {
    if (body.charAt(0) === "?") return;
    if (final === "A" || final === "B" || final === "C" || final === "D") {
      const arrow = { A: "up", B: "down", C: "right", D: "left" }[final];
      onControl(bind(arrow), eventOf(body));
      return;
    }
    if (final !== "u" && final !== "~") return;
    const code = parseInt((body.split(";")[0] || "").split(":")[0], 10);
    const name = keyName(code);
    if (name) onControl(name, eventOf(body));
  }

  function feed(text) {
    buf += text;
    while (buf.length) {
      if (buf.charCodeAt(0) !== 27) {
        const ch = buf[0];
        buf = buf.slice(1);
        pendingEsc = 0;
        if (ch === "\x03") return quit();
        if (ch === " " || ch === "\r" || ch === "\n") onControl("start", "press");
        else if (ch >= "a" && ch <= "z") onControl(bind(ch), "press");
        else if (ch >= "A" && ch <= "Z") onControl(bind(ch.toLowerCase()), "press");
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
        if (arrow) onControl(bind(arrow), "press");
        continue;
      }
      buf = buf.slice(1);
      pendingEsc = 0;
    }
  }

  let last = Date.now();
  function frame() {
    const now = Date.now();
    const dt = Math.min(50, Math.max(16, now - last));
    last = now;
    if (pendingEsc && now - pendingEsc > 40 && buf === "\x1b") {
      buf = "";
      pendingEsc = 0;
      onControl("escape", "press");
    }
    game.setHeld({ block: isDown("block") });
    game.update(dt);
    const cols = process.stdout.columns || 80;
    const rows = process.stdout.rows || 24;
    process.stdout.write(render(game.snapshot(), cols, rows));
    timer = setTimeout(frame, 33);
  }

  process.stdin.setRawMode(true);
  process.stdin.setEncoding("utf8");
  process.stdin.resume();
  process.stdout.write("\x1b[?1049h\x1b[48;2;0;0;0m\x1b[2J\x1b[H\x1b[?25l\x1b]0;拳王\x07\x1b[=15u");
  process.stdin.on("data", feed);
  process.on("SIGINT", quit);
  process.on("SIGTERM", quit);
  process.on("exit", restore);
  process.stdout.on("error", quit);
  process.stdout.on("resize", function () {
    process.stdout.write(render(game.snapshot(), process.stdout.columns || 80, process.stdout.rows || 24));
  });
  frame();
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function fight(options) {
  const game = createGame(Object.assign({ intro: 0, idle: 2, gap: 18, seed: 1 }, options || {}));
  game.press("start");
  return game;
}

function wait(game, pred) {
  for (let i = 0; i < 500; i++) {
    const snap = game.snapshot();
    if (pred(snap)) return snap;
    game.step();
  }
  const snap = game.snapshot();
  throw new Error(
    "等待超时 " +
      JSON.stringify({
        mode: snap.mode,
        state: snap.opp.state,
        elapsed: snap.opp.elapsed,
        attack: snap.opp.attack,
        action: snap.you.action,
        you: snap.you.hp,
        opp: snap.opp.hp
      })
  );
}

function defend(game) {
  const before = game.snapshot().you.hp;
  const seen = wait(game, function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.wind + snap.opp.hold - 4;
  });
  if (seen.opp.attack === "upper") game.press("down");
  else if (seen.opp.attack.endsWith("L")) game.press("right");
  else game.press("left");
  return wait(game, function (snap) {
    return snap.opp.state === "dizzy" || snap.you.hp < before || snap.mode === "over";
  });
}

function punish(game) {
  const before = game.snapshot().opp.hp;
  defend(game);
  assert(game.snapshot().you.action === "idle" || game.snapshot().opp.state === "dizzy", "躲开后应该有出拳空当");
  game.press("punchL");
  return wait(game, function (snap) {
    return snap.opp.hp < before || snap.opp.state === "down" || snap.mode === "over";
  });
}

function runTests() {
  const early = fight({ attacks: ["straightL"], youHp: 30 });
  wait(early, function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === 1;
  });
  early.press("right");
  const earlyEnd = wait(early, function (snap) {
    return snap.opp.state === "recover" || snap.opp.state === "dizzy" || snap.you.hp < 30;
  });
  assert(earlyEnd.you.hp < 30, "直拳刚抬起来就闪，应该被打中");

  const late = fight({ attacks: ["straightL"], youHp: 30 });
  const slipped = defend(late);
  assert(slipped.you.hp === 30, "看准再闪，直拳应该落空");
  assert(slipped.opp.state === "dizzy", "闪过之后对方应该愣住");

  const duck = fight({ attacks: ["straightL"], youHp: 30 });
  wait(duck, function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.wind + snap.opp.hold - 4;
  });
  duck.press("down");
  const ducked = wait(duck, function (snap) {
    return snap.opp.state === "dizzy" || snap.you.hp < 30;
  });
  assert(ducked.you.hp === 30 && ducked.opp.state === "dizzy", "下潜应该躲开直拳");

  const hook = fight({ attacks: ["hookL"], youHp: 30 });
  wait(hook, function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.wind + snap.opp.hold - 4;
  });
  hook.press("down");
  const hooked = wait(hook, function (snap) {
    return snap.you.hp < 30 || snap.opp.state === "recover" || snap.opp.state === "dizzy";
  });
  assert(hooked.you.hp < 30, "下潜躲不开勾拳");

  const upper = fight({ attacks: ["upper"], youHp: 30 });
  wait(upper, function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.wind + snap.opp.hold - 4;
  });
  upper.press("right");
  const upHit = wait(upper, function (snap) {
    return snap.you.hp < 30 || snap.opp.state === "dizzy";
  });
  assert(upHit.you.hp < 30, "左右闪躲不开上勾");

  const blocked = fight({ attacks: ["straightL"], youHp: 30 });
  blocked.press("block");
  const afterBlock = wait(blocked, function (snap) {
    return snap.you.hp < 30;
  });
  assert(afterBlock.you.hp === 28, "格挡只掉 2 点，实际 " + afterBlock.you.hp);

  const counter = fight({ attacks: ["straightL"], oppHp: 80, youHp: 40 });
  punish(counter);
  assert(counter.snapshot().you.stars === 1, "第一次反击攒一颗星");
  punish(counter);
  assert(counter.snapshot().you.stars === 2, "第二次反击攒满星");
  const beforeStar = counter.snapshot().opp.hp;
  punish(counter);
  const starDrop = beforeStar - counter.snapshot().opp.hp;
  assert(starDrop >= STAR_DMG, "星星拳伤害不够：" + starDrop);
  assert(counter.snapshot().you.stars === 0, "星星拳打出后星星清零");

  const win = fight({ attacks: ["straightL"], oppHp: 11, oppLives: 1, youHp: 40 });
  punish(win);
  for (let i = 0; i < 80; i++) win.step();
  assert(win.snapshot().mode === "over" && win.snapshot().result === "win", "打空体力应该获胜");

  const lose = fight({ attacks: ["straightL"], youHp: 8, youLives: 1, idle: 1 });
  wait(lose, function (snap) {
    return snap.mode === "over";
  });
  assert(lose.snapshot().result === "lose", "不防御会被击倒");

  const clock = createGame({ intro: 0, idle: 999, time: 0.2, youHp: 20, oppHp: 10, seed: 1 });
  clock.press("start");
  for (let i = 0; i < 20; i++) clock.step();
  assert(clock.snapshot().result === "win", "时间到体力多的一方获胜");

  const title = createGame({ seed: 1 });
  const view = render(title.snapshot(), 100, 30);
  assert(view.indexOf("拳王") >= 0, "标题里应该有拳王");
  assert(view.indexOf("\x1b[48;2;255;255;255m") >= 0, "画面应该是白色方块");
  const pixels = paint(title.snapshot());
  let on = 0;
  for (let i = 0; i < pixels.length; i++) if (pixels[i]) on += 1;
  assert(on > 40, "标题画面太空");

  const champ = createGame({ seed: 1 });
  champ.press("start");
  let won = false;
  for (let i = 0; i < 7000; i++) {
    const snap = champ.snapshot();
    if (snap.mode === "over") {
      won = snap.result === "win";
      break;
    }
    if (snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.wind + snap.opp.hold - 4) {
      if (snap.opp.attack === "upper") champ.press("down");
      else if (snap.opp.attack.endsWith("L")) champ.press("right");
      else champ.press("left");
    } else if (snap.opp.state === "dizzy" && snap.you.action === "idle") {
      champ.press(snap.you.stars >= 2 ? "punchR" : "punchL");
    }
    champ.step();
  }
  assert(won, "会闪会反击的打法应该能当上拳王，结果 " + champ.snapshot().result);

  console.log("ok");
}

function rgbOf(buf, scale) {
  const width = W * scale;
  const height = H * scale;
  const rgb = Buffer.alloc(width * height * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const on = buf[y * W + x] ? 255 : 0;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const index = ((y * scale + sy) * width + (x * scale + sx)) * 3;
          rgb[index] = on;
          rgb[index + 1] = on;
          rgb[index + 2] = on;
        }
      }
    }
  }
  return { width: width, height: height, rgb: rgb };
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

function runShots() {
  const os = require("os");
  const path = require("path");
  const scale = 4;
  const gap = 6;
  const frames = [];

  function push(game) {
    frames.push(paint(game.snapshot()));
  }

  const title = createGame({ seed: 1 });
  for (let i = 0; i < 6; i++) title.step();
  push(title);

  const idle = fight({ idle: 80, attacks: ["straightL"] });
  for (let i = 0; i < 4; i++) idle.step();
  push(idle);

  function reach(attacks, pred) {
    const game = fight({ attacks: attacks, idle: 1, gap: 30 });
    wait(game, pred);
    return game;
  }

  push(reach(["straightL"], function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.wind;
  }));
  push(reach(["straightL"], function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.tell - 1;
  }));
  push(reach(["straightL"], function (snap) {
    return snap.opp.state === "active";
  }));
  push(reach(["hookL"], function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.wind + 2;
  }));
  push(reach(["hookL"], function (snap) {
    return snap.opp.state === "active";
  }));
  push(reach(["upper"], function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.wind + 2;
  }));
  push(reach(["upper"], function (snap) {
    return snap.opp.state === "active";
  }));

  const punching = fight({ idle: 80, attacks: ["straightL"] });
  punching.press("punchL");
  for (let i = 0; i < 5; i++) punching.step();
  push(punching);

  const guarding = fight({ attacks: ["straightL"], idle: 1 });
  guarding.press("block");
  wait(guarding, function (snap) {
    return snap.opp.state === "active";
  });
  push(guarding);

  const moving = reach(["straightL"], function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.wind + snap.opp.hold - 4;
  });
  moving.press("right");
  moving.step();
  push(moving);

  const ducking = reach(["straightL"], function (snap) {
    return snap.opp.state === "tell" && snap.opp.elapsed === snap.opp.tell - 1;
  });
  ducking.press("down");
  wait(ducking, function (snap) {
    return snap.opp.state === "dizzy" || snap.you.action === "duck";
  });
  push(ducking);

  const down = fight({ attacks: ["straightL"], oppHp: 11, oppLives: 1, youHp: 40 });
  punish(down);
  for (let i = 0; i < 6; i++) down.step();
  push(down);
  for (let i = 0; i < 80; i++) down.step();
  push(down);

  const cellH = H * scale;
  const width = W * scale;
  const height = frames.length * cellH + (frames.length - 1) * gap;
  const sheet = Buffer.alloc(width * height * 3);
  frames.forEach(function (buf, index) {
    const image = rgbOf(buf, scale);
    const y0 = index * (cellH + gap);
    for (let y = 0; y < image.height; y++) {
      image.rgb.copy(sheet, ((y0 + y) * width) * 3, y * width * 3, (y + 1) * width * 3);
    }
  });
  const file = path.join(os.tmpdir(), "boxing-sheet.png");
  writePNG(file, width, height, sheet);
  console.log(file);
}

module.exports = { createGame, render, paint };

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
