const { spawnSync } = require("node:child_process");
const { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { basename, dirname, join, resolve } = require("node:path");
const { runInNewContext } = require("node:vm");

const audioDirectory = join(__dirname, "../assets/audio");
const { argv } = process;
if (!argv[2]) throw new Error("Usage: node scripts/make-voices.cjs <path to espeak-ng.exe>");

const input = resolve(argv[2]);
const window = {};
runInNewContext(readFileSync(join(__dirname, "../src/content/chapters.js"), "utf8"), { window });
const scenes = window.Chapters.flatMap((chapter) => chapter.scenes ?? []);
const voiceStarts = { envelope: 0.62, goodbye: 0.7, "first-draft": 1.06 };

function readPcm(wav) {
  if (wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Expected a RIFF WAV file.");
  }
  let rate;
  let samples;
  for (let offset = 12; offset + 8 <= wav.length;) {
    const type = wav.toString("ascii", offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (type === "fmt ") {
      if (size < 16 || wav.readUInt16LE(start) !== 1 || wav.readUInt16LE(start + 2) !== 1
        || wav.readUInt16LE(start + 14) !== 16) throw new Error("Expected mono PCM16.");
      rate = wav.readUInt32LE(start + 4);
    } else if (type === "data") {
      samples = Array.from({ length: Math.floor(size / 2) }, (_, index) => wav.readInt16LE(start + index * 2));
    }
    offset = start + size + size % 2;
  }
  if (!rate || !samples?.length) throw new Error("WAV is missing its format or audio data.");
  return { rate, samples };
}

function mix(bedWave, speechWave, seconds) {
  const bed = readPcm(bedWave);
  const speech = readPcm(speechWave);
  const speechRate = speech.rate / bed.rate;
  const start = Math.round(seconds * bed.rate);
  const speechLength = Math.ceil(speech.samples.length / speechRate);
  const outputLength = Math.max(start + speechLength, bed.samples.length);
  const fade = Math.round(0.06 * bed.rate);
  const voicePeak = speech.samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 1);
  const voiceGain = 22000 / voicePeak;

  // The original effects have a 44-byte PCM header. Keep their format and update the lengths.
  const result = Buffer.alloc(44 + outputLength * 2);
  bedWave.copy(result, 0, 0, 44);
  result.writeUInt32LE(result.length - 8, 4);
  result.writeUInt32LE(result.length - 44, 40);
  for (let index = 0; index < outputLength; index++) {
    const speechFrame = index - start;
    const duck = Math.max(0, Math.min(1, (speechFrame + fade) / fade, (speechLength + fade - speechFrame) / fade));
    let sample = (bed.samples[index] ?? 0) * (1 - 0.67 * duck);
    if (speechFrame >= 0 && speechFrame < speechLength) {
      const position = speechFrame * speechRate;
      const left = Math.floor(position);
      const fraction = position - left;
      const voice = speech.samples[left] * (1 - fraction) + (speech.samples[left + 1] ?? 0) * fraction;
      sample += voice * voiceGain;
    }
    result.writeInt16LE(Math.round(Math.min(32767, Math.max(-32768, sample))), 44 + index * 2);
  }
  return result;
}

if (!/^[\x00-\x7f]+$/.test(tmpdir())) {
  throw new Error("The Windows eSpeak NG executable requires an ASCII-only TEMP path.");
}
const staging = mkdtempSync(join(tmpdir(), "new-track-voices-"));
try {
  const exe = join(staging, "espeak-ng.exe");
  cpSync(input, exe);
  cpSync(join(dirname(input), "libespeak-ng.dll"), join(staging, "libespeak-ng.dll"));
  cpSync(join(dirname(input), "espeak-ng-data"), join(staging, "espeak-ng-data"), { recursive: true });

  const options = { cwd: staging, env: { ...process.env, ESPEAK_DATA_PATH: staging }, encoding: "utf8" };
  const version = spawnSync(exe, ["--version"], options);
  if (version.status !== 0 || !version.stdout.includes("1.52.0")) throw new Error("Expected eSpeak NG 1.52.0.");
  for (const [id, at] of Object.entries(voiceStarts)) {
    const { sound, voice } = scenes.find((scene) => scene.id === id);
    const textPath = join(staging, "line.txt");
    const wavePath = join(staging, "line.wav");
    writeFileSync(textPath, `${voice}.`, "utf8");
    const rendered = spawnSync(exe, ["-b", "1", "-v", "ru", "-s", "150", "-p", "50",
      "-f", textPath, "-w", wavePath], options);
    if (rendered.status !== 0) throw new Error(rendered.stderr || `eSpeak NG failed for ${id}.`);
    const background = readFileSync(join(audioDirectory, sound.replace("-voice", "")));
    const mixed = mix(background, readFileSync(wavePath), at);
    writeFileSync(join(audioDirectory, sound), mixed);
    console.log(`${sound} ${mixed.length} bytes | ${voice}`);
  }
} finally {
  if (dirname(resolve(staging)) === resolve(tmpdir()) && basename(staging).startsWith("new-track-voices-")) {
    rmSync(staging, { recursive: true, force: true });
  }
}
