export const titles = {
  pig: "Подложить свинью",
  curse: "Проклятие",
  bomb: "Бомба",
  king: "Царь горы",
  swap: "Обмен судьбами",
  chair: "Горячий стул",
  tax: "Налоговая",
};
export const rules = [
  "Отвечайте шёпотом",
  "Закройте глаза перед ответом",
  "Произнесите ответ в форме вопроса",
  "Говорите голосом робота",
  "Начните со слов «Я, конечно, не эксперт, но…»",
];
export const outcomes = {
  right: "Верный ответ",
  wrong: "Неверный ответ",
  missed: "Нет ответа",
  void: "Без изменения счёта",
  lifted: "Проклятие снято!",
  cursed: "Проклятие сработало",
  passed: "Бомба переходит",
  held: "Бомба остаётся",
  exploded: "Бомба взорвалась!",
  defused: "Бомба обезврежена",
  defended: "Лидер защитил трон",
  toppled: "Царь свергнут!",
  swapped: "Орёл! Счета поменялись",
  tails: "Решка! Штраф",
  earned: "Ступень пройдена",
  banked: "Выигрыш зачислен",
  burned: "Выигрыш сгорел",
  taxed: "Налог распределён",
  skip: "Пропуск",
};
export const stages = {
  intro: "Вступление",
  offer: "Выбор соперника",
  challenge: "Передача",
  flipping: "Бросок",
  question: "Вопрос",
  choice: "Забрать или рискнуть",
  roundResult: "Промежуточный итог",
  result: "Итог",
};
export const modes = {
  pig: [
    "offer",
    "challenge",
    "question",
    "right",
    "wrong",
    "missed",
    "void",
    "skip",
  ],
  curse: ["intro", "question", "lifted", "cursed", "void"],
  bomb: ["intro", "question", "passed", "held", "exploded", "defused", "void"],
  king: ["intro", "question", "defended", "toppled", "void"],
  swap: ["offer", "flipping", "swapped", "tails", "skip"],
  chair: ["intro", "question", "earned", "choice", "banked", "burned", "void"],
  tax: ["intro", "taxed", "skip"],
};
export function clip(kind, tag) {
  const stage = stages[tag]
    ? tag
    : ["earned", "passed", "held"].includes(tag)
      ? "roundResult"
      : "result";
  const outcome = stage === tag ? undefined : tag;
  const loop =
    (kind === "swap" && stage === "offer") ||
    (stage === "question" && ["chair", "bomb", "curse"].includes(kind));
  const durationMs = ["challenge", "flipping"].includes(stage)
    ? 2000
    : stage === "question"
      ? kind === "curse"
        ? 1260
        : kind === "bomb"
          ? 1350
          : 1000
      : stage === "choice"
        ? 550
        : outcome === "skip"
          ? 850
          : 1450;
  const loopCondition = loop
    ? {
        bomb: "Только при phase=open",
        swap: "Балансирование до подтверждения",
        chair: "Только на третьей ступени",
        curse: "Только пиктограмма робота",
      }[kind]
    : "Нет";
  return {
    id: [kind, stage, outcome].filter(Boolean).join("-"),
    kind,
    stage,
    outcome,
    tag,
    label: outcomes[tag] || stages[stage],
    durationMs,
    loop,
    loopCondition,
    previewFrames:
      stage === "challenge" || stage === "flipping"
        ? 60
        : outcome === "skip"
          ? 36
          : 72,
    previewFps: 30,
    holdMs: durationMs,
    limitMs: ["offer", "choice"].includes(stage) ? 20000 : undefined,
    hold: loop
      ? "Покой после вступления, локальное движение до сигнала"
      : "Последний кадр до смены состояния",
  };
}
export const clips = Object.keys(modes).flatMap((kind) =>
  modes[kind].map((tag) => clip(kind, tag)),
);
export const describe = (e) =>
  clip(
    e.kind,
    e.outcome && ["result", "roundResult"].includes(e.stage)
      ? e.outcome
      : e.stage,
  );
export function signal(room) {
  const e = room?.event;
  if (!e || !modes[e.kind]) return "";
  return JSON.stringify([
    e.id ?? e.eventId,
    e.kind,
    e.stage,
    e.stage === "result" || e.stage === "roundResult" ? e.outcome : null,
    e.step,
    e.round,
    e.stage === "question" ? (e.questionId ?? room.questionId) : null,
    e.actor,
    e.stage === "question" ? room.phase : null,
    room.phase === "answer",
  ]);
}
export function eventTime(e, remainingMs) {
  const limit = ["challenge", "flipping"].includes(e.stage)
    ? 2000
    : ["offer", "choice"].includes(e.stage)
      ? 20000
      : 0;
  return limit && Number.isFinite(remainingMs)
    ? Math.max(0, Math.min(limit, limit - remainingMs))
    : 0;
}
export function getPlayer(players, id) {
  if (id === undefined || id === null) return null;
  const p = Array.isArray(players)
    ? players.find((p) => String(p.id ?? p.ID) === String(id))
    : players?.[id];
  return p
    ? {
        ...p,
        id,
        name: p.name ?? p.Name ?? "",
        photo: p.photo ?? p.Photo ?? p.avatar ?? "",
        score: p.Score ?? p.score ?? 0,
      }
    : null;
}
export function deltas(e) {
  return (e.changes || []).filter((v) => v.delta !== 0);
}
export function before(p, e) {
  return (
    (p?.score ?? 0) -
    (e.changes || [])
      .filter((c) => String(c.id) === String(p?.id))
      .reduce((a, c) => a + c.delta, 0)
  );
}
export function ruleIndex(rule = "") {
  const i = rules.indexOf(rule);
  if (i >= 0) return i;
  return [/ш[её]пот/i, /глаз/i, /вопрос/i, /робот/i, /эксперт/i].findIndex(
    (x) => x.test(rule),
  );
}
