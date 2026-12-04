const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const dist = path.resolve(__dirname, "../../dist");
const saveKey = "new-track:checkpoint";
const allSignals = ["game_started", "breakup_seen", "ending_seen"];
const channels = process.argv.slice(2);
const element = (page, id) => page.locator(`#${id}`);
const click = (page, id) => element(page, id).click();
const text = (page, id) => element(page, id).textContent();
const visible = (page, id) => element(page, id).isVisible();
const move = (page, key) => page.keyboard.press(key);
const choose = (page) => page.locator("#story-choices button").first().click();
const play = (page, symbol) => page.locator(`[data-symbol=${symbol}]`).click();
const settled = (page, action) => page.locator(`[data-settled-action=${action}]`).click();

async function chapter(page, title) {
  assert.equal(await text(page, "chapter-heading"), title);
}

async function enterDay(page) {
  await chapter(page, "Повестка");
  for (let action = 0; action < 3; action++) await choose(page);
  await chapter(page, "Распределительный пункт");
  await choose(page); await choose(page);
  await chapter(page, "Поезд");
  await choose(page); await choose(page);
  await chapter(page, "Первые дни в части");
  await click(page, "start");
}

async function startDay(page, url) {
  await page.goto(url);
  await click(page, "begin");
  await enterDay(page);
}

async function waitSteps(page, count) {
  for (let step = 0; step < count; step++) {
    if (await visible(page, "continue-story")) await click(page, "continue-story");
    await click(page, "wait");
  }
}

async function fight(page) {
  await click(page, "offer");
  await click(page, "refuse");
}

async function resume(page) {
  await page.reload();
  await click(page, "resume");
}

async function diagnostics(page) {
  const pending = page.waitForEvent("download");
  await click(page, "export-diagnostics");
  const download = await pending;
  assert.equal(download.suggestedFilename(), "new-track-diagnostics.json");
  return JSON.parse(await fs.readFile(await download.path(), "utf8"));
}

async function expectSignals(page, events) {
  assert.deepEqual(await diagnostics(page), { version: 1, events });
}

async function finishCampaign(page, { signals = false, win = false, reprimand = false } = {}) {
  await click(page, "day-next");
  await chapter(page, "Середина службы");
  if (signals) await expectSignals(page, ["game_started"]);
  await choose(page);
  assert.equal(await text(page, "story-title"), "Последний разговор");
  if (signals) {
    await expectSignals(page, allSignals.slice(0, 2));
    await resume(page);
    assert.equal(await text(page, "story-title"), "Последний разговор");
  }
  await choose(page); await choose(page);
  await chapter(page, "Герой освоился");
  assert.equal(await visibleSettled(page, "hand-over"), false);
  if (win) {
    assert.equal(await text(page, "settled-respect"), "1");
    await move(page, "ArrowUp");
    await settled(page, "miron");
    await settled(page, "protect");
    assert.equal(await text(page, "settled-respect"), "2");
    assert.equal(await visibleSettled(page, "protect"), false);
    await move(page, "ArrowDown");
  }
  await move(page, "ArrowLeft");
  await settled(page, "ledger");
  assert.match(await text(page, "settled-line"), reprimand ? /Помню тот выговор/ : /смена|у поста/);
  await move(page, "ArrowRight");
  await settled(page, "hand-over");
  await chapter(page, "Демобилизация");
  if (signals) await expectSignals(page, allSignals.slice(0, 2));
  await choose(page);
  assert.equal(await text(page, "story-title"), "Черновик первого куплета");
  assert.equal(await element(page, "verse").locator("p").count(), 4);
  return text(page, "verse");
}

function visibleSettled(page, action) {
  return page.locator(`[data-settled-action=${action}]`).isVisible();
}

