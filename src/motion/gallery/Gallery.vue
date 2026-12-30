<script setup>
import { computed, ref, onMounted, onBeforeUnmount, nextTick } from "vue";
import {
  Zap,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Repeat,
  ChevronDown,
  Clapperboard,
} from "lucide-vue-next";
import { groups, items, sample } from "./catalog.js";
import { createQuizStage } from "../blitz/stage.js";
import { createEvents } from "../events/index.js";
import { createSounds } from "../blitz/sounds.js";
import Wheel from "../Wheel.vue";
import { reveal, spinBoundary, spinAudio } from "../blitz/slots.js";
import "../fonts.css";
import "./gallery.css";

const [, kind, tag] = location.hash.split("/");
const current = ref(items.findIndex((i) => i.id === kind));
if (current.value < 0) current.value = 0;
const item = computed(() => items[current.value]);
const variants = computed(() => item.value.variants);
const choice = ref(
  variants.value.find((v) => v.id === tag)?.id || variants.value[0].id,
);
const variant = computed(
  () => variants.value.find((v) => v.id === choice.value) || variants.value[0],
);
const duration = computed(() => variant.value.duration);
const stage = ref(),
  screen = ref(),
  text = ref(),
  objects = ref(),
  quiz = ref();
const elapsed = ref(0),
  playing = ref(!matchMedia("(prefers-reduced-motion: reduce)").matches),
  loop = ref(true),
  muted = ref(true),
  full = ref(false),
  error = ref(false),
  speed = ref(1);
const compact = ref(false),
  caption = ref(""),
  sounds = createSounds();
let eventLayer,
  gameLayer,
  observer,
  frame,
  previous,
  ready = false,
  signature = "",
  resume = false,
  disposed = false;
