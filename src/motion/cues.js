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
    if (
      prev &&
      !prev.demo &&
      (prev.phase === "lobby" ||
        prev.round !== room.round ||
        (prev.phase === "board" && room.page !== prev.page))
    )
      return { mode: "intro", duration: 1.78, ...gridData(room.board) };
    return;
  }
  if (!q) return;
  if (phase === "buzz" && room.winner)
    return { mode: "buzz", id: room.winner, duration: 1.55 };
  if (phase === "answer" && room.winner && prev?.phase === "buzz")
    return { mode: "correct", id: room.winner, duration: 1.65 };
  if (phase === "open" && prev?.phase === "buzz")
    return { mode: "wrong", id: prev.winner, duration: 1.1 };
  if (phase === "reading" && prev?.board && !q.media)
    return {
      mode: "question",
      duration: 1.24,
      ...gridData(prev.board, room.questionIndex, q),
    };
  if (
    ["reading", "open"].includes(phase) &&
    (room.mediaKind === "audio" || q.media?.startsWith("/media/audio/"))
  )
    return { mode: "music" };
}

function gridData(board, index, q) {
  const topics = [],
    values = [],
    used = [];
  let row = 0,
    col = 0;
  for (const tile of board) {
    let r = topics.indexOf(tile.Topic);
    if (r === -1) {
      r = topics.push(tile.Topic) - 1;
      values.push([]);
    }
    const j = values[r].push(tile.Points) - 1;
    if (tile.Used) used.push(r + ":" + j);
    if (
      index === tile.Index ||
      (index == null &&
        !tile.Used &&
        tile.Topic === q?.topic &&
        tile.Points === q.points)
    ) {
      row = r;
      col = j;
    }
  }
  return {
    topics,
    values,
    used,
    row,
    col,
    category: topics[row],
    value: values[row][col],
    question: q?.text || "",
  };
}
