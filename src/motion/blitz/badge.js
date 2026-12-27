import * as T from "three";
import {
  group,
  mesh,
  panel,
  metal,
  basic,
  repaint,
  grad,
  rect,
  type,
  PI,
  pop,
  smooth,
  out,
} from "./graphics.js";
import { streakInfo } from "./streak.js";

function relief(parent, path, mat, depth, bevel, z = 0) {
  const geom = new T.ExtrudeGeometry(path, {
    depth,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 18,
  });
  return mesh(parent, geom, mat, 0, 0, z);
}
function flame() {
  const s = new T.Shape();
  s.moveTo(0, -100);
  s.bezierCurveTo(-88, -104, -142, -21, -97, 75);
  s.bezierCurveTo(-97, 46, -84, 30, -67, 25);
  s.bezierCurveTo(-82, 100, 0, 107, -13, 181);
  s.bezierCurveTo(41, 151, 64, 100, 58, 50);
  s.bezierCurveTo(78, 66, 79, 80, 81, 99);
  s.bezierCurveTo(156, -6, 86, -105, 0, -100);
  return s;
}
const dark = "#160f2e";
export function makeStreakBadge(scene) {
  const root = group(scene),
    hero = group(root, 0, 69, 0),
    wings = group(hero, 0, 0, -44);
  const ember = metal("#ff8038", 0.22, 0.42),
    light = metal("#ffe386", 0.22, 0.39),
    shadow = metal("#a02029", 0.3, 0.28);
  for (const m of [ember, light, shadow]) m.emissiveIntensity = 0.51;
  relief(hero, flame(), shadow, 32, 8, -33);
  const front = relief(hero, flame(), ember, 10, 5, 0);
  front.scale.set(0.93, 0.93, 1);
  const cap = relief(hero, flame(), light, 5, 3, 14);
  cap.scale.set(0.8, 0.73, 1);
  const disc = mesh(
    hero,
    new T.CylinderGeometry(82, 86, 19, 80),
    metal(dark, 0.34, 0.2),
    0,
    -5,
    25,
  );
  disc.rotation.x = PI / 2;
  mesh(hero, new T.TorusGeometry(82, 5, 12, 100), light, 0, -5, 34);
  mesh(hero, new T.TorusGeometry(73, 1.3, 8, 90), ember, 0, -5, 36);
  const digits = panel(hero, 158, 148, () => {}, 0, -5, 39, 2);
  const fins = [];
  for (let i = 0; i < 4; i++)
    for (const side of [-1, 1]) {
      const shape = new T.Shape([
        new T.Vector2(92, 0),
        new T.Vector2(122, 50),
        new T.Vector2(282, 94),
        new T.Vector2(216, 32),
        new T.Vector2(105, -1),
      ]);
      const g = group(wings, 0, 0, -i * 6);
      g.scale.x = side;
      relief(g, shape, i % 2 ? ember : light, 11, 3);
      relief(
        g,
        new T.Shape([
          new T.Vector2(112, 6),
          new T.Vector2(260, 77),
          new T.Vector2(212, 32),
        ]),
        i % 2 ? shadow : ember,
        3,
        1,
        14,
      );
      fins.push({ g, i, side });
    }
  const aura = panel(
    root,
    900,
    745,
    (c, w, h) => {
      const glow = c.createRadialGradient(w / 2, h / 2, 36, w / 2, h / 2, 356);
      glow.addColorStop(0, "#fff");
      glow.addColorStop(0.4, "#ffffff88");
      glow.addColorStop(1, "#ffffff00");
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    },
    0,
    64,
    -100,
    1,
  );
  aura.material.blending = T.AdditiveBlending;
  const word = panel(root, 1360, 153, () => {}, 0, -117, 43);
  const name = panel(root, 1050, 76, () => {}, 0, 301, 7);
  let count = 0,
    tier = 0;
  function prepare(data, player) {
    count = data.streaks[data.player];
    const p = streakInfo(count);
    tier = p.level;
    for (const [mat, col] of [
      [ember, p.mid],
      [light, p.hot],
      [shadow, p.edge],
    ]) {
      mat.color.set(col);
      mat.emissive.set(col);
    }
    aura.material.color.set(p.mid);

    repaint(digits, (c, w, h) => {
      type(c, String(count), w / 2, h / 2 + 6, 91, p.edge, 129, 900);
      type(
        c,
        String(count),
        w / 2,
        h / 2 + 1,
        91,
        grad(c, [0, 35], [0, 120], ["#fff", p.hot]),
        129,
        900,
      );
    });
    repaint(word, (c, w, h) => {
      c.translate(w / 2, h / 2);
      c.transform(1, 0, -0.11, 1, 0, 0);
      c.font = "900 77px Title";
      const title = p.title.toUpperCase();
      const size = count > 6 ? 87 : 77;
      c.shadowColor = dark;
      c.shadowBlur = 18;
      c.shadowOffsetY = 6;
      type(c, title, 0, 8, size, dark, 1230, 900);
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
      for (let i = 6; i > 0; i--) type(c, title, 0, i, size, p.edge, 1230, 900);
      type(
        c,
        title,
        0,
        0,
        size,
        grad(c, [0, -26], [0, 32], ["#fff", p.hot, p.mid]),
        1230,
        900,
      );
    });
    repaint(name, (c, w, h) => {
      const str = player.name.toUpperCase() + "   •   " + count + " ПОДРЯД";
      c.font = "800 28px Text";
      const l = Math.min(900, c.measureText(str).width + str.length * 2.7 + 68);
      rect(c, (w - l) / 2, 8, l, 60, 30, "#0c0928ed", p.mid, 2.1);
      type(c, str, w / 2, 40, 28, p.hot, l - 44, 800, "Text", "center", 2.4);
    });
  }
  function update(mode, t, data) {
    root.visible = mode === "correct" && data.streaks[data.player] >= 2;
    if (!root.visible) return;
    const enter = pop(t, 0.015, 0.49, 1.55);
    hero.scale.setScalar(enter * (1 + 0.018 * Math.sin(t * 5)));
    hero.position.y = 68 + Math.sin(3 * t) * 4;
    hero.rotation.set(
      0.095 * Math.cos(4 * t),
      -1.6 * (1 - out(t, 0, 0.49)) + 0.18 * Math.sin(t * 2.8),
      0.05 * Math.cos(t * 2),
    );
    fins.forEach(({ i, g, side }) => {
      const f = pop(t, 0.1 + i * 0.047, 0.53 + i * 0.055, 1);
      g.visible = i < Math.min(4, Math.ceil((count - 1) * 0.65));
      g.rotation.z =
        side *
        (-i * 0.246 - 0.36 * (1 - f) + 0.045 * Math.sin(t * 4 - i * 0.64));
      g.scale.x = side * (0.8 + tier * 0.45 - i * 0.08) * f;
      g.scale.y = (0.82 + tier * 0.36 - i * 0.06) * f;
    });
    name.scale.setScalar(pop(t, 0.04, 0.45, 0.9));
    word.scale.setScalar(pop(t, 0.105, 0.52, 1.34));
    word.position.y = -116 - 42 * (1 - out(t, 0.04, 0.48));
    aura.material.opacity =
      0.55 * enter + 0.35 * Math.sin(PI * smooth(t, 0.16, 0.58));
  }
  return { prepare, update };
}
