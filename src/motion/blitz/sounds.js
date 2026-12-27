import { spinAudio } from "./slots.js";
import roll from "./audio/roll.wav";
import click from "./audio/click.wav";
import tokens from "./audio/tokens.wav";
import thud from "./audio/thud.wav";
import spark from "./audio/spark.wav";
import burst from "./audio/burst.wav";
import fizzle from "./audio/fizzle.wav";
import { soundFor } from "./streak.js";
const samples = { spark, burst, fizzle, roll, click, tokens, thud };

export function createSounds() {
  let enabled = true,
    active = [];
  let timers = [];
  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    active.forEach((a) => a.pause());
    active = [];
  }
  function play(mode, n, previous) {
    stop();
    if (!enabled) return;
    for (const cue of soundFor(mode, n, previous)) {
      const a = new Audio(
        samples[cue.name].replace("data:audio/wave;", "data:audio/wav;"),
      );
      a.preservesPitch = false;
      a.volume = cue.volume;
      a.playbackRate = cue.rate;
      active.push(a);
      a.play().catch(() => {});
    }
  }
  function pause(paused) {
    active
      .filter((a) => !a.ended)
      .forEach((a) => (paused ? a.pause() : a.play().catch(() => {})));
  }
  function spin(result) {
    stop();
    if (!enabled) return;
    for (const cue of spinAudio(result.row)) {
      const a = new Audio(
        samples[cue.name].replace("data:audio/wave;", "data:audio/wav;"),
      );
      a.volume = cue.volume;
      a.preservesPitch = false;
      a.playbackRate = cue.rate;
      active.push(a);
      timers.push(setTimeout(() => a.play().catch(() => {}), cue.time * 1000));
    }
  }
  return {
    spin,
    play,
    stop,
    pause,
    mute(value) {
      enabled = !value;
      if (value) stop();
    },
  };
}
