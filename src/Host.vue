<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from "vue";
import PackagePlay from "./PackagePlay.vue";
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
  Upload,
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
  Pause,
  Undo2,
  Settings2,
  SkipForward,
  Smartphone,
} from "lucide-vue-next";
import PackCheck from "./PackCheck.vue";
import BuzzClock from "./BuzzClock.vue";
import Avatar from "./Avatar.vue";
import { event as special, respondent, modes, caption } from "./events";
import EventLauncher from "./EventLauncher.vue";
import EventPanel from "./EventPanel.vue";
import EventResult from "./EventResult.vue";
import Board from "./Board.vue";
import Editor from "./Editor.vue";
const settings = ref(false);
const importing = ref(false);
const checking = ref(false);
async function openPack(e) {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file || importing.value) return;
  importing.value = true;
  try {
    if (file.size > 512 * 1024 * 1024) throw Error("Максимум 512 МБ на пакет");
    const { bank } = await bankRequest(
      "/import?file=" + encodeURIComponent(file.name),
      file,
    );
    await bankRequest("/bank", JSON.stringify(bank));
  } catch (err) {
    error.value = err.message;
  } finally {
    importing.value = false;
  }
}
const panel = ref(""),
  delta = ref(100);
const jump = ref("");
const effects = ref(100),
  media = ref(100);
