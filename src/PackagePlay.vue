<script setup>
import { computed, ref, watch } from "vue";
import { state as s, me, send, role } from "./session";
const titles = {
  stake: "Аукцион",
  stakeAll: "Ставка каждого",
  secret: "Кот в мешке",
  secretPublicPrice: "Кот в мешке",
  secretNoQuestion: "Кот без вопроса",
  noRisk: "Без риска",
  forAll: "Вопрос для всех",
};
const id = ref(""),
  reply = ref("");
const online = computed(() => s.value.players.filter((p) => p.Online));
const amount = ref(s.value.priceRange?.Min || s.value.nominal || 1);
const price = computed(() => s.value.priceRange);
const auction = s.value.kind === "stake";
const leader = computed(() =>
  s.value.players.find((p) => p.ID === s.value.leader),
);
const nextBid = computed(() => Math.max(s.value.nominal, s.value.highBid + 1));
const ceiling = computed(() => Math.max(s.value.nominal, me.value?.Score || 0));
watch(
  () => s.value.highBid,
  () => {
    if (!auction) return;
    if (role === "host" && s.value.leader) {
      id.value = s.value.leader;
      amount.value = s.value.highBid;
    }
    if (role === "player")
      amount.value = s.value.allIn ? ceiling.value : nextBid.value;
  },
  { immediate: true },
);
const minimum = computed(() =>
  auction ? s.value.nominal : price.value?.Min || 1,
);
const maximum = computed(() =>
  auction
    ? Math.max(
        s.value.nominal,
        online.value.find((p) => p.ID === id.value)?.Score || 0,
      )
    : price.value?.Max || price.value?.Min || 1000000,
);
const participants = computed(() => {
  const seats = s.value.players.filter((p) => s.value.stakes?.[p.ID]);
  const order = s.value.order || [];
  const rank = (p) =>
    order.includes(p.ID) ? order.indexOf(p.ID) : order.length;
  return seats.sort((a, b) => rank(a) - rank(b));
});
const seconds = ref(0);
watch(
  [() => s.value.timeLeft, () => s.value.paused],
  ([ms, paused], _, cleanup) => {
    if (ms == null) return;
    const end = Date.now() + ms;
    const update = () =>
      (seconds.value = Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    update();
    if (paused) return;
    const timer = setInterval(update, 250);
    cleanup(() => clearInterval(timer));
  },
  { immediate: true },
);
const pending = computed(() =>
  participants.value.some((p) => s.value.grades[p.ID] == null),
);
</script>
<template>
  <section class="stack package">
    <template v-if="s.phase === 'setup'">
      <h2>{{ titles[s.kind] }}</h2>
      <p v-if="auction">
        {{ leader?.Name || "Начальная цена" }} · {{ s.highBid || s.nominal
        }}{{ s.allIn ? " · Ва-банк" : "" }}
      </p>
      <form
        class="stack"
        v-if="
          auction && s.eligible && s.leader !== me?.ID && nextBid <= ceiling
        "
        @submit.prevent="send('raise', { stake: amount })"
      >
        <label
          >Ставка<input
            v-model.number="amount"
            type="number"
            :min="s.allIn ? ceiling : nextBid"
            :max="ceiling"
            required
        /></label>
        <button class="primary">Поставить</button>
      </form>
      <strong v-if="s.theme">{{ s.theme }}</strong>
      <template v-if="s.kind === 'stakeAll'">
        <form
          v-if="role === 'player' && s.eligible && !s.bid"
          class="stack"
          @submit.prevent="send('bid', { stake: amount })"
        >
          <label
            >Ставка от 1 до {{ me.Score
            }}<input
              type="number"
              v-model.number="amount"
              min="1"
              :max="me.Score"
              required
          /></label>
          <button class="primary">Поставить</button>
        </form>
        <p v-else-if="s.bid">Ваша ставка {{ s.bid }}</p>
        <p v-else>Ставки · {{ s.bids }} из {{ s.expected }}</p>
        <button
          v-if="role === 'host'"
          class="primary"
          :disabled="!s.bids"
          @click="send('assign')"
        >
          Открыть вопрос
        </button>
      </template>
      <form
        v-else-if="role === 'host'"
        class="stack"
        @submit.prevent="send('assign', { id, stake: amount })"
      >
        <label
          >{{
            auction
              ? "Кто выиграл торги?"
              : s.kind === "noRisk"
                ? "Кто выбрал вопрос?"
                : s.self
                  ? "Кто отвечает?"
                  : "Кому передали вопрос?"
          }}
          <select required v-model="id" :disabled="!!leader">
            <option value="" disabled>Выберите игрока</option>
            <option v-for="p in online" :key="p.ID" :value="p.ID">
              {{ p.Name }} · {{ p.Score }}
            </option>
          </select></label
        >
        <p v-if="s.kind === 'noRisk'">Верно +{{ 2 * s.nominal }}, ошибка 0</p>
        <label v-else
          >{{ auction ? "Ставка" : "Стоимость" }} · {{ minimum
          }}<span v-if="minimum !== maximum">–{{ maximum }}</span>
          <input
            type="number"
            required
            v-model.number="amount"
            :min="minimum"
            :max="maximum"
            :step="price?.Step || 1"
            :readonly="!!leader || minimum === maximum"
        /></label>
        <button class="primary">
          {{
            s.kind === "secretNoQuestion" ? "Начислить баллы" : "Открыть вопрос"
          }}
        </button>
      </form>
      <p v-else-if="price?.Min">
        {{ price.Min }} {{ price.Max > price.Min ? "– " + price.Max : "" }}
      </p>
    </template>
    <template v-if="s.phase === 'collect'">
      <strong v-if="s.timeLeft != null">{{ seconds }} с</strong>
      <form
        v-if="role === 'player' && s.bid && !s.submitted"
        class="stack"
        @submit.prevent="send('reply', { id: reply.trim() })"
      >
        <div v-if="s.options?.length" class="answer-options">
          <button
            v-for="option in s.options"
            :key="option"
            class="soft"
            type="button"
            :aria-pressed="reply === option"
            @click="reply = option"
          >
            {{ option }}
          </button>
        </div>
        <label v-else
          >Ваш ответ<input required maxlength="200" v-model="reply"
        /></label>
        <button class="primary" :disabled="!reply.trim()">Отправить</button>
      </form>
      <p v-else-if="s.submitted">Ответ принят</p>
      <p v-else>Ответы · {{ s.received }} из {{ s.bids }}</p>
      <button class="primary" v-if="role === 'host'" @click="send('judge')">
        Завершить приём
      </button>
    </template>
    <template v-if="s.phase === 'judge'">
      <template v-if="role === 'host'">
        <p v-if="s.firstCorrect">
          После первого верного ответа остальные получают 0
        </p>
        <div v-for="p in participants" :key="p.ID" class="grade-row stack card">
          <strong>{{ p.Name }} · {{ s.stakes[p.ID] }}</strong>
          <p>{{ s.replies[p.ID] || "Нет ответа" }}</p>
          <div class="actions">
            <button
              v-for="n in [1, 0, -1]"
              :key="n"
              :aria-pressed="s.grades[p.ID] === n"
              :aria-label="
                p.Name + ' · ' + (n === 1 ? 'Верно' : n ? 'Неверно' : 'Пропуск')
              "
              class="soft"
              @click="send('grade', { id: p.ID, delta: n })"
            >
              {{ n === 1 ? "Верно" : n ? "Неверно" : "Пропуск" }}
            </button>
          </div>
        </div>
        <button class="primary" :disabled="pending" @click="send('settle')">
          Подвести итог
        </button>
      </template>
      <p v-else>Ведущий проверяет ответы</p>
    </template>
    <template v-if="s.phase === 'answer'">
      <div v-for="p in participants" :key="p.ID" class="row">
        <strong>{{ p.Name }}</strong>{{ s.replies[p.ID] || "Нет ответа" }}
        <b
          >{{ s.grades[p.ID] > 0 ? "+" : ""
          }}{{ s.grades[p.ID] * s.stakes[p.ID] }}</b
        >
      </div>
    </template>
  </section>
</template>
