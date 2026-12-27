<script setup>
import { ref, computed } from "vue";
import {
  state as s,
  send,
  winner,
  ranking,
  bankRequest,
  error,
} from "./session";
import {
  BookOpen,
  Play,
  Check,
  X,
  Plus,
  Minus,
  Pencil,
  Flag,
  RotateCcw,
  Volume2,
  Trash2,
} from "lucide-vue-next";
import Avatar from "./Avatar.vue";
import { event as special, respondent, modes, caption } from "./events";
import EventLauncher from "./EventLauncher.vue";
import EventPanel from "./EventPanel.vue";
import EventResult from "./EventResult.vue";
import Board from "./Board.vue";
import Editor from "./Editor.vue";
const settings = ref(false);
const panel = ref(""),
  delta = ref(100);
const q = computed(() => s.value.question);
async function resetBank() {
  if (!confirm("Заменить текущие вопросы встроенным банком?")) return;
  try {
    await bankRequest("/bank?demo", "");
    panel.value = "";
  } catch (e) {
    error.value = e.message;
  }
}
function adjust(id, sign) {
  if (delta.value > 0 && Number.isInteger(delta.value))
    send("adjust", { id, delta: sign * delta.value });
}
</script>
<template>
  <Editor v-if="panel === 'edit'" @close="panel = ''" />
  <main v-else class="host stack">
    <div class="row">
      <strong>Комната {{ s.code }}</strong>
      <button
        :disabled="!!special"
        class="score-button"
        @click="panel = 'scores'"
      >
        {{ s.players.length }} · Счёт
      </button>
    </div>
    <button v-if="s.demo" class="soft" @click="send('exitDemo')">
      Выйти из демо
    </button>
    <EventLauncher v-if="s.eventLimits" />
    <template v-if="s.phase === 'lobby'">
      <h1>Подготовка</h1>
      <div class="card stack">
        <small><BookOpen /> Банк вопросов</small>
        <h2>{{ s.name }}</h2>
        <p>Вопросов — {{ s.total }}</p>
        <button class="soft" @click="panel = 'edit'">
          <Pencil /> Изменить или загрузить
        </button>
        <button class="plain" @click="resetBank">
          Выбрать встроенный банк
        </button>
      </div>
      <div v-if="s.modes" class="mode-settings">
        <button
          class="soft"
          :aria-expanded="settings"
          @click="settings = !settings"
        >
          <span>Случайные события</span>{{ s.modes.length }} /
          {{ Object.keys(modes).length }} <Minus v-if="settings" /><Plus
            v-else
          />
        </button>
        <template v-if="settings">
          <button
            v-for="(mode, id) in modes"
            :key="id"
            :aria-pressed="s.modes.includes(id)"
            :aria-label="mode.title"
            @click="send('mode', { id })"
          >
            <component :is="mode.icon" /><span
              >{{ mode.title }}<small>{{ mode.hint }}</small></span
            >
            <Check v-if="s.modes.includes(id)" /><Plus v-else />
          </button>
          <small v-if="s.total < 3"
            >Для событий нужно хотя бы три вопроса.</small
          >
        </template>
      </div>
      <h3>Игроки · {{ s.players.length }} / 12</h3>
      <p v-if="!s.players.length">
        Попросите игроков отсканировать QR-код на телевизоре.
      </p>
      <div v-for="p in s.players" class="row" :key="p.ID">
        <Avatar :player="p" /><strong>{{ p.Name }}</strong
        ><span>{{ p.Online ? "В игре" : "Нет связи" }}</span>
      </div>
      <button class="primary" @click="send('start')">
        <Play fill="currentColor" />Начать игру
      </button>
    </template>
    <EventPanel v-else-if="s.phase === 'event'" :key="special.id" />
    <Board v-else-if="s.phase === 'board'" />
    <template v-else-if="s.phase === 'final'">
      <h1>Итоги игры</h1>
      <div v-for="p in ranking" :key="p.ID" class="row card">
        <Avatar :player="p" /><strong>{{ p.Name }}</strong
        ><b>{{ p.Score }}</b>
      </div>
      <button class="primary" @click="send('reset')">
        <RotateCcw /> Играть ещё раз
      </button>
    </template>
    <template v-else-if="q">
      <EventResult v-if="special && s.phase === 'answer'" />
      <h2 v-else-if="special" class="event-caption">{{ caption }}</h2>
      <small v-if="special?.kind === 'curse' && s.phase === 'buzz'"
        >Засчитайте ответ, только если выполнено условие.</small
      >
      <div class="price">
        {{ q.topic }} <b>{{ q.points }}</b>
      </div>
      <h2 v-if="q.text">{{ q.text }}</h2>
      <video
        v-if="q.media?.startsWith('/media/video/')"
        :src="q.media"
        muted
        playsinline
        controls
        class="preview"
        preload="metadata"
      ></video>
      <button
        v-if="
          (q.media?.startsWith('/media/audio/') ||
            q.media?.startsWith('/media/video/')) &&
          ['reading', 'open'].includes(s.phase)
        "
        class="soft"
        @click="send('replay')"
      >
        <Volume2 />Повторить на ТВ
      </button>
      <img
        v-else-if="q.media?.startsWith('/media/image/')"
        :src="q.media"
        class="preview"
      />
      <div class="card stack">
        <small>Правильный ответ</small><strong>{{ q.answer }}</strong>
      </div>
      <button
        v-if="s.phase === 'reading'"
        class="primary"
        @click="send('open')"
      >
        Разрешить отвечать
      </button>
      <div v-if="s.demo && s.phase === 'open'" class="stack">
        <button
          v-for="p in special.kind === 'king' ? s.players : [respondent]"
          :key="p.ID"
          class="primary"
          @click="send('buzz', { id: p.ID })"
        >
          Ответить за {{ p.Name }}
        </button>
      </div>
      <button
        v-if="special && s.phase === 'open'"
        class="soft"
        @click="send('noAnswer')"
      >
        {{ special.kind === "bomb" ? "Взорвать бомбу" : "Нет ответа" }}
      </button>
      <p v-else-if="s.phase === 'open'">Ждём нажатия игроков…</p>
      <template v-if="s.phase === 'buzz'"
        ><h2>Отвечает {{ winner.Name }}</h2>
        <div class="actions">
          <button class="good" @click="send('right')">
            <Check /> Верно
            {{
              !special || ["pig", "curse"].includes(special.kind)
                ? "+" + q.points
                : ""
            }}
          </button>
          <button class="bad" @click="send('wrong')">
            <X /> Неверно
            {{
              !special || ["pig", "curse"].includes(special.kind)
                ? "−" + q.points
                : ""
            }}
          </button>
        </div>
      </template>
      <button v-if="s.phase !== 'answer'" class="soft" @click="send('show')">
        {{
          special?.kind === "chair" && special.pot
            ? "Завершить и выдать " + special.pot
            : "Показать ответ без баллов"
        }}
      </button>
      <button v-else class="primary" @click="send('next')">
        {{ s.played + 1 === s.total ? "К итогам" : "Дальше" }}
      </button>
    </template>
    <button
      v-if="!special && !['lobby', 'final'].includes(s.phase)"
      class="plain"
      @click="panel = 'finish'"
    >
      <Flag /> Завершить игру
    </button>
    <div v-if="panel" class="overlay" @click.self="panel = ''">
      <section class="dialog stack">
        <button class="icon close" @click="panel = ''" aria-label="Закрыть">
          <X />
        </button>
        <template v-if="panel === 'finish'"
          ><h2>Завершить игру?</h2>
          <p>На телевизоре появятся итоговые баллы.</p>
          <button
            class="primary"
            @click="
              send('finish');
              panel = '';
            "
          >
            Завершить</button
          ><button class="plain" @click="panel = ''">
            Продолжить
          </button></template
        >
        <template v-else
          ><h2>Изменить счёт</h2>
          <label
            >Шаг изменения<input
              v-model.number="delta"
              type="number"
              min="1"
              max="100000"
          /></label>
          <div v-for="p in s.players" :key="p.ID" class="row">
            <Avatar :player="p" /><strong>{{ p.Name }} · {{ p.Score }}</strong>
            <button class="icon" aria-label="Вычесть" @click="adjust(p.ID, -1)">
              <Minus />
            </button>
            <button
              class="icon"
              aria-label="Прибавить"
              @click="adjust(p.ID, 1)"
            >
              <Plus />
            </button>
            <button
              v-if="s.phase === 'lobby'"
              class="icon"
              aria-label="Удалить игрока"
              @click="send('remove', { id: p.ID })"
            >
              <Trash2 />
            </button>
          </div>
          <button class="primary" @click="panel = ''">Готово</button>
        </template>
      </section>
    </div>
  </main>
</template>
