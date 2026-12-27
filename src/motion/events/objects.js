import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
const pi = Math.PI;
const gold = 0xffb620,
  lemon = 0xffdf57,
  bronze = 0xad4813,
  violet = 0x663ae2,
  lilac = 0xa778ff,
  ink = 0x28164e,
  ruby = 0xe42748,
  red = 0xff3345,
  plum = 0x840f38,
  ivory = 0xfff0cc,
  black = 0x1e1532,
  steel = 0x7780ad,
  white = 0xffffff,
  teal = 0x3da4ab;
export function makeProps(scene) {
  const geometries = new Map(),
    materials = new Map(),
    roots = [];
  // A soft key, cool bounce, and two reflected studio strips. Lighting stays fixed to the camera.
  function surface(color) {
    if (materials.has(color)) return materials.get(color);
    const m = new T.ShaderMaterial({
      uniforms: {
        base: { value: new T.Color(color) },
        rough: { value: color === 0xb2b1d1 ? 1 : 0 },
        metal: { value: [gold, lemon, bronze, steel].includes(color) ? 1 : 0 },
      },
      vertexShader: `varying vec3 N; varying vec3 eye;
      void main(){N=normalMatrix*normal; vec4 v=modelViewMatrix*vec4(position,1.);eye=vec3(-v.xy,-v.z*1.35);gl_Position=projectionMatrix*v;}`,
      fragmentShader: `varying vec3 N,eye;uniform vec3 base;uniform float metal,rough;
     float strip(float x,float at,float w,float feather){return 1.-smoothstep(w,w+feather,abs(x-at));}
     void main(){
       vec3 n=normalize(N),v=normalize(eye),r=reflect(-v,n);
       float k=dot(n,normalize(vec3(-.72,.92,.6)));
       float lit=.15+1.09*smoothstep(-.47,.84,k);
       float rim=pow(1.-clamp(dot(n,v),0.,1.),2.);
       vec3 col=base*lit*mix(vec3(.58,.42,.84),vec3(1.,.98,.97),smoothstep(-.7,.3,k));
       float h=r.y+.23*r.x;
       float b=.09+.84*smoothstep(-.25,.25,h)+.7*strip(h,-.68,.04,.18)+1.4*strip(h,.51,.08,.19)+.2*strip(h,-.03,.05,.1);
       col=mix(col,base*vec3(1.,.91,.73)*(.1+b)*(.91+.15*n.y),metal*.84);
       col+=vec3(.86,.61,.39)*metal*(.35*exp(-abs(h-.46)*17.)+.3*exp(-abs(h+.8)*19.));
       float reflection=strip(h,.56,.052,.04)*strip(r.x,-.34,.34,.12)
             +.84*strip(r.x,.81,.032,.05)*strip(r.y,.04,.34,.12)
             +.44*strip(r.x,-.74,.06,.12)*strip(r.y,.24,.31,.16)
             +.55*metal*strip(h,-.67,.022,.03);
       col+=mix(vec3(.32,.23,.33),vec3(1.,.82,.38),metal)*reflection;
       col+=vec3(1.,.92,.8)*.89*pow(max(0.,dot(r,normalize(vec3(-.51,.59,.65)))),58.);
       col+=vec3(.28,.65,1.)*pow(max(0.,dot(n,normalize(vec3(.88,.23,-.07)))),7.)*.66;
       col+=vec3(1.,.15,.42)*pow(max(0.,dot(n,normalize(vec3(-.71,-.41,-.09)))),6.)*.56;
       col+=vec3(.37,.23,.8)*rim*.36+vec3(.12,.03,.19)*pow(max(0.,-n.y),6.);
       col+=vec3(.24,.18,.11)*pow(max(0.,n.y),4.);
       col=mix(col,base*(.35+.68*smoothstep(-.83,.87,k)) + .15*rim,rough);gl_FragColor=vec4(col,1.);
       #include <colorspace_fragment>
     }`,
    });
    materials.set(color, m);
    return m;
  }
  function geo(key, fn) {
    if (!geometries.has(key)) geometries.set(key, fn());
    return geometries.get(key);
  }
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    (parent || scene).add(g);
    g.position.set(x, y, z);
    if (!parent) roots.push(g);
    return g;
  }
  function mesh(p, g, c, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(g, surface(c));
    m.position.set(x, y, z);
    p.add(m);
    return m;
  }
  function ball(p, c, x, y, z, w, h = w, d = w) {
    const b = mesh(
      p,
      geo("sphere", () => new T.SphereGeometry(1, 36, 26)),
      c,
      x,
      y,
      z,
    );
    b.scale.set(w, h, d);
    return b;
  }
  function box(p, c, x, y, z, w, h, d, r = 8) {
    return mesh(
      p,
      geo(
        ["b", w, h, d, r].join(),
        () => new RoundedBoxGeometry(w, h, d, 3, r),
      ),
      c,
      x,
      y,
      z,
    );
  }
  function tube(p, c, x, y, z, rad, h, axis = "y", top = rad) {
    const o = mesh(
      p,
      geo(
        ["c", rad, h, top].join(),
        () => new T.CylinderGeometry(top, rad, h, 56),
      ),
      c,
      x,
      y,
      z,
    );
    if (axis === "z") o.rotation.x = pi / 2;
    if (axis === "x") o.rotation.z = -pi / 2;
    return o;
  }
  function ring(p, c, x, y, z, r, w, axis = "z") {
    const o = mesh(
      p,
      geo(["t", r, w].join(), () => new T.TorusGeometry(r, w, 12, 56)),
      c,
      x,
      y,
      z,
    );
    if (axis === "y") o.rotation.x = pi / 2;
    if (axis === "x") o.rotation.y = pi / 2;
    return o;
  }
  function wire(p, c, points, width) {
    const spline = new T.CatmullRomCurve3(
      points.map((a) => new T.Vector3(...a)),
    );
    return mesh(
      p,
      new T.TubeGeometry(
        spline,
        Math.max(32, points.length * 2),
        width,
        9,
        false,
      ),
      c,
    );
  }
  function shape(p, c, xy, x, y, z, d = 8, r = 2) {
    const s = new T.Shape(xy.map((v) => new T.Vector2(...v)));
    s.closePath();
    return mesh(
      p,
      new T.ExtrudeGeometry(s, {
        depth: d,
        bevelThickness: r,
        bevelSize: r,
        bevelSegments: 4,
      }),
      c,
      x,
      y,
      z,
    );
  }
  function bolt3(p, x, y, z, size, color = lemon) {
    const pts = [
      [-0.1, 0.49],
      [0.43, 0.49],
      [0.083, 0.116],
      [0.365, 0.116],
      [-0.32, -0.49],
      [-0.094, -0.095],
      [-0.42, -0.095],
    ].map(([a, b]) => [a * size, b * size]);
    return shape(
      p,
      color,
      pts,
      x,
      y,
      z,
      Math.max(size * 0.068, 2),
      size * 0.025,
    );
  }
  function pig() {
    const root = group(),
      body = group(root, 0, -12);
    ball(body, 0xff4584, -10, 0, 0, 139, 103, 92);
    ball(body, 0xff739b, 69, 2, 0, 93, 93, 90);
    const nose = group(body, 154, -11, 0);
    nose.rotation.y = pi / 2;
    ball(nose, 0xe03569, 0, 0, 0, 53, 39, 23);
    ball(nose, 0xff638a, 0, 0, 9, 51, 36, 21);
    for (const s of [-1, 1]) {
      ball(nose, plum, s * 19, 1, 29, 8, 14, 4);
      const ear = group(body, 49, 79, 53 * s);
      ear.rotation.z = 0.23;
      ear.rotation.x = s * 0.29;
      ball(ear, 0xff577e, 0, 0, 0, 33, 49, 22);
      ball(ear, 0xb82557, 0, 2, s * 13, 23, 35, 12);
      ball(ear, 0xff7299, 0, 0, s * 17, 18, 28, 8);
      ball(body, black, 127, 24, s * 63, 12, 16, 12);
      ball(body, white, 136, 30, s * 69, 4.1);

      ball(body, 0xff4c76, 94, -8, s * 86, 15, 9, 3);
      wire(
        body,
        plum,
        [
          [126, -28, s * 49],
          [116, -40, s * 52],
          [102, -38, s * 59],
        ],
        2.5,
      );
    }
    wire(
      body,
      0xff739b,
      [
        [-126, 3, 0],
        [-162, 14, 0],
        [-167, 40, 0],
        [-145, 44, 0],
        [-144, 23, 4],
        [-175, 20, 6],
        [-191, 34, 8],
      ],
      6,
    );
    for (const s of [-1, 1]) {
      const flank = group(body, -51, 0, s * 89);
      flank.rotation.y = s > 0 ? -0.2 : Math.PI + 0.2;
      tube(flank, 0xb70e57, 0, 0, 0, 32, 8, "z");
      ring(flank, gold, 0, 0, 5, 29, 4);
      bolt3(flank, 0, 0, 6, 40);
    }
    const key = group(body, -58, 95, 0);
    tube(key, bronze, 0, 1, 0, 26, 12);
    tube(key, gold, 0, 27, 0, 10, 51);
    for (const s of [-1, 1]) ring(key, lemon, s * 22, 61, 0, 21, 7);
    box(root, plum, 0, -94, 0, 201, 22, 121, 11);
    for (const x of [-82, 79]) tube(root, steel, x, -108, 0, 12, 142, "z");
    const wheels = [];
    for (const x of [-82, 79])
      for (const s of [-1, 1]) {
        const w = group(root, x, -108, s * 62);
        ring(w, ink, 0, 0, -s * 12, 32, 7);
        tube(w, bronze, 0, 0, -s * 15, 23, 5, "z");
        wheels.push(w);
        tube(w, ink, 0, 0, 0, 39, 29, "z");
        ring(w, 0x493268, 0, 0, s * 12, 32, 7);
        tube(w, gold, 0, 0, s * 17, 25, 9, "z");
        ball(w, bronze, 0, 0, s * 22, 10, 10, 5);
        ball(w, ivory, 0, 17, s * 22, 4);
      }
    return { root, body, key, wheels };
  }
  function hat() {
    const root = group();
    // Tapered, crooked velvet crown.
    const rows = [
      [0, -40, 112],
      [-2, 5, 91],
      [-4, 53, 72],
      [7, 96, 55],
      [26, 130, 38],
      [58, 145, 24],
      [88, 139, 14],
      [113, 119, 1],
    ];
    const v = [],
      idx = [];
    rows.forEach(([x, y, r], j) => {
      for (let i = 0; i < 56; i++) {
        const a = (i / 56) * 2 * pi;
        v.push(
          x + Math.cos(a) * r,
          y + Math.sin(2 * a) * r * 0.025,
          Math.sin(a) * r,
        );
        if (j) {
          let b = (j - 1) * 56 + i,
            e = (j - 1) * 56 + ((i + 1) % 56);
          idx.push(b, b + 56, e, e, b + 56, e + 56);
        }
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    mesh(root, geo, violet);
    ball(root, 0x7137e8, 0, -41, 0, 164, 22, 148);
    ring(root, gold, 0, -41, 0, 161, 3, "y").scale.y = 0.91;
    tube(root, ink, 0, -6, 0, 106, 38, "y", 92);
    for (const y of [-21, 11])
      ring(root, gold, 0, y, 0, y < 0 ? 104 : 93, 3, "y");
    box(root, gold, 0, -3, 102, 58, 47, 14, 7);
    box(root, ink, 0, -3, 110, 39, 28, 6, 3);
    box(root, lemon, 10, -3, 116, 29, 7, 5, 3);
    tube(root, black, 0, -62, 0, 98, 4);
    for (const x of [-1, 1])
      for (const a of [0.62, 0.86, 1.1]) {
        ball(root, gold, x * 100 * Math.sin(a), -6, 100 * Math.cos(a), 4);
      }
    ball(root, lemon, 110, 121, 0, 11);
    ring(root, bronze, 110, 112, 0, 8, 2);
    box(root, lemon, 110, 91, 0, 17, 17, 12, 3).rotation.z = pi / 4;
    for (const [x, y, z, s] of [
      [-25, 53, 69, 14],
      [26, 77, 64, 10],
      [4, 98, 57, 6],
    ]) {
      box(root, lemon, x, y, z, s, s, 4, 1).rotation.z = pi / 4;
    }
    return root;
  }
  function parchment() {
    const root = group(),
      paper = box(root, ivory, 0, 0, 0, 742, 192, 15, 7);
    const ends = [-1, 1].map((s) => {
      const g = group(root, 375 * s);
      tube(g, 0xffcd83, 0, 0, 0, 24, 209);
      for (const y of [-109, 109]) {
        tube(g, bronze, 0, y, 0, 27, 13);
        tube(g, gold, 0, y + Math.sign(y) * 6, 0, 26, 10);
        ball(g, gold, 0, y * 1.13, 0, 13, 11, 13);
      }
      return g;
    });
    const seal = group(root, 0, 0, 45);
    for (const s of [-1, 1])
      box(seal, ruby, s * 13, -32, -5, 20, 50, 6).rotation.z = s * 0.31;
    ring(seal, 0xca1634, 0, 0, 0, 29, 7);
    tube(seal, ruby, 0, 0, 0, 28, 11, "z");
    ring(seal, plum, 0, 0, 7, 18, 2);
    bolt3(seal, 0, 0, 8, 25, gold);
    return { root, paper, ends, seal };
  }
  function bomb() {
    const root = group(),
      shell = group(root);
    ball(shell, 0x191839, 0, -22, 0, 135);
    const badge = group(shell, 9, -28, 123);
    badge.rotation.y = 0.095;
    badge.rotation.z = -0.085;
    function triangle(mat, r, z, round) {
      shape(
        badge,
        mat,
        [
          [0, r],
          [-r, -0.68 * r],
          [r, -0.68 * r],
        ],
        0,
        0,
        z,
        5,
        round,
      );
    }
    triangle(black, 67, 0, 13);
    triangle(gold, 65, 6, 11);
    triangle(0x30122b, 54, 13, 7);
    box(badge, lemon, 0, 12, 21, 13, 40, 9, 4);
    ball(badge, lemon, 0, -24, 24, 8);
    ring(shell, 0x474568, 0, -22, 0, 134, 2, "y").rotation.z = -0.13;
    const top = group(shell, 49, 88, 0);
    top.rotation.z = -0.42;
    tube(top, ink, 0, 1, 0, 50, 30);
    ring(top, bronze, 0, 4, 0, 49, 3, "y");
    for (let i = 0; i < 14; i++) {
      const a = (i * pi) / 7;
      box(top, steel, 47 * Math.cos(a), 1, 47 * Math.sin(a), 9, 15, 9, 3);
    }
    ring(top, steel, 0, 12, 0, 45, 5, "y");
    tube(top, gold, 0, 20, 0, 32, 15);
    tube(top, bronze, 0, 27, 0, 20, 6);
    const fuse = group(root, 62, 118, 0);
    wire(
      fuse,
      0xf5ae63,
      [
        [0, 0, 0],
        [20, 35, 0],
        [54, 41, 0],
        [86, 19, 0],
      ],
      8,
    );
    for (let i = 0; i < 5; i++)
      ball(fuse, bronze, 14 + i * 14, [26, 38, 43, 41, 33][i], 7, 4, 3, 3);
    const flame = group(fuse, 86, 20, 0);
    ball(flame, 0xfe4306, 0, 15, 0, 23, 28, 21);
    const glow = document.createElement("canvas");
    glow.width = glow.height = 128;
    const cc = glow.getContext("2d"),
      g = cc.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [t, col] of [
      [0, "#fffdae"],
      [0.24, "#ffb400be"],
      [0.52, "#ff480045"],
      [1, "#ff280000"],
    ])
      g.addColorStop(t, col);
    cc.fillStyle = g;
    cc.fillRect(0, 0, 128, 128);
    const glowMap = new T.CanvasTexture(glow),
      halo = new T.SpriteMaterial({
        map: glowMap,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      });
    const light = new T.Sprite(halo);
    light.position.set(0, 20, 25);
    light.scale.set(162, 162, 1);
    flame.add(light);
    materials.set("halo", halo);
    materials.set("haloMap", glowMap);
    tube(flame, 0xff5818, 0, 38, 0, 20, 49, "y", 1).rotation.z = -0.16;
    ball(flame, lemon, 0, 11, 14, 11, 20, 8);
    const smoke = group(root);
    ball(smoke, 0xb2b1d1, 0, 0, 0, 121, 112, 102);
    for (let i = 0; i < 10; i++) {
      let a = (2 * pi * i) / 10;
      ball(
        smoke,
        0xb2b1d1,
        102 * Math.cos(a),
        83 * Math.sin(a),
        20 * Math.sin(a * 4),
        60 + 12 * Math.cos(3 * a),
      );
    }
    const burnt = group(root);
    wire(
      burnt,
      0x49405d,
      [
        [-88, 0, 0],
        [-44, 16, 0],
        [19, 4, 0],
        [65, 24, 0],
      ],
      11,
    );
    ball(burnt, 0xff781d, 66, 23, 0, 8);
    return { root, shell, fuse, flame, smoke, burnt };
  }
  function throne() {
    const root = group(),
      base = group(root, 0, -166, 0),
      seat = group(root);
    for (let i = 0; i < 3; i++) {
      box(base, violet, 0, 16 + 31 * i, 0, 320 - i * 42, 33, 200 - i * 24, 11);
      box(base, gold, 0, 27 + 31 * i, 0, 322 - i * 42, 8, 204 - i * 24, 4);
    }
    box(seat, gold, 0, 40, -55, 218, 218, 56, 28);
    ball(seat, gold, 0, 133, -55, 108, 44, 27);
    box(seat, 0x7625ae, 0, 41, -21, 179, 187, 27, 14);
    ball(seat, 0x8327bd, 0, 128, -23, 86, 28, 12);
    box(seat, gold, 0, -54, 0, 255, 42, 165, 14);
    box(seat, violet, 0, -30, 10, 202, 32, 131, 15);
    for (const s of [-1, 1]) {
      box(seat, gold, 115 * s, -12, 28, 37, 93, 105, 14);
      ball(seat, lemon, s * 114, 33, 66, 23);
      for (const y of [63, 92, 121]) ball(seat, lemon, 96 * s, y, -27, 6);
      box(seat, bronze, s * 111, -61, 56, 33, 30, 44);
    }
    for (const side of [-1, 1]) {
      tube(seat, gold, side * 111, 70, -40, 14, 137);
      ring(seat, bronze, side * 111, 130, -40, 14, 3, "y");
      ball(seat, lemon, side * 111, 146, -40, 17);
      box(seat, ruby, side * 114, 5, 83, 20, 20, 10, 3).rotation.z = pi / 4;
      for (let j = 0; j < 4; j++)
        ball(seat, lemon, side * (36 + j * 22), -55, 84, 5);
    }
    const crown = group();
    shape(
      crown,
      gold,
      [
        [-68, 32],
        [-28, 1],
        [0, 49],
        [28, 1],
        [68, 32],
        [56, -29],
        [-56, -29],
      ],
      0,
      0,
      0,
      14,
      4,
    );
    for (const x of [-68, 0, 68]) ball(crown, lemon, x, x ? 33 : 51, 8, 10);
    box(crown, lemon, 0, -28, 12, 126, 17, 17);
    box(crown, ruby, 0, -7, 22, 19, 19, 9, 4).rotation.z = pi / 4;
    for (const s of [-1, 1]) {
      box(crown, 0x4af2ff, s * 40, -9, 21, 11, 11, 8, 2).rotation.z = pi / 4;
      ball(crown, lemon, s * 22, -29, 21, 4);
    }
    return { root, base, seat, crown };
  }
  function coin() {
    const root = group();
    tube(root, 0xe68c11, 0, 0, 0, 137, 31, "z");
    for (const side of [-1, 1])
      for (let i = 0; i < 40; i++) {
        const a = (i * pi) / 20;
        ball(root, lemon, 117 * Math.sin(a), 117 * Math.cos(a), 18 * side, 3.8);
      }
    for (let i = 0; i < 64; i++) {
      const a = (i * pi) / 32;
      box(
        root,
        lemon,
        137 * Math.sin(a),
        137 * Math.cos(a),
        0,
        6,
        3.5,
        26,
        1.4,
      ).rotation.z = -a;
    }
    for (const s of [-1, 1]) {
      ring(root, lemon, 0, 0, s * 14, 128, 10);
      ring(root, bronze, 0, 0, s * 16, 110, 3);
      ring(root, lemon, 0, 0, s * 16, 105, 3);
    }
    for (const s of [-1, 1]) {
      const arr = group(root);
      arr.rotation.z = s === 1 ? 0 : pi;
      const pts = [
        [-73, 19],
        [27, 19],
        [27, 0],
        [77, 34],
        [27, 72],
        [27, 51],
        [-73, 51],
      ];
      shape(arr, 0x90360c, pts, 0, -6, 16, 7, 4);
      shape(arr, lemon, pts, 0, 0, 21, 10, 3);
    }
    box(root, bronze, 0, -4, -20, 148, 42, 16, 7);
    box(root, lemon, 0, 2, -27, 146, 40, 11, 5);
    return root;
  }
  function chair() {
    const root = group(),
      seat = group(root),
      lights = [],
      springs = [];
    box(root, plum, 0, 25, -61, 247, 265, 90, 43);
    box(root, ruby, 0, 44, -20, 222, 215, 73, 35);
    box(root, 0xbb1129, 0, 55, 7, 203, 177, 49, 22);
    for (let i = -1; i <= 1; i++)
      box(root, 0xfb2035, i * 64, 56, 17, 68, 154, 47, 22);
    box(root, gold, 0, 128, 38, 146, 52, 15, 7);
    for (const s of [-1, 1]) {
      tube(root, ink, 0 + s * 134, -29, 91, 20, 10, "z");
      ring(root, gold, s * 134, -29, 97, 18, 3);
      bolt3(root, s * 134, -29, 98, 23);
      box(root, bronze, s * 78, -146, 89, 116, 7, 8, 3);
      for (const y of [0, 1, 2, 3])
        box(root, lemon, s * (40 + 25 * y), -146, 94, 12, 5, 4, 2);
    }
    for (const x of [-32, 32])
      for (const y of [35, 82]) ball(root, 0xaf0827, x, y, 40, 7, 7, 5);
    box(root, ink, 0, -146, 0, 302, 35, 175, 16);
    box(root, gold, 0, -133, 0, 295, 11, 166, 5);
    for (const s of [-1, 1]) {
      const spring = group(root, s * 76, -130, 28);
      springs.push(spring);
      wire(
        spring,
        steel,
        Array.from({ length: 85 }, (_, i) => [
          Math.cos(i * 0.32) * 23,
          i * 0.92,
          Math.sin(i * 0.32) * 24,
        ]),
        5,
      );
      box(root, plum, 133 * s, -14, 0, 61, 116, 178, 28);
      box(root, red, 133 * s, 16, 10, 68, 77, 189, 33);
      box(root, gold, 132 * s, -22, 86, 41, 12, 10);
    }
    box(seat, plum, 0, -53, 17, 226, 43, 163, 19);
    box(seat, red, 0, -31, 17, 226, 53, 171, 24);
    box(root, ink, 0, 128, 41, 134, 41, 19, 9);
    for (const x of [-40, 0, 40])
      lights.push(ball(root, lemon, x, 128, 54, 13, 12, 7));
    return { root, seat, springs, lights };
  }
  function safe() {
    const root = group(),
      door = group(root, -123, 0, 99);
    box(root, 0x554685, 0, 0, 0, 272, 264, 187, 28);
    box(root, steel, 0, 0, 21, 260, 254, 163, 19);
    box(root, ink, 0, 0, 100, 226, 228, 16);
    for (const y of [-76, -53, -30]) tube(root, gold, 20, y, 111, 52, 21);
    box(door, 0x9197cd, 121, 0, 26, 248, 241, 46, 18);
    box(door, 0x534988, 121, 0, 54, 213, 205, 19);
    tube(door, ink, 121, 0, 75, 69, 29, "z");
    ring(door, gold, 121, 0, 94, 58, 9);
    for (let i = 0; i < 3; i++)
      box(door, lemon, 121, 0, 99, 124, 12, 16, 6).rotation.z = (i * pi) / 3;
    ball(door, gold, 121, 0, 114, 24, 24, 16);
    for (const x of [38, 203])
      for (const y of [-83, 83]) {
        ball(door, steel, x, y, 66, 8);
        box(door, ink, x, y, 74, 10, 2, 2, 1).rotation.z = 0.4;
      }
    for (const y of [-76, 76]) tube(door, gold, 2, y, 41, 15, 51);
    return { root, door };
  }
  function tax() {
    const root = group(),
      folder = group(root),
      lid = group(folder, -117, 0, 34);
    box(folder, 0xf7a02b, 0, 0, 0, 249, 293, 25, 12);
    box(folder, gold, 68, 150, 0, 112, 34, 19, 9);
    box(folder, ivory, 0, 0, 17, 218, 267, 9, 4);
    box(folder, steel, 0, 128, 23, 96, 30, 14, 5);
    for (let i = 0; i < 7; i++)
      box(
        folder,
        i === 0 ? teal : 0x968b90,
        i === 0 ? -28 : 0,
        87 - i * 23,
        24,
        i === 0 ? 116 : 171,
        7,
        4,
        2,
      );
    box(lid, 0xff9632, 119, 0, 0, 247, 293, 19, 9);
    box(lid, bronze, 119, -48, -11, 220, 163, 9, 4);
    box(lid, 0xffc33f, 119, -52, -18, 220, 158, 9, 4);
    box(lid, ivory, 119, -14, -27, 97, 39, 9, 4);
    for (const x of [72, 90, 110, 145, 156])
      box(lid, bronze, x, -14, -33, 6, 24, 4, 1);
    for (const y of [-100, 100]) ring(folder, steel, -110, y, 39, 19, 6, "y");
    for (const x of [-30, 30]) ball(folder, ink, x, 128, 31, 5);
    box(lid, ivory, 118, 46, 13, 163, 88, 9, 4);
    for (let i = 0; i < 3; i++)
      box(lid, bronze, 118, 68 - 20 * i, 21, 115, 6, 6);
    const calc = group(root, 245, -25, 59),
      keys = [];
    box(calc, 0x493586, 0, 0, 0, 186, 246, 61, 26);
    box(calc, lilac, 0, 8, 22, 181, 228, 38, 18);
    box(calc, ink, 0, 72, 44, 147, 56, 13, 6);
    box(calc, 0xb3efd9, 0, 72, 51, 131, 42, 6, 3);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        keys.push(
          box(
            calc,
            j === 3 ? gold : i === 0 ? violet : white,
            -54 + 36 * j,
            13 - i * 33,
            51,
            31,
            26,
            23,
            6,
          ),
        );
    keys.forEach((g, i) => {
      const dark = i % 4 === 3 || i < 4 ? ink : 0x493586;
      box(g, dark, 0, 0, 12, i % 4 === 3 ? 15 : 9, 3, 2, 1);
      if (i % 4 === 3 && i !== 7) box(g, dark, 0, 0, 12, 3, 15, 2, 1);
    });
    box(calc, ink, 0, 114, 15, 124, 12, 13, 4);
    const paper = group(calc, 0, 113, 6);
    box(paper, white, 0, 67, 0, 112, 140, 6, 3);
    for (let i = 0; i < 7; i++)
      box(paper, 0x675e84, 0, 17 + i * 17, 5, i === 6 ? 55 : 82, 5, 3, 1);
    const stamp = group(root);
    box(stamp, ink, 0, -40, 0, 199, 31, 89, 12);
    box(stamp, ruby, 0, -26, 0, 202, 25, 96, 10);
    tube(stamp, bronze, 0, -8, 0, 41, 24);
    tube(stamp, gold, 0, 7, 0, 34, 14);
    tube(stamp, ruby, 0, 33, 0, 23, 49, "y", 34);
    ball(stamp, red, 0, 68, 0, 64, 43, 54);
    return { root, folder, lid, calc, keys, paper, stamp };
  }
  const tokens = Array.from({ length: 12 }, () => {
    const root = group();
    for (let i = 0; i < 4; i++) {
      tube(root, gold, 0, i * 12, 0, 43, 11);
      ring(root, lemon, 0, i * 12 + 3, 0, 41, 3, "y");
    }
    return root;
  });
  const props = {
    pig: pig(),
    hat: hat(),
    scroll: parchment(),
    bomb: bomb(),
    throne: throne(),
    coin: coin(),
    chair: chair(),
    safe: safe(),
    tax: tax(),
    tokens,
    roots,
    surface,
    gold,
    lemon,
    ink,
  };
  function dispose() {
    const all = new Set();
    for (const root of roots) {
      root.traverse((o) => {
        if (o.geometry) all.add(o.geometry);
      });
      root.removeFromParent();
    }
    all.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }
  return { ...props, dispose };
}
