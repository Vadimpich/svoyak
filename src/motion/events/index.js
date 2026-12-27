import * as T from "three";
import { makeProps } from "./objects.js";
import { direct } from "./direct.js";
import { painter } from "./draw.js";
import { signal, eventTime } from "./clips.js";

// The Vue wrapper owns the frame clock, context loss and reduced-motion fallback.
export function createEvents(canvas, { canvas3d, width, onLoss }) {
  const now = () => performance.now();
  const gl = new T.WebGLRenderer({
    canvas: canvas3d,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  gl.domElement.addEventListener("webglcontextlost", onLoss);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-960, 960, 540, -540, 1, 4000);
  camera.position.z = 2000;

  const props = makeProps(scene),
    images = new Map(),
    ctx = canvas.getContext("2d");
  let room,
    started = 0,
    signature = "",
    holder,
    previous,
    dead = false;
  function resize(w) {
    canvas.width = Math.max(16, Math.round(w / 16) * 16);
    canvas.height = (canvas.width * 9) / 16;
    gl.setSize(canvas.width, canvas.height, false);
  }
  resize(width);
  function update(next) {
    if (dead) return;

    const id = signal(next);
    if (!id) {
      room = null;
      signature = "";
      holder = previous = undefined;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      gl.clear();
      return;
    }
    const e = next.event;
    if (id !== signature) {
      if (e.kind === "bomb") {
        if (e.stage === "intro" || room?.event?.kind !== "bomb")
          holder = undefined;
        previous = e.previousActor ?? (holder === e.actor ? undefined : holder);
        holder = e.actor;
      } else holder = previous = undefined;
      started = now() - eventTime(e, e.remainingMs ?? next.remainingMs);
      signature = id;
    } else if (e.stage === "challenge" || e.stage === "flipping") {
      // Fresh server timestamps may advance playback, never rewind the same cue.
      started = Math.min(
        started,
        now() - eventTime(e, e.remainingMs ?? next.remainingMs),
      );
    }
    room = next;
    for (const url of images.keys())
      if (!room.players.some((p) => p.avatar === url)) images.delete(url);
    for (const p of room.players) {
      const photo = p.photo ?? p.Photo ?? p.avatar;
      if (!photo || images.has(photo)) continue;
      if (p.image?.naturalWidth) {
        images.set(photo, p.image);
        continue;
      }
      const im = new Image();
      im.crossOrigin = "anonymous";
      images.set(photo, im);
      im.src = photo;
    }
  }
  function render(ms = now() - started) {
    if (dead || !room) return;
    const e = room.event;
    // Keep timed hand-offs locked to the server. Give untimed reveals a longer
    // wind-up, and let the props keep moving after their action has settled.
    const real = Math.max(0, ms / 1000);
    const rate = ["challenge", "flipping"].includes(e.stage)
      ? 1
      : e.outcome === "skip"
        ? 1
        : 0.71;
    const t = real * rate;
    const { draw } = direct(props, room, t, previous, false, false);
    choreography(props, e, t, real);
    gl.render(scene, camera);
    ctx.save();
    ctx.scale(canvas.width / 1920, canvas.height / 1080);
    ctx.clearRect(0, 0, 1920, 1080);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 162, 1920, 702);
    ctx.clip();

    const paint = painter(ctx, images);
    for (const fn of draw) fn({ ...paint, c: ctx });
    ctx.restore();
    ctx.restore();
    return ms;
  }
  function dispose() {
    update(null);
    dead = true;
    gl.domElement.removeEventListener("webglcontextlost", onLoss);
    props.dispose();
    gl.dispose();
    images.clear();
  }
  return { resize, update, render, dispose };
}

// Secondary motion is a pure function of cue time, so scrubbing, pausing and
// playing the same frame on TV and in the gallery all produce the same pose.
function choreography(props, e, t, clock) {
  const { pig, throne, bomb, chair, hat, tax, coin } = props;
  const { kind, stage, outcome } = e;
  const intro = stage === "intro" || stage === "offer";
  const ask = stage === "question";
  const settle = Math.exp(-2.8 * t);
  const breath = Math.sin(clock * 2.35);
  const lean = Math.sin(clock * 1.65);
  if (kind === "pig") {
    const travel =
      stage === "challenge" ? Math.sin(Math.PI * Math.min(1, t / 2)) : 0;
    pig.root.rotation.y += 0.13 * lean + 0.32 * travel;
    pig.root.position.y += 4 * breath + 39 * travel;
    pig.root.position.z += 98 * travel;
    pig.body.rotation.z += 0.025 * breath + 0.07 * travel * Math.sin(6 * t);
    pig.key.rotation.y += 0.22 * Math.sin(3 * clock);
  } else if (kind === "curse") {
    hat.rotation.y += 0.29 * lean;
    hat.rotation.z += 0.065 * Math.sin(clock * 2);
    hat.position.y += 8 * breath;
    hat.position.z += 42 * lean;
  } else if (kind === "bomb") {
    bomb.flame.scale.multiplyScalar(
      0.94 + 0.095 * Math.sin(9 * clock) + 0.055 * Math.sin(13 * clock),
    );
    bomb.flame.rotation.z += 0.14 * Math.sin(clock * 6);
    bomb.root.rotation.y += 0.15 * lean;
    if (outcome === "exploded") {
      bomb.smoke.rotation.y = 0.5 * t;
      bomb.smoke.rotation.z = 0.31 * t;
    } else if (intro || ask) {
      bomb.root.rotation.z += 0.067 * breath;
      bomb.root.position.y += 4 * breath;
    }
  } else if (kind === "king") {
    throne.root.rotation.y = 0.48 * settle + 0.105 * lean;
    throne.crown.rotation.y +=
      0.28 * lean + (intro ? 1.9 * Math.exp(-2.2 * t) : 0);
    throne.crown.position.y += 6 * breath;
    throne.crown.rotation.z += 0.065 * lean;
  } else if (kind === "chair") {
    chair.root.rotation.y += 0.15 * lean - (intro ? 0.81 * settle : 0);
    chair.root.rotation.z += 0.08 * Math.sin(9 * t) * Math.exp(-1.85 * t);
    if (stage === "choice")
      props.safe.door.rotation.y = -0.3 - 0.24 * Math.sin(clock * 2);
  } else if (kind === "swap" && stage === "flipping") {
    coin.rotation.z += 0.23 * Math.sin(Math.PI * t);
    coin.position.z += 160 * Math.sin((Math.PI * t) / 2);
  } else if (kind === "tax") {
    tax.root.rotation.y = 0.11 * lean - (intro ? 0.94 * settle : 0);
    tax.root.rotation.x = 0.06 * breath;
    tax.root.position.y += 4 * breath;
  }
}
