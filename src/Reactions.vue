<script setup>
import { ref } from "vue";
import { symbols, send, status } from "./session";
const sent = ref(-1);
function react(i) {
  if (sent.value !== -1 || status.value !== "online") return;
  sent.value = i;
  send("react", { index: i });
  setTimeout(() => (sent.value = -1), 1050);
}
</script>
<template>
  <div class="reaction-panel">
    <small aria-live="polite">{{
      sent === -1 ? "Реакции на ТВ" : "Отправлено на ТВ"
    }}</small>
    <div class="emotes">
      <button
        v-for="({ emoji, label }, i) in symbols"
        :key="i"
        :aria-label="label"
        :class="{ sent: sent === i }"
        :disabled="sent !== -1 || status !== 'online'"
        @click="react(i)"
      >
        {{ emoji }}
      </button>
    </div>
  </div>
</template>
