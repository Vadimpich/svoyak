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
    level = 1,
    active = [];
  let timers = [];
  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    active.forEach((a) => a.pause());
    active = [];
  }
  function sample(cue) {
    if (!enabled) return;
    const a = new Audio(samples[cue.name]);
    a.preservesPitch = false;
    a.baseVolume = cue.volume;
    a.volume = cue.volume * level;
    a.playbackRate = cue.rate;
    active.push(a);
    a.play().catch(() => {});
  }
  function play(mode, n, previous) {
    stop();
    if (!enabled) return;
    for (const cue of soundFor(mode, n, previous)) sample(cue);
  }
  function spin(result) {
    stop();
    if (!enabled) return;
    for (const cue of spinAudio(result.row))
      timers.push(setTimeout(() => sample(cue), cue.time * 1000));
  }
  return {
    sample,
    spin,
    play,
    stop,
    level(value) {
      level = value / 100;
      active.forEach((a) => (a.volume = a.baseVolume * level));
    },
    mute(value) {
      enabled = !value;
      if (value) stop();
    },
  };
}
