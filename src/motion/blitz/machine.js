import * as T from "three";
import {
  group,
  panel,
  mesh,
  metal,
  grad,
  circle,
  rect,
  line,
  type,
  PI,
  TAU,
  repaint,
  smooth,
  pop,
  lime,
  gold,
  ice,
  random,
} from "./graphics.js";
import { createReels, glyph } from "./reels.js";
import { fmt, net, reveal, finish, startingReels } from "./slots.js";

function marquee(c, w, h) {
  const brass = grad(
    c,
    [0, 0],
    [0, h],
    ["#fff2a1", "#ef8b31", "#ffed95", "#d4771a", "#ffdf7b"],
  );
  rect(c, 8, 17, 784, 532, 68, "#431352", "#251142", 6);
  rect(c, 7, 5, 786, 532, 66, brass, "#ffb457", 2);
  rect(
    c,
    16,
    13,
    768,
    515,
    60,
    grad(
      c,
      [0, 0],
      [0, h],
      ["#ff5072", "#a3004b", "#610d4a", "#d72153", "#66093e"],
    ),
    "#8e2341",
    4,
  );
  rect(
    c,
    32,
    28,
    736,
    488,
    49,
    grad(c, [0, 0], [0, h], ["#8e0b48", "#3b1145", "#2a164d", "#281345"]),
    "#fb9073",
    3,
  );
  rect(c, 47, 105, 706, 254, 31, brass, "#401133", 7);
  rect(c, 55, 113, 690, 238, 24, "#1d1036", "#8c3917", 3);
  // Lighted sign above the mechanical reels.
  for (const s of [-1, 1]) {
    glyph(c, 2, 400 + s * 233, 68, 45);
    for (let i = 0; i < 3; i++)
      line(
        c,
        400 + s * 271,
        56 + i * 11,
        400 + s * (325 - i * 10),
        56 + i * 11,
        "#ffb73a",
        4,
      );
  }
  c.save();
  c.translate(400, 69);
  c.transform(1, 0, -0.12, 1, 0, 0);
  c.shadowColor = "#ff5220";
  c.shadowBlur = 22;
  type(c, "КАЗИНО", 0, 4, 54, "#b52e16", 372, 900, "Title", "center", 3);
  c.shadowBlur = 0;
  type(
    c,
    "КАЗИНО",
    0,
    0,
    54,
    grad(c, [0, -22], [0, 20], ["#fffde4", "#ffe98f", "#ffb22e"]),
    372,
    900,
    "Title",
    "center",
    3,
  );
  c.restore();
  rect(c, 48, 367, 704, 53, 18, "#130d30", "#5f3659", 2);
}
function face(c) {
  for (const s of [-1, 1]) {
    c.save();
    c.translate(400 + 346 * s, 232);
    c.scale(-s, 1);
    c.beginPath();
    c.moveTo(-16, -19);
    c.lineTo(18, 0);
    c.lineTo(-16, 19);
    c.closePath();
    c.strokeStyle = "#883919";
    c.lineWidth = 5;
    c.stroke();
    c.fillStyle = "#ffdd52";
    c.fill();
    c.restore();
  }
  for (const x of [174, 400, 626]) {
    rect(c, x - 108, 119, 216, 226, 11, null, "#411738", 4);
  }
}
function lights(root) {
  const bulbs = [];
  for (const x of [24, 776])
    for (let i = 0; i < 12; i++) bulbs.push([x, 72 + 36 * i]);
  for (const y of [21, 519])
    for (let i = 0; i < 18; i++) bulbs.push([78 + i * 38, y]);
  return [0, 1, 2].map((n) => {
    const p = panel(
      root,
      800,
      550,
      (c) => {
        c.shadowColor = "#ffba46";
        c.shadowBlur = 14;
        bulbs.forEach(([x, y], i) => {
          if (i % 3 !== n) return;
          circle(c, x, y, 6.1, "#ffb52e");
          circle(c, x, y, 4.6, "#fffdda");
        });
      },
      -236,
      29,
      6,
      1,
    );
    p.renderOrder = -15;
    return p;
  });
}
function lever(root) {
  const base = group(root, 175, -38, -34);
  const stem = group(base);
  const silver = metal("#f7b685", 0.27, 0.41);
  const handle = mesh(
    stem,
    new T.CylinderGeometry(11, 14, 146, 32),
    silver,
    30,
    76,
  );
  const knob = mesh(
    stem,
    new T.SphereGeometry(36, 36, 24),
    metal("#ff1642", 0.16, 0.22),
    30,
    151,
    1,
  );
  const shine = mesh(
    stem,
    new T.SphereGeometry(8, 16, 12),
    new T.MeshBasicMaterial({ color: "#fff7ed" }),
    19,
    165,
    32,
  );
  const joint = mesh(
    base,
    new T.CylinderGeometry(43, 43, 104, 40),
    metal("#cf7131", 0.31, 0.53),
  );
  joint.rotation.z = PI / 2;
  const center = mesh(base, new T.CylinderGeometry(30, 30, 112, 40), silver);
  center.rotation.z = PI / 2;
  return (t) => {
    stem.rotation.x = 2.06 * (smooth(t, 0, 0.24) - smooth(t, 0.24, 0.68));
  };
}
function shower(root) {
  const rand = random(991),
    coin = group(root, -236, 42, 10);
  const count = 38,
    geo = new T.CylinderGeometry(16, 16, 5, 22);
  const m = new T.InstancedMesh(geo, metal("#ffb413", 0.25, 0.25), count);
  m.material.emissive.set("#cc6800");
  m.material.emissiveIntensity = 0.32;
  const obj = new T.Object3D();
  m.frustumCulled = false;
  coin.add(m);
  const data = Array.from({ length: count }, () => [
    rand(),
    rand(),
    rand(),
    rand(),
  ]);
  return (age, rank) => {
    coin.visible = age >= 0 && age < 1.78 && rank <= 2;
    if (!coin.visible) return;
    m.count = [38, 27, 15][rank];
    data.forEach(([a, b, c, d], i) => {
      const t = age - a * 0.29;
      obj.position.set(
        (i % 2 ? -1 : 1) * (285 + t * (160 + b * 328)),
        (762 + 586 * c) * t - 1030 * t * t,
        8 + 25 * d,
      );
      obj.rotation.set(2.5 * d + 8 * t, 10 * b + 7 * t, 9 * t);
      obj.scale.setScalar(
        t < 0 ? 0 : (0.52 + 0.58 * d) * (1 - smooth(t, 0.95, 1.55)),
      );
      obj.updateMatrix();
      m.setMatrixAt(i, obj.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  };
}
export function machine(scene, overlay) {
  const root = group(overlay);
  root.visible = false;
  const lights3d = new T.HemisphereLight(0xfffaf3, 0x9861a6, 1.85);
  const key = new T.DirectionalLight(0xffecbd, 2.4);
  key.position.set(-4, 7, 6);
  root.add(lights3d, key);
  const pull = lever(root),
    coins = shower(root);
  const cabinet = panel(root, 800, 552, marquee, -236, 28, -108);
  cabinet.renderOrder = -19;
  const reels = createReels(root);
  const mask = panel(root, 800, 552, face, -236, 28, 4);
  mask.renderOrder = -16;
  const bulbs = lights(root);
  const pay = panel(root, 408, 531, () => {}, 474, 30);
  pay.renderOrder = -10;
  const control = panel(root, 800, 95, () => {}, -236, 304 - 424 - 47.5);
  control.renderOrder = -10;
  const banner = panel(root, 694, 55, () => {}, -236, 304 - 393);
  banner.renderOrder = -10;
  const flash = panel(
    root,
    710,
    259,
    (c, w, h) => rect(c, 8, 8, w - 16, h - 16, 25, null, "#fffcae", 8),
    -236,
    72,
    8,
  );
  flash.renderOrder = -8;
  let prev = "";
  function prepare() {
    prev = "";
  }
  function update(mode, t, data, time) {
    root.visible = mode === "casino";
    if (!root.visible) return;
    const result = data.slot?.result,
      initial = data.scores?.[data.player] ?? 0,
      stake = data.slot?.stake ?? 100;
    const settled = !!result && t >= reveal,
      locked = !!result && t < finish;
    const balance = settled ? result.after : initial;
    reels.update(t, result, data.slot?.reels || startingReels);
    pull(result ? t : 1);
    coins(settled && !data.reducedMotion ? t - reveal : -1, result?.row);
    bulbs.forEach((p, i) => {
      p.material.opacity =
        0.6 + 0.4 * Math.sin(time * (locked ? 19 : 5.7) - (i * TAU) / 3);
    });
    flash.material.opacity =
      settled && result.delta > 0
        ? 0.97 *
          (1 - smooth(t - reveal, 0.26, 0.87)) *
          (0.62 + 0.38 * Math.cos((t - reveal) * 18))
        : 0;
    const state = [locked, settled, stake, balance].join("/");
    if (state !== prev) {
      prev = state;
      repaint(pay, (c, w, h) => {
        rect(c, 0, 0, w, h, 34, "#352760");
        type(c, data.name, w / 2, 87, 38, gold, w - 36, 850);
        type(c, "Счёт  " + fmt(balance), w / 2, 147, 32, "#fff", w - 36, 750);
        type(
          c,
          "Шанс выигрыша",
          w / 2,
          248,
          27,
          "#c5bde6",
          w - 36,
          650,
          "Text",
        );
        type(c, "2%", w / 2, 322, 68, gold, w - 36, 900);
        type(c, "Выплата ×10", w / 2, 427, 34, "#fff", w - 36, 800);
        type(
          c,
          "Включая ставку",
          w / 2,
          471,
          24,
          "#c5bde6",
          w - 36,
          650,
          "Text",
        );
      });
      repaint(control, (c, w, h) =>
        type(
          c,
          stake ? "Ставка  " + fmt(stake) : "Ожидаем ставку",
          w / 2,
          h / 2 - 5,
          34,
          gold,
          w - 120,
          800,
        ),
      );
      repaint(banner, (c, w, h) => {
        if (settled) {
          type(
            c,
            result.row === 0 ? "Джекпот!" : result.label,
            16,
            h / 2 + 1,
            24,
            "#fff",
            254,
            750,
            "Text",
            "left",
          );
          type(
            c,
            net(result.delta),
            w / 2,
            h / 2 + 1,
            28,
            result.delta > 0 ? lime : "#ff7a91",
            166,
            850,
          );
          type(
            c,
            "Итого  " + fmt(result.after),
            w - 16,
            h / 2 + 1,
            23,
            "#fff",
            235,
            650,
            "Text",
            "right",
          );
        } else {
          const str = locked
            ? "Барабаны крутятся…"
            : "Выберите ставку на телефоне";
          type(
            c,
            str,
            w / 2,
            h / 2 + 1,
            23,
            locked ? gold : "#ffeed4",
            w - 25,
            680,
            "Text",
          );
        }
      });
    }
    banner.scale.setScalar(
      settled ? 0.91 + 0.09 * pop(t, reveal, reveal + 0.25) : 1,
    );
  }
  return { prepare, update, dispose: reels.dispose };
}
