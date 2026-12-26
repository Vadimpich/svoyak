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
</script>
<template>
  <section class="board" :class="{ dense: rows.length > 6 }">
    <div class="row">
      <h2>{{ s.round }}</h2>
      <span class="muted">{{ s.played }} из {{ s.total }} сыграно</span>
    </div>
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
      <span>Поле {{ s.page + 1 }} из {{ s.pages }}</span>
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
    <div
      class="grid"
      :key="s.page"
      :style="{ '--rows': rows.length, '--cols': cols }"
    >
      <div class="topic" v-for="([topic, tiles], i) in rows" :key="topic">
        <strong>{{ topic }}</strong>
        <button
          v-for="(tile, j) in tiles"
          :key="tile.Index"
          :disabled="tile.Used || role !== 'host'"
          :class="{ used: tile.Used }"
          :style="{ '--i': Math.min(i + j, 10) }"
          @click="send('pick', { index: tile.Index })"
        >
          {{ tile.Used ? "·" : tile.Points }}
        </button>
      </div>
    </div>
  </section>
</template>
