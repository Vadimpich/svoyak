<script setup>
import { computed, ref, watch, defineAsyncComponent } from "vue";
import { state as s, me, send, role } from "./session";
import { event as e } from "./events";

defineProps({ muted: Boolean });
const Wheel = defineAsyncComponent(() => import("./motion/Wheel.vue"));
const colors = { red: "Красное", black: "Чёрное", zero: "Зеро" };
const demo = s.value.demo && role === "host";
const seats = computed(() =>
  s.value.players.filter((p) => e.value.eligible.includes(p.ID)),
);
const selected = ref(demo ? seats.value[0].ID : me.value?.ID);
const seat = computed(() => seats.value.find((p) => p.ID === selected.value));
const bet = computed(() => e.value.bets?.[selected.value]);
const color = ref(""),
  stake = ref(0);
watch(
  selected,
  () => {
    color.value = bet.value?.color || "";
    stake.value = bet.value?.stake || Math.min(seat.value?.Score || 0, 100);
  },
  { immediate: true },
);
const valid = computed(
  () =>
    color.value &&
    Number.isSafeInteger(stake.value) &&
    stake.value > 0 &&
    stake.value <= seat.value?.Score,
);
const same = computed(
  () =>
    bet.value &&
    bet.value.color === color.value &&
    stake.value === bet.value.stake,
);
const bets = computed(() =>
  seats.value
    .flatMap((p) => {
      const b = e.value.bets?.[p.ID];
      if (!b) return [];
      return [
        {
          ...b,
          ...p,
          delta: e.value.changes?.find((c) => c.id === p.ID)?.delta,
        },
      ];
    })
    .sort((a, b) => (b.delta || 0) - (a.delta || 0)),
);
const betting = computed(() => e.value.stage === "betting");
const result = computed(() => e.value.stage === "result");
const own = computed(() => bets.value.find((p) => p.ID === me.value?.ID));
function place(cancel = false) {
  send("wheelBet", {
    id: selected.value,
    color: cancel ? "" : color.value,
    stake: cancel ? 0 : stake.value,
  });
}
</script>
<template>
  <section
    class="roulette"
    :class="'wheel-' + role"
    data-event="roulette"
    :data-stage="e.stage"
    :data-outcome="e.outcome"
  >
    <Wheel
      v-if="role === 'tv'"
      :stage="e.stage"
      :number="e.number"
      :remaining="e.remainingMs"
      :muted="muted || s.paused"
      :paused="s.paused"
      :volume="s.effects"
    />
    <div class="table-side stack">
      <h1 v-if="result" class="landing" aria-live="polite">
        <b :class="e.outcome">{{ e.number }}</b>{{ colors[e.outcome] }}
      </h1>
      <h1 v-else>Рулетка</h1>
      <template v-if="betting">
        <form v-if="seat" class="stack" @submit.prevent="place()">
          <select v-if="demo" aria-label="Игрок" v-model="selected">
            <option v-for="p in seats" :value="p.ID" :key="p.ID">
              {{ p.Name }} · {{ p.Score }}
            </option>
          </select>
          <div class="choices" role="group" aria-label="Цвет">
            <button
              v-for="(label, key) in colors"
              type="button"
              :key="key"
              :class="key"
              :aria-pressed="color === key"
              @click="color = key"
            >
              {{ label }}<small>{{ key === "zero" ? "35:1" : "1:1" }}</small>
            </button>
          </div>
          <label
            >Ставка · доступно {{ seat.Score }}
            <input
              type="number"
              inputmode="numeric"
              min="1"
              :max="seat.Score"
              required
              v-model.number="stake"
            />
          </label>
          <button class="primary" :disabled="!valid || same">
            {{
              same ? "Ставка принята" : bet ? "Изменить ставку" : "Поставить"
            }}
          </button>
          <button type="button" class="plain" v-if="bet" @click="place(true)">
            Снять ставку · {{ colors[bet.color] }} {{ bet.stake }}
          </button>
        </form>
        <p v-else-if="role === 'player'">Для ставки нужен положительный счёт</p>
        <p v-else class="summary-bets">
          Ставки · {{ bets.length }} из {{ seats.length }}
        </p>
      </template>
      <h2 v-else-if="!result">Ставки закрыты</h2>
      <p
        v-if="role === 'player' && !betting && own"
        class="personal"
        aria-live="polite"
      >
        {{ colors[own.color] }} · {{ own.stake }}
        <strong v-if="result" :class="{ gain: own.delta > 0 }"
          >{{ own.delta > 0 ? "+" : "" }}{{ own.delta }}</strong
        >
      </p>
      <p v-if="role === 'player' && !betting">Ваш счёт · {{ me.Score }}</p>
      <div
        v-if="role !== 'player' && bets.length"
        class="slips"
        :class="{ many: bets.length > 6 }"
      >
        <div
          v-for="p in bets"
          :key="p.ID"
          class="wager"
          :class="{ gain: p.delta > 0 }"
        >
          <i :class="p.color" :aria-label="colors[p.color]" role="img"></i>
          <span>{{ p.Name }}</span>
          <b v-if="result">{{ p.delta > 0 ? "+" : "" }}{{ p.delta }}</b>
          <b v-else>{{ p.stake }}</b>
        </div>
      </div>
      <template v-if="role === 'host'">
        <template v-if="betting">
          <button
            class="primary"
            :disabled="!bets.length"
            @click="send('spinWheel')"
          >
            Крутить рулетку
          </button>
          <button class="plain" @click="send('skipEvent')">
            Отменить событие
          </button>
        </template>
        <button v-if="result" class="primary" @click="send('next')">
          Дальше
        </button>
      </template>
    </div>
  </section>
