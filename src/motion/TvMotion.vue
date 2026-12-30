<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from "vue";
import { createEvents } from "./events/index.js";
import { modes, signal } from "./events/clips.js";
import { createQuizStage } from "./blitz/stage.js";
import { createSounds } from "./blitz/sounds.js";
import { cueFor } from "./cues.js";
import { createRoster } from "./blitz/roster.js";
import "./fonts.css";

const props = defineProps({ room: Object, muted: Boolean, analyser: Object });
let roster;
const strip = ref(),
  frame = ref(),
  events = ref(),
  objects = ref(),
  quiz = ref(),
  seconds = ref(null);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const sounds = createSounds();
watch(
  () => props.room.effects,
  (v) => sounds.level(v ?? 100),
  { immediate: true },
);
watch(
  () => props.muted,
  (value) => sounds.mute(value),
  { immediate: true },
);
let root,
  observer,
  mounted = false,
  failed = false,
  special,
  blitz,
  active,
  key,
  raf,
  start;
const colors = ["#ff6ec9", "#c1ff3d", "#75edff", "#ffcc4b", "#b899ff"];
const images = new Map();
function playersOf(room) {
  for (const image of root.querySelectorAll(".avatar img")) {
    if (image.naturalWidth) images.set(image.getAttribute("src"), image);
  }
  for (const url of images.keys())
    if (!room.players.some((p) => p.Avatar === url)) images.delete(url);
  return room.players.map((p, i) => ({
    ...p,
    name: p.Name,
    score: p.Score,
    avatar: p.Avatar,
    color: colors[i % colors.length],
    photo: p.Avatar,
    image: images.get(p.Avatar),
  }));
}
function snapshot(s, e = s.event) {
  return {
    ...s,
    event: e,
    players: playersOf(s),
    topic: s.question?.topic,
    respondent: s.winner,
    questionId: s.questionIndex,
    correctAnswer: s.question?.answer,
    externalMedia: true,
  };
}
function layout() {
  if (!active) return;
  const header = root.querySelector("header"),
    footer = root.querySelector("footer");
  const top = header.offsetTop + header.offsetHeight + 6;
  let bottom = footer
    ? footer.offsetTop - 6
    : root.clientHeight - header.offsetTop;
  const mode = active.mode;
  // Keep the native audio prompt, play button and live event receipts below the scene.
  if (["cat", "music"].includes(mode))
    bottom = root.querySelector(
      ":scope > :is(main,section):not([inert])",
    ).offsetTop;
  const crop = modes[mode] ? 0.65 : mode === "final" ? 0.94 : 0.78;
  const width = Math.max(
    16,
    Math.min(root.clientWidth * 0.96, ((bottom - top) * 16) / 9 / crop),
  );
  const height = ((width * 9) / 16) * crop;
  const y = top + (bottom - top - height) / 2;
  const css = frame.value.style;
  css.width = width + "px";
  css.height = height + "px";
  css.top = y + "px";
  css.setProperty("--shift", modes[mode] ? "-15%" : (crop - 1) * 50 + "%");
  root.style.setProperty("--media-width", width * 0.59 + "px");
  root.style.setProperty("--media-top", y + height * 0.04 + "px");
  root.style.setProperty("--media-height", height * 0.76 + "px");
  const resolution =
    Math.round(Math.min(1920, width * devicePixelRatio) / 16) * 16;
  if ((modes[mode] ? events : quiz).value.width !== resolution)
    (modes[mode] ? special : blitz).resize(resolution);
}
function stop() {
  cancelAnimationFrame(raf);
  sounds.stop();
  special?.update(null);
  active = null;
  seconds.value = null;
  root.style.removeProperty("--native-opacity");
  delete root.dataset.motion;
  delete root.dataset.media;
}
function fallback(error) {
  if (failed) return;
  failed = true;
  roster?.dispose();
  stop();
  console.warn("Анимации ТВ недоступны", error);
}
function render(now) {
  try {
    if (!active) return;
    const t = Math.max(0, (now - start) / 1000);
    if (active.duration) {
      const fadeIn = active.enter ? t / 0.38 : 1;
      const fadeOut =
        (active.duration - t) / Math.min(0.78, active.duration / 2);
      const blend = Math.min(1, Math.max(0, Math.min(fadeIn, fadeOut)));
      const opacity = blend * blend * (3 - 2 * blend);
      frame.value.style.opacity = String(opacity);
      const reveal =
        active.reaction && active.mode !== "buzz" && fadeIn < 1
          ? 0
          : 1 - opacity;
      root.style.setProperty("--native-opacity", String(reveal));
    }
    if (t >= active.duration) {
      stop();
      return;
    }
    if (modes[active.mode]) special.render();
    else blitz.render(active.reaction ? t * 0.72 : t);
    if (active.mode !== "cat" && ["offer", "choice"].includes(active.stage))
      seconds.value = Math.max(0, Math.ceil(20 - t));
    raf = requestAnimationFrame(render);
  } catch (error) {
    fallback(error);
  }
}
function sync(s, prev) {
  if (!mounted || failed) return;
  if (reduced.matches || s.paused) {
    stop();
    roster?.update(null, s);
    key = null;
    return;
  }
  try {
    if (s.players.some((p) => p.Streak >= 2))
      roster ??= createRoster(strip.value);
    roster?.update(root.querySelector("footer"), s);
    const e = s.event;
    const id = JSON.stringify([
      s.code,
      s.demo,
      s.phase,
      s.round,
      s.page,
      s.questionIndex,
      s.frame,
      s.winner,
      signal(s),
      e?.kind,
      e?.id,
      e?.stage,
    ]);
    if (prev && id === key) {
      if (e && modes[e.kind]) special.update(snapshot(s));
      return;
    }
    key = id;
    const next = cueFor(s, prev);
    if (!next) {
      stop();
      return;
    }
    if (active?.mode === "music" && next.mode === "music") return;
    const useEvents = !!modes[next.mode];
    const continuous =
      active && !modes[active.mode] && !useEvents && active.mode !== next.mode;
    next.reaction = ["buzz", "correct", "wrong"].includes(next.mode);
    next.enter = !continuous && (next.reaction || next.mode === "final");
    cancelAnimationFrame(raf);
    sounds.stop();
    seconds.value = null;
    const sameEvent =
      active?.mode === next.mode && e && prev?.event?.id === e.id;
    next.sceneTime = sameEvent
      ? (active.sceneTime || 0) +
        Math.max(0, (performance.now() - start) / 1000)
      : 0;
    active = next;
    const duration = { opening: 2, spinning: 3, offer: 20, choice: 20 }[
      e?.stage
    ];
    const offset =
      duration && e.remainingMs != null
        ? Math.max(0, duration - e.remainingMs / 1000)
        : 0;
    if (useEvents) {
      special ??= createEvents(events.value, {
        canvas3d: objects.value,
        width: 1280,
        onLoss: fallback,
      });
      special.update(snapshot(s, next.skip || e));
    } else {
      special?.update(null);
      blitz ??= createQuizStage(quiz.value);
      const players = playersOf(s);
      const player = Math.max(
        0,
        players.findIndex((p) => p.ID === (next.id || e?.actor)),
      );
      const before = players.map(
        (p) => prev?.players.find((old) => old.ID === p.ID)?.Streak || 0,
      );
      const streaks = players.map((p) => p.Streak || 0);
      const milestone = next.mode === "correct" && streaks[player] >= 2;
      if (milestone) next.duration = 3.4;
      blitz.cue(
        next.mode,
        {
          ...next,
          event: e,
          players,
          player,
          before,
          streaks,
          milestone,
          analyser: props.analyser,
        },
        !!continuous,
      );
      if (next.mode === "casino" && e.stage !== "offer")
        sounds.spin({
          row: e.stage === "result" ? (e.outcome === "win" ? 0 : 4) : null,
        });
      else sounds.play(next.mode, streaks[player], before[player]);
    }
    root.style.removeProperty("--native-opacity");
    frame.value.style.opacity = "1";
    root.dataset.motion = next.mode;
    if (e?.stage === "question") root.dataset.media = "true";
    else delete root.dataset.media;
    events.value.hidden = objects.value.hidden = !useEvents;
    quiz.value.hidden = useEvents;
    layout();
    start = performance.now() - offset * 1000;
    render(performance.now());
    // Avoid counting the first shader compilation as elapsed animation.
    if (active && !useEvents && !duration) start = performance.now();
  } catch (error) {
    fallback(error);
  }
}
const resync = () => sync(props.room);
watch(() => props.room, sync, { flush: "post" });
onMounted(async () => {
  root = frame.value.parentElement;
  observer = new ResizeObserver(layout);
  observer.observe(root);
  reduced.addEventListener("change", resync);
  await Promise.allSettled(
    ["Title", "Text"].map((f) => document.fonts.load("800 32px " + f, "ЯA1")),
  );
  if (!frame.value) return;
  mounted = true;
  resync();
});
onBeforeUnmount(() => {
  mounted = false;
  observer.disconnect();
  reduced.removeEventListener("change", resync);
  stop();
  if (!failed) roster?.dispose();
  special?.dispose();
  blitz?.dispose();
});
</script>
<template>
  <canvas ref="strip" hidden class="roster-fire" aria-hidden="true"></canvas>
  <div ref="frame" class="tv-motion" aria-hidden="true">
    <canvas ref="objects" hidden></canvas>
    <canvas ref="events" hidden></canvas>
    <canvas ref="quiz" hidden @webglcontextlost="fallback"></canvas>
    <span v-if="seconds !== null">{{ seconds }} с</span>
  </div>
