import * as T from "three";
import {
  PI,
  TAU,
  group,
  mesh,
  basic,
  metal,
  ring,
  panel,
  repaint,
  circle,
  type,
  avatar,
  bolt,
  ice,
  lime,
  red,
  pink,
  smooth,
  pop,
  out,
} from "./graphics.js";

export function reactions(scene, players) {
  const root = group(scene),
    burst = group(root, 0, 111, -70);
  const waves = [0, 1, 2, 3].map((i) =>
    ring(burst, 170, 2 + i * 2, ice, 0, 0, -10 * i),
  );
  const spin = group(burst);
  const dash = new T.BoxGeometry(3, 29, 2);
  const rays = Array.from({ length: 72 }, (_, i) => {
    const a = (TAU * i) / 72;
    const o = mesh(
      spin,
      dash,
      basic(ice, { transparent: true }),
      Math.sin(a) * 202,
      Math.cos(a) * 202,
    );
    o.rotation.z = -a;
    return o;
  });
  const button = group(root, 0, 108, 0),
    stack = [];
  for (const [top, bottom, h, col, z] of [
    [148, 158, 29, "#3b355e", -41],
    [152, 152, 8, "#fafaff", -22],
    [142, 149, 18, "#2c2747", -10],
    [127, 132, 22, "#787cff", 11],
    [115, 127, 11, ice, 27],
  ]) {
    const l = mesh(
      button,
      new T.CylinderGeometry(top, bottom, h, 96),
      metal(col, 0.27, 0.39),
      0,
      0,
      z,
    );
    l.rotation.x = PI / 2;
    stack.push(l);
  }
  const face = panel(button, 236, 236, () => {}, 0, 0, 33);
  const legend = panel(root, 1250, 170, () => {}, 0, -142);
  const stamp = group(root, 0, 106);
  const strokes = [-1, 1].map((s) =>
    mesh(stamp, new T.CapsuleGeometry(15, 125, 8, 14), metal(red, 0.29, 0.12)),
  );
  const circle3d = mesh(
    stamp,
    new T.TorusGeometry(126, 10, 14, 100),
    metal(lime, 0.24, 0.21),
  );
  const title = panel(root, 1170, 130, () => {}, 0, -151);
  const strips = Array.from({ length: 24 }, (_, i) =>
    mesh(
      root,
      new T.PlaneGeometry(1, 1),
      basic(i % 2 ? red : ice, { transparent: true, depthWrite: false }),
      0,
      0,
      215,
    ),
  );
  function prepare(mode, d) {
    const p = players[d.player],
      right = mode === "correct";
    const color = mode === "buzz" ? p.color : right ? lime : red;
    [...waves, ...rays].forEach((o) => o.material.color.set(color));
    stack[3].material.color.set(color);
    stack[4].material.color.set(color);
    repaint(face, (c, w, h) => {
      circle(c, 118, 118, 117, p.color);
      circle(c, 118, 118, 108, "#131034");
      avatar(c, 118, 117, 185, p, p.color);
    });
    repaint(legend, (c, w, h) => {
      type(
        c,
        "ОТВЕЧАЕТ",
        w / 2,
        36,
        26,
        p.color,
        600,
        740,
        "Text",
        "center",
        5,
      );
      type(c, p.name, w / 2, 114, 74, "#fff", w - 44, 840);
    });
    const broken = mode === "wrong" && d.before[d.player] >= 2;
    repaint(title, (c, w, h) =>
      type(
        c,
        broken ? "Серия прервана!" : right ? "Верно!" : "Мимо!",
        w / 2,
        73,
        broken ? 67 : 81,
        right ? lime : "#ff607f",
        w - 20,
        900,
      ),
    );
    for (let i = 0; i < 2; i++) {
      const s = strokes[i];
      s.material.color.set(color);
      s.material.emissive.set(color);
      s.material.emissiveIntensity = 0.33;
      s.rotation.z = right ? (i ? -0.72 : 0.79) : i ? PI / 4 : -PI / 4;
      s.scale.y = right ? (i ? 0.87 : 0.5) : 1.04;
      s.position.set(
        right ? (i ? 25 : -39) : 0,
        right ? (i ? 7 : -13) : 0,
        i * 1.1,
      );
    }
    circle3d.material.color.set(color);
    circle3d.material.emissive.set(color);
    circle3d.material.emissiveIntensity = 0.39;
  }
  function update(mode, t) {
    root.visible = ["buzz", "correct", "wrong"].includes(mode);
    if (!root.visible) return;
    const buzz = mode === "buzz",
      bad = mode === "wrong";
    button.visible = legend.visible = buzz;
    stamp.visible = title.visible = !buzz;
    if (buzz) {
      button.scale.setScalar(pop(t, 0, 0.49, 2.1));
      button.rotation.x =
        0.22 + 0.63 * (1 - out(t, 0, 0.52)) + 0.054 * Math.sin(t * 2.7);
      button.rotation.y = 0.18 * Math.sin(t * 2.4);
      button.position.z = 42 * Math.sin(smooth(t, 0.23, 0.63) * PI);
      legend.position.y = -142 - 54 * (1 - out(t, 0.17, 0.62));
      legend.material.opacity = smooth(t, 0.14, 0.42);
    } else {
      stamp.scale.setScalar(pop(t, 0, 0.48, 1.9));
      stamp.rotation.z = (bad ? 1 : -1) * 0.86 * (1 - out(t, 0, 0.53));
      stamp.rotation.y =
        (1 - out(t, 0, 0.61)) * PI * 1.4 + 0.12 * Math.sin(2 * t);
      stamp.rotation.x = 0.15 * Math.cos(3 * t);
      title.scale.setScalar(pop(t, 0.13, 0.55));
      title.position.y = -125 - 35 * (1 - out(t, 0.13, 0.57));
    }
    waves.forEach((o, i) => {
      const u = (t / 1.76 + i * 0.25) % 1;
      o.scale.setScalar(1 + u * 2.6);
      o.material.opacity = (1 - u) ** 2 * 0.36 * smooth(t, 0, 0.09);
    });
    spin.rotation.z = 0.21 * t;
    spin.scale.setScalar(pop(t, 0, 0.56));
    rays.forEach((o, i) => {
      o.scale.y =
        (i % 3 === 0 ? 1 : 0.4) * (0.64 + 0.37 * Math.sin(t * 5 + i * 2));
      o.material.opacity =
        (i % 3 ? 0.34 : 0.78) * smooth(o.position.y, -195, -132);
    });
    strips.forEach((o, i) => {
      o.visible = bad && t < 0.62;
      if (!o.visible) return;
      const n = Math.floor(22 * t);
      o.position.set(
        Math.sin(9 * i + n) * 530,
        Math.cos(i * 25 - n) * 340,
        196,
      );
      o.scale.set(30 + 185 * (1 + Math.cos(i + n)), (i % 5) * 2 + 2, 1);
      o.material.opacity = 0.61 * (1 - smooth(t, 0.12, 0.58));
    });
  }
  return { prepare, update };
}

