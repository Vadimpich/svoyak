import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  group,
  mesh,
  panel,
  repaint,
  type,
  bolt,
  smooth,
  PI,
  TAU,
  random,
} from "./graphics.js";
import { createReels } from "./reels.js";
import { reveal, startingReels, fmt, net } from "./slots.js";

// A small reflection studio follows the camera. The two softboxes and
// warm/cool bounce give the enamel, brass and chrome different finishes.
export function finish(color, metal = 0) {
  return new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(color) }, metal: { value: metal } },
    vertexShader: `varying vec3 n,v;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec3 n,v; uniform vec3 tint;uniform float metal;
    float band(float a,float b,float w,float f){return 1.-smoothstep(w,w+f,abs(a-b));}
    void main(){
      vec3 N=normalize(n),V=normalize(v),R=reflect(-V,N);
      float L=max(0.,dot(N,normalize(vec3(-.44,.78,.62))));
      float rim=pow(1.-max(0.,dot(N,V)),3.);
      float h=R.y+.19*R.x;
      float gold=.27+smoothstep(-.2,.35,h)*.76+.55*band(h,-.48,.06,.09)
        +1.16*band(h,.28,.18,.1)+.19*band(h,.02,.025,.02);
      vec3 c=tint*mix(.27+L*1.04,gold,metal);
      c+=tint*vec3(.18,.12,.43)*max(0.,N.x)+vec3(.16,.095,.35)*rim;
      float spec=band(R.x,-.4,.27,.12)*band(h,.64,.12,.06)+
        .64*band(R.x,.82,.055,.05)*band(R.y,.1,.49,.06)+
        .55*band(h,-.6,.02,.024)*metal;
      c+=.7*spec*mix(vec3(.96,.77,.71),vec3(.93,.88,.69),metal);
      c+=vec3(.48,.54,1.)*pow(max(0.,dot(N,normalize(vec3(.9,.38,-.1)))),11.);
      c+=vec3(.98,.51,.28)*pow(max(0.,dot(R,normalize(vec3(-.54,.27,.78)))),86.);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  });
}
export function machine(scene, overlay) {
  const root = group(scene),
    body = group(root);
  const cherry = finish("#d91546", 0.12),
    red = finish("#ff2548"),
    wine = finish("#800c38"),
    dark = finish("#261836"),
    black = finish("#100e29"),
    brass = finish("#ffb537", 0.96),
    gold = finish("#ffda61", 1),
    chrome = finish("#d3e2ff", 1),
    teal = finish("#28e7ba", 0.17);
  const shared = new Map();
  function box(parent, material, w, h, d, r, x, y, z) {
    const key = [w, h, d, r].join();
    if (!shared.has(key))
      shared.set(key, new RoundedBoxGeometry(w, h, d, 4, r));
    return mesh(parent, shared.get(key), material, x, y, z);
  }
  const block = (...a) => box(body, ...a);
  const rod = (parent, material, r, h, x, y, z, axis = "y") => {
    const obj = mesh(
      parent,
      new T.CylinderGeometry(r, r, h, 40),
      material,
      x,
      y,
      z,
    );
    if (axis === "x") obj.rotation.z = PI / 2;
    if (axis === "z") obj.rotation.x = PI / 2;
    return obj;
  };
  // Standing cabinet with a stepped plinth, inset reel bay and sloped payout tray.
  block(wine, 594, 507, 275, 53, 0, 2, -44);
  block(cherry, 610, 493, 235, 49, 0, 7, -4);
  block(brass, 617, 488, 49, 24, 0, 7, 76);
  block(red, 609, 479, 60, 29, 0, 7, 93);
  block(wine, 628, 70, 402, 26, 0, -227, 7);
  block(brass, 635, 28, 410, 13, 0, -245, 8);
  block(dark, 608, 31, 390, 12, 0, -265, 7);
  block(cherry, 623, 83, 391, 29, 0, -188, 9);
  block(gold, 589, 17, 113, 8, 0, -151, 145);
  block(wine, 603, 61, 97, 20, 0, -125, 129);
  for (const side of [-1, 1]) {
    block(brass, 25, 232, 36, 12, side * 259, 17, 137);
    block(brass, 529, 21, 35, 10, 0, 17 + side * 111, 136);
  }
  block(dark, 531, 218, 23, 11, 0, 17, 113);
  block(black, 509, 213, 18, 8, 0, 17, 103);
  const reels = createReels(body);
  for (const x of [-242, -80, 80, 242])
    block(brass, 10, 199, 55, 5, x, 17, 141);
  for (const y of [-83, 117]) {
    block(dark, 494, 16, 55, 6, 0, y, 141);
    block(gold, 492, 5, 20, 2, 0, y, 160);
  }
  for (const side of [-1, 1]) {
    const pip = new T.Shape();
    pip.moveTo(0, -14);
    pip.lineTo(0, 14);
    pip.lineTo(-side * 22, 0);
    pip.closePath();
    mesh(
      body,
      new T.ExtrudeGeometry(pip, { depth: 7, bevelSize: 1, bevelThickness: 2 }),
      red,
      side * 251,
      17,
      170,
    );
    for (let i = 0; i < 3; i++)
      block(wine, 10, 116, 14, 5, side * 303, 6, -82 + i * 22);
    for (const y of [-211, 217])
      rod(body, gold, 10, 6, side * 274, y, 117, "z");
  }
  // Raised marquee with inset face, a row of individual running lights, and badge.
  block(brass, 518, 113, 102, 39, 0, 187, 86);
  block(wine, 497, 99, 51, 24, 0, 187, 121);
  block(dark, 452, 74, 22, 10, 0, 187, 141);
  panel(
    body,
    421,
    75,
    (c, w, h) => {
      type(
        c,
        "КАЗИНО",
        w / 2,
        h / 2 + 3,
        53,
        "#ffde72",
        328,
        900,
        "Title",
        "center",
        2,
      );
      for (const x of [25, w - 25]) bolt(c, x, h / 2, 36, "#ffcb41");
    },
    0,
    187,
    155,
    2,
  );
  const bulbGeo = new T.SphereGeometry(8, 16, 12);
  const bulbs = [];
  function lamp(x, y, z) {
    rod(body, brass, 11, 7, x, y, z, "z");
    const light = mesh(body, bulbGeo, new T.MeshBasicMaterial(), x, y, z + 6);
    bulbs.push(light);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) lamp(side * 281, 120 - i * 30, 122);
    for (let i = 0; i < 3; i++) lamp(side * 236, 211 - i * 24, 145);
  }
  // Physical lever: axle, two bushings, shaft and a polished ball rotating about the shaft's pivot.
  rod(body, dark, 70, 53, 311, -32, -5, "x");
  rod(body, brass, 61, 54, 332, -32, -5, "x");
  rod(body, chrome, 39, 62, 351, -32, -5, "x");
  const lever = group(body, 366, -32, -5);
  rod(lever, brass, 42, 31, 0, 0, 0, "x");
  rod(lever, wine, 22, 35, 0, 0, 0, "x");
  rod(lever, chrome, 13, 189, 0, 117, 0);
  rod(lever, brass, 21, 55, 0, 50, 0);
  rod(lever, gold, 18, 29, 0, 187, 0);
  mesh(lever, new T.SphereGeometry(45, 40, 28), red, 0, 231, 0);
  block(black, 315, 38, 10, 5, 0, -192, 203);
  block(brass, 328, 9, 38, 4, 0, -211, 217);
  for (const side of [-1, 1]) {
    rod(body, brass, 28, 12, side * 225, -187, 203, "z");
    rod(body, side < 0 ? teal : red, 21, 16, side * 225, -187, 211, "z");
  }
  const display = panel(body, 360, 40, () => {}, 0, -122, 180, 2);
  const info = panel(overlay, 610, 392, () => {}, 440, 0, 0, 1.6);
  const shadow = panel(
    root,
    868,
    136,
    (c, w, h) => {
      c.scale(1, h / w);
      const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, "rgba(9,3,33,.88)");
      g.addColorStop(1, "rgba(9,3,33,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, w, w);
    },
    0,
    -310,
    -210,
  );
  const rand = random(381),
    coinGeometry = new T.CylinderGeometry(23, 23, 6, 32);
  const coins = Array.from({ length: 24 }, (_, i) => {
    const coin = mesh(root, coinGeometry, i % 3 ? gold : brass);
    return {
      coin,
      dx: (rand() - 0.5) * 760,
      height: 165 + rand() * 380,
      delay: i * 0.026,
      roll: rand() * 8,
    };
  });
  let last = "";
  function update(mode, t, data, time) {
    root.visible = info.visible = mode === "casino";
    if (!root.visible) return;
    const { result, stake } = data.slot,
      won = result?.row === 0,
      settled = t >= reveal;
    const u = smooth(t, 0.2, 2.9),
      v = smooth(t, 4.2, 5.48);
    const pull = smooth(t, 0, 0.4) - smooth(t, 0.42, 1.08);
    lever.rotation.x =
      -0.19 + pull * 1.91 - 0.13 * Math.sin(PI * smooth(t, 1.02, 1.47));
    body.rotation.y =
      -0.55 + 0.41 * u - 0.26 * v + 0.042 * Math.sin(time * 1.6);
    body.rotation.x =
      0.12 - 0.09 * u + 0.065 * v + 0.017 * Math.sin(time * 1.1);
    body.rotation.z =
      -0.018 * pull +
      0.025 * Math.sin(PI * smooth(t, 4.5, 5.15)) * (won ? 1 : -1);
    body.position.y =
      5 * Math.sin(time * 1.82) -
      5 * pull +
      13 * Math.sin(PI * smooth(t, 4.6, 5.36)) * (won ? 1 : 0);
    root.position.set(data.compact ? -23 : -283, 5, -45);
    info.visible = !data.compact;
    body.scale.setScalar(0.91 + 0.102 * u - 0.11 * v);
    shadow.material.opacity = 0.85 - 0.07 * Math.sin(time * 1.82);
    reels.update(t, result, startingReels);
    bulbs.forEach((lamp, i) => {
      const strength =
        0.5 + 0.5 * Math.sin(i * 1.64 - time * (settled && won ? 12 : 5.1));
      lamp.material.color.setRGB(
        1,
        0.4 + 0.58 * strength,
        0.045 + 0.71 * strength,
      );
    });
    for (const { coin, dx, height, delay, roll } of coins) {
      const a = (t - reveal - delay) / 1.45;
      coin.visible = won && a > 0 && a < 1;
      if (!coin.visible) continue;
      coin.position.set(
        dx * a,
        -165 + 4 * height * a * (1 - a) - 170 * a * a,
        248 + 32 * Math.sin(a * PI),
      );
      coin.rotation.set(roll + 8 * a, roll + 5 * a, 10 * a);
      coin.scale.setScalar(1 - smooth(a, 0.85, 1));
    }
    const balance = settled ? result.after : data.scores[data.player];
    const state = [data.name, stake, settled, balance, won].join("/");
    if (last !== state) {
      last = state;
      repaint(display, (c, w, h) =>
        type(
          c,
          settled
            ? won
              ? "ДЖЕКПОТ"
              : "НЕ ПОВЕЗЛО"
            : stake
              ? "СТАВКА  " + fmt(stake)
              : "СДЕЛАЙТЕ СТАВКУ",
          w / 2,
          h / 2,
          22,
          "#fff2bb",
          w - 14,
          840,
          "Title",
          "center",
          2,
        ),
      );
      repaint(info, (c, w, h) => {
        type(c, data.name, w / 2, 58, 43, "#fff", w - 44, 850);
        type(
          c,
          "Счёт  " + fmt(balance),
          w / 2,
          114,
          32,
          "#c7bbe8",
          w - 45,
          700,
          "Text",
        );
        type(
          c,
          settled
            ? won
              ? "Джекпот!"
              : "Не повезло"
            : stake
              ? "Ставка"
              : "Выплата",
          w / 2,
          200,
          39,
          "#fff",
          w - 16,
          780,
        );
        type(
          c,
          settled ? net(result.delta) : stake ? fmt(stake) : "×10",
          w / 2,
          281,
          81,
          settled && !won ? "#ff8c9c" : "#ffda46",
          w - 40,
          900,
        );
        type(
          c,
          settled
            ? "Ставка  " + fmt(stake)
            : stake
              ? "Барабаны крутятся…"
              : "Шанс выигрыша 2%",
          w / 2,
          363,
          29,
          "#c7bbe8",
          w - 30,
          670,
          "Text",
        );
      });
    }
    info.position.y = -6 + 6 * smooth(t, 4.6, 5.1);
  }
  return { update, dispose: reels.dispose };
}