async function routes(page, url) {
  await page.goto(url);
  await expectSignals(page, []);
  await startDay(page, url);
  await move(page, "ArrowRight"); await move(page, "ArrowUp");
  await waitSteps(page, 16);
  assert.equal(await text(page, "clock"), "17:30");
  assert.equal(await visible(page, "result"), false);
  await move(page, "ArrowDown"); await move(page, "ArrowLeft");
  await click(page, "serve");
  assert.match(await text(page, "outcome"), /Избежал дежурного/);
  assert.equal(await text(page, "chore-status"), "Пропущено");
  assert.equal(await text(page, "barracks-status"), "Пропущено");
  const ending = await finishCampaign(page, { signals: true });

  await resume(page);
  assert.equal(await text(page, "verse"), ending);
  await expectSignals(page, allSignals);

  await startDay(page, url);
  await page.getByRole("button", { name: "Двор", exact: true }).click();
  await waitSteps(page, 5);
  assert.equal(await text(page, "clock"), "16:30");
  assert.match(await text(page, "notice"), /пол в санузле оставался грязным/);
  await move(page, "ArrowLeft");
  await click(page, "offer"); await click(page, "accept");
  assert.equal(await text(page, "barracks-status"), "Выполнено");
  await click(page, "continue-story");
  await click(page, "serve");
  await waitSteps(page, 7);
  assert.match(await text(page, "outcome"), /Попался дежурному/);

  await startDay(page, url);
  await fight(page);
  await play(page, "square"); await play(page, "square");
  await resume(page);
  assert.match(await text(page, "barracks-status"), /Уборку нужно закончить/);
  await click(page, "serve");
  await waitSteps(page, 14);
  assert.equal(await text(page, "clock"), "17:30");
  assert.equal(await visible(page, "result"), false);
  await click(page, "finish-cleaning");
  assert.equal(await visible(page, "result"), true);
  assert.equal(await text(page, "barracks-status"), "Выполнено");

  await startDay(page, url);
  await fight(page);
  await play(page, "circle"); await play(page, "square");
  await resume(page);
  assert.equal(await text(page, "respect"), "1");
  assert.equal(await visible(page, "offer"), false);
  await click(page, "serve");
  await move(page, "ArrowUp");
  await click(page, "clean");
  await waitSteps(page, 11);
  assert.equal(await text(page, "notice"), "");
  assert.equal(await text(page, "chore-status"), "Выполнено");
  assert.equal(await finishCampaign(page, { win: true }), ending);
  await expectSignals(page, allSignals);

  await startDay(page, url);
  await waitSteps(page, 7);
  await click(page, "offer");
  await resume(page);
  assert.equal(await text(page, "scene-title"), "Предложение Мирона");
  assert.equal(await text(page, "clock"), "16:35");
  await click(page, "refuse");
  await play(page, "circle");
  assert.equal(await text(page, "clock"), "16:40");
  assert.equal(await visible(page, "queued-story"), true);
  await resume(page);
  assert.equal(await text(page, "clock"), "16:35");
  assert.match(await text(page, "cue"), /Ход 1 из 2/);
  await play(page, "circle"); await play(page, "square");
  await resume(page);
  assert.equal(await text(page, "scene-title"), "Записка из дома");
  assert.equal(await text(page, "clock"), "16:45");
  assert.match(await text(page, "discipline"), /Выговор за стычку/);
  assert.equal(await text(page, "respect"), "0");
  assert.equal(await text(page, "barracks-status"), "Снято");
  await click(page, "continue-story");
  await click(page, "serve");
  await waitSteps(page, 7);
  assert.match(await text(page, "outcome"), /прервал стычку.*объявил выговор/);
  assert.doesNotMatch(await text(page, "outcome"), /Избежал дежурного/);
  assert.equal(await finishCampaign(page, { reprimand: true }), ending);
  await expectSignals(page, allSignals);
}