const vinylShader = `
varying vec2 v;
uniform float time;
void main(){
 vec2 uv=2.*v-1.;
 float r=length(uv),a=atan(uv.y,uv.x);
 float k=cos(a*2.+time*.27+1.);
 float groove=.5+.5*cos(r*453.+sin(a*2.+time*3.)*.86);
 vec3 c=vec3(.034,.024,.10)+vec3(.058,.071,.13)*groove;
 c+=pow(abs(k),6.)*vec3(.10,.1,.22)*(.54+groove*.46);
 c+=pow(max(0.,k),15.)*(.54+.35*groove)*(.50+.45*cos(vec3(1.,3.,5.)+r*8.+time*.6))*.82;
 c+=pow(max(0.,-k),27.)*vec3(.73,.38,.9)*.54;
 c*=1.-.56*step(.986,cos(r*64.));
 c+=.7*smoothstep(.979,.999,r)*vec3(.51,.68,.96);
 gl_FragColor=vec4(c,1.);
}`;
export function record(scene) {
  const root = group(scene),
    g = group(root, 0, 73, 0),
    eq = group(root, 0, 68, -65);
  const vinyl = mesh(
    g,
    new T.CylinderGeometry(191, 191, 16, 128),
    metal("#33304c", 0.32, 0.5),
  );
  vinyl.rotation.x = PI / 2;
  const disc = mesh(
    g,
    new T.CircleGeometry(191, 152),
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader:
        "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: vinylShader,
    }),
    0,
    0,
    9,
  );
  const label = panel(
    g,
    147,
    147,
    (c, w, h) => {
      circle(c, 73.5, 73.5, 72, lime);
      circle(c, 73.5, 73.5, 65, "#19152e");
      circle(c, 73.5, 73.5, 63, lime);
      bolt(c, 73.5, 74, 96, "#14112c");
      circle(c, 73.5, 73.5, 7, "#fff");
      circle(c, 73.5, 73.5, 4, "#0c0a23");
    },
    0,
    0,
    10,
  );
  const marks = Array.from({ length: 2 }, (_, i) =>
    mesh(
      g,
      new T.TorusGeometry(208 + i * 14, 1.9, 6, 104, 4.27),
      basic(i ? pink : ice),
    ),
  );
  const bars = [],
    geo = new T.BoxGeometry(7.7, 1, 5.1);
  for (let i = 0; i < 72; i++) {
    const side = i < 36 ? -1 : 1;
    const x = (i % 36) / 36;
    const color = new T.Color(side === 1 ? pink : ice).lerp(
      new T.Color("#775cff"),
      x,
    );
    const o = mesh(eq, geo, basic(color), side * (234 + x * 453), 0, -100 * x);
    bars.push(o);
  }
  const text = panel(
    root,
    1210,
    125,
    (c, w) => type(c, "Угадай мелодию", w / 2, 67, 61, "#fff", w - 34, 830),
    0,
    -184,
  );
  const inner = ring(g, 197, 2, ice);
  let analyser = null,
    bins;
  function setAnalyser(node) {
    analyser = node;
    bins = node ? new Uint8Array(node.frequencyBinCount) : null;
  }
  function update(mode, t) {
    root.visible = mode === "music";
    if (!root.visible) return;
    const enter = pop(t, 0, 0.86, 1.25);
    analyser?.getByteFrequencyData(bins);
    let sum = 0;
    bars.forEach((obj, i) => {
      const j = i % 36;
      const freq = bins
        ? bins[
            Math.min(
              bins.length - 1,
              Math.floor(Math.pow(bins.length * 0.71, j / 36)),
            )
          ]
        : 0;
      const amp = bins
        ? freq / 255
        : Math.pow(
            0.53 +
              0.21 * Math.sin(t * 6 - j * 0.45) +
              0.17 * Math.sin(t * 4.4 + j * 0.98) +
              0.09 * Math.cos(j * 0.66 + t * 9.5),
            1.7,
          );
      obj.scale.y =
        4 +
        amp * (339 - 4.9 * j) * smooth(t, 0.18 + j * 0.009, 0.64 + j * 0.009);
      obj.rotation.y = 0.27 * Math.sin(t * 0.65);
      sum += amp / 72;
    });
    g.scale.setScalar(enter * (1 + 0.11 * sum));
    g.position.x = 620 * (1 - out(t, 0, 0.83));
    g.rotation.x = 0.22 + 0.13 * Math.cos(t * 1.9);
    g.rotation.y =
      -0.34 + 0.19 * Math.sin(t * 1.3) + PI * 2 * (1 - out(t, 0, 0.84));
    label.rotation.z = -t * 2.9;
    disc.material.uniforms.time.value = t;
    marks[0].rotation.z = t * 1.71;
    marks[1].rotation.z = -t * 1.35;
    inner.material.opacity = 0.26 + sum * 0.74;
    text.material.opacity = smooth(t, 0.24, 0.73);
    text.position.y = -184 - 36 * (1 - out(t, 0.27, 0.95));
  }
  return { setAnalyser, update };
}
