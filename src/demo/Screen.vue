<script setup>
import { onMounted, onBeforeUnmount, ref } from "vue";
import { Expand, Shrink } from "lucide-vue-next";
const props = defineProps({
  screen: Object,
  url: String,
  expanded: Boolean,
  loaded: Boolean,
  photo: String,
});
const emit = defineEmits(["toggle", "state", "manual"]);
const box = ref(),
  scale = ref(1);
let observer;
onMounted(() => {
  observer = new ResizeObserver(() => {
    scale.value = box.value.clientWidth / props.screen.width;
  });
  observer.observe(box.value);
});
onBeforeUnmount(() => observer.disconnect());
</script>
<template>
  <section class="device" :class="[screen.id, { enlarged: expanded }]">
    <button
      class="device-label"
      @click="emit('toggle')"
      :aria-label="(expanded ? 'Свернуть' : 'Увеличить') + ' · ' + screen.title"
    >
      <img v-if="photo" :src="photo" alt="" />
      <component v-else :is="screen.icon" />{{ screen.title }}
      <component :is="expanded ? Shrink : Expand" />
    </button>
    <div
      class="viewport"
      ref="box"
      :style="{ aspectRatio: screen.width + '/' + screen.height }"
    >
      <iframe
        v-if="url"
        :src="url"
        :title="screen.title"
        data-quiz-screen
        :style="{
          width: screen.width + 'px',
          height: screen.height + 'px',
          transform: 'scale(' + scale + ')',
        }"
        allow="fullscreen"
        @quiz-state="emit('state', $event.detail)"
        @quiz-manual="emit('manual')"
      />
      <div v-if="!loaded" class="connecting">Подключаемся…</div>
    </div>
  </section>
</template>
