const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const sampleRate = 24000;
const tau = 2 * Math.PI;
const folder = join(__dirname, "../assets/audio");

const sine = (cycles) => Math.sin(tau * cycles);
const envelope = (time, attack, decay) => Math.min(time / attack, 1) * Math.exp(-time / decay);
const pitch = (note) => 440 * 2 ** ((note - 69) / 12);

function render(name, seconds, compose) {
  const samples = new Float64Array(Math.round(sampleRate * seconds));
  let seed = 5917;

  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }

  function add(at, length, voice) {
    const first = Math.round(at * sampleRate);
    const count = Math.min(Math.round(length * sampleRate), samples.length - first);
    for (let frame = 0; frame < count; frame++) {
      samples[first + frame] += voice(frame / sampleRate, noise);
    }
  }

  compose(add);

  const bytes = Buffer.alloc(44 + samples.length * 2);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); // Linear PCM
  bytes.writeUInt16LE(1, 22); // Mono
  bytes.writeUInt32LE(sampleRate, 24);
  bytes.writeUInt32LE(sampleRate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  for (let frame = 0; frame < samples.length; frame++) {
    const edge = Math.min(frame / (sampleRate * 0.02), (samples.length - frame - 1) / (sampleRate * 0.09), 1);
    bytes.writeInt16LE(Math.round(Math.tanh(samples[frame]) * edge * 32767), 44 + frame * 2);
  }
  writeFileSync(join(folder, name), bytes);
}

function cup(time) {
  return envelope(time, 0.002, 0.19)
    * (0.25 * sine(time * 862) + 0.15 * sine(time * 1177) + 0.11 * sine(time * 1743));
}

function piano(note, volume) {
  const frequency = pitch(note);
  return (time) => volume * envelope(time, 0.016, 0.52)
    * (sine(time * frequency) + 0.24 * sine(time * frequency * 2.003) + 0.12 * sine(time * frequency * 3.01));
}

function wheel(time, noise) {
  return envelope(time, 0.004, 0.057) * (0.2 * sine(time * 105) + 0.15 * noise());
}

mkdirSync(folder, { recursive: true });

render("kitchen.wav", 2.4, (add) => {
  add(0.18, 0.8, cup);
  add(0.48, 0.65, (time) => 0.29 * cup(time));
  add(1.05, 0.9, (time, noise) => 0.14 * noise() * envelope(time, 0.15, 0.23) * (0.7 + 0.3 * sine(time * 18)));
});

render("train.wav", 4.8, (add) => {
  add(0, 4.8, (time, noise) => 0.055 * Math.min(time * 3, 1) * (sine(time * 48) + 0.35 * noise()));
  for (const start of [0.35, 2.45]) {
    for (const offset of [0, 0.27, 0.54, 0.81]) add(start + offset, 0.27, wheel);
  }
});

render("tram.wav", 4.2, (add) => {
  for (const start of [0.17, 0.49]) {
    add(start, 1.65, (time) => 0.13 * envelope(time, 0.035, 0.35)
      * (sine(time * 668) + 0.43 * sine(time * 891)));
  }
  add(0.6, 2.6, (time) => 0.065 * envelope(time, 0.42, 0.7) * sine(time * (67 + time * 6)));
  add(1.45, 2.3, piano(52, 0.095));
  add(1.64, 2.3, piano(59, 0.07));
});

render("first-draft.wav", 9.6, (add) => {
  const beat = 0.76;
  const kick = (time) => 0.38 * envelope(time, 0.006, 0.105)
    * sine(time * 46 + 2.6 * (1 - Math.exp(-time * 32)));
  const snare = (time, noise) => envelope(time, 0.006, 0.085)
    * (0.18 * noise() + 0.1 * sine(time * 170));

  for (const measure of [0, 4, 8]) {
    const start = 0.15 + measure * beat;
    for (const offset of [0, 0.5, 1, 1.5]) add(start + offset * beat, 0.52, (time) => 0.42 * cup(time));
    for (const offset of [0, 2.5]) add(start + offset * beat, 0.42, kick);
    for (const offset of [1, 3]) add(start + offset * beat, 0.32, snare);
    for (const offset of [0.75, 1.75, 2.75, 3.75]) {
      add(start + offset * beat, 0.17, (time, noise) => 0.095 * noise() * envelope(time, 0.004, 0.036));
    }
  }
  for (const [at, chord] of [[0, [48, 55, 60, 63]], [4, [44, 51, 56, 60]], [8, [48, 55, 58, 63]]]) {
    chord.forEach((note, index) => add(0.19 + at * beat + index * 0.047, 2.3, piano(note, 0.115)));
  }
  for (const [at, note] of [[1.5, 67], [2.5, 65], [3.25, 63], [5.5, 65], [6.5, 63], [7, 60], [8.5, 67], [10, 63], [11, 60]]) {
    add(0.17 + at * beat, 1.35, piano(note, 0.14));
  }
});
