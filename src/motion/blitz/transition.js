import * as T from "three";
import { mesh, smooth } from "./graphics.js";

// Hold exactly one previous frame for the short radial or diagonal transition.
// Both the live scene and this texture are in display space.
export function makeTransition(renderer, overlay) {
  const u = {
    old: { value: null },
    amount: { value: 0 },
    variant: { value: 0 },
    accent: { value: new T.Color() },
  };
  const sheet = mesh(
    overlay,
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      vertexShader:
        "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}",
      fragmentShader: `
    varying vec2 v;uniform sampler2D old;uniform float amount,variant;uniform vec3 accent;
    void main(){
      vec2 uv=v;
      float radius=length((v-vec2(.5,.57))*vec2(1.7778,1.));
      float dist=radius;
      if(variant>0.5)dist=(v.x+.18*(1.-v.y))*.94;
      if(variant>1.5)dist=abs(v.x-.5)*1.76+abs(v.y-.5)*.49;
      float front=amount*1.41-.075;
      float d=dist-front;
      if(d<-.17)discard;
      uv=vec2(.5)+(uv-.5)*(1.-.025*amount);
      vec3 prev=texture2D(old,uv).rgb;
      float edge=1.-smoothstep(-.002,.002,d);
      vec3 color=mix(prev,accent,edge);
      color=mix(color,vec3(.233,.133,.82),1.-smoothstep(-.012,-.009,d));
      color+=accent*.65*(1.-smoothstep(.0,.002,abs(d+.048)));
      gl_FragColor=vec4(color,smoothstep(-.078,-.027,d));
    }`,
    }),
  );
  sheet.frustumCulled = false;
  sheet.renderOrder = 999;
  sheet.visible = false;
  let length = 0;
  function start(mode, color, previousReady) {
    sheet.visible = false;
    length = 0;
    if (!previousReady) return;
    const { width, height } = renderer.domElement;
    if (
      !u.old.value ||
      width !== u.old.value.image.width ||
      height !== u.old.value.image.height
    ) {
      u.old.value?.dispose();
      u.old.value = new T.FramebufferTexture(width, height);
      u.old.value.minFilter = u.old.value.magFilter = T.LinearFilter;
    }
    renderer.copyFramebufferToTexture(u.old.value);
    u.accent.value.set(color).convertLinearToSRGB();
    u.variant.value =
      mode === "final"
        ? 2
        : ["music", "cat", "intro", "board", "question"].includes(mode)
          ? 1
          : 0;
    length = u.variant.value === 0 ? 0.34 : 0.46;
  }
  return {
    start,
    update(t) {
      sheet.visible = t < length;
      if (sheet.visible) u.amount.value = smooth(t, 0, length);
    },
    dispose() {
      u.old.value?.dispose();
    },
  };
}
