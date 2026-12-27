import * as T from "three";
import { mesh, smooth, mix, clamp, PI } from "./graphics.js";
import { streakInfo } from "./streak.js";

// Local-space turbulence is advected up from the curved edge. The text panel
// sits in front of this pass, so bright pixels never obscure a score.
const fireShader = `
varying vec2 uv0;
uniform float time, power, heat, width, fade, smoke, burst, ceiling;
uniform vec3 hot, mid, edge;
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 a=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 return mix(mix(hash(a),hash(a+vec2(1.,0.)),u.x),mix(hash(a+vec2(0.,1.)),hash(a+vec2(1.,1.)),u.x),u.y);
}
void main(){
 vec2 p=vec2((uv0.x-.5)*(width+114.),uv0.y*360.-93.);
 vec2 q=abs(p)-vec2(width*.5-47.,0.);
 float d=length(max(q,0.))+min(max(q.x,q.y),0.)-47.;
 if(d < -4.)discard;
 float side=max(abs(p.x)-width*.5+14.,0.);
 float h=max(p.y-44.,0.);
 float peak=(36.+power*102.+burst*24.)*heat;
 float t=time*(1.46+power*.65);
 float dy=h/(peak+1.);
 float drift=noise(vec2(p.x*.019,t+h*.018))-.5;
 float wave=noise(vec2(p.x*.032+drift*.85,p.y*.015-t));
 float x=p.x+(wave-.5)*(19.+dy*33.)+drift*dy*27.;
 vec2 f=vec2(x*.037,p.y*.013-t*1.95);
 float n=noise(f)*.59+.25*noise(f*2.15+vec2(t*.3,-t))+.16*noise(f*4.4-t*.36);
 float pockets=noise(vec2(p.x*.012,t*.6))-.5;
 float top=smoothstep(-20.,40.,p.y);
 float reach=mix(max(2.,11.*heat),peak,top);
 float cost=max(0.,d)*.98/(reach+.1)+side*.023*top;
 float a=1.29*n+.29+(.65+.2*power)*pockets-cost-.23*(1.-power);
 a+=.35*exp(-abs(d)*.15);
 float alpha=smoothstep(.04,.40,a)*smoothstep(.0,.17,heat);
 vec3 c=mix(edge,mid,smoothstep(.06,.57,a));
 c=mix(c,hot,smoothstep(.55,1.08,a));
 c=mix(c,vec3(1.),smoothstep(1.1,1.46,a));
 float glow=exp(-abs(d)/max(1.,heat*23.))*.66*(1.-alpha);
 float rim=1.-smoothstep(1.,4.,abs(d));
 c=mix(c,hot,rim);
 float opacity=(alpha+glow)*fade*(1.-smoothstep(ceiling-22.,ceiling,p.y));
 c=mix(c,edge,glow);
 float steam=smoothstep(.12,.42,n-dy*.02-side*.021)*exp(-h/66.)*top*smoke*.58;
 c=mix(c,vec3(.69,.7,.84),steam/(opacity+steam+.0001));
 gl_FragColor=vec4(c,clamp(opacity+steam,0.,1.));
}
`;
const vert =
  "varying vec2 uv0; void main(){uv0=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
export function fire(parent, width, id) {
  const u = {
    ceiling: { value: 0 },
    width: { value: width },
    time: { value: 0 },
    heat: { value: 0 },
    power: { value: 0 },
    fade: { value: 0 },
    smoke: { value: 0 },
    burst: { value: 0 },
  };
  for (const key of ["hot", "mid", "edge"]) u[key] = { value: new T.Color() };
  const sheet = mesh(
    parent,
    new T.PlaneGeometry(width + 114, 360),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: vert,
      fragmentShader: fireShader,
      transparent: true,
      depthWrite: false,
    }),
    0,
    87,
    -6,
  );
  sheet.renderOrder = -3;
  let colorKey = -1;
  function update(t, time, prev, n, opacity, cap) {
    const extinguish = n === 0 && prev >= 2;
    const rising = n > prev && n >= 2;
    const level = extinguish ? prev : n;
    sheet.visible = level >= 2 && opacity > 0 && (!extinguish || t < 1.17);

    if (!sheet.visible) return;
    if (colorKey !== level) {
      colorKey = level;
      const palette = streakInfo(level);
      for (const key of ["hot", "mid", "edge"])
        u[key].value.set(palette[key]).convertLinearToSRGB();
    }
    const progress = extinguish
      ? 1 - smooth(t, 0.06, 0.65)
      : rising
        ? smooth(t, 0.03, 0.44)
        : 1;
    const burst = rising ? Math.sin(PI * smooth(t, 0.04, 0.69)) : 0;
    const p = mix(
      clamp((prev - 2) / 5),
      clamp((level - 2) / 5),
      extinguish ? 1 : progress,
    );
    const heat = (rising && prev >= 2 ? 1 : progress) * cap;
    u.ceiling.value = 44 + 133 * cap;
    u.heat.value = heat;
    u.fade.value = opacity * (heat > 0 ? 1 : 0) * smooth(heat, 0, 0.24);
    u.time.value = time + id * 2.63;
    u.power.value = p;
    u.burst.value = burst;
    u.smoke.value = extinguish
      ? smooth(t, 0.09, 0.46) * (1 - smooth(t, 0.49, 1.15))
      : 0;
  }
  return update;
}
