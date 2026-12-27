// The server reveals the result only after the three-second spin.
export const spinBoundary = 1.3,
  stopRate = 2;
export const stops = [1.49, 1.98, 2.5];
export const reveal = 2.63;
export const finish = 3.25;
export const startingReels = [1, 0, 3];
export function fmt(n) {
  return n.toLocaleString("ru-RU");
}
export function net(n) {
  return (n < 0 ? "−" : n > 0 ? "+" : "") + fmt(Math.abs(n));
}
export function reelTurn(i, from, to, t) {
  const step = Math.PI / 4;
  const end = stops[i],
    delay = 0.095 + i * 0.075;
  const u = Math.max(0, Math.min(1, (t - delay) / (end - delay)));
  const total = (i + 2) * 8 + ((to - from + 4) % 4);
  // Integrate an acceleration ramp, cruise and a long braking ramp.
  const ramp = 0.13,
    brake = 0.55;
  const distance =
    u < ramp
      ? (u * u) / (2 * ramp)
      : u < brake
        ? u - ramp / 2
        : 1 - (ramp + 1 - brake) / 2 - (1 - u) ** 2 / (2 * (1 - brake));
  const k = distance / (1 - (ramp + 1 - brake) / 2);
  const dt = Math.max(0, t - end);
  const click =
    dt < 0.2 ? Math.sin(dt * 31.416) * Math.exp(-dt * 13) * 0.053 : 0;
  return step * (from + k * total) + click;
}
export function spinAudio(row) {
  if (row == null) return [{ name: "roll", time: 0, volume: 0.71, rate: 0.9 }];
  return [
    ...stops.map((t, i) => ({
      name: "click",
      time: (t - spinBoundary) / stopRate,
      volume: 0.7,
      rate: 0.94 + 0.07 * i,
    })),
    {
      name: row <= 2 ? "tokens" : "thud",
      time: (reveal - spinBoundary) / stopRate,
      volume: 0.77,
      rate: row === 0 ? 0.85 : 1,
    },
  ];
}