</template>
<style scoped>
.roulette {
  width: 100%;
  margin: auto;
  min-width: 0;
  padding: 1.2em 0;
  --red: #c92245;
  --black: #100c20;
  --zero: #007953;
}
.roulette.wheel-tv {
  display: grid;
  grid-template-columns: 55% minmax(0, 1fr);
  align-items: center;
  gap: 3%;
  padding: 0;
  min-height: 0;
  font: inherit;
}
.roulette.wheel-player {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  flex: 1;
}
.table-side {
  width: 100%;
  min-width: 0;
}
.roulette h1 {
  font-size: clamp(26px, 3vw, 60px);
}
.red {
  background: var(--red);
}
.black {
  background: var(--black);
}
.zero {
  background: var(--zero);
}
.landing,
.choices,
.wager {
  display: flex;
  align-items: center;
  gap: 0.6em;
}
.landing b {
  display: grid;
  place-items: center;
  min-width: 1.7em;
  height: 1.7em;
  border-radius: 50%;
  border: 2px solid var(--gold);
}
.choices button {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 0.2em;
  padding: 1em 0.2em;
  border-radius: 12px;
  border: 1px solid #ffffff50;
  font-size: clamp(14px, 4vw, 18px);
}
.choices small {
  color: white;
  display: block;
  font-variant-numeric: tabular-nums;
}
.choices button[aria-pressed="true"] {
  outline: 3px solid var(--gold);
  outline-offset: 2px;
}
.choices button:focus-visible {
  box-shadow: inset 0 0 0 3px #6df9ff;
}
.roulette button.primary:disabled {
  background: var(--surface);
  color: var(--muted);
  opacity: 1;
}
.slips {
  display: grid;
  gap: 0.45em 1em;
  font-size: 1.15em;
}
.wheel-tv .slips.many {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  font-size: 1em;
}
.wager {
  min-width: 0;
  padding-block: 0.4em;
  border-bottom: 1px solid #ffffff26;
}
.wager i {
  width: 1em;
  height: 1em;
  border-radius: 50%;
  border: 1px solid #ffffff80;
  flex: none;
}
.wager span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.wager b {
  font-variant-numeric: tabular-nums;
}
.gain {
  color: #7dffd0;
}
.personal strong {
  display: block;
  font-size: 2.6em;
}
.wheel-player .landing {
  justify-content: center;
}
.summary-bets {
  font-size: 1.3em;
  color: var(--muted);
}
@media (max-aspect-ratio: 1/1) {
  .roulette.wheel-tv {
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .wheel-tv .table-side {
    width: 90%;
  }
}
</style>
