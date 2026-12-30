<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import { Cherry, Gem, Citrus } from "lucide-vue-next";
import { state as s, me, role, send } from "./session";
import { event as e, actor, target, modes } from "./events";
import EventResult from "./EventResult.vue";
import Roulette from "./Roulette.vue";
defineProps({ muted: Boolean });
const stake = ref(Math.min(100, e.value.limit || 0));
const opponent = ref(""),
  topic = ref("");
const mine = computed(() =>
  s.value.demo ? role === "host" : me.value?.ID === e.value.actor,
);
const balance = computed(() => actor.value.Score);
const mode = computed(() => modes[e.value.kind]);
const options = computed(() =>
  s.value.players.filter((p) => e.value.targets?.includes(p.ID)),
);
const validStake = computed(
  () =>
    Number.isInteger(stake.value) &&
    stake.value > 0 &&
    stake.value <= e.value.limit,
);
const seconds = ref(0);
let timer;
watch(
  e,
  (value) => {
    clearInterval(timer);
    if (!["offer", "choice"].includes(value?.stage)) return;
    const until = Date.now() + (value.remainingMs || 0);
    const tick = () =>
      (seconds.value = Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    if (!s.value.paused) timer = setInterval(tick, 250);
  },
  { immediate: true },
);
onUnmounted(() => clearInterval(timer));
</script>
<template>
  <Roulette v-if="e.kind === 'roulette'" :muted="muted" />
  <section
    v-else
    class="event-panel center"
    :data-event="e.kind"
    :data-stage="e.stage"
  >
    <small v-if="me"
      >Ваш счёт <b>{{ me.Score }}</b></small
    >
    <div class="event-title">
      <component :is="mode.icon" aria-hidden="true" />
      <h1>{{ mode.title }}</h1>
    </div>
    <template v-if="e.stage === 'intro'">
      <h2>{{ actor.Name }}{{ e.kind === "tax" ? " · −" + e.amount : "" }}</h2>
      <h2 v-if="e.rule" class="event-caption">{{ e.rule }}</h2>
      <p>{{ mode.hint }}</p>
      <p v-if="e.kind === 'bomb'">
        Таймер идёт, пока открыта кнопка ответа. Ошиблись — бомба остаётся у
        вас.
      </p>
      <template v-if="role === 'host'">
        <button class="primary" @click="send('beginEvent')">
          {{ e.kind === "tax" ? "Разделить баллы" : "Открыть вопрос" }}
        </button>
        <button class="soft" @click="send('skipEvent')">Пропустить</button>
      </template>
    </template>
    <template v-else-if="e.stage === 'choice'">
      <h2>{{ actor.Name }} · В банке {{ e.pot }}</h2>
      <p>
        Следующий приз {{ e.step === 1 ? 300 : 600 }}. При ошибке выигрыш
        сгорит. Через {{ seconds }} с баллы зачислятся автоматически.
      </p>
      <button v-if="mine" class="primary" @click="send('continue')">
        Рискнуть
      </button>
      <button
        v-if="mine || role === 'host'"
        class="soft"
        @click="send('cashOut')"
      >
        Забрать {{ e.pot }}
      </button>
    </template>
    <template v-else-if="e.stage === 'offer'">
      <h2>
        {{
          s.demo
            ? actor.Name + " · " + balance + " баллов"
            : mine
              ? "Ваш ход"
              : "Ходит " + actor.Name
        }}
        · {{ seconds }} с
      </h2>
      <template v-if="mine">
        <template v-if="e.kind === 'cat'">
          <p>
            В мешке бонус, штраф или передача баллов между вами и соседом. После
            открытия отказаться нельзя.
          </p>
          <button class="primary" @click="send('acceptEvent')">
            Открыть мешок
          </button>
        </template>
        <template v-else-if="e.kind === 'casino'">
          <p>Шанс выигрыша 2%. Выплата ×10 включает ставку.</p>
          <label
            >Ставка от 1 до {{ e.limit }}
            <input
              v-model.number="stake"
              type="number"
              inputmode="numeric"
              min="1"
              :max="e.limit"
              step="1"
            />
          </label>
          <div class="bet-preview" v-if="validStake">
            <span
              >Выигрыш <b>+{{ stake * 9 }}</b> · станет
              {{ balance + stake * 9 }}</span
            >
            <span
              >Проигрыш <b>−{{ stake }}</b> · останется
              {{ balance - stake }}</span
            >
          </div>
          <button
            class="primary"
            :disabled="!validStake"
            @click="send('acceptEvent', { stake })"
          >
            Поставить {{ validStake ? stake : "" }} и крутить
          </button>
        </template>
        <template v-else>
          <p v-if="e.kind === 'swap'">{{ mode.hint }}</p>
          <p v-else>
            Если соперник ответит верно, вы отдадите ему баллы. Если ошибётся,
            баллы достанутся вам.
          </p>
          <label
            >Соперник
            <select v-model="opponent">
              <option value="" disabled>
                {{
                  options.length ? "Выберите игрока" : "Нет соперников в сети"
                }}
              </option>
              <option v-for="p in options" :key="p.ID" :value="p.ID">
                {{ p.Name }} · {{ p.Score }}
              </option>
            </select>
          </label>
          <label v-if="e.kind === 'pig'"
            >Тема
            <select v-model="topic">
              <option value="" disabled>Выберите тему</option>
              <option
                v-for="(name, index) in e.topics"
                :key="name"
                :value="index"
              >
                {{ name }}
              </option>
            </select>
          </label>
          <button
            class="primary"
            :disabled="
              !e.targets?.includes(opponent) ||
              (e.kind === 'pig' && topic === '')
            "
            @click="send('acceptEvent', { id: opponent, index: Number(topic) })"
          >
            {{ e.kind === "swap" ? "Бросить монету" : "Вызвать на дуэль" }}
          </button>
        </template>
      </template>
      <p v-else>{{ mode.hint }}</p>
      <button
        v-if="mine || role === 'host'"
        class="soft"
        @click="send('skipEvent')"
      >
        Пропустить
      </button>
    </template>
    <template v-else>
      <div v-if="e.kind === 'casino'" class="reels" aria-hidden="true">
        <template v-if="e.stage === 'spinning'"
          ><b v-for="n in 3" :key="n">?</b></template
        >
        <template v-else
          ><b><Cherry /></b
          ><b><Cherry v-if="e.outcome === 'win'" /><Gem v-else /></b
          ><b><Cherry v-if="e.outcome === 'win'" /><Citrus v-else /></b
        ></template>
      </div>
      <template v-if="e.stage === 'result'">
        <EventResult />
        <button v-if="role === 'host'" class="primary" @click="send('next')">
          Дальше
        </button>
      </template>
      <h2 v-else-if="e.stage === 'challenge'">
        {{ actor.Name }} вызывает {{ target.Name }}<br />{{ e.topic }} ·
        {{ e.amount }}
      </h2>
      <h2 v-else-if="e.stage === 'flipping'">
        {{ actor.Name }} и {{ target.Name }} · Монета в воздухе…
      </h2>
      <h2 v-else-if="e.stage === 'opening'">
        {{ actor.Name }} открывает мешок…
      </h2>
      <h2 v-else>
        {{ actor.Name }} · Ставка {{ e.amount }}<br />Барабаны крутятся…
      </h2>
    </template>
  </section>
</template>