async function storageErrors(page, url) {
  for (const [raw, message] of [["{", /повреждено/], ['{"version":42}', /не может открыть/]]) {
    await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key: saveKey, raw });
    await page.reload();
    assert.equal(await visible(page, "resume"), false);
    assert.match(await text(page, "storage-notice"), message);
  }

  await click(page, "begin");
  await page.evaluate((checkpointKey) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === checkpointKey) throw new DOMException("Full for QA", "QuotaExceededError");
      return write.call(this, key, value);
    };
  }, saveKey);
  await choose(page);
  assert.match(await text(page, "storage-notice"), /последняя записанная точка/);
  await resume(page);
  assert.equal(await text(page, "story-title"), "Конверт на кухне");

  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() { throw new DOMException("Denied for QA", "SecurityError"); },
    });
  });
  await page.goto(url);
  assert.match(await text(page, "storage-notice"), /недоступно/);
  await click(page, "begin");
  assert.match(await text(page, "storage-notice"), /Не удалось обновить/);
  assert.equal(await text(page, "story-title"), "Конверт на кухне");
}

async function watchAudio(page, controlVisibility = false) {
  await page.addInitScript((controlled) => {
    if (controlled) {
      window.testHidden = false;
      window.testFocused = true;
      Object.defineProperty(document, "hidden", { get: () => window.testHidden });
      document.hasFocus = () => window.testFocused;
    }
    window.mediaChecks = [];
    const NativeAudio = window.Audio;
    window.Audio = function(source) {
      const media = new NativeAudio(source);
      window.mediaChecks.push(media);
      return media;
    };
  }, controlVisibility);
}

async function expectAudio(page, file, after = 0.1) {
  await page.waitForFunction(({ file, after }) => {
    const clip = window.mediaChecks.at(-1);
    return clip?.src.endsWith(file) && !clip.paused && clip.currentTime > after;
  }, { file, after });
}

async function localAudio(page, url) {
  await watchAudio(page);
  await page.goto(url);
  assert.equal(await page.evaluate(() => window.mediaChecks.length), 0);
  await click(page, "begin");
  await expectAudio(page, "kitchen-voice.wav", 0.92);
  assert.match(await text(page, "story-text"), /Пришла повестка/);
  for (let action = 0; action < 5; action++) await choose(page);
  await expectAudio(page, "train.wav");
  await choose(page); await choose(page);
  await click(page, "start");
  await click(page, "serve");
  await waitSteps(page, 16);
  await click(page, "day-next");
  await choose(page);
  await expectAudio(page, "tram-voice.wav", 1.0);
  assert.match(await text(page, "story-text"), /Я хочу, чтобы мы расстались/);
  await choose(page); await choose(page);
  await move(page, "ArrowLeft"); await settled(page, "ledger");
  await move(page, "ArrowRight"); await settled(page, "hand-over");
  await choose(page);
  await expectAudio(page, "first-draft-voice.wav", 1.4);
  assert.match(await text(page, "verse"), /Теперь могу начать/);
}

