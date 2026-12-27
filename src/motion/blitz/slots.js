// The server reveals the result at three seconds. All outcomes share the
// exact same trajectory and angular velocity until that point.
export const spinBoundary = 3;
export const stops = [3.56, 4.01, 4.55];
export const reveal = 4.68;
export const startingReels = [1, 0, 3];
export function fmt(n) {
  return n.toLocaleString("ru-RU");
}
export function net(n) {
  return (n < 0 ? "−" : n > 0 ? "+" : "") + fmt(Math.abs(n));
}
export function reelTurn(i, from, to, t) {
  const step = Math.PI / 4,
    speed = 19 + i * 1.1;
  const delay = 0.24 + 0.055 * i,
    ramp = 0.49,
    x = Math.max(0, t - delay);
  if (x < ramp) {
    const u = x / ramp;
    return step * (from + speed * ramp * u * u * u * (1 - u * 0.5));
  }
  if (t <= spinBoundary) return step * (from + speed * (x - ramp / 2));
  const position = from + speed * (spinBoundary - delay - ramp / 2);
  const duration = stops[i] - spinBoundary;
  const goal =
    to + 4 * Math.round((position + speed * duration * 0.49 - to) / 4);
  const u = Math.min(1, (t - spinBoundary) / duration);
  const settle = Math.max(0, t - stops[i]);
  const offset =
    (goal - position) * u * u * (3 - 2 * u) +
    speed * duration * u * (1 - u) ** 2;
  return (
    step * (position + offset) +
    0.045 * Math.sin(settle * 26) * Math.exp(-settle * 13)
  );
}
export function spinAudio(row) {
  if (row == null)
    return [{ name: "roll", time: 0.19, volume: 0.64, rate: 0.86 }];
  return [
    ...stops.map((t, i) => ({
      name: "click",
      time: t - spinBoundary,
      volume: 0.7,
      rate: 0.94 + 0.07 * i,
    })),
    {
      name: row === 0 ? "tokens" : "thud",
      time: reveal - spinBoundary,
      volume: 0.77,
      rate: row === 0 ? 0.85 : 1,
    },
  ];
}
