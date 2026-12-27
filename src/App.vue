<script setup>
import {
  defineAsyncComponent,
  shallowRef,
  ref,
  computed,
  watch,
  nextTick,
} from "vue";
import {
  Zap,
  Crown,
  Clapperboard,
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
  ArrowRight,
  Copy,
  Check,
  X,
  Music2,
  CircleHelp,
  UserRoundPlus,
  Trophy,
  Radio,
  Play,
  Monitor,
  Pencil,
} from "lucide-vue-next";
import {
  state as s,
  code,
  connect,
  role,
  send,
  go,
  winner,
  me,
  ranking,
  uploadPhoto,
  status,
  error,
} from "./session";
import { event as special, caption } from "./events";
import EventPanel from "./EventPanel.vue";
import EventResult from "./EventResult.vue";
import Board from "./Board.vue";
import Host from "./Host.vue";
import Avatar from "./Avatar.vue";
import PhotoPicker from "./PhotoPicker.vue";
import Reactions from "./Reactions.vue";
const TvMotion = defineAsyncComponent(() => import("./motion/TvMotion.vue"));
const analyser = shallowRef(null);
const draftPhoto = ref(null),
  preparing = ref(false),
  saving = ref(false);
async function savePhoto(blob) {
  if (saving.value) return;
  saving.value = true;
  try {
    await uploadPhoto(blob);
    modal.value = "";
  } catch (e) {
    error.value = e.message || "Не удалось сохранить фото";
  } finally {
    saving.value = false;
  }
}
watch(
  () => me.value?.ID,
  (id) => {
    if (id && draftPhoto.value) {
      savePhoto(draftPhoto.value);
      draftPhoto.value = null;
    }
  },
);
const name = ref(""),
  modal = ref(""),
  full = ref(false),
  muted = ref(false),
  copied = ref(false);
const tv = role === "tv",
  player = role === "player";
const base = computed(() => {
  // Use the server's LAN address, but keep phones on the same UI as the TV.
  const url = new URL(location.origin);
  if (s.value?.base) url.hostname = new URL(s.value.base).hostname;
  return url.origin;
});
const link = computed(() => base.value + "/#join/" + code.value);
const hostLink = computed(
  () => base.value + "/#host/" + code.value + "/" + s.value?.invite,
);
const qr = (url) => "/qr?link=" + encodeURIComponent(url);
const q = computed(() => s.value?.question);
const music = computed(() => q.value?.media?.startsWith("/media/audio/"));
const video = computed(() => q.value?.media?.startsWith("/media/video/"));
const clip = ref(null),
  mediaProblem = ref(false);
const playback = () => (video.value ? clip.value : audio.value);
const ready = computed(
  () =>
    s.value?.phase === "open" && !s.value.blocked && status.value === "online",
);
const active = computed(() => winner.value && winner.value.ID === me.value?.ID);
const audio = ref(null),
  needsPlay = ref(false);
