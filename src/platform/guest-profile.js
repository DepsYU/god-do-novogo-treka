"use strict";

window.GuestProfile = (() => {
  const VERSION = 1;
  const SAVE_KEY = "new-track:checkpoint";
  const EVENTS = ["game_started", "breakup_seen", "ending_seen"];
  const eventKey = (name) => `new-track:event:${name}`;
  const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const isTime = (time, first, last) => Number.isInteger(time) && time % 5 === 0 && time >= first && time <= last;
  const isZone = (zone) => typeof zone === "string" && Object.hasOwn(window.Day.zones, zone);

  function validDay(day) {
    if (!isRecord(day) || day.schemaVersion !== 1 || day.chapterId !== "first-days"
      || !isTime(day.time, 16 * 60, window.Day.END) || !isZone(day.zone) || typeof day.finished !== "boolean") return false;

    const { conflict, discipline, encounter, respect, story, tasks } = day;
    const taskIds = window.Day.tasks;
    if (!isRecord(tasks)
      || !["pending", "done"].includes(tasks[taskIds.duty])
      || !["pending", "done", "skipped"].includes(tasks[taskIds.washroom])
      || !["pending", "done", "required", "cancelled", "skipped"].includes(tasks[taskIds.barracks])
      || !isRecord(story) || story.id !== "note-from-home"
      || !["scheduled", "ready", "seen"].includes(story.status)) return false;

    if (!isRecord(conflict) || conflict.id !== "barracks-dispute"
      || !["available", "offer", "active", "resolved"].includes(conflict.phase)
      || ![0, 1, 2].includes(conflict.round) || ![0, 1, 2].includes(conflict.score)
      || conflict.score > conflict.round) return false;

    const resolved = conflict.phase === "resolved";
    if (resolved ? !["accepted", "lost", "won", "interrupted"].includes(conflict.outcome)
      : conflict.outcome !== null || conflict.round !== 0) return false;
    if (respect !== Number(conflict.outcome === "won")) return false;
    if (conflict.outcome === "interrupted") {
      if (!isRecord(discipline) || discipline.id !== "reprimand" || discipline.reasonId !== conflict.id
        || !isTime(discipline.time, 16 * 60, day.time)) return false;
    } else if (discipline !== null) return false;
    if (encounter !== null && (!isRecord(encounter) || !isZone(encounter.zone)
      || !isTime(encounter.time, 16 * 60, day.time))) return false;

    return !day.finished || (day.time === window.Day.END && story.status === "seen"
      && tasks[taskIds.duty] === "done" && ["done", "cancelled", "skipped"].includes(tasks[taskIds.barracks]));
  }

  function validStory(story) {
    if (!isRecord(story) || story.schemaVersion !== 1 || !isRecord(story.responses)) return false;
    const chapters = window.Chapters;
    const index = chapters.findIndex(({ id }) => id === story.chapterId);
    if (index < 0) return false;
    const chapter = chapters[index];
    if (!(chapter.entry === story.sceneId || chapter.scenes?.some(({ id }) => id === story.sceneId))
      || typeof story.sceneId !== "string") return false;

    const scenes = chapters.flatMap((entry) => entry.scenes ?? []);
    const knownResponses = Object.entries(story.responses).every(([id, choice]) => scenes
      .some((scene) => scene.id === id && scene.choices.some((item) => item.id === choice)));
    if (!knownResponses) return false;
    const afterDay = index > chapters.findIndex(({ id }) => id === "first-days");
    if (afterDay ? !validDay(story.dayResult) || !story.dayResult.finished : story.dayResult !== null) return false;

    const { settled } = story;
    if (chapter.id !== "settled" && chapter.id !== "demobilization") return settled === null;
    return isRecord(settled) && isZone(settled.zone) && isTime(settled.time, 18 * 60, 19 * 60)
      && ["pending", "done"].includes(settled.ledger) && ["pending", "done"].includes(settled.cup)
      && ["pending", "asked", "protect", "name"].includes(settled.mess);
  }

  function checkpointId(story, day) {
    const scene = `${story.chapterId}/${story.sceneId}`;
    if (!day) return scene;
    if (day.finished) return `${scene}/day-result`;
    if (day.conflict.phase === "active") return `${scene}/conflict-entry`;
    if (day.conflict.phase === "resolved") return `${scene}/conflict-resolved`;
    return `${scene}/day`;
  }

  function validCheckpoint(checkpoint) {
    if (!isRecord(checkpoint) || !validStory(checkpoint.story)) return false;
    const { story, day } = checkpoint;
    if (day !== null && (story.chapterId !== "first-days" || !validDay(day))) return false;
    return checkpoint.id === checkpointId(story, day);
  }

  function create(getStorage) {
    const inSession = new Set();

    function load() {
      let raw;
      try {
        raw = getStorage().getItem(SAVE_KEY);
      } catch {
        return { status: "unavailable" };
      }
      if (raw === null) return { status: "missing" };
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        return { status: "corrupt" };
      }
      if (!isRecord(data) || !Number.isInteger(data.version)) return { status: "corrupt" };
      if (data.version !== VERSION) return { status: "unsupported" };
      return validCheckpoint(data.checkpoint)
        ? { status: "ok", checkpoint: data.checkpoint } : { status: "corrupt" };
    }

    function save(story, day = null) {
      // Partial rounds stay in memory. The entry snapshot remains on disk until resolution.
      if (day?.conflict.phase === "active" && day.conflict.round > 0) return null;
      try {
        const checkpoint = { id: checkpointId(story, day), story, day };
        getStorage().setItem(SAVE_KEY, JSON.stringify({ version: VERSION, checkpoint }));
        return true;
      } catch {
        return false;
      }
    }

    function record(event) {
      if (!EVENTS.includes(event)) return;
      inSession.add(event);
      try {
        const storage = getStorage();
        const key = eventKey(event);
        if (storage.getItem(key) !== "1") storage.setItem(key, "1");
      } catch {
        // The current page can still export the events it observed.
      }
    }

    function diagnostics() {
      const events = EVENTS.filter((event) => {
        if (inSession.has(event)) return true;
        try {
          return getStorage().getItem(eventKey(event)) === "1";
        } catch {
          return false;
        }
      });
      return { version: VERSION, events };
    }

    return { load, save, record, diagnostics };
  }

  return { create };
})();