const fmt = (t) => "0:" + String(Math.floor(t)).padStart(2, "0");
function fail(err) {
  console.warn("Не удалось показать сцену", err);
  error.value = true;
  playing.value = false;
  sounds.stop();
  cancelAnimationFrame(frame);
}
function layout() {
  const area = stage.value;
  const narrow =
    area.clientWidth < 600 && area.clientHeight > area.clientWidth * 0.89;
  if (narrow !== compact.value) {
    compact.value = narrow;
    signature = "";
  }
  const w = Math.min(
    area.clientWidth * (narrow && item.value.id === "casino" ? 1.68 : 1),
    (area.clientHeight * 16) / 9,
  );
  screen.value.style.width = w + "px";
  const resolution = Math.max(
    16,
    Math.round(Math.min(w * devicePixelRatio, 1800) / 16) * 16,
  );
  if (eventLayer && text.value.width !== resolution)
    eventLayer.resize(resolution);
  if (gameLayer && quiz.value.width !== resolution)
    gameLayer.resize(resolution);
}
function paint() {
  if (!ready || error.value) return;
  try {
    if (item.value.id === "roulette") {
      if (signature !== "roulette") {
        signature = "roulette";
        layout();
        screen.value.style.opacity = "1";
        text.value.hidden = objects.value.hidden = quiz.value.hidden = true;
      }
      caption.value = "";
      return;
    }
    const s = sample(item.value.id, choice.value, elapsed.value);
    const id = [current.value, choice.value, s.id].join("/");
    const entering = !signature;
    if (id !== signature) {
      signature = id;
      layout();
      caption.value = s.label || "";
      quiz.value.hidden = !!s.room;
      objects.value.hidden = text.value.hidden = !s.room;
      if (s.room) {
        eventLayer ??= createEvents(text.value, {
          canvas3d: objects.value,
          width: 1280,
          onLoss: fail,
        });
        eventLayer.update(s.room);
      } else {
        gameLayer ??= createQuizStage(quiz.value);
        gameLayer.cue(s.mode, { ...s.data, compact: compact.value }, false);
      }
      layout();
    }
    if (compact.value && item.value.id === "casino") {
      const result =
        s.data.event.stage === "result" && s.time >= reveal - spinBoundary;
      caption.value = result
        ? choice.value === "win"
          ? "Джекпот!  +900"
          : "Не повезло  −100"
        : s.data.event.stage === "offer"
          ? "Маша  ·  1 200 баллов"
          : "Маша  ·  Ставка 100";
    }
    const local = s.time;
    const end =
      s.duration === Infinity ? duration.value : (s.duration ?? duration.value);
    const fade = loop.value
      ? Math.min(elapsed.value / 0.2, (duration.value - elapsed.value) / 0.22)
      : elapsed.value / 0.2;
    const mix =
      s.room && choice.value === "all"
        ? Math.min(
            local / 0.16,
            !loop.value && duration.value - elapsed.value < 0.19
              ? 1
              : (end - local) / 0.18,
          )
        : 1;
    const alpha = playing.value ? Math.max(0, Math.min(1, fade, mix)) : 1;
    screen.value.style.opacity = String(alpha * alpha * (3 - 2 * alpha));
    if (s.room) eventLayer.render(local * 1000);
    else gameLayer.render(local);
    if (entering) previous = performance.now();
  } catch (e) {
    fail(e);
  }
}
function tick(now) {
  if (!playing.value || disposed) return;
  const dt = Math.max(0, Math.min(0.055, (now - previous) / 1000));
  previous = now;
  const from = elapsed.value;
  elapsed.value += dt * speed.value;
  if (elapsed.value >= duration.value) {
    if (loop.value) {
      elapsed.value = 0;
      signature = "";
      sounds.stop();
    } else {
      elapsed.value = duration.value;
      playing.value = false;
    }
  }
  if (!muted.value) {
    const crossed = (t) => from < t && elapsed.value >= t;
    if (item.value.id === "roulette") {
      if (crossed(0.08))
        sounds.sample({ name: "roll", rate: 0.74, volume: 0.48 });
      if (crossed(7)) sounds.sample({ name: "tokens", rate: 1, volume: 0.53 });
    } else if (item.value.id === "casino") {
      for (const effect of spinAudio(null))
        if (crossed(1.12 + effect.time)) sounds.sample(effect);
      for (const effect of spinAudio(choice.value === "win" ? 0 : 4))
        if (crossed(1.12 + spinBoundary + effect.time)) sounds.sample(effect);
    } else if (crossed(0.22)) {
      const s = sample(item.value.id, choice.value, elapsed.value);
      if (s.data) sounds.play(s.mode, s.data.streaks[0], s.data.before[0]);
    }
  }
  paint();
  if (playing.value) frame = requestAnimationFrame(tick);
}
function play(value) {
  cancelAnimationFrame(frame);
  sounds.stop();
  playing.value = value;
  if (value && elapsed.value >= duration.value) elapsed.value = 0;
  paint();
  previous = performance.now();
  if (value && ready && !error.value) frame = requestAnimationFrame(tick);
}
function replay() {
  signature = "";
  elapsed.value = 0;
  play(true);
}
function select(index, option) {
  current.value = (index + items.length) % items.length;
  choice.value = option || variants.value[0].id;
  history.replaceState(
    null,
    "",
    "#motion/" + item.value.id + "/" + choice.value,
  );
  replay();
  nextTick(() =>
    document
      .querySelector('.scene-pick[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
  );
}
function seek(e) {
  sounds.stop();
  elapsed.value = Number(e.target.value);
  paint();
}
function sound() {
  muted.value = !muted.value;
  sounds.mute(muted.value);
}
async function fullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen();
  else if (document.querySelector(".showroom").requestFullscreen)
    await document.querySelector(".showroom").requestFullscreen();
  else full.value = !full.value;
}
function onFull() {
  full.value = !!document.fullscreenElement;
}
function keyboard(e) {
  if (e.target.matches("select,input") || e.metaKey || e.ctrlKey || e.altKey)
    return;
  if (e.key === "ArrowRight") select(current.value + 1);
  else if (e.key === "ArrowLeft") select(current.value - 1);
  else if (e.code === "Space") {
    e.preventDefault();
    play(!playing.value);
  } else if (e.key === "Escape" && full.value) full.value = false;
}
onMounted(async () => {
  document.title = "Анимации · Своя Игра";
  document.addEventListener("keydown", keyboard);
  document.addEventListener("fullscreenchange", onFull);
  await Promise.allSettled(
    ["Text", "Title"].map((name) =>
      document.fonts.load("800 32px " + name, "Аa7"),
    ),
  );
  if (disposed) return;
  ready = true;
  observer = new ResizeObserver(() => {
    layout();
    if (!playing.value) paint();
  });
  observer.observe(stage.value);
  if (!playing.value) elapsed.value = duration.value * 0.68;
  play(playing.value);
  document
    .querySelector('.scene-pick[aria-current="true"]')
    ?.scrollIntoView({ block: "nearest" });
});
onBeforeUnmount(() => {
  disposed = true;
  cancelAnimationFrame(frame);
  observer?.disconnect();
  sounds.stop();
  eventLayer?.dispose();
  gameLayer?.dispose();
  document.removeEventListener("keydown", keyboard);
  document.removeEventListener("fullscreenchange", onFull);
});
</script>
<template>
  <div class="gallery">
    <header>
      <div class="logo">
        <Zap fill="currentColor" :stroke-width="2.8" /><span
          >Своя <b>Игра</b></span
        >
      </div>
      <h1>Галерея анимаций</h1>
      <a class="demo-only" href="/#demo" target="_blank" rel="noopener"
        ><Clapperboard />Демо игры</a
      >
    </header>
    <div class="catalog">
      <fieldset v-for="group in groups" :key="group.label">
        <legend>{{ group.label }}</legend>
        <button
          v-for="entry in group.items"
          :key="entry.id"
          :data-scene="entry.id"
          class="scene-pick"
          :aria-current="entry.id === item.id"
          @click="select(items.indexOf(entry))"
        >
          <component :is="entry.icon" />{{ entry.title
          }}<span v-if="entry.id === item.id" class="playing-mark"
            ><Play fill="currentColor"
          /></span>
        </button>
      </fieldset>
    </div>
    <main class="showroom" :class="{ expanded: full }">
      <div class="scene-heading">
        <h2>{{ item.title }}</h2>
        <div v-if="variants.length === 2" class="variant-toggle">
          <button
            v-for="v in variants"
            :key="v.id"
            :aria-pressed="v.id === choice"
            @click="select(current, v.id)"
          >
            {{ v.label }}
          </button>
        </div>
        <label v-else-if="variants.length > 1" class="variant-select">
          <select
            aria-label="Этап анимации"
            :value="choice"
            @change="select(current, $event.target.value)"
          >
            <option v-for="v in variants" :key="v.id" :value="v.id">
              {{ v.label }}
            </option></select
          ><ChevronDown />
        </label>
      </div>
      <div
        class="projection"
        :class="{ narrow: compact && item.id === 'casino' }"
        ref="stage"
        @dblclick="fullscreen"
      >
        <div class="scene-screen" ref="screen">
          <canvas ref="objects" hidden></canvas>
          <canvas ref="text" hidden></canvas>
          <canvas ref="quiz" hidden @webglcontextlost="fail"></canvas>
          <Wheel
            v-if="item.id === 'roulette'"
            :time="elapsed"
            :number="{ red: 23, black: 8, zero: 0 }[choice]"
            muted
          />
          <span v-if="caption" class="scene-caption">{{ caption }}</span>
        </div>
        <p v-if="error" role="alert">
          Для просмотра нужен WebGL 2. Проверьте аппаратное ускорение браузера и
          обновите страницу.
        </p>
      </div>
      <div class="transport">
        <div class="scrub">
          <span>{{ fmt(elapsed) }}</span>
          <div
            class="timeline"
            :style="{ '--pct': (elapsed / duration) * 100 + '%' }"
          >
            <input
              aria-label="Позиция в анимации"
              type="range"
              min="0"
              :max="duration"
              step="0.001"
              :value="elapsed"
              @pointerdown="
                resume = playing;
                play(false);
              "
              @pointerup="
                if (resume) play(true);
                resume = false;
              "
              @pointercancel="resume = false"
              @input="seek"
            />
          </div>
          <span>{{ fmt(duration) }}</span>
        </div>
        <div class="deck">
          <div>
            <button
              aria-label="Повторить сначала"
              title="Повторить сначала"
              @click="replay"
            >
              <RotateCcw />
            </button>
            <button
              aria-label="Зациклить"
              title="Зациклить"
              :aria-pressed="loop"
              @click="loop = !loop"
            >
              <Repeat />
            </button>
            <label class="speed"
              ><select
                aria-label="Скорость"
                v-model.number="speed"
                @change="sounds.stop()"
              >
                <option
                  v-for="v in [0.5, 0.75, 1, 1.25, 1.5]"
                  :key="v"
                  :value="v"
                >
                  {{ v }}×
                </option>
              </select></label
            >
          </div>
          <div>
            <button aria-label="Предыдущая сцена" @click="select(current - 1)">
              <SkipBack fill="currentColor" />
            </button>
            <button
              class="toggle-play"
              :aria-label="playing ? 'Пауза' : 'Воспроизвести'"
              @click="play(!playing)"
            >
              <component :is="playing ? Pause : Play" fill="currentColor" />
            </button>
            <button aria-label="Следующая сцена" @click="select(current + 1)">
              <SkipForward fill="currentColor" />
            </button>
          </div>
          <div>
            <button
              :aria-label="muted ? 'Включить звук' : 'Выключить звук'"
              @click="sound"
            >
              <component :is="muted ? VolumeX : Volume2" />
            </button>
            <button
              :aria-label="
                full ? 'Выйти из полноэкранного режима' : 'На весь экран'
              "
              @click="fullscreen"
            >
              <component :is="full ? Minimize : Maximize" />
            </button>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
