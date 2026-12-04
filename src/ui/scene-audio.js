"use strict";

window.SceneAudio = (() => {
  const PREFERENCE = "new-track:audio";

  function create(getStorage, makeMedia = (source) => new Audio(source)) {
    let enabled = true;
    try {
      enabled = getStorage().getItem(PREFERENCE) !== "off";
    } catch {
      // The control still works for the life of this page.
    }

    let activated = false;
    let paused = false;
    let track = null;
    let media = null;

    function sync() {
      if (!activated || !enabled || paused || !track) {
        if (media && !media.paused) media.pause();
        return;
      }

      media ??= makeMedia(track);
      if (media.paused && !media.ended) {
        // A browser can decline background playback or an unsupported file.
        media.play().catch(() => undefined);
      }
    }

    function setTrack(source) {
      if (track !== source) {
        media?.pause();
        media = null;
        track = source;
      }
      sync();
    }

    function activate() {
      activated = true;
    }

    function setPaused(next) {
      paused = next;
      sync();
    }

    function toggle() {
      enabled = !enabled;
      activate();
      try {
        getStorage().setItem(PREFERENCE, enabled ? "on" : "off");
      } catch {
        // The current choice still applies while storage is unavailable.
      }
      sync();
      return enabled;
    }

    return { activate, setTrack, setPaused, toggle, isEnabled: () => enabled };
  }

  return { create };
})();
