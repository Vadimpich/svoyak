import { ref, computed, shallowRef } from "vue";
const [route, room, invite] = location.hash.slice(1).split("/");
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
export function connect(name = "") {
  if (status.value === "connecting") return;
  lastName = name;
  error.value = "";
  status.value = "connecting";
  key = localStorage.getItem(storage()) || "";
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
      }),
    );
  ws.onmessage = (e) => {
    const data = JSON.parse(e.data);
    if (data.fatal) {
      if (
        ["Комната не найдена", "Ссылка устарела. Подключитесь заново"].includes(
          data.fatal,
        ) &&
        role === "tv" &&
        code.value
      ) {
        localStorage.removeItem(storage());
        location.replace("/#tv");
        location.reload();
        return;
      }
      localStorage.removeItem(storage());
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
      localStorage.setItem(storage(), key);
      history.replaceState(
        null,
        "",
        "/#" + (role === "player" ? "join" : role) + "/" + data.code,
      );
      return;
    }
    status.value = "online";
    state.value = data;
  };
  ws.onclose = () => {
    if (socket !== ws || status.value === "idle") return;
    status.value = "retry";
    clearTimeout(retry);
    retry = setTimeout(() => connect(lastName), 1200);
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
if (role !== "player" || (code.value && localStorage.getItem(storage())))
  connect();
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && status.value === "retry") {
    clearTimeout(retry);
    connect(lastName);
  }
});
