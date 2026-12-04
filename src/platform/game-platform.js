"use strict";

window.GamePlatform = (() => {
  const DEFAULT_LOCALE = "ru";
  const supportedLocales = new Set(["ru"]);

  function loadYandexSdk(doc, browser) {
    if (!["http:", "https:"].includes(browser.location.protocol)) return Promise.reject();

    return new Promise((resolve, reject) => {
      const script = doc.createElement("script");
      script.async = true;
      script.src = "/sdk.js";
      script.addEventListener("load", () => {
        Promise.resolve().then(() => browser.YaGames.init()).then(resolve, reject);
      }, { once: true });
      script.addEventListener("error", reject, { once: true });
      doc.head.append(script);
    });
  }

  function create(mode, { doc = document, browser = window, loadSdk = loadYandexSdk, onPause = () => {} } = {}) {
    let sdk;
    let loading;
    let playing = false;
    let signalled = false;
    let pagePresent = true;
    let focused = doc.hasFocus();
    let sdkPaused = false;
    let paused = false;

    function applyLocale(requested) {
      doc.documentElement.lang = supportedLocales.has(requested) ? requested : DEFAULT_LOCALE;
    }

    function sync() {
      const foreground = pagePresent && !doc.hidden && focused;
      const nextPaused = sdkPaused || !foreground;
      if (nextPaused !== paused) {
        paused = nextPaused;
        onPause(paused);
      }

      // SDK-generated pause/resume events already mark gameplay on the platform.
      const next = playing && foreground;
      if (!sdk || sdkPaused || next === signalled) return;
      signalled = next;
      // The SDK can be absent or fail while the local game continues to run.
      try {
        if (next) sdk.features?.GameplayAPI?.start?.();
        else sdk.features?.GameplayAPI?.stop?.();
      } catch {
        // SDK calls never block an in-game action.
      }
    }

    function ready() {
      if (!loading) {
        applyLocale();
        const checkFocus = () => { focused = doc.hasFocus(); sync(); };
        doc.addEventListener("visibilitychange", checkFocus);
        browser.addEventListener("focus", checkFocus);
        browser.addEventListener("blur", () => { focused = false; sync(); });
        browser.addEventListener("pagehide", () => { pagePresent = false; sync(); });
        browser.addEventListener("pageshow", () => { pagePresent = true; checkFocus(); });
        checkFocus();

        loading = mode === "yandex"
          ? Promise.resolve().then(() => loadSdk(doc, browser)).then((result) => {
            sdk = result;
            applyLocale(sdk?.environment?.i18n?.lang);
            sdk?.on?.("game_api_pause", () => { sdkPaused = true; sync(); });
            sdk?.on?.("game_api_resume", () => { sdkPaused = false; sync(); });
            sdk?.features?.LoadingAPI?.ready?.();
          }).catch(() => undefined).then(sync)
          : Promise.resolve();
      }
      return loading;
    }

    function setPlaying(active) {
      playing = active;
      sync();
    }

    return { ready, setPlaying };
  }

  return { create };
})();