async function audioAndSdk(page, root, index) {
  const host = "http://new-track.test";
  await watchAudio(page, true);
  await page.route(`${host}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") {
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: index });
    }
    if (pathname === "/sdk.js") {
      return route.fulfill({ contentType: "text/javascript", body: `
        window.sdkLog = [];
        const listeners = new Map();
        window.sdkEvent = (name) => listeners.get(name)();
        window.YaGames = { init: async () => ({
          on: (name, callback) => listeners.set(name, callback),
          environment: { i18n: { get lang() {
            sdkLog.push("locale"); return new URL(location.href).searchParams.get("lang");
          } } },
          features: { LoadingAPI: { ready: () => sdkLog.push("ready:" + document.documentElement.lang) } },
        }) };
      ` });
    }
    if (pathname.startsWith("/src/") || pathname.startsWith("/assets/")) {
      return route.fulfill({ path: path.join(root, pathname.slice(1)) });
    }
    return route.fulfill({ status: 204 });
  });

  for (const language of ["ru", "en", ""]) {
    await page.goto(`${host}/?lang=${language}`);
    await page.waitForFunction(() => window.sdkLog?.length === 2);
    assert.deepEqual(await page.evaluate(() => window.sdkLog), ["locale", "ready:ru"]);
    assert.equal(await page.locator("html").getAttribute("lang"), "ru");
    assert.equal(await page.evaluate(() => window.mediaChecks.length), 0);
  }
  await click(page, "begin");
  await page.waitForFunction(() => window.mediaChecks.at(-1)?.currentTime > 0.1);
  assert.equal(await page.evaluate(() => window.mediaChecks.at(-1).paused), false);

  const sdk = (name) => page.evaluate((event) => window.sdkEvent(event), `game_api_${name}`);
  const hide = (hidden) => page.evaluate((value) => {
    window.testHidden = value;
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  const paused = () => page.evaluate(() => window.mediaChecks.at(-1).paused);
  await sdk("pause");
  assert.equal(await paused(), true);
  await click(page, "sound-toggle");
  await hide(true);
  await sdk("resume");
  assert.equal(await paused(), true);
  await hide(false);
  assert.equal(await paused(), true);
  assert.equal(await element(page, "sound-toggle").getAttribute("aria-pressed"), "false");
  await click(page, "sound-toggle");
  await page.waitForFunction(() => !window.mediaChecks.at(-1).paused);
  await hide(true);
  await sdk("pause"); await sdk("resume");
  assert.equal(await paused(), true);
  await hide(false);
  await page.waitForFunction(() => !window.mediaChecks.at(-1).paused);
  await page.evaluate(() => {
    window.testFocused = false;
    window.dispatchEvent(new Event("blur"));
  });
  assert.equal(await paused(), true);
  await sdk("pause"); await sdk("resume");
  assert.equal(await paused(), true);
}

async function run(channel, local, platform) {
  const localIndex = await fs.readFile(path.join(local, "index.html"), "utf8");
  assert.match(localIndex, /data-platform="local"/);
  const browser = await chromium.launch({ channel });
  const url = pathToFileURL(path.join(local, "index.html")).href;
  const errors = [];
  try {
    const setup = async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      page.setDefaultTimeout(7500);
      page.on("pageerror", (error) => errors.push(error.message));
      return page;
    };
    const page = await setup();
    await watchAudio(page);
    const http = [];
    page.on("request", (request) => { if (/^https?:/.test(request.url())) http.push(request.url()); });
    await page.goto(url);
    assert.equal(await page.locator("html").getAttribute("lang"), "ru");
    await click(page, "sound-toggle");
    await page.reload();
    assert.equal(await element(page, "sound-toggle").getAttribute("aria-pressed"), "false");
    await routes(page, url);
    assert.equal(await page.evaluate(() => window.mediaChecks.length), 0);
    await storageErrors(page, url);
    assert.deepEqual(http, []);
    await page.close();

    const audioPage = await setup();
    await localAudio(audioPage, url);
    await audioPage.close();
    const sdkPage = await setup();
    const index = await fs.readFile(path.join(platform, "index.html"), "utf8");
    assert.match(index, /data-platform="yandex"/);
    await audioAndSdk(sdkPage, platform, index);
    assert.deepEqual(errors, []);
    console.log(`PASS ${channel} ${browser.version()} | P2 routes, P3 full campaign, P4 saves & signals, P5 mute/audio, SDK locale & pause`);
  } finally {
    await browser.close();
  }
}

async function main() {
  const work = await fs.mkdtemp(path.join(tmpdir(), "new-track-p6-"));
  try {
    for (const target of ["local", "yandex"]) {
      const archive = path.join(dist, `new-track-${target}.zip`);
      const output = path.join(work, target);
      await fs.mkdir(output);
      const extracted = spawnSync("tar", ["-xf", archive, "-C", output], { encoding: "utf8" });
      if (extracted.status !== 0) throw new Error(extracted.stderr || extracted.error?.message);
    }
    for (const channel of channels.length ? channels : ["chrome", "msedge"]) {
      await run(channel, path.join(work, "local"), path.join(work, "yandex"));
    }
  } finally {
    if (path.dirname(path.resolve(work)) === path.resolve(tmpdir()) && path.basename(work).startsWith("new-track-p6-")) {
      await fs.rm(work, { recursive: true, force: true });
    }
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
