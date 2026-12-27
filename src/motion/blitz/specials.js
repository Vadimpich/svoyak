import * as T from "three";
import {
  PI,
  TAU,
  group,
  mesh,
  basic,
  metal,
  panel,
  repaint,
  type,
  avatar,
  ice,
  lime,
  gold,
  pink,
  smooth,
  pop,
  mix,
} from "./graphics.js";

function solid(parent, coords, mat, depth, bevel = 2) {
  const shape = new T.Shape(coords.map(([x, y]) => new T.Vector2(x, y)));
  return mesh(
    parent,
    new T.ExtrudeGeometry(shape, {
      depth,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
    }),
    mat,
  );
}
export function surprise(scene) {
  const root = group(scene),
    sack = group(root, 0, -72),
    cat = group(root);
  const ball = new T.SphereGeometry(1, 36, 26);
  const oval = (g, m, x, y, z, w, h, d) => {
    let b = mesh(g, ball, m, x, y, z);
    b.scale.set(w, h, d);
    return b;
  };
  const ink = metal("#282046", 0.63, 0.02),
    ear = metal("#ee669f"),
    eye = basic("#f9ffbc"),
    black = basic("#0c0921"),
    white = basic("#fff");
  oval(cat, ink, 0, -72, -40, 91, 117, 65);
  oval(cat, ink, 0, 17, 0, 124, 101, 92);
  const eyes = [],
    paws = [];
  for (const s of [-1, 1]) {
    let tip = solid(
      cat,
      [
        [-s * 31, 83],
        [-s * 98, 154],
        [-s * 105, 34],
      ],
      ink,
      49,
      10,
    );
    tip.position.z = -15;
    tip = solid(
      cat,
      [
        [-s * 48, 86],
        [-s * 92, 140],
        [-s * 93, 54],
      ],
      ear,
      3,
      4,
    );
    tip.position.z = 43;
    const pupil = group(cat, s * 50, 24, 85);
    oval(pupil, eye, 0, 0, 0, 25, 29, 12);
    oval(pupil, black, -s * 3, 0, 9, 13, 22, 6);
    oval(pupil, white, 3, 10, 14, 5, 6, 3);
    eyes.push(pupil);
    oval(cat, ear, s * 79, -7, 74, 15, 7, 5);
    for (let i = 0; i < 3; i++) {
      const hair = mesh(
        cat,
        new T.CylinderGeometry(1.7, 1.3, 70, 6),
        white,
        s * 117,
        -12 - 12 * i,
        72,
      );
      hair.rotation.z = PI / 2 + s * (i - 1) * 0.19;
    }
    const smile = mesh(
      cat,
      new T.TorusGeometry(10, 2.1, 7, 22, PI),
      white,
      s * 10,
      -17,
      93,
    );
    smile.rotation.z = PI;
    paws.push(oval(root, ink, s * 76, -8, 122, 29, 26, 26));
  }
  solid(
    cat,
    [
      [-9, -5],
      [9, -5],
      [0, -15],
    ],
    ear,
    2,
    2,
  ).position.z = 93;
  const bagGeo = new T.LatheGeometry(
    [
      [0, -60],
      [99, -59],
      [134, -45],
      [143, -22],
      [128, 23],
      [102, 49],
      [117, 69],
      [138, 83],
      [131, 95],
      [111, 86],
      [98, 49],
      [0, 30],
    ].map((p) => new T.Vector2(...p)),
    96,
  );
  const pos = bagGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getX(i), pos.getZ(i)),
      f =
        1 +
        0.061 *
          Math.sin(10 * a + 0.004 * pos.getY(i)) *
          (0.34 + smooth(pos.getY(i), 0, 100));
    pos.setXYZ(
      i,
      pos.getX(i) * f,
      pos.getY(i) + Math.cos(a * 8) * 4,
      pos.getZ(i) * f,
    );
  }
  bagGeo.computeVertexNormals();
  mesh(sack, bagGeo, metal("#7345ff", 0.46, 0.17));
  const rope = mesh(
    sack,
    new T.TorusGeometry(109, 7, 9, 96),
    metal(gold),
    0,
    42,
  );
  rope.rotation.x = PI / 2;
  for (const s of [-1, 1]) {
    const bow = mesh(
      sack,
      new T.TorusGeometry(20, 6, 9, 48),
      metal(gold),
      s * 19,
      46,
      116,
    );
    bow.scale.y = 0.61;
    bow.rotation.z = s * 0.48;
    const end = mesh(
      sack,
      new T.CylinderGeometry(5, 5, 44, 12),
      metal(gold),
      s * 13,
      23,
      126,
    );
    end.rotation.z = s * 0.48;
  }
  const title = panel(
    root,
    1100,
    130,
    (c, w, h) => type(c, "Кот в мешке", w / 2, 67, 65, "#fff", w - 50, 860),
    0,
    -186,
    12,
  );
  return (mode, t, clock, stage) => {
    root.visible = mode === "cat";
    if (!root.visible) return;
    const waiting = stage === "offer";
    const tension = Math.sin(PI * smooth(t, 0, 0.54));
    const swing = waiting
      ? Math.sin(clock * 4.4) * (0.55 + 0.42 * Math.cos(clock * 2.7))
      : Math.sin(clock * 4.4) * (1 - smooth(t, 0, 0.6));
    const rise = pop(t, 0.39, 1.37, 1.27);
    sack.rotation.z = 0.057 * swing - 0.086 * tension;
    sack.scale.set(1 + 0.108 * tension, 1 - 0.21 * tension + 0.02 * swing, 1);
    sack.position.y =
      -72 - 23 * tension + 6 * Math.sin(PI * smooth(t, 0.46, 1.04));
    root.rotation.y = 0.14 * Math.sin(clock * 1.72);
    cat.visible = t > 0.39;
    cat.position.y = mix(-58, 113, rise) + Math.sin(clock * 2.56) * 5;
    cat.rotation.z = 0.082 * Math.sin(t * 2.54) - 0.23 * (1 - rise);
    cat.rotation.y = 0.23 * Math.sin(t * 2.14);
    cat.scale.setScalar(0.6 + 0.4 * rise);
    cat.position.z = -86 + 64 * rise;
    eyes.forEach(
      (e) =>
        (e.scale.y = 1 - 0.945 * Math.pow(Math.max(Math.cos(2.8 * t), 0), 52)),
    );
    paws.forEach((p, i) => {
      const lift = pop(t, 0.57 + i * 0.1, 1.32 + i * 0.1, 1.28);
      p.visible = lift > 0.01;
      p.scale.y = Math.max(0.01, lift) * 24;
      p.position.y = 2 + 21 * lift + Math.sin(3 * t + i) * 3;
    });
    title.scale.setScalar(pop(t, 0.81, 1.58, 0.79));
  };
}
function crown(g) {
  const anchor = group(g);
  const base = metal("#ffc82d", 0.25, 0.44);
  base.emissive.set("#ff9d09");
  base.emissiveIntensity = 0.33;
  const pts = [
    [-46, -19],
    [46, -19],
    [57, 26],
    [22, 4],
    [0, 39],
    [-22, 4],
    [-57, 26],
  ];
  solid(anchor, pts, base, 12, 4);
  for (const [x, y] of [pts[2], pts[4], pts[6]])
    mesh(anchor, new T.SphereGeometry(6.6, 14, 12), base, x, y, 6);
  mesh(anchor, new T.BoxGeometry(96, 7, 19), base, 0, -28, 6);
  const gem = mesh(
    anchor,
    new T.OctahedronGeometry(10),
    metal("#ff4886"),
    0,
    0,
    19,
  );
  gem.scale.y = 1.36;
  return anchor;
}
export function podium(scene, players) {
  const root = group(scene),
    pedestals = [];
  const winner = panel(root, 1310, 116, () => {}, 0, 289);
  const medalColors = [gold, "#c7e4ff", "#ff9974"];
  for (let i = 0; i < Math.min(3, players.length); i++) {
    const g = group(root, [0, -351, 351][i], -316, i === 0 ? 0 : -66);
    const h = [242, 174, 128][i],
      base = group(g);
    mesh(
      base,
      new T.CylinderGeometry(168, 175, h, 72),
      metal("#302465", 0.37, 0.15),
      0,
      h / 2,
    );
    for (const [y, r, d, col] of [
      [h - 9, 170, 22, medalColors[i]],
      [h - 27, 170, 5, "#adaaff"],
      [9, 177, 6, medalColors[i]],
    ]) {
      const part = mesh(
        base,
        new T.CylinderGeometry(r, r, d, 72),
        metal(col, 0.29, 0.26),
        0,
        y,
      );
      part.material.emissive.set(col);
      part.material.emissiveIntensity = 0.49;
    }
    const rank = panel(base, 183, 120, () => {}, 0, h * 0.45, 173);
    const hero = group(g, 0, h);
    const img = panel(hero, 350, 240, () => {}, 0, 125, 14);
    pedestals.push({ g, h, hero, base, img, rank });
  }
  const crownObj = crown(pedestals[0].hero);
  crownObj.position.set(43, 241, 30);
  function prepare(data) {
    const ranking = players
      .map((p, i) => ({ ...p, i, score: data.scores?.[i] ?? p.score }))
      .sort((a, b) => b.score - a.score);
    const tied = ranking[0].score === ranking[1]?.score;
    repaint(winner, (c, w) =>
      type(
        c,
        tied ? "Ничья!" : ranking[0].name + " побеждает!",
        w / 2,
        65,
        58,
        gold,
        w - 100,
        860,
      ),
    );
    crownObj.visible = !tied;
    pedestals.forEach(({ img, rank }, i) => {
      const p = ranking[i];
      const place =
        ranking.findIndex((candidate) => candidate.score === p.score) + 1;
      repaint(rank, (c, w) =>
        type(
          c,
          place,
          w / 2,
          65,
          [94, 74, 58][i],
          medalColors[place - 1],
          130,
          900,
        ),
      );
      repaint(img, (c, w) => {
        avatar(c, w / 2, 76, i ? 110 : 135, p, p.color);
        type(c, p.name, w / 2, 161, 29, "#fff", w - 32, 760);
        type(
          c,
          p.score.toLocaleString("ru-RU"),
          w / 2,
          207,
          32,
          p.color,
          w - 30,
          820,
        );
      });
    });
  }
  function update(mode, t) {
    root.visible = mode === "final";
    if (!root.visible) return;
    winner.scale.setScalar(pop(t, 1.09, 1.69));
    crownObj.scale.setScalar(pop(t, 0.93, 1.52));
    crownObj.rotation.set(
      0.03 * Math.sin(t * 2),
      0.34 * Math.sin(t * 2.2),
      -0.28 + 0.14 * Math.cos(t * 3),
    );

    pedestals.forEach(({ g, h, hero, base }, i) => {
      const offset = [0.52, 0.25, 0][i],
        rise = pop(t, offset, offset + 0.87, 1.04);
      g.visible = t > offset;
      base.scale.y = Math.max(0.001, rise);
      hero.position.y = h * rise + 8 + Math.sin(3 * t + i) * 4;
      hero.scale.setScalar(pop(t, offset + 0.19, offset + 0.87, 1.6));
    });
  }
  return { prepare, update };
}
