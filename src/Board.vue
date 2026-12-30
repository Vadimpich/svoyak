<script setup>
import { ChevronLeft, ChevronRight } from "lucide-vue-next";
import { computed } from "vue";
import { state as s, send, role } from "./session";
const rows = computed(() => {
  const groups = new Map();
  for (const tile of s.value.board) {
    if (!groups.has(tile.Topic)) groups.set(tile.Topic, []);
    groups.get(tile.Topic).push(tile);
  }
  return [...groups];
});
const cols = computed(() => Math.max(...rows.value.map((r) => r[1].length)));
const chooser = computed(() =>
  s.value.players.find((p) => p.ID === s.value.chooser),
);
const range = computed(() => {
  const { page, pages, topicCount } = s.value;
  if (!topicCount) return "Страница " + (page + 1) + " из " + pages;
  const first = page * 6 + 1,
    last = first + rows.value.length - 1;
  return (
    (first === last ? "Тема " + first : "Темы " + first + "–" + last) +
    " из " +
    topicCount
  );
});
</script>
<template>
  <section
    class="board"
    :class="{ dense: rows.length > 6 }"
    :style="{ '--cols': cols }"
  >
    <div class="round-heading">
      <span class="turn-name" v-if="chooser && !s.topicsLeft"
        >Выбирает {{ chooser.Name }}</span
      >
      <h2>
        {{ /^\d+$/.test(s.round) ? "Раунд " + s.round : s.round
        }}{{ s.topicsLeft > 1 ? " · Уберите тему" : "" }}
      </h2>
      <div class="row paging" v-if="s.pages > 1">
        <button
          v-if="role === 'host'"
          class="icon"
          aria-label="Предыдущая страница"
          :disabled="!s.page"
          @click="send('page', { index: s.page - 1 })"
        >
          <ChevronLeft />
        </button>
        <span>{{ range }}</span>
        <button
          v-if="role === 'host'"
          class="icon"
          aria-label="Следующая страница"
          :disabled="s.page + 1 >= s.pages"
          @click="send('page', { index: s.page + 1 })"
        >
          <ChevronRight />
        </button>
      </div>
    </div>
    <div class="grid" :key="s.page" :style="{ '--rows': rows.length }">
      <div class="topic" v-for="([topic, tiles], i) in rows" :key="topic">
        <strong>{{ topic }}</strong>
        <button
          v-for="(tile, j) in tiles"
          :key="tile.Index"
          :disabled="tile.Used || role !== 'host'"
          :data-tile="tile.Index"
          :aria-label="tile.Used ? 'Вопрос сыгран' : undefined"
          :class="{ used: tile.Used }"
          :style="{ '--i': Math.min(i + j, 10) }"
          @click="send('pick', { index: tile.Index })"
        >
          {{
            tile.Used
              ? ""
              : s.topicsLeft
                ? s.topicsLeft > 1
                  ? "Убрать"
                  : "Открыть"
                : tile.Points
          }}
        </button>
      </div>
    </div>
  </section>
</template>
