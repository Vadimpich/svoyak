<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from "vue";
import { createWheel } from "./blitz/wheel";
import { createSounds } from "./blitz/sounds";
const props = defineProps({
  number: Number,
  stage: String,
  remaining: Number,
  muted: Boolean,
  paused: Boolean,
  volume: { type: Number, default: 100 },
  time: Number,
});
const canvas = ref(),
  failed = ref(false);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const audio = createSounds();
let scene, observer, frame, start, last;
function draw() {
  if (!scene || failed.value) return;
  const spinning = props.stage === "spinning",
    preview = props.time != null;
  const t = preview
    ? props.time
    : spinning && !reduced.matches
      ? Math.min(7, (performance.now() - start) / 1000)
      : props.stage === "result"
        ? 7
        : 0;
  scene.render(t, props.number, t === 0);
  if (!preview && spinning && !reduced.matches && !props.paused && t < 7) {
    for (const [at, name, rate] of [
      [0.08, "roll", 0.74],
      [4.8, "click", 1.3],
      [5.29, "click", 1.17],
      [5.67, "click", 1],
      [6.02, "click", 0.86],
      [6.32, "click", 0.8],
    ]) {
      if (last < at && t >= at) audio.sample({ name, rate, volume: 0.48 });
    }
    last = t;
    frame = requestAnimationFrame(draw);
  }
}
function reset() {
  cancelAnimationFrame(frame);
  start = performance.now() - (7000 - (props.remaining ?? 7000));
  last = Math.max(0, 7 - (props.remaining ?? 7000) / 1000);
  if (props.stage === "result")
    audio.sample({ name: "tokens", rate: 1.04, volume: 0.53 });
  draw();
}
watch(() => props.stage, reset);
watch(() => props.paused, reset);
watch(
  () => props.volume,
  (v) => audio.level(v),
  { immediate: true },
);
watch(() => props.time, draw);
watch(
  () => props.muted,
  (v) => audio.mute(v),
  { immediate: true },
);
onMounted(() => {
  try {
    scene = createWheel(canvas.value);
    observer = new ResizeObserver(() => {
      scene.resize();
      cancelAnimationFrame(frame);
      draw();
    });
    observer.observe(canvas.value);
    reset();
  } catch (err) {
    console.warn("Рулетка без WebGL", err);
    failed.value = true;
  }
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  observer?.disconnect();
  scene?.dispose();
  audio.stop();
});
</script>
<template>
  <div class="wheel-view">
    <canvas
      v-show="!failed"
      ref="canvas"
      aria-label="Колесо рулетки"
      @webglcontextlost="failed = true"
    ></canvas>
    <strong v-if="failed">{{
      stage === "spinning"
        ? "Колесо вращается…"
        : stage === "result"
          ? number
          : "Красное · Чёрное · Зеро"
    }}</strong>
  </div>
</template>
<style scoped>
.wheel-view {
  width: 100%;
  height: min(64vh, 47vw);
  display: grid;
  place-items: center;
  min-width: 0;
}
.wheel-view canvas {
  width: 100%;
  height: 100%;
  display: block;
  min-width: 0;
  min-height: 0;
}
.scene-screen .wheel-view {
  position: absolute;
  inset: 0;
  height: 100%;
}
@media (max-aspect-ratio: 1/1) {
  .wheel-view {
    height: min(42vh, 77vw);
  }
}
</style>
