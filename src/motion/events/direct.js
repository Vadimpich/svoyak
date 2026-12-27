import {
  titles,
  stages,
  outcomes,
  getPlayer,
  deltas,
  before,
  ruleIndex,
} from "./clips.js";
import {
  bg,
  yellow,
  white,
  nice,
  signed,
  clamp,
  mix,
  ease,
  jump,
  arc,
} from "./draw.js";
const pi = Math.PI;
const touch = (a, b) => String(a) === String(b);
function place(obj, x, y, scale = 1, yaw = 0, pitch = 0, roll = 0, z = 0) {
  obj.visible = scale > 0.001;
  obj.position.set(x - 960, 540 - y, z);
  obj.scale.setScalar(Math.max(scale, 0.00001));
  obj.rotation.set(pitch, yaw, roll, "YXZ");
  return obj;
}
export function direct(props, room, time, oldHolder, reduced, studio = false) {
  for (const root of props.roots) root.visible = false;
  const e = room.event,
    { kind, stage } = e,
    question = stage === "question",
    offer = stage === "offer",
    final = stage === "result",
    round = stage === "roundResult",
    answer = room.phase === "answer" && (round || final),
    outcome = final || round ? e.outcome : null,
    skipped = outcome === "skip",
    none = outcome === "void",
    result = final || round,
    changes = deltas(e),
    rule = e.rule || "",
    by = (id) => getPlayer(room.players, id),
    actor = by(e.actor),
    target = offer || skipped ? null : by(e.target),
    A = actor?.name || "",
    B = target?.name || "",
    Y = studio
      ? kind === "bomb"
        ? 421
        : kind === "king"
          ? 387
          : 405
      : answer
        ? 459
        : 494,
    F = studio
      ? kind === "pig"
        ? 1.39
        : kind === "king"
          ? 1.22
          : kind === "curse"
            ? 1.21
            : 1.35
      : answer
        ? 0.9
        : 1;
  const t = reduced
    ? stage === "challenge" || stage === "flipping"
      ? 2
      : 1.55
    : time;
  const S = (a, b) => ease(t, a, b),
    J = (a, b) => jump(t, a, b);
  const draw = [],
    add = (fn) => draw.push(fn);
  let title = outcomes[outcome] || titles[kind],
    line = "",
    sub = "";
  function label(p, x, y, max = 435) {
    add(({ text }) =>
      text(
        p?.name,
        x,
        y,
        studio ? 46 : 43,
        white,
        max,
        studio ? 740 : 720,
        studio ? "Title" : "Text",
      ),
    );
  }
  function face(p, x, y, r = 84, unknown = false) {
    add(({ avatar }) => avatar(p, x, y, r, unknown));
  }
  function pair(scores = false) {
    for (const [i, p] of [actor, target].entries()) {
      let x = i ? (studio ? 1548 : 1500) : studio ? 372 : 420;
      face(p, x, Y - (studio ? 40 : 37), studio ? 99 : 92, !p);
      label(p, x, Y + (studio ? 102 : 112), 480);
      if (scores && p)
        add(({ text, rect }) => {
          const u = outcome === "swapped" ? S(0.42, 1.22) : 0,
            sign = i ? -1 : 1;
          const cx = x + (studio ? 1176 : 1080) * sign * u,
            cy = Y + (studio ? 184 : 207) - (studio ? 50 : 78) * sign * arc(u);
          const score =
            outcome === "tails" && i === 0 && t > 0.87 ? p.score : before(p, e);
          rect(
            cx,
            cy,
            212,
            studio ? 66 : 80,
            22,
            studio ? "#121131" : "#452e87",
          );
          text(
            nice(score),
            cx,
            cy,
            studio ? 41 : 48,
            studio ? "#ffda46" : white,
            184,
            800,
            studio ? "Title" : "Text",
          );
        });
    }
  }
  function drawChair(x, y, scale, step, kick = 0, off = 0) {
    const { root, seat, springs, lights } = props.chair;
    place(root, x, y, scale, -0.25, 0.12);
    seat.position.y = -(step - 1) * 13 + kick;
    for (const spring of springs)
      spring.scale.y = Math.max(0.07, (73 + seat.position.y) / 73);
    lights.forEach((v, i) => {
      v.material = props.surface(i < step - off ? props.lemon : props.ink);
    });
  }
  function littleSign(x, y, k) {
    switch (kind) {
      case "pig":
        place(props.pig.root, x, y, 0.5 * k, -0.8, 0.1);
        break;
      case "curse":
        place(props.hat, x, y + 14 * k, 0.58 * k, 0.15, 0.25, -0.16);
        break;
      case "king":
        place(props.throne.crown, x, y, 0.98 * k, 0.25, 0.15, -0.14);
        break;
      case "bomb":
        place(props.bomb.root, x, y, 0.45 * k, -0.14, 0.08);
        break;
      case "chair":
        drawChair(
          x,
          y,
          0.49 * k,
          step,
          step === 3 && !reduced ? Math.sin(31 * t) * 3 : 0,
        );
        break;
    }
  }
  const step = clamp(Number(e.step) || 1, 1, 3),
    pot = e.pot ?? 0,
    prizes = [100, 300, 600];
  const c = props.chair,
    b = props.bomb,
    p = props.pig;
  // Every transform is sampled from room time, including the first frame after a cut.
  p.key.rotation.y = 0.74;
  p.body.rotation.z = 0;
  p.wheels.forEach((w) => (w.rotation.z = 0));
  b.shell.visible = b.fuse.visible = b.flame.visible = true;
  b.smoke.visible = b.burnt.visible = false;
  b.shell.scale.setScalar(1);
  b.fuse.rotation.z = 0;
  b.flame.rotation.z = 0;
  b.flame.scale.setScalar(1);
  if (question) {
    const who = kind === "pig" ? target : actor,
      whoName = who?.name || "";
    const current = by(room.respondent ?? room.buzzer ?? room.answeringId);
    if (kind === "bomb" && room.phase === "open" && !reduced)
      b.flame.rotation.z = Math.sin((pi * 2 * t) / 1.35) * 0.27;
    littleSign(342, 342, 1.14);
    const desc = {
      pig: "Отвечает только " + whoName,
      king: "Отвечать могут все",
      bomb: "Бомба у игрока " + whoName,
      chair: "Вопрос " + step + " из 3 · В банке " + nice(pot),
      curse: rule,
    }[kind];
    add(({ text, wrap, icon, avatar }) => {
      text(titles[kind], 342, 216, 34, yellow, 555, 760, "Title");
      text(whoName, 342, 474, 46, white, 555);
      if (kind === "curse") {
        icon(ruleIndex(rule), 342, 548, t);
        wrap(desc, 342, 693, 554, 38, 4, yellow);
      } else {
        wrap(desc, 342, 568, 536, 37, 3, yellow);
        if (kind === "chair")
          prizes.forEach((v, i) =>
            text(
              v,
              210 + i * 130,
              670,
              40,
              i === step - 1 ? yellow : "#aa99d8",
              115,
            ),
          );
      }
      const x = studio ? 1195 : 1240;
      if (!room.externalMedia) {
        text(
          [
            room.topic ?? e.topic,
            kind !== "bomb" && e.amount != null ? nice(e.amount) : "",
          ]
            .filter(Boolean)
            .join(" · "),
          x,
          262,
          36,
          yellow,
          1130,
        );
        wrap(
          room.questionText ??
            room.question?.text ??
            (typeof room.question === "string" ? room.question : ""),
          x,
          476,
          studio ? 979 : 1100,
          65,
          5,
        );
      }
      const phase =
        { reading: "Чтение вопроса", open: "Можно отвечать", buzz: "Отвечает" }[
          room.phase
        ] || "";
      if (room.phase === "buzz" && current) {
        avatar(current, x - 298, 777, 42);
        text("Отвечает " + current.name, x + 40, 779, 45, yellow, 530);
      } else text(phase, x, 784, 37, white, 995, 550);
    });
    return { draw, question, changes };
  }
  if (kind === "pig") {
    pair();
    let x = 960,
      y = Y,
      k = F,
      yaw = -0.87,
      roll = 0,
      spinTime = 0;
    if (offer || skipped) {
      x = 420 + 316 * S(0.01, 0.89);
      spinTime = Math.min(t, 1.37);
      p.key.rotation.y = 0.74 + pi * 2 * S(0.45, 1.25);
      p.body.rotation.z = 0.044 * J(0.7, 1.05);
      if (skipped) x = 736 - 1010 * S(0, 0.84);
      line = A + " выбирает соперника и тему";
    } else if (stage === "challenge") {
      const a = clamp((t - 0.4) / 1);
      x =
        736 +
        448 * (a * a) +
        66 * (1 - (1 - S(1.4, 1.66)) ** 2) -
        26 * S(1.66, 1.99);
      p.key.rotation.y = 0.74 + pi * 6 * S(0, 0.4);
      roll = -0.19 * J(1.4, 1.74) + 0.087 * J(1.68, 1.99);
      spinTime = Math.min(t, 1.58);
      line = [e.topic ?? room.topic, e.amount != null ? nice(e.amount) : ""]
        .filter(Boolean)
        .join(" · ");
      sub = "Отвечает " + B;
    } else {
      const reverse = outcome === "right",
        u = reverse ? S(0.29, 1.29) : 0;
      yaw = -0.87 - (pi - 1.74) * S(0, 0.38) * (reverse ? 1 : 0);
      x = 1224 - 528 * u;
      roll = reverse ? 0.097 * J(1.08, 1.39) : -0.1 * J(0.1, 0.51);
      spinTime = reverse ? -u * 1.3 : 0;
      if (none) {
        x = 1224 + 1010 * S(0.1, 1.4);
        spinTime = t;
      }
      if (!none)
        add(({ text, rect }) => {
          const a = S(0.24, 1.17);
          if (a > 0 && a < 1) {
            const xp = mix(reverse ? 420 : 1500, reverse ? 1500 : 420, a),
              yp = Y + 200 - 53 * arc(a);
            rect(xp, yp, 165, 65, 30, yellow);
            text(
              nice(
                Math.abs(
                  changes.find((v) => v.delta > 0)?.delta ?? e.amount ?? 0,
                ),
              ),
              xp,
              yp,
              39,
              bg,
              150,
            );
          }
        });
    }
    p.wheels.forEach((w) => (w.rotation.z = -spinTime * 19));
    if (outcome === "right")
      p.key.rotation.y = -0.74 + 1.48 * (1 - S(0.02, 0.38));
    if (offer && studio) x += 130 * S(0.01, 0.89);
    if (skipped && studio) x += 130 * (1 - S(0.01, 0.84));
    if (stage === "challenge" && studio) x += 130 * (1 - S(0.4, 1.4));
    place(p.root, x, y, k, yaw, 0.095, roll);
  }
  if (kind === "curse") {
    const { hat, scroll } = props;
    let hx = 649,
      hy = Y,
      hr = -0.28,
      hs = 0.98,
      sy = Y + 11,
      sx = 1160,
      open = 1;
    if (!result) {
      hx = 960 - 335 * S(0.51, 1.08);
      hy = Y - 356 * (1 - S(0, 0.41)) - 80 * J(0.41, 0.78) + 22 * J(0.8, 1.14);
      hr = -0.24 * S(0.41, 1.18) + 2 * pi * S(0.36, 1.12);
      hs = 0.98 * S(0.02, 0.3);
      sx = 875 + 300 * S(0.66, 1.2);
      sy = Y + 15 - 106 * J(0.56, 1.16);
      open = S(0.72, 1.41);
      line = A;
      sub = "Соблюдайте условие до конца ответа";
    } else if (outcome === "lifted") {
      hx = 644 - 897 * S(0.24, 1.13);
      hy = Y - 49 * J(0.34, 1.14);
      hr = -0.3 + 6 * S(0.22, 1.23);
      sx = 1160 - 204 * S(0.05, 0.73);
      sy = Y - 20 * J(0.05, 0.62);
    } else if (outcome === "cursed") {
      hx = 644 + 321 * S(0.06, 0.68);
      hy = Y - 56 * J(0.12, 0.77) + 38 * S(0.44, 0.8);
      hr = -0.3 + 0.3 * S(0.1, 0.6);
      sx = 1160 - 142 * S(0.26, 0.9);
      open = 1 - S(0.32, 0.85);
      add(({ c }) => {
        if (t < 0.67) return;
        c.save();
        c.fillStyle = "#ffdfa8";
        c.fill(
          new Path2D("M1034 " + (Y + 83) + "l66 -10 17 20 25 -11 9 22 -99 14Z"),
        );
        c.restore();
      });
    } else open = 1 - S(0.14, 1.15);
    if (studio) {
      hx -= 145 * (1 - S(0.1, 0.7) * (result ? 1 : 0));
      if (!result || !["lifted", "cursed"].includes(outcome)) sx += 82;
    }
    place(
      hat,
      hx,
      hy + (studio ? 20 : 0),
      hs * F * (studio ? 1.17 : 1),
      0.18,
      0.25,
      hr,
      50,
    );
    const scrollScale =
      F *
      (result ? 1 : S(0.48, 0.75)) *
      (outcome === "cursed" || none ? open ** 0.4 : 1);
    place(scroll.root, sx, sy, scrollScale, 0, 0, 0, -140);
    scroll.paper.scale.x = Math.max(0.01, open);
    scroll.ends.forEach((v, i) => (v.position.x = (i ? 1 : -1) * 374 * open));
    const release = result ? 1 : S(0.72, 1.21);
    scroll.seal.position.set(
      346 * release,
      -100 * release - 50 * J(0.83, 1.22),
      47,
    );
    scroll.seal.rotation.z = release * 1.26;
    if (open > 0.57)
      add(({ c, wrap }) => {
        c.save();
        const w = 648 * scrollScale * open;
        c.globalAlpha = ease(open, 0.57, 1);
        c.beginPath();
        c.rect(sx - w / 2, sy - 89 * scrollScale, w, 178 * scrollScale);
        c.clip();
        wrap(rule, sx, sy, 641 * scrollScale, 44 * scrollScale, 3, bg);
        c.restore();
      });
  }
  if (kind === "bomb") {
    const scale = (studio ? 1.01 : 0.89) * F;
    let x = 1104,
      y = Y,
      k = scale,
      roll = 0;
    if (!result) {
      x = -224 + 1505 * (1 - (1 - S(0, 1.04)) ** 1.45) - 177 * S(0.83, 1.44);
      roll = (1104 - x) / 127;
      face(actor, studio ? 655 : 697, Y, 100);
      line = "У игрока " + A + " бомба · Риск −500";
      sub = "Ответьте верно, чтобы передать бомбу";
    } else if (round) {
      const previous = by(oldHolder ?? e.previousActor);
      const passed = outcome === "passed",
        a = passed
          ? S(0.05, 1.29)
          : t < 0.62
            ? clamp((t - 0.03) / 0.59) ** 1.5
            : (1 - clamp((t - 0.62) / 0.74)) ** 1.5;
      const from = passed ? (previous ? 582 : 960) : 610,
        to = passed ? 1338 : 1790;
      x = mix(from, to, a);
      y = Y + 29 - (studio ? 138 : 88) * arc(a);
      roll = -2 * pi * a;
      k = (studio ? 0.72 : 0.64) * F * (1 - 0.18 * arc(a));
      const who = passed ? previous : actor;
      if (who) {
        face(who, 317, Y, 80);
        label(who, 317, Y + 130, 470);
      }
      if (passed) {
        face(actor, 1603, Y, 80);
        label(actor, 1603, Y + 130, 470);
      }
      title = outcomes[outcome] + " · " + A;
    } else {
      x = 960;
      if (outcome === "exploded") {
        b.shell.scale.setScalar(1 + 0.26 * S(0.06, 0.42));
        b.shell.visible = b.fuse.visible = t < 0.42;
        b.smoke.visible = t >= 0.42 && t < 1.17;
        b.smoke.scale.setScalar(0.54 + 0.7 * S(0.41, 0.6));
        b.smoke.scale.multiplyScalar(1 - S(0.7, 1.17));
        b.smoke.position.y = 57 * S(0.59, 1.17);
        b.burnt.visible = t > 0.86;
        b.burnt.position.y = -50 * S(0.92, 1.33);
        b.burnt.rotation.z = 0.31 * (1 - S(0.92, 1.32));
      } else if (outcome === "defused") {
        b.flame.scale.setScalar(1 - S(0.01, 0.36));
        b.fuse.rotation.z = -1.24 * S(0.17, 0.61);
        x += 1175 * S(0.47, 1.43);
        roll = -8 * S(0.47, 1.43);
        line = "Без штрафа";
      } else k *= 1 - S(0, 0.66);
    }
    place(b.root, x, y, k, -0.16, 0.06, roll);
  }
  if (kind === "king") {
    const { root, seat, crown, base } = props.throne;
    const fall = outcome === "toppled",
      fold = !result ? S(0.03, 0.71) : fall || none ? 1 - S(0.1, 0.82) : 1;
    const factor = F * (studio ? 1.02 : 0.94),
      baseY = Y + 31;
    place(root, 960, baseY, factor, 0, 0.135);
    base.scale.y = 0.12 + 0.88 * fold;
    seat.position.y = -88 * (1 - fold);
    seat.scale.y = 0.64 + 0.36 * fold;
    let cy = baseY - factor * 154,
      cx = 960,
      roll = -0.13,
      cs = 1;
    if (!result) {
      cy -=
        (studio ? 90 : 155) * (1 - S(0.34, 0.91)) +
        33 * J(0.91, 1.14) +
        13 * J(1.14, 1.42);
      cs = S(0.46, 0.79);
      line = A + " против всех";
      sub = "Удержите трон до конца вопроса";
    } else if (fall) {
      cy += 229 * S(0.55, 1.27) - 25 * J(0.22, 0.57);
      cx += 334 * S(0.39, 1.21);
      roll -= 2.2 * S(0.51, 1.39);
    } else if (outcome === "defended")
      roll = -0.13 * (1 - S(0.58, 1.32)) - 0.78 * J(0.05, 1.12);
    else {
      cs = fold;
      cy += 118 * (1 - fold);
    }
    place(crown, cx, cy, factor * cs, 0.06, 0.02, roll, 110);
    face(
      actor,
      960,
      baseY + factor * (61 - 115 * fold),
      factor * (45 + 24 * fold),
    );
  }
  if (kind === "swap") {
    pair(true);
    let x = 960,
      y = Y + 16,
      spin = pi / 2,
      tilt = 0,
      roll = 0,
      k = studio ? 1.43 : 1.07;
    if (offer) {
      spin -= 0.48 + 0.26 * Math.cos(t * 2.7);
      roll = reduced ? 0 : 0.1 * Math.sin(t * 3);
      title = A + " выбирает соперника";
      line = "Орёл — обмен счётом. Решка — штраф 500";
    } else if (stage === "flipping") {
      const a = clamp(t / 0.35),
        d = clamp((t - 1.5) / 0.5);
      y -= 89 * (1 - (1 - a) ** 2 - d * d);
      k -= 0.23 * S(0, 0.35) * (1 - S(1.5, 2));
      spin += pi * 8 * S(0.04, 1.77) - 0.48 * (1 - S(0, 0.27));
      tilt = 0.23 * Math.sin(pi * 6 * S(0, 1.85));
      title = titles.swap;
      line = "Орёл — обмен счётом. Решка — штраф 500";
    } else if (outcome === "swapped") {
      spin *= 1 - S(0.12, 0.59);
      spin -= 0.17 * J(0.55, 0.88);
      k -= (studio ? 0.43 : 0.24) * S(0.36, 0.8);
      y -= 70 * S(0.18, 0.84);
    } else if (outcome === "tails") {
      spin += (pi / 2) * S(0.04, 0.48);
      const hit = S(0.5, 0.91);
      x -= 359 * hit;
      y += (studio ? 135 : 175) * hit;
      k -= (studio ? 1.03 : 0.76) * hit;
      k += 0.12 * J(0.73, 0.94);
      roll = -0.14 * hit;
    } else k *= 1 - S(0, 0.7);
    place(props.coin, x, y, k, spin, tilt, roll);
  }
  if (kind === "chair") {
    const safe = props.safe;
    const choice = stage === "choice",
      banked = outcome === "banked",
      burned = outcome === "burned";
    const kick =
      !result && !choice
        ? -32 * J(0.33, 0.56) + 60 * J(0.52, 1.02) - 10 * J(0.99, 1.25)
        : banked
          ? -21 * J(0.02, 0.23) + 48 * J(0.18, 0.6)
          : round
            ? 26 * J(0.04, 0.46)
            : 0;
    let cx = choice ? 1320 : banked ? 1340 : 960;
    if (!result && !choice) {
      cx -= 1260 * (1 - S(0.01, 0.56));
      line = A + " · 100 → 300 → 600";
      sub = "Ответьте на три вопроса или заберите банк раньше";
    }
    drawChair(
      cx,
      Y,
      (choice && studio ? 0.81 : 1.01) * F,
      choice ? Math.min(3, step + 1) : step,
      kick,
      burned ? Math.floor(S(0.04, 0.86) * 3) : 0,
    );
    if (choice || banked) {
      place(
        safe.root,
        565,
        Y,
        (choice && studio ? 0.87 : 0.95) * F,
        -0.26,
        0.14,
      );
      safe.door.rotation.y = banked ? -1.35 * (1 - S(0.82, 1.24)) : 0;
      if (choice) {
        const next = prizes[Math.min(2, step)];
        title =
          "Забрать " + nice(pot) + " или рискнуть ради " + nice(next) + "?";
        line = A + " делает выбор";
        add(({ text }) => {
          text(nice(pot), 565, Y + (studio ? 216 : 203), 48, yellow);
          text(nice(next), 1320, Y + (studio ? 216 : 203), 48, yellow);
        });
      } else {
        const a = S(0.19, 0.97),
          amt = changes.find((v) => v.delta > 0)?.delta ?? 0;
        const x = mix(cx, 588, a),
          y = Y - 117 * arc(a),
          k = 0.53 * (1 - S(0.84, 1.03));
        place(props.coin, x, y, k, 0, 0, 0, 280);
        add(({ rect, text }) => {
          if (k > 0.01) {
            rect(x, y, k * 199, k * 93, 16, yellow);
            text(nice(amt), x, y, k * 66, bg, 180 * k);
          }
        });
      }
    }

    if (round) title = "В банке " + nice(pot);
    if (round || burned) {
      const u = burned ? S(0.29, 0.92) : 0;
      const h = 70 * (1 - u),
        w = 236 * (1 - S(0.79, 1.04) * (burned ? 1 : 0));
      add(({ rect, text }) => {
        const y = Y - 19 + u * 65;
        if (h > 0) {
          rect(960, y, w, h, Math.min(20, h / 2), bg);
          text(nice(pot), 960, y, 48 * (1 - u), yellow, w);
        }
      });
    }
    if (none) c.root.scale.multiplyScalar(1 - S(0.1, 1.2));
  }
  if (kind === "tax") {
    const { root, folder, lid, calc, keys, paper, stamp } = props.tax;
    const taxed = outcome === "taxed",
      opening = skipped ? 1 - S(0.24, 0.84) : taxed ? 1 : S(0.03, 0.72);
    place(root, studio ? 1050 : 964, Y + 13, studio ? 1.2 : 0.93, 0, 0, 0);
    folder.rotation.z = 0.07;
    lid.rotation.y = -2.56 * opening;
    calc.rotation.set(0.16, -0.18, -0.15);
    const length = skipped ? 1 - S(0.02, 0.46) : taxed ? 1 : S(0.74, 1.38);
    paper.scale.y = 0.002 + length * 0.72;
    keys.forEach((v, i) => {
      v.position.z =
        51 - 12 * (!result ? J(0.12 + 0.044 * i, 0.25 + 0.044 * i) : 0);
    });
    face(actor, studio ? 368 : 421, Y - 14, studio ? 97 : 85);
    add(({ c, text }) => {
      const display = calc.position.clone().set(0, 72, 56);
      calc.localToWorld(display);
      c.save();
      c.translate(display.x + 960, 540 - display.y);
      c.rotate(0.15);
      const n = taxed
        ? (e.amount ?? 0)
        : Math.round(
            (e.amount ?? 0) * (skipped ? 1 - S(0.1, 0.42) : S(0.2, 0.82)),
          );
      text(
        n,
        0,
        0,
        (studio ? 1.2 : 0.93) * 30,
        "#10443a",
        studio ? 135 : 108,
        730,
        "Title",
      );
      c.restore();
    });
    label(actor, studio ? 368 : 421, Y + 122, 427);
    if (!result) {
      line = A + " · Налог 25%";
      sub = "К списанию " + nice(e.amount ?? 0);
    }
    const impact = S(0.05, 0.46),
      up = S(0.54, 0.91);
    stamp.visible = taxed && t < 0.91;
    stamp.position.set(-5, 150 - 156 * impact + 167 * up, 210);
    stamp.scale.setScalar(taxed ? (0.01 + S(0.01, 0.23)) * (1 - up) : 0);
    stamp.rotation.z = -0.24 * (1 - impact) + 0.14 * up;
    if (taxed && t >= 0.55)
      add(({ c, text, rect }) => {
        c.save();
        c.translate(studio ? 1045 : 960, Y + (studio ? 64 : 52));
        if (studio) c.scale(1.34, 1.34);
        c.rotate(-0.16);
        rect(0, 0, 183, 59, 5, "#ba1738");
        text("Уплачено", 0, 0, 30, white, 171, 800);
        c.restore();
      });
    if (taxed) {
      const positive = changes.filter((v) => v.delta > 0),
        n = Math.min(props.tokens.length, positive.length);
      for (let i = 0; i < n; i++) {
        const u = S(0.53, 1.37),
          split = S(0.7, 1.33);
        const ii = changes.indexOf(positive[i]),
          cols = Math.ceil(changes.length / Math.ceil(changes.length / 5)),
          row = Math.floor(ii / cols);
        const cnt = Math.min(cols, changes.length - row * cols);
        const dest =
          960 + ((ii % cols) - (cnt - 1) / 2) * Math.min(760, 1740 / cnt);
        place(
          props.tokens[i],
          420 + 218 * u + (dest - 638) * split,
          Y + 72 - 130 * arc(split) + 153 * split,
          0.81 * S(0.44, 0.67) * (1 - S(1.21, 1.43)),
          0,
          0.29,
          0,
          264,
        );
      }
    }
  }
  if (skipped) {
    line = "";
    sub = "";
  }
  if (none) {
    line = "";
    sub = "";
  }
  if (answer) {
    line = "";
    sub = "";
  }
  const caption = room.externalAnswer
    ? ""
    : (room.correctAnswer ?? room.answerText ?? "");
  if (studio) return { draw, question, changes, title, line, sub, caption };
  add(({ text, wrap, c }) => {
    if (result || stage === "choice" || (kind === "swap" && offer))
      text(titles[kind], 960, 189, 25, yellow, 980, 650, "Title");
    const headerY =
      result || (kind === "swap" && offer) || stage === "choice" ? 250 : 219;
    text(
      title,
      960,
      headerY,
      result || kind === "swap" || stage === "choice" ? 52 : 63,
      white,
      1390,
      780,
      "Title",
    );
    if (!answer && line)
      text(line, 960, sub ? 751 : 795, 49, yellow, 1690, 750);
    if (!answer && sub) text(sub, 960, 820, 36, white, 1630, 550);
    if (final && !none && !skipped && changes.length) {
      const count = changes.length,
        wide = changes.some((v) => (by(v.id)?.name?.length ?? 0) > 20),
        rows = Math.ceil(count / (wide ? 2 : 5)),
        cols = Math.ceil(count / rows);
      const area = answer ? 115 : 152,
        L = area / rows;
      const shift = kind === "swap" ? 23 : 0;
      changes.forEach((v, i) => {
        const d =
          kind === "pig"
            ? 1.075
            : kind === "king" && outcome === "toppled"
              ? v.delta < 0
                ? 0.06
                : 0.75
              : kind === "tax"
                ? 0.79
                : kind === "swap"
                  ? 0.85
                  : 0.56;
        const a = S(d, d + 0.35);
        if (!a) return;
        const row = Math.floor(i / cols),
          cells = Math.min(cols, count - row * cols);
        const w = Math.min(count === 1 ? 1380 : 760, 1740 / cells),
          x = 960 + ((i % cols) - (cells - 1) / 2) * w;
        let y =
          (answer ? 712 : 765) +
          shift +
          (row - (rows - 1) / 2) * L +
          (1 - a) * 12;
        const player = by(v.id);
        c.save();
        c.globalAlpha = a;
        if (kind === "swap" && outcome === "swapped") {
          text(
            player?.name +
              "   " +
              nice(before(player, e)) +
              " → " +
              nice(player?.score ?? 0),
            x,
            y,
            45,
            yellow,
            w - 26,
          );
        } else
          text(
            (player?.name ?? "") + "  " + signed(v.delta),
            x,
            y,
            Math.min(53, L * 0.78),
            yellow,
            w - 17,
            770,
          );
        c.restore();
      });
    } else if (
      final &&
      !answer &&
      !line &&
      !skipped &&
      !none &&
      kind !== "swap"
    )
      text(A, 960, 776, 43, yellow, 1630);
    if (round && !answer)
      text(
        kind === "chair" ? A : "Дальше — следующий вопрос",
        960,
        784,
        41,
        yellow,
        1520,
      );
    if (answer && caption)
      wrap("Правильный ответ — " + caption, 960, 812, 1730, 39, 2, white);
  });
  return { draw, question, changes };
}
