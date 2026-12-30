import {
  Dices,
  CircleDot,
  Cat,
  PiggyBank,
  WandSparkles,
  Bomb,
  Crown,
  ArrowLeftRight,
  Flame,
  Landmark,
  LayoutGrid,
  Layers,
  Radio,
  Check,
  X,
  Disc3,
  Trophy,
  Zap,
} from "lucide-vue-next";
import { titles, clip, modes } from "../events/clips.js";
import { streakInfo } from "../blitz/streak.js";
import { example, roster } from "./example.js";

const item = (id, title, icon, variants) => ({
  id,
  title,
  icon,
  variants: variants.map(([id, label, duration]) => ({ id, label, duration })),
});
const cases = {
  casino: [
    ["win", "Джекпот"],
    ["loss", "Проигрыш"],
  ],
  cat: [
    ["bonus", "Находка"],
    ["penalty", "Штраф"],
    ["gift", "Подарок"],
    ["steal", "Кража"],
  ],
};
const sequence = {
  pig: ["offer", "challenge", "question", "right"],
  curse: ["intro", "question", "cursed"],
  bomb: ["intro", "passed", "exploded"],
  king: ["intro", "toppled"],
  swap: ["offer", "flipping", "swapped"],
  chair: ["intro", "earned", "choice", "banked"],
  tax: ["intro", "taxed"],
};
const icons = {
  pig: PiggyBank,
  curse: WandSparkles,
  bomb: Bomb,
  king: Crown,
  swap: ArrowLeftRight,
  chair: Flame,
  tax: Landmark,
};
const single = (id, title, icon, duration) =>
  item(id, title, icon, [["play", "Просмотр", duration]]);
const length = (tag) =>
  ["challenge", "flipping"].includes(tag)
    ? 2
    : tag === "question"
      ? 2.55
      : tag === "skip"
        ? 1.5
        : 2.96;
export const groups = [
  {
    label: "События",
    items: [
      item(
        "casino",
        "Казино",
        Dices,
        cases.casino.map((v) => [...v, 7.85]),
      ),
      item("roulette", "Рулетка", CircleDot, [
        ["red", "Красное", 8.6],
        ["black", "Чёрное", 8.6],
        ["zero", "Зеро", 8.6],
      ]),
      item(
        "cat",
        "Кот в мешке",
        Cat,
        cases.cat.map((v) => [...v, 5.4]),
      ),
      ...Object.keys(icons).map((kind) =>
        item(kind, titles[kind], icons[kind], [
          [
            "all",
            "Вся сцена",
            sequence[kind].reduce((a, v) => a + length(v), 0),
          ],
          ...modes[kind].map((tag) => [
            tag,
            clip(kind, tag).label,
            Math.max(2.5, length(tag)),
          ]),
        ]),
      ),
    ],
  },
  {
    label: "Игра",
    items: [
      single("intro", "Начало раунда", LayoutGrid, 3.8),
      single("question", "Выбор вопроса", Layers, 3.6),
      single("music", "Угадай мелодию", Disc3, 6.8),
      single("buzz", "Кнопка ответа", Radio, 3.4),
      single("correct", "Верный ответ", Check, 3.1),
      item("wrong", "Ошибка", X, [
        ["miss", "Промах", 3],
        ["broken", "Серия прервана", 3],
      ]),
      item(
        "streak",
        "Серия ответов",
        Zap,
        Array.from({ length: 7 }, (_, i) => [
          String(i + 2),
          streakInfo(i + 2).title,
          3.55,
        ]),
      ),
      item("final", "Финал", Trophy, [
        ["winner", "Победа", 5.3],
        ["tie", "Ничья", 5.3],
      ]),
    ],
  },
];
export const items = groups.flatMap((g) => g.items);
export function sample(kind, tag, seconds) {
  if (modes[kind]) {
    const list = tag === "all" ? sequence[kind] : [tag];
    let current = list[0],
      local = seconds;
    for (let i = 1; i < list.length && local >= length(current); i++) {
      local -= length(current);
      current = list[i];
    }
    const opts = { step: kind === "chair" && tag !== "all" ? 2 : 1, rule: 3 };
    if (kind === "bomb" && tag === "all" && current === "exploded")
      opts.actor = "k";
    const room = example(kind, current, opts);
    return {
      id: current,
      room,
      time: local,
      duration: tag === "all" ? length(current) : Infinity,
    };
  }
  const players = roster.map((p) => ({ ...p, score: p.Score }));
  const data = {
    player: 0,
    players,
    before: [0, 0, 0],
    streaks: [0, 0, 0],
    topics: ["Кино", "Музыка", "Космос", "Путешествия", "Природа"],
    values: Array.from({ length: 5 }, () => [100, 200, 300, 400, 500]),
    row: 2,
    col: 2,
    category: "Космос",
    value: 300,
    question: "Какая планета ближе всего к Солнцу?",
    used: [],
  };
  let mode = kind,
    time = seconds,
    label = "";
  if (kind === "casino" || kind === "cat") {
    const casino = kind === "casino",
      wait = casino ? 1.12 : 1.04,
      delay = casino ? 3 : 2;
    const stage =
      seconds < wait
        ? "offer"
        : seconds < wait + delay
          ? casino
            ? "spinning"
            : "opening"
          : "result";
    const delta = {
      win: 900,
      loss: -100,
      bonus: 300,
      penalty: -200,
      gift: -200,
      steal: 200,
    }[tag];
    data.sceneTime =
      stage === "offer" ? 0 : stage === "result" ? wait + delay : wait;
    time -= data.sceneTime;
    data.event = { kind, stage, amount: stage === "offer" ? 0 : 100, delta: 0 };
    if (stage === "result") {
      data.event.outcome = tag;
      data.event.delta = delta;
      players[0].score += delta;
      if (!casino)
        label = {
          bonus: "Маша получает +300",
          penalty: "Маша теряет 200",
          gift: "Маша дарит Коле 200",
          steal: "Маша забирает у Коли 200",
        }[tag];
    } else if (!casino)
      label = stage === "offer" ? "Ходит Маша" : "Маша открывает мешок…";
  }
  if (kind === "streak") {
    mode = "correct";
    data.streaks[0] = Number(tag);
    data.before[0] = Number(tag) - 1;
    data.milestone = true;
  }
  if (kind === "correct") data.streaks[0] = 1;
  if (tag === "broken") data.before[0] = 3;
  if (tag === "tie") players[2].score = players[0].score;
  if (kind === "question") time = Math.max(0, seconds - 0.64);
  return { id: data.event?.stage || kind, mode, time, data, label };
}
