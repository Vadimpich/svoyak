import { clip, rules } from "../events/clips.js";
export const roster = [
  { id: "m", name: "Маша", Score: 1200, color: "#ac3f77" },
  { id: "k", name: "Коля", Score: 300, color: "#3866be" },
  { id: "l", name: "Лена", Score: 650, color: "#247e7d" },
];
const questions = [
  ["Космос", "Какая планета ближе всего к Солнцу?", "Меркурий"],
  ["География", "Какой океан на Земле самый большой?", "Тихий океан"],
  ["Музыка", "Сколько струн у классической гитары?", "Шесть"],
];
export function example(
  kind,
  tag,
  {
    actor = "m",
    target = "k",
    who = "k",
    step = 1,
    rule = 0,
    phase = "open",
    topic = 0,
    serial = 0,

    remainingMs,
    amount = 300,
  } = {},
) {
  const q = questions[topic % questions.length],
    { stage, outcome } = clip(kind, tag);
  const players = roster.map((p) => ({ ...p }));
  const actorP = players.find((p) => p.id === actor),
    targetP = players.find((p) => p.id === target);
  const event = {
    id: serial,
    kind,
    stage,
    outcome,
    actor,
    step,
    rule: rules[rule],
    amount,
    topic: q[0],
    changes: [],
    remainingMs,
  };
  if (stage !== "offer") event.target = target;
  if (kind === "chair") {
    event.pot = [0, 100, 300][step - 1];
    if (["earned", "choice", "banked"].includes(tag))
      event.pot = [100, 300, 600][step - 1];
    event.amount = [100, 300, 600][step - 1];
  }
  if (tag === "passed") {
    event.previousActor = actor;
    event.actor = target;
  }
  const put = (id, delta) => {
    event.changes.push({ id, delta });
    players.find((p) => p.id === id).Score += delta;
  };
  if (kind === "pig" && ["right", "wrong", "missed"].includes(tag)) {
    const movement = tag === "right" ? amount : -amount;
    put(actor, -movement);
    put(target, movement);
  }
  if (["lifted", "defended"].includes(tag)) put(actor, amount);
  if (tag === "cursed") put(actor, -amount);
  if (["exploded", "tails"].includes(tag)) put(actor, -500);
  if (tag === "swapped") {
    const diff = targetP.Score - actorP.Score;
    put(actor, diff);
    put(target, -diff);
  }
  if (tag === "banked") put(actor, event.pot);
  if (tag === "toppled" || tag === "taxed") {
    const loss =
      tag === "toppled"
        ? 100 * (players.length - 1)
        : Math.floor(actorP.Score * 0.25);
    put(actor, -loss);
    const rest = players.filter((p) => p.id !== actor);
    rest.forEach((v, i) =>
      put(
        v.id,
        Math.floor(loss / rest.length) + (i < loss % rest.length ? 1 : 0),
      ),
    );
  }
  if (kind === "tax")
    event.amount = Math.floor(
      (actorP.Score - (event.changes[0]?.delta ?? 0)) * 0.25,
    );
  const answered =
    ["pig", "curse", "king", "bomb", "chair"].includes(kind) &&
    ["roundResult", "result"].includes(stage) &&
    !["skip", "banked", "void", "exploded", "defused"].includes(tag);
  return {
    event,
    players,
    demo: true,
    phase: stage === "question" ? phase : answered ? "answer" : stage,
    respondent: who,
    topic: q[0],
    questionText: q[1],
    correctAnswer: q[2],
  };
}
