<script setup>
import { state as s } from "./session";
import { event as e, actor } from "./events";
const outcomes = {
  lifted: "Проклятие снято!",
  cursed: "Проклятие сработало",
  swapped: "Орёл! Счета поменялись",
  tails: "Решка! Штраф",
  taxed: "Налог распределён",
  defended: "Лидер защитил трон",
  toppled: "Царь свергнут!",
  defused: "Бомба обезврежена",
  exploded: "Бомба взорвалась!",
  burned: "Выигрыш сгорел",
  banked: "Выигрыш зачислен",
  bonus: "Находка!",
  penalty: "Кот всё съел",
  steal: "Кот стащил баллы у соседа",
  gift: "Кот угостил соседа",
  win: "Джекпот!",
  loss: "Ставка не сыграла",
  right: "Верный ответ",
  wrong: "Неверный ответ",
  missed: "Нет ответа",
  void: "Без изменения счёта",
};
const signed = (n) => (n > 0 ? "+" : "−") + Math.abs(n);
</script>
<template>
  <div class="event-result" role="status" :data-outcome="e.outcome">
    <h2 v-if="e.outcome === 'earned'">В банке {{ e.pot }} баллов</h2>
    <h2 v-else-if="e.outcome === 'passed' || e.outcome === 'held'">
      {{ e.outcome === "passed" ? "Бомба переходит" : "Бомба остаётся" }} ·
      {{ actor.Name }}
    </h2>
    <h2 v-else>{{ outcomes[e.outcome] }}</h2>
    <div v-if="e.changes?.length" class="transfers">
      <span v-for="change in e.changes" :key="change.id"
        >{{ s.players.find((p) => p.ID === change.id)?.Name }}
        <b>{{ signed(change.delta) }}</b></span
      >
    </div>
  </div>
</template>
