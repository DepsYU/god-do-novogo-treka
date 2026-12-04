"use strict";

window.GamePlatform = (() => {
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

  function create(mode, doc = document, browser = window, loadSdk = loadYandexSdk) {
    if (mode !== "yandex") return { ready() {}, setPlaying() {} };

    let sdk;
    let loading;
    let playing = false;
    let signalled = false;
    let pagePresent = true;

    function sync() {
      const next = playing && pagePresent && !doc.hidden && doc.hasFocus();
      if (!sdk || next === signalled) return;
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
        doc.addEventListener("visibilitychange", sync);
        browser.addEventListener("focus", sync);
        browser.addEventListener("blur", sync);
        browser.addEventListener("pagehide", () => { pagePresent = false; sync(); });
        browser.addEventListener("pageshow", () => { pagePresent = true; sync(); });
        loading = Promise.resolve().then(() => loadSdk(doc, browser)).then((result) => {
          sdk = result;
          sdk?.features?.LoadingAPI?.ready?.();
        }).catch(() => undefined).then(sync);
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
