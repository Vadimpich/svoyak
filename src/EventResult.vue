<script setup>
import { event as e, actor, target } from "./events";
const outcomes = {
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
    <h2>{{ outcomes[e.outcome] }}</h2>
    <div v-if="e.delta" class="transfers">
      <span
        >{{ actor.Name }} <b>{{ signed(e.delta) }}</b></span
      >
      <span v-if="target"
        >{{ target.Name }} <b>{{ signed(-e.delta) }}</b></span
      >
    </div>
  </div>
</template>
