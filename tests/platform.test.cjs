const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { createContext, runInContext } = require("node:vm");

const window = {};
const context = createContext({ window });
for (const file of ["game/day.js", "content/chapters.js", "game/story.js",
  "platform/guest-profile.js", "platform/game-platform.js"]) {
  runInContext(readFileSync(join(__dirname, "../src", file), "utf8"), context);
}
const { Day, Story, GuestProfile, GamePlatform } = window;
const saveKey = "new-track:checkpoint";

function storage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

function firstDays() {
  const choices = ["read", "admit", "leave", "sit", "board", "reply", "enter"];
  return choices.reduce((state, choice) => Story.choose(state, choice), Story.start());
}

test("контрольная точка сюжета и версия 1 переживают новую сессию", () => {
  const data = storage();
  const profile = GuestProfile.create(() => data);
  assert.equal(profile.load().status, "missing");
  assert.equal(profile.save(Story.choose(Story.start(), "read")), true);
  const { status, checkpoint } = GuestProfile.create(() => data).load();
  assert.equal(status, "ok");
  assert.equal(checkpoint.id, "callup/packing");
  assert.equal(JSON.parse(data.getItem(saveKey)).version, 1);
});

test("промежуточный ход оставляет входной снимок, а победа записывается целиком", () => {
  const data = storage();
  const profile = GuestProfile.create(() => data);
  const story = firstDays();
  const before = Day.openDispute(Day.wait(Day.start()));
  profile.save(story, before);
  assert.equal(profile.load().checkpoint.day.conflict.phase, "offer");

  const active = Day.startConflict(before);
  profile.save(story, active);
  const rawEntry = data.getItem(saveKey);
  const partial = Day.playRound(active, "circle");
  assert.equal(profile.save(story, partial), null);
  assert.equal(data.getItem(saveKey), rawEntry);

  const resumed = GuestProfile.create(() => data).load().checkpoint.day;
  assert.equal(resumed.time, before.time);
  assert.equal(resumed.conflict.round, 0);
  const won = Day.playRound(Day.playRound(resumed, "circle"), "square");
  profile.save(story, won);
  const { checkpoint } = GuestProfile.create(() => data).load();
  assert.equal(checkpoint.id, "first-days/duty-day/conflict-resolved");
  assert.equal(checkpoint.day.conflict.outcome, "won");
  assert.equal(checkpoint.day.tasks[Day.tasks.barracks], "cancelled");
  assert.equal(checkpoint.day.respect, 1);
  assert.equal(Day.playRound(checkpoint.day, "square"), checkpoint.day);
});

test("сбой записи оставляет последний цельный снимок, чтение не портит исходный JSON", () => {
  const data = storage();
  const profile = GuestProfile.create(() => data);
  profile.save(Story.start());
  const before = data.getItem(saveKey);
  const failing = GuestProfile.create(() => ({
    getItem: data.getItem,
    setItem() { throw new Error("quota"); },
  }));
  assert.equal(failing.save(Story.choose(Story.start(), "read")), false);
  assert.equal(data.getItem(saveKey), before);
  data.setItem(saveKey, "{");
  assert.equal(profile.load().status, "corrupt");
  assert.equal(data.getItem(saveKey), "{");
  data.setItem(saveKey, '{"version":2}');
  assert.equal(profile.load().status, "unsupported");
  assert.equal(data.getItem(saveKey), '{"version":2}');
  data.setItem(saveKey, '{"version":1,"checkpoint":{"id":"callup/packing","story":null}}');
  assert.equal(profile.load().status, "corrupt");
  assert.equal(GuestProfile.create(() => { throw new Error("denied"); }).load().status, "unavailable");
});

test("экспорт ограничен тремя флагами профиля и переживает новую историю", () => {
  const data = storage();
  const profile = GuestProfile.create(() => data);
  profile.record("game_started");
  profile.record("game_started");
  profile.record("personal-data");
  const resumed = GuestProfile.create(() => data);
  resumed.save(Story.start());
  resumed.record("breakup_seen");
  resumed.record("ending_seen");
  const exported = new Set(GuestProfile.create(() => data).diagnostics().events);
  assert.deepEqual(exported, new Set(["game_started", "breakup_seen", "ending_seen"]));

  const blocked = GuestProfile.create(() => { throw new Error("denied"); });
  blocked.record("game_started");
  assert.equal(JSON.stringify(blocked.diagnostics()), '{"version":1,"events":["game_started"]}');
});

test("локальный режим пропускает SDK, адаптер Яндекса сообщает готовность, паузу и возобновление", async () => {
  const doc = new EventTarget();
  const browser = new EventTarget();
  doc.documentElement = {};
  doc.hidden = false;
  let focused = true;
  doc.hasFocus = () => focused;
  const calls = [];
  const load = async () => {
    calls.push("init");
    return {
      features: {
        LoadingAPI: { ready: () => calls.push("ready") },
        GameplayAPI: { start: () => calls.push("start"), stop: () => calls.push("stop") },
      },
    };
  };

  await GamePlatform.create("local", { doc, browser, loadSdk: load }).ready();
  assert.deepEqual(calls, []);
  const platform = GamePlatform.create("yandex", { doc, browser, loadSdk: load });
  platform.setPlaying(true);
  await platform.ready();
  await platform.ready();
  focused = false;
  browser.dispatchEvent(new Event("blur"));
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  focused = true;
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  platform.setPlaying(false);
  browser.dispatchEvent(new Event("focus"));
  assert.deepEqual(calls, ["init", "ready", "start", "stop", "start", "stop"]);
  const offline = async () => { throw new Error("offline"); };
  await GamePlatform.create("yandex", { doc, browser, loadSdk: offline }).ready();
});

test("адаптер применяет язык SDK или русский до Game Ready, локальный режим выбирает русский", async () => {
  const browser = new EventTarget();
  for (const requested of ["ru", "en", undefined]) {
    const doc = new EventTarget();
    doc.documentElement = { lang: "en" };
    doc.hasFocus = () => true;
    const order = [];
    const sdk = {
      environment: { i18n: { get lang() { order.push("locale"); return requested; } } },
      features: { LoadingAPI: { ready: () => order.push(`ready:${doc.documentElement.lang}`) } },
    };
    await GamePlatform.create("yandex", { doc, browser, loadSdk: async () => sdk }).ready();
    assert.deepEqual(order, ["locale", "ready:ru"]);
  }

  const doc = new EventTarget();
  doc.documentElement = { lang: "en" };
  doc.hasFocus = () => true;
  await GamePlatform.create("local", {
    doc, browser, loadSdk() { assert.fail("Local mode requested the SDK"); },
  }).ready();
  assert.equal(doc.documentElement.lang, "ru");
});
