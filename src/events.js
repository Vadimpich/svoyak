import { computed } from "vue";
import {
  Cat,
  Dices,
  Disc3,
  PiggyBank,
  WandSparkles,
  Bomb,
  Crown,
  ArrowLeftRight,
  Flame,
  Landmark,
} from "lucide-vue-next";
import { state } from "./session";

export const modes = {
  cat: {
    title: "Кот в мешке",
    icon: Cat,
    hint: "Бонус, штраф или обмен с соседом",
  },
  casino: {
    title: "Казино",
    icon: Dices,
    hint: "Ставка из своих баллов. Шанс 2%, выплата ×10",
  },
  roulette: {
    title: "Рулетка",
    icon: Disc3,
    hint: "Ставки всех игроков на красное, чёрное или зеро",
  },
  pig: {
    title: "Подложить свинью",
    icon: PiggyBank,
    hint: "Вызов сопернику на случайную сумму",
  },
  curse: {
    title: "Проклятие",
    icon: WandSparkles,
    hint: "Ответ с забавным условием. Ведущий проверяет оба требования.",
  },
  bomb: {
    title: "Бомба",
    icon: Bomb,
    hint: "Верный ответ передаёт бомбу дальше. У кого взорвётся — теряет 500.",
  },
  king: {
    title: "Царь горы",
    icon: Crown,
    hint: "Лидер против всех. При поражении он отдаёт по 100 каждому.",
  },
  swap: {
    title: "Обмен судьбами",
    icon: ArrowLeftRight,
    hint: "Орёл — обмен счётом, решка — штраф 500 инициатору.",
  },
  chair: {
    title: "Горячий стул",
    icon: Flame,
    hint: "Три вопроса на 100, 300 и 600. Ошибка сжигает выигрыш серии.",
  },
  tax: {
    title: "Налоговая",
    icon: Landmark,
    hint: "Четверть баллов лидера делится между остальными.",
  },
};

export const event = computed(() => state.value?.event);
export const actor = computed(() =>
  state.value?.players.find((p) => p.ID === event.value?.actor),
);
export const target = computed(() =>
  state.value?.players.find((p) => p.ID === event.value?.target),
);

export const respondent = computed(() =>
  event.value?.kind === "pig" ? target.value : actor.value,
);
export const caption = computed(() => {
  const e = event.value;
  if (!e) return "";
  const name = actor.value?.Name;
  switch (e.kind) {
    case "curse":
      return name + " · " + e.rule;
    case "bomb":
      return "Бомба у игрока " + name + " · Риск −500";
    case "king":
      return "Царь горы · " + name + " против всех";
    case "chair":
      return name + " · Вопрос " + e.step + " из 3 · В банке " + (e.pot || 0);
    case "pig":
      return "Дуэль · Отвечает " + target.value?.Name;
    default:
      return "";
  }
});
