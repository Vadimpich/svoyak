import { ref, computed, shallowRef, watch } from "vue";
export const symbols = [
  { emoji: "👏", label: "Аплодисменты" },
  { emoji: "🔥", label: "Огонь" },
  { emoji: "😂", label: "Смешно" },
  { emoji: "😮", label: "Удивление" },
  { emoji: "🤔", label: "Задумался" },
  { emoji: "❤️", label: "Сердце" },
];
export const reactions = ref({});
let sequence = 0;
function showReaction({ player, reaction }) {
  const id = ++sequence;
  reactions.value[player] = { id, index: reaction };
  setTimeout(() => {
    if (reactions.value[player]?.id === id) delete reactions.value[player];
  }, 2600);
}
const [route, room, invite] = location.hash.slice(1).split("/");
// Same-origin demo frames keep their credentials in memory, separate from a real party.
const screen = window.frameElement?.hasAttribute("data-quiz-screen")
  ? window.frameElement
  : null;
const storageArea = screen ? null : localStorage;
export const role =
  route === "host"
    ? "host"
    : route === "join"
      ? "player"
      : route === "tv"
        ? "tv"
        : matchMedia("(max-width: 700px)").matches
          ? "player"
          : "tv";
export const code = ref(room || ""),
  state = shallowRef(null),
  error = ref(""),
  status = ref("idle");
export const me = computed(() =>
  state.value?.players.find((p) => p.ID === state.value.role),
);
export const winner = computed(() =>
  state.value?.players.find((p) => p.ID === state.value.winner),
);
export const ranking = computed(() =>
  [...(state.value?.players || [])].sort((a, b) => b.Score - a.Score),
);
let socket,
  retry,
  key = "",
  firstInvite = invite,
  lastName = "";
const storage = () => "svoyak-" + role + "-" + code.value;
let lastSeen = 0;
function reconnect() {
  if (status.value === "idle") return;
  const old = socket;
  socket = null;
  old?.close();
  clearTimeout(retry);
  status.value = "retry";
  retry = setTimeout(() => connect(lastName), 650);
}
export function connect(name = "") {
  if (status.value === "connecting") return;
  lastName = name;
  error.value = "";
  status.value = "connecting";
  lastSeen = Date.now();
  if (!screen) key = storageArea.getItem(storage()) || "";
  const ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/ws",
  );
  socket = ws;
  ws.onopen = () =>
    ws.send(
      JSON.stringify({
        role,
        code: code.value,
        key,
        name,
        invite: firstInvite,
        showcase: !!screen,
      }),
    );
  ws.onmessage = (e) => {
    if (ws !== socket) return;
    lastSeen = Date.now();
    const data = JSON.parse(e.data);
    if (data.pong) return;
    if (data.reaction != null) {
      showReaction(data);
      return;
    }
    if (data.fatal) {
      if (
        ["Комната не найдена", "Ссылка устарела. Подключитесь заново"].includes(
          data.fatal,
        ) &&
        role === "tv" &&
        code.value
      ) {
        storageArea?.removeItem(storage());
        location.replace("/#tv");
        location.reload();
        return;
      }
      if (!firstInvite && storageArea?.getItem(storage()) === key)
        storageArea.removeItem(storage());
      firstInvite = "";
      error.value = data.fatal;
      status.value = "idle";
      state.value = null;
      return;
    }
    if (data.error) {
      error.value = data.error;
      return;
    }
    if (data.key) {
      code.value = data.code;
      key = data.key;
      firstInvite = "";
      storageArea?.setItem(storage(), key);
      history.replaceState(
        null,
        "",
        "/#" + (role === "player" ? "join" : role) + "/" + data.code,
      );
      return;
    }
    status.value = "online";
    state.value = data;
    screen?.dispatchEvent(
      new CustomEvent("quiz-state", { detail: { data, send, uploadPhoto } }),
    );
  };
  ws.onclose = () => {
    if (socket !== ws || status.value === "idle") return;
    reconnect();
  };
}
export function send(action, extra = {}) {
  if (socket?.readyState === WebSocket.OPEN && state.value)
    socket.send(JSON.stringify({ action, epoch: state.value.epoch, ...extra }));
}
export async function bankRequest(path = "/bank", body) {
  const res = await fetch(
    path + (path.includes("?") ? "&" : "?") + "code=" + code.value,
    { method: body == null ? "GET" : "POST", headers: { "X-Host": key }, body },
  );
  if (!res.ok) throw Error(await res.text());
  return res.json();
}
export function go(hash) {
  location.hash = hash;
  location.reload();
}
if (screen && role === "player") connect("Маша");
else if (
  role !== "player" ||
  (code.value && (invite || storageArea?.getItem(storage())))
)
  connect();
if (screen) {
  const manual = () => screen.dispatchEvent(new Event("quiz-manual"));
  document.addEventListener("pointerdown", manual, true);
  document.addEventListener("keydown", manual, true);
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
function checkLink() {
  if (document.hidden) return;
  if (status.value === "online" || status.value === "connecting") {
    if (Date.now() - lastSeen > 8000) reconnect();
    else if (status.value === "online") send("ping");
  }
}
setInterval(checkLink, 3000);
window.addEventListener("offline", reconnect);
window.addEventListener("online", checkLink);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && status.value === "retry") {
    clearTimeout(retry);
    connect(lastName);
  } else checkLink();
  keepAwake();
});

let wake,
  requesting = false;
async function keepAwake() {
  if (!navigator.wakeLock || screen || requesting) return;
  if (document.hidden || !state.value || state.value.phase === "final") {
    await wake?.release().catch(() => {});
    wake = null;
    return;
  }
  if (wake && !wake.released) return;
  requesting = true;
  try {
    wake = await navigator.wakeLock.request("screen");
  } catch {
    /* Optional on local HTTP. */
  } finally {
    requesting = false;
  }
}
watch(() => state.value?.phase, keepAwake);
document.addEventListener("pointerdown", keepAwake, { once: true });

export async function uploadPhoto(blob) {
  const res = await fetch("/avatar/" + code.value, {
    method: blob ? "POST" : "DELETE",
    headers: { "X-Player": key },
    body: blob,
  });
  if (!res.ok) throw Error(await res.text());
}
