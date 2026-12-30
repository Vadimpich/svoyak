import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { finish } from "./machine.js";
import {
  PI,
  TAU,
  basic,
  clamp,
  smooth,
  mix,
  group,
  mesh,
  paint,
  destroyTree,
  bolt,
} from "./graphics.js";

// Clockwise from the single green pocket. Positive Y rotation turns the
// selected pocket towards the viewer on the +Z side of the wheel.
export const pockets = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
const step = TAU / pockets.length;
const faceColor = (i) => (i === 0 ? "#00b780" : i % 2 ? "#ed1842" : "#1c1331");

function enamel(ctx, w) {
  ctx.translate(w / 2, w / 2);
  ctx.scale(w / 500, w / 500);
  ctx.font = "900 25px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < 37; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 251, PI / 2 - step / 2, PI / 2 + step / 2);
    ctx.fillStyle = faceColor(i);
    ctx.fill();
    ctx.strokeStyle = "#ffcc64";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#fff7de";
    ctx.fillText(String(pockets[i]), 0, 224, 31);
    ctx.rotate(step);
  }
  const shade = ctx.createRadialGradient(0, 0, 131, 0, 0, 249);
  for (const [x, c] of [
    [0, "#090024bd"],
    [0.28, "#09002400"],
    [0.55, "#09002466"],
    [0.61, "#ffffff15"],
    [0.88, "#ffffff00"],
    [1, "#39022266"],
  ])
    shade.addColorStop(x, c);
  ctx.fillStyle = shade;
  ctx.fillRect(-250, -250, 500, 500);
}

