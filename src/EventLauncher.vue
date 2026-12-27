<script setup>
import { ref, computed } from "vue";
import { X, Play, ChevronRight } from "lucide-vue-next";
import { state as s, send } from "./session";
import { modes } from "./events";
const open = ref(false),
  preview = ref(false);
const lobby = computed(() => s.value.phase === "lobby");
function show() {
  preview.value = lobby.value || !s.value.players.some((p) => p.Online);
  open.value = true;
}
function launch(id) {
  send(preview.value ? "previewEvent" : "launchEvent", { id });
  open.value = false;
}
</script>
<template>
  <button class="soft launch" @click="show"><Play />Запустить событие</button>
  <div
    v-if="open"
    class="overlay"
    @click.self="open = false"
    @keydown.esc="open = false"
  >
    <section
      class="dialog stack launcher"
      role="dialog"
      aria-modal="true"
      aria-label="Запуск события"
    >
      <button class="icon close" aria-label="Закрыть" @click="open = false">
        <X />
      </button>
      <h2>Запустить событие</h2>
      <div class="actions">
        <button
          class="soft"
          :disabled="lobby"
          :aria-pressed="!preview"
          @click="preview = false"
        >
          В игру
        </button>
        <button class="soft" :aria-pressed="preview" @click="preview = true">
          Демо
        </button>
      </div>
      <p v-if="preview">
        Тестовые игроки на ТВ. Вы управляете всеми с пульта. Счёт и карточки
        партии сохранятся.
      </p>
      <p v-else>Выберите событие. Оно начнётся сразу и повлияет на счёт.</p>
      <small v-if="lobby">Для запуска с участниками начните игру.</small>
      <div class="mode-settings">
        <button
          v-for="(mode, id) in modes"
          :key="id"
          :aria-label="mode.title"
          :disabled="!preview && !!s.eventLimits[id]"
          @click="launch(id)"
        >
          <component :is="mode.icon" /><span
            >{{ mode.title
            }}<small>{{
              (!preview && s.eventLimits[id]) || mode.hint
            }}</small></span
          ><ChevronRight />
        </button>
      </div>
    </section>
  </div>
</template>
