// Pick a scene only on a relevant transition. Roster updates, reactions and
// reconnects must never trigger another verdict, spin or question.
export function cueFor(room, prev) {
  const { phase, event: e, question: q } = room;
  if (e?.kind === "roulette") return;
  if (e) return { mode: e.kind, stage: e.stage };
  if (phase === "final" && room.players.length)
    return { mode: "final", duration: 5.25 };
  if (phase === "board") {
    if (room.topicsLeft) return;
    const old = prev?.event;
    if (
      !prev?.demo &&
      ["offer", "intro"].includes(old?.stage) &&
      ["pig", "swap", "tax"].includes(old.kind)
    )
      return {
        mode: old.kind,
        skip: { ...old, stage: "result", outcome: "skip" },
        duration: 0.9,
      };
    return;
  }
  if (!q) return;
  if (phase === "buzz" && room.winner)
    return { mode: "buzz", id: room.winner, duration: 2.85 };
  if (phase === "answer" && room.winner && prev?.phase === "buzz")
    return { mode: "correct", id: room.winner, duration: 3.1 };
  if (prev?.phase === "buzz" && phase === "retry")
    return { mode: "wrong", id: prev.winner, duration: 2.8 };
  if (
    ["reading", "open"].includes(phase) &&
    (room.mediaKind === "audio" || q.media?.startsWith("/media/audio/"))
  )
    return { mode: "music" };
}
