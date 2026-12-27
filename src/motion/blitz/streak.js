// A player's own miss is the only result that clears their personal streak.
export function nextStreaks(previous, mode, player) {
  return previous.map((v, i) => {
    const n = Number.isSafeInteger(v) && v >= 0 ? v : 0;
    if (i !== player) return n;
    if (mode === "correct") return n + 1;
    return mode === "wrong" ? 0 : n;
  });
}

// [announcement, bright rim, body, outer glow]. Counters keep growing above tier 7.
const levels = [
  ["Двойной удар!", "#ffe895", "#ff9123", "#ed3908"],
  ["Хет-трик!", "#fff298", "#ff7915", "#fc2706"],
  ["В огне!", "#ffe382", "#ff531b", "#fc063b"],
  ["Не остановить!", "#ffe29f", "#ff3565", "#d5087f"],
  ["Шесть из шести!", "#fff4ff", "#ed54ff", "#7532ff"],
  ["Легенда!", "#edffff", "#35dcff", "#6040ff"],
];
export function streakInfo(n) {
  const index = Math.max(0, Math.min(5, n - 2));
  const [title, hot, mid, edge] = levels[index];
  return {
    title: n > 7 && n % 2 === 0 ? "Без промаха!" : title,
    hot,
    mid,
    edge,
    level: index / 5,
  };
}
export const reel = [1.73, 1.86, 1.86, 1.86, 1.86, 1.86, 2.65, 2.3];
export function soundFor(mode, n, before) {
  if (mode === "wrong" && before >= 2)
    return [{ name: "fizzle", rate: 1, volume: 0.91 }];
  if (mode !== "correct") return [];
  const s = [
    {
      name: "spark",
      rate: Math.min(1.48, 1 + (n - 1) * 0.075),
      volume: n === 1 ? 0.7 : 0.46,
    },
  ];
  if (n >= 2)
    s.push({
      name: "burst",
      rate: Math.max(0.82, 1.52 - 0.1 * n),
      volume: Math.min(0.95, 0.37 + 0.09 * n),
    });
  return s;
}
