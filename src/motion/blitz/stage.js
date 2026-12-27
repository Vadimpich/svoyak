import * as T from "three";
import { machine } from "./machine.js";
import { startingReels, spinBoundary, stopRate } from "./slots.js";
import { makeStreakBadge } from "./badge.js";
import { makeTransition } from "./transition.js";
import { board } from "./board.js";
import { reactions, record } from "./events.js";
import { podium, surprise } from "./specials.js";

import {
  smooth,
  PI,
  ice,
  lime,
  gold,
  pink,
  red,
  destroyTree,
  group,
} from "./graphics.js";

// All public game decisions (including slot payouts) come from the room snapshot.
function slot(e) {
  const stake = e.amount || 0;
  if (e.stage === "offer") return { stake };
  const win = e.outcome === "win";
  return {
    stake,
    result: {
      from: startingReels,
      reels: win ? [0, 0, 0] : [0, 1, 2],
      row: win ? 0 : 4,
      label: win ? "Джекпот!" : "Проигрыш",
      delta: e.delta,
    },
  };
}

export function createQuizStage(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(0x1c1348);
  renderer.autoClear = false;
  const scene = new T.Scene(),
    overlay = new T.Scene();
  const camera = new T.PerspectiveCamera(42, 16 / 9, 1, 7000);
  const hudCamera = new T.OrthographicCamera(-800, 800, 450, -450, 0.1, 1000);
  hudCamera.position.z = 510;
  const distance = 450 / Math.tan((21 * PI) / 180);
  scene.add(new T.HemisphereLight(0xfffaff, 0x8855ff, 1.7));
  for (const [x, y, z, col, str] of [
    [-550, 680, 600, 0xfff5e1, 2.4],
    [600, 100, -300, 0x69caff, 3.8],
    [-550, -300, -160, 0xff53cc, 2.6],
  ]) {
    const light = new T.DirectionalLight(col, str);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const transition = makeTransition(renderer, overlay);
  const players = [];
  let mode,
    data,
    grid,
    gridKey,
    gridRoot,
    podiumRoot,
    final,
    slots,
    cat,
    vinyl,
    effect,
    badge;
  function draw() {
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(overlay, hudCamera);
  }
  function cue(next, options, continuous) {
    if (continuous) draw();
    transition.start(
      next,
      { correct: lime, wrong: red, final: gold, buzz: pink }[next] || ice,
      continuous,
    );
    mode = next;
    data = options;
    players.splice(0, players.length, ...options.players);
    const p = players[data.player];
    if (mode === "casino") {
      slots ??= machine(scene, overlay);
      data.slot = slot(data.event);
      data.name = p.name;
      data.scores = players.map((p) => p.score);
      if (data.slot.result) {
        data.slot.result.after = p.score;
        data.scores[data.player] -= data.event.delta;
      }
      slots.prepare();
    } else if (mode === "cat") cat ??= surprise(scene);
    else if (mode === "music") {
      vinyl ??= record(scene);
      vinyl.setAnalyser(data.analyser);
    } else if (mode === "final") {
      if (podiumRoot) destroyTree(podiumRoot);
      podiumRoot = group(scene);
      final = podium(podiumRoot, players);
      final.prepare(data);
    } else if (mode === "intro" || mode === "question") {
      const key = JSON.stringify([data.topics, data.values]);
      if (key !== gridKey) {
        grid?.dispose();
        if (gridRoot) destroyTree(gridRoot);
        gridRoot = group(scene);
        grid = board(gridRoot, data.topics, data.values);
        gridKey = key;
      }
      grid.prepare(data);
    } else {
      effect ??= reactions(scene, players);
      effect.prepare(mode, data);
      if (data.milestone) {
        badge ??= makeStreakBadge(scene);
        badge.prepare(data, p);
      }
    }
  }
  function render(elapsed) {
    let t = elapsed;
    if (mode === "intro") t = 1 + elapsed * 1.35;
    if (mode === "question") t *= 1.35;
    if (mode === "wrong") t *= 1.65;
    const travel = mode === "intro" ? 1 - smooth(t, 0.06, 1.66) : 0;
    const shake = mode === "wrong" ? 1 - smooth(t, 0.02, 0.56) : 0;
    const hit = mode === "buzz" ? Math.sin(PI * smooth(t, 0.16, 0.47)) : 0;
    camera.position.set(
      13 * shake * Math.sin(74 * t) + travel * 111 * Math.sin(3 * t),
      shake * 7 * Math.cos(95 * t) + travel * 93 * Math.cos(3 * t),
      distance + travel * 1560 - hit * 52,
    );
    camera.rotation.z =
      travel * (-0.31 + 0.46 * Math.sin(t * 2.85)) +
      0.017 * shake * Math.sin(46 * t);
    grid?.update(mode, t);
    effect?.update(data.milestone ? "badge" : mode, t);
    badge?.update(mode, t, data);
    vinyl?.update(mode, t);
    const stage = data.event?.stage;
    cat?.(
      mode,
      stage === "offer"
        ? Math.min(t, 0.42) + 0.04 * Math.sin(t * 3)
        : stage === "opening"
          ? t + 0.4
          : t + 2.4,
    );
    final?.update(mode, t);
    const spinTime =
      stage === "spinning"
        ? Math.min(1, t / 3) * spinBoundary
        : stage === "result"
          ? spinBoundary + t * stopRate
          : 0;
    slots?.update(mode, spinTime, data, t);
    transition.update(elapsed);
    draw();
  }
  return {
    cue,
    render,
    resize(width) {
      renderer.setSize(width, (width * 9) / 16, false);
    },
    dispose() {
      grid?.dispose();
      slots?.dispose();
      transition.dispose();
      vinyl?.setAnalyser(null);
      destroyTree(scene);
      destroyTree(overlay);
      renderer.dispose();
    },
  };
}
