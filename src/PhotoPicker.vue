<script setup>
import { ref, onBeforeUnmount } from "vue";
import { Camera, Trash2 } from "lucide-vue-next";
defineProps({ current: String });
const emit = defineEmits(["change", "busy"]);
const preview = ref(""),
  problem = ref(""),
  loading = ref(false);
function update(blob) {
  if (preview.value) URL.revokeObjectURL(preview.value);
  preview.value = blob ? URL.createObjectURL(blob) : "";
  problem.value = "";
  emit("change", blob);
}
onBeforeUnmount(() => URL.revokeObjectURL(preview.value));
async function pick(e) {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const url = URL.createObjectURL(file);
  loading.value = true;
  emit("busy", true);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256,
    );
    const thumb = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
    );
    if (!thumb) throw Error();
    update(thumb);
  } catch {
    problem.value = "Не удалось открыть фото. Попробуйте JPEG или PNG.";
  } finally {
    URL.revokeObjectURL(url);
    loading.value = false;
    emit("busy", false);
  }
}
</script>
<template>
  <div class="photo-picker">
    <label class="photo-label file">
      <span class="photo-preview"
        ><img
          v-if="preview || current"
          :src="preview || current"
          alt="Фото игрока" /><Camera v-else
      /></span>
      <span
        >{{
          loading
            ? "Подготовка…"
            : preview || current
              ? "Заменить фото"
              : "Выбрать фото"
        }}<small>Из галереи телефона</small></span
      >
      <input
        type="file"
        accept="image/*"
        aria-label="Фото из галереи"
        :disabled="loading"
        @change="pick"
      />
    </label>
    <button
      type="button"
      class="icon"
      aria-label="Удалить фото"
      v-if="preview || current"
      :disabled="loading"
      @click="update(null)"
    >
      <Trash2 />
    </button>
  </div>
  <p v-if="problem" role="alert">{{ problem }}</p>
</template>
