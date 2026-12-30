// Use the measured tile and the actual question, including SIQ media. There
// is no second rendering of the board or the question to swap in at the end.
const reduce = matchMedia("(prefers-reduced-motion: reduce)");

export function tvPages(room) {
  let origin;
  const easing = "cubic-bezier(.22,.72,.24,1)";
  function leave(el, done) {
    origin = null;
    if (reduce.matches) return done();
    if (el.classList.contains("board") && room.value.phase === "reading") {
      const tile = el.querySelector(
        `[data-tile="${room.value.questionIndex}"]`,
      );
      origin = tile?.getBoundingClientRect();
    }
    if (!origin && !el.classList.contains("question")) return done();
    // Keep the outgoing element in place while the next one takes its slot.
    // If a verdict is already on screen its canvas owns the transition.
    const opacity = getComputedStyle(el).opacity;
    if (Number(opacity) === 0) return done();
    const { offsetTop, offsetLeft, offsetWidth, offsetHeight } = el;
    Object.assign(el.style, {
      position: "absolute",
      top: offsetTop + "px",
      left: offsetLeft + "px",
      width: offsetWidth + "px",
      height: offsetHeight + "px",
      pointerEvents: "none",
    });
    el.inert = true;
    const fade = el.animate([{ opacity }, { opacity: 0 }], {
      duration: origin ? 720 : 390,
      easing,
      fill: "forwards",
    });
    fade.onfinish = fade.oncancel = () => done();
  }
  function enter(el) {
    const from = origin;
    origin = null;
    if (reduce.matches || el.classList.contains("board")) return;
    if (!from || room.value.mediaKind === "audio") {
      if (room.value.phase !== "answer" || !room.value.winner)
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 540, easing });
      return;
    }

    const box = el.getBoundingClientRect();
    const inset = [
      from.top - box.top,
      box.right - from.right,
      box.bottom - from.bottom,
      from.left - box.left,
    ]
      .map((n) => n + "px")
      .join(" ");
    const surface = getComputedStyle(el).getPropertyValue("--canvas");
    el.animate(
      [
        { clipPath: `inset(${inset} round 24px)`, backgroundColor: "#6346d1" },
        {
          clipPath: "inset(0px round 0px)",
          backgroundColor: surface,
          offset: 0.81,
        },
        { clipPath: "inset(0px round 0px)", backgroundColor: surface },
      ],
      { duration: 1050, easing: "cubic-bezier(.42,0,.2,1)" },
    );
    // Let the content reach full opacity at its final size, even on a short
    // question. Avoid retaining clip-path, which would crop later media.
    for (const child of el.children) {
      child.animate([{ opacity: 0 }, { opacity: 1 }], {
        delay: 540,
        duration: 540,
        easing,
        fill: "backwards",
      });
    }
  }
  return { leave, enter };
}
