import * as T from "three";
export const PI = Math.PI,
  TAU = 2 * PI;
export const clamp = (x) => Math.min(1, Math.max(0, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ramp = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (t, a = 0, b = 1) => {
  let x = ramp(t, a, b);
  return x * x * (3 - 2 * x);
};
export const out = (t, a = 0, b = 1) => 1 - (1 - ramp(t, a, b)) ** 3;
export const pop = (t, a, b, k = 1.6) => {
  let x = ramp(t, a, b) - 1;
  return 1 + x * x * ((k + 1) * x + k);
};
export const random = (seed) => () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
export const lime = "#c1ff3d",
  ice = "#75edff",
  pink = "#ff6ec9",
  gold = "#ffcc4b",
  red = "#ff4066";
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}
export function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(g, m);
  parent.add(obj);
  obj.position.set(x, y, z);
  return obj;
}
export const basic = (color, opts) =>
  new T.MeshBasicMaterial({ color, ...opts });
export const metal = (color, roughness = 0.38, metalness = 0.2) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
export function ring(parent, r, width, color, x = 0, y = 0, z = 0) {
  return mesh(
    parent,
    new T.RingGeometry(r - width, r, 144),
    basic(color, { side: T.DoubleSide, transparent: true, depthWrite: false }),
    x,
    y,
    z,
  );
}
export function paint(width, height, fn, dpr = 1.5) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  const c = canvas.getContext("2d");
  c.scale(canvas.width / width, canvas.height / height);
  fn(c, width, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}
export function panel(parent, w, h, draw, x = 0, y = 0, z = 0, ratio) {
  const map = typeof draw === "function" ? paint(w, h, draw, ratio) : draw;
  const obj = mesh(
    parent,
    new T.PlaneGeometry(w, h),
    basic(0xffffff, { map, transparent: true, depthWrite: false }),
    x,
    y,
    z,
  );
  return obj;
}
export function repaint(obj, fn) {
  const map = obj.material.map,
    c = map.image.getContext("2d");
  const { width: w, height: h } = obj.geometry.parameters;
  c.clearRect(0, 0, w, h);
  c.save();
  fn(c, w, h);
  c.restore();
  map.needsUpdate = true;
}
export function rect(c, x, y, w, h, r, fill, stroke, lw = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = lw;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
export function circle(c, x, y, r, fill) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}
export function line(c, x, y, X, Y, col, w) {
  c.beginPath();
  c.lineWidth = w;
  c.lineCap = "round";
  c.moveTo(x, y);
  c.lineTo(X, Y);
  c.strokeStyle = col;
  c.stroke();
}
export function grad(c, a, b, stops) {
  let g = c.createLinearGradient(...a, ...b);
  stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v));
  return g;
}
export function type(
  c,
  str,
  x,
  y,
  size,
  color = "#fff",
  maxWidth = 1500,
  weight = 760,
  font = "Title",
  align = "center",
  space = 0,
) {
  c.save();
  c.font = weight + " " + size + "px " + font + ", Arial, sans-serif";
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.letterSpacing = space + "px";
  c.fillText(str, x, y, maxWidth);
  c.restore();
}
export function lines(c, str, x, y, width, size = 60, max = 4) {
  const words = str.trim().split(/\s+/);
  let rows;
  do {
    rows = [""];
    c.font = "720 " + size + "px Title, Arial, sans-serif";
    for (const word of words) {
      const i = rows.length - 1,
        s = rows[i] ? rows[i] + " " + word : word;
      if (rows[i] && c.measureText(s).width > width) rows.push(word);
      else rows[i] = s;
    }
    if (rows.length <= max || size <= 18) break;
    size -= 2;
  } while (true);
  if (rows.length > max) {
    rows.length = max;
    rows[max - 1] += "…";
  }
  rows.forEach((s, i) =>
    type(
      c,
      s,
      x,
      y + (i - (rows.length - 1) / 2) * size * 1.25,
      size,
      "#fff",
      width,
      720,
    ),
  );
}
export function bolt(c, x, y, s, col = lime) {
  c.save();
  c.translate(x, y);
  c.scale(s / 48, s / 48);
  c.fillStyle = col;
  c.fill(
    new Path2D("M -4 -24 L 21 -24 L 4 -5 L 19 -5 L -14 25 L -5 5 L -21 5 Z"),
  );
  c.restore();
}
export function avatar(c, x, y, s, player, accent) {
  c.save();
  c.beginPath();
  c.arc(x, y, s / 2, 0, TAU);
  c.clip();
  const img = player.image;
  if (img?.naturalWidth) c.drawImage(img, x - s / 2, y - s / 2, s, s);
  else {
    c.fillStyle = accent;
    c.fill();
    type(
      c,
      Array.from(player.name)[0]?.toUpperCase() || "?",
      x,
      y,
      s * 0.55,
      "#1c1348",
      s * 0.8,
      850,
    );
  }
  c.restore();
}
export function destroyTree(root) {
  const resources = new Set();
  root.traverse((o) => {
    if (o.geometry) resources.add(o.geometry);
    for (const mat of [o.material].flat()) {
      if (!mat) continue;
      resources.add(mat);
      if (mat.map) resources.add(mat.map);
    }
  });
  resources.forEach((o) => o.dispose());
  root.removeFromParent();
}
