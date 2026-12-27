import {
  group,
  panel,
  paint,
  repaint,
  rect,
  bolt,
  type,
  lines,
  PI,
  mix,
  out,
  smooth,
} from "./graphics.js";
function tile(label, value, active, used = false) {
  return (c, w, h) => {
    if (label)
      type(c, label, 6, h / 2, 32, "#fff", w - 24, 780, "Text", "left");
    else {
      rect(
        c,
        1,
        1,
        w - 2,
        h - 2,
        Math.min(24, h / 3),
        active ? "#ffda46" : used ? "#352760" : "#6346d1",
      );
      type(
        c,
        used ? "·" : String(value),
        w / 2,
        h / 2,
        Math.min(42, h * 0.55),
        active ? "#1c1348" : "#fff",
        w - 18,
        820,
      );
    }
  };
}
function drawQuestion(c, w, h, data) {
  const { category, value, question } = data;
  const lime = "#ffda46";
  rect(c, 2, 2, w - 4, h - 4, 32, "#352760");
  type(
    c,
    category.toUpperCase(),
    w / 2,
    69,
    25,
    lime,
    675,
    780,
    "Text",
    "center",
    3,
  );
  lines(c, question, w / 2, h / 2 - 6, w - 148, 55, 4);
  rect(c, w / 2 - 76, h - 99, 152, 60, 30, lime);
  bolt(c, w / 2 - 43, h - 69, 28, "#171339");
  type(c, String(value), w / 2 + 16, h - 67, 29, "#171339", 84, 800);
}
export function board(scene, topics, values) {
  const root = group(scene),
    rows = topics.length,
    cols = Math.max(...values.map((row) => row.length));
  const w = (1510 - 390) / cols - 12,
    h = Math.min(198, 538 / rows - 11);
  const chips = new Map(
    [...new Set(values.flat())].map((value) => [
      value,
      [false, true].map((a) => paint(w, h, tile("", value, a))),
    ]),
  );
  const empty = paint(w, h, tile("", 0, false, true)),
    all = [],
    selectable = [];
  for (let r = 0; r < rows; r++)
    for (let j = -1; j < values[r].length; j++) {
      const label = j < 0;
      const x = label ? -564 : -365 + (j + 0.5) * (w + 12);
      const y = -40 + ((rows - 1) / 2 - r) * (h + 11);
      const m = panel(
        root,
        label ? 360 : w,
        h,
        label ? tile(topics[r], r) : chips.get(values[r][j])[0],
        x,
        y,
      );
      m.userData = { r, j, x, y };
      all.push(m);
      if (!label) selectable.push(m);
    }
  const moving = group(root);
  const front = panel(moving, w, h, chips.get(values[0][0])[1], 0, 0, 2);
  const back = panel(moving, 1080, 505, () => {}, 0, 0, -2);
  back.rotation.y = PI;
  let selection, used;
  function prepare(data) {
    used = new Set(data.used || []);
    selection =
      selectable.find(
        (o) => o.userData.r === data.row && o.userData.j === data.col,
      ) || selectable[0];
    front.material.map = chips.get(
      values[selection.userData.r][selection.userData.j],
    )[1];
    repaint(back, (c, w, h) => drawQuestion(c, w, h, data));
  }
  function update(mode, t) {
    const open = mode === "question",
      intro = mode === "intro";
    root.visible = open || intro || mode === "board";
    if (!root.visible) return;
    const q = open ? smooth(t, 0.06, 0.94) : 0;
    moving.visible = open;
    for (const obj of all) {
      const { x, y, j, r } = obj.userData;
      const usedCell = used.has(r + ":" + j);
      obj.userData.used = usedCell;

      const k = intro
        ? out(t, 1.12 + r * 0.072 + j * 0.041, 1.88 + r * 0.072 + j * 0.041)
        : 1;
      const fade = open ? smooth(t, 0.12, 0.64) : 0;
      obj.visible = k > 0 && fade < 1 && (!open || obj !== selection);
      if (!obj.visible) continue;
      if (j >= 0)
        obj.material.map = usedCell ? empty : chips.get(values[r][j])[0];
      obj.position.set(
        x * (1 + fade * 0.29),
        y - (1 - k) * 120 + fade * y * 0.38,
        -(1 - k) * 340 - fade * 380,
      );
      obj.rotation.x = -(1 - k) * 1.15;
      obj.material.opacity = k * (1 - fade);
    }
    if (!open) return;
    let { x, y } = selection.userData;
    moving.position.set(
      mix(x, 0, q),
      mix(y, 0, q) + 16 * Math.sin(PI * q),
      Math.sin(PI * q) * 85,
    );
    moving.rotation.y = -PI * q;
    moving.rotation.x = -0.19 * Math.sin(PI * q);
    const size = smooth(q, 0.27, 0.98);
    front.scale.set(mix(1, 1080 / w, size), mix(1, 505 / h, size), 1);
    back.scale.set(mix(w / 1080, 1, size), mix(h / 505, 1, size), 1);
    front.visible = q <= 0.5;
    back.visible = q > 0.5;
  }
  function dispose() {
    const active = new Set([...all, front].map((o) => o.material.map));
    for (const map of [...[...chips.values()].flat(), empty])
      if (!active.has(map)) map.dispose();
  }
  return { prepare, update, dispose };
}
