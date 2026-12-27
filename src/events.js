import { computed } from "vue";
import { Cat, Dices, PiggyBank } from "lucide-vue-next";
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
  pig: {
    title: "Подложить свинью",
    icon: PiggyBank,
    hint: "Вызов сопернику на случайную сумму",
  },
};

export const event = computed(() => state.value?.event);
export const actor = computed(() =>
  state.value?.players.find((p) => p.ID === event.value?.actor),
);
export const target = computed(() =>
  state.value?.players.find((p) => p.ID === event.value?.target),
);
