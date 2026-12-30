<script setup>
import { ref, shallowRef, computed, watch, onBeforeUnmount } from "vue";
import {
  Monitor,
  Crown,
  Smartphone,
  Zap,
  RotateCcw,
  Play,
  Pause,
  ArrowRight,
  Hand,
  Trophy,
} from "lucide-vue-next";
import Screen from "./Screen.vue";
import portrait from "./masha.jpg";
import "./showcase.css";

document.title = "Демо игры · Своя Игра";
const screens = [
  {
    id: "display",
    title: "Телевизор",
    icon: Monitor,
    width: 1280,
    height: 720,
  },
  { id: "remote", title: "Ведущий", icon: Crown, width: 390, height: 844 },
  {
    id: "participant",
    title: "Игрок",
    icon: Smartphone,
    width: 390,
    height: 844,
  },
];
const urls = ref({ display: "/#tv" }),
  clients = shallowRef({}),
  run = ref(0);
const playing = ref(!matchMedia("(prefers-reduced-motion: reduce)").matches);
const zoom = ref(""),
  problem = ref(""),
  casinoDone = ref(false);
const room = computed(() => clients.value.remote?.data);
const participant = computed(() => {
  const player = clients.value.participant?.data;
  return player?.players.find((p) => p.ID === player.role);
});
const ready = computed(
  () =>
    screens.every(({ id }) => !!clients.value[id]) &&
    !!room.value?.players.length &&
    photoReady.value,
);
const photoReady = ref(false);
let timer, reaction, timeout;
function startTimeout() {
  timeout = setTimeout(() => {
    if (!ready.value)
      problem.value =
        "Не удалось подключить все экраны. Запустите демо заново.";
  }, 12000);
}
startTimeout();
function restart() {
  clearTimeout(timer);
  clearTimeout(reaction);
  clearTimeout(timeout);
  run.value++;
  zoom.value = problem.value = "";
  urls.value = { display: "/#tv" };
  clients.value = {};
  photoReady.value = casinoDone.value = false;
  playing.value = true;
  startTimeout();
}
async function receive(id, client) {
  const first = !clients.value[id];
  clients.value = { ...clients.value, [id]: client };
  const s = client.data;
  if (id === "display" && first) {
    urls.value.remote = "/#host/" + s.code + "/" + s.invite;
    urls.value.participant = "/#join/" + s.code;
  }
  if (id === "participant" && first) {
    const generation = run.value;
    try {
      const file = await fetch(portrait);
      if (!file.ok) throw Error();
      const blob = await file.blob();
      if (run.value !== generation) return;
      await client.uploadPhoto(blob);
      if (run.value === generation) photoReady.value = true;
    } catch {
      if (run.value === generation)
        problem.value = "Не удалось загрузить фото. Перезапустите демо.";
    }
  }
  if (id === "remote") {
    if (s.phase === "lobby") casinoDone.value = false;
    if (s.event?.kind === "casino") casinoDone.value = true;
  }
}

