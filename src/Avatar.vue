<script setup>
import { state, reactions, symbols, role } from "./session";
import { computed } from "vue";
const props = defineProps({ player: { type: Object, required: true } });
const index = computed(() =>
  state.value.players.findIndex((p) => p.ID === props.player.ID),
);
const reaction = computed(
  () => role === "tv" && reactions.value[props.player.ID],
);
</script>
<template>
  <span
    class="avatar"
    :style="{
      backgroundColor: 'hsl(' + ((index * 71 + 248) % 360) + ' 62% 48%)',
    }"
  >
    <img v-if="player.Avatar" :src="player.Avatar" alt="" />
    <template v-else>{{ Array.from(player.Name)[0]?.toUpperCase() }}</template>
    <span
      v-if="reaction"
      :key="reaction.id"
      class="reaction"
      role="status"
      :aria-label="player.Name + ' ' + symbols[reaction.index].label"
      >{{ symbols[reaction.index].emoji }}</span
    >
  </span>
</template>
