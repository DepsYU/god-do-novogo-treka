const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { createContext, runInContext } = require("node:vm");

const window = {};
const context = createContext({ window });
for (const file of ["platform/game-platform.js", "ui/scene-audio.js"]) {
  runInContext(readFileSync(join(__dirname, "../src", file), "utf8"), context);
}
const { GamePlatform, SceneAudio } = window;

test("звук ждёт жеста, останавливается и не переигрывает закончившийся фрагмент", () => {
  const calls = [];
  const clip = {
    paused: true,
    ended: false,
    play() { calls.push("play"); this.paused = false; return Promise.resolve(); },
    pause() { calls.push("pause"); this.paused = true; },
  };
  const storage = {
    getItem: () => null,
    setItem: (key, value) => calls.push(value),
  };
  const audio = SceneAudio.create(() => storage, () => clip);
  audio.setTrack("assets/audio/kitchen.wav");
  assert.deepEqual(calls, []);
  audio.activate();
  audio.setTrack("assets/audio/kitchen.wav");
  assert.deepEqual(calls, ["play"]);
  audio.toggle();
  assert.deepEqual(calls, ["play", "off", "pause"]);
  audio.setPaused(true);
  audio.setPaused(false);
  assert.equal(clip.paused, true);
  audio.toggle();
  clip.paused = true;
  clip.ended = true;
  audio.setPaused(true);
  audio.setPaused(false);
  assert.deepEqual(calls, ["play", "off", "pause", "on", "play"]);
});

test("SDK и видимость не снимают ручное отключение и не запускают звук в фоне", async () => {
  const doc = new EventTarget();
  const browser = new EventTarget();
  doc.documentElement = {};
  const events = new Map();
  doc.hidden = false;
  doc.hasFocus = () => true;
  let choice;
  const storage = { getItem: () => choice, setItem: (key, value) => { choice = value; } };
  const clip = {
    paused: true,
    ended: false,
    play() { this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; },
  };

  const audio = SceneAudio.create(() => storage, () => clip);
  const platform = GamePlatform.create("yandex", {
    doc, browser,
    loadSdk: async () => ({ on: (name, callback) => events.set(name, callback) }),
    onPause: audio.setPaused,
  });
  await platform.ready();
  audio.activate();
  audio.setTrack("assets/audio/first-draft.wav");
  assert.equal(clip.paused, false);

  events.get("game_api_pause")();
  assert.equal(clip.paused, true);
  audio.toggle();
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  events.get("game_api_resume")();
  assert.equal(clip.paused, true);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(clip.paused, true);
  assert.equal(SceneAudio.create(() => storage).isEnabled(), false);

  audio.toggle();
  assert.equal(clip.paused, false);
  browser.dispatchEvent(new Event("blur"));
  assert.equal(clip.paused, true);
  browser.dispatchEvent(new Event("focus"));
  assert.equal(clip.paused, false);
});
