"use strict";

window.Day = (() => {
  const STEP = 5;
  const WORK = 10;
  const END = 17 * 60 + 30;
  const STORY_TIME = 16 * 60 + 40;
  const cues = ["circle", "square"];
  const tasks = {
    duty: "entrance-duty",
    washroom: "washroom-floor",
    barracks: "barracks-floor",
  };

  const zones = {
    washroom: { name: "Санузел", exits: { ArrowDown: "barracks" } },
    recreation: { name: "Комната отдыха", exits: { ArrowDown: "yard" } },
    barracks: { name: "Казарма", exits: { ArrowUp: "washroom", ArrowRight: "yard" } },
    yard: { name: "Двор", exits: { ArrowUp: "recreation", ArrowLeft: "barracks" } },
  };

  const rounds = [
    { time: 16 * 60 + 30, zone: "yard", place: "во дворе" },
    { time: 16 * 60 + 45, zone: "barracks", place: "в казарме" },
    { time: 17 * 60, zone: "washroom", place: "в санузле" },
    { time: 17 * 60 + 15, zone: "yard", place: "во дворе" },
  ];

  function start() {
    return {
      schemaVersion: 1,
      chapterId: "first-days",
      time: 16 * 60,
      zone: "barracks",
      tasks: {
        [tasks.duty]: "pending",
        [tasks.washroom]: "pending",
        [tasks.barracks]: "pending",
      },
      encounter: null,
      conflict: { id: "barracks-dispute", phase: "available", round: 0, score: 0, outcome: null },
      discipline: null,
      respect: 0,
      story: { id: "note-from-home", status: "scheduled" },
      finished: false,
    };
  }

  function modal(day) {
    if (day.conflict.phase === "offer" || day.conflict.phase === "active") return day.conflict.phase;
    return day.story.status === "ready" ? "story" : null;
  }

  function canRoam(day) {
    return !day.finished && modal(day) === null;
  }

  function crossedVisit(day, time) {
    return rounds.find((visit) => visit.zone === day.zone && visit.time > day.time && visit.time <= time);
  }

  function advanceTime(day, duration, onDuty = false) {
    const time = Math.min(day.time + duration, END);
    const story = day.story.status === "scheduled" && time >= STORY_TIME
      ? { ...day.story, status: "ready" }
      : day.story;
    const visit = crossedVisit(day, time);
    const ordinaryEncounter = visit && !onDuty && day.conflict.phase !== "active"
      && day.tasks[tasks.washroom] === "pending";
    const encounter = day.encounter ?? (ordinaryEncounter ? { time: visit.time, zone: visit.zone } : null);
    return { ...day, time, story, encounter };
  }

  function setTask(day, id, status) {
    return { ...day, tasks: { ...day.tasks, [id]: status } };
  }

  function finishIfReady(day) {
    if (day.time !== END || day.story.status !== "seen"
      || day.tasks[tasks.duty] !== "done" || day.tasks[tasks.barracks] === "required") return day;

    return {
      ...day,
      tasks: Object.fromEntries(Object.entries(day.tasks).map(([id, status]) =>
        [id, status === "pending" ? "skipped" : status]
      )),
      finished: true,
    };
  }

  function move(day, destination) {
    if (!canRoam(day) || !Object.values(zones[day.zone].exits).includes(destination)) return day;
    return finishIfReady(advanceTime({ ...day, zone: destination }, STEP));
  }

  function wait(day) {
    return canRoam(day) && day.time < END ? finishIfReady(advanceTime(day, STEP)) : day;
  }

  function canClean(day) {
    return canRoam(day) && day.zone === "washroom"
      && day.tasks[tasks.washroom] === "pending" && day.time + WORK <= END;
  }

  function clean(day) {
    if (!canClean(day)) return day;
    return finishIfReady(setTask(advanceTime(day, WORK), tasks.washroom, "done"));
  }

  function canServe(day) {
    return canRoam(day) && day.zone === "barracks" && day.tasks[tasks.duty] === "pending";
  }

  function serve(day) {
    if (!canServe(day)) return day;
    return finishIfReady(setTask(advanceTime(day, WORK, true), tasks.duty, "done"));
  }

  function canOpenDispute(day) {
    return canRoam(day) && day.zone === "barracks" && day.time + WORK <= END
      && day.conflict.phase === "available";
  }

  function openDispute(day) {
    if (!canOpenDispute(day)) return day;
    return { ...day, conflict: { ...day.conflict, phase: "offer" } };
  }

  function closeOffer(day) {
    if (day.conflict.phase !== "offer") return day;
    return { ...day, conflict: { ...day.conflict, phase: "available" } };
  }

  function resolveConflict(day, outcome, taskStatus) {
    return {
      ...setTask(day, tasks.barracks, taskStatus),
      conflict: { ...day.conflict, outcome, phase: "resolved" },
      respect: day.respect + (outcome === "won" ? 1 : 0),
    };
  }

  function acceptDispute(day) {
    if (day.conflict.phase !== "offer") return day;
    return finishIfReady(resolveConflict(advanceTime(day, WORK), "accepted", "done"));
  }

  function startConflict(day) {
    if (day.conflict.phase !== "offer") return day;
    return { ...day, conflict: { ...day.conflict, phase: "active" } };
  }

  function conflictCue(day) {
    return day.conflict.phase === "active" ? cues[day.conflict.round] : null;
  }

  function playRound(day, symbol) {
    if (day.conflict.phase !== "active" || !cues.includes(symbol)) return day;

    const next = advanceTime(day, STEP);
    const visit = crossedVisit(day, next.time);
    if (visit) {
      const interrupted = resolveConflict(next, "interrupted", "cancelled");
      return finishIfReady({
        ...interrupted,
        discipline: { id: "reprimand", reasonId: "barracks-dispute", time: visit.time },
      });
    }

    const score = day.conflict.score + Number(symbol === conflictCue(day));
    const round = day.conflict.round + 1;
    const afterRound = { ...next, conflict: { ...next.conflict, score, round } };
    if (round < cues.length) return afterRound;
    return finishIfReady(score === cues.length
      ? resolveConflict(afterRound, "won", "cancelled")
      : resolveConflict(afterRound, "lost", "required"));
  }

  function canFinishCleaning(day) {
    return canRoam(day) && day.zone === "barracks" && day.tasks[tasks.barracks] === "required";
  }

  function finishCleaning(day) {
    if (!canFinishCleaning(day)) return day;
    return finishIfReady(setTask(advanceTime(day, WORK), tasks.barracks, "done"));
  }

  function acknowledgeStory(day) {
    if (modal(day) !== "story") return day;
    return finishIfReady({ ...day, story: { ...day.story, status: "seen" } });
  }

  function nextRound(day, zone) {
    return rounds.find((visit) => visit.time > day.time && (!zone || visit.zone === zone));
  }

  function formatTime(minutes) {
    return [Math.floor(minutes / 60), minutes % 60]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
  }

  return {
    END, zones, tasks, start, modal, canRoam, move, wait, canClean, clean,
    canServe, serve, canOpenDispute, openDispute, closeOffer, acceptDispute, startConflict,
    conflictCue, playRound, canFinishCleaning, finishCleaning, acknowledgeStory, nextRound, formatTime,
  };
})();