let ctx;
function unlock() {
  if (!tv) return;
  if (window.AudioContext) {
    ctx ??= new AudioContext();
    ctx.resume();
    if (audio.value && !analyser.value) {
      const meter = ctx.createAnalyser();
      meter.fftSize = 512;
      ctx
        .createMediaElementSource(audio.value)
        .connect(meter)
        .connect(ctx.destination);
      analyser.value = meter;
    }
  }
  if (!audio.value?.src && audio.value) {
    audio.value.src =
      "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAACAgICA";
    audio.value.play().catch(() => {});
  }
}
function beep() {
  if (!ctx || muted.value) return;
  const osc = ctx.createOscillator(),
    gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(660, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.14);
  gain.gain.setValueAtTime(0.16, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.3);
}
async function play() {
  try {
    await playback().play();
    needsPlay.value = false;
  } catch (e) {
    if (e.name !== "AbortError") needsPlay.value = true;
  }
}
watch(
  () => s.value?.phase,
  (p, old) => {
    if (!tv) return;
    if (p === "buzz" && old) beep();
    if (p === "buzz" || p === "answer" || !q.value) {
      audio.value?.pause();
      clip.value?.pause();
      needsPlay.value = false;
    }
    if (old === "buzz" && p === "open" && (music.value || video.value)) play();
  },
);
watch(
  () => s.value?.replay,
  async () => {
    if (!tv) return;
    mediaProblem.value = false;
    needsPlay.value = false;
    if (!music.value && !video.value) return;
    await nextTick();
    const element = playback();
    if (!element || !q.value?.media) return;
    element.src = q.value.media;
    if (!["buzz", "answer"].includes(s.value.phase)) play();
  },
);
watch(
  () => s.value?.invite,
  (v) => {
    if (!v && s.value?.host) modal.value = "";
  },
);
document.addEventListener(
  "fullscreenchange",
  () => (full.value = !!document.fullscreenElement),
);
async function screen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    error.value = "Браузер не поддерживает полноэкранный режим";
  }
}
async function copy(url) {
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    const area = document.createElement("textarea");
    area.value = url;
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (!ok) {
      prompt("Скопируйте ссылку", url);
      return;
    }
  }
  copied.value = true;
  setTimeout(() => (copied.value = false), 1800);
}
function pair() {
  if (!s.value.invite) send("pair");
  modal.value = "host";
}
function buzz() {
  if (ready.value) {
    send("buzz");
    navigator.vibrate?.(45);
  }
}
const playerInfo = computed(() => {
  if (s.value.phase === "answer")
    return active.value ? "Верно!" : "Правильный ответ";
  if (special.value && s.value.blocked) return "Смотрите на ТВ";
  if (s.value.blocked) return "Вы уже отвечали";
  return {
    lobby: "Ждём начала игры",
    board: "Выбираем вопрос",
    reading: "Слушайте вопрос",
    open: "Можно отвечать!",
    buzz: active.value ? "Ваш ответ!" : "Отвечает " + winner.value?.Name,
  }[s.value.phase];
});
</script>
<template>
  <div
    :class="['shell', tv ? 'tv' : 'phone', s?.phase]"
    @pointerdown.once="unlock"
    @keydown.esc="modal = ''"
  >
    <header>
      <div class="logo">
        <Zap fill="currentColor" :stroke-width="2.8" /><span>СВО<b>як</b></span>
      </div>
      <span class="demo-label" v-if="s?.demo">ДЕМО</span>
      <nav v-if="tv">
        <a
          v-if="s?.phase === 'lobby'"
          class="icon"
          aria-label="Галерея анимаций"
          title="Галерея анимаций"
          href="/#motion/casino/win"
          target="_blank"
          rel="noopener"
          ><Clapperboard
        /></a>
        <button
          v-if="s && s.phase !== 'lobby'"
          class="icon"
          aria-label="Пульт"
          @click="pair"
        >
          <Crown />
        </button>
        <button class="icon" aria-label="Как играть" @click="modal = 'rules'">
          <CircleHelp />
        </button>
        <button
          class="icon"
          :aria-label="muted ? 'Включить звук' : 'Выключить звук'"
          @click="muted = !muted"
        >
          <VolumeX v-if="muted" /><Volume2 v-else />
        </button>
        <button class="icon" aria-label="На весь экран" @click="screen">
          <Minimize v-if="full" /><Maximize v-else />
        </button>
      </nav>
      <button
        v-else-if="me"
        class="badge profile"
        @click="modal = 'profile'"
        aria-label="Изменить фото"
      >
        <Avatar :player="me" /><span>{{ me.Name }}</span
        ><Pencil />
      </button>
      <span v-else-if="s" class="host-role">Ведущий</span>
    </header>
    <audio
      v-if="tv"
      ref="audio"
      @error="music && (mediaProblem = true)"
      :muted="muted"
      playsinline
    ></audio>
    <div
      v-if="status === 'retry' || (status === 'connecting' && s)"
      class="toast"
    >
      Восстанавливаем соединение…
    </div>
    <button v-if="error" class="toast" @click="error = ''">
      {{ error }} <X />
    </button>
    <form
      v-if="!s && player"
      class="join stack"
      @submit.prevent="connect(name)"
    >
      <h1>Вход в игру</h1>
      <PhotoPicker
        @change="(blob) => (draftPhoto = blob)"
        @busy="(v) => (preparing = v)"
      />
      <label
        >Код комнаты<input
          v-model="code"
          inputmode="numeric"
          pattern="[0-9]{4}"
          maxlength="4"
          placeholder="0000"
          required
      /></label>
      <label
        >Ваше имя<input
          v-model="name"
          maxlength="18"
          placeholder="Введите имя"
          required
      /></label>
      <button class="primary" :disabled="status !== 'idle' || preparing">
        Присоединиться <ArrowRight />
      </button>
      <button type="button" class="plain" @click="go('tv')">
        <Monitor /> Открыть экран ТВ
      </button>
    </form>
    <div v-else-if="!s" class="center">
      {{
        status === "idle"
          ? "Откройте пульт через QR-код на телевизоре"
          : "Подключаемся…"
      }}
    </div>
    <Host v-else-if="role === 'host'" />
    <template v-else-if="s.phase === 'final'">
      <section class="results" :class="{ many: ranking.length > 6 }">
        <img src="/win.png" alt="Як с кубком" />
        <div class="stack">
          <h1>Итоги игры</h1>
          <div v-for="(p, i) in ranking" :key="p.ID" class="row result">
            <Trophy v-if="p.Score === ranking[0].Score" /><span v-else>{{
              ranking.findIndex((x) => x.Score === p.Score) + 1
            }}</span
            ><Avatar :player="p" /><strong>{{ p.Name }}</strong
            ><b>{{ p.Score }}</b>
          </div>
        </div>
      </section>
    </template>
    <EventPanel v-else-if="player && s.phase === 'event'" :key="special.id" />
    <main v-else-if="player" class="player">
      <div class="score">
        <small>Ваш счёт</small><strong :key="me?.Score">{{ me?.Score }}</strong>
      </div>
      <div class="status" aria-live="polite">
        <EventResult v-if="special && s.phase === 'answer'" />
        <h2 v-else>{{ playerInfo }}</h2>
        <p v-if="special && s.phase !== 'answer'" class="event-caption">
          {{ caption }}
        </p>
        <p>
          {{
            s.phase === "answer"
              ? q.answer
              : q
                ? q.topic + " · " + q.points
                : "Комната " + s.code
          }}
        </p>
      </div>
      <button
        class="buzzer"
        :disabled="!ready"
        :class="{ active: active, ready }"
        @pointerdown.prevent="buzz"
        @click="
          (e) => {
            if (!e.detail) buzz();
          }
        "
      >
        <Zap fill="currentColor" />{{ active ? "Вы!" : "ЖМИ!" }}
      </button>
      <p>
        {{
          ready
            ? "Нажмите, чтобы ответить"
            : active && s.phase === "buzz"
              ? "Назовите ответ вслух"
              : "Смотрите на телевизор"
        }}
      </p>
    </main>
    <template v-else>
      <main v-if="s.phase === 'lobby'" class="hero">
        <div class="mascot">
          <img src="/yak.png" alt="Як нажимает кнопку" />
        </div>
        <section class="entry">
          <h1>Подключайтесь!</h1>
          <p>Наведите камеру телефона на QR-код</p>
          <div class="access">
            <button
              class="qr"
              aria-label="Увеличить QR-код"
              @click="modal = 'join'"
            >
              <img :src="qr(link)" alt="QR-код для игроков" />
            </button>
            <div class="details">
              <span>Код комнаты</span>
              <button
                class="digits"
                aria-label="Копировать ссылку игрока"
                @click="copy(link)"
              >
                {{ s.code }} <Check v-if="copied" /><Copy v-else />
              </button>
              <div class="divider"></div>
              <span>Или откройте на телефоне</span>
              <a :href="link" target="_blank" rel="noopener">{{
                base.split("//")[1]
              }}</a>
            </div>
          </div>
          <button class="primary host-button" @click="pair">
            <Crown />{{ s.host ? "Ведущий подключён" : "Я ведущий"
            }}<ArrowRight />
          </button>
        </section>
      </main>
      <EventPanel v-else-if="s.phase === 'event'" :key="special.id" />
      <Board v-else-if="s.phase === 'board'" />
      <main
        v-else
        class="question center"
        :class="{
          visual:
            (video || q.media?.startsWith('/media/image/')) &&
            s.phase !== 'answer',
        }"
        :key="s.phase === 'answer' ? 'answer' : 'ask'"
      >
        <strong class="event-caption" v-if="special && s.phase !== 'answer'">{{
          caption
        }}</strong>
        <div class="price">
          {{ q.topic }} <b>{{ q.points }}</b>
        </div>
        <template v-if="s.phase === 'answer'"
          ><small>Правильный ответ</small>
          <h1>{{ q.answer }}</h1>
          <EventResult v-if="special" />
          <div v-else-if="winner" class="signal">
            {{ winner.Name }} +{{ q.points }}
          </div></template
        >
        <template v-else>
          <video
            v-if="video"
            ref="clip"
            playsinline
            :muted="muted"
            @error="mediaProblem = true"
            aria-label="Видео к вопросу"
          ></video>
          <img
            v-else-if="q.media && !music"
            @error="mediaProblem = true"
            :src="q.media"
            alt="Иллюстрация к вопросу"
          />
          <p v-if="mediaProblem" role="alert">
            Браузер не смог открыть вложение
          </p>
          <button
            v-else-if="(music || video) && needsPlay"
            class="primary"
            @click="play"
          >
            <Play />Воспроизвести
          </button>
          <Music2 v-else-if="music" :size="72" />
          <h1 v-if="q.text" :class="{ long: q.text.length > 130 }">
            {{ q.text }}
          </h1>
          <div class="signal" :class="{ live: s.phase === 'open' }">
            <Radio v-if="s.phase === 'open'" />{{
              winner
                ? "Отвечает " + winner.Name
                : s.phase === "open"
                  ? "Можно отвечать!"
                  : video
                    ? "Смотрите видео"
                    : q.media && !music
                      ? "Рассмотрите изображение"
                      : "Слушайте вопрос"
            }}
          </div>
        </template>
      </main>
      <footer :class="{ crowd: s.players.length > 6 }">
        <div class="roster-head">
          <strong>Игроки</strong>
          <span>{{ s.players.length }} / 12</span>
        </div>
        <div v-if="!s.players.length" class="waiting">
          <i></i><i></i><i></i> Ждём игроков
        </div>
        <div v-else class="roster">
          <div
            class="person"
            v-for="p in s.players"
            :key="p.ID"
            :class="{ offline: !p.Online, chosen: p.ID === s.winner }"
          >
            <Avatar :player="p" />
            <div class="nickname">{{ p.Name }}</div>
            <b v-if="s.phase !== 'lobby'">{{ p.Score }}</b>
            <span
              v-if="p.Streak >= 2"
              class="streak"
              :aria-label="p.Streak + ' подряд'"
              >×{{ p.Streak }}</span
            >
          </div>
        </div>
        <button class="invite" @click="modal = 'join'">
          <UserRoundPlus /> Пригласить
        </button>
      </footer>
    </template>
    <TvMotion v-if="tv && s" :room="s" :muted="muted" :analyser="analyser" />
    <Reactions v-if="player && me" />
    <div v-if="modal" class="overlay" @click.self="modal = ''">
      <section class="dialog stack">
        <button class="icon close" aria-label="Закрыть" @click="modal = ''">
          <X />
        </button>
        <template v-if="modal === 'profile' && me">
          <h2>Фото игрока</h2>
          <PhotoPicker
            v-if="!saving"
            :current="me.Avatar"
            @change="savePhoto"
          />
          <p v-else>Сохраняем…</p>
          <p>Фото видно участникам этой комнаты.</p>
        </template>
        <template v-else-if="modal === 'rules'"
          ><h2>Как играть</h2>
          <p>Подключите телевизор и телефоны к одной сети Wi-Fi.</p>
          <p>
            1. Нажмите «Я ведущий» и отсканируйте отдельный QR-код телефоном
            ведущего.
          </p>
          <p>
            2. Игроки сканируют код на главном экране и вводят имена. Ведущий
            выбирает банк и запускает игру.
          </p>
          <p>
            3. После сигнала жмите кнопку. Кто первый, тот отвечает вслух.
            Верный ответ приносит баллы, ошибка их снимает и даёт шанс
            остальным.
          </p>
          <button class="primary" @click="modal = ''">Понятно</button></template
        >
        <template v-else-if="s"
          ><h2>
            {{ modal === "host" ? "Пульт ведущего" : "Комната " + s.code }}
          </h2>
          <p>
            {{
              modal === "host"
                ? "Отсканируйте код телефоном ведущего. Доступ получит один ведущий."
                : "Отсканируйте код телефоном игрока в той же сети Wi-Fi."
            }}
          </p>
          <template v-if="modal === 'join' || s.invite">
            <img
              class="bigqr"
              :src="qr(modal === 'host' ? hostLink : link)"
              alt="QR-код"
            />
            <button
              class="soft"
              @click="copy(modal === 'host' ? hostLink : link)"
            >
              <Copy />{{ copied ? "Ссылка скопирована" : "Скопировать ссылку" }}
            </button>
            <a
              class="plain"
              target="_blank"
              rel="noopener"
              :href="modal === 'host' ? hostLink : link"
              >{{
                modal === "host" ? "Открыть пульт здесь" : "Войти как игрок"
              }}</a
            >
          </template>
        </template>
      </section>
    </div>
  </div>
</template>