// The same WebSocket commands as the two phones. Follow the actual server
// phase so a manual answer or a delayed spin cannot advance the wrong card.
const step = computed(() => {
  if (!ready.value) return { text: "Подключаем телевизор и телефоны…" };
  const s = room.value,
    e = s.event,
    p = clients.value.participant.data;
  const host = (text, delay, action, args) => ({
    text,
    delay,
    action,
    args,
    device: "remote",
  });
  const player = (text, delay, action, args) => ({
    text,
    delay,
    action,
    args,
    device: "participant",
  });
  const hand = (text) => ({ text, manual: true });
  if (!participant.value) return hand("Игрок вышел. Начните демо заново.");
  if (s.demo || (e && e.kind !== "casino"))
    return hand("Управляйте событием с телефонов.");
  if (e) {
    if (e.stage === "offer") {
      if (p.role !== e.actor) return hand("Решение принимает выбранный игрок.");
      return player(
        "Маша выбирает ставку и запускает автомат.",
        4100,
        "acceptEvent",
        { stake: Math.min(100, e.limit) },
      );
    }
    if (e.stage === "spinning")
      return { text: "Барабаны крутятся. Ставка — " + e.amount + "." };
    return host("Результат ставки виден на всех трёх экранах.", 5100, "next");
  }
  switch (s.phase) {
    case "lobby":
      return host("Маша подключилась. Ведущий начинает игру.", 3200, "start");
    case "board": {
      if (casinoDone.value)
        return host("Ведущий подводит итоги игры.", 2800, "finish");
      const tile =
        s.board.find(
          (t) => !t.Used && t.Topic === "Космос" && t.Points === 200,
        ) || s.board.find((t) => !t.Used);
      if (s.played && participant.value.Score > 0)
        return host(
          "Ведущий запускает событие «Казино».",
          3400,
          "launchEvent",
          { id: "casino" },
        );
      if (!tile) return host("Ведущий завершает игру.", 3000, "finish");
      return host(
        "Ведущий выбирает «" + tile.Topic + "» за " + tile.Points + ".",
        5000,
        "pick",
        { index: tile.Index },
      );
    }
    case "reading":
      return host("Ответ пока видит только ведущий.", 4800, "open");
    case "open":
      return p.blocked
        ? host("Ведущий показывает ответ.", 3300, "show")
        : player("Маша нажимает кнопку «ЖМИ!»", 4600, "buzz");
    case "buzz":
      return host(
        "Игрок отвечает вслух. Ведущий проверяет ответ.",
        4100,
        "right",
      );
    case "answer":
      return host(
        s.winner
          ? "Ответ верный. Счёт обновился на всех экранах."
          : "Ведущий открывает правильный ответ.",
        4700,
        "next",
      );
    case "final":
      return { text: "Итоги партии. Можно сыграть ещё раз.", done: true };
  }
  return hand("Управляйте игрой с телефонов.");
});
function advance() {
  const { action, device, args } = step.value;
  if (!action || problem.value) return;
  const client = clients.value[device];
  if (client.data.epoch === room.value.epoch) client.send(action, args);
}
function manual() {
  playing.value = false;
  clearTimeout(timer);
  clearTimeout(reaction);
}
function toggle() {
  if (step.value.done || problem.value) restart();
  else if (playing.value) manual();
  else playing.value = true;
}
watch(
  () =>
    [
      ready.value,
      room.value?.epoch,
      playing.value,
      problem.value,
      step.value.action,
    ].join("/"),
  () => {
    clearTimeout(timer);
    clearTimeout(reaction);
    if (!ready.value || problem.value || !playing.value) return;
    if (step.value.manual || step.value.done) return manual();
    if (step.value.action) timer = setTimeout(advance, step.value.delay);
    if (room.value.phase === "answer" && room.value.winner) {
      reaction = setTimeout(
        () => clients.value.participant.send("react", { index: 1 }),
        1850,
      );
    }
  },
);
function escape(e) {
  if (e.key === "Escape") zoom.value = "";
}
window.addEventListener("keydown", escape);
onBeforeUnmount(() => {
  manual();
  clearTimeout(timeout);
  window.removeEventListener("keydown", escape);
});
</script>
<template>
  <div class="showcase">
    <div class="showcase-inner">
      <header>
        <div class="logo">
          <Zap fill="currentColor" :stroke-width="2.8" /><span
            >Своя <b>Игра</b></span
          >
        </div>
        <h1>Демо игры</h1>
        <div class="demo-tools">
          <button
            class="icon"
            aria-label="Начать демо заново"
            title="Начать демо заново"
            @click="restart"
          >
            <RotateCcw />
          </button>
          <button
            class="auto-btn"
            @click="toggle"
            :disabled="step.manual && !problem"
          >
            <component
              :is="playing && !problem ? Pause : Play"
              fill="currentColor"
            />
            {{
              problem || step.done ? "Ещё раз" : playing ? "Пауза" : "Автопоказ"
            }}
          </button>
        </div>
      </header>
      <main class="devices" :class="{ zoomed: zoom }">
        <Screen
          v-for="screen in screens"
          :key="run + screen.id"
          :screen="screen"
          :photo="screen.id === 'participant' ? participant?.Avatar : undefined"
          :url="urls[screen.id]"
          :loaded="!!clients[screen.id] && photoReady"
          :expanded="zoom === screen.id"
          @toggle="zoom = zoom === screen.id ? '' : screen.id"
          @state="receive(screen.id, $event)"
          @manual="manual"
        />
        <div class="direction">
          <component
            :is="
              step.done
                ? Trophy
                : step.device === 'participant'
                  ? Smartphone
                  : step.device === 'remote'
                    ? Crown
                    : Monitor
            "
          />
          <span aria-live="polite">{{ problem || step.text }}</span>
          <button
            v-if="step.action && !problem"
            aria-label="Следующий шаг"
            title="Следующий шаг"
            @click="advance"
          >
            <ArrowRight />
          </button>
        </div>
      </main>
      <div class="demo-note">
        <Hand />{{
          playing
            ? "Нажмите на любой экран, чтобы взять управление"
            : "Управляйте игрой прямо на экранах"
        }}
      </div>
    </div>
  </div>
</template>
