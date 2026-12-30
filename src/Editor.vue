<script setup>
import { ref, onMounted } from "vue";
import { bankRequest } from "./session";
import {
  Plus,
  Upload,
  Download,
  ArrowLeft,
  Trash2,
  Paperclip,
  FileText,
} from "lucide-vue-next";
const emit = defineEmits(["close"]);
const attaching = ref(false),
  fileError = ref("");
const b = ref(null),
  warn = ref(""),
  busy = ref(false),
  text = ref(""),
  paste = ref(false),
  selected = ref(0);
const blank = () => ({
  round: "Раунд 1",
  topic: "Разное",
  points: 100,
  text: "",
  answer: "",
});
function replace(bank, msg = "") {
  b.value = bank;
  selected.value = 0;
  fileError.value = "";
  warn.value = msg;
}
async function run(fn) {
  if (busy.value) return;
  busy.value = true;
  warn.value = "";
  try {
    await fn();
  } catch (e) {
    warn.value = e.message;
  } finally {
    busy.value = false;
    window.scrollTo(0, 0);
  }
}
onMounted(() => run(async () => replace(await bankRequest())));
function fromText() {
  let topic = "Разное",
    round = "Раунд 1",
    price = 0;
  const questions = [];
  for (let line of text.value.split(/\r?\n/)) {
    line = line.trim();
    if (!line) continue;
    if (/^раунд\s*:/i.test(line)) {
      round = line.split(":").slice(1).join(":").trim();
      continue;
    }
    if (/^(тема\s*:|#)/i.test(line)) {
      topic = line.replace(/^(тема\s*:|#+)/i, "").trim();
      price = 0;
      continue;
    }
    if (/^ответ\s*:/i.test(line) && questions.length) {
      questions.at(-1).answer = line.replace(/^ответ\s*:/i, "").trim();
      continue;
    }
    const m = line.match(/^(\d+)\s*[.:)]?\s+(.+)/);
    price = m && Number(m[1]) >= 10 ? Number(m[1]) : price + 100;
    const phrase = (m ? m[2] : line).replace(/^вопрос\s*:/i, "");
    const pair = phrase.split(
      /\s*(?:\||=>|\t|;|\s[—–-]\s|\sответ:)\s*|(?<=\?)\s+/i,
    );
    questions.push({
      round,
      topic,
      points: price,
      text: pair.shift().trim(),
      answer: pair
        .join(" ")
        .replace(/^ответ\s*:/i, "")
        .trim(),
    });
  }
  if (questions.length) {
    replace(
      { name: "Моя игра", questions },
      "Проверьте распознанные строки перед сохранением.",
    );
    paste.value = false;
  }
}
function load(e) {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  run(async () => {
    const limit = /\.(siq|zip)$/i.test(file.name) ? 512 : 128;
    if (file.size > limit * 1024 * 1024)
      throw Error("Максимум " + limit + " МБ");
    if (/\.txt$/i.test(file.name)) {
      text.value = await file.text();
      paste.value = true;
      return;
    }
    const result = await bankRequest(
      "/import?file=" + encodeURIComponent(file.name),
      file,
    );
    replace(result.bank, result.warnings);
    paste.value = false;
  });
}
function add() {
  fileError.value = "";
  const prev = b.value.questions.at(-1) || blank();
  b.value.questions.push({
    ...blank(),
    round: prev.round,
    topic: prev.topic,
    points: prev.points + 100,
  });
  selected.value = b.value.questions.length - 1;
}
function attach(e, q) {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 32 * 1024 * 1024) {
    fileError.value = "До 32 МБ на вложение";
    return;
  }
  fileError.value = "";
  attaching.value = true;
  const reader = new FileReader();
  reader.onloadend = () => (attaching.value = false);
  reader.onload = () => (q.media = reader.result);
  reader.onerror = () => (fileError.value = "Не удалось прочитать файл");
  reader.readAsDataURL(file);
}
function download() {
  run(async () => {
    const refs = new Set();
    JSON.stringify(b.value, (key, value) => {
      if (
        typeof value === "string" &&
        /^\/asset\/\d{4}\/[a-f0-9]{32}\.[a-z0-9]+$/.test(value)
      )
        refs.add(value);
      return value;
    });
    const data = new Map();
    let size = 0;
    for (const ref of refs) {
      const res = await fetch(ref);
      if (!res.ok) throw Error("Не удалось получить вложение");
      const blob = await res.blob();
      size += blob.size;
      if (size > 90 * 1024 * 1024)
        throw Error("Пакет слишком велик для JSON. Сохраните исходный SIQ");
      data.set(
        ref,
        await new Promise((ok, fail) => {
          const reader = new FileReader();
          reader.onload = () => ok(reader.result);
          reader.onerror = fail;
          reader.readAsDataURL(blob);
        }),
      );
    }
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(b.value, (key, v) => data.get(v) ?? v, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = b.value.name + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
}
function save() {
  run(async () => {
    await bankRequest("/bank", JSON.stringify(b.value));
    emit("close");
  });
}
</script>
<template>
  <main class="editor stack">
    <button class="plain" @click="emit('close')">
      <ArrowLeft /> Назад без сохранения
    </button>
    <h1>Банк вопросов</h1>
    <p v-if="warn" class="notice">{{ warn }}</p>
    <p v-if="busy">Загрузка…</p>
    <template v-else>
      <div class="actions">
        <label class="soft file"
          ><Upload /> Загрузить<input
            type="file"
            accept=".json,.siq,.csv,.tsv,.zip,.txt"
            @change="load"
        /></label>
        <button class="soft" @click="paste = !paste">
          <FileText /> Из текста
        </button>
      </div>
      <small>SIQ, JSON, CSV или TXT. Загрузка заменит черновик.</small>
      <div v-if="paste" class="stack">
        <textarea
          rows="7"
          v-model="text"
          placeholder="Тема: География&#10;100 Столица Италии? — Рим&#10;200 Где находится Лувр? Париж"
        ></textarea>
        <button class="primary" @click="fromText" :disabled="!text.trim()">
          Разобрать текст
        </button>
      </div>
      <template v-else-if="b">
        <button
          class="soft"
          @click="replace({ name: 'Моя игра', questions: [blank()] })"
        >
          <Plus /> Новый банк
        </button>
        <label>Название банка<input v-model="b.name" /></label>
        <div class="row">
          <h3>Вопросы · {{ b.questions.length }}</h3>
          <button class="plain" @click="download"><Download /> JSON</button>
        </div>
        <div class="stack card" v-for="(q, i) in b.questions" :key="i">
          <button
            class="summary"
            @click="
              fileError = '';
              selected = selected === i ? -1 : i;
            "
          >
            {{ i + 1 }}. {{ q.topic }} · {{ q.points }}
            {{
              !q.answer || (!q.text && !q.media && !q.si?.First?.Oral)
                ? "⚠"
                : ""
            }}<span>{{ q.text || "Без текста" }}</span>
          </button>
          <template v-if="i === selected">
            <div class="actions">
              <label>Раунд<input v-model="q.round" /></label
              ><label
                >Цена<input type="number" min="1" v-model.number="q.points"
              /></label>
            </div>
            <label>Тема<input v-model="q.topic" /></label>
            <label>Вопрос<textarea rows="2" v-model="q.text"></textarea></label>
            <label>Ответ<input v-model="q.answer" /></label>
            <p v-if="q.si?.More?.length || q.si?.Answers?.length">
              Фрагментов вопроса · {{ 1 + (q.si.More?.length || 0) }}. Ответа ·
              {{ q.si.Answers?.length || 0 }}
            </p>
            <audio
              v-if="
                q.media?.startsWith('data:audio') ||
                /\.(ogg|opus|wav|m4a|flac|mp3|aac)$/.test(q.media)
              "
              :src="q.media"
              controls
            ></audio>
            <video
              v-else-if="
                q.media?.startsWith('data:video') ||
                /\.(mp4|mov|webm|m4v)$/.test(q.media)
              "
              :src="q.media"
              controls
              playsinline
              class="preview"
              @error="
                fileError =
                  'Браузер не поддерживает это видео. Попробуйте MP4 с H.264.'
              "
            ></video>
            <p v-else-if="q.media?.startsWith('data:text/html')">
              Страница HTML
            </p>
            <img v-else-if="q.media" :src="q.media" class="preview" />
            <button
              v-if="q.media"
              class="plain"
              @click="
                q.media = '';
                fileError = '';
              "
            >
              Убрать вложение
            </button>
            <label class="soft file"
              ><Paperclip /> Фото, видео или аудио<input
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp,image/avif,audio/*,video/mp4,video/webm,video/quicktime,video/x-m4v"
                :disabled="attaching"
                @change="attach($event, q)"
            /></label>
            <small>До 32 МБ на файл</small>
            <p v-if="fileError" role="alert">{{ fileError }}</p>
            <button class="plain" @click="b.questions.splice(i, 1)">
              <Trash2 /> Удалить вопрос
            </button>
          </template>
        </div>
        <button class="soft" @click="add"><Plus /> Добавить вопрос</button>
        <button class="primary save" :disabled="attaching" @click="save">
          Сохранить для игры
        </button>
      </template>
    </template>
  </main>
</template>
