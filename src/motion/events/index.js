import * as T from "three";
import { makeProps } from "./objects.js";
import { direct } from "./direct.js";
import { painter } from "./draw.js";
import { describe, signal, eventTime } from "./clips.js";

// The Vue wrapper owns the frame clock, context loss and reduced-motion fallback.
export function createEvents(canvas, { width, onLoss }) {
  const now = () => performance.now();
  const gl = new T.WebGLRenderer({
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
    dead = false,
    dirty = true,
    lastSample = -1;
  function resize(w) {
    dirty = true;
    canvas.width = Math.max(16, Math.round(w / 16) * 16);
    canvas.height = (canvas.width * 9) / 16;
    gl.setSize(canvas.width, canvas.height, false);
  }
  resize(width);
  function update(next) {
    if (dead) return;
    dirty = true;
    const id = signal(next);
    if (!id) {
      room = null;
      signature = "";
      holder = previous = undefined;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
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
      im.onload = () => {
        if (!dead) {
          dirty = true;
        }
      };
      images.set(photo, im);
      im.src = photo;
    }
  }
  function render(ms = now() - started) {
    if (dead || !room) return;
    const cue = describe(room.event);
    const elapsed = Math.max(
      0,
      Math.min(ms, cue.limitMs ?? (cue.loop ? Infinity : cue.durationMs)),
    );
    const sample = elapsed;
    if (lastSample === sample && !dirty) return elapsed;
    dirty = false;
    lastSample = sample;

    const content = direct(props, room, elapsed / 1000, previous, false, false);
    const { draw } = content;

    gl.render(scene, camera);
    ctx.save();
    ctx.scale(canvas.width / 1920, canvas.height / 1080);
    ctx.clearRect(0, 0, 1920, 1080);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 162, 1920, 702);
    ctx.clip();
    ctx.drawImage(gl.domElement, 0, 0, 1920, 1080);

    const paint = painter(ctx, images);
    for (const fn of draw) fn({ ...paint, c: ctx });
    ctx.restore();
    ctx.restore();
    return elapsed;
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