export function createWheel(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene(),
    rot = group(scene),
    camera = new T.PerspectiveCamera(33, 1, 1, 4000);
  const brass = finish("#ffb537", 0.96),
    gold = finish("#ffda61", 1),
    wine = finish("#800c38"),
    ruby = finish("#d91546", 0.12),
    red = finish("#ff2548"),
    ink = finish("#15102e"),
    plum = finish("#41205a", 0.16),
    chrome = finish("#d3e2ff", 1);
  const ivory = basic("#fff7cd"),
    bright = basic("#fffca1");
  const lathe = (parent, material, points) =>
    mesh(
      parent,
      new T.LatheGeometry(
        points.map(([r, y]) => new T.Vector2(r, y)),
        144,
      ),
      material,
    );
  const rim = (parent, m, r, y, t) => {
    const a = mesh(parent, new T.TorusGeometry(r, t, 12, 144), m, 0, y, 0);
    a.rotation.x = -PI / 2;
    return a;
  };
  const orb = (parent, m, r, x, y, z) =>
    mesh(parent, new T.SphereGeometry(r, 32, 20), m, x, y, z);
  function repeat(parent, m, geom, count, r, y, offset = 0) {
    const copies = Array.from({ length: count }, (_, i) =>
      geom
        .clone()
        .translate(0, y, r)
        .rotateY(offset + (TAU * i) / count),
    );
    const obj = mesh(parent, mergeGeometries(copies), m);
    geom.dispose();
    copies.forEach((c) => c.dispose());
    return obj;
  }
  // Fixed cabinet, brass beading, inclined ball track and diamond deflectors.
  lathe(scene, wine, [
    [0, -69],
    [273, -69],
    [304, -65],
    [318, -46],
    [319, -17],
    [310, 6],
    [284, 10],
    [284, -40],
    [0, -40],
  ]);
  rim(scene, ink, 294, -61, 9);
  rim(scene, brass, 312, -46, 7);
  rim(scene, ruby, 305, -18, 19);
  rim(scene, gold, 318, -4, 5);
  lathe(scene, red, [
    [324, -12],
    [324, 0],
    [319, 10],
    [312, 14],
    [289, 14],
    [283, 10],
    [281, 2],
  ]);
  rim(scene, brass, 286, 13, 5);
  lathe(scene, plum, [
    [286, 13],
    [280, 10],
    [276, 0],
    [273, -3],
    [252, -10],
    [248, -14],
  ]);
  rim(scene, chrome, 275, -2, 2);
  repeat(scene, brass, new T.CylinderGeometry(8, 9, 5, 16), 48, 303, 15);
  const lamps = [];
  for (let i = 0; i < 4; i++)
    lamps.push(
      repeat(
        scene,
        ivory,
        new T.SphereGeometry(6.6, 12, 8),
        12,
        303,
        17,
        (TAU * i) / 48,
      ),
    );
  repeat(
    scene,
    gold,
    new T.OctahedronGeometry(7).scale(1.7, 0.65, 0.76),
    12,
    254,
    -6,
  );
  // Recessed pockets are bounded by solid radial frets below the number band.
  rim(rot, brass, 247, -10, 4);
  const labels = paint(500, 500, enamel, 4);
  labels.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  function band(inner, outer, y) {
    const g = new T.RingGeometry(inner, outer, 222);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++)
      g.attributes.uv.setXY(
        i,
        0.5 + pos.getX(i) / 500,
        0.5 + pos.getY(i) / 500,
      );
    mesh(rot, g, basic(0xffffff, { map: labels }), 0, y, 0).rotation.x =
      -PI / 2;
  }
  band(201, 247, -10);
  band(124, 202, -20);
  rim(rot, gold, 201, -12, 3);
  lathe(rot, brass, [
    [201, -21],
    [201, -10],
    [198, -10],
    [198, -21],
  ]);
  repeat(
    rot,
    brass,
    new RoundedBoxGeometry(3.6, 16, 70, 2, 1.7),
    37,
    165,
    -13,
    step / 2,
  );
  rim(rot, gold, 130, -9, 5);
  lathe(rot, ruby, [
    [130, -19],
    [129, -7],
    [122, 0],
    [80, 21],
    [59, 25],
    [0, 26],
  ]);
  rim(rot, wine, 103, 10, 3);
  rim(rot, brass, 99, 13, 2);
  repeat(
    rot,
    gold,
    new T.OctahedronGeometry(6).scale(0.85, 0.65, 1.35),
    12,
    114,
    5,
  );
  // The turret shares the cabinet's polished brass and cherry enamel.
  lathe(rot, brass, [
    [75, 19],
    [75, 26],
    [69, 32],
    [44, 34],
    [32, 46],
    [20, 70],
    [20, 90],
    [0, 90],
  ]);
  rim(rot, ink, 62, 33, 4);
  rim(rot, gold, 52, 36, 5);
  orb(rot, wine, 26, 0, 84, 0);
  rim(rot, gold, 26, 84, 4);
  for (let i = 0; i < 4; i++) {
    const arm = group(rot);
    arm.rotation.y = (PI * i) / 2 + 0.45;
    mesh(
      arm,
      new T.CylinderGeometry(7, 5, 66, 24),
      brass,
      0,
      84,
      52,
    ).rotation.x = PI / 2;
    orb(arm, gold, 13, 0, 84, 85);
    orb(arm, ruby, 8, 0, 94, 85);
  }
  lathe(rot, gold, [
    [19, 88],
    [25, 102],
    [22, 111],
    [0, 111],
  ]);
  const cap = paint(
    64,
    64,
    (ctx) => {
      ctx.fillStyle = "#281642";
      ctx.fillRect(0, 0, 64, 64);
      bolt(ctx, 32, 32, 42, "#ffdf55");
    },
    3,
  );
  mesh(
    rot,
    new T.CircleGeometry(19, 48),
    basic(0xffffff, { map: cap }),
    0,
    112,
    0,
  ).rotation.x = -PI / 2;
  const ball = orb(scene, finish("#fff9e2", 0.18), 12, 0, 0, 0);
  const shadow = mesh(
    scene,
    new T.CircleGeometry(14, 32),
    basic(0x140829, { transparent: true, opacity: 0.56 }),
    0,
    0,
    0,
  );
  shadow.rotation.x = -PI / 2;
  const mark = mesh(
    scene,
    new T.RingGeometry(139, 245, 18, 1, -PI / 2 - step * 0.46, step * 0.92),
    basic(0xffed80, { transparent: true, opacity: 0.26 }),
    0,
    -3,
    0,
  );
  mark.rotation.x = -PI / 2;
  const halo = rim(scene, bright, 16, -3, 1.6);
  const pointer = mesh(scene, new T.ConeGeometry(15, 27, 4), gold, 0, 24, 284);
  pointer.rotation.x = -PI / 2;
  let ratio = 0;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    ratio = w / h;
    camera.aspect = ratio;
    camera.updateProjectionMatrix();
    const scale = Math.min(2, devicePixelRatio, 1600 / w);
    renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
  }
  function render(t, n, idle = false) {
    if (!ratio) resize();
    const u = clamp(t / 7),
      target = pockets.indexOf(n ?? 0) * step;
    const end = TAU * 4 + target;
    const turn = end * (1 - (1 - u) ** 1.92);
    rot.rotation.y = turn;
    const drop = smooth(t, 4.35, 5.68);
    const capture = smooth(t, 5.45, 6.32);
    const hop = clamp((t - 5.22) / 1.1);
    const bounce = Math.abs(Math.sin(PI * 3 * hop)) * (1 - hop);
    const orbital = TAU * 8.5 * (1 - clamp(t / 6.1)) ** 1.57;
    const angle = mix(orbital, turn - end, capture) + bounce * 0.09;
    const r = mix(265, 166, drop) + bounce * 18;
    const y =
      mix(5, -8, drop) +
      bounce * 32 +
      smooth(t, 4.3, 4.95) * (1 - smooth(t, 5.04, 5.88)) * 11;
    ball.position.set(r * Math.sin(angle), y, r * Math.cos(angle));
    shadow.position.set(ball.position.x, mix(-5, -19, drop), ball.position.z);
    pointer.visible = mark.visible = halo.visible = t >= 6.75;
    halo.position.z = 166;
    for (let i = 0; i < 4; i++)
      lamps[i].material =
        idle || t >= 6.75 || Math.floor(t * 13) % 4 === i ? bright : brass;
    const lift = smooth(t, 0.2, 2.4) - smooth(t, 4.3, 6.9);
    const pitch = 0.93 + 0.4 * lift + 0.15 * smooth(t, 5.2, 7);
    const dist = Math.max(1210 / ratio, 1050 + lift * 100);
    camera.position.set(0, dist * Math.sin(pitch), dist * Math.cos(pitch) + 28);
    camera.lookAt(0, 0, 28);
    renderer.render(scene, camera);
  }
  return {
    resize,
    render,
    dispose() {
      destroyTree(scene);
      ivory.dispose();
      renderer.dispose();
    },
  };
}