const transferPlayer = computed(() =>
  s.value.players.find((p) => p.ID === s.value.transferID),
);
const transferLink = computed(
  () => s.value.base + "/#join/" + s.value.code + "/" + s.value.transfer,
);
const live = computed(
  () => !s.value.demo && !["lobby", "final"].includes(s.value.phase),
);
const previewVideo = ref(null);
watch(
  () => s.value.paused,
  (paused) => {
    if (paused) previewVideo.value?.pause();
  },
);
function openTools() {
  effects.value = s.value.effects;
  media.value = s.value.mediaLevel;
  panel.value = "tools";
}
function setLevels() {
  send("levels", { index: effects.value, delta: media.value });
}
function transfer(id) {
  send("transfer", { id });
  panel.value = "transfer";
}
watch(panel, (_, old) => {
  if (old === "transfer" && s.value?.transfer) send("cancelTransfer");
});
watch(
  () => s.value.transfer,
  (key, old) => {
    if (old && !key && panel.value === "transfer") panel.value = "";
  },
);
watch(
  () => s.value.phase,
  () => {
    if (panel.value === "jump") panel.value = "";
  },
);
const q = computed(() => s.value.question);
const target = computed(() =>
  s.value.players.find((p) => p.ID === s.value.target),
);
const hasNext = computed(() => s.value.frame + 1 < s.value.frames);
function keys(e) {
  if (e.key === "Escape" && panel.value !== "edit") panel.value = "";
  if (
    e.repeat ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey ||
    s.value.paused ||
    panel.value ||
    document.querySelector(".overlay") ||
    e.target.closest("input,textarea,select,video,[contenteditable]")
  )
    return;
  const phase = s.value.phase;
  let action;
  if (phase === "buzz")
    action = { ArrowLeft: "wrong", ArrowRight: "right" }[e.key];
  if (e.code === "Space" && !e.target.closest("button,a")) {
    if (hasNext.value && ["answer", "reading"].includes(phase))
      action = "frame";
    else if (phase === "reading" || phase === "timeout") action = "open";
    else if (phase === "answer") action = "next";
  }
  if (action) {
    e.preventDefault();
    send(action, action === "frame" ? { index: s.value.frame + 1 } : {});
  }
}
onMounted(() => window.addEventListener("keydown", keys));
onUnmounted(() => window.removeEventListener("keydown", keys));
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
  <main v-else class="host">
    <aside class="desk-side stack">
      <div class="row room-actions">
        <strong>Комната {{ s.code }}</strong>
        <button
          :disabled="!!special || s.paused"
          class="score-button"
          @click="panel = 'scores'"
        >
          {{ s.players.length }} · Счёт
        </button>
        <button
          v-if="!s.demo"
          class="icon"
          title="Настройки игры"
          aria-label="Настройки игры"
          @click="openTools"
        >
          <Settings2 />
        </button>
      </div>
      <div v-if="!s.demo && (live || s.canUndo)" class="host-tools">
        <button v-if="live" class="soft" @click="send('pause')">
          <Play v-if="s.paused" /><Pause v-else />{{
            s.paused ? "Продолжить" : "Пауза"
          }}
        </button>
        <button
          class="icon"
          v-if="s.canUndo"
          :disabled="s.paused"
          title="Отменить вердикт"
          aria-label="Отменить вердикт"
          @click="send('undo')"
        >
          <Undo2 />
        </button>
        <button
          v-if="s.nextRounds?.length"
          class="icon"
          title="Перейти к раунду"
          aria-label="Перейти к раунду"
          :disabled="s.paused"
          @click="
            jump = s.nextRounds[0];
            panel = 'jump';
          "
        >
          <SkipForward />
        </button>
      </div>
      <p v-if="s.saveFailed" role="alert">
        Автосохранение недоступно. Проверьте место на диске.
      </p>
      <div
        v-if="s.phase !== 'final'"
        class="lineup stack"
        :class="{ pregame: s.phase === 'lobby' }"
      >
        <h3 v-if="s.phase === 'lobby'">Игроки · {{ s.players.length }} / 12</h3>
        <p v-if="!s.players.length">Ждём игроков</p>
        <div
          v-for="p in ranking"
          :key="p.ID"
          class="row"
          :class="{ offline: !p.Online }"
        >
          <Avatar :player="p" /><strong>{{ p.Name }}</strong>
          <span v-if="!p.Online">Нет связи</span>
          <b v-else-if="s.phase !== 'lobby'">{{ p.Score }}</b>
        </div>
      </div>
      <button v-if="s.demo" class="soft" @click="send('exitDemo')">
        Выйти из демо
      </button>
      <EventLauncher v-if="s.eventLimits && !s.paused" />
      <button
        v-if="!special && live && !s.paused"
        class="plain end-session"
        @click="panel = 'finish'"
      >
        <Flag /> Завершить игру
      </button>
    </aside>
    <h1 v-if="s.paused" class="paused-title">Пауза</h1>
    <section v-show="!s.paused" class="desk-main stack">
      <template v-if="s.phase === 'lobby'">
        <h1>Подготовка</h1>
        <div class="card stack">
          <small><BookOpen /> Банк вопросов</small>
          <h2>{{ s.name }}</h2>
          <p>Вопросов · {{ s.total }}</p>
          <PackCheck
            v-if="s.siq"
            :key="s.bankVersion"
            @checking="checking = $event"
          />
          <div class="actions bank-actions">
            <label class="soft file"
              ><Upload />{{ importing ? "Загрузка…" : "Открыть SIQ"
              }}<input
                type="file"
                accept=".siq,.zip"
                :disabled="importing"
                @change="openPack"
            /></label>
            <button class="soft" :disabled="importing" @click="panel = 'edit'">
              <Pencil /> Изменить или загрузить
            </button>
          </div>
          <button
            v-if="s.name !== 'Разминка для компании' || s.total !== 25"
            :disabled="importing"
            class="plain"
            @click="resetBank"
          >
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
        <button
          class="primary"
          :disabled="importing || checking"
          @click="send('start')"
        >
          <Play fill="currentColor" />Начать игру
        </button>
      </template>
      <EventPanel v-else-if="s.phase === 'event'" :key="special.id" />
      <Board v-else-if="s.phase === 'board'" />
      <template v-else-if="s.phase === 'setup'">
        <PackagePlay :key="s.epoch" />
        <button class="plain" @click="send('show')">
          Показать ответ без баллов
        </button>
      </template>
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
        <a
          v-if="s.link"
          :href="s.link"
          target="_blank"
          rel="noopener noreferrer"
          class="soft"
          >Открыть внешний материал</a
        >
        <p v-if="s.mediaKind === 'html'">HTML на экране ТВ</p>
        <strong v-if="target && s.phase !== 'buzz'"
          >Отвечает {{ target.Name }}</strong
        >
        <p v-if="s.oral">Прочитайте вслух · {{ s.oral }}</p>
        <p v-if="s.options?.length">{{ s.options.join(" · ") }}</p>
        <video
          v-if="s.mediaKind === 'video'"
          ref="previewVideo"
          :src="q.media"
          muted
          playsinline
          controls
          class="preview"
          preload="metadata"
        ></video>
        <button
          v-if="
            (s.sound || ['audio', 'video'].includes(s.mediaKind)) &&
            ['reading', 'open', 'timeout', 'answer'].includes(s.phase)
          "
          class="soft"
          @click="send('replay')"
        >
          <Volume2 />Повторить на ТВ
        </button>
        <div v-if="s.images?.length" class="mosaic">
          <img
            v-for="(src, i) in [q.media, ...s.images]"
            :key="i"
            :src="src"
            :alt="'Иллюстрация ' + (i + 1)"
          />
        </div>
        <img
          v-else-if="s.mediaKind === 'image'"
          :src="q.media"
          class="preview"
        />
        <div
          v-if="s.frames > 1 && !['buzz', 'retry'].includes(s.phase)"
          class="actions"
        >
          <button
            class="soft"
            :disabled="!s.frame"
            @click="send('frame', { index: s.frame - 1 })"
          >
            Назад
          </button>
          <button
            class="soft"
            :disabled="!hasNext"
            @click="send('frame', { index: s.frame + 1 })"
          >
            Фрагмент {{ s.frame + 1 }} / {{ s.frames }} ›
          </button>
        </div>
        <div class="card stack solution">
          <small>Правильный ответ</small><strong>{{ q.answer }}</strong>
          <p v-if="s.deviation">Допуск ±{{ s.deviation }}</p>
          <p v-if="s.wrong">Не засчитывать · {{ s.wrong }}</p>
          <p v-if="s.comment">{{ s.comment }}</p>
        </div>
        <PackagePlay
          v-if="['collect', 'judge'].includes(s.phase) || s.stakes"
          :key="s.phase"
        />
        <button
          v-if="s.phase === 'reading' || s.phase === 'timeout'"
          class="primary"
          @click="send('open')"
        >
          {{
            s.phase === "timeout" ? "Дать ещё 10 секунд" : "Разрешить отвечать"
          }}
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
        <p v-else-if="s.phase === 'open'">
          Ждём нажатия <BuzzClock v-if="s.buzzLeft != null" />
        </p>
        <p v-else-if="s.phase === 'retry'">
          Неверно. Ход переходит к остальным
        </p>
        <template v-if="s.phase === 'buzz'"
          ><h2>
            Отвечает {{ winner.Name }}{{ s.choice ? " · " + s.choice : "" }}
          </h2>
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
                  ? s.kind === "noRisk"
                    ? "0"
                    : "−" + q.points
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
    </section>
    <div v-if="panel" class="overlay" @click.self="panel = ''">
      <section class="dialog stack">
        <button class="icon close" @click="panel = ''" aria-label="Закрыть">
          <X />
        </button>
        <template v-if="panel === 'tools'">
          <h2>Настройки игры</h2>
          <label
            >Эффекты · {{ effects }}%<input
              type="range"
              min="0"
              max="100"
              v-model.number="effects"
              @change="setLevels"
          /></label>
          <label
            >Медиа пакета · {{ media }}%<input
              type="range"
              min="0"
              max="100"
              v-model.number="media"
              @change="setLevels"
          /></label>
          <label v-if="s.phase === 'board' && !s.topicsLeft && !s.paused"
            >Кто выбирает вопрос
            <select
              :value="s.chooser"
              @change="send('chooser', { id: $event.target.value })"
            >
              <option
                v-for="p in s.players"
                :key="p.ID"
                :disabled="!p.Online"
                :value="p.ID"
              >
                {{ p.Name }}
              </option>
            </select>
          </label>
          <template v-if="s.phase !== 'final' && s.players.length">
            <h3>Сменить телефон</h3>
            <div class="device-list">
              <button
                v-for="p in s.players"
                :key="p.ID"
                class="plain"
                @click="transfer(p.ID)"
              >
                <Smartphone />{{ p.Name }}{{ p.Online ? "" : " · нет связи" }}
              </button>
            </div>
          </template>
          <button class="primary" @click="panel = ''">Готово</button>
        </template>
        <template v-else-if="panel === 'transfer'">
          <h2>Сменить телефон</h2>
          <template v-if="s.transfer">
            <p>
              {{ transferPlayer?.Name }} · {{ transferPlayer?.Score }} очков
            </p>
            <img
              class="bigqr"
              :src="'/qr?link=' + encodeURIComponent(transferLink)"
              alt="QR-код для смены телефона"
            />
            <p>
              Покажите код только этому игроку. После входа старый телефон
              отключится. Код действует 5 минут.
            </p>
            <a
              class="plain"
              :href="transferLink"
              target="_blank"
              rel="noopener noreferrer"
              >Открыть ссылку</a
            >
          </template>
        </template>
        <template v-else-if="panel === 'jump'">
          <h2>Перейти к раунду</h2>
          <label
            >Раунд<select v-model="jump">
              <option v-for="r in s.nextRounds" :key="r" :value="r">
                {{ r }}
              </option>
            </select></label
          >
          <p>
            Пропущено вопросов · {{ s.skipCounts?.[jump] }}. Вернуться к ним
            будет нельзя.
          </p>
          <button
            class="primary"
            @click="
              send('jump', { id: jump });
              panel = '';
            "
          >
            Перейти
          </button>
          <button class="plain" @click="panel = ''">Отмена</button>
        </template>
        <template v-else-if="panel === 'finish'"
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
