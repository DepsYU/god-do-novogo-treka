"use strict";

(() => {
  const { Story, Day, DayView, GuestProfile, GamePlatform, SceneAudio } = window;
  const get = (id) => document.getElementById(id);
  const gameClock = get("game-clock");
  const storyPage = get("story-page");
  const settledPage = get("settled");
  const settledLocation = get("settled-location");
  const settledButtons = settledPage.querySelectorAll("[data-settled-action]");
  const profile = GuestProfile.create(() => window.localStorage);
  const audio = SceneAudio.create(() => window.localStorage);
  const platform = GamePlatform.create(document.documentElement.dataset.platform, { onPause: setPaused });
  const soundToggle = get("sound-toggle");
  const menu = get("menu");
  const pausable = [menu, storyPage, settledPage, get("intro"), get("play"), get("scene")];
  const storageNotice = get("storage-notice");
  const storageMessages = {
    corrupt: "Сохранение повреждено. Можно начать новую историю.",
    unsupported: "Эта версия игры не может открыть сохранение. Можно начать новую историю.",
    unavailable: "Хранилище браузера недоступно. Можно играть, но прогресс может не сохраниться.",
    writeFailed: "Не удалось обновить сохранение. Можно продолжать играть. При перезагрузке откроется последняя записанная точка, если она есть.",
  };

  const zoneLines = {
    yard: "Илья ещё на смене. Журнал дежурств при нём, Савелий ждёт его в казарме.",
    barracks: "Савелий складывает журналы у входа. За полгода он выучил, на какой странице Илья рисует такты.",
    washroom: "Кружка Мирона стоит у раковины. Он приносил в ней чай в тот вечер после звонка Леры.",
    recreation: "Мирон отбивает карандашом тот же размер, который Илья записал в поезде.",
  };
  const settledYardDone = "Смена принята. Илья может попрощаться с ребятами или сразу уйти со двора.";

  let state;
  let dayCheckpoint = null;
  let pausedFocus = null;
  const renderMap = window.mountPartMap(get("settled-map"), (destination) => {
    update(Story.move(state, destination), settledLocation);
  });

  function paragraphs(container, lines) {
    container.replaceChildren(...lines.map((line) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = line;
      return paragraph;
    }));
  }

  function showStoryPage(chapter) {
    const scene = Story.scene(state);
    storyPage.hidden = false;
    get("story-art").dataset.art = chapter.art;
    get("story-period").textContent = chapter.when;
    get("story-title").textContent = scene.title;
    const { replies } = scene;
    const reply = replies?.[state.responses[replies.from]];
    paragraphs(get("story-text"), reply ? [reply, ...scene.text] : scene.text);
    paragraphs(get("verse"), scene.verse ?? []);
    get("verse").hidden = !scene.verse;
    get("story-restart").hidden = !scene.verse;
    const choices = scene.choices.map(({ id, label }, index) => {
      const button = document.createElement("button");
      button.type = "button";
      if (index === 0) button.className = "primary";
      button.textContent = label;
      button.addEventListener("click", () => update(Story.choose(state, id)));
      return button;
    });
    get("story-choices").replaceChildren(...choices);
    get("story-title").focus();
  }

  function localLine({ zone, ledger, cup, mess }) {
    if (zone === "yard" && ledger === "done") return settledYardDone;
    if (zone === "barracks" && ledger === "done") {
      return state.dayResult.discipline
        ? "Савелий ставит подпись. «Помню тот выговор. А сегодня смена сдана как надо»."
        : "Савелий ставит подпись. «В первый день у поста руки дрожали. А сегодня всё по порядку».";
    }
    if (zone === "washroom" && cup === "done") return "Илья вымыл кружку и отнёс Мирону.";
    if (zone === "recreation") {
      if (mess === "protect") return "Мирон: «Спасибо, что не стал меня сдавать». Уважение выросло на 1.";
      if (mess === "name") return "Мирон вздыхает. «Ладно. Сам скажу Савелию, зачем не спалось».";
      if (Story.respect(state) > 0) return "Мирон пододвигает стул. «Ну что, покажешь свой блокнот?»";
    }
    return zoneLines[zone];
  }

  function showSettled() {
    const { time, zone, ledger, cup, mess } = state.settled;
    const clock = get("clock");
    const shownTime = Day.formatTime(time);
    clock.textContent = shownTime;
    clock.dateTime = shownTime;
    settledLocation.textContent = Day.zones[zone].name;
    renderMap(zone, true);
    get("settled-duty").textContent = ledger === "done" ? "Сдан. Передать смену можно во дворе." : "Савелий ждёт у входа в казарму.";
    get("settled-cup").textContent = cup === "done" ? "Кружка возвращена." : "Кружка стоит у раковины в санузле.";
    get("settled-line").textContent = localLine(state.settled);
    get("settled-respect").textContent = String(Story.respect(state));
    const question = get("settled-question");
    question.hidden = zone !== "recreation" || mess !== "asked";
    question.textContent = question.hidden ? "" : "На обходе Савелий спросил, кто стучал карандашом после отбоя. Мирон говорит: «Это я. Скажешь ему?»";
    const actions = Story.available(state);
    for (const button of settledButtons) button.hidden = !actions.has(button.dataset.settledAction);
  }

  function show() {
    const chapter = Story.chapter(state);
    const chapterHeading = get("chapter-heading");
    chapterHeading.textContent = chapter.title;
    chapterHeading.hidden = false;
    storyPage.hidden = true;
    settledPage.hidden = true;
    gameClock.hidden = true;
    DayView.close();

    switch (chapter.mode) {
      case "day":
        DayView.open(dayCheckpoint);
        break;
      case "settled":
        settledPage.hidden = false;
        gameClock.hidden = false;
        showSettled();
        get("settled-title").focus();
        break;
      default:
        showStoryPage(chapter);
    }
  }

  function update(next, focus = null) {
    if (next === state) return;

    const onSettledPage = state.chapterId === "settled" && next.chapterId === "settled";
    state = next;
    if (state.chapterId !== "first-days") dayCheckpoint = null;
    if (onSettledPage) {
      showSettled();
      if (focus) focus.focus();
    } else {
      show();
    }
    updatePlatformAndSignals();
    persist();
  }

  function showStorageMessage(status) {
    const message = storageMessages[status];
    storageNotice.textContent = message ?? "";
    storageNotice.hidden = !message;
  }

  function showMenuSave(saved) {
    const exists = saved.status === "ok";
    get("resume").hidden = !exists;
    get("begin").textContent = exists ? "Начать новую историю" : "Начать историю";
    get("replace-notice").hidden = !exists;
    showStorageMessage(saved.status);
  }

  function persist() {
    const result = profile.save(state, dayCheckpoint);
    if (result !== null) showStorageMessage(result ? "ok" : "writeFailed");
  }

  function updatePlatformAndSignals() {
    const sound = Story.scene(state)?.sound;
    audio.setTrack(sound ? `assets/audio/${sound}` : null);
    const endingShown = state.chapterId === "demobilization" && state.sceneId === "first-draft";
    platform.setPlaying(!endingShown && !dayCheckpoint?.finished);
    if (state.chapterId === "breakup" && state.sceneId === "goodbye") profile.record("breakup_seen");
    if (endingShown) profile.record("ending_seen");
  }

  function openStory(story, day = null) {
    audio.activate();
    menu.hidden = true;
    state = story;
    dayCheckpoint = day;
    show();
    profile.record("game_started");
    updatePlatformAndSignals();
  }

  function startStory() {
    openStory(Story.start());
    persist();
  }

  function resumeStory() {
    const saved = profile.load();
    if (saved.status !== "ok") {
      showMenuSave(saved);
      get("begin").focus();
      return;
    }
    openStory(saved.checkpoint.story, saved.checkpoint.day);
  }

  function exportDiagnostics() {
    const data = JSON.stringify(profile.diagnostics(), null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "new-track-diagnostics.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function showSoundState(enabled) {
    soundToggle.setAttribute("aria-pressed", String(enabled));
    get("sound-state").textContent = enabled ? " включён" : " выключен";
  }

  function setPaused(paused) {
    audio.setPaused(paused);
    if (paused) pausedFocus = document.activeElement;
    for (const element of pausable) element.inert = paused;
    if (!paused && document.activeElement === document.body && pausedFocus?.isConnected
      && !pausedFocus.closest("[hidden]")) {
      pausedFocus.focus({ preventScroll: true });
    }
    if (!paused) pausedFocus = null;
  }

  for (const button of settledButtons) {
    button.addEventListener("click", () => {
      const action = button.dataset.settledAction;
      update(Story.settledAction(state, action), action === "wait" ? null : settledLocation);
    });
  }
  document.addEventListener("day:checkpoint", ({ detail }) => {
    dayCheckpoint = detail;
    updatePlatformAndSignals();
    persist();
  });
  document.addEventListener("day:completed", ({ detail }) => update(Story.completeDay(state, detail)));
  get("begin").addEventListener("click", startStory);
  get("resume").addEventListener("click", resumeStory);
  get("story-restart").addEventListener("click", startStory);
  get("export-diagnostics").addEventListener("click", exportDiagnostics);
  soundToggle.addEventListener("click", () => showSoundState(audio.toggle()));
  window.addEventListener("storage", () => { if (!menu.hidden) showMenuSave(profile.load()); });
  showMenuSave(profile.load());
  showSoundState(audio.isEnabled());
  platform.ready();
})();