</template>
<style>
.roster-fire {
  position: absolute;
  pointer-events: none;
}
.tv .person .avatar {
  z-index: 1;
}
.tv .person .streak {
  background: var(--gold);
  color: var(--canvas);
  font-weight: 900;
  border-radius: 20px;
  padding: 0 0.45em;
  font-size: 0.81em;
}

.tv-motion {
  display: none;
  position: absolute;
  pointer-events: none;
  left: 50%;
  transform: translateX(-50%);
  overflow: hidden;
}
.tv-motion canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  transform: translateY(var(--shift));
}
.tv-motion span {
  position: absolute;
  right: 3%;
  top: 1%;
  color: var(--gold);
  font-weight: 900;
  font-size: 1.55em;
}
.tv[data-motion] > .tv-motion {
  display: block;
}
.tv[data-motion] > :is(main, section):not([inert]) {
  opacity: var(--native-opacity, 0) !important;
  pointer-events: none;
  animation: none;
}
.tv[data-motion="music"] > .tv-motion {
  animation: vinyl-arrive 0.75s ease-out backwards;
}
@keyframes vinyl-arrive {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.tv:is([data-motion="cat"], [data-motion="music"])
  > :is(main, section):not([inert]) {
  opacity: 1 !important;
  pointer-events: auto;
  flex: 0 0 auto;
  margin: auto auto 0;
  gap: 0.3em;
  padding: 0.45em 0 1em;
}
.tv[data-motion="cat"] .event-title svg,
.tv[data-motion="cat"] .event-panel:not([data-stage="offer"]) .event-title,
.tv[data-motion="music"] .question > svg {
  display: none;
}
.tv[data-motion="cat"] .event-title h1 {
  font-size: 1.8em;
}
.tv[data-motion="music"] .question h1 {
  font-size: min(2.1vw, 4vh);
}
.tv[data-media] > .question:not([inert]) {
  position: absolute;
  margin: 0;
  padding: 0;
  top: var(--media-top);
  height: var(--media-height);
  left: 50%;
  transform: translateX(-25%);
  width: var(--media-width);
  opacity: 1 !important;
  pointer-events: auto;
  z-index: 1;
  gap: 0.55em;
}
.tv[data-media] > footer {
  margin-top: auto;
}
.tv[data-media] .question :is(.event-caption, .signal) {
  display: none;
}
.tv[data-media] .question h1 {
  font-size: min(2.55vw, 4.2vh);
}
.tv[data-media] .question.visual h1,
.tv[data-media] .question h1.long {
  font-size: min(1.7vw, 3vh);
}
.tv[data-media] .question.visual :is(img, video) {
  max-height: 58%;
  min-height: 0;
  max-width: 95%;
  object-fit: contain;
}
</style>
