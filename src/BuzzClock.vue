<script setup>
import { ref, watch } from "vue";
import { state as room, role } from "./session";

// Each snapshot includes server time remaining, including after a reconnect.
const seconds = ref(0);
const outline = ref(null);
watch(
  [() => room.value?.buzzLeft, () => room.value?.paused, outline],
  ([left, paused, line], _, cleanup) => {
    if (left == null) return;
    seconds.value = Math.ceil(left / 1000);
    if (paused) return;
    const end = performance.now() + left;
    const tick = setInterval(() => {
      seconds.value = Math.max(0, Math.ceil((end - performance.now()) / 1000));
    }, 100);
    const animation =
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      line?.animate(
        [
          { strokeDashoffset: 1 - left / room.value.buzzLimit },
          { strokeDashoffset: 1 },
        ],
        { duration: left, fill: "forwards" },
      );
    cleanup(() => {
      clearInterval(tick);
      if (animation) animation.cancel();
    });
  },
  { immediate: true },
);
</script>
<template>
  <span v-if="room.buzzLeft != null" class="buzz-time" role="timer"
    >{{ seconds }} с</span
  >
  <Teleport v-if="role === 'tv'" to=".tv">
    <div class="answer-frame" aria-hidden="true">
      <svg v-if="!room.paused">
        <rect ref="outline" pathLength="1" />
      </svg>
    </div>
  </Teleport>
</template>
<style>
.buzz-time {
  display: inline-block;
  min-width: 3.2ch;
  font-variant-numeric: tabular-nums;
  font-weight: 900;
}
.answer-frame {
  --rim: clamp(4px, 0.7vmin, 10px);
  --curve: clamp(16px, 3.6vmin, 44px);
  position: fixed;
  pointer-events: none;
  z-index: 2;
  inset: 1.45vmin;
  border-radius: var(--curve);
  box-shadow: 0 0 0 calc(var(--rim) / 2) #ba8c25;
}
.answer-frame::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow:
    inset 0 0 2.4vmin #ffbf0040,
    0 0 1.7vmin #ffd64160;
  animation: ready-pulse 1.8s ease-in-out infinite alternate;
}
.answer-frame svg {
  display: block;
  overflow: visible;
  width: 100%;
  height: 100%;
}
.answer-frame rect {
  width: 100%;
  height: 100%;
  rx: var(--curve);
  fill: none;
  stroke: var(--gold);
  stroke-width: var(--rim);
  stroke-linecap: round;
  stroke-dasharray: 1;
}
@keyframes ready-pulse {
  from {
    opacity: 0.32;
  }
  to {
    opacity: 1;
  }
}
</style>
