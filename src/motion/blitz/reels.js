import * as T from "three";
import { paint, mesh, circle, grad, line, type, TAU } from "./graphics.js";
import { reelTurn, stops } from "./slots.js";

// Original symbols are painted at atlas resolution. All three physical reels share one texture.
function path(c, d, fill, outline, sw = 3) {
  const p = new Path2D(d);
  if (outline) {
    c.strokeStyle = outline;
    c.lineWidth = sw;
    c.stroke(p);
  }
  c.fillStyle = fill;
  c.fill(p);
}
function star(c, r = 62) {
  const p = new Path2D();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      l = i % 2 ? r * 0.52 : r;
    p.lineTo(Math.sin(a) * l, -Math.cos(a) * l);
  }
  p.closePath();
  return p;
}
export function glyph(c, k, x, y, size) {
  c.save();
  c.translate(x, y);
  c.scale(size / 130, size / 130);
  c.lineJoin = "round";
  c.lineCap = "round";
  if (k === 0) {
    const seven =
      "M-50 -54 H53 L53 -31 C34 -13 15 13 14 57 H-25 C-22 20 -6 -3 23 -26 H-24 L-24 -14 H-50 Z";
    c.save();
    c.translate(0, 5);
    path(c, seven, "#a00029", "#690928", 9);
    c.restore();
    path(
      c,
      seven,
      grad(c, [0, -53], [0, 56], ["#ff4950", "#ed123c", "#bd0032"]),
      "#8f0b31",
      7,
    );
    line(c, -43, -48, 42, -48, "#ffb3af", 4);
    path(c, "M-45 -44 H36 L30 -38 H-39 L-45 -31Z", "#ff7374");
    path(c, "M24 -17 Q-9 10 -14 48 L-8 43 Q-7 12 24 -17Z", "#ff6374");
  } else if (k === 1) {
    c.lineWidth = 7;
    c.strokeStyle = "#284536";
    c.stroke(new Path2D("M-29 12 Q-24 -26 22 -53 Q38 -25 27 23"));
    path(c, "M21 -51 Q-28 -73 -49 -29 Q-3 -18 21 -51", "#15bb6e", "#07523d", 5);
    path(c, "M11 -48 L-40 -32 Q-26 -51 11 -48", "#91f289");
    for (const [a, b] of [
      [-30, 15],
      [23, 28],
    ]) {
      const g = c.createRadialGradient(a - 13, b - 16, 3, a, b, 34);
      g.addColorStop(0, "#ff8773");
      g.addColorStop(0.4, "#ff3040");
      g.addColorStop(1, "#be003b");
      circle(c, a, b, 34, "#770632");
      circle(c, a, b, 30, g);
      circle(c, a - 10, b - 11, 6, "#fff2dc");
    }
  } else if (k === 2) {
    const p = star(c, 65);
    c.strokeStyle = "#a8530b";
    c.lineWidth = 9;
    c.stroke(p);
    c.fillStyle = grad(c, [0, -65], [0, 52], ["#ffffa8", "#ffd831", "#ff8b07"]);
    c.fill(p);
    const inner = star(c, 54);
    c.strokeStyle = "#fff4a8";
    c.lineWidth = 3;
    c.stroke(inner);
    for (let i = 0; i < 5; i++) {
      c.rotate(TAU / 5);
      path(c, "M0 0 L0 -51 L16 -21 Z", "#f485144f");
    }
  } else {
    path(c, "M-61 -14 L-34 -46 H34 L61 -14 L0 55 Z", "#33c5f8", "#28357c", 9);
    path(c, "M-61 -14 H61 L0 55 Z", "#3574ee");
    path(c, "M-23 -14 H24 L0 53 Z", "#73edff");
    path(c, "M-34 -46 L-23 -14 L1 -46 L24 -14 L34 -46Z", "#ccffff");
    path(c, "M-61 -14 L-34 -46 L-23 -14Z", "#83f4ff");
    path(c, "M24 -14 L34 -46 L61 -14Z", "#199bfa");
    line(c, -58, -14, 57, -14, "#deffff", 3);
    line(c, -23, -14, 0, 50, "#c6faff", 3);
  }
  c.restore();
}
const count = 8,
  radius = 164,
  arc = TAU / count;
export function createReels(root) {
  const strip = paint(
    214,
    1440,
    (c, w, h) => {
      c.fillStyle = grad(
        c,
        [0, 0],
        [w, 0],
        ["#d5c9f1", "#fffdf1", "#fffcf0", "#fffdf1", "#d5c9f1"],
      );
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < count; i++) {
        const y = h - (i + 0.5) * 180;
        glyph(c, i % 4, w / 2, y, 130);
        line(c, 16, y + 90, w - 16, y + 90, "#aaa0b640", 2);
      }
    },
    1.35,
  );
  const vertices = [],
    uv = [],
    indices = [];
  for (let i = 0; i <= 192; i++) {
    const a = (i / 192 - 0.5 / count) * TAU;
    for (let j = 0; j < 2; j++) {
      vertices.push(
        (j - 0.5) * 151,
        radius * Math.sin(a),
        radius * Math.cos(a),
      );
      uv.push(j, i / 192);
    }
    if (i < 192) {
      const a = 2 * i;
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const reels = Array.from({ length: 3 }, (_, i) => {
    const mat = new T.ShaderMaterial({
      uniforms: {
        phase: { value: 0 },
        map: { value: strip },
        blur: { value: 0 },
      },

      vertexShader: `
       varying vec2 tex;varying float height;uniform float phase;
       void main(){vec4 w=modelMatrix*vec4(position,1.);tex=uv;height=(dot(position,vec3(0.,cos(phase),-sin(phase))));
        gl_Position=projectionMatrix*viewMatrix*w;}
     `,
      fragmentShader: `
       uniform sampler2D map;uniform float blur;
       varying vec2 tex;varying float height;
       void main(){
        float y=abs(height)/99.;
        if(y>1.) discard;
        vec2 step0=vec2(0.,blur*.01);
        vec3 col=texture2D(map,tex).rgb*.4;
        col+=(texture2D(map,tex-step0).rgb+texture2D(map,tex+step0).rgb)*.22;
        col+=(texture2D(map,tex-step0*2.).rgb+texture2D(map,tex+step0*2.).rgb)*.08;
        col*=1.-.84*pow(y,2.1);
        col+=vec3(.23)*exp(-abs(height-62.)*.22);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
       }`,
    });
    const wheel = mesh(root, geo, mat, (i - 1) * 161, 17, 1);

    return wheel;
  });
  return {
    update(t, result, symbols) {
      reels.forEach((wheel, i) => {
        wheel.rotation.x = result
          ? reelTurn(i, result.from[i], result.reels[i], t)
          : symbols[i] * arc;
        wheel.material.uniforms.phase.value = wheel.rotation.x;
        wheel.material.uniforms.blur.value = result
          ? Math.min(
              1,
              Math.max(0, Math.min(t - 0.35 - i * 0.055, stops[i] - t) * 4),
            )
          : 0;
      });
    },
    dispose() {
      strip.dispose();
    },
  };
}
