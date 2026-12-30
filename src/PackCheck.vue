<script setup>
import { ref, onMounted, onBeforeUnmount } from "vue";
import { bankRequest } from "./session";
const emit = defineEmits(["checking"]);
const rounds = ref([]),
  total = ref(0),
  done = ref(0),
  warning = ref(""),
  failed = ref([]),
  busy = ref(true);
const abort = new AbortController();
function stop() {
  abort.abort();
  busy.value = false;
  emit("checking", false);
}
onBeforeUnmount(stop);
function decode(src) {
  return new Promise((resolve) => {
    const image = /\.(avif|gif|webp|jpe?g|png)$/i.test(src);
    const media = image
      ? new Image()
      : document.createElement(
          /\.(mp4|mov|webm|m4v)$/i.test(src) ? "video" : "audio",
        );
    const timeout = setTimeout(() => finish(false), 8000);
    function cancel() {
      finish(false);
    }
    function finish(ok) {
      clearTimeout(timeout);
      abort.signal.removeEventListener("abort", cancel);
      media.onload = media.onerror = media.onloadeddata = null;
      media.removeAttribute("src");
      if (!image) media.load();
      resolve(ok);
    }
    abort.signal.addEventListener("abort", cancel);
    media.onerror = () => finish(false);
    if (image) media.onload = () => finish(true);
    else {
      media.preload = "auto";
      media.muted = true;
      media.onloadeddata = () => finish(true);
    }
    media.src = src;
  });
}
onMounted(async () => {
  emit("checking", true);
  try {
    const bank = await bankRequest();
    if (abort.signal.aborted) return;
    warning.value = bank.notice || "";
    const counts = new Map(),
      assets = new Map();
    for (const q of bank.questions) {
      counts.set(q.round, (counts.get(q.round) || 0) + 1);
      const frames = [
        q.si?.First,
        ...(q.si?.More || []),
        ...(q.si?.Answers || []),
      ];
      const refs = [
        q.media,
        ...frames.flatMap((f) => [f?.Media, f?.Sound, ...(f?.Images || [])]),
      ];
      for (const ref of refs)
        if (ref?.startsWith("/asset/"))
          assets.set(ref, q.topic + " · " + q.points);
    }
    rounds.value = [...counts];
    total.value = assets.size;
    const queue = assets.entries();
    async function check() {
      for (const [src, question] of queue) {
        if (abort.signal.aborted) return;
        const ok = await decode(src);
        if (abort.signal.aborted) return;
        if (!ok) failed.value.push(question);
        done.value++;
      }
    }
    await Promise.all(Array.from({ length: 4 }, check));
  } catch (err) {
    warning.value = "Проверка не завершена. " + err.message;
  } finally {
    if (!abort.signal.aborted) stop();
  }
});
</script>
<template>
  <details class="pack-check">
    <summary>
      Раундов · {{ rounds.length }} · {{ busy ? "Проверяем медиа" : "Медиа" }}
      {{ done }} / {{ total }}
    </summary>
    <div v-for="[name, n] in rounds" :key="name" class="row">
      <span>{{ name }}</span><strong>{{ n }}</strong>
    </div>
    <button v-if="busy" class="plain" @click="stop">Остановить проверку</button>
  </details>
  <p class="notice" role="status" v-if="warning">{{ warning }}</p>
  <p class="notice" role="alert" v-if="failed.length">
    Браузер ведущего не открыл {{ failed.length }} вложений. Проверьте
    {{ failed.slice(0, 4).join(", ") }}.
  </p>
</template>
