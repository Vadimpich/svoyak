export const yellow = "#FFDA46",
  bg = "#1C1348",
  white = "#FFFFFF";
export const nice = (n) => Number(n).toLocaleString("ru-RU"),
  signed = (n) => (n < 0 ? "−" : n > 0 ? "+" : "") + nice(Math.abs(n));
export const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(n, max)),
  mix = (a, b, k) => a + (b - a) * k;
export function ease(t, l = 0, r = 1) {
  const k = clamp((t - l) / (r - l));
  return k * k * (3 - 2 * k);
}
export function jump(t, l, r) {
  return Math.sin(Math.PI * ease(t, l, r));
}
export const arc = (v) => 4 * v * (1 - v);
export function painter(c, images) {
  function text(
    str,
    x,
    y,
    size,
    color = white,
    width = 1700,
    weight = 720,
    font = "Text",
  ) {
    if (str == null || str === "" || size < 1) return;
    c.save();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.font = weight + " " + size + "px " + font;
    const w = c.measureText(str).width;
    if (w > width) {
      size *= width / w;
      c.font = weight + " " + size + "px " + font;
    }
    c.fillText(str, x, y + size * 0.04);
    c.restore();
  }
  function wrap(value, x, y, width, size, lines = 3, color = white) {
    if (!value || size < 11 || width < 1) return;
    const str = String(value),
      words = str.trim().split(/\s+/);
    let list;
    for (; size >= 11; size--) {
      c.font = "700 " + size + "px Text";
      list = [""];
      for (const word of words) {
        let next = (list.at(-1) + " " + word).trim();
        if (c.measureText(next).width > width && list.at(-1)) list.push(word);
        else list[list.length - 1] = next;
      }
      if (list.length <= lines) break;
    }
    list.forEach((v, i) =>
      text(
        v,
        x,
        y + (i - (list.length - 1) / 2) * size * 1.12,
        size,
        color,
        width,
        700,
      ),
    );
  }
  function circ(x, y, r, fill) {
    if (r <= 0) return;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function rect(x, y, w, h, r, fill) {
    if (w < 1 || h < 1) return;
    c.beginPath();
    c.roundRect(x - w / 2, y - h / 2, w, h, r);
    c.fillStyle = fill;
    c.fill();
  }
  function avatar(p, x, y, r = 88, unknown = false) {
    if (r < 1 || (!p && !unknown)) return;
    const image = images.get(p?.photo);
    c.save();
    circ(x, y, r, unknown ? "#36295e" : p.color || "#8861ED");
    c.clip();
    if (image?.naturalWidth) {
      const s = Math.min(image.naturalWidth, image.naturalHeight);
      c.drawImage(
        image,
        (image.naturalWidth - s) / 2,
        (image.naturalHeight - s) / 2,
        s,
        s,
        x - r,
        y - r,
        2 * r,
        2 * r,
      );
    } else
      text(
        unknown
          ? "?"
          : p.initials ||
              p.name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((v) => Array.from(v)[0])
                .join("")
                .toUpperCase(),
        x,
        y,
        r * 0.92,
        unknown ? "#a99bd4" : white,
        r * 1.68,
        800,
        "Title",
      );
    c.restore();
  }
  function icon(k, x, y, t) {
    if (k < 0) return;
    c.save();
    c.translate(x, y);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = 7;
    c.strokeStyle = yellow;
    c.fillStyle = yellow;
    function stroke(pts) {
      c.beginPath();
      pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
      c.stroke();
    }
    function glasses(a) {
      for (const s of [-1, 1]) {
        stroke([
          [s * 52, -8],
          [s * (57 + 23 * a), -9 - 24 * a],
        ]);
        c.beginPath();
        c.ellipse(29 * s, 0, 23, 20, 0, 0, 2 * Math.PI);
        c.stroke();
      }
      stroke([
        [-6, -4],
        [6, -4],
      ]);
    }
    if (k === 0) {
      c.fill(new Path2D("M-54 -12H-37L-14 -34V34L-37 12H-54Z"));
      for (let i = 0; i < 3; i++)
        if (i === 0 || t < (3 - i) * 0.32) {
          c.beginPath();
          c.arc(-13, 0, 24 + i * 20, -0.73, 0.73);
          c.stroke();
        }
    } else if (k === 1) {
      glasses(0.3);
      c.translate(0, -54 * (1 - ease(t, 0, 0.68)));
      c.fill(
        new Path2D(
          "M-58 -20 Q0 -42 58 -20 Q63 36 26 26 L0 14 L-26 26 Q-63 36 -58 -20Z",
        ),
      );
      c.strokeStyle = bg;
      c.lineWidth = 4;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.arc(s * 28, -4, 12, 0, Math.PI);
        c.stroke();
      }
    } else if (k === 2) {
      const a = ease(t, 0.18, 0.72);
      circ(0, 30, 7, yellow);
      c.translate(0, 17);
      c.scale(1, Math.max(0.001, a));
      if (a > 0.02)
        c.stroke(
          new Path2D("M0 -7 C0 -31 24 -19 20 -43 C17 -64 -15 -63 -20 -45"),
        );
    } else if (k === 3) {
      for (let i = 0; i < 3; i++)
        rect(
          (i - 1) * 32,
          0,
          22,
          22 + 16 * ((Math.floor(t * 5) + i * 3) % 4),
          4,
          yellow,
        );
    } else {
      glasses(ease(t, 0, 0.5));
      for (const a of [-1, 0, 1])
        circ(27 * a, 0, a === 0 ? 4 : 4 + 5 * jump(t, 0.12, 1.26), white);
    }
    c.restore();
  }
  return { text, wrap, avatar, icon, circ, rect };
}
